#!/usr/bin/env node
/**
 * LoadCraft 3D Herdr Worker Runner
 *
 * Launches a single coding-agent task (`claude`, `codex`, or `agy`) in structured
 * streaming JSON mode inside a visible Herdr sibling pane, renders clean live
 * progress lines to stdout, captures EXACT token counts & equivalent API USD,
 * writes logs/tasks/<task>.jsonl + logs/usage.jsonl + logs/state.json +
 * logs/tasks/<task>.done.json, and refreshes logs/STATUS.md & logs/USAGE.md.
 *
 * Usage:
 *   node scripts/run-worker.mjs \
 *     --task T3-physics \
 *     --wave 1 \
 *     --provider codex \
 *     --model gpt-6.2-astra \
 *     --effort high \
 *     --owner packages/engine \
 *     --prompt-file logs/prompts/T3-physics.md
 */

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { estimateEquivUsd } from './pricing-table.mjs';
import { regenerateMarkdownReports, updateTaskState } from './dashboard.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const LOGS_DIR = path.join(ROOT, 'logs');
const TASKS_DIR = path.join(LOGS_DIR, 'tasks');
const USAGE_JSONL = path.join(LOGS_DIR, 'usage.jsonl');

function parseArgs(argv) {
  const args = {};
  for (let i = 2; i < argv.length; i++) {
    const token = argv[i];
    if (token.startsWith('--')) {
      const key = token.slice(2);
      const next = argv[i + 1];
      if (!next || next.startsWith('--')) {
        args[key] = true;
      } else {
        args[key] = next;
        i++;
      }
    }
  }
  return args;
}

function buildCommand(provider, model, effort, promptText) {
  if (provider === 'claude') {
    const cmdArgs = [
      '-p',
      promptText,
      '--model',
      model,
      '--output-format',
      'stream-json',
      '--verbose',
      '--dangerously-skip-permissions',
    ];
    if (effort) cmdArgs.push('--effort', effort);
    return { bin: 'claude', cmdArgs };
  }

  if (provider === 'codex') {
    const cmdArgs = [
      'exec',
      '-m',
      model,
      '--json',
      '--dangerously-bypass-approvals-and-sandbox',
    ];
    if (effort) cmdArgs.push('-c', `model_reasoning_effort="${effort}"`);
    cmdArgs.push(promptText);
    return { bin: 'codex', cmdArgs };
  }

  if (provider === 'agy') {
    const cmdArgs = [
      '-p',
      promptText,
      '--model',
      model,
      '--output-format',
      'stream-json',
      '--dangerously-skip-permissions',
    ];
    // Antigravity encodes effort in many model slugs (e.g. gemini-4-neon-xhigh),
    // but accepts --effort cleanly when explicitly requested.
    if (effort && !/-(low|medium|high|xhigh|max)$/.test(model)) {
      cmdArgs.push('--effort', effort);
    }
    return { bin: 'agy', cmdArgs };
  }

  throw new Error(`Unsupported provider "${provider}". Expected claude | codex | agy.`);
}

function extractUsageFromEvent(ev, acc) {
  if (!ev || typeof ev !== 'object') return;

  // Helper to merge a usage object
  const mergeUsageObj = (u, isCumulative = false) => {
    if (!u || typeof u !== 'object') return;
    const inp = Number(u.input_tokens ?? u.prompt_tokens ?? u.inputTokens ?? 0);
    const out = Number(u.output_tokens ?? u.completion_tokens ?? u.outputTokens ?? 0);
    const cacheRead = Number(
      u.cache_read_input_tokens ?? u.cached_input_tokens ?? u.cached_tokens ?? u.cachedInputTokens ?? 0
    );
    const cacheCreate = Number(u.cache_creation_input_tokens ?? 0);
    const totalIn = inp + cacheCreate;

    if (totalIn === 0 && out === 0 && cacheRead === 0) return;

    if (isCumulative) {
      acc.inputTokens = Math.max(acc.inputTokens, totalIn);
      acc.outputTokens = Math.max(acc.outputTokens, out);
      acc.cachedInputTokens = Math.max(acc.cachedInputTokens, cacheRead);
      acc.hasAuthoritativeTotal = true;
    } else if (!acc.hasAuthoritativeTotal) {
      acc.turnInputTokens += totalIn;
      acc.turnOutputTokens += out;
      acc.turnCachedInputTokens += cacheRead;
    }
  };

  // Claude Code final result event: { type: "result", usage: {...}, total_cost_usd: ... }
  if (ev.type === 'result') {
    if (ev.usage) mergeUsageObj(ev.usage, true);
    if (typeof ev.total_cost_usd === 'number') acc.nativeCostUsd = ev.total_cost_usd;
    if (ev.modelUsage && typeof ev.modelUsage === 'object') {
      let sumIn = 0;
      let sumOut = 0;
      let sumCache = 0;
      for (const m of Object.values(ev.modelUsage)) {
        if (m && typeof m === 'object') {
          sumIn += Number(m.inputTokens ?? 0) + Number(m.cacheCreationInputTokens ?? 0);
          sumOut += Number(m.outputTokens ?? 0);
          sumCache += Number(m.cacheReadInputTokens ?? 0);
        }
      }
      if (sumIn > 0 || sumOut > 0) {
        acc.inputTokens = Math.max(acc.inputTokens, sumIn);
        acc.outputTokens = Math.max(acc.outputTokens, sumOut);
        acc.cachedInputTokens = Math.max(acc.cachedInputTokens, sumCache);
        acc.hasAuthoritativeTotal = true;
      }
    }
    return;
  }

  // Codex turn.completed event: { type: "turn.completed", usage: { input_tokens, cached_input_tokens, output_tokens } }
  if (ev.type === 'turn.completed' && ev.usage) {
    acc.turnInputTokens += Number(ev.usage.input_tokens ?? 0);
    acc.turnCachedInputTokens += Number(ev.usage.cached_input_tokens ?? 0);
    acc.turnOutputTokens += Number(ev.usage.output_tokens ?? 0);
    return;
  }

  // Generic usage / stats / message.usage fallbacks (Antigravity stream-json or Claude message events)
  if (ev.usage) mergeUsageObj(ev.usage, ev.type === 'usage' || ev.type === 'done' || ev.type === 'complete');
  if (ev.message && ev.message.usage) mergeUsageObj(ev.message.usage, false);
  if (ev.stats && ev.stats.usage) mergeUsageObj(ev.stats.usage, true);
  if (ev.result && ev.result.usage) mergeUsageObj(ev.result.usage, true);
}

function summarizeLiveEvent(ev) {
  if (!ev || typeof ev !== 'object') return null;

  // Claude stream-json assistant tool use / text
  if (ev.type === 'assistant' && ev.message && Array.isArray(ev.message.content)) {
    const parts = [];
    for (const block of ev.message.content) {
      if (block.type === 'tool_use') {
        const target = block.input?.file_path || block.input?.path || block.input?.command || '';
        parts.push(`[tool] ${block.name}${target ? `: ${String(target).slice(0, 90)}` : ''}`);
      } else if (block.type === 'text' && block.text) {
        const firstLine = block.text.trim().split('\n')[0];
        if (firstLine) parts.push(`[msg] ${firstLine.slice(0, 120)}`);
      }
    }
    return parts.join('\n') || null;
  }

  // Codex --json item events
  if (ev.type === 'item.completed' && ev.item) {
    const item = ev.item;
    if (item.type === 'command_execution') {
      return `[cmd exit=${item.exit_code ?? '?'}] ${String(item.command || '').slice(0, 100)}`;
    }
    if (item.type === 'file_change' && Array.isArray(item.changes)) {
      const files = item.changes.map((c) => `${c.kind}:${c.path}`).join(', ');
      return `[files] ${files.slice(0, 120)}`;
    }
    if (item.type === 'agent_message' && item.text) {
      return `[msg] ${item.text.trim().split('\n')[0].slice(0, 120)}`;
    }
  }

  // Antigravity / generic text / tool events
  if (ev.type === 'tool_call' || ev.type === 'tool_use') {
    return `[tool] ${ev.name || ev.tool || 'call'}`;
  }
  if (typeof ev.text === 'string' && ev.text.trim()) {
    return `[out] ${ev.text.trim().split('\n')[0].slice(0, 120)}`;
  }
  if (ev.type === 'result' && typeof ev.result === 'string' && ev.result.trim()) {
    return `[done] ${ev.result.trim().split('\n')[0].slice(0, 140)}`;
  }
  return null;
}

function extractFinalAssistantText(ev) {
  if (!ev || typeof ev !== 'object') return null;
  if (ev.type === 'result' && typeof ev.result === 'string') return ev.result;
  if (ev.type === 'item.completed' && ev.item?.type === 'agent_message' && ev.item.text) {
    return ev.item.text;
  }
  if (ev.type === 'assistant' && Array.isArray(ev.message?.content)) {
    const texts = ev.message.content.filter((b) => b.type === 'text').map((b) => b.text);
    if (texts.length) return texts.join('\n');
  }
  if (typeof ev.text === 'string' && ev.text.trim()) return ev.text;
  return null;
}

async function main() {
  const args = parseArgs(process.argv);
  const taskId = args.task;
  const wave = String(args.wave ?? '0');
  const provider = args.provider;
  const model = args.model;
  const effort = args.effort || '';
  const owner = args.owner || '.';
  const cwd = args.cwd ? path.resolve(ROOT, args.cwd) : ROOT;

  if (!taskId || !provider || !model) {
    console.error('Usage: node scripts/run-worker.mjs --task <id> --wave <n> --provider <claude|codex|agy> --model <slug> [--effort <lvl>] [--owner <dir>] --prompt-file <path>');
    process.exit(2);
  }

  let promptText = args.prompt || '';
  if (args['prompt-file']) {
    const pf = path.resolve(ROOT, args['prompt-file']);
    promptText = fs.readFileSync(pf, 'utf8');
  }
  if (!promptText.trim()) {
    console.error('Error: Provide --prompt-file or --prompt.');
    process.exit(2);
  }

  fs.mkdirSync(TASKS_DIR, { recursive: true });
  const rawLogPath = path.join(TASKS_DIR, `${taskId}.jsonl`);
  const lastMsgPath = path.join(TASKS_DIR, `${taskId}.last.md`);
  const donePath = path.join(TASKS_DIR, `${taskId}.done.json`);

  if (fs.existsSync(donePath)) fs.unlinkSync(donePath);

  const startedAt = new Date().toISOString();
  const startMs = Date.now();
  const paneId = process.env.HERDR_PANE_ID || 'local';

  const header = `============================================================\n` +
    `[WORKER] ${taskId} (Wave ${wave})\n` +
    `Provider: ${provider} | Model: ${model} | Effort: ${effort || 'default'}\n` +
    `Owned Dir: ${owner} | Pane: ${paneId}\n` +
    `Started: ${startedAt}\n` +
    `============================================================`;
  console.log(header);

  updateTaskState(taskId, {
    taskId,
    wave,
    provider,
    model,
    effort: effort || 'default',
    owner,
    paneId,
    status: 'running',
    startedAt,
    finishedAt: null,
    durationSec: 0,
    inputTokens: 0,
    cachedInputTokens: 0,
    outputTokens: 0,
    totalTokens: 0,
    equivUsd: 0,
    exitCode: null,
    lastLine: 'Starting...',
  });

  const { bin, cmdArgs } = buildCommand(provider, model, effort, promptText);
  const rawStream = fs.createWriteStream(rawLogPath, { flags: 'w' });

  const acc = {
    inputTokens: 0,
    outputTokens: 0,
    cachedInputTokens: 0,
    turnInputTokens: 0,
    turnOutputTokens: 0,
    turnCachedInputTokens: 0,
    hasAuthoritativeTotal: false,
    nativeCostUsd: null,
  };
  let lastAssistantText = '';
  let lastHeartbeat = Date.now();

  const localBin = path.join(os.homedir(), '.local', 'bin');
  const mergedPath = `${localBin}:/opt/homebrew/bin:${process.env.PATH || ''}`;
  const child = spawn(bin, cmdArgs, {
    cwd,
    env: { ...process.env, PATH: mergedPath, FORCE_COLOR: '0' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  const rlOut = readline.createInterface({ input: child.stdout });
  rlOut.on('line', (line) => {
    rawStream.write(line + '\n');
    const trimmed = line.trim();
    if (!trimmed) return;
    let parsed = null;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      console.log(trimmed.slice(0, 200));
      return;
    }

    extractUsageFromEvent(parsed, acc);
    const maybeFinal = extractFinalAssistantText(parsed);
    if (maybeFinal) lastAssistantText = maybeFinal;

    const summary = summarizeLiveEvent(parsed);
    if (summary) {
      const elapsed = ((Date.now() - startMs) / 1000).toFixed(0);
      console.log(`[${elapsed}s] ${summary}`);
      if (Date.now() - lastHeartbeat > 3000) {
        lastHeartbeat = Date.now();
        const curIn = acc.hasAuthoritativeTotal ? acc.inputTokens : acc.turnInputTokens;
        const curOut = acc.hasAuthoritativeTotal ? acc.outputTokens : acc.turnOutputTokens;
        const curCache = acc.hasAuthoritativeTotal ? acc.cachedInputTokens : acc.turnCachedInputTokens;
        updateTaskState(taskId, {
          durationSec: Number(((Date.now() - startMs) / 1000).toFixed(1)),
          inputTokens: curIn,
          cachedInputTokens: curCache,
          outputTokens: curOut,
          totalTokens: curIn + curOut,
          equivUsd: acc.nativeCostUsd ?? estimateEquivUsd(model, {
            inputTokens: curIn,
            cachedInputTokens: curCache,
            outputTokens: curOut,
          }),
          lastLine: summary.split('\n')[0].slice(0, 90),
        });
      }
    }
  });

  const rlErr = readline.createInterface({ input: child.stderr });
  rlErr.on('line', (line) => {
    rawStream.write(JSON.stringify({ type: 'stderr', text: line }) + '\n');
    if (line.trim()) console.error(`[stderr] ${line.slice(0, 200)}`);
  });

  const exitCode = await new Promise((resolve) => {
    child.on('close', (code) => resolve(code ?? 1));
    child.on('error', (err) => {
      console.error(`[spawn error] ${err.message}`);
      resolve(127);
    });
  });

  rawStream.end();
  const finishedAt = new Date().toISOString();
  const durationSec = Number(((Date.now() - startMs) / 1000).toFixed(1));

  const finalIn = acc.hasAuthoritativeTotal ? acc.inputTokens : acc.turnInputTokens;
  const finalCache = acc.hasAuthoritativeTotal ? acc.cachedInputTokens : acc.turnCachedInputTokens;
  const finalOut = acc.hasAuthoritativeTotal ? acc.outputTokens : acc.turnOutputTokens;
  const totalTokens = finalIn + finalOut;
  const equivUsd =
    acc.nativeCostUsd !== null
      ? Number(acc.nativeCostUsd.toFixed(4))
      : estimateEquivUsd(model, {
          inputTokens: finalIn,
          cachedInputTokens: finalCache,
          outputTokens: finalOut,
        });

  if (lastAssistantText) {
    fs.writeFileSync(lastMsgPath, lastAssistantText + '\n', 'utf8');
  }

  const status = exitCode === 0 ? 'done' : 'failed';
  const record = {
    taskId,
    wave,
    provider,
    model,
    effort: effort || 'default',
    owner,
    paneId,
    status,
    exitCode,
    startedAt,
    finishedAt,
    durationSec,
    inputTokens: finalIn,
    cachedInputTokens: finalCache,
    outputTokens: finalOut,
    totalTokens,
    equivUsd,
    costSource: acc.nativeCostUsd !== null ? 'cli_native' : 'estimated_api_equiv',
    rawLogPath: path.relative(ROOT, rawLogPath),
  };

  fs.appendFileSync(USAGE_JSONL, JSON.stringify(record) + '\n', 'utf8');
  updateTaskState(taskId, {
    ...record,
    lastLine: status === 'done' ? `Completed in ${durationSec}s` : `Failed (exit ${exitCode})`,
  });
  regenerateMarkdownReports();
  fs.writeFileSync(donePath, JSON.stringify(record, null, 2) + '\n', 'utf8');

  console.log(
    `\n------------------------------------------------------------\n` +
      `[${status.toUpperCase()}] ${taskId} | exit=${exitCode} | ${durationSec}s\n` +
      `Tokens: in=${finalIn.toLocaleString()} (cached=${finalCache.toLocaleString()}) | out=${finalOut.toLocaleString()} | total=${totalTokens.toLocaleString()}\n` +
      `Equiv API Cost: $${equivUsd.toFixed(4)} (${record.costSource})\n` +
      `------------------------------------------------------------`
  );
  process.exit(exitCode);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

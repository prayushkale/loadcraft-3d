#!/usr/bin/env node
/**
 * LoadCraft 3D Live Status & Provider Usage Dashboard
 *
 * - Runs continuously in Herdr Pane 2 (Bottom-Left): `node scripts/dashboard.mjs`
 * - Prints one-shot summary: `node scripts/dashboard.mjs --once`
 * - Exports `updateTaskState()`, `recordCloudEvent()`, and `regenerateMarkdownReports()`
 *   so Orchestrator and workers keep `logs/STATUS.md` and `logs/USAGE.md` always current.
 */

import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const LOGS_DIR = path.join(ROOT, 'logs');
const TASKS_DIR = path.join(LOGS_DIR, 'tasks');
const USAGE_JSONL = path.join(LOGS_DIR, 'usage.jsonl');
const EVENTS_LOG = path.join(LOGS_DIR, 'events.log');
const STATUS_MD = path.join(LOGS_DIR, 'STATUS.md');
const USAGE_MD = path.join(LOGS_DIR, 'USAGE.md');

function ensureLogsDir() {
  fs.mkdirSync(TASKS_DIR, { recursive: true });
}

function safeTaskFile(taskId) {
  return path.join(TASKS_DIR, `${String(taskId).replace(/[^a-zA-Z0-9._-]/g, '_')}.state.json`);
}

export function readState() {
  ensureLogsDir();
  const tasks = {};
  let maxWave = 0;
  for (const name of fs.readdirSync(TASKS_DIR)) {
    if (!name.endsWith('.state.json')) continue;
    try {
      const obj = JSON.parse(fs.readFileSync(path.join(TASKS_DIR, name), 'utf8'));
      if (obj && obj.taskId) {
        tasks[obj.taskId] = obj;
        const w = Number(obj.wave || 0);
        if (!Number.isNaN(w) && w > maxWave) maxWave = w;
      }
    } catch {
      // ignore transient mid-write read
    }
  }
  const events = fs.existsSync(EVENTS_LOG)
    ? fs.readFileSync(EVENTS_LOG, 'utf8').split('\n').filter(Boolean).slice(-20)
    : [];
  return { updatedAt: new Date().toISOString(), currentWave: String(maxWave), tasks, events };
}

export function updateTaskState(taskId, patch) {
  ensureLogsDir();
  const filePath = safeTaskFile(taskId);
  let prev = { taskId };
  if (fs.existsSync(filePath)) {
    try {
      prev = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    } catch {
      prev = { taskId };
    }
  }
  const next = { ...prev, ...patch, taskId, updatedAt: new Date().toISOString() };
  const tmp = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(next, null, 2) + '\n', 'utf8');
  fs.renameSync(tmp, filePath);

  if (patch.status && patch.status !== prev.status) {
    const ev = `[${new Date().toLocaleTimeString('en-GB', { hour12: false })}] ${taskId} (${next.provider || '?'}/${next.model || '?'}) -> ${patch.status}`;
    fs.appendFileSync(EVENTS_LOG, ev + '\n', 'utf8');
  }
  regenerateMarkdownReports();
}

export function recordCloudEvent(entry) {
  ensureLogsDir();
  const row = {
    taskId: entry.taskId || 'cloud-job',
    wave: String(entry.wave ?? '4'),
    provider: entry.provider || 'modal',
    model: entry.model || 'remote-compute',
    effort: entry.effort || 'remote',
    owner: entry.owner || 'cloud',
    status: entry.status || 'done',
    exitCode: entry.exitCode ?? 0,
    startedAt: entry.startedAt || new Date().toISOString(),
    finishedAt: entry.finishedAt || new Date().toISOString(),
    durationSec: Number(entry.durationSec || 0),
    inputTokens: 0,
    cachedInputTokens: 0,
    outputTokens: 0,
    totalTokens: 0,
    equivUsd: Number(entry.equivUsd || 0),
    costSource: 'cloud_compute',
  };
  fs.appendFileSync(USAGE_JSONL, JSON.stringify(row) + '\n', 'utf8');
  updateTaskState(row.taskId, { ...row, lastLine: entry.summary || `Remote ${row.provider} ${row.status}` });
}

export function readUsageRows() {
  if (!fs.existsSync(USAGE_JSONL)) return [];
  return fs
    .readFileSync(USAGE_JSONL, 'utf8')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      try {
        return JSON.parse(l);
      } catch {
        return null;
      }
    })
    .filter(Boolean);
}

function aggregateByProvider(rows, tasksMap) {
  // Combine completed JSONL records + currently running tasks from state
  const byProvider = {};
  const add = (provider, rec) => {
    const key = provider || 'unknown';
    if (!byProvider[key]) {
      byProvider[key] = {
        provider: key,
        runs: 0,
        inputTokens: 0,
        cachedInputTokens: 0,
        outputTokens: 0,
        totalTokens: 0,
        equivUsd: 0,
        durationSec: 0,
      };
    }
    const b = byProvider[key];
    b.runs += 1;
    b.inputTokens += Number(rec.inputTokens || 0);
    b.cachedInputTokens += Number(rec.cachedInputTokens || 0);
    b.outputTokens += Number(rec.outputTokens || 0);
    b.totalTokens += Number(rec.totalTokens || 0);
    b.equivUsd += Number(rec.equivUsd || 0);
    b.durationSec += Number(rec.durationSec || 0);
  };

  for (const r of rows) add(r.provider, r);
  for (const t of Object.values(tasksMap || {})) {
    if (t.status === 'running') add(t.provider, t);
  }
  return Object.values(byProvider).sort((a, b) => b.totalTokens - a.totalTokens);
}

export function regenerateMarkdownReports(passedState) {
  ensureLogsDir();
  const state = passedState || readState();
  const rows = readUsageRows();
  const tasks = Object.values(state.tasks || {}).sort((a, b) => {
    const wa = Number(a.wave || 0);
    const wb = Number(b.wave || 0);
    if (wa !== wb) return wa - wb;
    return String(a.taskId).localeCompare(String(b.taskId));
  });

  const doneCount = tasks.filter((t) => t.status === 'done').length;
  const runCount = tasks.filter((t) => t.status === 'running').length;
  const failCount = tasks.filter((t) => t.status === 'failed').length;

  const statusLines = [
    '# LoadCraft 3D — Live Build Status',
    '',
    `- **Updated:** ${state.updatedAt}`,
    `- **Active Wave:** Wave ${state.currentWave}`,
    `- **Tasks:** ${doneCount} done · ${runCount} running · ${failCount} failed (${tasks.length} tracked)`,
    `- **Live App Preview:** http://localhost:5173`,
    '',
    '| Wave | Task | Status | Provider / Model | Effort | Duration | Tokens (In / Out) | Equiv USD | Last Activity |',
    '|---|---|---|---|---|---:|---:|---:|---|',
  ];

  for (const t of tasks) {
    const badge = t.status === 'done' ? 'DONE' : t.status === 'running' ? 'RUN' : t.status === 'failed' ? 'FAIL' : t.status;
    statusLines.push(
      `| W${t.wave ?? '?'} | \`${t.taskId}\` | **${badge}** | \`${t.provider}/${t.model}\` | ${t.effort || '-'} | ${Number(t.durationSec || 0).toFixed(1)}s | ${Number(t.inputTokens || 0).toLocaleString()} / ${Number(t.outputTokens || 0).toLocaleString()} | $${Number(t.equivUsd || 0).toFixed(4)} | ${(t.lastLine || '').replace(/\|/g, '/')} |`
    );
  }

  if ((state.events || []).length) {
    statusLines.push('', '## Recent Orchestrator Events', '');
    for (const ev of state.events.slice(-10)) statusLines.push(`- ${ev}`);
  }
  fs.writeFileSync(STATUS_MD, statusLines.join('\n') + '\n', 'utf8');

  const providers = aggregateByProvider(rows, state.tasks);
  const grandIn = providers.reduce((s, p) => s + p.inputTokens, 0);
  const grandCache = providers.reduce((s, p) => s + p.cachedInputTokens, 0);
  const grandOut = providers.reduce((s, p) => s + p.outputTokens, 0);
  const grandTotal = providers.reduce((s, p) => s + p.totalTokens, 0);
  const grandUsd = providers.reduce((s, p) => s + p.equivUsd, 0);

  const usageLines = [
    '# LoadCraft 3D — Provider Token & Cost Ledger',
    '',
    `> Subscriptions run at **$0 marginal spend**; Equiv USD shows the public API equivalent per provider/task.`,
    '',
    '## Totals by Provider',
    '',
    '| Provider | Runs | Input Tokens | Cached Tokens | Output Tokens | Total Tokens | Equiv API USD | Compute Time |',
    '|---|---:|---:|---:|---:|---:|---:|---:|',
  ];

  for (const p of providers) {
    usageLines.push(
      `| **${p.provider}** | ${p.runs} | ${p.inputTokens.toLocaleString()} | ${p.cachedInputTokens.toLocaleString()} | ${p.outputTokens.toLocaleString()} | **${p.totalTokens.toLocaleString()}** | **$${p.equivUsd.toFixed(4)}** | ${p.durationSec.toFixed(1)}s |`
    );
  }
  usageLines.push(
    `| **GRAND TOTAL** | ${rows.length} | ${grandIn.toLocaleString()} | ${grandCache.toLocaleString()} | ${grandOut.toLocaleString()} | **${grandTotal.toLocaleString()}** | **$${grandUsd.toFixed(4)}** | — |`
  );

  usageLines.push(
    '',
    '## Per-Task Ledger',
    '',
    '| Timestamp | Wave | Task | Provider | Model | Effort | Status | Duration | In Tokens | Cached | Out Tokens | Equiv USD |',
    '|---|---|---|---|---|---|---|---:|---:|---:|---:|---:|'
  );
  for (const r of rows) {
    usageLines.push(
      `| ${String(r.finishedAt || '').slice(11, 19)} | W${r.wave} | \`${r.taskId}\` | ${r.provider} | \`${r.model}\` | ${r.effort} | ${r.status} | ${Number(r.durationSec || 0).toFixed(1)}s | ${Number(r.inputTokens || 0).toLocaleString()} | ${Number(r.cachedInputTokens || 0).toLocaleString()} | ${Number(r.outputTokens || 0).toLocaleString()} | $${Number(r.equivUsd || 0).toFixed(4)} |`
    );
  }
  fs.writeFileSync(USAGE_MD, usageLines.join('\n') + '\n', 'utf8');
}

function checkViteAlive() {
  return new Promise((resolve) => {
    const req = http.get('http://127.0.0.1:5173', { timeout: 500 }, (res) => {
      res.resume();
      resolve(res.statusCode >= 200 && res.statusCode < 500);
    });
    req.on('error', () => resolve(false));
    req.on('timeout', () => {
      req.destroy();
      resolve(false);
    });
  });
}

async function renderTerminalFrame(clearScreen) {
  const state = readState();
  const rows = readUsageRows();
  const providers = aggregateByProvider(rows, state.tasks);
  const viteUp = await checkViteAlive();

  const tasks = Object.values(state.tasks || {}).sort((a, b) => {
    if (Number(a.wave || 0) !== Number(b.wave || 0)) return Number(a.wave || 0) - Number(b.wave || 0);
    return String(a.taskId).localeCompare(String(b.taskId));
  });

  const doneCount = tasks.filter((t) => t.status === 'done').length;
  const runCount = tasks.filter((t) => t.status === 'running').length;
  const failCount = tasks.filter((t) => t.status === 'failed').length;
  const grandTotal = providers.reduce((s, p) => s + p.totalTokens, 0);
  const grandUsd = providers.reduce((s, p) => s + p.equivUsd, 0);

  const out = [];
  if (clearScreen) out.push('\x1b[2J\x1b[H');
  out.push(`=== LOADCRAFT 3D LIVE BUILD DASHBOARD ===`);
  out.push(
    `Wave: W${state.currentWave} | Done: ${doneCount} | Running: ${runCount} | Failed: ${failCount} | Preview: ${viteUp ? 'LIVE http://localhost:5173' : 'waiting (starts after W1)'}`
  );
  out.push(`Total Tokens: ${grandTotal.toLocaleString()} | Equiv API USD: $${grandUsd.toFixed(4)} (Subs = $0 marginal)`);
  out.push('');
  out.push('PROVIDER TOTALS:');
  if (!providers.length) {
    out.push('  (no completed or active tasks yet)');
  } else {
    for (const p of providers) {
      out.push(
        `  ${p.provider.padEnd(10)} runs=${String(p.runs).padEnd(3)} in=${String(p.inputTokens).padEnd(9)} cache=${String(p.cachedInputTokens).padEnd(9)} out=${String(p.outputTokens).padEnd(8)} $${p.equivUsd.toFixed(4)}`
      );
    }
  }
  out.push('');
  out.push('TASKS:');
  if (!tasks.length) {
    out.push('  Waiting for Wave 0 to start...');
  } else {
    for (const t of tasks) {
      const icon = t.status === 'done' ? '[OK]' : t.status === 'running' ? '[..]' : t.status === 'failed' ? '[!!]' : '[  ]';
      const dur = t.status === 'running' && t.startedAt
        ? `${((Date.now() - Date.parse(t.startedAt)) / 1000).toFixed(0)}s`
        : `${Number(t.durationSec || 0).toFixed(0)}s`;
      out.push(
        `  ${icon} W${t.wave} ${String(t.taskId).padEnd(18)} ${`${t.provider}/${t.model}`.padEnd(26)} ${dur.padStart(5)}  tok=${String(t.totalTokens || 0).padStart(7)}  $${Number(t.equivUsd || 0).toFixed(3)}`
      );
    }
  }
  if ((state.events || []).length) {
    out.push('');
    out.push('RECENT EVENTS:');
    for (const ev of state.events.slice(-5)) out.push(`  ${ev}`);
  }
  process.stdout.write(out.join('\n') + '\n');
}

const isCli = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isCli) {
  const once = process.argv.includes('--once');
  if (once) {
    regenerateMarkdownReports();
    await renderTerminalFrame(false);
    process.exit(0);
  } else {
    await renderTerminalFrame(true);
    setInterval(() => {
      renderTerminalFrame(true).catch(() => {});
    }, 2500);
  }
}

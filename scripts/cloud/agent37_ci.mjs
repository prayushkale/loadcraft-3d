#!/usr/bin/env node
/**
 * LoadCraft 3D — Agent37 Cloud Sandbox CI / Build / Stress Runner
 *
 * Offloads heavy CPU/RAM jobs (full monorepo `pnpm typecheck && pnpm test && pnpm build`,
 * 1,000-item engine stress/fuzz benchmarks) onto a persistent Agent37 Linux sandbox so the
 * local Mac stays completely responsive.
 *
 * Auth: reads AGENT37_API_KEY env var or ~/.config/agent37/config.json ({ "apiKey": "..." }).
 *
 * Usage:
 *   node scripts/cloud/agent37_ci.mjs --wave 2 --task W2-agent37-ci --cmd "pnpm typecheck && pnpm test && pnpm build"
 *   node scripts/cloud/agent37_ci.mjs --destroy   # tear down cached sandbox after Wave 4
 */

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { recordCloudEvent } from '../dashboard.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const LOGS_DIR = path.join(ROOT, 'logs');
const INSTANCE_CACHE = path.join(LOGS_DIR, '.agent37-instance');
const MGMT_BASE = 'https://api.agent37.com/v1';
const SANDBOX_BASE = 'https://sandbox.agent37.app/v1';

function parseArgs(argv) {
  const out = {};
  for (let i = 2; i < argv.length; i++) {
    if (argv[i].startsWith('--')) {
      const k = argv[i].slice(2);
      const next = argv[i + 1];
      if (!next || next.startsWith('--')) {
        out[k] = true;
      } else {
        out[k] = next;
        i++;
      }
    }
  }
  return out;
}

function loadApiKey() {
  if (process.env.AGENT37_API_KEY) return process.env.AGENT37_API_KEY.trim();
  const cfgPath = path.join(os.homedir(), '.config', 'agent37', 'config.json');
  if (fs.existsSync(cfgPath)) {
    const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
    if (parsed.apiKey) return String(parsed.apiKey).trim();
  }
  throw new Error('Missing Agent37 API key (checked AGENT37_API_KEY and ~/.config/agent37/config.json).');
}

async function mgmtFetch(apiKey, method, route, body) {
  const res = await fetch(`${MGMT_BASE}${route}`, {
    method,
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Agent37 ${method} ${route} failed (${res.status}): ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : {};
}

async function sandboxExec(apiKey, instanceId, command, timeoutMs = 300000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${SANDBOX_BASE}/instances/${instanceId}/exec`, {
      method: 'POST',
      headers: {
        'X-Agent37-Key': apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ command }),
      signal: controller.signal,
    });
    const text = await res.text();
    if (!res.ok) throw new Error(`Agent37 exec failed (${res.status}): ${text.slice(0, 400)}`);
    return JSON.parse(text);
  } finally {
    clearTimeout(timer);
  }
}

async function ensureInstance(apiKey) {
  fs.mkdirSync(LOGS_DIR, { recursive: true });
  if (fs.existsSync(INSTANCE_CACHE)) {
    const cachedId = fs.readFileSync(INSTANCE_CACHE, 'utf8').trim();
    if (cachedId) {
      try {
        const probe = await sandboxExec(apiKey, cachedId, 'echo alive', 15000);
        if ((probe.exitCode ?? probe.exit_code ?? 0) === 0) {
          console.log(`[agent37] Reusing warm sandbox ${cachedId}`);
          return cachedId;
        }
      } catch {
        console.log(`[agent37] Cached sandbox ${cachedId} unreachable; provisioning fresh instance...`);
      }
    }
  }
  const created = await mgmtFetch(apiKey, 'POST', '/instances', { template: 'agent37-base' });
  const id = created.id || created.instance_id;
  if (!id) throw new Error(`Unexpected Agent37 create response: ${JSON.stringify(created)}`);
  fs.writeFileSync(INSTANCE_CACHE, id + '\n', 'utf8');
  console.log(`[agent37] Provisioned sandbox ${id}`);
  return id;
}

function createWorkspaceTarBase64() {
  const tmpTar = path.join(os.tmpdir(), `loadcraft-sync-${Date.now()}.tar.gz`);
  try {
    execFileSync(
      'tar',
      [
        '-czf',
        tmpTar,
        '--exclude=.git',
        '--exclude=._*',
        '--exclude=.DS_Store',
        '--exclude=node_modules',
        '--exclude=*/node_modules',
        '--exclude=*/*/node_modules',
        '--exclude=logs',
        '--exclude=dist',
        '--exclude=*/dist',
        '--exclude=*/*/dist',
        '.',
      ],
      { cwd: ROOT, env: { ...process.env, COPYFILE_DISABLE: '1' } }
    );
    return fs.readFileSync(tmpTar).toString('base64');
  } finally {
    if (fs.existsSync(tmpTar)) fs.unlinkSync(tmpTar);
  }
}

async function syncWorkspace(apiKey, instanceId) {
  const b64 = createWorkspaceTarBase64();
  const chunkSize = 180_000;
  await sandboxExec(apiKey, instanceId, 'mkdir -p /tmp/lc-sync "$HOME/workspace" && rm -f /tmp/lc-sync/ws.b64');
  for (let offset = 0; offset < b64.length; offset += chunkSize) {
    const chunk = b64.slice(offset, offset + chunkSize);
    await sandboxExec(apiKey, instanceId, `printf '%s' '${chunk}' >> /tmp/lc-sync/ws.b64`);
  }
  const extract = await sandboxExec(
    apiKey,
    instanceId,
    'base64 -d /tmp/lc-sync/ws.b64 | tar -xzf - -C "$HOME/workspace" && rm -f /tmp/lc-sync/ws.b64'
  );
  const rc = extract.exitCode ?? extract.exit_code ?? 0;
  if (rc !== 0) throw new Error(`Workspace extract failed: ${extract.stderr || extract.output || ''}`);
}

async function main() {
  const args = parseArgs(process.argv);
  const apiKey = loadApiKey();

  if (args.destroy) {
    if (fs.existsSync(INSTANCE_CACHE)) {
      const id = fs.readFileSync(INSTANCE_CACHE, 'utf8').trim();
      if (id) {
        await mgmtFetch(apiKey, 'DELETE', `/instances/${id}`).catch(() => {});
        console.log(`[agent37] Destroyed sandbox ${id}`);
      }
      fs.unlinkSync(INSTANCE_CACHE);
    }
    return;
  }

  const cmd = args.cmd || 'pnpm typecheck && pnpm test && pnpm build';
  const wave = String(args.wave ?? '2');
  const taskId = args.task || `W${wave}-agent37-ci`;
  const startedAt = new Date().toISOString();
  const t0 = Date.now();

  const instanceId = await ensureInstance(apiKey);
  console.log(`[agent37] Syncing workspace to sandbox ${instanceId}...`);
  await syncWorkspace(apiKey, instanceId);

  const bootstrapAndRun = [
    'set -euo pipefail',
    'export PATH="$HOME/.local/share/pnpm:$HOME/.nvm/versions/node/$(ls $HOME/.nvm/versions/node 2>/dev/null | tail -1)/bin:$PATH"',
    'export PATH="$HOME/.local/bin:$PATH"',
    'if ! command -v pnpm >/dev/null 2>&1; then npm install -g --prefix "$HOME/.local" pnpm@11 >/dev/null 2>&1; fi',
    'cd "$HOME/workspace"',
    "find . -name '._*' -not -path '*/node_modules/*' -delete",
    'pnpm install --no-frozen-lockfile',
    cmd,
  ].join('\n');

  console.log(`[agent37] Executing remotely: ${cmd}`);
  const scriptB64 = Buffer.from(bootstrapAndRun).toString('base64');
  const result = await sandboxExec(
    apiKey,
    instanceId,
    `echo '${scriptB64}' | base64 -d > /tmp/lc-run.sh && bash /tmp/lc-run.sh`,
    600000
  );
  const stdout = result.stdout || result.output || '';
  const stderr = result.stderr || '';
  const exitCode = Number(result.exitCode ?? result.exit_code ?? 0);
  const durationSec = Number(((Date.now() - t0) / 1000).toFixed(1));

  if (stdout) console.log(stdout);
  if (stderr) console.error(stderr);

  // Rough Agent37 CPU sandbox estimate (~$0.0005/min)
  const estUsd = Number(((durationSec / 60) * 0.0005).toFixed(4));
  recordCloudEvent({
    taskId,
    wave,
    provider: 'agent37',
    model: 'agent37-linux-sandbox',
    effort: 'remote-cpu',
    owner: 'ci',
    status: exitCode === 0 ? 'done' : 'failed',
    exitCode,
    startedAt,
    finishedAt: new Date().toISOString(),
    durationSec,
    equivUsd: estUsd,
    summary: `Remote CI (${cmd.slice(0, 45)}) rc=${exitCode} in ${durationSec}s`,
  });

  if (exitCode !== 0) process.exit(exitCode);
}

main().catch((err) => {
  console.error(`[agent37] Error: ${err.message}`);
  process.exit(1);
});

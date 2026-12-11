#!/usr/bin/env node
/**
 * 0-Token Deterministic Wave Committer
 *
 * Commits verified wave deliverables cleanly without burning LLM tokens,
 * blocks accidental secret commits (.env, *.pem, *.key), and logs a 0-token
 * audit entry to logs/usage.jsonl.
 *
 * Usage:
 *   node scripts/wave-commit.mjs --wave 1 --message "feat: complete Wave 1 engine physics, worker API and web store"
 */

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { recordCloudEvent } from './dashboard.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function parseArgs(argv) {
  const out = {};
  for (let i = 2; i < argv.length; i++) {
    if (argv[i].startsWith('--')) {
      const k = argv[i].slice(2);
      out[k] = argv[i + 1];
      i++;
    }
  }
  return out;
}

const args = parseArgs(process.argv);
const wave = args.wave ?? '0';
const message = args.message;
if (!message) {
  console.error('Usage: node scripts/wave-commit.mjs --wave <n> --message "<commit msg>"');
  process.exit(2);
}

const run = (cmd, cmdArgs) =>
  execFileSync(cmd, cmdArgs, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();

if (!fs.existsSync(path.join(ROOT, '.git'))) {
  run('git', ['init']);
  run('git', ['branch', '-M', 'main']);
}

const statusBefore = run('git', ['status', '--porcelain']);
if (!statusBefore) {
  console.log('[wave-commit] Nothing to commit (working tree clean).');
  process.exit(0);
}

// Guard against staging secrets or ephemeral runtime logs
const forbidden = statusBefore
  .split('\n')
  .map((l) => l.slice(3).trim())
  .filter((f) => /(^|\/)\.env($|\.(?!example))|\.pem$|\.key$|modal\.toml$/i.test(f));

if (forbidden.length > 0) {
  console.error(`[wave-commit] Refusing to commit potential secret files: ${forbidden.join(', ')}`);
  process.exit(1);
}

// logs/tasks, logs/state.json, logs/artifacts are covered by .gitignore
run('git', ['add', '-A']);
const staged = run('git', ['diff', '--cached', '--name-only']);
if (!staged) {
  console.log('[wave-commit] No non-log files staged.');
  process.exit(0);
}

run('git', ['commit', '-m', message, '-m', 'Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>']);
const sha = run('git', ['rev-parse', '--short', 'HEAD']);
console.log(`[wave-commit] Committed ${sha}: ${message}`);

recordCloudEvent({
  taskId: `W${wave}-commit`,
  wave,
  provider: 'script',
  model: 'git-commit-0tok',
  effort: '0-token',
  owner: 'git',
  status: 'done',
  durationSec: 0.2,
  equivUsd: 0,
  summary: `Committed ${sha}: ${message}`,
});

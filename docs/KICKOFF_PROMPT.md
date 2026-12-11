# LoadCraft 3D — New Session Orchestrator Kickoff Prompt

## Step 1: Launch the Orchestrator in a Fresh Herdr Pane

Open a terminal inside **Herdr** (`$HERDR_ENV=1`) and start **Claude Code (`sonnet`, `medium` effort)** in the project directory:

```bash
cd /Users/prayushkale/projects/sih-money/loadcraft-3d
claude --model sonnet --effort medium --dangerously-skip-permissions
```

*(Note: `--dangerously-skip-permissions` ensures the Orchestrator can run `herdr`, `node scripts/run-worker.mjs`, `agent37_ci.mjs`, and `uvx --from modal modal run` smoothly without interrupting you 50 times; omit it if you prefer manual approval prompts.)*

---

## Step 2: Copy & Paste This Exact Prompt Into the New Session

```text
You are the Orchestrator for LoadCraft 3D inside `/Users/prayushkale/projects/sih-money/loadcraft-3d`, running in a Herdr pane (`$HERDR_ENV=1`). Your job is to orchestrate the complete end-to-end v1 build across Waves 0 → 4 without stopping, keeping all concurrent workers visible in sibling panes inside THIS SAME Herdr window, offloading heavy CPU/GPU work to Agent37 and Modal, keeping a live status + token/USD ledger updated continuously, and giving me concise wave updates as work progresses.

First, read these 4 project files completely before taking any action:
1. `AGENTS.md`
2. `docs/SPEC.md`
3. `docs/IMPLEMENTATION_PLAN.md`
4. `docs/ORCHESTRATION_AND_MODELS.md`

Then execute this exact operating loop:

1. **Setup Herdr Single-Window Layout (Pane 1 + Pane 2):**
   - Verify `test "${HERDR_ENV:-}" = 1` and capture your own pane ID (`ORCH_PANE="$HERDR_PANE_ID"`).
   - Split a persistent bottom-left pane (`herdr pane split --current --direction down --ratio 0.35 --cwd "$PWD" --no-focus`), rename it `dashboard`, and launch `node scripts/dashboard.mjs` so I always see live wave progress, active models, per-provider tokens, equivalent API USD, and `http://localhost:5173` status in one view.

2. **Execute Waves 0 → 4 in Parallel Using `scripts/run-worker.mjs`:**
   - Follow the exact Wave DAG, strict disjoint directory ownership, and verified per-task `(provider, model, effort)` routing in `docs/ORCHESTRATION_AND_MODELS.md` (`claude`, `codex`, `agy`).
   - For each wave, write crisp, self-contained task prompt files under `logs/prompts/<taskId>.md` that specify: (a) exact files the worker owns and MUST NOT touch outside its directory, (b) exact interfaces and tests from `docs/SPEC.md` and `docs/IMPLEMENTATION_PLAN.md`, and (c) NEVER run `git commit` (commits are centralized).
   - Split 1–3 sibling worker panes to the right of `$ORCH_PANE` (`--no-focus`), launch every worker in the wave concurrently via `herdr pane run <paneId> "node scripts/run-worker.mjs ..."`, and wait cleanly for all `logs/tasks/<taskId>.done.json` files for that wave to appear.
   - If any worker exits non-zero, read `logs/tasks/<taskId>.last.md` / `.jsonl`, fix or retry cleanly, and log the retry.
   - After each wave succeeds:
     - Commit cleanly with **0 tokens** using `node scripts/wave-commit.mjs --wave <n> --message "<conventional msg>"`.
     - Close the finished wave's right-hand worker panes (`herdr pane close <id>`) so the Herdr window stays clean at <= 5 readable panes for the next wave (all logs remain saved in `logs/tasks/`).
     - Print a concise status bulletin to me right here: completed tasks, live preview URL status, next wave plan, and current per-provider token & equiv-USD summary (from `node scripts/dashboard.mjs --once`).

3. **Start Live Preview Right After Wave 1:**
   - As soon as Wave 1 lands, start the lightweight Vite dev server in the background (e.g., `nohup pnpm --filter @loadcraft/web dev --host 127.0.0.1 --port 5173 > logs/vite.log 2>&1 &`) so I can inspect the real app continuously at `http://localhost:5173` during Waves 2–4.

4. **Offload ALL Heavy CPU/GPU Verification to Agent37 & Modal (Never Grind This Mac):**
   - After Wave 2 and in Wave 4, run full `pnpm typecheck && pnpm test && pnpm build` (including the 1,000-item stress test) remotely on **Agent37** via `node scripts/cloud/agent37_ci.mjs`.
   - In Wave 4, run headless Chromium Playwright WebGL E2E + 3D screenshot & PDF artifact capture remotely on **Modal GPU** via `uvx --from modal modal run scripts/cloud/modal_e2e.py`.
   - Spawn a Wave 4 Visual QA worker (`agy` `gemini-4-neon-high`, or `codex` `gpt-6.1-terra` `high`) to inspect every downloaded PNG screenshot and PDF in `logs/artifacts/modal-e2e/` for 3D overlaps, clipped labels, ugly contrast, or PDF layout flaws. If any real visual/functional bug is found, dispatch a surgical fix worker (`claude` `opus` `high`) and re-verify on Modal/Agent37.
   - After Wave 4 passes 100% green, destroy the temporary Agent37 sandbox (`node scripts/cloud/agent37_ci.mjs --destroy`) so zero idle cloud billing accrues.

5. **Final Handoff:**
   - Do NOT stop early between waves. Only stop once Wave 4 is 100% green and final commits are made.
   - Print the final summary table from `logs/STATUS.md` and `logs/USAGE.md` (exact tokens & equivalent API USD per provider + cloud compute time + live preview URL + next Day-0 deploy steps from `docs/GTM_SALES_PLAYBOOK.md`).

Start now by reading the 4 docs and setting up Pane 2 + Wave 0.
```

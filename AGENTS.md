# LoadCraft 3D — Autonomous Multi-Agent Orchestrator & Worker Guide

> **Purpose:** Execute the complete production-ready v1 build of **LoadCraft 3D** in ONE continuous orchestrated run inside **Herdr** — running parallel waves across **Claude Code**, **Codex**, and **Antigravity**, offloading heavy CPU/GPU work to **Agent37** and **Modal**, and logging exact per-task tokens & equivalent API USD.

## 1. Source of Truth (Read in This Order)
1. **[docs/SPEC.md](./docs/SPEC.md)** — Complete product, domain math, physics invariants, 19-vehicle catalog, 3D rendering, PDF export, Cloudflare Worker + D1 schema, Dodo/Razorpay payment gating, and UI/UX specification.
2. **[docs/ORCHESTRATION_AND_MODELS.md](./docs/ORCHESTRATION_AND_MODELS.md)** — Exact Herdr single-window 2-column layout, Wave 0–4 parallel DAG, verified per-task `(provider, model, effort)` routing matrix, token/cost logging contract, and Modal/Agent37 cloud offload rules.
3. **[docs/IMPLEMENTATION_PLAN.md](./docs/IMPLEMENTATION_PLAN.md)** — Exact monorepo file tree, TypeScript interfaces, wave-mapped Tasks 1–14, TDD assertions, and 6 Review Focus failure modes.
4. **[docs/GTM_SALES_PLAYBOOK.md](./docs/GTM_SALES_PLAYBOOK.md)** — Post-build deployment, pricing ladder, SEO pages, and Day-1 revenue playbook (ensures app copy, pricing tiers, and demo presets stay 100% aligned with GTM).

## 2. Orchestrator & Worker Operating Rules
- **Orchestrator Pane (Pane 1):** `claude --model sonnet --effort medium` running inside Herdr (`$HERDR_ENV=1`). Never stops between waves to ask architectural questions — every decision is already locked in `docs/`.
- **Live Dashboard Pane (Pane 2, Bottom-Left):** Runs `node scripts/dashboard.mjs` permanently so the user always sees live wave progress, per-provider tokens, equivalent API USD, and `http://localhost:5173` live preview status in one Herdr view.
- **Concurrent Worker Panes (Right Column, Max 3 Visible):**
  - Spawned inside the **same Herdr window** via `herdr pane split --no-focus` and launched via `node scripts/run-worker.mjs` (captures live stream + exact JSON token usage + writes `logs/tasks/<taskId>.done.json`).
  - **Strict Disjoint Directory Ownership:** Parallel workers NEVER edit outside their assigned directory and NEVER run `git commit`.
  - **0-Token Centralized Wave Commits:** After each wave passes, the Orchestrator commits cleanly via `node scripts/wave-commit.mjs` and closes/recycles that wave's right-hand worker panes (full logs remain in `logs/tasks/`).
  - **Periodic Chat Updates:** After every wave, the Orchestrator prints a concise progress + provider-token/USD summary directly in Pane 1.

## 3. Cloud Offload Rules (Keep Local Mac Light)
- **NEVER grind the local Mac with heavy CI, 1,000-item stress tests, or headless Chromium WebGL E2E.**
- **Agent37 (`node scripts/cloud/agent37_ci.mjs`):** Runs full monorepo `pnpm typecheck && pnpm test && pnpm build` + 1,000-item stress tests remotely on a persistent Linux sandbox (reuses `~/.config/agent37/config.json`; run `--destroy` after Wave 4).
- **Modal GPU (`uvx --from modal modal run scripts/cloud/modal_e2e.py`):** Runs full Playwright headless Chromium GPU WebGL E2E + captures 3D screenshots & Warehouse PDFs into `logs/artifacts/modal-e2e/` (reuses `~/.modal.toml`).
- **Local Mac Light Tasks Only:** Source edits, targeted fast unit tests during TDD, 0-token git commits, and the single Vite dev server (`http://localhost:5173`, started right after Wave 1 for continuous user preview).

## 4. Verified Local Environment
- `node v26.13.1`, `pnpm 11.15.0`, `uvx`, `herdr`, `claude 2.1.345`, `codex-cli 0.177.0`, `agy 1.5.28`, `agent-browser`
- Existing cloud auth configs: `~/.modal.toml` (Modal) and `~/.config/agent37/config.json` (Agent37)
- Zero `wasm-pack`, zero Docker, zero paid runtime LLM APIs required.

## 5. Mandatory Final Completion Gate
The build is **NOT complete** until ALL of the following pass with exit code `0`:
1. **Agent37 Remote Full CI:** `node scripts/cloud/agent37_ci.mjs --wave 4 --task W4-agent37-final --cmd "pnpm typecheck && pnpm test && pnpm build"`
2. **Modal GPU WebGL E2E & Artifact Capture:** `uvx --from modal modal run scripts/cloud/modal_e2e.py`
3. **Visual 3D & PDF Audit:** Top-tier multimodal worker (`agy` `gemini-4-neon-high` or `codex` `gpt-6.1-terra` `high`) inspects every captured PNG & PDF in `logs/artifacts/modal-e2e/` and confirms zero 3D clipping/overlap, crisp typography, and valid PDF (`%PDF-`, > 15 KB).
4. **Cleanup & Final Report:** `node scripts/cloud/agent37_ci.mjs --destroy`, final 0-token commit, and final `logs/STATUS.md` + `logs/USAGE.md` summary printed to the user.

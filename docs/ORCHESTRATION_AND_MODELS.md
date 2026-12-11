# LoadCraft 3D — Multi-Agent Orchestration, Model Routing & Cloud Compute Spec

> **Design Goal:** Ship the complete, verified v1 MVP as fast as possible while conserving subscription quota across **Claude Code**, **Codex**, and **Antigravity**, offloading ALL heavy CPU/GPU/headless work to **Agent37** and **Modal**, keeping every concurrent worker visible inside **ONE Herdr window**, and logging **exact per-task tokens & equivalent API USD**.

---

## 1. Herdr Single-Window Topology (Max 5 Panes Visible)

Everything runs inside **one single Herdr tab** so you never hunt across tabs or windows:

```text
┌────────────────────────────────┬──────────────────────────────────────────┐
│ [Pane 1] ORCHESTRATOR          │ [Pane 3] WORKER A  (e.g. Codex Astra)    │
│ claude --model sonnet          │ node scripts/run-worker.mjs ...          │
│        --effort medium         │ live streaming progress + token counter  │
│                                ├──────────────────────────────────────────┤
│ Splits/recycles right panes,   │ [Pane 4] WORKER B  (e.g. Antigravity)    │
│ runs wave gates, posts crisp   │ node scripts/run-worker.mjs ...          │
│ progress & token updates here  │ live streaming progress + token counter  │
├────────────────────────────────┼──────────────────────────────────────────┤
│ [Pane 2] LIVE STATUS DASHBOARD │ [Pane 5] WORKER C  (e.g. Claude / Cloud) │
│ node scripts/dashboard.mjs     │ node scripts/run-worker.mjs ...          │
│ Wave progress + Provider token │ (or Agent37 / Modal cloud offload logs)  │
│ & USD ledger + Vite preview    │                                          │
│ URL: http://localhost:5173     │ *Panes 3-5 close & recycle each wave*    │
└────────────────────────────────┴──────────────────────────────────────────┘
```

### Exact Herdr Commands Used by the Orchestrator
1. **Verify Herdr environment:** `test "${HERDR_ENV:-}" = 1` and read `$HERDR_PANE_ID`.
2. **Spawn Pane 2 (Bottom-Left Live Dashboard, once at startup):**
   ```bash
   DASH_PANE=$(herdr pane split --current --direction down --ratio 0.35 --cwd "$PWD" --no-focus | jq -r '.result.pane.pane_id')
   herdr pane rename "$DASH_PANE" "dashboard"
   herdr pane run "$DASH_PANE" "node scripts/dashboard.mjs"
   ```
3. **Spawn Concurrent Worker Panes on the Right (per wave, max 3 panes):**
   ```bash
   W1=$(herdr pane split --pane "$ORCH_PANE" --direction right --ratio 0.58 --cwd "$PWD" --no-focus | jq -r '.result.pane.pane_id')
   W2=$(herdr pane split --pane "$W1" --direction down --ratio 0.66 --cwd "$PWD" --no-focus | jq -r '.result.pane.pane_id')
   W3=$(herdr pane split --pane "$W2" --direction down --ratio 0.50 --cwd "$PWD" --no-focus | jq -r '.result.pane.pane_id')
   ```
4. **Launch Workers in Parallel (non-blocking `herdr pane run`):**
   ```bash
   herdr pane run "$W1" "node scripts/run-worker.mjs --task T3-T4-physics --wave 1 --provider codex --model gpt-6.2-astra --effort high --owner packages/engine --prompt-file logs/prompts/T3-T4.md"
   herdr pane run "$W2" "node scripts/run-worker.mjs --task T8-worker --wave 1 --provider claude --model sonnet --effort medium --owner apps/worker --prompt-file logs/prompts/T8.md"
   herdr pane run "$W3" "node scripts/run-worker.mjs --task T9-T11-store-pdf --wave 1 --provider agy --model gemini-4-carbon-high --owner apps/web --prompt-file logs/prompts/T9-T11.md"
   ```
5. **Wait Cleanly for Wave Completion (Zero Fragile TUI Scraping!):**
   Each worker writes `logs/tasks/<taskId>.done.json` atomically upon exit. The Orchestrator awaits all `.done.json` files for the wave, checks `exitCode === 0`, runs the wave verification gate, commits with `node scripts/wave-commit.mjs` (**0 tokens**), closes Panes `W1/W2/W3` via `herdr pane close <id>` (logs are already permanently saved in `logs/tasks/*.jsonl`!), prints a concise status + token-usage summary to you, and starts the next wave!

---

## 2. Parallel Wave Dependency DAG

```mermaid
flowchart TD
    W0["Wave 0 (Seq): T1+T2 Monorepo Scaffold, Types, 19 Vehicles, 6 Presets\ncodex / gpt-6.2-sol (medium)"]
    W0 --> W1A["Wave 1A: T3+T4 Physics, Crush DAG, Axle Math\ncodex / gpt-6.2-astra (high)\nOwns: packages/engine/src/{physics,verifier,axle}.ts"]
    W0 --> W1B["Wave 1B: T8 Cloudflare Worker + D1 + Dodo/Razorpay\nclaude / sonnet (medium)\nOwns: apps/worker/**"]
    W0 --> W1C["Wave 1C: T9+T11 Web Worker, Store, I/O, PDF Exporter\nagy / gemini-4-carbon-high\nOwns: apps/web/src/{workers,store,io,pdf}/**"]

    W1A --> G1["Wave 1 Gate + 0-Token Commit + Start Live Preview http://localhost:5173"]
    W1B --> G1
    W1C --> G1

    G1 --> W2A["Wave 2A: T5+T6+T7 3D Packer, Bridgestone Tyres, Palletizer, Advisor\ncodex / gpt-6.2-astra (high)\nOwns: packages/engine/src/{packer,tyreSolver,palletizer,advisor,entitlements,index}.ts"]
    G1 --> W2B["Wave 2B: T10 Three.js r186 3D Studio + Tyres + Snapshots\nagy / gemini-4-neon-xhigh\nOwns: apps/web/src/three/**"]
    G1 --> W2C["Wave 2C: T12a 3-Pane Industrial CAD Components & Modals\nclaude / opus (medium)\nOwns: apps/web/src/components/**"]

    W2A --> G2["Wave 2 Gate on Agent37 Remote CI + 0-Token Commit\n(Full interactive 3D app live at http://localhost:5173!)"]
    W2B --> G2
    W2C --> G2

    G2 --> W3A["Wave 3A: T12b+T13a Studio Wiring, Mobile Viewer, App Router + T14a E2E Tests\ncodex / gpt-6.2-sol (medium)\nOwns: apps/web/src/{App.tsx,main.tsx,pages/StudioPage.tsx,pages/WarehouseViewerPage.tsx}, apps/web/e2e/**"]
    G2 --> W3B["Wave 3B: T13b Static Pricing, 4 SEO Calculator Pages, robots.txt, sitemap.xml\nclaude / haiku (low)\nOwns: apps/web/src/pages/{PricingPage.tsx,SeoCalculatorPage.tsx}, apps/web/public/{robots.txt,sitemap.xml}"]

    W3A --> G3["Wave 3 Commit"]
    W3B --> G3

    G3 --> W4A["Wave 4A (Cloud CPU): Full Typecheck + Vitest + 1,000-Item Stress + Prod Build\nAgent37 Remote Sandbox (scripts/cloud/agent37_ci.mjs)"]
    G3 --> W4B["Wave 4B (Cloud GPU): Headless Chromium WebGL E2E + 3D Screenshots + PDF Audit\nModal T4 GPU (uvx --from modal modal run scripts/cloud/modal_e2e.py)"]

    W4A --> W4C["Wave 4C: Visual 3D Render & PDF Inspection\nagy / gemini-4-neon-high (or codex / gpt-6.1-terra high)\n+ Fixes (only if defects found): claude / opus (high)"]
    W4B --> W4C
    W4C --> DONE["Final 0-Token Commit + Destroy Agent37 Sandbox + Final Cost/Token Report"]
```

---

## 3. Verified Per-Task Model, Effort & Compute Routing Matrix

All model slugs below were **verified live** against your installed CLIs (`claude 2.1.345`, `codex-cli 0.177.0`, `agy 1.5.28`):

| Role / Task | Wave | Provider | Exact Model Slug | Effort | Owned Directory (Strict Disjoint) | Heavy Compute Offload | Rationale |
|---|---|---|---|---|---|---|---|
| **Orchestrator** | All | `claude` | `sonnet` | `medium` | `logs/**`, coordination only | Local Herdr Pane 1 | Reliable JSON/Herdr orchestration; preserves Opus/Astra/Neon quota |
| **Git Commits** | All | `script` | `wave-commit.mjs` | `0-token` | git index only | Local (<1s) | Zero tokens burned on deterministic commits |
| **T1 + T2** Scaffold, Types, 19 Vehicles, 6 Presets | W0 | `codex` | `gpt-6.2-sol` | `medium` | root + `packages/engine/src/{types,units,catalog,presets}.ts` | Local (`pnpm install`) | Fast everyday coding model; exact data tables from `SPEC.md` |
| **T3 + T4** Physics, Crush-Weight DAG, Verifier, Axle Math | W1 | `codex` | `gpt-6.2-astra` | `high` | `packages/engine/src/{physics,verifier,axle}.ts` + tests | Quick unit test; full stress on Agent37 | Flagship algorithmic precision for recursive crush-weight math |
| **T8** Cloudflare Worker + D1 + Dodo/Razorpay HMAC | W1 | `claude` | `sonnet` | `medium` | `apps/worker/**` | Fast local Vitest | Clean Hono/WebCrypto/SQL implementation; mid-tier cost |
| **T9 + T11** Web Worker Bridge, Store, Excel/CSV I/O, PDF | W1 | `agy` | `gemini-4-carbon-high` | `high` | `apps/web/src/{workers,store,io,pdf}/**` | None (pure TS) | Balances quota onto Antigravity in parallel with Codex & Claude |
| **T5 + T6 + T7** 3D Packer, Bridgestone Tyre Lacing, Palletizer, Advisor | W2 | `codex` | `gpt-6.2-astra` | `high` | `packages/engine/src/{packer,tyreSolver,palletizer,advisor,entitlements,index}.ts` | **Agent37** runs 1,000-item stress + full engine CI | Hardest 3D computational geometry & tyre herringbone math |
| **T10** Three.js r186 Viewport, Chamfered Tyres, PDF Snapshots | W2 | `agy` | `gemini-4-neon-xhigh` | `xhigh` | `apps/web/src/three/**` | **Modal T4 GPU** renders headless WebGL verification | Top-tier visual/3D geometry model for studio lighting, tyres & leak-free disposal |
| **T12a** 3-Pane Industrial CAD Components & Modals | W2 | `claude` | `opus` | `medium` | `apps/web/src/components/**` | Live Vite HMR (`localhost:5173`) | Highest UI craft & industrial CAD taste (avoids generic AI look) |
| **T12b + T13a + T14a** Studio Wiring, Mobile Viewer, Playwright E2E | W3 | `codex` | `gpt-6.2-sol` | `medium` | `apps/web/src/{App.tsx,main.tsx,pages/StudioPage.tsx,pages/WarehouseViewerPage.tsx}`, `apps/web/e2e/**` | **Modal T4 GPU** runs E2E | Fast, clean integration & deterministic E2E test authoring |
| **T13b** Pricing Page, 4 SEO Calculator Pages, `robots.txt`, `sitemap.xml` | W3 | `claude` | `haiku` | `low` | `apps/web/src/pages/{PricingPage.tsx,SeoCalculatorPage.tsx}`, `apps/web/public/{robots.txt,sitemap.xml}` | None | Low-complexity static SEO & pricing layouts — cheapest model! |
| **W2 & W4 Full CI / Build / 1k-Item Stress** | W2/W4 | `agent37` | `agent37-linux-sandbox` | `remote-cpu` | remote `/workspace` | **Agent37** (`scripts/cloud/agent37_ci.mjs`) | Keeps Mac CPU/RAM completely cool; zero local heavy builds |
| **W4 Headless Chromium GPU E2E + 3D Captures** | W4 | `modal` | `modal-T4-gpu` | `remote-gpu` | remote `/workspace` → `logs/artifacts/modal-e2e/` | **Modal T4 GPU** (`uvx --from modal modal run scripts/cloud/modal_e2e.py`) | Real GPU hardware WebGL E2E + full 3D screenshots & PDF artifact download |
| **W4 Visual 3D & PDF Quality Audit** | W4 | `agy` | `gemini-4-neon-high` | `high` | reads `logs/artifacts/modal-e2e/*` | Inspects Modal PNGs/PDF | Top multimodal model checks rendered 3D containers, tyres, labels & PDF layout |
| **W4 Defect Fix Pass** *(only if audit finds bugs)* | W4 | `claude` | `opus` | `high` | targeted bugfix files only | Re-verified on Modal/Agent37 | Reserve Opus `high` strictly for surgical fixes on real visual/E2E bugs |

> **Quota Fallback Rule:** If any provider hits a temporary 5-hour rate limit mid-wave, the Orchestrator automatically falls back to the equivalent tier on another provider (e.g., `codex/gpt-6.2-astra` ↔ `claude/opus`, `agy/gemini-4-carbon-high` ↔ `codex/gpt-6.2-sol`, `claude/haiku` ↔ `agy/gemini-4-hydrogen-low` or `codex/gpt-6-luna`) and logs the fallback in `logs/STATUS.md`.

---

## 4. Strict Cloud Compute Offload Policy (Modal & Agent37)

**Rule:** Never grind the local MacBook M4 with heavy builds, headless Chromium WebGL, 1,000-item fuzz/stress suites, or video rendering.
1. **Always run on Agent37 (`node scripts/cloud/agent37_ci.mjs`):**
   - Full monorepo `pnpm typecheck && pnpm test && pnpm build` wave gates (Wave 2 & Wave 4)
   - Heavy `packages/engine` 1,000-item stress & fuzz benchmarks
   - Destroy sandbox cleanly after Wave 4 via `node scripts/cloud/agent37_ci.mjs --destroy` so zero idle charges accrue.
2. **Always run on Modal GPU (`uvx --from modal modal run scripts/cloud/modal_e2e.py`):**
   - Full headless Chromium Playwright WebGL E2E suite (`pnpm test:e2e`)
   - High-resolution 3D WebGL screenshot & Warehouse PDF artifact capture (returned into `logs/artifacts/modal-e2e/`)
   - Post-MVP 60fps promo video rendering (Clip A & Clip B for `GTM_SALES_PLAYBOOK.md`)
3. **Allowed Local Lightweight Operations ONLY:**
   - Editing files, fast single-file unit checks during TDD, git commits, and running the single lightweight Vite dev server (`pnpm --filter @loadcraft/web dev`) after Wave 1 so you can preview the live app at `http://localhost:5173`.

---

## 5. Progress Reporting & Token Accounting Contract

- **Live Pane 2 (`node scripts/dashboard.mjs`):** Auto-refreshes every 2.5s inside your Herdr window with active wave, per-task live elapsed time & tokens, per-provider cumulative totals, and `http://localhost:5173` liveness.
- **Persistent Files Updated Continuously:**
  - `logs/usage.jsonl` — Append-only exact machine-readable ledger (1 JSON row per worker run, cloud job, and 0-token commit).
  - `logs/STATUS.md` — Human-readable live status table + recent orchestrator events.
  - `logs/USAGE.md` — Cumulative token breakdown (`Input`, `Cached`, `Output`, `Total`, `Equiv API USD`, `Compute Time`) grouped by provider (`claude`, `codex`, `agy`, `modal`, `agent37`, `script`) + per-task audit ledger.
- **Orchestrator Chat Updates:** At the start and completion of EVERY wave (Waves 0, 1, 2, 3, 4), the Orchestrator prints a concise 8-line progress bulletin directly in Pane 1 showing: what just landed, what's now clickable at `http://localhost:5173`, what's spawning next, and the running token/USD totals per provider!

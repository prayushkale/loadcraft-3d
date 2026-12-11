# LoadCraft 3D Implementation Plan

> **For agentic workers & orchestrator:** Follow [ORCHESTRATION_AND_MODELS.md](./ORCHESTRATION_AND_MODELS.md) for parallel Wave 0 → Wave 4 execution inside Herdr via `scripts/run-worker.mjs`. Parallel workers own strictly disjoint directories and NEVER run `git commit`; the Orchestrator commits once per wave at 0 tokens via `node scripts/wave-commit.mjs`. Heavy full-suite CI/stress runs on **Agent37** (`scripts/cloud/agent37_ci.mjs`) and headless GPU WebGL Playwright E2E + 3D screenshot/PDF verification runs on **Modal T4 GPU** (`uvx --from modal modal run scripts/cloud/modal_e2e.py`). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build and verify LoadCraft 3D — a zero-cost, browser-native 3D Container, Truck & Bridgestone Tyre Load Planner with real physics/axle math, interactive Three.js viewport + manual nudging, multi-page warehouse PDF reports, Excel/CSV import, Cloudflare Worker + D1 licensing (Dodo Payments & Razorpay webhooks), and preloaded SEO calculator routes.

**Architecture:** Three-package `pnpm` TypeScript monorepo: `packages/engine` (100% pure framework-free deterministic 3D packing, tyre cross-lacing, 2-stage palletization, crush-weight physics, CoG/axle equilibrium, and verification auditor), `apps/web` (Vite + React 19 + Tailwind CSS v4 + Three.js r186 + Web Worker solver bridge + jsPDF multi-page visual exporter + SEO routes), and `apps/worker` (Hono on Cloudflare Workers + D1 SQLite for Dodo/Razorpay HMAC webhooks, license verification, and short `/view/:slug` warehouse share links).

**Tech Stack:** TypeScript 5.8 (strict), pnpm 11, Vite 6, React 19, Zustand 5, Tailwind CSS v4, Three.js (`>=0.186.0`), `jspdf` + `jspdf-autotable`, `papaparse`, `read-excel-file`, `lz-string`, `lucide-react`, Hono 4, Cloudflare Workers/D1 (`wrangler` devDependency), Vitest 3, Playwright.

**Spec:** [SPEC.md](./SPEC.md) (read both documents before writing code).

## Global Constraints

- Internal units strictly `mm` and `kg`; right-handed axes `+X` bulkhead→door, `+Y` floor→ceiling, `+Z` left→right wall; `EPS = 0.01`.
- TypeScript `strict: true` across all workspaces; zero `any` in `packages/engine` and `apps/worker`.
- Zero `wasm-pack`, zero Docker, zero paid runtime API keys required to build, test, or run locally.
- Three.js r186 compliance: use `THREE.PCFShadowMap` (never `PCFSoftShadowMap`), `THREE.Timer` (never `THREE.Clock`), `renderer.setAnimationLoop` (never raw `requestAnimationFrame`), and complete geometry/material/texture `.dispose()` on teardown.
- `pnpm typecheck`, `pnpm test`, `pnpm build`, and `pnpm test:e2e` must all exit 0 with zero console errors.

## Review Focus

1. **Door-clearance vs internal-width mismatch:** Item fits internal width (`2352 mm`) but exceeds door width (`2340 mm`) or usable height (`heightMm - chimneyGapMm`) → must report in `unplaced[]` with `'door_clearance'` or `'oversized_for_container'` (pinned in Task 3 & Task 5).
2. **Cumulative recursive crush-weight violation:** Stacked items whose combined weight exceeds a lower box's `maxLoadOnTopKg` → must reject placement onto that column (pinned in Task 3).
3. **Multi-stop LIFO door ordering:** Stop 1 items must average strictly closer to rear door (`+X`) than Stop 2 items so drivers unload Stop 1 first (pinned in Task 5).
4. **India 32ft SXL overweight trap:** 10,000 kg cargo in `in-32ft-sxl` (`7,500 kg` max) → must cap weight `<= 7,500 kg`, mark overflow as `'weight_limit'`, and advisor must recommend `in-32ft-mxl` (pinned in Task 7).
5. **Bridgestone tyre cross-lacing density & chimney clearance:** Packing 150 tyres respects `chimneyGapMm` top clearance, zero out-of-bounds, compares `vertical`/`horizontal`/`cross_laced`, and cross-lacing achieves `>=` count vs naive grid (pinned in Task 6).
6. **Empty manifest & 1,000-item scale + zero WebGL leak:** Empty manifest produces `0%` without `NaN`; 1,000-item manifest solves in `< 2000ms` with `verificationPassed === true`; repeated re-packs in 3D do not leak GPU geometries/materials (pinned in Task 7, Task 10, Task 14).

---

## Complete Monorepo File Structure

```text
loadcraft-3d/
├── AGENTS.md
├── .gitignore
├── .env.example
├── package.json
├── pnpm-workspace.yaml
├── tsconfig.base.json
├── docs/
│   ├── SPEC.md
│   ├── IMPLEMENTATION_PLAN.md
│   ├── ORCHESTRATION_AND_MODELS.md
│   ├── KICKOFF_PROMPT.md
│   └── GTM_SALES_PLAYBOOK.md
├── scripts/
│   ├── pricing-table.mjs          # Pre-built equivalent API USD rates
│   ├── run-worker.mjs             # Pre-built Herdr-pane live streaming + token logger
│   ├── dashboard.mjs              # Pre-built Pane 2 live status & token/USD dashboard
│   ├── wave-commit.mjs            # Pre-built 0-token wave committer
│   └── cloud/
│       ├── modal_e2e.py           # Pre-built Modal T4 GPU WebGL E2E + screenshot/PDF runner
│       └── agent37_ci.mjs         # Pre-built Agent37 remote Linux CI/stress/build runner
├── logs/                          # Runtime logs, STATUS.md, USAGE.md, usage.jsonl (gitignored tasks/state)
├── packages/
│   └── engine/
│       ├── package.json
│       ├── tsconfig.json
│       ├── vitest.config.ts
│       └── src/
│           ├── index.ts
│           ├── types.ts
│           ├── units.ts
│           ├── catalog.ts
│           ├── presets.ts
│           ├── physics.ts
│           ├── axle.ts
│           ├── packer.ts
│           ├── tyreSolver.ts
│           ├── palletizer.ts
│           ├── advisor.ts
│           ├── entitlements.ts
│           ├── verifier.ts
│           └── __tests__/
│               ├── units.test.ts
│               ├── catalog.test.ts
│               ├── physics.test.ts
│               ├── axle.test.ts
│               ├── packer.test.ts
│               ├── tyreSolver.test.ts
│               ├── palletizer.test.ts
│               ├── advisor.test.ts
│               └── stress.test.ts
├── apps/
│   ├── worker/
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   ├── vitest.config.ts
│   │   ├── wrangler.toml
│   │   ├── migrations/
│   │   │   └── 0001_init.sql
│   │   └── src/
│   │       ├── index.ts
│   │       ├── crypto.ts
│   │       ├── db.ts
│   │       ├── providers.ts
│   │       └── __tests__/
│   │           └── worker.test.ts
│   └── web/
│       ├── package.json
│       ├── tsconfig.json
│       ├── vite.config.ts
│       ├── playwright.config.ts
│       ├── index.html
│       ├── public/
│       │   ├── _redirects
│       │   ├── favicon.svg
│       │   └── sample-manifest.csv
│       ├── e2e/
│       │   └── app.spec.ts
│       └── src/
│           ├── main.tsx
│           ├── index.css
│           ├── App.tsx
│           ├── store/
│           │   ├── usePlannerStore.ts
│           │   └── shareCodec.ts
│           ├── workers/
│           │   ├── solver.worker.ts
│           │   └── solverClient.ts
│           ├── io/
│           │   ├── importers.ts
│           │   └── exporters.ts
│           ├── three/
│           │   ├── ViewportController.ts
│           │   ├── containerMesh.ts
│           │   └── cargoMeshes.ts
│           ├── pdf/
│           │   └── pdfExporter.ts
│           ├── components/
│           │   ├── TopBar.tsx
│           │   ├── WelcomeStrip.tsx
│           │   ├── VehiclePanel.tsx
│           │   ├── CargoPanel.tsx
│           │   ├── SettingsPanel.tsx
│           │   ├── ViewportCanvas.tsx
│           │   ├── ViewportHUD.tsx
│           │   ├── StepPlayer.tsx
│           │   ├── ManualEditOverlay.tsx
│           │   ├── TelemetryRail.tsx
│           │   ├── AxleLoadCard.tsx
│           │   ├── TyreCompareCard.tsx
│           │   ├── BulkImportModal.tsx
│           │   ├── BestVehicleModal.tsx
│           │   ├── ShareModal.tsx
│           │   └── UpgradeModal.tsx
│           └── pages/
│               ├── StudioPage.tsx
│               ├── PricingPage.tsx
│               ├── WarehouseViewerPage.tsx
│               └── SeoCalculatorPage.tsx
```

---

## Task 1: Workspace & Monorepo Scaffolding

- **Wave:** Wave 0 (Sequential Foundation)
- **Assigned Agent:** `codex` · `gpt-6.2-sol` · `medium`
- **Owned Paths:** root configs, `packages/engine/package.json|tsconfig.json|vitest.config.ts`, `apps/worker/package.json|tsconfig.json|vitest.config.ts|wrangler.toml`, `apps/web/package.json|tsconfig.json|vite.config.ts|playwright.config.ts|index.html|public/*|src/index.css`
- **Git Rule:** Do NOT run `git commit`; Orchestrator commits Wave 0 via `node scripts/wave-commit.mjs`.

**Files:**
- Create: `.gitignore`, `.env.example`, `pnpm-workspace.yaml`, `package.json`, `tsconfig.base.json`
- Create: `packages/engine/package.json`, `packages/engine/tsconfig.json`, `packages/engine/vitest.config.ts`
- Create: `apps/worker/package.json`, `apps/worker/tsconfig.json`, `apps/worker/vitest.config.ts`, `apps/worker/wrangler.toml`
- Create: `apps/web/package.json`, `apps/web/tsconfig.json`, `apps/web/vite.config.ts`, `apps/web/playwright.config.ts`, `apps/web/index.html`, `apps/web/public/_redirects`, `apps/web/public/favicon.svg`, `apps/web/src/index.css`

**Interfaces:**
- Produces root scripts: `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm dev`, `pnpm test:e2e`.

- [ ] **Step 1: Initialize git repo inside `loadcraft-3d/`**
  Run: `git init && git branch -M main`
  Expected: Initialized empty Git repository in `.../loadcraft-3d/.git/`.

- [ ] **Step 2: Create root workspace manifests & TypeScript base config**
  - `pnpm-workspace.yaml` with `packages: ['packages/*', 'apps/*']`.
  - Root `package.json` with scripts delegating via `pnpm -r`:
    - `typecheck`: `pnpm -r run typecheck`
    - `test`: `pnpm --filter @loadcraft/engine test && pnpm --filter @loadcraft/worker test`
    - `build`: `pnpm --filter @loadcraft/engine build && pnpm --filter @loadcraft/web build && pnpm --filter @loadcraft/worker typecheck`
    - `test:e2e`: `pnpm --filter @loadcraft/web test:e2e`
  - `tsconfig.base.json` with `target: "ES2022"`, `module: "ESNext"`, `moduleResolution: "Bundler"`, `strict: true`, `noUncheckedIndexedAccess: true`, `skipLibCheck: true`.
  - `.env.example` documenting `VITE_API_BASE_URL`, `VITE_ENABLE_TEST_UNLOCK`, `DODO_API_KEY`, `DODO_WEBHOOK_SECRET`, `DODO_PRODUCT_DAY_PASS`, `DODO_PRODUCT_PRO_MONTHLY`, `DODO_PRODUCT_PRO_ANNUAL`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `LICENSE_SIGNING_SECRET`.

- [ ] **Step 3: Create workspace `package.json` and configs for `packages/engine`, `apps/worker`, and `apps/web`**
  - `packages/engine`: name `@loadcraft/engine`, exports `./src/index.ts`, devDeps `typescript`, `vitest`.
  - `apps/worker`: name `@loadcraft/worker`, deps `hono`, devDeps `wrangler`, `@cloudflare/workers-types`, `typescript`, `vitest`. `wrangler.toml` defines `d1_databases` binding `DB` (`database_name = "loadcraft-db"`).
  - `apps/web`: name `@loadcraft/web`, deps `@loadcraft/engine: workspace:*`, `react`, `react-dom`, `zustand`, `three`, `jspdf`, `jspdf-autotable`, `papaparse`, `read-excel-file`, `lz-string`, `lucide-react`; devDeps `@vitejs/plugin-react`, `vite`, `tailwindcss`, `@tailwindcss/vite`, `@types/react`, `@types/react-dom`, `@types/three`, `@types/papaparse`, `typescript`, `@playwright/test`.
  - `apps/web/public/_redirects`: `/* /index.html 200` (Cloudflare Pages SPA fallback).

- [ ] **Step 4: Install workspace dependencies (lightweight local install; Playwright browser runs on Modal GPU!)**
  Run: `pnpm install`
  Expected: Exit 0, `node_modules` installed cleanly. (Do NOT download heavy local Chromium unless running local debug; Modal GPU image already includes Playwright Chromium.)

- [ ] **Step 5: Hand off to Orchestrator for Wave 0 0-token commit** (after Task 2 passes).

---

## Task 2: Domain Types, Unit Converters, Verified 19-Vehicle Catalog & 6 Demo Presets

- **Wave:** Wave 0 (Combined with Task 1 in same Wave 0 worker so all downstream waves share frozen `types.ts` & `catalog.ts`!)
- **Assigned Agent:** `codex` · `gpt-6.2-sol` · `medium`
- **Owned Paths:** `packages/engine/src/{types,units,catalog,presets}.ts`, `packages/engine/src/__tests__/{units,catalog}.test.ts`

**Files:**
- Create: `packages/engine/src/types.ts`, `packages/engine/src/units.ts`, `packages/engine/src/catalog.ts`, `packages/engine/src/presets.ts`
- Test: `packages/engine/src/__tests__/units.test.ts`, `packages/engine/src/__tests__/catalog.test.ts`

**Interfaces:**
- Produces: all interfaces in `SPEC.md §2.2`, plus:
  - `toMm(value: number, unit: DisplayLengthUnit): number`
  - `fromMm(mm: number, unit: DisplayLengthUnit): number`
  - `toKg(value: number, unit: DisplayWeightUnit): number`
  - `fromKg(kg: number, unit: DisplayWeightUnit): number`
  - `formatLength(mm: number, unit: DisplayLengthUnit): string`
  - `formatWeight(kg: number, unit: DisplayWeightUnit): string`
  - `VEHICLE_CATALOG: readonly ContainerSpec[]` (all 19 vehicles from `SPEC.md §3`)
  - `getContainerById(id: string): ContainerSpec | undefined`
  - `DEMO_PRESETS: readonly DemoPreset[]` (6 presets: `export-40hc-mixed`, `bridgestone-tyres-32mxl`, `india-fmcg-multistop-17ft`, `drums-pallets-20gp`, `india-overweight-32sxl`, `multi-container-export`)

- [ ] **Step 1: Write failing tests in `units.test.ts` and `catalog.test.ts`**
  ```ts
  // units.test.ts
  test('converts mm/cm/m/in/ft round-trip within 0.01mm', () => {
    expect(toMm(12, 'in')).toBeCloseTo(304.8, 2);
    expect(toMm(1, 'ft')).toBeCloseTo(304.8, 2);
    expect(fromMm(2540, 'in')).toBeCloseTo(100, 2);
    expect(toKg(100, 'lb')).toBeCloseTo(45.3592, 3);
    expect(fromKg(1000, 'lb')).toBeCloseTo(2204.62, 1);
  });

  // catalog.test.ts
  test('all 19 vehicles have valid dimensions, door <= internal, positive wheelbase', () => {
    expect(VEHICLE_CATALOG.length).toBeGreaterThanOrEqual(19);
    for (const v of VEHICLE_CATALOG) {
      expect(v.doorWidthMm).toBeLessThanOrEqual(v.widthMm);
      expect(v.doorHeightMm).toBeLessThanOrEqual(v.heightMm);
      expect(v.axleSpec.rearAxleXMm).toBeGreaterThan(v.axleSpec.frontAxleXMm);
      expect(v.maxPayloadKg).toBeGreaterThan(0);
    }
    expect(getContainerById('iso-40ft-hc')?.heightMm).toBe(2698);
    expect(getContainerById('in-32ft-sxl')?.maxPayloadKg).toBe(7500);
    expect(getContainerById('in-32ft-mxl')?.maxPayloadKg).toBe(16000);
  });

  test('all 6 demo presets reference valid catalog vehicles and positive quantities', () => {
    expect(DEMO_PRESETS).toHaveLength(6);
    for (const p of DEMO_PRESETS) {
      expect(getContainerById(p.containerId)).toBeDefined();
      expect(p.items.length).toBeGreaterThan(0);
    }
  });
  ```

- [ ] **Step 2: Run tests to verify they fail**
  Run: `pnpm --filter @loadcraft/engine test`
  Expected: FAIL (modules missing).

- [ ] **Step 3: Implement `types.ts`, `units.ts`, `catalog.ts`, and `presets.ts`**
  - Implement exact vehicle dimensions from `SPEC.md §3` (including `chimneyGapMm: 100` on reefers, `0` on dry boxes).
  - Implement all 6 realistic `DEMO_PRESETS` with high-contrast distinct hex colors (`#2563eb`, `#ea580c`, `#059669`, `#d97706`, `#7c3aed`, `#0891b2`, `#dc2626`).

- [ ] **Step 4: Run tests to verify green**
  Run: `pnpm --filter @loadcraft/engine test`
  Expected: PASS.

- [ ] **Step 5: Orchestrator Wave 0 Gate & 0-Token Commit**
  Run: `node scripts/wave-commit.mjs --wave 0 --message "feat: scaffold monorepo, domain types, 19-vehicle catalog and 6 presets"`

---

## Task 3: Physics Validator, Recursive Crush-Weight DAG & Post-Solve Auditor

- **Wave:** Wave 1A (Runs in parallel with Wave 1B `Task 8` and Wave 1C `Task 9 + Task 11`)
- **Assigned Agent:** `codex` · `gpt-6.2-astra` · `high`
- **Owned Paths:** `packages/engine/src/{physics,verifier,axle}.ts`, `packages/engine/src/__tests__/{physics,axle}.test.ts` (combined T3+T4 worker; do NOT touch `apps/` or run `git commit`)

**Files:**
- Create: `packages/engine/src/physics.ts`, `packages/engine/src/verifier.ts`
- Test: `packages/engine/src/__tests__/physics.test.ts`

**Interfaces:**
- Consumes: `ContainerSpec`, `CargoItemInput`, `PlacedItem`, `PackOptions`, `RotationCode`, `ContainerLoadResult`.
- Produces:
  - `EPS = 0.01`
  - `getAllowedRotations(item: CargoItemInput): Array<{ rotation: RotationCode; dx: number; dy: number; dz: number }>`
  - `overlapAreaXZ(a: BoxBounds, b: BoxBounds): number`
  - `intersectsAABB(a: BoxBounds, b: BoxBounds): boolean`
  - `computeSupportAndLoads(candidate: CandidatePlacement, placed: readonly PlacedItem[], itemsById: Map<string, CargoItemInput>, minSupportRatio: number): SupportCheckResult`
  - `validatePlacement(candidate: CandidatePlacement, container: ContainerSpec, placed: readonly PlacedItem[], itemsById: Map<string, CargoItemInput>, currentWeightKg: number, options: PackOptions): PlacementValidation`
  - `validateManualMove(instanceId: string, nextPos: { x: number; y: number; z: number; dx: number; dy: number; dz: number; rotation: RotationCode }, container: ContainerSpec, placed: readonly PlacedItem[], itemsById: Map<string, CargoItemInput>, options: PackOptions): PlacementValidation`
  - `recomputeCumulativeLoads(placed: PlacedItem[]): void`
  - `verifyContainerLoad(result: ContainerLoadResult, itemsById: Map<string, CargoItemInput>, options: PackOptions): { valid: boolean; errors: string[] }`

- [ ] **Step 1: Write failing unit tests covering all 6 invariants + Review Focus #1 & #2**
  ```ts
  test('rejects item wider than door when enforceDoorClearance is true (Review Focus #1)', () => { ... });
  test('rejects item taller than heightMm - chimneyGapMm', () => { ... });
  test('rejects floating item with < 75% XZ base support', () => { ... });
  test('rejects stacking onto fragile or non-stackable item', () => { ... });
  test('rejects 4th stacked 100kg box when bottom box maxLoadOnTopKg=250 (Review Focus #2)', () => { ... });
  test('rejects placement intersecting container obstacle zone', () => { ... });
  test('verifyContainerLoad catches manually injected overlap or out-of-bounds box', () => { ... });
  ```

- [ ] **Step 2: Run tests to verify fail**
  Run: `pnpm --filter @loadcraft/engine test src/__tests__/physics.test.ts`
  Expected: FAIL.

- [ ] **Step 3: Implement `physics.ts` and `verifier.ts`**
  - Implement proportional downward weight propagation in topological order (highest `y` down to `y = 0`) so stacking chains of arbitrary height enforce `maxLoadOnTopKg` accurately without double-counting!
  - Implement `validateManualMove()` that excludes the moved `instanceId` from `placed`, checks bounds/obstacles/overlaps/gravity/crush-weight, and returns `{ valid, reason?, supportRatio }`.
  - Note for cross-laced tyres (`placed.tyrePatternUsed === 'cross_laced'`): `verifier.ts` validates tyre-center spacing and container bounds (including `heightMm - chimneyGapMm`) rather than axis-aligned bounding-box overlap between interlocked angled tyres.

- [ ] **Step 4: Run tests to verify pass**
  Run: `pnpm --filter @loadcraft/engine test src/__tests__/physics.test.ts`
  Expected: PASS.

- [ ] **Step 5: Continue directly into Task 4 inside Wave 1A worker** (no git commit yet).

---

## Task 4: 3D Center of Gravity & Static Lever-Arm Axle Load Engine

- **Wave:** Wave 1A (same worker as Task 3: `codex` · `gpt-6.2-astra` · `high`)

**Files:**
- Create: `packages/engine/src/axle.ts`
- Test: `packages/engine/src/__tests__/axle.test.ts`

**Interfaces:**
- Consumes: `ContainerSpec`, `PlacedItem[]`.
- Produces:
  - `computeCenterOfGravity(placed: readonly PlacedItem[], container: ContainerSpec): CenterOfGravity`
  - `computeAxleLoad(placed: readonly PlacedItem[], container: ContainerSpec): AxleLoadResult`

- [ ] **Step 1: Write failing tests in `axle.test.ts`**
  ```ts
  test('empty load returns container geometric center and tare-only axle loads without NaN', () => { ... });
  test('single 1000kg mass directly over front axle puts 100% cargo load on front axle', () => { ... });
  test('single 1000kg mass mid-wheelbase splits 50/50 between front and rear axles', () => { ... });
  test('heavy load concentrated at rear triggers overloaded rear axle status', () => { ... });
  test('cargo stacked solely on left wall reports negative lateralOffsetPct and isBalanced=false', () => { ... });
  ```

- [ ] **Step 2: Run tests to verify fail**
  Run: `pnpm --filter @loadcraft/engine test src/__tests__/axle.test.ts`

- [ ] **Step 3: Implement `axle.ts`** following exact equilibrium equations in `SPEC.md §4.2`.

- [ ] **Step 4: Run tests to verify pass**
  Run: `pnpm --filter @loadcraft/engine test src/__tests__/axle.test.ts`

- [ ] **Step 5: Finish Wave 1A** (Orchestrator runs Wave 1 commit via `node scripts/wave-commit.mjs` once 1A+1B+1C complete, then starts live preview `http://localhost:5173`).

---

## Task 5: Multi-Strategy Extreme-Point 3D Packer, LIFO Multi-Stop & Multi-Container Split

- **Wave:** Wave 2A (Runs in parallel with Wave 2B `Task 10` Three.js and Wave 2C `Task 12a` UI components)
- **Assigned Agent:** `codex` · `gpt-6.2-astra` · `high`
- **Owned Paths:** `packages/engine/src/{packer,tyreSolver,palletizer,advisor,entitlements,index}.ts`, `packages/engine/src/__tests__/{packer,tyreSolver,palletizer,advisor,stress}.test.ts` (combined T5+T6+T7 worker; do NOT touch `apps/` or run `git commit`)

**Files:**
- Create: `packages/engine/src/packer.ts`
- Test: `packages/engine/src/__tests__/packer.test.ts`

**Interfaces:**
- Consumes: `types.ts`, `physics.ts`, `axle.ts`, `verifier.ts`.
- Produces:
  - `DEFAULT_PACK_OPTIONS: PackOptions`
  - `packSingleContainerBoxes(container: ContainerSpec, units: CargoUnit[], itemsById: Map<string, CargoItemInput>, options: PackOptions): { placed: PlacedItem[]; unplacedUnits: CargoUnit[]; strategyUsed: string }`
  - `packLoadPlan(container: ContainerSpec, items: CargoItemInput[], options?: Partial<PackOptions>): PackResult` (wired to delegate tyres to `tyreSolver.ts` in Task 6 and palletization to `palletizer.ts` in Task 6).

- [ ] **Step 1: Write failing tests in `packer.test.ts`**
  ```ts
  test('packs uniform 1000x1000x1000mm boxes tightly in 20ft container with >= 75% volume utilization and 0 verification errors', () => { ... });
  test('enforces multi-stop LIFO: average X of stop 1 > average X of stop 2 (Review Focus #3)', () => { ... });
  test('respects chimneyGapMm by never placing items above heightMm - chimneyGapMm', () => { ... });
  test('multi-container auto-split spawns 2+ containers when cargo exceeds single container', () => { ... });
  test('single-container mode lists overflow items in unplaced[] with accurate reason', () => { ... });
  test('oversized item does not crash and appears with oversized_for_container or door_clearance', () => { ... });
  ```

- [ ] **Step 2: Run tests to verify fail**
  Run: `pnpm --filter @loadcraft/engine test src/__tests__/packer.test.ts`

- [ ] **Step 3: Implement `packer.ts`**
  - Implement 4 deterministic ordering portfolios + Extreme-Point projection (with floor-drop & wall-projection EPs) + contact/CoG/same-SKU scoring + stop-zone progression + `recomputeCumulativeLoads()` + `verifyContainerLoad()`.
  - Performance cap: prune EP list to top 180 sorted EPs per step so even 1,500 items solve in <400ms deterministically.

- [ ] **Step 4: Run tests to verify pass**
  Run: `pnpm --filter @loadcraft/engine test src/__tests__/packer.test.ts`

- [ ] **Step 5: Continue directly into Task 6 inside Wave 2A worker** (no git commit yet).

---

## Task 6: Bridgestone Tyre Multi-Pattern Solver & 2-Stage Palletizer

- **Wave:** Wave 2A (same worker as Task 5 & 7: `codex` · `gpt-6.2-astra` · `high`)

**Files:**
- Create: `packages/engine/src/tyreSolver.ts`, `packages/engine/src/palletizer.ts`
- Modify: `packages/engine/src/packer.ts` (integrate tyre dispatch and 2-stage palletization)
- Test: `packages/engine/src/__tests__/tyreSolver.test.ts`, `packages/engine/src/__tests__/palletizer.test.ts`

**Interfaces:**
- Consumes: `types.ts`, `physics.ts`, `axle.ts`, `packer.ts`.
- Produces:
  - `solveTyrePattern(container: ContainerSpec, tyreItem: CargoItemInput, pattern: Exclude<TyrePattern, 'auto'>, startXMm?: number): { placed: PlacedItem[]; unplacedQty: number }`
  - `solveTyresAutoCompare(container: ContainerSpec, tyreItems: CargoItemInput[], selectedPattern: TyrePattern): { placed: PlacedItem[]; unplaced: UnplacedItemSummary[]; comparisons: TyrePatternComparison[]; winnerPattern: Exclude<TyrePattern, 'auto'> }`
  - `PALLET_PRESETS: Record<'eur_1200x800' | 'us_1219x1016' | 'india_1200x1000', PalletPreset>`
  - `palletizeCargoItems(items: CargoItemInput[], options: PackOptions): { palletizedItems: CargoItemInput[]; passthroughItems: CargoItemInput[]; palletDetails: PalletBuildSummary[] }`

- [ ] **Step 1: Write failing tests in `tyreSolver.test.ts` and `palletizer.test.ts`**
  ```ts
  // tyreSolver.test.ts (Review Focus #5)
  test('compares vertical, horizontal hex, and cross_laced patterns for 205/55R16 tyres in 32ft MXL', () => {
    const res = solveTyresAutoCompare(in32Mxl, [sampleTyre300Qty], 'auto');
    expect(res.comparisons).toHaveLength(3);
    const cross = res.comparisons.find((c) => c.pattern === 'cross_laced')!;
    const vert = res.comparisons.find((c) => c.pattern === 'vertical')!;
    expect(cross.placedCount).toBeGreaterThanOrEqual(vert.placedCount);
    for (const p of res.placed) {
      expect(p.x + p.dx).toBeLessThanOrEqual(in32Mxl.lengthMm + 0.1);
      expect(p.y + p.dy).toBeLessThanOrEqual(in32Mxl.heightMm - in32Mxl.chimneyGapMm + 0.1);
      expect(p.z + p.dz).toBeLessThanOrEqual(in32Mxl.widthMm + 0.1);
    }
  });
  test('respects chimneyGapMm=200mm top ventilation gap for tyres', () => { ... });
  test('respects maxPayloadKg when tyres hit weight limit before volume limit', () => { ... });

  // palletizer.test.ts
  test('packs 60 cartons onto EUR pallets before loading pallets into 40ft HC container', () => { ... });
  ```

- [ ] **Step 2: Run tests to verify fail**
  Run: `pnpm --filter @loadcraft/engine test src/__tests__/tyreSolver.test.ts src/__tests__/palletizer.test.ts`

- [ ] **Step 3: Implement `tyreSolver.ts`, `palletizer.ts`, and wire into `packer.ts`**
  - Implement all 3 Bridgestone patterns (`vertical`, `horizontal` with hex close packing, `cross_laced` herringbone interlocking with `tiltAngleDeg = 35` and hollow-rim nesting advance) with strict bounds, chimney gap, and max payload enforcement.
  - Wire `packLoadPlan()` so pure-tyre or mixed tyre+box manifests place tyre bays cleanly (and expose `tyreComparisons` on `ContainerLoadResult`), and `palletizeEnabled: true` pre-packs cartons onto pallets before main container packing.

- [ ] **Step 4: Run tests to verify pass**
  Run: `pnpm --filter @loadcraft/engine test`

- [ ] **Step 5: Continue directly into Task 7 inside Wave 2A worker** (no git commit yet).

---

## Task 7: Loading Step Grouper, Smart Advisor, Best-Vehicle Recommender, Entitlements & Stress Tests

- **Wave:** Wave 2A (same worker as Task 5 & 6: `codex` · `gpt-6.2-astra` · `high`)
- **Cloud Offload Note:** Worker writes `stress.test.ts` and verifies fast subset locally; Orchestrator runs full 1,000-item stress & full monorepo build remotely on **Agent37** at the Wave 2 gate (`node scripts/cloud/agent37_ci.mjs --wave 2`).

**Files:**
- Create: `packages/engine/src/advisor.ts`, `packages/engine/src/entitlements.ts`, `packages/engine/src/index.ts`
- Modify: `packages/engine/src/packer.ts` (attach `stepGroups` and `recommendations`)
- Test: `packages/engine/src/__tests__/advisor.test.ts`, `packages/engine/src/__tests__/stress.test.ts`

**Interfaces:**
- Produces:
  - `buildLoadingStepGroups(placed: PlacedItem[]): LoadingStepGroup[]`
  - `generateRecommendations(containers: ContainerLoadResult[], unplaced: UnplacedItemSummary[], items: CargoItemInput[], options: PackOptions): UtilizationRecommendation[]`
  - `compareVehiclesForCargo(items: CargoItemInput[], regionFilter?: VehicleRegion | 'all', options?: Partial<PackOptions>): VehicleFitCandidate[]`
  - `FREE_LIMITS = { maxSkus: 3, maxTotalItems: 40, maxContainers: 1 }`
  - `checkEntitlementGate(items: CargoItemInput[], options: PackOptions, tier: LicenseTier): EntitlementCheckResult`

- [ ] **Step 1: Write failing tests in `advisor.test.ts` and `stress.test.ts`**
  ```ts
  // advisor.test.ts (Review Focus #4)
  test('10,000kg dense cargo in 32ft SXL caps <= 7500kg and recommends 32ft MXL', () => { ... });
  test('under-utilized 40ft HC (30% vol) recommends downsizing to 20ft GP', () => { ... });
  test('buildLoadingStepGroups merges consecutive same-SKU bay placements with monotonically increasing stepIndex', () => { ... });
  test('FREE_LIMITS flags > 3 SKUs or > 40 total items for free tier, passes for day_pass and pro_monthly', () => { ... });

  // stress.test.ts (Review Focus #6)
  test('all 6 DEMO_PRESETS pack with verificationPassed=true and 0 errors', () => { ... });
  test('empty manifest produces 0% utilization and zero NaNs', () => { ... });
  test('1,000-item mixed manifest solves in < 2000ms with verificationPassed=true', () => { ... });
  ```

- [ ] **Step 2: Run tests to verify fail**
  Run: `pnpm --filter @loadcraft/engine test`

- [ ] **Step 3: Implement `advisor.ts`, `entitlements.ts`, barrel `index.ts`, and connect in `packer.ts`**

- [ ] **Step 4: Run full engine test suite & typecheck**
  Run: `pnpm --filter @loadcraft/engine test && pnpm --filter @loadcraft/engine typecheck`
  Expected: 100% PASS, 0 TS errors.

- [ ] **Step 5: Orchestrator Wave 2 Remote CI Gate (Agent37) & 0-Token Commit** (once 2A+2B+2C finish):
  Run: `node scripts/cloud/agent37_ci.mjs --wave 2 --task W2-agent37-ci --cmd "pnpm typecheck && pnpm test"`
  Then: `node scripts/wave-commit.mjs --wave 2 --message "feat: complete Wave 2 3D packing engine, Three.js studio and CAD components"`

---

## Task 8: Cloudflare Worker Backend (Hono + D1 + Dodo/Razorpay Webhooks + Share Links)

- **Wave:** Wave 1B (Runs in parallel with Wave 1A `Task 3+4` and Wave 1C `Task 9+11`)
- **Assigned Agent:** `claude` · `sonnet` · `medium`
- **Owned Paths:** `apps/worker/**` (strictly disjoint; do NOT touch `packages/` or `apps/web/` or run `git commit`)

**Files:**
- Create: `apps/worker/migrations/0001_init.sql`, `apps/worker/src/crypto.ts`, `apps/worker/src/db.ts`, `apps/worker/src/providers.ts`, `apps/worker/src/index.ts`
- Test: `apps/worker/src/__tests__/worker.test.ts`

**Interfaces:**
- Produces HTTP API (`apps/worker/src/index.ts` default export `app`):
  - `GET /api/health`
  - `POST /api/checkout`
  - `GET /api/checkout/claim`
  - `POST /api/webhooks/dodo`
  - `POST /api/webhooks/razorpay`
  - `POST /api/license/verify`
  - `POST /api/shares`
  - `GET /api/shares/:slug`
- Pure helpers in `crypto.ts`: `hmacSha256Hex()`, `hmacSha256Base64()`, `timingSafeEqual()`, `generateLicenseKey()`, `signEntitlementToken()`, `verifyEntitlementToken()`.

- [ ] **Step 1: Write failing tests in `apps/worker/src/__tests__/worker.test.ts`**
  Use an in-memory SQLite-compatible mock `D1Database` adapter for fast deterministic Vitest runs:
  ```ts
  test('GET /api/health returns 200 ok', async () => { ... });
  test('POST /api/webhooks/dodo rejects invalid HMAC signature with 401', async () => { ... });
  test('POST /api/webhooks/dodo valid signature mints active license, updates checkout_sessions for auto-claim, and deduplicates replayed event_id', async () => { ... });
  test('GET /api/checkout/claim returns ready=true with licenseKey and signedToken after webhook completes', async () => { ... });
  test('POST /api/webhooks/razorpay valid signature mints active INR license', async () => { ... });
  test('POST /api/license/verify validates minted key and rejects unknown or expired key', async () => { ... });
  test('POST /api/shares + GET /api/shares/:slug round-trips compressed plan and rejects > 512KB payload', async () => { ... });
  ```

- [ ] **Step 2: Run worker tests to verify fail**
  Run: `pnpm --filter @loadcraft/worker test`

- [ ] **Step 3: Implement `0001_init.sql`, `crypto.ts`, `db.ts`, `providers.ts`, and `index.ts`**
  - Use Web Crypto API (`crypto.subtle`) strictly (zero Node-only `node:crypto` runtime requirement so it runs natively on Cloudflare Workers!).
  - Implement CORS middleware allowing configured origins + localhost dev.
  - Implement Dodo Payments Checkout API call (`POST https://live.dodopayments.com/checkouts` or test endpoint when `DODO_ENV=test`) and Razorpay Payment Links API (`POST https://api.razorpay.com/v1/payment_links`) in `providers.ts` cleanly behind `createCheckoutSession()`.

- [ ] **Step 4: Run worker tests & typecheck**
  Run: `pnpm --filter @loadcraft/worker test && pnpm --filter @loadcraft/worker typecheck`
  Expected: 100% PASS.

- [ ] **Step 5: Finish Wave 1B** (Orchestrator commits after Wave 1 completes).

---

## Task 9: Web Worker Solver Bridge, Zustand Store (Undo/Redo + Share Codec) & Bulk Import/Export I/O

- **Wave:** Wave 1C (Combined with Task 11 in same Wave 1C worker; runs in parallel with 1A & 1B)
- **Assigned Agent:** `agy` · `gemini-4-carbon-high`
- **Owned Paths:** `apps/web/src/{workers,store,io,pdf}/**`, `apps/web/public/sample-manifest.csv` (note: import types from `@loadcraft/engine/src/types` or `@loadcraft/engine`; do NOT run `git commit`)

**Files:**
- Create: `apps/web/src/workers/solver.worker.ts`, `apps/web/src/workers/solverClient.ts`
- Create: `apps/web/src/store/shareCodec.ts`, `apps/web/src/store/usePlannerStore.ts`
- Create: `apps/web/src/io/importers.ts`, `apps/web/src/io/exporters.ts`
- Create: `apps/web/public/sample-manifest.csv`

**Interfaces:**
- `solverClient.solveAsync(container, items, options): Promise<PackResult>` (cancels stale in-flight requests via sequence ID so rapid UI edits never race!).
- `shareCodec.encodePlanToHash(state): string` and `decodePlanFromHash(hash): SharedPlanPayload | null` using `lz-string`.
- `importers.parseTabularText(rawText: string, lengthUnit, weightUnit): ImportParseResult` (handles Excel tab-paste + CSV with smart header normalization: `sku/code`, `name/item/description`, `l/length`, `w/width/diameter`, `h/height/tread`, `weight/wt`, `qty/quantity/count`, `shape`, `stackable`, `fragile`, `max_load`, `stop`).
- `importers.parseExcelFile(file: File, lengthUnit, weightUnit): Promise<ImportParseResult>` using `read-excel-file`.
- `exporters.exportManifestCsv(result: PackResult): string` and `exportManifestJson(result: PackResult): string`.
- `usePlannerStore` state: `container`, `items`, `options`, `packResult`, `isSolving`, `activeContainerIndex`, `selectedInstanceId`, `currentStepCount`, `isPlaying`, `colorMode` (`'sku' | 'stop' | 'weight'`), `xrayMode`, `lengthUnit`, `weightUnit`, `shipmentMeta` (`title`, `reference`, `companyName`, `logoDataUrl`), `license` (`tier`, `key`, `expiresAt`), `historyPast`, `historyFuture`, plus actions (`loadPreset`, `setContainer`, `upsertItem`, `removeItem`, `bulkImportItems`, `nudgeSelectedItem`, `rotateSelectedItem`, `deletePlacedItem`, `undo`, `redo`, `activateLicense`, `saveLocalProject`, `loadLocalProject`).

- [ ] **Step 1: Implement `solver.worker.ts`, `solverClient.ts`, `shareCodec.ts`, `importers.ts`, `exporters.ts`, `sample-manifest.csv`, and `usePlannerStore.ts`**
  - Ensure `usePlannerStore` initializes immediately with `export-40hc-mixed` demo preset and auto-triggers `solveAsync()` so `/` renders a packed 3D container immediately on mount!
  - Persist `savedProjects` and `license` in `localStorage` safely (wrapped in `try/catch`).

- [ ] **Step 2: Verify typecheck**
  Run: `pnpm --filter @loadcraft/web typecheck`
  Expected: PASS (0 errors).

- [ ] **Step 3: Continue directly into Task 11 (`apps/web/src/pdf/pdfExporter.ts`) inside Wave 1C worker.**

---

## Task 10: Three.js r186 Interactive 3D Viewport Controller

- **Wave:** Wave 2B (Runs in parallel with Wave 2A `Task 5+6+7` and Wave 2C `Task 12a`)
- **Assigned Agent:** `agy` · `gemini-4-neon-xhigh` (**Top-tier 3D/visual reasoning model!**)
- **Owned Paths:** `apps/web/src/three/**` (strictly disjoint; do NOT run `git commit`)

**Files:**
- Create: `apps/web/src/three/containerMesh.ts`, `apps/web/src/three/cargoMeshes.ts`, `apps/web/src/three/ViewportController.ts`

**Interfaces:**
- `ViewportController`:
  - `constructor(canvas: HTMLCanvasElement, callbacks: { onSelectInstance: (id: string | null) => void; onHoverInstance: (item: PlacedItem | null, screenPos: { x: number; y: number } | null) => void })`
  - `setPlan(containerLoad: ContainerLoadResult | null, options: { visibleCount: number; colorMode: ColorMode; xrayMode: boolean; selectedInstanceId: string | null; previewGhost?: GhostPreview | null }): void`
  - `setCameraPreset(preset: 'iso' | 'side' | 'top' | 'door' | 'bulkhead'): void`
  - `captureReportSnapshots(containerLoad: ContainerLoadResult): ReportSnapshotBundle` (returns high-res PNG `dataUrl`s for `iso`, `side`, `top`, and up to 6 progressive `stepSnapshots[]` rendered on crisp white studio background, then restores live scene!)
  - `getMemoryStats(): { geometries: number; textures: number; calls: number }`
  - `dispose(): void`

- [ ] **Step 1: Implement `containerMesh.ts`**
  - Build container steel floor with 1m bay ruler lines, translucent side/roof wireframe shell, marked `FRONT BULKHEAD` wall (`X=0`), open hinged `REAR DOORS` frame (`X=L`), optional amber dashed chimney clearance plane (`Y = H - chimneyGapMm`), obstacle red-striped no-go boxes, front/rear axle indicator bars underneath chassis colored by axle status, and 3D Center-of-Gravity glowing marker + vertical plumb line!

- [ ] **Step 2: Implement `cargoMeshes.ts`**
  - Boxes: matte `MeshStandardMaterial` + crisp `EdgesGeometry` (`LineSegments`, `#0f172a` at 0.35 opacity).
  - Pallets: wooden slat deck + 3 bottom runners + cargo body.
  - Cylinders: `CylinderGeometry` oriented per `RotationCode` with metallic rim bands.
  - Tyres: extruded hollow annular ring (`Shape` + circular `Path` hole with subtle bevel) dark rubber tread (`#1e293b`) + inner color-coded sidewall ring + accurate tilt rotation `tiltAngleDeg` for Bridgestone cross-lacing!
  - Support `colorMode`: `'sku'` (item hex), `'stop'` (stop-index color ramp), `'weight'` (blue→amber→red by mass density), plus `xrayMode` (`opacity: 0.35, transparent: true`).
  - Support `InstancedMesh` batching when `placed.length > 250` for boxes of identical dimensions/color, calling `computeBoundingSphere()`.

- [ ] **Step 3: Implement `ViewportController.ts`**
  - Follow `threejs-fundamentals`: `THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: true })`, `THREE.PCFShadowMap`, `THREE.ACESFilmicToneMapping`, `THREE.Timer`, `renderer.setAnimationLoop()`, `ResizeObserver` on parent container, `OrbitControls` with smooth damping, raycasting for hover/click, and complete recursive `.dispose()` on every plan update and unmount.

- [ ] **Step 4: Verify typecheck**
  Run: `pnpm --filter @loadcraft/web typecheck`

- [ ] **Step 5: Finish Wave 2B** (Orchestrator runs Agent37 CI gate + Wave 2 0-token commit once 2A+2B+2C complete).

---

## Task 11: Multi-Page Client-Side Warehouse PDF Report Generator

- **Wave:** Wave 1C (same worker as Task 9: `agy` · `gemini-4-carbon-high`)
- **Owned Paths:** `apps/web/src/pdf/pdfExporter.ts`

**Files:**
- Create: `apps/web/src/pdf/pdfExporter.ts`

**Interfaces:**
- Consumes: `PackResult`, `ReportSnapshotBundle`, `ShipmentMeta`, `DisplayLengthUnit`, `DisplayWeightUnit`, `isPro: boolean`.
- Produces:
  - `generateWarehousePdf(args: PdfExportArgs): Uint8Array` (returns raw PDF bytes AND helper `downloadWarehousePdf(args)` triggers browser download!).

- [ ] **Step 1: Implement `pdfExporter.ts` using `jspdf` + `jspdf-autotable`**
  - **Page 1 (Summary & 3D Views):** Brand header (or custom company name/logo when `isPro`), shipment reference & timestamp, Vehicle spec bar, KPI cards (`Volume % / CBM`, `Weight % / kg`, `Placed / Total`, `Axle Status`), embedded high-res Isometric + Side + Top 3D snapshot images, Center of Gravity & Front/Rear Axle table.
  - **Free tier behavior (`!isPro`):** Renders clean Page 1 summary with subtle diagonal `"LOADCRAFT 3D FREE PREVIEW — UPGRADE FOR FULL STEP-BY-STEP PLAN"` watermark and stops after Page 1.
  - **Pro / Day-Pass behavior (`isPro`):** Zero watermark + adds:
    - **Page 2 (SKU Manifest, Tyre Comparison & Recommendations):** Color-swatch manifest table, unplaced items table (if any), Bridgestone tyre pattern comparison table (if tyres present), advisor savings cards.
    - **Page 3+ (Step-by-Step Warehouse Loading Plan):** Grid of progressive 3D step snapshot thumbnails paired with grouped warehouse instructions (`Step #`, `SKU`, `Qty`, `Stop`, `Bay/Layer`, `[ ] Loaded` checkbox) + Supervisor Name / Date / Seal Number sign-off footer!

- [ ] **Step 2: Verify typecheck**
  Run: `pnpm --filter @loadcraft/web typecheck`

- [ ] **Step 3: Finish Wave 1C** (Orchestrator runs Wave 1 0-token commit + starts live preview `http://localhost:5173`).

---

## Task 12: Complete 3-Pane Industrial CAD Studio UI & Modals

- **Wave:** Wave 2C (Runs in parallel with Wave 2A engine & Wave 2B Three.js)
- **Assigned Agent:** `claude` · `opus` · `medium` (high UI/UX industrial CAD taste)
- **Owned Paths:** `apps/web/src/components/**` (strictly disjoint; do NOT run `git commit`)

**Files:**
- Create: all components in `apps/web/src/components/` (`TopBar.tsx`, `WelcomeStrip.tsx`, `VehiclePanel.tsx`, `CargoPanel.tsx`, `SettingsPanel.tsx`, `ViewportCanvas.tsx`, `ViewportHUD.tsx`, `StepPlayer.tsx`, `ManualEditOverlay.tsx`, `TelemetryRail.tsx`, `AxleLoadCard.tsx`, `TyreCompareCard.tsx`, `BulkImportModal.tsx`, `BestVehicleModal.tsx`, `ShareModal.tsx`, `UpgradeModal.tsx`).

**Interfaces:**
- Every interactive element carries clean semantic `data-testid` attributes for deterministic Playwright E2E testing (`preset-select`, `vehicle-select`, `add-cargo-btn`, `bulk-import-btn`, `best-vehicle-btn`, `export-pdf-btn`, `share-btn`, `upgrade-btn`, `step-slider`, `step-play-btn`, `nudge-x-plus`, `tyre-pattern-cross_laced`, etc.).

- [ ] **Step 1: Build TopBar, WelcomeStrip, and Left Dock (`VehiclePanel`, `CargoPanel`, `SettingsPanel`)**
  - `VehiclePanel`: Region pills (`Global ISO`, `India Trucks`, `NA / EU`, `Custom`), instant spec editing (`L × W × H`, payload, door dims, **Chimney Gap mm**), obstacle add/remove, and 2-Stage Palletization toggle (`EUR`, `US`, `India`).
  - `CargoPanel`: Clean add-SKU form (shape icons `Box / Pallet / Cylinder / Tyre`, dims, weight, qty, orientation, stackable/fragile/maxLoadOnTop, stop #, tyre pattern) + compact editable SKU cards + `Bulk Import (Excel/CSV)` button + `Download Sample CSV`. Enforce Free tier banner cleanly (soft banner showing *"Free plan packs up to 3 SKUs / 40 items — Unlock Unlimited ($9 Day Pass / ₹499)"* when user tries to add SKU #4 or >40 items, still letting them preview or click Unlock!).
  - `SettingsPanel`: Multi-container toggle, Auto-rebalance heavy items toggle, Min support % slider (`60%–100%`), Company branding / logo upload (for Pro PDF), Save/Load local project presets.

- [ ] **Step 2: Build Center 3D Studio (`ViewportCanvas`, `ViewportHUD`, `StepPlayer`, `ManualEditOverlay`)**
  - Wire `ViewportController` via ref + `useEffect` reactive sync to store + keyboard shortcuts (`Space` play/pause, `Ctrl+Z` / `Ctrl+Y` undo/redo, `1–5` camera views).
  - `ManualEditOverlay`: When an item is selected in 3D, display SKU, exact coordinates, weight, load resting above it, nudge controls (`±50mm` X/Z/Y), `Rotate 90°`, `Remove`, with live green/red validation message from `validateManualMove()`.

- [ ] **Step 3: Build Right Telemetry Rail (`TelemetryRail`, `AxleLoadCard`, `TyreCompareCard`)**
  - Display Volume % / CBM, Weight % / kg, Placed/Unplaced counts, interactive visual Axle Load + CoG silhouette gauge, Bridgestone Tyre Pattern Comparison card (`Vertical` vs `Horizontal` vs `Cross-Laced` with 1-click switch!), Advisor recommendation cards (with 1-click "Switch Vehicle"), and clickable Step-by-Step list that seeks the 3D scrubber!

- [ ] **Step 4: Build Modals (`BulkImportModal`, `BestVehicleModal`, `ShareModal`, `UpgradeModal`)**
  - `BulkImportModal`: Tab 1 = **Paste from Excel / Google Sheets** (with live parsed preview table & unit selector); Tab 2 = Upload `.csv` or `.xlsx` file.
  - `BestVehicleModal`: Runs `compareVehiclesForCargo()` across catalog vehicles, renders sorted comparison table (Containers needed, Vol %, Weight %, Axle status, 1-click **"Apply This Vehicle"**).
  - `ShareModal`: Instant zero-server `#plan=...` copy link + optional Cloudflare Worker short `/view/:slug` link + QR code SVG (generated deterministically in pure TS or clean URL display) + **"Open Mobile Warehouse View"** preview button!
  - `UpgradeModal`: Currency toggle (`USD $` / `INR ₹`), 3 clear plan cards (`$9 / ₹499 Day Pass`, `$29/mo / ₹1,999/mo Pro`, `$249/yr / ₹16,999/yr Annual`), Dodo Payments / Razorpay checkout triggers, License Key input box (`LC3D-...`), automatic `?checkout=success&sid=...` claim-polling hook on app load (activates Pro immediately upon redirect and shows the buyer's saved `LC3D-...` key), PLUS test-only `"Unlock Demo Pro"` button strictly gated behind `import.meta.env.VITE_ENABLE_TEST_UNLOCK === 'true'`.

- [ ] **Step 5: Verify typecheck**
  Run: `pnpm --filter @loadcraft/web typecheck`

- [ ] **Step 6: Finish Wave 2C** (Orchestrator runs Agent37 CI gate + Wave 2 0-token commit).

---

## Task 13: Routing, Mobile Warehouse Viewer & High-Intent SEO Calculator Pages

- **Wave:** Wave 3 (Split cleanly across 2 parallel workers!)
  - **Wave 3A (`codex` · `gpt-6.2-sol` · `medium`):** Owns `apps/web/src/{App.tsx,main.tsx,pages/StudioPage.tsx,pages/WarehouseViewerPage.tsx}` + `apps/web/e2e/app.spec.ts` + `apps/web/playwright.config.ts` (combines wiring + E2E test authoring!).
  - **Wave 3B (`claude` · `haiku` · `low`):** Owns `apps/web/src/pages/{PricingPage.tsx,SeoCalculatorPage.tsx}` + `apps/web/public/{robots.txt,sitemap.xml}` (cheapest model for clean static pricing & SEO copy pages!).

**Files:**
- Create: `apps/web/src/pages/StudioPage.tsx`, `apps/web/src/pages/PricingPage.tsx`, `apps/web/src/pages/WarehouseViewerPage.tsx`, `apps/web/src/pages/SeoCalculatorPage.tsx`
- Create: `apps/web/src/App.tsx`, `apps/web/src/main.tsx`, `apps/web/public/robots.txt`, `apps/web/public/sitemap.xml`

**Interfaces:**
- Clean lightweight client-side History API router (zero heavy router dependency needed) supporting:
  - `/` (StudioPage — supports `?preset=<presetId>` & `#plan=<encoded>`)
  - `/pricing` (PricingPage — side-by-side vs EasyCargo $79/mo, USD/INR toggle, License activation, FAQ)
  - `/view/:slug` (WarehouseViewerPage — mobile-first touch-friendly 3D step viewer fetching `/api/shares/:slug` or decoding `#plan=`)
  - `/containers/20ft-container-load-calculator` (SeoCalculatorPage preloaded with `iso-20ft-gp`)
  - `/containers/40ft-hc-container-load-calculator` (SeoCalculatorPage preloaded with `iso-40ft-hc`)
  - `/trucks/32ft-sxl-mxl-load-calculator` (SeoCalculatorPage preloaded with `in-32ft-mxl` + India SXL vs MXL spec guide)
  - `/tyre-truck-loading-calculator` (SeoCalculatorPage preloaded with `bridgestone-tyres-32mxl` + vertical/horizontal/cross-lacing guide)

- [ ] **Step 1: Implement pages, `App.tsx`, `main.tsx`, and `index.html` metadata**
  - Dynamically update `document.title` and `<meta name="description">` per SEO route.
  - Ensure `WarehouseViewerPage` works cleanly on 390px mobile viewports (large touch Prev/Next Step buttons, step instructions card, checkbox checklist, and 3D canvas).

- [ ] **Step 2: Run full typecheck & production build**
  Run: `pnpm typecheck && pnpm build`
  Expected: 0 TypeScript errors, clean `apps/web/dist/` bundle generated.

- [ ] **Step 3: Orchestrator Wave 3 0-Token Commit**
  Run: `node scripts/wave-commit.mjs --wave 3 --message "feat(web): wire studio routes, mobile viewer, SEO pages and Playwright E2E suite"`

---

## Task 14: Cloud-Offloaded E2E (Modal GPU), Remote Full CI (Agent37) & Visual 3D Audit

- **Wave:** Wave 4 (Zero heavy compute on local Mac!)
  - **Wave 4A (Agent37 Remote CPU/RAM):** Full `pnpm typecheck && pnpm test && pnpm build` (incl. 1,000-item stress test) via `node scripts/cloud/agent37_ci.mjs --wave 4 --task W4-agent37-final --cmd "pnpm typecheck && pnpm test && pnpm build"`.
  - **Wave 4B (Modal T4 GPU):** Full headless Chromium WebGL Playwright E2E + high-res 3D screenshot & PDF capture via `uvx --from modal modal run scripts/cloud/modal_e2e.py`.
  - **Wave 4C (Visual QA Worker — `agy` · `gemini-4-neon-high` or `codex` · `gpt-6.1-terra` · `high`):** Inspects every PNG screenshot & downloaded PDF in `logs/artifacts/modal-e2e/` for 3D visual polish, contrast, overlaps, clipped HUD elements, and PDF formatting.
  - **Wave 4D (Surgical Fixer — `claude` · `opus` · `high`, ONLY if Wave 4A/4B/4C report any defect):** Fixes defects and re-runs Modal/Agent37 until 100% green.

**Files:**
- Create: `apps/web/e2e/app.spec.ts` (authored in Wave 3A; MUST save full-page PNG screenshots of `iso-40hc`, `tyre-cross-laced`, `india-32sxl`, `mobile-viewer` AND the generated Pro PDF into `apps/web/e2e-artifacts/` so `modal_e2e.py` returns them to `logs/artifacts/modal-e2e/`!)
- Modify: `apps/web/playwright.config.ts` (launches Vite preview server with `VITE_ENABLE_TEST_UNLOCK=true`; enables WebGL GPU flags when `PW_GPU_MODE=1`)

- [ ] **Step 1: Write comprehensive Playwright E2E tests in `apps/web/e2e/app.spec.ts`**
  Cover ALL user flows with zero console/page error assertions:
  1. Initial `/` load renders WebGL `<canvas>` with non-zero bounding box, displays non-zero Volume % and Weight % KPIs, zero console errors.
  2. Switching to **Bridgestone Tyre Lacing** preset renders the `TyreCompareCard` showing `Vertical`, `Horizontal`, and `Cross-Laced` counts and lets user toggle patterns live.
  3. Switching to **India Overweight 32ft SXL** preset displays weight limit warning + advisor recommendation to switch to `32ft MXL`, and clicking "Switch Vehicle" resolves the warning.
  4. Opening **Bulk Import Modal**, pasting tab-separated Excel rows, importing, and seeing updated KPIs.
  5. Clicking **Best Vehicle Fit** modal renders multi-vehicle comparison table and switches vehicle on click.
  6. Clicking **Export PDF** downloads a valid binary starting with `%PDF-` and size `> 15000` bytes!
  7. Free-to-Pro flow: triggering Upgrade Modal → switching USD/INR → clicking test Pro unlock → verifying Pro badge active and unwatermarked multi-page PDF download (`size > freePdfSize`).
  8. Share link round-trip: generating `#plan=` share link, navigating to `/view/local#plan=...` at mobile viewport (`390×844`), stepping Next/Prev in Warehouse Floor Viewer.
  9. SEO routes (`/pricing`, `/containers/20ft-container-load-calculator`, `/trucks/32ft-sxl-mxl-load-calculator`, `/tyre-truck-loading-calculator`) render cleanly with expected headings and live 3D canvas.

- [ ] **Step 2: Run ALL Cloud Verification Gates in Parallel (Agent37 + Modal GPU)**
  ```bash
  # Pane A (Agent37 remote Linux CI + 1,000-item stress + prod build)
  node scripts/cloud/agent37_ci.mjs --wave 4 --task W4-agent37-final --cmd "pnpm typecheck && pnpm test && pnpm build"
  # Pane B (Modal T4 GPU headless Chromium WebGL E2E + 3D screenshots & PDF return)
  uvx --from modal modal run scripts/cloud/modal_e2e.py
  ```
  Expected: BOTH remote jobs exit `0` with 100% tests passing, 0 console errors, and PNG + PDF artifacts downloaded to `logs/artifacts/modal-e2e/`.

- [ ] **Step 3: Visual 3D & PDF Critique (Top-Level Visual Model) + Cleanup & Final 0-Token Commit**
  - Dispatch visual QA worker (`agy` `gemini-4-neon-high`) to inspect `logs/artifacts/modal-e2e/*.png` & PDF.
  - If any defect is found, fix via `claude` `opus` `high` and re-run Modal/Agent37.
  - Destroy temporary Agent37 sandbox so zero idle billing accrues: `node scripts/cloud/agent37_ci.mjs --destroy`.
  - Final commit: `node scripts/wave-commit.mjs --wave 4 --message "test(e2e): verify full build on Agent37 + Modal GPU and finalize v1"`
  - Print final `logs/STATUS.md` and `logs/USAGE.md` ledger!

---

## Self-Review Verification Checklist (Verified Against `SPEC.md`)
- [x] Every `SIH-2019-T7F1FC088` requirement covered: custom dims, chimney space, max payload, horizontal/vertical/cross-lacing tyre patterns, optimal sequence, under/over-utilization advice.
- [x] Every commercial EasyCargo/Goodloading differentiator covered: 19 ISO + Indian truck presets, Excel paste + `.xlsx`/`.csv`, gravity + recursive crush-weight + CoG + axle loads, multi-stop LIFO, 2-stage palletization, multi-container split, manual 3D nudge with live validation, multi-page 3D-illustrated warehouse PDF, mobile read-only warehouse share link.
- [x] All 6 Review Focus failure modes have explicit unit/E2E tests pinned to owning tasks.
- [x] Payment rails verified for Dec 2026 (Dodo Payments primary MoR + Razorpay optional; Lemon Squeezy excluded).
- [x] 100% executable in ONE uninterrupted autonomous agent run on Prayush's verified macOS toolchain (`node 26`, `pnpm 11`, Chromium Playwright) with `$0` external runtime dependencies.

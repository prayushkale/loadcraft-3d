# How LoadCraft 3D Was Built — Engineering & Architecture Guide

This document explains how LoadCraft 3D works under the hood — from the pure TypeScript 3D packing and multi-axle physics engine, to the hybrid `fal.ai` GLB + parametric Three.js truck renderer, to the multi-agent development workflow that built v1 and the v2 studio revamp.

---

## 1. Architecture Overview

LoadCraft 3D is a three-workspace **pnpm monorepo** with a strict separation between pure computation, WebGL presentation, and optional edge persistence:

```text
loadcraft-3d/
├── packages/engine/     Pure TypeScript solver (0 DOM/WebGL deps, runs in Node & Web Workers)
├── apps/web/            React 19 + Vite 6 + Tailwind v4 + Three.js 3D Studio + Web Worker bridge
└── apps/worker/         Optional Hono + Cloudflare Workers + D1 API (short links + opt-in billing)
```

### Why Pure TypeScript in a Web Worker?
- **Zero WASM/Docker build tax:** Anyone can clone and run `pnpm install && pnpm dev` in seconds on macOS, Linux, or Windows.
- **60 FPS UI Responsiveness:** All packing runs inside `apps/web/src/workers/solver.worker.ts` with request sequence cancellation (`solverClient.ts`), so dragging dimensions or editing quantities never freezes the Three.js orbit camera.
- **Fast Performance:** 1,000 mixed items pack in **~240 ms** (verified in `packages/engine/src/__tests__/stress.test.ts`).

---

## 2. Core Packing & Physics Engine (`packages/engine`)

### Coordinate System & Integer-Millimeter Precision
All internal geometry uses **millimeters (`mm`)** and **kilograms (`kg`)** with a small epsilon (`EPS = 0.5 mm`):
- `+X`: Front bulkhead (`0`) -> Rear loading doors (`lengthMm`)
- `+Y`: Cargo floor (`0`) -> Ceiling (`heightMm`)
- `+Z`: Left wall (`0`) -> Right wall (`widthMm`)

### Physics Invariants (Enforced on Both Auto-Pack & Manual Nudge)
1. **Strict Bounds & Chimney Gap:** Every placed item satisfies `x >= 0`, `x + dx <= lengthMm`, `y + dy <= heightMm - chimneyGapMm`, `z + dz <= widthMm`, and passes through the door opening (`doorWidthMm × doorHeightMm`).
2. **Obstacle Clearance:** Items never intersect wheel-well or refrigeration-unit obstacle AABBs.
3. **Zero AABB Overlap:** Pairwise strict intersection tests guarantee no clipping or interpenetration.
4. **Gravity Base Support (`>= 75%`):** Elevated items (`y > 0`) must have at least 75% of their bottom footprint supported by items whose tops touch `y`.
5. **Stackability, Fragility & Cumulative Crush Limits:** `recomputeCumulativeLoads()` propagates downward weight loads proportionally across supporting footprints and rejects any placement that exceeds `maxLoadOnTopKg` or `maxStackLayers`, or rests on a fragile/non-stackable item.
6. **Multi-Stop LIFO Sequencing:** Stop numbers sort descending along `+X` so higher stops load at the bulkhead and Stop 1 sits right at the rear doors.

### Bridgestone Tyre Packing Engine (`tyreSolver.ts`)
Dedicated geometry solver for toroidal tyres (Outer Diameter `D`, Rim Diameter `R`, Tread Width `W`) that evaluates all three real-world warehouse patterns and compares counts:
- **Vertical:** Tyres standing upright on tread (`dx = W`, `dy = D`, `dz = D` or rotated 90°).
- **Horizontal:** Flat stacked chimneys (`dy = W`, `dx = D`, `dz = D`) with hexagonal row nesting (`sqrt(3)/2` pitch reduction when width permits).
- **Cross-Laced (Ricked / Herringbone):** Alternating tilted interlocking rows where upper tyres nest partially into the bevel/sidewall pocket of lower tyres, increasing volumetric density by 15–30% while strictly respecting the 100 mm roof ventilation chimney gap.

### Multi-Axle & Left/Right Tire Load Physics (`axle.ts`)
Standard 2-axle equilibrium (`computeAxleLoad`) computes front vs. rear axle reaction forces via static moment balance around the front axle (`sum(M) = 0`, `sum(F) = 0`), plus 3D Center of Gravity `(cogX, cogY, cogZ)`.

`computeDetailedAxleLoads()` extends this to **multi-axle tractor-trailers and tandem/tridem rigs**:
- Infers the exact chassis geometry (`rigid_lcv`, `rigid_hcv`, `rigid_multi_axle`, `semitrailer_5axle`, `iso_container`) and resolves physical axle stations (e.g., `Front Steer`, `Tractor Drive`, `Rear Tandem`, or `Rear Tridem` on Euro 13.6m Mega).
- For **semitrailers** (NA 53ft, Euro 13.6m, or ISO containers mounted on a trailer chassis), solves two-stage rigid-body equilibrium:
  1. Trailer kingpin vs. trailer rear bogie load split (`kingpinLoadKg + rearBogieKg = trailerTare + cargoWeight`).
  2. Tractor front steer vs. tractor drive axle split transferring the kingpin load across the tractor wheelbase.
- Conserves total gross vehicle mass to `< 1 kg` (`sum(station.loadKg) === grossTotalKg`) and computes lateral **Left vs. Right** percentage split (`leftSharePct`, `rightSharePct`) from `cogZ / container.widthMm`.

---

## 3. Hybrid 3D Truck Pipeline (`apps/web/src/three/`)

A pure AI-generated full truck mesh cannot match exact internal millimeter cargo dimensions (`lengthMm × widthMm × heightMm`) and would occlude the packed cargo inside. Conversely, pure primitive boxes look like placeholders.

LoadCraft 3D solves this with a **hybrid 3D truck architecture**:

### A. 6 Real-Reference Truck Cab GLBs via `fal-ai/trellis` ($0.12 Total)
1. Downloaded real Wikimedia Commons reference photos for 6 representative commercial truck families (Scania R400, Freightliner Cascadia, Eicher Pro 8055, Tata Prima, Mahindra Bolero Pik-Up, Tata Ace EX2).
2. Isolated each cab cleanly onto a studio white background (cab + front fenders only, no cargo body).
3. Generated 6 textured 3D GLB meshes using **`fal-ai/trellis`** (`$0.02/generation` = **`$0.12` total spend**). Every job ID, URL, and reference license is logged in [`docs/fal-ledger.md`](../fal-ledger.md).
4. `vehicleLoader.ts` caches each loaded GLB template once in memory, normalizes its bounding box so its ground contact sits flush at `y = 0` and its rear bulkhead sits flush behind the cargo box at `x = -cabGap`, and maps all 19 catalog vehicles to their matching cab archetype via `vehicleCatalog3d.ts`.

### B. Parametric Millimeter-Accurate Chassis, Wheels & Cutaway Cargo Body
- **`chassisAndWheels.ts`:** Procedurally builds twin steel ladder frame rails, crossmembers, fifth-wheel hitch + landing gear (for semitrailers), fuel tanks, rear underride bumper with taillights, and realistic multi-part rubber tires + steel rims + brake hubs + dual-wheel rear tandems/tridems positioned at the exact `xMm` stations from `resolveAxleStations()`.
- **`containerMesh.ts`:** Builds a corrugated steel cutaway cargo body (using a procedurally generated normal/roughness corrugation texture), reinforced hardwood/ribbed deck floor, ISO corner castings, reefer condenser nose unit, and toggleable **Cutaway / Wireframe / Solid** wall styles.

### C. 3D Tire & Axle Load Force Overlay (`tireLoadOverlay.ts`)
- Projects thick 3D cylinder + cone downward force arrows at each axle station, color-coded by utilization (`#047857` safe, `#D97706` warning, `#DC2626` overloaded).
- Renders high-DPI canvas sprite badges with crisp tabular figures (`7,420 kg · 68%`) that face the camera cleanly without overlapping the cargo.
- Adds an overhead sky-blue **Center of Gravity** arrow and, in **Axles + L/R Balance** mode, dual rear lateral load arrows showing Left vs. Right weight distribution.

---

## 4. Daylight Bay Visual System (`DESIGN.md`)

- **Daylight Bay (default):** Sunlit concrete studio bay (`#ECEEF0`) with soft Three.js `RoomEnvironment` PMREM metallic reflections, grounded shadow-catcher plane, `#F8F9FA` crisp drafting rails, `#11161C` carbon ink, and `#C8430C` International Signal Orange primary accents.
- **Night Shift (`data-theme="night"`):** Deep graphite bay (`#10151C`) for low-light dispatch offices.
- **Typography:** `Space Grotesk` (headings), `IBM Plex Sans` (UI), `IBM Plex Mono` (`tabular-nums slashed-zero` for every weight, dimension, and percentage).

---

## 5. Multi-Agent Build History

- **v1 Foundation:** Built through an orchestrated multi-agent wave pipeline (Claude Code, Codex, and Antigravity) with remote CI on Agent37 and Playwright GPU WebGL verification on Modal. Full token and compute ledger preserved in [`docs/BUILD_USAGE_REPORT.md`](../BUILD_USAGE_REPORT.md).
- **v2 Open-Source & 3D Truck Revamp:** Added the 6 real-reference `fal-ai/trellis` 3D truck cab GLBs, parametric multi-axle chassis/wheels, cutaway corrugated cargo bodies, EasyCargo-style 3D Tire & Axle Load overlay + Rear L/R balance, Daylight Bay / Night Shift redesign, MIT open-source licensing (100% unlocked by default), `/about` & `/credits` pages, and this complete guide suite.

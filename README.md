# LoadCraft 3D

**100% Free, MIT Open-Source 3D Container, Truck & Tyre Load Planner — with Realistic 3D Trucks and Live 3D Tire & Axle Load Visualization.**

[![Live App](https://img.shields.io/badge/Live%20App-load.prayush.dev-C8430C.svg?style=flat)](https://load.prayush.dev)
[![License: MIT](https://img.shields.io/badge/License-MIT-047857.svg)](./LICENSE)
[![Free & Open Source](https://img.shields.io/badge/Cost-100%25%20Free-11161C.svg)](#rights-licensing--commercial-freedom)
[![Engine & Worker Tests](https://img.shields.io/badge/Tests-109%20Passing-047857.svg)](#local-development--checks)

> **Try it live right now (zero signup, 100% client-side):** **[https://load.prayush.dev](https://load.prayush.dev)**
>
> **Free forever & free to monetize:** LoadCraft 3D is shared publicly at **$0** with **every feature unlocked by default** (no paywalls, no watermarks, no accounts). Under the [MIT License](./LICENSE), you are explicitly free to use it in your warehouse, embed `packages/engine` inside commercial ERP/WMS software, white-label it for clients, or enable the built-in SaaS billing mode to sell subscriptions yourself.

![LoadCraft 3D Studio — 40ft High Cube Container on Tractor-Trailer with Live 3D Tire & Axle Load Vectors](./docs/media/hero-40hc.png)

---

## Table of Contents

- [What Is LoadCraft 3D?](#what-is-loadcraft-3d)
- [Where the Idea Came From (SIH 2019)](#where-the-idea-came-from-sih-2019)
- [Highlights & Key Features](#highlights--key-features)
- [How to Use It (4-Step Workflow)](#how-to-use-it-4-step-workflow)
- [How It Was Built](#how-it-was-built)
- [Local Development & Checks](#local-development--checks)
- [Deploy It Yourself ($0 Static or Full Stack)](#deploy-it-yourself-0-static-or-full-stack)
- [Rights, Licensing & Commercial Freedom](#rights-licensing--commercial-freedom)
- [Complete Guides & Docs](#complete-guides--docs)
- [Repository Structure](#repository-structure)
- [Contributing & Attribution](#contributing--attribution)

---

## What Is LoadCraft 3D?

LoadCraft 3D is a browser-native 3D cargo packing, axle-weight verification, and loading-bay instruction workbench — similar in workflow to commercial tools like EasyCargo or Cube-IQ, but running **100% client-side in your browser** with zero login, zero backend dependency, and zero recurring fees.

### What You Can Use It For

- **Export & Freight Container Planning:** Pack boxes, Euro/US pallets, drums, and mixed cargo into ISO 20ft GP, 40ft GP, 40ft High Cube, 45ft HC, and 40ft Reefer containers — with multi-container auto-split (up to 10 containers, 2,500 items).
- **Indian, North American & European Road Fleet Loading:** Plan loads across **19 built-in vehicles** — from Tata Ace 7ft (Chota Hathi) and Mahindra Bolero Pik-Up 8ft up to 14ft/17ft/19ft/20ft/22ft/24ft Eicher trucks, India 32ft SXL/MXL, NA 53ft Dry Van, and Euro 13.6m Mega trailers (plus custom vehicle dimensions & wheel-well obstacles).
- **Tyre Logistics Optimization:** Compare **Vertical**, **Horizontal**, and **Cross-Laced (Ricked)** tyre packing patterns side-by-side with automatic **100 mm roof ventilation chimney gap** enforcement.
- **Axle-Weight & Tire-Load Safety Checks:** Catch front-axle, drive-axle, tandem/tridem rear-axle, and Left-vs-Right lateral overloads before a single carton is loaded — projected directly onto the 3D truck chassis with live downward force vectors.
- **Warehouse Floor Execution:** Print unwatermarked multi-page warehouse PDF loading guides (with 3D isometric/side/top diagrams, custom company logo/header, and itemized checklists) or share a QR code for a mobile read-only loading viewer.
- **Commercial Forking & SaaS Launch:** Self-host for $0 on Cloudflare Pages/Vercel/Netlify, or flip one environment variable (`VITE_MONETIZATION_MODE=saas`) to enable the included Cloudflare Worker + D1 + Dodo Payments / Razorpay licensing engine.

| Bridgestone Cross-Laced Tyre Packing (32ft MXL) | Overweight Payload & Axle Safety Detection (32ft SXL) |
|---|---|
| ![Bridgestone 32ft MXL Cross-Laced Tyres](./docs/media/tyre-cross-laced.png) | ![India Overweight 32ft SXL Axle & Payload Check](./docs/media/overweight-32sxl.png) |

---

## Where the Idea Came From (SIH 2019)

LoadCraft 3D started from **Smart India Hackathon 2019** Problem Statement **`SIH-2019-T7F1FC088`** (`SIH2019-430`) issued by **Bridgestone India**: *"Optimization of Space Utilization in Truck Loading for Tyres."*

In automotive tyre dispatch across Indian 32ft SXL/MXL fleets, manual loading routinely wastes 15–25% of volume, risks rear-axle overloads, and ignores the mandatory **100 mm roof heat-ventilation gap**. Treating tyres as cubes misses hexagonal stacking and **cross-laced (herringbone)** interlocking, which boosts tyre count by 15–30%. LoadCraft 3D solves that exact tyre problem — try the built-in **[Bridgestone Tyres (32ft MXL) preset](https://load.prayush.dev/?preset=bridgestone-tyres-32mxl)** — and generalizes the engine into a universal 3D truck and container load planner.

Read the complete problem breakdown and geometry math in **[`docs/guides/ORIGIN_SIH_PROBLEM_STATEMENT.md`](./docs/guides/ORIGIN_SIH_PROBLEM_STATEMENT.md)**.

---

## Highlights & Key Features

| Capability | Details |
|---|---|
| **Realistic 3D Truck Models** | Selected vehicles render with a real-reference 3D truck cab (6 `fal-ai/trellis` GLB archetypes), steel ladder chassis, fifth-wheel / landing gear, multi-axle wheel assemblies (single / dual / tandem / tridem), and cutaway corrugated cargo walls so you see both the truck and every packed item inside. |
| **3D Tire & Axle Load Overlay** | Press **`W`** (or click **Tire Loads**) to project EasyCargo-style 3D downward arrows, live `kg`/`lb` + utilization `%` callouts onto every axle station, an overhead Center of Gravity marker, and Rear **Left vs. Right** lateral balance arrows. |
| **Daylight Bay + Night Shift UI** | Sunlit concrete industrial loading bay (`Daylight Bay`) by default for crisp readability on warehouse tablets and monitors, plus a 1-click **Night Shift** dark mode toggle. |
| **Physics-Validated 3D Packing** | Extreme-point 3D bin-packer enforcing 6-axis orientation rules, gravity base-support (`>= 75%`), stackability, fragility, crush-weight limits (`maxLoadOnTopKg`), max stack layers, door clearance, wheel-well obstacles, and LIFO multi-stop delivery ordering. |
| **Tyre Pattern Matrix** | Dedicated cylindrical/toroidal tyre solver comparing **Vertical**, **Horizontal**, and **Cross-Laced** herringbone packing counts in real time. |
| **Excel / CSV Import & Full Exports** | Paste rows straight from Excel/Google Sheets, upload `.csv`/`.xlsx`, export unwatermarked multi-page **Warehouse PDFs**, **JSON / CSV** exact 3D coordinates, and offline **QR / URL-hash** share links. |
| **Interactive 3D Manual Editing** | Click any placed carton/pallet to nudge along `X / Y / Z`, rotate 90°, or delete — with live green/red physics ghost preview and 100-step Undo/Redo (`Ctrl+Z` / `Ctrl+Y`). |
| **Best Vehicle Fit Advisor** | Evaluates your manifest across all 19 catalog vehicles in parallel and ranks the lowest-cost safe option. |

---

## How to Use It (4-Step Workflow)

1. **Select a Vehicle (or Demo Preset):** Open [load.prayush.dev](https://load.prayush.dev), choose any of the 6 demo presets in the top bar or select from **19 ISO, India, and NA/EU vehicles** in the **Vehicle** tab. Toggle **On Semitrailer** to mount ISO containers onto a full tractor-trailer chassis.
2. **Add or Import Cargo:** Add Boxes, Pallets, Drums, or Tyres in the **Cargo** tab — or click **Bulk Import** to paste rows directly from Excel/Google Sheets or upload `.csv` / `.xlsx` (sample template included). Configure upright/fragile/stackability, max crush load, and multi-stop LIFO order.
3. **Verify 3D Tire & Axle Loads:** Press **`W`** (or click **Tire Loads**) to inspect per-axle loads (`Safe` green, `Warning` amber, `Overload` red), Center of Gravity, and Rear **Left vs. Right** lateral balance (`5` key). Click any placed box to nudge or rotate manually with live physics ghost validation.
4. **Animate & Export for the Loading Bay:** Press **`Space`** to step through the loading sequence from bulkhead to tail doors, click **Export PDF** for an unwatermarked multi-page warehouse guide, download **JSON / CSV** 3D coordinates in **Settings**, or click **Share 3D Link** to generate a QR code for phones and tablets.

### Keyboard Shortcuts

| Key | Action |
|---|---|
| `1` / `2` / `3` / `4` / `5` | Camera presets: Isometric 3/4, Side, Top, Front bulkhead, Rear / L-R balance |
| `W` | Cycle 3D Tire Load overlay (`Off` → `Axles` → `Axles + L/R Balance`) |
| `X` | Toggle X-Ray cargo wireframe |
| `Space` / `←` `→` | Play/pause loading sequence animation or step backward/forward |
| `Ctrl+Z` / `Ctrl+Y` | Undo / Redo manual edits (100-step history) |

Full operator manual: **[`docs/guides/USAGE_GUIDE.md`](./docs/guides/USAGE_GUIDE.md)**.

---

## How It Was Built

- **Zero WASM / Docker Tax:** Pure TypeScript solver in `packages/engine` running inside a browser Web Worker (`apps/web/src/workers/solver.worker.ts`), packing **1,000 mixed items in ~240 ms** while keeping the Three.js orbit viewport at 60 FPS.
- **Hybrid 3D Truck Pipeline ($0.12 Total Asset Cost):** 6 real-reference truck cab GLBs generated from Wikimedia Commons photos via `fal-ai/trellis` (`$0.02 × 6 = $0.12`, logged in [`docs/fal-ledger.md`](./docs/fal-ledger.md)), mated to a millimeter-accurate parametric Three.js steel ladder chassis, multi-axle dual/tandem/tridem wheel assemblies, and cutaway corrugated walls.
- **Multi-Agent Build Transparency:** Built via parallel waves across Claude Code, Codex, and Antigravity, with remote CI on Agent37 and GPU WebGL E2E verification on Modal. Full token and compute ledger in [`docs/BUILD_USAGE_REPORT.md`](./docs/BUILD_USAGE_REPORT.md) and deep architecture walkthrough in [`docs/guides/HOW_IT_WAS_BUILT.md`](./docs/guides/HOW_IT_WAS_BUILT.md).

---

## Local Development & Checks

Requires **Node.js 22+** and **pnpm 11+** (`corepack enable` or `npm i -g pnpm`).

```bash
git clone https://github.com/prayushkale/loadcraft-3d.git
cd loadcraft-3d
pnpm install
pnpm dev
```

Open **`http://localhost:5173`** in any WebGL-capable browser. Everything runs **100% offline** — no database, API keys, or backend required.

```bash
pnpm typecheck     # TypeScript check across engine, web, and worker
pnpm test          # 109 unit tests (79 engine + 30 worker)
pnpm build         # Production static bundle in apps/web/dist
pnpm test:e2e      # Playwright headless WebGL E2E suite
```

---

## Deploy It Yourself ($0 Static or Full Stack)

Because all 3D rendering, packing, physics, and PDF generation run client-side, you can self-host LoadCraft 3D permanently for **$0/month**:

- **Cloudflare Pages (Recommended — $0 Unlimited Bandwidth):**
  - Connect your fork with Build command `pnpm install --frozen-lockfile && pnpm build`, Output directory `apps/web/dist`, `NODE_VERSION=22` — or run:
    ```bash
    pnpm build
    npx wrangler pages deploy apps/web/dist --project-name loadcraft-3d
    ```
- **Vercel / Netlify / Docker + Nginx:** Point output directory to `apps/web/dist` with SPA fallback to `/index.html` (`apps/web/public/_redirects` is already included for Netlify/Cloudflare).
- **Optional Short Cloud Links (`/view/:slug`):** Deploy `apps/worker` (Hono + Cloudflare Workers + D1) and set `VITE_API_BASE_URL` on the frontend.
- **Optional Commercial SaaS Mode (In Your Own Fork):** By default `VITE_MONETIZATION_MODE` is unset (`open`, 100% free & unlocked). Set `VITE_MONETIZATION_MODE=saas` and configure Dodo Payments / Razorpay secrets in `apps/worker` to turn on the built-in Day Pass / Pro tiers and HMAC-verified license engine.

Full step-by-step instructions & environment variable reference: **[`docs/guides/DEPLOYMENT_GUIDE.md`](./docs/guides/DEPLOYMENT_GUIDE.md)**.

---

## Rights, Licensing & Commercial Freedom

### 1. Code & Documentation — MIT License
All source code (`packages/engine`, `apps/web`, `apps/worker`) and documentation in this repository are released under the permissive **[MIT License](./LICENSE)**:

- **Personal, Educational & Warehouse Use:** Free forever, no account or attribution wall required inside the UI.
- **Modify, Embed & White-Label:** Integrate `packages/engine` into proprietary WMS/ERP/TMS platforms, add custom fleets, or rebrand for your company.
- **Commercial Monetization Explicitly Allowed:** You may host, resell, or launch your own commercial SaaS from this repository (including enabling the included `VITE_MONETIZATION_MODE=saas` billing stack). Just retain the MIT copyright and license notice in your source distribution.

### 2. 3D Truck Cab GLB Assets — Reference Attribution
The 6 bundled truck cab meshes in `apps/web/public/models/vehicles/*.glb` were generated via `fal-ai/trellis` from public **Wikimedia Commons** reference photographs licensed under `CC BY-SA 4.0`, `CC BY 3.0`, `CC BY-SA 2.0`, and `CC0 1.0` (exact sources, request IDs, and licenses are documented in [`docs/fal-ledger.md`](./docs/fal-ledger.md) and `/credits`).

- If you redistribute these bundled `.glb` files, keep the attribution table in `docs/fal-ledger.md` / `/credits` (and note the share-alike terms on the `CC BY-SA` reference photos).
- If you want a strictly 100% MIT-only distribution with zero Creative Commons reference assets, you can delete or replace `apps/web/public/models/vehicles/*.glb` — the renderer gracefully falls back to pure procedural Three.js cab geometry automatically.

---

## Complete Guides & Docs

1. **[Usage Guide (`docs/guides/USAGE_GUIDE.md`)](./docs/guides/USAGE_GUIDE.md)** — Full operator manual, vehicle catalog, Excel/CSV import, 3D Tire Loads, Tyre Pattern Matrix, manual editing, PDF/QR export, and shortcuts.
2. **[Deployment & Self-Hosting Guide (`docs/guides/DEPLOYMENT_GUIDE.md`)](./docs/guides/DEPLOYMENT_GUIDE.md)** — Local dev, `$0` static hosting, optional Cloudflare Worker + D1 short links, and optional commercial monetization (`VITE_MONETIZATION_MODE=saas`).
3. **[How It Was Built (`docs/guides/HOW_IT_WAS_BUILT.md`)](./docs/guides/HOW_IT_WAS_BUILT.md)** — Engineering deep dive into physics invariants, tyre math, hybrid 3D truck pipeline, and multi-agent build workflow.
4. **[Core Idea & Origin — SIH 2019 (`docs/guides/ORIGIN_SIH_PROBLEM_STATEMENT.md`)](./docs/guides/ORIGIN_SIH_PROBLEM_STATEMENT.md)** — The Smart India Hackathon 2019 Bridgestone problem statement that started LoadCraft 3D.

In the live app, you can also visit **`/about`** for an interactive guide and **`/credits`** for full 3D model and open-source attributions.

---

## Repository Structure

| Path | Description |
|---|---|
| `packages/engine` | Pure TypeScript 3D packing & physics engine: 19-vehicle catalog, extreme-point packer, Bridgestone tyre solver (`vertical` / `horizontal` / `cross_laced`), multi-axle & L/R tire-load physics, palletizer, advisor, and entitlement helper. Zero DOM dependencies. |
| `apps/web` | React 19 + Vite 6 + Tailwind v4 + Three.js studio: 6 real-reference truck cab GLBs (`public/models/vehicles/`), parametric chassis/wheels & cutaway container, 3D tire-load overlay, Web Worker solver bridge, Zustand store, Excel/CSV importer, unwatermarked jsPDF generator, and Playwright E2E. |
| `apps/worker` | Optional Hono API on Cloudflare Workers + D1 for short `/view/:slug` cloud links and opt-in SaaS checkout/licensing (Dodo Payments + Razorpay webhooks). |
| `docs/guides/` | Complete Usage, Deployment/Monetization, How-It-Was-Built, and SIH 2019 Origin guides. |
| `docs/fal-ledger.md` | Full transparency log of all `fal.ai` asset generations and Wikimedia Commons reference licenses. |
| `docs/BUILD_USAGE_REPORT.md` | Permanent multi-agent token, duration, and compute ledger from the v1 autonomous build. |
| `DESIGN.md` | Daylight Bay & Night Shift visual design system tokens, typography, and accessibility contract. |

---

## Contributing & Attribution

Contributions, bug reports, new regional vehicle specs, and solver improvements are very welcome — open an issue or submit a pull request on [GitHub](https://github.com/prayushkale/loadcraft-3d).

- **Origin:** Smart India Hackathon 2019 (`SIH-2019-T7F1FC088` / `SIH2019-430`, Bridgestone India).
- **3D Cab Assets:** 6 cab archetypes generated from Wikimedia Commons reference photos via `fal-ai/trellis` ([`docs/fal-ledger.md`](./docs/fal-ledger.md)).
- **Core Open-Source Stack:** Three.js, React, Vite, Tailwind CSS, Zustand, jsPDF, SheetJS, Lucide, Hono, Vitest, Playwright.

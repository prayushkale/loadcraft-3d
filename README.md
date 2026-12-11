# LoadCraft 3D

Browser-native 3D container, truck and tyre load planner. Pick a vehicle, add cargo (or paste it from Excel), and get a packed 3D plan with utilization, centre of gravity, axle loads, a step-by-step loading sequence and a printable warehouse PDF. No signup.

Live: https://load.prayush.dev (Cloudflare Pages + Worker + D1). Origin: SIH problem statement SIH-2019-T7F1FC088 (Bridgestone tyre loading), extended into a commercial planner.

## Monorepo

| Path | What |
|---|---|
| `packages/engine` | Pure TypeScript solver: physics/crush-weight validation, axle + CoG math, extreme-point packer, tyre patterns (vertical / horizontal / cross-laced), palletizer, advisor, entitlements. 77 tests. |
| `apps/web` | Vite + React 19 + Tailwind v4 + Three.js studio, Web Worker solver bridge, Zustand store, CSV/Excel import, jsPDF export, Playwright E2E. |
| `apps/worker` | Hono on Cloudflare Workers + D1: license keys, Dodo/Razorpay webhooks, share links. 30 tests. |
| `docs/` | `SPEC.md`, `IMPLEMENTATION_PLAN.md`, `ORCHESTRATION_AND_MODELS.md`, `GTM_SALES_PLAYBOOK.md`, `PAYMENTS_HANDOFF.md`, `BUILD_USAGE_REPORT.md` |
| `logs/` | Build ledger (`usage.jsonl`, `USAGE.md`, `STATUS.md`); raw worker transcripts are local only. |

## Run it locally

Requires Node 22+ and pnpm 11 (`corepack enable` or `npm i -g pnpm`).

```bash
pnpm install
pnpm dev                      # http://localhost:5173 (studio works fully offline, no backend needed)
```

Use a WebGL-capable browser (current Chrome, Edge, Firefox or Safari with hardware acceleration on).

Try the Pro features locally (adds an "Unlock Demo Pro" button in the Upgrade dialog; never set this in production):

```bash
VITE_ENABLE_TEST_UNLOCK=true pnpm dev
```

Checks:

```bash
pnpm typecheck                # all workspaces
pnpm test                     # engine + worker unit tests
pnpm build                    # production build
pnpm test:e2e                 # Playwright E2E (needs Chromium + WebGL; it was run on Modal GPU for v1)
```

Optional: run the API locally with `cd apps/worker && pnpm exec wrangler dev` and start the web app with `VITE_API_BASE_URL=http://localhost:8787 pnpm dev` to exercise share links and checkout (checkout returns a clean "not configured" error until payment secrets exist; see `docs/PAYMENTS_HANDOFF.md`). Note `wrangler` is only installed inside `apps/worker`, so always use `pnpm exec wrangler` there.

## How to use it

1. **Start from a demo.** The top bar preset picker loads: 40ft HC mixed export (default), Bridgestone tyre lacing on a 32ft MXL, India FMCG multi-stop on a 17ft truck, drums + pallets on a 20ft, India overweight 32ft SXL, and a multi-container export.
2. **Choose a vehicle** (left dock, Vehicle tab, or the top-bar pill): 19 presets across global ISO containers, Indian trucks (7ft to 32ft SXL/MXL), and NA/EU trailers, or Custom dimensions with payload, door size and a chimney/ventilation gap.
3. **Add cargo** (Cargo tab): shape (box, pallet, drum, tyre), dimensions, weight, quantity, orientation, stackable/fragile/max-load-on-top, and delivery stop number (stop 1 is loaded nearest the doors so it unloads first). Or click **Bulk Import**: paste rows straight from Excel/Google Sheets, or upload `.csv` / `.xlsx` (a sample CSV is one click away).
4. **Read the results** (right rail): volume %, weight %, placed/unplaced items with reasons, axle load and centre-of-gravity card (safe / warning / overloaded), advisor cards (for example "switch to a smaller or higher-payload vehicle", with a one-click switch), and, when tyres are present, the vertical vs horizontal vs cross-laced comparison.
5. **Inspect in 3D**: orbit with the mouse, camera pills Iso / Side / Top / Door, colour by SKU / stop / weight, X-ray. Use the step player (Space to play/pause) or click any step in the list to see the loading order.
6. **Edit by hand**: click a cargo item to nudge it along X/Y/Z, rotate 90 degrees or remove it, with live valid/invalid feedback. Undo/Redo with Ctrl/Cmd+Z and Ctrl/Cmd+Y; keys 1-5 switch cameras.
7. **Best Vehicle Fit** compares your cargo across the catalog.
8. **Share / export**: **Share 3D Link** makes an instant link (works with no server) and, with the API deployed, a short `/view/:slug` link plus QR for a mobile warehouse viewer with big Prev/Next step buttons. **Export PDF** gives a one-page watermarked summary on Free, and the full multi-page warehouse plan on a paid tier. JSON/CSV coordinate export is Pro.

Plans: Free is 3 SKUs / 40 items / 1 container. Day Pass ($9 / ₹499, 24h), Pro ($29 / ₹1,999 per month) and Annual ($249 / ₹16,999) lift the limits to 2,500 items and 10 containers and unlock the full PDF. Payments are not wired up yet.

## Deploy

See `docs/PAYMENTS_HANDOFF.md` section 0b for the current deployed resources and the redeploy commands, and for the remaining Dodo/Razorpay setup.

## How it was built

Built by an orchestrated multi-agent run (Claude Code, Codex, Antigravity) with heavy CI on Agent37 and GPU E2E on Modal. See `docs/ORCHESTRATION_AND_MODELS.md` and the token/cost ledger in `docs/BUILD_USAGE_REPORT.md`.

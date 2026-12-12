# LoadCraft 3D — Deployment, Self-Hosting & Optional Monetization Guide

LoadCraft 3D is designed so the entire 3D studio, packing engine, axle physics, and PDF exporter run **100% client-side in the browser**. That means you can host it permanently for **$0/month** on any static CDN — or optionally pair it with the included Cloudflare Worker + D1 backend for short share links and/or your own commercial SaaS billing.

---

## 1. Local Development

### Prerequisites
- **Node.js 22+**
- **pnpm 11+** (`corepack enable` or `npm install -g pnpm`)

### Run Locally
```bash
git clone https://github.com/prayushkale/loadcraft-3d.git
cd loadcraft-3d
pnpm install
pnpm dev
```

*(Or try the live hosted instance immediately at **[load.prayush.dev](https://load.prayush.dev)**.)*

Visit `http://localhost:5173`. All 19 vehicles, 6 3D truck cab GLBs (`apps/web/public/models/vehicles/`), 3D tire loads, Excel/CSV import, and unwatermarked PDF export work completely offline.

### Production Build Check
```bash
pnpm typecheck
pnpm test
pnpm build
```
The production static bundle is emitted to `apps/web/dist/`.

---

## 2. $0 Static Deployment (Recommended for Free & Internal Use)

Because LoadCraft 3D is a Single Page Application (SPA) with client-side routes (`/`, `/about`, `/credits`, `/pricing`, `/view/:slug`, `/containers/*`, `/trucks/*`), configure your static host to rewrite unknown paths to `/index.html`.

### Option A: Cloudflare Pages ($0 Free Tier — Unlimited Bandwidth)
1. Push your fork to GitHub.
2. In Cloudflare Dashboard -> **Workers & Pages** -> **Create** -> **Pages** -> **Connect to Git**.
3. Configure build settings:
   - **Build command:** `pnpm install --frozen-lockfile && pnpm build`
   - **Build output directory:** `apps/web/dist`
   - **Environment variable:** `NODE_VERSION=22`
4. Or deploy directly from CLI:
   ```bash
   pnpm build
   npx wrangler pages deploy apps/web/dist --project-name loadcraft-3d
   ```
Cloudflare Pages automatically serves SPA fallbacks to `index.html` when no `404.html` is present.

### Option B: Vercel ($0 Hobby Tier)
1. Import the repository in Vercel.
2. Set:
   - **Install Command:** `pnpm install`
   - **Build Command:** `pnpm build`
   - **Output Directory:** `apps/web/dist`
3. Add a `vercel.json` at the repo root (or `apps/web/vercel.json`) with SPA rewrites:
   ```json
   {
     "rewrites": [{ "source": "/(.*)", "destination": "/index.html" }]
   }
   ```

### Option C: Netlify ($0 Starter Tier)
- **Build command:** `pnpm build`
- **Publish directory:** `apps/web/dist`
- Add `apps/web/public/_redirects`:
  ```text
  /* /index.html 200
  ```

### Option D: Docker / Nginx / Self-Hosted Server
Serve `apps/web/dist` behind Nginx with `try_files $uri $uri/ /index.html;` and ensure `.glb` files are served with `model/gltf-binary` (or `application/octet-stream`) and long cache headers (`Cache-Control: public, max-age=31536000, immutable`).

---

## 3. Optional Backend: Short Share Links (`/view/:slug`) on Cloudflare Workers + D1

The static app already generates offline URL-hash share links (`/view/local#plan=...`) and QR codes with zero backend. If you want compact database-backed short links (`https://your-domain.com/view/abc123`), deploy `apps/worker`:

```bash
cd apps/worker
pnpm exec wrangler login

# 1. Create the D1 database
pnpm exec wrangler d1 create loadcraft-db
# Copy the returned database_id into apps/worker/wrangler.toml

# 2. Apply SQL migrations (tables: shares, licenses, checkout_sessions, webhook_events)
pnpm exec wrangler d1 migrations apply loadcraft-db --remote

# 3. Set required HMAC signing secret
pnpm exec wrangler secret put LICENSE_SIGNING_SECRET
# (enter any random 32+ character string, e.g. output of `openssl rand -hex 32`)

# 4. Deploy Worker
pnpm exec wrangler deploy
```

Then set `VITE_API_BASE_URL` in your frontend build environment (e.g., `VITE_API_BASE_URL=https://loadcraft-api.your-domain.workers.dev`) and update `ALLOWED_ORIGIN` in `apps/worker/wrangler.toml` to match your frontend origin.

---

## 4. Optional: Enabling Commercial Monetization in Your Fork

LoadCraft 3D is **MIT-licensed** — you are completely free to rebrand, bundle, or monetize your own hosted version.

By default, **`VITE_MONETIZATION_MODE` is unset (`open`)**, which unlocks every feature for free (up to 2,500 items, 10 containers, full Excel import, unwatermarked PDFs, JSON/CSV export) and hides all billing/upgrade buttons.

To turn on the built-in SaaS paywall (Free tier: 3 SKUs / 40 items / 1 container / watermarked 1-page PDF; Paid tiers: Day Pass, Pro Monthly, Pro Annual):

### Step 1: Enable SaaS Mode on the Frontend
Set in your Pages / Vercel / build environment:
```bash
VITE_MONETIZATION_MODE=saas
VITE_API_BASE_URL=https://api.your-domain.com
```
*(For local testing of paid tiers without real payment keys, you can also set `VITE_ENABLE_TEST_UNLOCK=true` during local dev only — never in production.)*

### Step 2: Configure Payment Secrets on `apps/worker`
The Worker supports **Dodo Payments** (international cards/USD) and **Razorpay** (India UPI/cards/INR) with HMAC-verified webhooks, idempotency deduplication, and automatic license key minting:

```bash
cd apps/worker

# Core signing secret
pnpm exec wrangler secret put LICENSE_SIGNING_SECRET

# Dodo Payments (USD / International)
pnpm exec wrangler secret put DODO_API_KEY
pnpm exec wrangler secret put DODO_WEBHOOK_SECRET
pnpm exec wrangler secret put DODO_PRODUCT_DAY_PASS
pnpm exec wrangler secret put DODO_PRODUCT_PRO_MONTHLY
pnpm exec wrangler secret put DODO_PRODUCT_PRO_ANNUAL

# Razorpay (INR / India UPI & Cards)
pnpm exec wrangler secret put RAZORPAY_KEY_ID
pnpm exec wrangler secret put RAZORPAY_KEY_SECRET
pnpm exec wrangler secret put RAZORPAY_WEBHOOK_SECRET
```

### Step 3: Register Webhooks
- **Dodo Payments webhook URL:** `https://api.your-domain.com/api/webhooks/dodo`
- **Razorpay webhook URL:** `https://api.your-domain.com/api/webhooks/razorpay`

See [`docs/PAYMENTS_HANDOFF.md`](../PAYMENTS_HANDOFF.md) for exact webhook event names and test verification commands.

---

## 5. Environment Variables Reference

### Frontend (`apps/web`)
| Variable | Default | Purpose |
|---|---|---|
| `VITE_MONETIZATION_MODE` | `open` (unset) | `open` = 100% free & unlocked. Set to `saas` to enable Free/Pro paywall & checkout UI. |
| `VITE_API_BASE_URL` | `""` (same origin) | Base URL of `apps/worker` for short share links and optional checkout/license APIs. |
| `VITE_ENABLE_TEST_UNLOCK` | `false` | Local dev/test only: shows an "Unlock Demo Pro" button inside Upgrade Modal when in `saas` mode. |

### Worker (`apps/worker`)
| Variable / Secret | Required For | Purpose |
|---|---|---|
| `DB` (D1 binding) | Short links & licensing | Cloudflare D1 SQLite database (`apps/worker/migrations/`). |
| `ALLOWED_ORIGIN` | CORS | Production frontend origin (e.g., `https://load.your-domain.com`). |
| `LICENSE_SIGNING_SECRET` | Licensing | HMAC-SHA256 secret signing entitlement tokens. |
| `DODO_*` / `RAZORPAY_*` | Optional SaaS checkout | Provider API keys & webhook HMAC secrets. |

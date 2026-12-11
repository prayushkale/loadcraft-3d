# Payments Integration Handoff (Dodo Payments + Razorpay)

Self-contained brief for a **separate future session** that sets up deployment + payments. Everything below is the state at commit time; nothing here has been run against live payment providers.

## 0. Machine / tooling facts (verified)
- **Wrangler is NOT on the global PATH** (`wrangler: command not found`). Use the project-local binary: `cd apps/worker && pnpm exec wrangler <cmd>` (v4.164.0). Same for Pages deploys.
- Wrangler is **already authenticated** via OAuth on this machine (`pnpm exec wrangler whoami` → account `c24197bd41cdf73cf298f623c2626916`). No `wrangler login` needed. (It warns about missing `k2.*` scopes — irrelevant to Workers/D1/Pages.)
- Cloudflare MCP (`mcp__plugin_cloudflare_cloudflare__*`) is also available to Claude sessions for inspecting deployed resources; use Wrangler for deploys.
- Local dev: `pnpm --filter @loadcraft/web dev` (Vite, :5173). Worker unit tests: `pnpm --filter @loadcraft/worker test` (30 tests, in-memory D1 mock).

## 0b. DEPLOYED STATE (2026-12-11) — steps 1, 2, 5 and 7 of §3 are DONE
- Web: https://load.prayush.dev (Pages project `loadcraft-3d`, also https://loadcraft-3d.pages.dev). DNS: proxied CNAME `load` -> `loadcraft-3d.pages.dev` in the prayush.dev zone.
- Worker: https://loadcraft-api.prayushkale.workers.dev (name `loadcraft-api`). D1 `loadcraft-db` id `3223fb12-46e1-4254-bb28-bd9450a0d930` (migration 0001 applied remotely). `LICENSE_SIGNING_SECRET` is set (random, never printed).
- Web build was made with `VITE_API_BASE_URL=https://loadcraft-api.prayushkale.workers.dev VITE_ENABLE_TEST_UNLOCK=false`. Redeploy recipe: build with those env vars, then `cd apps/web && ../worker/node_modules/.bin/wrangler pages deploy dist --project-name loadcraft-3d --branch main --commit-dirty=true`.
- GOTCHA: wrangler 4.164 `pages project create` hijacks into Workers auto-config; the Pages project was created via the Cloudflare API instead. Don't re-run it.
- GOTCHA: `wrangler.toml [vars]` declares empty `DODO_PRODUCT_DAY_PASS/PRO_MONTHLY/PRO_ANNUAL`. When you set these as secrets, delete the empty vars first (a var and a secret with the same name conflict).
- Still TODO (all payments): Dodo/Razorpay secrets + products + webhooks (§3 steps 4 and 6), then §4 acceptance test. `/api/checkout` currently returns a clean 503 `checkout_not_configured`.

## 1. What is already built (`apps/worker`, Hono + D1, Web Crypto only)
| Endpoint | Behavior |
|---|---|
| `GET /api/health` | `{ ok: true, version }` |
| `POST /api/checkout` | body `{ tier, currency: 'USD'\|'INR', email?, provider? }` → inserts `pending` row in `checkout_sessions`, calls provider, returns `{ checkoutUrl, sessionId, provider }`. Returns structured **503 with setup instructions** if provider secrets are missing. `return_url = <APP_URL>/?checkout=success&sid=<sessionId>` |
| `GET /api/checkout/claim?sid=` | `{ ready:false }` until webhook completes, then `{ ready:true, licenseKey, tier, expiresAt, signedToken }`; web app polls this on return (`useCheckoutClaim`) and auto-activates Pro |
| `POST /api/webhooks/dodo` | Standard Webhooks signature (`webhook-id`, `webhook-timestamp`, `webhook-signature`; HMAC-SHA256 over `${id}.${timestamp}.${rawBody}`, key = base64-decoded secret after stripping `whsec_`, 5-min tolerance), idempotent via `webhook_events`, mints/renews `LC3D-XXXX-XXXX-XXXX-XXXX` license, completes matching checkout session (`metadata.session_id`), optional Resend email |
| `POST /api/webhooks/razorpay` | `x-razorpay-signature` = hex HMAC-SHA256 of raw body, same idempotency/minting (`notes.session_id`) |
| `POST /api/license/verify` | `{ licenseKey }` → `{ valid, tier, expiresAt, features, signedToken }` |
| `POST /api/shares`, `GET /api/shares/:slug` | share links, ≤512 KB, 30 d (free/day pass) / 1 yr (pro) |

Tier → expiry: day_pass 24 h, pro_monthly 31 d, pro_annual 366 d. Prices shown in UI: Day Pass $9/₹499, Pro $29/₹1,999 per month, Annual $249/₹16,999 (these are display strings; the **real price lives in the provider product**).
Client: `UpgradeModal` + `/pricing` call `POST {VITE_API_BASE_URL}/api/checkout`, redirect to `checkoutUrl`, and a `?checkout=success&sid=` return triggers claim polling. `VITE_ENABLE_TEST_UNLOCK` shows a demo-unlock button — **must be `false`/unset in production builds**.

## 2. NOT verified — check these first
The worker author could not hit live endpoints. Re-verify against current official docs (use Context7 / the providers' docs) before going live:
1. **Dodo checkout API shape** (`apps/worker/src/providers.ts`): endpoint (`POST https://test.dodopayments.com/checkouts` when `DODO_ENV=test`, `https://live.dodopayments.com/checkouts` otherwise), request body (product ids, `return_url`, `metadata.session_id`, customer email), response field holding the hosted URL.
2. **Dodo webhook event names/payload** consumed by the handler (the playbook expects `payment.succeeded` and `subscription.active`): confirm field paths for customer email, product id → tier mapping, subscription id, amount/currency.
3. **Razorpay Payment Links** request/response (`POST https://api.razorpay.com/v1/payment_links`, Basic auth key_id:key_secret, `notes.session_id`, `callback_url`/`callback_method`) and webhook event (`payment_link.paid`) payload paths.
4. INR via Dodo: whether INR/UPI pricing needs separate products or per-currency prices.
5. Subscription **renewals/cancellations**: the handler extends/mints on success events; confirm behavior for `subscription.renewed`/`cancelled`/refunds (status `revoked`/`expired` handling) — likely needs a small addition.

## 3. Setup steps (run from `apps/worker`, prefix every command with `pnpm exec`)
1. `wrangler d1 create loadcraft-db` → paste returned `database_id` into `wrangler.toml` (currently placeholder `0000…`).
2. `wrangler d1 migrations apply loadcraft-db --remote`
3. Set `ALLOWED_ORIGINS` / `APP_URL` in `wrangler.toml [vars]` to the real Pages origin (currently `https://loadcraft3d.pages.dev` — change if the project/domain name differs). Set `DODO_ENV = "live"` only when going live (currently `"test"`).
4. Secrets (`wrangler secret put <NAME>`): `LICENSE_SIGNING_SECRET` (random 32-byte hex, **keep forever** — rotating invalidates issued tokens), `DODO_API_KEY`, `DODO_WEBHOOK_SECRET`, `DODO_PRODUCT_DAY_PASS`, `DODO_PRODUCT_PRO_MONTHLY`, `DODO_PRODUCT_PRO_ANNUAL`, and for the India backup `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`; optional `RESEND_API_KEY` (+ `RESEND_FROM`, default `LoadCraft 3D <licenses@loadcraft.app>` — needs a verified sender domain).
5. `wrangler deploy` → note the `*.workers.dev` URL.
6. Provider dashboards: create the 3 Dodo products (Day Pass, Pro Monthly, Pro Annual); webhook URL `https://<worker-url>/api/webhooks/dodo`; Razorpay webhook `https://<worker-url>/api/webhooks/razorpay`. Use **test mode** first.
7. Web: `VITE_API_BASE_URL=https://<worker-url> VITE_ENABLE_TEST_UNLOCK=false pnpm --filter @loadcraft/web build`, then `cd apps/web && pnpm exec wrangler pages deploy dist --project-name loadcraft-3d`. Replace the placeholder host `https://loadcraft3d.example` in `apps/web/public/robots.txt` and `sitemap.xml`.

## 4. Acceptance test (end-to-end, test mode first, then one real ₹1/$1)
1. Open the deployed app → Upgrade → Day Pass → complete provider test checkout.
2. Webhook arrives → row in `licenses` + `checkout_sessions.status='completed'` (verify with `wrangler d1 execute loadcraft-db --remote --command "select * from licenses"`).
3. Return redirect auto-activates Pro (badge visible); Export PDF is unwatermarked and multi-page.
4. Paste the `LC3D-…` key into a fresh browser → activates. Replay the same webhook → no duplicate license (idempotent). Tamper signature → 401.
5. Only then switch `DODO_ENV=live` and repeat with a real low-value payment.

## 5. Known caveats
- CORS only allows `ALLOWED_ORIGINS` + localhost; add any custom domain (e.g. `load.prayush.dev`) to it.
- No refund/chargeback revocation path yet (see §2.5).
- Secrets must never be committed (`.env`, `.dev.vars` are gitignored; `scripts/wave-commit.mjs` blocks them).

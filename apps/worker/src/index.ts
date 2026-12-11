import { Hono } from 'hono';
import type { Context } from 'hono';
import { cors } from 'hono/cors';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import type { Env } from './env';
import { generateLicenseKey, generateSessionId, generateSlug, hmacSha256Hex, signEntitlementToken } from './crypto';
import {
  completeCheckoutSession,
  expireCheckoutSession,
  extendLicense,
  findLicenseBySubscription,
  getCheckoutSession,
  getLicense,
  getSharedPlan,
  insertCheckoutSession,
  insertLicense,
  insertSharedPlan,
  recordWebhookEvent,
  releaseWebhookEvent,
  setLicenseStatus,
} from './db';
import type { LicenseRow, PaidTier } from './db';
import {
  ProviderApiError,
  TIER_AMOUNT_MINOR,
  createCheckoutSession,
  defaultProvider,
  featuresForTier,
  isCurrency,
  isPaidTier,
  isProvider,
  missingCheckoutConfig,
  parseDodoEvent,
  parseRazorpayEvent,
  setupInstructions,
  shareTtlMs,
  tierExpiry,
  verifyDodoSignature,
  verifyRazorpaySignature,
} from './providers';
import type { PaymentEvent, Provider } from './providers';

export type { Env } from './env';

type AppContext = Context<{ Bindings: Env }>;

const VERSION = '1.0.0';
const MAX_JSON_BODY_BYTES = 64 * 1024;
const MAX_WEBHOOK_BYTES = 1024 * 1024;
const MAX_SHARE_PAYLOAD_BYTES = 512 * 1024;
const MAX_SHARE_BODY_BYTES = MAX_SHARE_PAYLOAD_BYTES + 16 * 1024; // payload + envelope
const LOCALHOST_ORIGIN = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const LICENSE_KEY_RE = /^LC3D-[A-Z0-9]{4}(-[A-Z0-9]{4}){3}$/;

const encoder = new TextEncoder();
const app = new Hono<{ Bindings: Env }>();

// --- helpers ---------------------------------------------------------------------

function fail(c: AppContext, status: ContentfulStatusCode, error: string, message: string, extra: Record<string, unknown> = {}) {
  return c.json({ error, message, ...extra }, status);
}

type BodyResult = { ok: true; text: string } | { ok: false; response: Response };

async function readText(c: AppContext, maxBytes: number): Promise<BodyResult> {
  const declared = Number(c.req.header('content-length') ?? '0');
  const tooBig = () => ({ ok: false as const, response: fail(c, 413, 'payload_too_large', `Request body exceeds ${maxBytes} bytes.`) });
  if (declared > maxBytes) return tooBig();
  const buf = await c.req.arrayBuffer();
  if (buf.byteLength > maxBytes) return tooBig();
  return { ok: true, text: new TextDecoder().decode(buf) };
}

type JsonResult = { ok: true; value: Record<string, unknown>; raw: string } | { ok: false; response: Response };

async function readJsonObject(c: AppContext, maxBytes: number): Promise<JsonResult> {
  const body = await readText(c, maxBytes);
  if (!body.ok) return body;
  try {
    const value: unknown = JSON.parse(body.text);
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
      return { ok: false, response: fail(c, 400, 'invalid_json', 'Body must be a JSON object.') };
    }
    return { ok: true, value: value as Record<string, unknown>, raw: body.text };
  } catch {
    return { ok: false, response: fail(c, 400, 'invalid_json', 'Body is not valid JSON.') };
  }
}

function appUrl(env: Env, c: AppContext): string {
  const base = env.APP_URL && env.APP_URL.length > 0 ? env.APP_URL : new URL(c.req.url).origin.includes('localhost') ? 'http://localhost:5173' : new URL(c.req.url).origin;
  return base.replace(/\/+$/, '');
}

function normaliseKey(value: string): string {
  return value.trim().toUpperCase();
}

function allowedOrigin(origin: string, env: Env): string | null {
  if (!origin) return null;
  const configured = (env.ALLOWED_ORIGINS ?? '*').split(',').map((o) => o.trim()).filter(Boolean);
  if (configured.includes('*')) return '*';
  if (configured.includes(origin) || LOCALHOST_ORIGIN.test(origin)) return origin;
  return null;
}

// --- CORS -------------------------------------------------------------------------

app.use(
  '/api/*',
  cors({
    origin: (origin, c) => allowedOrigin(origin, c.env),
    allowMethods: ['GET', 'POST', 'OPTIONS'],
    allowHeaders: ['Content-Type'],
    maxAge: 86_400,
  }),
);

// --- health -----------------------------------------------------------------------

app.get('/api/health', (c) => c.json({ ok: true, version: VERSION }));

// --- checkout ---------------------------------------------------------------------

app.post('/api/checkout', async (c) => {
  const parsed = await readJsonObject(c, MAX_JSON_BODY_BYTES);
  if (!parsed.ok) return parsed.response;
  const { tier, currency, email, provider: requested } = parsed.value;

  if (!isPaidTier(tier)) return fail(c, 400, 'invalid_tier', "tier must be one of 'day_pass', 'pro_monthly', 'pro_annual'.");
  if (!isCurrency(currency)) return fail(c, 400, 'invalid_currency', "currency must be 'USD' or 'INR'.");
  if (email !== undefined && (typeof email !== 'string' || email.length > 254 || !EMAIL_RE.test(email))) {
    return fail(c, 400, 'invalid_email', 'email must be a valid address.');
  }
  if (requested !== undefined && !isProvider(requested)) return fail(c, 400, 'invalid_provider', "provider must be 'dodo' or 'razorpay'.");
  const provider: Provider = requested ?? defaultProvider(currency);
  if (provider === 'razorpay' && currency !== 'INR') return fail(c, 400, 'invalid_provider', 'Razorpay checkout supports INR only; use Dodo for USD.');

  const missing = missingCheckoutConfig(c.env, provider, tier);
  if (missing.length > 0) {
    return c.json(
      { error: 'checkout_not_configured', message: `Checkout via ${provider} is not configured on this deployment.`, provider, missing, instructions: setupInstructions(provider, missing) },
      503,
    );
  }

  const sessionId = generateSessionId();
  const now = new Date().toISOString();
  await insertCheckoutSession(c.env.DB, { sessionId, provider, tier, currency, now });
  try {
    const result = await createCheckoutSession(c.env, {
      sessionId,
      tier,
      currency,
      provider,
      email: email as string | undefined,
      returnUrl: `${appUrl(c.env, c)}/?checkout=success&sid=${sessionId}`,
    });
    return c.json({ checkoutUrl: result.checkoutUrl, sessionId, provider });
  } catch (error) {
    await expireCheckoutSession(c.env.DB, sessionId, new Date().toISOString());
    const detail = error instanceof ProviderApiError ? error.message : 'Provider request failed.';
    return fail(c, 502, 'provider_error', detail, { provider });
  }
});

app.get('/api/checkout/claim', async (c) => {
  const sid = c.req.query('sid');
  if (!sid) return fail(c, 400, 'missing_sid', 'sid query parameter is required.');
  const session = await getCheckoutSession(c.env.DB, sid);
  if (!session) return fail(c, 404, 'unknown_session', 'Unknown checkout session.');
  if (session.status !== 'completed' || !session.license_key) {
    return c.json({ ready: false, status: session.status });
  }
  const license = await getLicense(c.env.DB, session.license_key);
  if (!license) return c.json({ ready: false, status: session.status });
  const secret = c.env.LICENSE_SIGNING_SECRET;
  if (!secret) return fail(c, 503, 'signing_not_configured', 'LICENSE_SIGNING_SECRET is not set. Run: wrangler secret put LICENSE_SIGNING_SECRET');
  return c.json({
    ready: true,
    licenseKey: license.license_key,
    tier: license.tier,
    expiresAt: license.expires_at,
    signedToken: await tokenFor(license, secret),
  });
});

function tokenFor(license: LicenseRow, secret: string): Promise<string> {
  return signEntitlementToken({ tier: license.tier, exp: Math.floor(Date.parse(license.expires_at) / 1000), sub: license.license_key }, secret);
}

// --- webhooks ---------------------------------------------------------------------

interface MintOutcome {
  licenseKey: string | null;
  reason?: string;
}

async function applyPaymentEvent(env: Env, provider: Provider, ev: PaymentEvent, nowMs: number): Promise<MintOutcome> {
  const db = env.DB;
  const nowIso = new Date(nowMs).toISOString();
  const session = ev.sessionId ? await getCheckoutSession(db, ev.sessionId) : null;

  // Subscription renewal → extend the existing license instead of minting a new one.
  if (ev.subscriptionId) {
    const existing = await findLicenseBySubscription(db, provider, ev.subscriptionId);
    if (existing) {
      const base = Math.max(nowMs, Date.parse(existing.expires_at));
      await extendLicense(db, existing.license_key, tierExpiry(existing.tier, base));
      return { licenseKey: existing.license_key };
    }
  }

  // One license per checkout session, regardless of how many deliveries arrive.
  if (session?.status === 'completed' && session.license_key) return { licenseKey: session.license_key };

  const tier: PaidTier | null = ev.tier ?? (session && isPaidTier(session.tier) ? session.tier : null);
  if (!tier) return { licenseKey: null, reason: 'missing_tier' };

  const currency = ev.currency ?? session?.currency ?? 'USD';
  const amountMinor = ev.amountMinor ?? TIER_AMOUNT_MINOR[tier][currency === 'INR' ? 'INR' : 'USD'];
  const licenseKey = generateLicenseKey();
  await insertLicense(db, {
    license_key: licenseKey,
    email: ev.email,
    tier,
    status: 'active',
    provider,
    provider_customer_id: ev.customerId,
    provider_subscription_id: ev.subscriptionId,
    currency,
    amount_minor: amountMinor,
    created_at: nowIso,
    expires_at: tierExpiry(tier, nowMs),
  });
  if (session) await completeCheckoutSession(db, session.session_id, licenseKey, nowIso);
  if (env.RESEND_API_KEY && ev.email) await sendLicenseEmail(env, ev.email, licenseKey, tier);
  return { licenseKey };
}

/** Best effort: a failed email must never fail the webhook (the key is also delivered by /claim). */
async function sendLicenseEmail(env: Env, to: string, licenseKey: string, tier: PaidTier): Promise<void> {
  try {
    await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY ?? ''}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: env.RESEND_FROM ?? 'LoadCraft 3D <licenses@loadcraft.app>',
        to: [to],
        subject: 'Your LoadCraft 3D license key',
        text: `Thanks for choosing LoadCraft 3D (${tier}).\n\nYour license key: ${licenseKey}\n\nPaste it under Upgrade → Activate license key.`,
      }),
    });
  } catch (error) {
    console.warn('license email failed', error instanceof Error ? error.message : 'unknown');
  }
}

async function handleWebhook(c: AppContext, provider: Provider) {
  const secretName = provider === 'dodo' ? 'DODO_WEBHOOK_SECRET' : 'RAZORPAY_WEBHOOK_SECRET';
  const secret = c.env[secretName];
  if (!secret) {
    return c.json({ error: 'webhook_not_configured', message: `${secretName} is not set; cannot verify webhook.`, missing: [secretName], instructions: `wrangler secret put ${secretName}` }, 503);
  }
  const body = await readText(c, MAX_WEBHOOK_BYTES);
  if (!body.ok) return body.response;

  const verified =
    provider === 'dodo'
      ? await verifyDodoSignature(secret, { id: c.req.header('webhook-id'), timestamp: c.req.header('webhook-timestamp'), signature: c.req.header('webhook-signature') }, body.text)
      : await verifyRazorpaySignature(secret, c.req.header('x-razorpay-signature'), body.text);
  if (!verified) return fail(c, 401, 'invalid_signature', 'Webhook signature verification failed.');

  let json: unknown;
  try {
    json = JSON.parse(body.text);
  } catch {
    return fail(c, 400, 'invalid_json', 'Webhook body is not valid JSON.');
  }
  const ev = provider === 'dodo' ? parseDodoEvent(json) : parseRazorpayEvent(json);
  const eventId =
    (provider === 'dodo' ? c.req.header('webhook-id') : c.req.header('x-razorpay-event-id')) ??
    (ev.paymentId ? `${ev.eventType}:${ev.paymentId}` : `body:${await hmacSha256Hex('webhook-dedupe', body.text)}`);

  const nowMs = Date.now();
  const first = await recordWebhookEvent(c.env.DB, eventId, provider, ev.eventType, new Date(nowMs).toISOString());
  if (!first) return c.json({ ok: true, duplicate: true });
  if (ev.kind !== 'payment') return c.json({ ok: true, ignored: true });

  try {
    const outcome = await applyPaymentEvent(c.env, provider, ev, nowMs);
    if (!outcome.licenseKey) return c.json({ ok: true, ignored: true, reason: outcome.reason });
    return c.json({ ok: true, licenseKey: outcome.licenseKey });
  } catch (error) {
    // Release the claim so the provider's retry is processed instead of being swallowed as a duplicate.
    await releaseWebhookEvent(c.env.DB, eventId, provider);
    console.error('webhook processing failed', error instanceof Error ? error.message : 'unknown');
    return fail(c, 500, 'webhook_failed', 'Webhook processing failed; the provider should retry.');
  }
}

app.post('/api/webhooks/dodo', (c) => handleWebhook(c, 'dodo'));
app.post('/api/webhooks/razorpay', (c) => handleWebhook(c, 'razorpay'));

// --- license verification -----------------------------------------------------------

app.post('/api/license/verify', async (c) => {
  const parsed = await readJsonObject(c, MAX_JSON_BODY_BYTES);
  if (!parsed.ok) return parsed.response;
  const raw = parsed.value.licenseKey;
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > 64) return fail(c, 400, 'invalid_license_key', 'licenseKey must be a string.');
  const secret = c.env.LICENSE_SIGNING_SECRET;
  if (!secret) return fail(c, 503, 'signing_not_configured', 'LICENSE_SIGNING_SECRET is not set. Run: wrangler secret put LICENSE_SIGNING_SECRET');

  const key = normaliseKey(raw);
  const license = LICENSE_KEY_RE.test(key) ? await getLicense(c.env.DB, key) : null;
  if (!license) return c.json({ valid: false, reason: 'not_found' });
  if (license.status === 'revoked') return c.json({ valid: false, reason: 'revoked' });
  if (license.status === 'expired' || Date.parse(license.expires_at) <= Date.now()) {
    if (license.status === 'active') await setLicenseStatus(c.env.DB, license.license_key, 'expired');
    return c.json({ valid: false, reason: 'expired', expiresAt: license.expires_at });
  }
  return c.json({
    valid: true,
    tier: license.tier,
    expiresAt: license.expires_at,
    features: featuresForTier(license.tier),
    signedToken: await tokenFor(license, secret),
  });
});

// --- shares -----------------------------------------------------------------------

app.post('/api/shares', async (c) => {
  const parsed = await readJsonObject(c, MAX_SHARE_BODY_BYTES);
  if (!parsed.ok) return parsed.response;
  const { title, payload, licenseKey } = parsed.value;

  if (payload === undefined || payload === null) return fail(c, 400, 'missing_payload', 'payload is required.');
  if (title !== undefined && typeof title !== 'string') return fail(c, 400, 'invalid_title', 'title must be a string.');
  const payloadJson = JSON.stringify(payload);
  if (encoder.encode(payloadJson).byteLength > MAX_SHARE_PAYLOAD_BYTES) {
    return fail(c, 413, 'payload_too_large', 'Shared plan payload must be 512 KB or smaller.');
  }

  let tier: PaidTier | null = null;
  if (licenseKey !== undefined && licenseKey !== null) {
    const license = typeof licenseKey === 'string' && licenseKey.length <= 64 ? await getLicense(c.env.DB, normaliseKey(licenseKey)) : null;
    if (!license || license.status !== 'active' || Date.parse(license.expires_at) <= Date.now()) {
      return fail(c, 403, 'invalid_license', 'licenseKey is unknown, expired or revoked.');
    }
    tier = license.tier;
  }

  const now = Date.now();
  const row = {
    title: (title ?? '').trim().slice(0, 200) || 'Untitled plan',
    payload_json: payloadJson,
    created_at: new Date(now).toISOString(),
    expires_at: new Date(now + shareTtlMs(tier)).toISOString(),
  };
  for (let attempt = 0; attempt < 5; attempt++) {
    const slug = generateSlug();
    if (await insertSharedPlan(c.env.DB, { slug, ...row })) {
      return c.json({ slug, url: `${appUrl(c.env, c)}/view/${slug}` });
    }
  }
  return fail(c, 500, 'slug_collision', 'Could not allocate a share slug; please retry.');
});

app.get('/api/shares/:slug', async (c) => {
  const row = await getSharedPlan(c.env.DB, c.req.param('slug'));
  if (!row || Date.parse(row.expires_at) <= Date.now()) return fail(c, 404, 'not_found', 'Shared plan not found or expired.');
  return c.json({ title: row.title, payload: JSON.parse(row.payload_json) as unknown, createdAt: row.created_at, expiresAt: row.expires_at });
});

// --- fallbacks --------------------------------------------------------------------

app.notFound((c) => fail(c, 404, 'not_found', 'No such endpoint.'));
app.onError((error, c) => {
  console.error('unhandled error', error.message);
  return fail(c, 500, 'internal_error', 'Internal server error.');
});

export default app;

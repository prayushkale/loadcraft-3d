import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import app from '../index';
import type { Env } from '../index';
import {
  generateLicenseKey,
  hmacSha256Base64,
  hmacSha256Hex,
  signEntitlementToken,
  timingSafeEqual,
  verifyEntitlementToken,
} from '../crypto';

// ---------------------------------------------------------------------------
// Minimal in-memory D1 adapter backed by node:sqlite (loaded dynamically so the
// Worker tsconfig does not need Node typings). Implements only the surface that
// db.ts uses: prepare().bind().run()/first()/all().
// ---------------------------------------------------------------------------
interface SqliteStatement {
  run(...params: unknown[]): { changes: number | bigint };
  get(...params: unknown[]): Record<string, unknown> | undefined;
  all(...params: unknown[]): Record<string, unknown>[];
}
interface SqliteDatabase {
  exec(sql: string): void;
  prepare(sql: string): SqliteStatement;
}
interface SqliteModule {
  DatabaseSync: new (path: string) => SqliteDatabase;
}
interface FsModule {
  readFileSync(url: URL, encoding: 'utf8'): string;
}

const SQLITE_SPECIFIER = 'node:sqlite';
const FS_SPECIFIER = 'node:fs';

async function createTestDb(): Promise<{ d1: D1Database; raw: SqliteDatabase }> {
  const sqlite = (await import(/* @vite-ignore */ SQLITE_SPECIFIER)) as SqliteModule;
  const fs = (await import(/* @vite-ignore */ FS_SPECIFIER)) as FsModule;
  const raw = new sqlite.DatabaseSync(':memory:');
  raw.exec(fs.readFileSync(new URL('../../migrations/0001_init.sql', import.meta.url), 'utf8'));

  const prepare = (sql: string) => {
    let params: unknown[] = [];
    const stmt = {
      bind(...values: unknown[]) {
        params = values;
        return stmt;
      },
      async run() {
        const info = raw.prepare(sql).run(...params);
        return { success: true, meta: { changes: Number(info.changes) }, results: [] };
      },
      async first() {
        return raw.prepare(sql).get(...params) ?? null;
      },
      async all() {
        return { success: true, results: raw.prepare(sql).all(...params), meta: {} };
      },
    };
    return stmt;
  };
  return { d1: { prepare } as unknown as D1Database, raw };
}

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------
const DODO_SECRET_BYTES = 'dodo-test-signing-key-bytes!!';
const DODO_SECRET = `whsec_${btoa(DODO_SECRET_BYTES)}`;
const RZP_SECRET = 'razorpay-webhook-secret';
const SIGNING_SECRET = 'license-signing-secret-for-tests';
const enc = new TextEncoder();

async function independentHmac(keyBytes: Uint8Array, message: string): Promise<ArrayBuffer> {
  const key = await crypto.subtle.importKey('raw', keyBytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return crypto.subtle.sign('HMAC', key, enc.encode(message));
}
function toBase64(buf: ArrayBuffer): string {
  return btoa(String.fromCharCode(...new Uint8Array(buf)));
}
function toHex(buf: ArrayBuffer): string {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function dodoHeaders(body: string, opts: { id?: string; ts?: number; secret?: string } = {}): Promise<Record<string, string>> {
  const id = opts.id ?? 'msg_test_1';
  const ts = String(opts.ts ?? Math.floor(Date.now() / 1000));
  const rawSecret = (opts.secret ?? DODO_SECRET).replace(/^whsec_/, '');
  const keyBytes = Uint8Array.from(atob(rawSecret), (c) => c.charCodeAt(0));
  const sig = toBase64(await independentHmac(keyBytes, `${id}.${ts}.${body}`));
  return { 'content-type': 'application/json', 'webhook-id': id, 'webhook-timestamp': ts, 'webhook-signature': `v1,${sig}` };
}

function dodoEvent(sessionId: string, overrides: Record<string, unknown> = {}): string {
  return JSON.stringify({
    business_id: 'bus_test',
    type: 'payment.succeeded',
    timestamp: new Date().toISOString(),
    data: {
      payload_type: 'Payment',
      payment_id: 'pay_test_1',
      currency: 'USD',
      total_amount: 2900,
      customer: { customer_id: 'cus_1', email: 'buyer@example.com', name: 'Buyer' },
      metadata: { session_id: sessionId, tier: 'pro_monthly' },
      ...overrides,
    },
  });
}

function razorpayEvent(sessionId: string): string {
  return JSON.stringify({
    entity: 'event',
    event: 'payment_link.paid',
    payload: {
      payment_link: {
        entity: {
          id: 'plink_1',
          amount: 49900,
          currency: 'INR',
          customer: { email: 'indian@example.com' },
          notes: { session_id: sessionId, tier: 'day_pass' },
        },
      },
      payment: { entity: { id: 'pay_rzp_1', amount: 49900, currency: 'INR', email: 'indian@example.com' } },
    },
  });
}

function post(path: string, body: string, headers: Record<string, string> = { 'content-type': 'application/json' }) {
  return { path, init: { method: 'POST', headers, body } };
}

let raw: SqliteDatabase;
let env: Env;

async function seedSession(id: string, tier: string, provider: string, currency: string): Promise<void> {
  const now = new Date().toISOString();
  raw
    .prepare('INSERT INTO checkout_sessions (session_id, provider, tier, currency, status, license_key, created_at, updated_at) VALUES (?, ?, ?, ?, ?, NULL, ?, ?)')
    .run(id, provider, tier, currency, 'pending', now, now);
}

function call(path: string, init?: RequestInit, envOverride?: Partial<Env>) {
  return app.request(path, init, { ...env, ...envOverride });
}

beforeEach(async () => {
  const made = await createTestDb();
  raw = made.raw;
  env = {
    DB: made.d1,
    ALLOWED_ORIGINS: 'https://loadcraft.example',
    APP_URL: 'https://loadcraft.example',
    DODO_API_KEY: 'dodo_key',
    DODO_WEBHOOK_SECRET: DODO_SECRET,
    DODO_PRODUCT_DAY_PASS: 'pdt_day',
    DODO_PRODUCT_PRO_MONTHLY: 'pdt_month',
    DODO_PRODUCT_PRO_ANNUAL: 'pdt_year',
    DODO_ENV: 'test',
    RAZORPAY_KEY_ID: 'rzp_test_id',
    RAZORPAY_KEY_SECRET: 'rzp_test_secret',
    RAZORPAY_WEBHOOK_SECRET: RZP_SECRET,
    LICENSE_SIGNING_SECRET: SIGNING_SECRET,
  };
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

// ---------------------------------------------------------------------------
describe('health & CORS', () => {
  test('GET /api/health returns 200 ok', async () => {
    const res = await call('/api/health');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, version: '1.0.0' });
  });

  test('CORS preflight allows configured origin and localhost, not strangers', async () => {
    const ok = await call('/api/shares', {
      method: 'OPTIONS',
      headers: { origin: 'https://loadcraft.example', 'access-control-request-method': 'POST', 'access-control-request-headers': 'content-type' },
    });
    expect(ok.status).toBe(204);
    expect(ok.headers.get('access-control-allow-origin')).toBe('https://loadcraft.example');
    expect(ok.headers.get('access-control-allow-methods')).toContain('POST');

    const dev = await call('/api/health', { headers: { origin: 'http://localhost:5173' } });
    expect(dev.headers.get('access-control-allow-origin')).toBe('http://localhost:5173');

    const evil = await call('/api/health', { headers: { origin: 'https://evil.example' } });
    expect(evil.headers.get('access-control-allow-origin')).toBeNull();
  });
});

describe('POST /api/checkout', () => {
  test('returns structured 503 with setup instructions when provider keys are absent', async () => {
    const r = post('/api/checkout', JSON.stringify({ tier: 'day_pass', currency: 'USD' }));
    const res = await call(r.path, r.init, { DODO_API_KEY: undefined });
    expect(res.status).toBe(503);
    const body = (await res.json()) as { error: string; provider: string; missing: string[]; instructions: string };
    expect(body.error).toBe('checkout_not_configured');
    expect(body.provider).toBe('dodo');
    expect(body.missing).toContain('DODO_API_KEY');
    expect(body.instructions).toContain('wrangler secret put');
    const count = raw.prepare('SELECT COUNT(*) AS n FROM checkout_sessions').get();
    expect(count?.n).toBe(0);
  });

  test('rejects bad JSON, unknown tier and mismatched provider/currency with 400', async () => {
    const bad = post('/api/checkout', '{nope');
    expect((await call(bad.path, bad.init)).status).toBe(400);
    const tier = post('/api/checkout', JSON.stringify({ tier: 'enterprise', currency: 'USD' }));
    expect((await call(tier.path, tier.init)).status).toBe(400);
    const mismatch = post('/api/checkout', JSON.stringify({ tier: 'day_pass', currency: 'USD', provider: 'razorpay' }));
    expect((await call(mismatch.path, mismatch.init)).status).toBe(400);
  });

  test('Dodo: creates pending session, sends session_id metadata + return_url, returns checkoutUrl', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ session_id: 'cks_1', checkout_url: 'https://test.checkout.dodopayments.com/session/cks_1' }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const r = post('/api/checkout', JSON.stringify({ tier: 'pro_monthly', currency: 'USD', email: 'a@b.co' }));
    const res = await call(r.path, r.init);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { checkoutUrl: string; sessionId: string; provider: string };
    expect(body.provider).toBe('dodo');
    expect(body.checkoutUrl).toContain('dodopayments.com');

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://test.dodopayments.com/checkouts');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer dodo_key');
    const sent = JSON.parse(init.body as string) as { product_cart: { product_id: string }[]; return_url: string; metadata: Record<string, string> };
    expect(sent.product_cart[0]?.product_id).toBe('pdt_month');
    expect(sent.return_url).toBe(`https://loadcraft.example/?checkout=success&sid=${body.sessionId}`);
    expect(sent.metadata.session_id).toBe(body.sessionId);
    expect(sent.metadata.tier).toBe('pro_monthly');
    const row = raw.prepare('SELECT status FROM checkout_sessions WHERE session_id = ?').get(body.sessionId);
    expect(row?.status).toBe('pending');
  });

  test('Razorpay: INR creates a payment link with notes.session_id and Basic auth', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ id: 'plink_9', short_url: 'https://rzp.io/i/abc' }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const r = post('/api/checkout', JSON.stringify({ tier: 'day_pass', currency: 'INR' }));
    const res = await call(r.path, r.init);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { checkoutUrl: string; sessionId: string; provider: string };
    expect(body.provider).toBe('razorpay');
    expect(body.checkoutUrl).toBe('https://rzp.io/i/abc');
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.razorpay.com/v1/payment_links');
    expect((init.headers as Record<string, string>).Authorization).toBe(`Basic ${btoa('rzp_test_id:rzp_test_secret')}`);
    const sent = JSON.parse(init.body as string) as { amount: number; currency: string; notes: Record<string, string>; callback_url: string };
    expect(sent.amount).toBe(49900);
    expect(sent.currency).toBe('INR');
    expect(sent.notes.session_id).toBe(body.sessionId);
    expect(sent.callback_url).toContain(`sid=${body.sessionId}`);
  });

  test('provider API failure -> 502 and session marked expired', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('boom', { status: 500 })));
    const r = post('/api/checkout', JSON.stringify({ tier: 'day_pass', currency: 'USD' }));
    const res = await call(r.path, r.init);
    expect(res.status).toBe(502);
    const row = raw.prepare('SELECT status FROM checkout_sessions').get();
    expect(row?.status).toBe('expired');
  });
});

describe('Dodo webhook', () => {
  test('rejects invalid HMAC signature with 401', async () => {
    const body = dodoEvent('cs_x');
    const headers = await dodoHeaders(body);
    headers['webhook-signature'] = 'v1,AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=';
    const res = await call('/api/webhooks/dodo', { method: 'POST', headers, body });
    expect(res.status).toBe(401);
    expect(raw.prepare('SELECT COUNT(*) AS n FROM licenses').get()?.n).toBe(0);
  });

  test('rejects signature signed with a different secret, and missing headers', async () => {
    const body = dodoEvent('cs_x');
    const wrong = await dodoHeaders(body, { secret: `whsec_${btoa('some-other-secret')}` });
    expect((await call('/api/webhooks/dodo', { method: 'POST', headers: wrong, body })).status).toBe(401);
    expect((await call('/api/webhooks/dodo', { method: 'POST', body })).status).toBe(401);
  });

  test('rejects timestamp outside the 5 minute tolerance with 401', async () => {
    const body = dodoEvent('cs_x');
    const stale = await dodoHeaders(body, { ts: Math.floor(Date.now() / 1000) - 6 * 60 });
    expect((await call('/api/webhooks/dodo', { method: 'POST', headers: stale, body })).status).toBe(401);
    const future = await dodoHeaders(body, { ts: Math.floor(Date.now() / 1000) + 6 * 60 });
    expect((await call('/api/webhooks/dodo', { method: 'POST', headers: future, body })).status).toBe(401);
  });

  test('accepts any matching v1 signature in a space separated list', async () => {
    await seedSession('cs_multi', 'pro_monthly', 'dodo', 'USD');
    const body = dodoEvent('cs_multi');
    const headers = await dodoHeaders(body);
    headers['webhook-signature'] = `v1,AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA= ${headers['webhook-signature']}`;
    expect((await call('/api/webhooks/dodo', { method: 'POST', headers, body })).status).toBe(200);
  });

  test('valid signature mints active license, completes checkout session, deduplicates replayed event', async () => {
    await seedSession('cs_1', 'pro_monthly', 'dodo', 'USD');
    const body = dodoEvent('cs_1');
    const headers = await dodoHeaders(body);

    const res = await call('/api/webhooks/dodo', { method: 'POST', headers, body });
    expect(res.status).toBe(200);
    const json = (await res.json()) as { ok: boolean; licenseKey: string };
    expect(json.ok).toBe(true);
    expect(json.licenseKey).toMatch(/^LC3D-[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);

    const lic = raw.prepare('SELECT * FROM licenses WHERE license_key = ?').get(json.licenseKey);
    expect(lic?.status).toBe('active');
    expect(lic?.tier).toBe('pro_monthly');
    expect(lic?.provider).toBe('dodo');
    expect(lic?.currency).toBe('USD');
    expect(lic?.amount_minor).toBe(2900);
    expect(lic?.email).toBe('buyer@example.com');
    const days = (Date.parse(String(lic?.expires_at)) - Date.parse(String(lic?.created_at))) / 86_400_000;
    expect(days).toBeCloseTo(31, 3);
    const sess = raw.prepare('SELECT status, license_key FROM checkout_sessions WHERE session_id = ?').get('cs_1');
    expect(sess).toMatchObject({ status: 'completed', license_key: json.licenseKey });

    // replay of the very same delivery must not double-mint
    const replay = await call('/api/webhooks/dodo', { method: 'POST', headers, body });
    expect(replay.status).toBe(200);
    expect(((await replay.json()) as { duplicate?: boolean }).duplicate).toBe(true);
    expect(raw.prepare('SELECT COUNT(*) AS n FROM licenses').get()?.n).toBe(1);
    expect(raw.prepare('SELECT COUNT(*) AS n FROM webhook_events').get()?.n).toBe(1);
  });

  test('a different delivery id for an already-completed session does not mint a second license', async () => {
    await seedSession('cs_2', 'pro_monthly', 'dodo', 'USD');
    const body = dodoEvent('cs_2');
    await call('/api/webhooks/dodo', { method: 'POST', headers: await dodoHeaders(body, { id: 'msg_a' }), body });
    const again = await call('/api/webhooks/dodo', { method: 'POST', headers: await dodoHeaders(body, { id: 'msg_b' }), body });
    expect(again.status).toBe(200);
    expect(raw.prepare('SELECT COUNT(*) AS n FROM licenses').get()?.n).toBe(1);
  });

  test('subscription renewal extends the existing license instead of minting a new one', async () => {
    await seedSession('cs_3', 'pro_monthly', 'dodo', 'USD');
    const first = dodoEvent('cs_3', { subscription_id: 'sub_1' });
    const r1 = await call('/api/webhooks/dodo', { method: 'POST', headers: await dodoHeaders(first, { id: 'msg_1' }), body: first });
    const key = ((await r1.json()) as { licenseKey: string }).licenseKey;
    const before = String(raw.prepare('SELECT expires_at FROM licenses WHERE license_key = ?').get(key)?.expires_at);

    const renewal = dodoEvent('', { subscription_id: 'sub_1', payment_id: 'pay_renew', metadata: {} });
    const r2 = await call('/api/webhooks/dodo', { method: 'POST', headers: await dodoHeaders(renewal, { id: 'msg_2' }), body: renewal });
    expect(r2.status).toBe(200);
    expect(((await r2.json()) as { licenseKey: string }).licenseKey).toBe(key);
    expect(raw.prepare('SELECT COUNT(*) AS n FROM licenses').get()?.n).toBe(1);
    const after = String(raw.prepare('SELECT expires_at FROM licenses WHERE license_key = ?').get(key)?.expires_at);
    expect(Date.parse(after)).toBeGreaterThan(Date.parse(before) + 30 * 86_400_000);
  });

  test('non-payment events are acknowledged and ignored; bad JSON with valid signature is 400', async () => {
    const other = JSON.stringify({ type: 'payment.failed', data: {} });
    const res = await call('/api/webhooks/dodo', { method: 'POST', headers: await dodoHeaders(other, { id: 'msg_f' }), body: other });
    expect(res.status).toBe(200);
    expect(raw.prepare('SELECT COUNT(*) AS n FROM licenses').get()?.n).toBe(0);

    const junk = '{not json';
    const bad = await call('/api/webhooks/dodo', { method: 'POST', headers: await dodoHeaders(junk, { id: 'msg_j' }), body: junk });
    expect(bad.status).toBe(400);
  });

  test('returns 503 when DODO_WEBHOOK_SECRET is not configured', async () => {
    const body = dodoEvent('cs_x');
    const res = await call('/api/webhooks/dodo', { method: 'POST', headers: await dodoHeaders(body), body }, { DODO_WEBHOOK_SECRET: undefined });
    expect(res.status).toBe(503);
  });

  test('oversized webhook body is rejected with 413', async () => {
    const body = 'x'.repeat(1_100_000);
    const res = await call('/api/webhooks/dodo', { method: 'POST', headers: await dodoHeaders('x'), body });
    expect(res.status).toBe(413);
  });
});

describe('GET /api/checkout/claim', () => {
  test('returns ready=false while pending, 404 for unknown sid, 400 without sid', async () => {
    await seedSession('cs_pending', 'day_pass', 'dodo', 'USD');
    const pending = await call('/api/checkout/claim?sid=cs_pending');
    expect(pending.status).toBe(200);
    expect(await pending.json()).toMatchObject({ ready: false });
    expect((await call('/api/checkout/claim?sid=cs_missing')).status).toBe(404);
    expect((await call('/api/checkout/claim')).status).toBe(400);
  });

  test('returns ready=true with licenseKey and verifiable signedToken after webhook completes', async () => {
    await seedSession('cs_claim', 'pro_monthly', 'dodo', 'USD');
    const body = dodoEvent('cs_claim');
    const hook = await call('/api/webhooks/dodo', { method: 'POST', headers: await dodoHeaders(body), body });
    const { licenseKey } = (await hook.json()) as { licenseKey: string };

    const res = await call('/api/checkout/claim?sid=cs_claim');
    expect(res.status).toBe(200);
    const claim = (await res.json()) as { ready: boolean; licenseKey: string; tier: string; expiresAt: string; signedToken: string };
    expect(claim.ready).toBe(true);
    expect(claim.licenseKey).toBe(licenseKey);
    expect(claim.tier).toBe('pro_monthly');
    expect(Date.parse(claim.expiresAt)).toBeGreaterThan(Date.now());
    const payload = await verifyEntitlementToken(claim.signedToken, SIGNING_SECRET);
    expect(payload?.tier).toBe('pro_monthly');
    expect(payload?.sub).toBe(licenseKey);
  });
});

describe('Razorpay webhook', () => {
  test('rejects invalid signature with 401', async () => {
    const body = razorpayEvent('cs_r');
    const res = await call('/api/webhooks/razorpay', { method: 'POST', headers: { 'content-type': 'application/json', 'x-razorpay-signature': 'deadbeef' }, body });
    expect(res.status).toBe(401);
  });

  test('valid signature mints active INR license and completes session; replay is deduplicated', async () => {
    await seedSession('cs_r', 'day_pass', 'razorpay', 'INR');
    const body = razorpayEvent('cs_r');
    const sig = toHex(await independentHmac(enc.encode(RZP_SECRET), body));
    const headers = { 'content-type': 'application/json', 'x-razorpay-signature': sig, 'x-razorpay-event-id': 'evt_rzp_1' };
    const res = await call('/api/webhooks/razorpay', { method: 'POST', headers, body });
    expect(res.status).toBe(200);
    const { licenseKey } = (await res.json()) as { licenseKey: string };
    const lic = raw.prepare('SELECT * FROM licenses WHERE license_key = ?').get(licenseKey);
    expect(lic).toMatchObject({ status: 'active', tier: 'day_pass', provider: 'razorpay', currency: 'INR', amount_minor: 49900, email: 'indian@example.com' });
    const hours = (Date.parse(String(lic?.expires_at)) - Date.parse(String(lic?.created_at))) / 3_600_000;
    expect(hours).toBeCloseTo(24, 3);
    expect(raw.prepare('SELECT status FROM checkout_sessions WHERE session_id = ?').get('cs_r')?.status).toBe('completed');

    const replay = await call('/api/webhooks/razorpay', { method: 'POST', headers, body });
    expect(replay.status).toBe(200);
    expect(raw.prepare('SELECT COUNT(*) AS n FROM licenses').get()?.n).toBe(1);
  });
});

describe('POST /api/license/verify', () => {
  async function mint(tier: string, expiresAt: string, status = 'active'): Promise<string> {
    const key = generateLicenseKey();
    raw
      .prepare('INSERT INTO licenses (license_key, email, tier, status, provider, provider_customer_id, provider_subscription_id, currency, amount_minor, created_at, expires_at) VALUES (?, ?, ?, ?, ?, NULL, NULL, ?, ?, ?, ?)')
      .run(key, 'x@y.z', tier, status, 'manual', 'USD', 900, new Date().toISOString(), expiresAt);
    return key;
  }
  const verify = (licenseKey: unknown) => call('/api/license/verify', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ licenseKey }) });

  test('validates minted key; rejects unknown, expired and revoked keys', async () => {
    const good = await mint('pro_annual', new Date(Date.now() + 86_400_000).toISOString());
    const res = await verify(good);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { valid: boolean; tier: string; expiresAt: string; features: Record<string, unknown>; signedToken: string };
    expect(body.valid).toBe(true);
    expect(body.tier).toBe('pro_annual');
    expect(body.features).toMatchObject({ maxItems: 2500, maxContainers: 10, fullPdf: true, customBranding: true });
    expect((await verifyEntitlementToken(body.signedToken, SIGNING_SECRET))?.tier).toBe('pro_annual');

    const unknown = await verify('LC3D-AAAA-BBBB-CCCC-DDDD');
    expect(await unknown.json()).toMatchObject({ valid: false });

    const expired = await mint('day_pass', new Date(Date.now() - 1000).toISOString());
    const expiredBody = (await (await verify(expired)).json()) as { valid: boolean; reason: string };
    expect(expiredBody).toMatchObject({ valid: false, reason: 'expired' });
    expect(raw.prepare('SELECT status FROM licenses WHERE license_key = ?').get(expired)?.status).toBe('expired');

    const revoked = await mint('pro_monthly', new Date(Date.now() + 86_400_000).toISOString(), 'revoked');
    expect(await (await verify(revoked)).json()).toMatchObject({ valid: false, reason: 'revoked' });
  });

  test('malformed bodies are 400', async () => {
    expect((await call('/api/license/verify', { method: 'POST', body: '{oops' })).status).toBe(400);
    expect((await verify(42)).status).toBe(400);
  });
});

describe('shares', () => {
  const create = (payload: unknown) => call('/api/shares', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) });

  test('POST + GET round-trips a plan and rejects > 512KB payload', async () => {
    const plan = { container: 'c40hc', items: [{ sku: 'A', qty: 3 }], blob: 'lz-compressed-string' };
    const res = await create({ title: 'Export 40HC', payload: plan });
    expect(res.status).toBe(200);
    const { slug, url } = (await res.json()) as { slug: string; url: string };
    expect(slug).toMatch(/^[A-Za-z0-9_-]{8}$/);
    expect(url).toBe(`https://loadcraft.example/view/${slug}`);

    const got = await call(`/api/shares/${slug}`);
    expect(got.status).toBe(200);
    const stored = (await got.json()) as { title: string; payload: unknown; createdAt: string; expiresAt: string };
    expect(stored.title).toBe('Export 40HC');
    expect(stored.payload).toEqual(plan);
    const days = (Date.parse(stored.expiresAt) - Date.parse(stored.createdAt)) / 86_400_000;
    expect(days).toBeCloseTo(30, 3);

    const big = await create({ title: 'big', payload: { blob: 'x'.repeat(513 * 1024) } });
    expect(big.status).toBe(413);
  });

  test('404 for missing and expired slugs; 400 for bad JSON / missing payload', async () => {
    expect((await call('/api/shares/nope1234')).status).toBe(404);
    const { slug } = (await (await create({ title: 't', payload: { a: 1 } })).json()) as { slug: string };
    raw.prepare('UPDATE shared_plans SET expires_at = ? WHERE slug = ?').run(new Date(Date.now() - 1000).toISOString(), slug);
    expect((await call(`/api/shares/${slug}`)).status).toBe(404);

    expect((await call('/api/shares', { method: 'POST', body: '[[[' })).status).toBe(400);
    expect((await create({ title: 't' })).status).toBe(400);
  });

  test('oversized raw request body is rejected before parsing', async () => {
    const res = await call('/api/shares', { method: 'POST', headers: { 'content-type': 'application/json' }, body: 'x'.repeat(600 * 1024) });
    expect(res.status).toBe(413);
  });

  test('licenseKey: invalid -> 403, pro annual -> 1 year, day pass -> 30 days', async () => {
    expect((await create({ title: 't', payload: { a: 1 }, licenseKey: 'LC3D-AAAA-BBBB-CCCC-DDDD' })).status).toBe(403);

    const insert = raw.prepare('INSERT INTO licenses (license_key, email, tier, status, provider, currency, amount_minor, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)');
    const future = new Date(Date.now() + 86_400_000 * 5).toISOString();
    insert.run('LC3D-PROO-AAAA-BBBB-CCCC', 'a@b.c', 'pro_annual', 'active', 'manual', 'USD', 1, new Date().toISOString(), future);
    insert.run('LC3D-DAYY-AAAA-BBBB-CCCC', 'a@b.c', 'day_pass', 'active', 'manual', 'USD', 1, new Date().toISOString(), future);

    const pro = (await (await create({ title: 't', payload: 1, licenseKey: 'LC3D-PROO-AAAA-BBBB-CCCC' })).json()) as { slug: string };
    const proRow = (await (await call(`/api/shares/${pro.slug}`)).json()) as { createdAt: string; expiresAt: string };
    expect((Date.parse(proRow.expiresAt) - Date.parse(proRow.createdAt)) / 86_400_000).toBeCloseTo(365, 3);

    const day = (await (await create({ title: 't', payload: 1, licenseKey: 'LC3D-DAYY-AAAA-BBBB-CCCC' })).json()) as { slug: string };
    const dayRow = (await (await call(`/api/shares/${day.slug}`)).json()) as { createdAt: string; expiresAt: string };
    expect((Date.parse(dayRow.expiresAt) - Date.parse(dayRow.createdAt)) / 86_400_000).toBeCloseTo(30, 3);
  });
});

describe('crypto helpers', () => {
  test('generateLicenseKey format uses unambiguous alphabet and is unique', () => {
    const keys = new Set(Array.from({ length: 200 }, () => generateLicenseKey()));
    expect(keys.size).toBe(200);
    for (const k of keys) expect(k).toMatch(/^LC3D-[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{4}(-[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{4}){3}$/);
  });

  test('hmac helpers match RFC 4231 test case 2 and timingSafeEqual behaves', async () => {
    const hex = await hmacSha256Hex('Jefe', 'what do ya want for nothing?');
    expect(hex).toBe('5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843');
    expect(await hmacSha256Base64('Jefe', 'what do ya want for nothing?')).toBe(btoa(String.fromCharCode(...hex.match(/../g)!.map((h) => parseInt(h, 16)))));
    expect(timingSafeEqual('abc', 'abc')).toBe(true);
    expect(timingSafeEqual('abc', 'abd')).toBe(false);
    expect(timingSafeEqual('abc', 'abcd')).toBe(false);
  });

  test('entitlement token round-trips, rejects tampering, wrong secret and expiry', async () => {
    const exp = Math.floor(Date.now() / 1000) + 60;
    const token = await signEntitlementToken({ tier: 'day_pass', exp, sub: 'LC3D-X' }, SIGNING_SECRET);
    expect(token.split('.')).toHaveLength(2);
    expect(await verifyEntitlementToken(token, SIGNING_SECRET)).toMatchObject({ tier: 'day_pass', exp, sub: 'LC3D-X' });
    expect(await verifyEntitlementToken(token, 'other-secret')).toBeNull();
    const [p, s] = token.split('.') as [string, string];
    const forged = `${btoa(JSON.stringify({ tier: 'pro_annual', exp, sub: 'LC3D-X' })).replace(/=+$/, '')}.${s}`;
    expect(await verifyEntitlementToken(forged, SIGNING_SECRET)).toBeNull();
    expect(await verifyEntitlementToken(`${p}.`, SIGNING_SECRET)).toBeNull();
    expect(await verifyEntitlementToken('garbage', SIGNING_SECRET)).toBeNull();
    const old = await signEntitlementToken({ tier: 'day_pass', exp: Math.floor(Date.now() / 1000) - 10, sub: 'k' }, SIGNING_SECRET);
    expect(await verifyEntitlementToken(old, SIGNING_SECRET)).toBeNull();
  });
});

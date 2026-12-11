/** Typed D1 helpers. Uses only prepare().bind().run()/first()/all(). */

export type PaidTier = 'day_pass' | 'pro_monthly' | 'pro_annual';
export type LicenseStatus = 'active' | 'expired' | 'revoked';
export type LicenseProvider = 'dodo' | 'razorpay' | 'manual';
export type SessionStatus = 'pending' | 'completed' | 'expired';

export interface LicenseRow {
  license_key: string;
  email: string;
  tier: PaidTier;
  status: LicenseStatus;
  provider: LicenseProvider;
  provider_customer_id: string | null;
  provider_subscription_id: string | null;
  currency: string;
  amount_minor: number;
  created_at: string;
  expires_at: string;
}

export interface CheckoutSessionRow {
  session_id: string;
  provider: string;
  tier: string;
  currency: string;
  status: SessionStatus;
  license_key: string | null;
  created_at: string;
  updated_at: string;
}

export interface SharedPlanRow {
  slug: string;
  title: string;
  payload_json: string;
  created_at: string;
  expires_at: string;
}

// --- licenses ---------------------------------------------------------------

export async function insertLicense(db: D1Database, row: LicenseRow): Promise<void> {
  await db
    .prepare(
      `INSERT INTO licenses (license_key, email, tier, status, provider, provider_customer_id, provider_subscription_id, currency, amount_minor, created_at, expires_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(row.license_key, row.email, row.tier, row.status, row.provider, row.provider_customer_id, row.provider_subscription_id, row.currency, row.amount_minor, row.created_at, row.expires_at)
    .run();
}

export function getLicense(db: D1Database, licenseKey: string): Promise<LicenseRow | null> {
  return db.prepare('SELECT * FROM licenses WHERE license_key = ?').bind(licenseKey).first<LicenseRow>();
}

export function findLicenseBySubscription(db: D1Database, provider: string, subscriptionId: string): Promise<LicenseRow | null> {
  return db
    .prepare('SELECT * FROM licenses WHERE provider = ? AND provider_subscription_id = ? ORDER BY created_at DESC LIMIT 1')
    .bind(provider, subscriptionId)
    .first<LicenseRow>();
}

export async function extendLicense(db: D1Database, licenseKey: string, expiresAt: string): Promise<void> {
  await db.prepare("UPDATE licenses SET expires_at = ?, status = 'active' WHERE license_key = ?").bind(expiresAt, licenseKey).run();
}

export async function setLicenseStatus(db: D1Database, licenseKey: string, status: LicenseStatus): Promise<void> {
  await db.prepare('UPDATE licenses SET status = ? WHERE license_key = ?').bind(status, licenseKey).run();
}

// --- webhook idempotency ----------------------------------------------------

/** Atomically claims an event id. Returns true if this is the first delivery. */
export async function recordWebhookEvent(db: D1Database, eventId: string, provider: string, eventType: string, receivedAt: string): Promise<boolean> {
  const res = await db
    .prepare('INSERT OR IGNORE INTO webhook_events (event_id, provider, event_type, received_at) VALUES (?, ?, ?, ?)')
    .bind(`${provider}:${eventId}`, provider, eventType, receivedAt)
    .run();
  return (res.meta?.changes ?? 0) > 0;
}

/** Releases a claimed event so the provider's retry can be processed after a failure. */
export async function releaseWebhookEvent(db: D1Database, eventId: string, provider: string): Promise<void> {
  await db.prepare('DELETE FROM webhook_events WHERE event_id = ?').bind(`${provider}:${eventId}`).run();
}

// --- shared plans -----------------------------------------------------------

/** Returns false if the slug already exists. */
export async function insertSharedPlan(db: D1Database, row: SharedPlanRow): Promise<boolean> {
  const res = await db
    .prepare('INSERT OR IGNORE INTO shared_plans (slug, title, payload_json, created_at, expires_at) VALUES (?, ?, ?, ?, ?)')
    .bind(row.slug, row.title, row.payload_json, row.created_at, row.expires_at)
    .run();
  return (res.meta?.changes ?? 0) > 0;
}

export function getSharedPlan(db: D1Database, slug: string): Promise<SharedPlanRow | null> {
  return db.prepare('SELECT * FROM shared_plans WHERE slug = ?').bind(slug).first<SharedPlanRow>();
}

// --- checkout sessions ------------------------------------------------------

export async function insertCheckoutSession(db: D1Database, row: { sessionId: string; provider: string; tier: string; currency: string; now: string }): Promise<void> {
  await db
    .prepare("INSERT INTO checkout_sessions (session_id, provider, tier, currency, status, license_key, created_at, updated_at) VALUES (?, ?, ?, ?, 'pending', NULL, ?, ?)")
    .bind(row.sessionId, row.provider, row.tier, row.currency, row.now, row.now)
    .run();
}

export function getCheckoutSession(db: D1Database, sessionId: string): Promise<CheckoutSessionRow | null> {
  return db.prepare('SELECT * FROM checkout_sessions WHERE session_id = ?').bind(sessionId).first<CheckoutSessionRow>();
}

export async function completeCheckoutSession(db: D1Database, sessionId: string, licenseKey: string, now: string): Promise<void> {
  await db
    .prepare("UPDATE checkout_sessions SET status = 'completed', license_key = ?, updated_at = ? WHERE session_id = ?")
    .bind(licenseKey, now, sessionId)
    .run();
}

export async function expireCheckoutSession(db: D1Database, sessionId: string, now: string): Promise<void> {
  await db.prepare("UPDATE checkout_sessions SET status = 'expired', updated_at = ? WHERE session_id = ? AND status = 'pending'").bind(now, sessionId).run();
}

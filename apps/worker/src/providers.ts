import type { Env } from './env';
import type { PaidTier } from './db';
import { base64ToBytes, hmacSha256Base64, hmacSha256Hex, timingSafeEqual } from './crypto';

export type Provider = 'dodo' | 'razorpay';
export type Currency = 'USD' | 'INR';

export const PAID_TIERS: readonly PaidTier[] = ['day_pass', 'pro_monthly', 'pro_annual'];
export const WEBHOOK_TOLERANCE_SECONDS = 5 * 60;

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** tier → license lifetime. */
export const TIER_TTL_MS: Record<PaidTier, number> = {
  day_pass: 24 * HOUR,
  pro_monthly: 31 * DAY,
  pro_annual: 366 * DAY,
};

/** Minor units (cents / paise) from SPEC §7.1. */
export const TIER_AMOUNT_MINOR: Record<PaidTier, Record<Currency, number>> = {
  day_pass: { USD: 900, INR: 49_900 },
  pro_monthly: { USD: 2_900, INR: 199_900 },
  pro_annual: { USD: 24_900, INR: 1_699_900 },
};

const TIER_LABEL: Record<PaidTier, string> = {
  day_pass: 'LoadCraft 3D Day Pass (24h)',
  pro_monthly: 'LoadCraft 3D Pro Monthly',
  pro_annual: 'LoadCraft 3D Pro Annual',
};

export function isPaidTier(value: unknown): value is PaidTier {
  return typeof value === 'string' && (PAID_TIERS as readonly string[]).includes(value);
}
export function isCurrency(value: unknown): value is Currency {
  return value === 'USD' || value === 'INR';
}
export function isProvider(value: unknown): value is Provider {
  return value === 'dodo' || value === 'razorpay';
}

export function tierExpiry(tier: PaidTier, fromMs: number): string {
  return new Date(fromMs + TIER_TTL_MS[tier]).toISOString();
}

/** Free / day-pass links live 30 days; pro links 1 year. */
export function shareTtlMs(tier: PaidTier | null): number {
  return tier === 'pro_monthly' || tier === 'pro_annual' ? 365 * DAY : 30 * DAY;
}

export interface TierFeatures {
  maxSkus: number | null;
  maxItems: number;
  maxContainers: number;
  fullPdf: boolean;
  customBranding: boolean;
  shortLinks: boolean;
  shareLinkDays: number;
  savedTemplates: boolean;
  coordinatesExport: boolean;
}

export function featuresForTier(tier: PaidTier): TierFeatures {
  const pro = tier !== 'day_pass';
  return {
    maxSkus: null,
    maxItems: 2500,
    maxContainers: 10,
    fullPdf: true,
    customBranding: pro,
    shortLinks: true,
    shareLinkDays: shareTtlMs(tier) / DAY,
    savedTemplates: pro,
    coordinatesExport: true,
  };
}

export function defaultProvider(currency: Currency): Provider {
  return currency === 'INR' ? 'razorpay' : 'dodo';
}

// --- configuration ------------------------------------------------------------

const DODO_PRODUCT_VAR: Record<PaidTier, keyof Env> = {
  day_pass: 'DODO_PRODUCT_DAY_PASS',
  pro_monthly: 'DODO_PRODUCT_PRO_MONTHLY',
  pro_annual: 'DODO_PRODUCT_PRO_ANNUAL',
};

/** Names of env vars that must be set before `createCheckoutSession` can run. */
export function missingCheckoutConfig(env: Env, provider: Provider, tier: PaidTier): string[] {
  const required: (keyof Env)[] = provider === 'dodo' ? ['DODO_API_KEY', DODO_PRODUCT_VAR[tier]] : ['RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET'];
  return required.filter((name) => !env[name]);
}

export function setupInstructions(provider: Provider, missing: string[]): string {
  const cmds = missing.map((name) => `wrangler secret put ${name}`).join('\n');
  const where =
    provider === 'dodo'
      ? 'Create products for each tier in the Dodo Payments dashboard (use their product ids for DODO_PRODUCT_*), generate an API key, and register /api/webhooks/dodo as a webhook endpoint (copy its signing secret into DODO_WEBHOOK_SECRET).'
      : 'Generate API keys in the Razorpay dashboard and register /api/webhooks/razorpay with the payment_link.paid event (set RAZORPAY_WEBHOOK_SECRET to the secret you choose).';
  return `${where}\nThen set the missing values (for local dev put them in apps/worker/.dev.vars):\n${cmds}`;
}

export class ProviderApiError extends Error {
  constructor(
    readonly provider: Provider,
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ProviderApiError';
  }
}

// --- checkout -----------------------------------------------------------------

export interface CheckoutInput {
  sessionId: string;
  tier: PaidTier;
  currency: Currency;
  provider: Provider;
  email?: string;
  returnUrl: string;
}

export interface CheckoutResult {
  checkoutUrl: string;
  providerRef: string | null;
}

function pickString(obj: unknown, key: string): string | null {
  if (typeof obj !== 'object' || obj === null) return null;
  const v = (obj as Record<string, unknown>)[key];
  return typeof v === 'string' && v.length > 0 ? v : null;
}

async function readProviderJson(provider: Provider, res: Response): Promise<unknown> {
  if (!res.ok) {
    const text = (await res.text().catch(() => '')).slice(0, 300);
    throw new ProviderApiError(provider, res.status, `${provider} checkout API returned ${res.status}: ${text}`);
  }
  try {
    return await res.json();
  } catch {
    throw new ProviderApiError(provider, res.status, `${provider} checkout API returned non-JSON`);
  }
}

/** Creates a hosted checkout at the provider. Caller must have verified config via `missingCheckoutConfig`. */
export async function createCheckoutSession(env: Env, input: CheckoutInput): Promise<CheckoutResult> {
  return input.provider === 'dodo' ? createDodoCheckout(env, input) : createRazorpayCheckout(env, input);
}

async function createDodoCheckout(env: Env, input: CheckoutInput): Promise<CheckoutResult> {
  const base = env.DODO_ENV === 'test' ? 'https://test.dodopayments.com' : 'https://live.dodopayments.com';
  const productId = env[DODO_PRODUCT_VAR[input.tier]];
  const body: Record<string, unknown> = {
    product_cart: [{ product_id: productId, quantity: 1 }],
    return_url: input.returnUrl,
    metadata: { session_id: input.sessionId, tier: input.tier, currency: input.currency },
  };
  if (input.email) body.customer = { email: input.email };
  const res = await fetch(`${base}/checkouts`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.DODO_API_KEY ?? ''}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const json = await readProviderJson('dodo', res);
  const checkoutUrl = pickString(json, 'checkout_url');
  if (!checkoutUrl) throw new ProviderApiError('dodo', res.status, 'dodo response missing checkout_url');
  return { checkoutUrl, providerRef: pickString(json, 'session_id') };
}

async function createRazorpayCheckout(env: Env, input: CheckoutInput): Promise<CheckoutResult> {
  const body: Record<string, unknown> = {
    amount: TIER_AMOUNT_MINOR[input.tier].INR,
    currency: 'INR',
    accept_partial: false,
    description: TIER_LABEL[input.tier],
    reference_id: input.sessionId,
    reminder_enable: false,
    notes: { session_id: input.sessionId, tier: input.tier },
    callback_url: input.returnUrl,
    callback_method: 'get',
  };
  if (input.email) {
    body.customer = { email: input.email };
    body.notify = { email: true, sms: false };
  }
  const res = await fetch('https://api.razorpay.com/v1/payment_links', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${btoa(`${env.RAZORPAY_KEY_ID ?? ''}:${env.RAZORPAY_KEY_SECRET ?? ''}`)}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  const json = await readProviderJson('razorpay', res);
  const checkoutUrl = pickString(json, 'short_url');
  if (!checkoutUrl) throw new ProviderApiError('razorpay', res.status, 'razorpay response missing short_url');
  return { checkoutUrl, providerRef: pickString(json, 'id') };
}

// --- webhook signature verification --------------------------------------------

export interface DodoSignatureHeaders {
  id: string | undefined;
  timestamp: string | undefined;
  signature: string | undefined;
}

/**
 * Standard Webhooks: sign `${id}.${timestamp}.${rawBody}` with HMAC-SHA256 keyed by the
 * base64-decoded secret (after stripping `whsec_`); header carries space-separated `v1,<b64>`.
 */
export async function verifyDodoSignature(secret: string, headers: DodoSignatureHeaders, rawBody: string, nowMs: number = Date.now()): Promise<boolean> {
  const { id, timestamp, signature } = headers;
  if (!id || !timestamp || !signature) return false;
  if (!/^\d+$/.test(timestamp)) return false;
  if (Math.abs(nowMs / 1000 - Number(timestamp)) > WEBHOOK_TOLERANCE_SECONDS) return false;
  const key = base64ToBytes(secret.replace(/^whsec_/, ''));
  if (!key) return false;
  const expected = await hmacSha256Base64(key, `${id}.${timestamp}.${rawBody}`);
  let ok = false;
  for (const part of signature.split(' ')) {
    const [version, sig] = part.split(',');
    if (version === 'v1' && sig && timingSafeEqual(sig, expected)) ok = true;
  }
  return ok;
}

/** Razorpay: `x-razorpay-signature` = hex HMAC-SHA256(secret, rawBody). */
export async function verifyRazorpaySignature(secret: string, signature: string | undefined, rawBody: string): Promise<boolean> {
  if (!signature) return false;
  return timingSafeEqual(signature, await hmacSha256Hex(secret, rawBody));
}

// --- webhook payload normalisation ----------------------------------------------

export interface PaymentEvent {
  /** Paid-event discriminator: only `payment` events mint/renew licenses. */
  kind: 'payment' | 'ignored';
  eventType: string;
  email: string;
  currency: string | null;
  amountMinor: number | null;
  sessionId: string | null;
  tier: PaidTier | null;
  customerId: string | null;
  subscriptionId: string | null;
  /** Provider payment id; fallback event id when no delivery id header is present. */
  paymentId: string | null;
}

function obj(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}
function str(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null;
}
function num(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}
function tierOf(value: unknown): PaidTier | null {
  return isPaidTier(value) ? value : null;
}

const IGNORED = (eventType: string): PaymentEvent => ({
  kind: 'ignored', eventType, email: '', currency: null, amountMinor: null, sessionId: null, tier: null, customerId: null, subscriptionId: null, paymentId: null,
});

/** Dodo `payment.succeeded` → normalised event. */
export function parseDodoEvent(json: unknown): PaymentEvent {
  const root = obj(json);
  const eventType = str(root.type) ?? 'unknown';
  if (eventType !== 'payment.succeeded') return IGNORED(eventType);
  const data = obj(root.data);
  const metadata = obj(data.metadata);
  const customer = obj(data.customer);
  return {
    kind: 'payment',
    eventType,
    email: str(customer.email) ?? '',
    currency: str(data.currency),
    amountMinor: num(data.total_amount),
    sessionId: str(metadata.session_id),
    tier: tierOf(metadata.tier),
    customerId: str(customer.customer_id),
    subscriptionId: str(data.subscription_id),
    paymentId: str(data.payment_id),
  };
}

/** Razorpay `payment_link.paid` → normalised event. */
export function parseRazorpayEvent(json: unknown): PaymentEvent {
  const root = obj(json);
  const eventType = str(root.event) ?? 'unknown';
  if (eventType !== 'payment_link.paid') return IGNORED(eventType);
  const payload = obj(root.payload);
  const link = obj(obj(payload.payment_link).entity);
  const payment = obj(obj(payload.payment).entity);
  const notes = obj(link.notes);
  const paymentNotes = obj(payment.notes);
  const linkCustomer = obj(link.customer);
  return {
    kind: 'payment',
    eventType,
    email: str(linkCustomer.email) ?? str(payment.email) ?? '',
    currency: str(link.currency) ?? str(payment.currency),
    amountMinor: num(link.amount) ?? num(payment.amount),
    sessionId: str(notes.session_id) ?? str(paymentNotes.session_id),
    tier: tierOf(notes.tier) ?? tierOf(paymentNotes.tier),
    customerId: null,
    subscriptionId: null,
    paymentId: str(payment.id) ?? str(link.id),
  };
}


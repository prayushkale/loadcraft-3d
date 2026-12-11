/**
 * Web Crypto helpers (no node:crypto) — runs natively on Cloudflare Workers.
 */
const encoder = new TextEncoder();
const decoder = new TextDecoder();

/** Unambiguous alphabet: no 0/O, 1/I/L. 31 symbols. */
const LICENSE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const SLUG_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

export type KeyInput = string | Uint8Array;

function keyBytes(key: KeyInput): Uint8Array {
  return typeof key === 'string' ? encoder.encode(key) : key;
}

async function hmacRaw(key: KeyInput, message: string): Promise<Uint8Array> {
  const cryptoKey = await crypto.subtle.importKey('raw', keyBytes(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', cryptoKey, encoder.encode(message)));
}

export async function hmacSha256Hex(key: KeyInput, message: string): Promise<string> {
  const sig = await hmacRaw(key, message);
  return Array.from(sig, (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function hmacSha256Base64(key: KeyInput, message: string): Promise<string> {
  return bytesToBase64(await hmacRaw(key, message));
}

export function bytesToBase64(bytes: Uint8Array): string {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

/** Returns null on malformed input instead of throwing. */
export function base64ToBytes(b64: string): Uint8Array | null {
  try {
    const bin = atob(b64);
    return Uint8Array.from(bin, (c) => c.charCodeAt(0));
  } catch {
    return null;
  }
}

export function base64UrlEncode(bytes: Uint8Array): string {
  return bytesToBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function base64UrlDecode(text: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]*$/.test(text)) return null;
  const padded = text.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (text.length % 4)) % 4);
  return base64ToBytes(padded);
}

/** Constant-time string comparison (over UTF-8 bytes). Length mismatch still scans. */
export function timingSafeEqual(a: string, b: string): boolean {
  const x = encoder.encode(a);
  const y = encoder.encode(b);
  let diff = x.length ^ y.length;
  const len = Math.max(x.length, y.length);
  for (let i = 0; i < len; i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

/** Unbiased random string from `alphabet` via rejection sampling on getRandomValues. */
export function randomString(length: number, alphabet: string): string {
  const limit = 256 - (256 % alphabet.length);
  let out = '';
  while (out.length < length) {
    const buf = crypto.getRandomValues(new Uint8Array(length * 2));
    for (const b of buf) {
      if (b >= limit) continue;
      out += alphabet[b % alphabet.length];
      if (out.length === length) break;
    }
  }
  return out;
}

/** `LC3D-XXXX-XXXX-XXXX-XXXX` (16 symbols ≈ 79 bits of entropy). */
export function generateLicenseKey(): string {
  const body = randomString(16, LICENSE_ALPHABET);
  return `LC3D-${body.slice(0, 4)}-${body.slice(4, 8)}-${body.slice(8, 12)}-${body.slice(12, 16)}`;
}

export function generateSlug(): string {
  return randomString(8, SLUG_ALPHABET);
}

export function generateSessionId(): string {
  return `cs_${randomString(24, SLUG_ALPHABET)}`;
}

// --- Entitlement tokens: base64url(payload).base64url(hmac) -----------------

export interface EntitlementTokenPayload {
  tier: string;
  /** Expiry, unix seconds. */
  exp: number;
  /** Subject: the license key. */
  sub: string;
}

export async function signEntitlementToken(payload: EntitlementTokenPayload, secret: string): Promise<string> {
  const body = base64UrlEncode(encoder.encode(JSON.stringify(payload)));
  const sig = base64UrlEncode(await hmacRaw(secret, body));
  return `${body}.${sig}`;
}

/** Returns the payload, or null when malformed / forged / expired. */
export async function verifyEntitlementToken(token: string, secret: string, nowMs: number = Date.now()): Promise<EntitlementTokenPayload | null> {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts as [string, string];
  if (!body || !sig) return null;
  const expected = base64UrlEncode(await hmacRaw(secret, body));
  if (!timingSafeEqual(sig, expected)) return null;
  const bytes = base64UrlDecode(body);
  if (!bytes) return null;
  try {
    const parsed: unknown = JSON.parse(decoder.decode(bytes));
    if (typeof parsed !== 'object' || parsed === null) return null;
    const p = parsed as Record<string, unknown>;
    if (typeof p.tier !== 'string' || typeof p.exp !== 'number' || typeof p.sub !== 'string') return null;
    if (p.exp * 1000 <= nowMs) return null;
    return { tier: p.tier, exp: p.exp, sub: p.sub };
  } catch {
    return null;
  }
}

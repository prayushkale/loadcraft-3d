// Pure, DOM-free helpers shared by the studio components (unit-tested in __tests__/components.check.ts).
import { FREE_LIMITS, type LicenseTier, type RotationCode } from '@loadcraft/engine';
import type { CameraPreset } from '../three/ViewportController';

// ---------------------------------------------------------------------------
// Keyboard shortcuts
// ---------------------------------------------------------------------------

export type ShortcutAction =
  | { type: 'toggle-play' }
  | { type: 'toggle-tire-loads' }
  | { type: 'undo' }
  | { type: 'redo' }
  | { type: 'camera'; preset: CameraPreset };

export interface ShortcutKeyEvent {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
}

export interface ShortcutContext {
  /** Focus is in a text-entry control (input/textarea/select/contenteditable). */
  isTypingTarget: boolean;
  /** Focus is on a control that natively activates on Space (button, checkbox, link, slider...). */
  isActivatableTarget: boolean;
  /** A modal dialog is open; global studio shortcuts are suspended. */
  modalOpen: boolean;
}

export const CAMERA_SHORTCUTS: readonly CameraPreset[] = ['iso', 'side', 'top', 'door', 'bulkhead'];

export function resolveShortcut(e: ShortcutKeyEvent, ctx: ShortcutContext): ShortcutAction | null {
  if (ctx.modalOpen || ctx.isTypingTarget) return null;
  const mod = e.ctrlKey || e.metaKey;
  const k = e.key.toLowerCase();

  if (mod && !e.altKey) {
    if (k === 'z') return e.shiftKey ? { type: 'redo' } : { type: 'undo' };
    if (k === 'y') return { type: 'redo' };
    return null;
  }
  if (mod || e.altKey) return null;

  if (e.key === ' ' || e.key === 'Spacebar') {
    return ctx.isActivatableTarget ? null : { type: 'toggle-play' };
  }
  if (!e.shiftKey && k === 'w') {
    return { type: 'toggle-tire-loads' };
  }
  if (!e.shiftKey && /^[1-5]$/.test(e.key)) {
    const preset = CAMERA_SHORTCUTS[Number(e.key) - 1];
    return preset ? { type: 'camera', preset } : null;
  }
  return null;
}

export interface ElementLike {
  tagName: string;
  type?: string;
  isContentEditable?: boolean;
}

const NON_TEXT_INPUT_TYPES = new Set(['range', 'checkbox', 'radio', 'button', 'submit', 'reset', 'color', 'file', 'image']);

export function isTypingElement(el: ElementLike | null | undefined): boolean {
  if (!el) return false;
  if (el.isContentEditable) return true;
  const tag = el.tagName.toUpperCase();
  if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (tag === 'INPUT') return !NON_TEXT_INPUT_TYPES.has((el.type ?? 'text').toLowerCase());
  return false;
}

export function isActivatableElement(el: ElementLike | null | undefined): boolean {
  if (!el) return false;
  const tag = el.tagName.toUpperCase();
  return tag === 'BUTTON' || tag === 'A' || tag === 'SUMMARY' || (tag === 'INPUT' && !isTypingElement(el));
}

// ---------------------------------------------------------------------------
// Pricing, free tier & checkout
// ---------------------------------------------------------------------------

export type Currency = 'USD' | 'INR';
export type PaidTier = Exclude<LicenseTier, 'free'>;

export interface PlanCardSpec {
  tier: PaidTier;
  name: string;
  cadence: string;
  usd: number;
  inr: number;
  blurb: string;
  features: readonly string[];
}

export const PLAN_CARDS: readonly PlanCardSpec[] = [
  {
    tier: 'day_pass',
    name: 'Day Pass',
    cadence: '24 hours',
    usd: 9,
    inr: 499,
    blurb: 'One shipment, fully unlocked. No subscription.',
    features: [
      'Unlimited SKUs & items (up to 2,500)',
      'Multi-container auto-split (up to 10)',
      'Full multi-page warehouse PDF',
      'Short share links (30 days)',
      'JSON / CSV coordinate export',
    ],
  },
  {
    tier: 'pro_monthly',
    name: 'Pro',
    cadence: 'per month',
    usd: 29,
    inr: 1999,
    blurb: 'For teams planning loads every week.',
    features: [
      'Everything in Day Pass',
      'Company branding on PDFs',
      'Short share links (1 year)',
      'Saved templates',
    ],
  },
  {
    tier: 'pro_annual',
    name: 'Pro Annual',
    cadence: 'per year',
    usd: 249,
    inr: 16999,
    blurb: 'Pro billed yearly.',
    features: ['Everything in Pro', 'One invoice per year'],
  },
];

export function formatPlanPrice(tier: PaidTier, currency: Currency): string {
  const plan = PLAN_CARDS.find((p) => p.tier === tier);
  if (!plan) return '';
  return currency === 'USD'
    ? `$${plan.usd.toLocaleString('en-US')}`
    : `₹${plan.inr.toLocaleString('en-US')}`;
}

export const TIER_LABELS: Record<LicenseTier, string> = {
  free: 'Free',
  day_pass: 'Day Pass',
  pro_monthly: 'Pro',
  pro_annual: 'Pro Annual',
};

export const FREE_TIER_BANNER_COPY =
  'Free plan packs up to 3 SKUs / 40 items — Unlock Unlimited ($9 Day Pass / ₹499)';

/** Would upserting `candidate` (new SKU or edit of an existing one) exceed the free plan limits? */
export function wouldExceedFreeTier(
  items: ReadonlyArray<{ id: string; quantity: number }>,
  candidate: { id: string; quantity: number },
): boolean {
  const exists = items.some((i) => i.id === candidate.id);
  const skuCount = exists ? items.length : items.length + 1;
  const total =
    items.reduce((s, i) => s + (i.id === candidate.id ? 0 : i.quantity), 0) + candidate.quantity;
  return skuCount > FREE_LIMITS.maxSkus || total > FREE_LIMITS.maxTotalItems;
}

export function defaultCurrencyFor(locale: string, timeZone: string): Currency {
  if (/-IN\b/i.test(locale)) return 'INR';
  if (timeZone === 'Asia/Kolkata' || timeZone === 'Asia/Calcutta') return 'INR';
  return 'USD';
}

export function readCheckoutParams(search: string): { sid: string } | null {
  const params = new URLSearchParams(search);
  const sid = params.get('sid')?.trim();
  if (params.get('checkout') !== 'success' || !sid) return null;
  return { sid };
}

export function stripCheckoutParams(href: string): string {
  const url = new URL(href);
  url.searchParams.delete('checkout');
  url.searchParams.delete('sid');
  const search = url.searchParams.toString();
  return `${url.origin}${url.pathname}${search ? `?${search}` : ''}${url.hash}`;
}

function messageOf(body: unknown): string | null {
  if (typeof body === 'object' && body !== null) {
    const msg = (body as Record<string, unknown>).message;
    if (typeof msg === 'string' && msg.trim()) return msg;
  }
  return null;
}

/** Human, honest explanation for a failed `POST /api/checkout` (status 0 = network failure). */
export function describeCheckoutFailure(status: number, body: unknown): string {
  if (status === 0) {
    return "Couldn't reach the payment server. Check your connection — if you already have a license key, paste it below.";
  }
  if (status === 503) {
    return 'Online checkout is not configured on this deployment yet. If you already have a license key, paste it below.';
  }
  return messageOf(body) ?? `Checkout failed (HTTP ${status}). Please try again in a moment.`;
}

export function parseShareResponse(body: unknown): { slug: string; url: string } | null {
  if (typeof body !== 'object' || body === null) return null;
  const rec = body as Record<string, unknown>;
  if (typeof rec.slug !== 'string' || typeof rec.url !== 'string') return null;
  return { slug: rec.slug, url: rec.url };
}

// ---------------------------------------------------------------------------
// Step player
// ---------------------------------------------------------------------------

export interface StepMarker {
  stepGroupId: number;
  /** visible item count before this group starts */
  startCount: number;
  /** visible item count once this group is fully loaded */
  endCount: number;
}

export function buildStepMarkers(
  placed: ReadonlyArray<{ instanceId: string; stepIndex: number }>,
  groups: ReadonlyArray<{ stepGroupId: number; instanceIds: readonly string[]; count: number }>,
): StepMarker[] {
  const stepById = new Map(placed.map((p) => [p.instanceId, p.stepIndex]));
  let cumulative = 0;
  return groups.map((g) => {
    const steps = g.instanceIds.map((id) => stepById.get(id)).filter((s): s is number => s !== undefined);
    const start = cumulative;
    cumulative += g.count;
    if (steps.length === 0) {
      return { stepGroupId: g.stepGroupId, startCount: start, endCount: cumulative };
    }
    return {
      stepGroupId: g.stepGroupId,
      startCount: Math.min(...steps) - 1,
      endCount: Math.max(...steps),
    };
  });
}

export function nextPlaybackCount(
  current: number,
  total: number,
  mode: 'item' | 'group',
  markers: readonly StepMarker[],
): number {
  if (current >= total) return total;
  if (mode === 'item' || markers.length === 0) return Math.min(total, current + 1);
  const next = markers.find((m) => m.endCount > current);
  return next ? Math.min(total, next.endCount) : total;
}

export function activeMarkerIndex(current: number, markers: readonly StepMarker[]): number {
  if (current <= 0) return -1;
  return markers.findIndex((m) => current > m.startCount && current <= m.endCount);
}

// ---------------------------------------------------------------------------
// Display helpers
// ---------------------------------------------------------------------------

export type UtilizationTone = 'low' | 'good' | 'high' | 'over';

export function utilizationTone(pct: number): UtilizationTone {
  if (pct > 100) return 'over';
  if (pct >= 90) return 'high';
  if (pct >= 50) return 'good';
  return 'low';
}

export function formatPct(value: number, digits = 1): string {
  return `${(Number.isFinite(value) ? value : 0).toFixed(digits)}%`;
}

export function formatCbm(value: number): string {
  return (Number.isFinite(value) ? value : 0).toFixed(2);
}

export interface BoundsWithRotation {
  x: number;
  y: number;
  z: number;
  dx: number;
  dy: number;
  dz: number;
  rotation: RotationCode;
}

export function nudgedBounds(
  item: BoundsWithRotation,
  delta: { x?: number; y?: number; z?: number },
): BoundsWithRotation {
  return {
    x: item.x + (delta.x ?? 0),
    y: item.y + (delta.y ?? 0),
    z: item.z + (delta.z ?? 0),
    dx: item.dx,
    dy: item.dy,
    dz: item.dz,
    rotation: item.rotation,
  };
}

export const UNPLACED_REASON_LABELS: Record<string, string> = {
  no_space: 'No space left',
  weight_limit: 'Payload weight limit',
  oversized_for_container: 'Oversized for vehicle',
  door_clearance: 'Too big for door opening',
  crush_constraint: 'Crush / stacking limit',
};

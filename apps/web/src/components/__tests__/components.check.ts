// Run: node apps/web/src/components/__tests__/components.check.ts
// Pure-logic checks for the studio UI (QR encoder + interaction helpers). No DOM / browser needed.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';

// Resolve extensionless relative TS imports (same approach as src/__tests__/wave1c.check.ts)
registerHooks({
  resolve(specifier, context, nextResolve) {
    try {
      return nextResolve(specifier, context);
    } catch (err) {
      if (
        (specifier.startsWith('./') || specifier.startsWith('../')) &&
        context.parentURL?.startsWith('file:')
      ) {
        for (const ext of ['.ts', '.tsx']) {
          const candidate = new URL(`${specifier}${ext}`, context.parentURL);
          if (existsSync(fileURLToPath(candidate))) {
            return nextResolve(candidate.href, context);
          }
        }
      }
      throw err;
    }
  },
});

interface QrFixture {
  text: string;
  mask: number;
  version: number;
  rows: string[];
}

const qr = await import('../qr');
const logic = await import('../studioLogic');

let passed = 0;
function test(name: string, fn: () => void): void {
  fn();
  passed += 1;
  console.log(`  ok  ${name}`);
}

// ---------------------------------------------------------------------------
// QR encoder
// ---------------------------------------------------------------------------

test('reed-solomon matches ISO/IEC 18004 HELLO WORLD 1-M vector', () => {
  const data = [32, 91, 11, 120, 209, 114, 220, 77, 67, 64, 236, 17, 236, 17, 236, 17];
  assert.deepEqual(qr.reedSolomonRemainder(data, 10), [196, 35, 39, 119, 235, 215, 231, 226, 93, 23]);
});

const fixtures = JSON.parse(
  readFileSync(new URL('./qr.fixtures.json', import.meta.url), 'utf8'),
) as QrFixture[];

for (const fx of fixtures) {
  test(`matrix matches reference (v${fx.version}, mask ${fx.mask}, ${fx.text.length} chars)`, () => {
    const code = qr.encodeQr(fx.text, { mask: fx.mask });
    assert.ok(code, 'expected a QR code');
    assert.equal(code.version, fx.version);
    assert.equal(code.size, fx.rows.length);
    const rows = code.modules.map((r) => r.map((m) => (m ? '1' : '0')).join(''));
    assert.deepEqual(rows, fx.rows);
  });
}

test('auto mask selection is deterministic and in range', () => {
  const a = qr.encodeQr('https://example.com/view/abcd1234');
  const b = qr.encodeQr('https://example.com/view/abcd1234');
  assert.ok(a && b);
  assert.equal(a.mask, b.mask);
  assert.ok(a.mask >= 0 && a.mask <= 7);
});

test('payload over version-10-L byte capacity returns null', () => {
  assert.equal(qr.QR_MAX_BYTES, 271);
  assert.ok(qr.encodeQr('a'.repeat(271)));
  assert.equal(qr.encodeQr('a'.repeat(272)), null);
});

test('svg path draws one unit square per dark module', () => {
  const code = qr.encodeQr('hello', { mask: 0 });
  assert.ok(code);
  const dark = code.modules.flat().filter(Boolean).length;
  const path = qr.qrToSvgPath(code, 4);
  assert.equal((path.match(/M/g) ?? []).length, dark);
  assert.ok(path.startsWith('M4 4h1v1h-1z'), 'top-left finder module offset by quiet zone');
});

// ---------------------------------------------------------------------------
// Keyboard shortcuts
// ---------------------------------------------------------------------------

const key = (k: string, mods: Partial<Record<'ctrlKey' | 'metaKey' | 'shiftKey' | 'altKey', boolean>> = {}) => ({
  key: k,
  ctrlKey: false,
  metaKey: false,
  shiftKey: false,
  altKey: false,
  ...mods,
});
const idle = { isTypingTarget: false, isActivatableTarget: false, modalOpen: false };

test('space toggles play; ignored on buttons and inputs', () => {
  assert.deepEqual(logic.resolveShortcut(key(' '), idle), { type: 'toggle-play' });
  assert.equal(logic.resolveShortcut(key(' '), { ...idle, isActivatableTarget: true }), null);
  assert.equal(logic.resolveShortcut(key(' '), { ...idle, isTypingTarget: true }), null);
});

test('ctrl/cmd+z undo, ctrl+y / shift+ctrl+z redo', () => {
  assert.deepEqual(logic.resolveShortcut(key('z', { ctrlKey: true }), idle), { type: 'undo' });
  assert.deepEqual(logic.resolveShortcut(key('z', { metaKey: true }), idle), { type: 'undo' });
  assert.deepEqual(logic.resolveShortcut(key('y', { ctrlKey: true }), idle), { type: 'redo' });
  assert.deepEqual(logic.resolveShortcut(key('Z', { ctrlKey: true, shiftKey: true }), idle), { type: 'redo' });
  assert.equal(logic.resolveShortcut(key('z', { ctrlKey: true }), { ...idle, isTypingTarget: true }), null);
});

test('digits 1-5 map to camera presets; ignored when typing / with modifiers / in modal', () => {
  const presets = ['iso', 'side', 'top', 'door', 'bulkhead'];
  presets.forEach((preset, i) => {
    assert.deepEqual(logic.resolveShortcut(key(String(i + 1)), idle), { type: 'camera', preset });
  });
  assert.equal(logic.resolveShortcut(key('6'), idle), null);
  assert.equal(logic.resolveShortcut(key('1'), { ...idle, isTypingTarget: true }), null);
  assert.equal(logic.resolveShortcut(key('1', { ctrlKey: true }), idle), null);
  assert.equal(logic.resolveShortcut(key('1'), { ...idle, modalOpen: true }), null);
  assert.equal(logic.resolveShortcut(key('z', { ctrlKey: true }), { ...idle, modalOpen: true }), null);
});

test('isTypingElement classifies inputs', () => {
  assert.equal(logic.isTypingElement({ tagName: 'INPUT', type: 'text' }), true);
  assert.equal(logic.isTypingElement({ tagName: 'INPUT', type: 'number' }), true);
  assert.equal(logic.isTypingElement({ tagName: 'INPUT', type: 'range' }), false);
  assert.equal(logic.isTypingElement({ tagName: 'TEXTAREA' }), true);
  assert.equal(logic.isTypingElement({ tagName: 'SELECT' }), true);
  assert.equal(logic.isTypingElement({ tagName: 'DIV', isContentEditable: true }), true);
  assert.equal(logic.isTypingElement({ tagName: 'BUTTON' }), false);
  assert.equal(logic.isTypingElement(null), false);
});

// ---------------------------------------------------------------------------
// Pricing / free tier / checkout
// ---------------------------------------------------------------------------

test('plan prices match SPEC 7.1 exactly', () => {
  assert.equal(logic.formatPlanPrice('day_pass', 'USD'), '$9');
  assert.equal(logic.formatPlanPrice('day_pass', 'INR'), '₹499');
  assert.equal(logic.formatPlanPrice('pro_monthly', 'USD'), '$29');
  assert.equal(logic.formatPlanPrice('pro_monthly', 'INR'), '₹1,999');
  assert.equal(logic.formatPlanPrice('pro_annual', 'USD'), '$249');
  assert.equal(logic.formatPlanPrice('pro_annual', 'INR'), '₹16,999');
});

test('free tier banner copy is exact', () => {
  assert.equal(
    logic.FREE_TIER_BANNER_COPY,
    'Free plan packs up to 3 SKUs / 40 items — Unlock Unlimited ($9 Day Pass / ₹499)',
  );
});

test('wouldExceedFreeTier detects 4th SKU and >40 items, counts edits in place', () => {
  const items = [
    { id: 'a', quantity: 10 },
    { id: 'b', quantity: 10 },
    { id: 'c', quantity: 10 },
  ];
  assert.equal(logic.wouldExceedFreeTier(items, { id: 'd', quantity: 1 }), true);
  assert.equal(logic.wouldExceedFreeTier(items, { id: 'a', quantity: 20 }), false);
  assert.equal(logic.wouldExceedFreeTier(items, { id: 'a', quantity: 21 }), true);
  assert.equal(logic.wouldExceedFreeTier(items.slice(0, 2), { id: 'x', quantity: 20 }), false);
});

test('default currency is INR for India locale/timezone', () => {
  assert.equal(logic.defaultCurrencyFor('en-IN', 'UTC'), 'INR');
  assert.equal(logic.defaultCurrencyFor('en-US', 'Asia/Kolkata'), 'INR');
  assert.equal(logic.defaultCurrencyFor('en-US', 'America/New_York'), 'USD');
});

test('checkout params parse and strip', () => {
  assert.deepEqual(logic.readCheckoutParams('?checkout=success&sid=cs_123'), { sid: 'cs_123' });
  assert.equal(logic.readCheckoutParams('?checkout=cancel&sid=cs_123'), null);
  assert.equal(logic.readCheckoutParams('?checkout=success'), null);
  assert.equal(
    logic.stripCheckoutParams('https://a.app/?checkout=success&sid=x&preset=p#plan=abc'),
    'https://a.app/?preset=p#plan=abc',
  );
  assert.equal(logic.stripCheckoutParams('https://a.app/?checkout=success&sid=x'), 'https://a.app/');
});

test('checkout failure messages are honest for 503 / offline', () => {
  assert.match(logic.describeCheckoutFailure(503, { error: 'checkout_not_configured' }), /not configured/i);
  assert.match(logic.describeCheckoutFailure(0, null), /reach/i);
  assert.match(logic.describeCheckoutFailure(502, { message: 'Provider down' }), /Provider down/);
});

test('share response parsing', () => {
  assert.deepEqual(logic.parseShareResponse({ slug: 'ab12cd34', url: 'https://x/view/ab12cd34' }), {
    slug: 'ab12cd34',
    url: 'https://x/view/ab12cd34',
  });
  assert.equal(logic.parseShareResponse({ slug: 3 }), null);
  assert.equal(logic.parseShareResponse(null), null);
});

// ---------------------------------------------------------------------------
// Step player helpers
// ---------------------------------------------------------------------------

const placed = [
  { instanceId: 'a#0', stepIndex: 1 },
  { instanceId: 'a#1', stepIndex: 2 },
  { instanceId: 'b#0', stepIndex: 3 },
  { instanceId: 'b#1', stepIndex: 4 },
  { instanceId: 'b#2', stepIndex: 5 },
  { instanceId: 'c#0', stepIndex: 6 },
];
const groups = [
  { stepGroupId: 1, instanceIds: ['a#0', 'a#1'], count: 2 },
  { stepGroupId: 2, instanceIds: ['b#0', 'b#1', 'b#2'], count: 3 },
  { stepGroupId: 3, instanceIds: ['c#0'], count: 1 },
];

test('buildStepMarkers computes start/end visible counts per group', () => {
  assert.deepEqual(logic.buildStepMarkers(placed, groups), [
    { stepGroupId: 1, startCount: 0, endCount: 2 },
    { stepGroupId: 2, startCount: 2, endCount: 5 },
    { stepGroupId: 3, startCount: 5, endCount: 6 },
  ]);
});

test('buildStepMarkers falls back to cumulative counts when ids are unknown', () => {
  const markers = logic.buildStepMarkers([], groups);
  assert.deepEqual(
    markers.map((m) => m.endCount),
    [2, 5, 6],
  );
});

test('nextPlaybackCount advances by item or by group', () => {
  const markers = logic.buildStepMarkers(placed, groups);
  assert.equal(logic.nextPlaybackCount(0, 6, 'item', markers), 1);
  assert.equal(logic.nextPlaybackCount(0, 6, 'group', markers), 2);
  assert.equal(logic.nextPlaybackCount(2, 6, 'group', markers), 5);
  assert.equal(logic.nextPlaybackCount(3, 6, 'group', markers), 5);
  assert.equal(logic.nextPlaybackCount(6, 6, 'group', markers), 6);
  assert.equal(logic.nextPlaybackCount(6, 6, 'item', markers), 6);
});

test('activeMarkerIndex finds the group being loaded', () => {
  const markers = logic.buildStepMarkers(placed, groups);
  assert.equal(logic.activeMarkerIndex(0, markers), -1);
  assert.equal(logic.activeMarkerIndex(1, markers), 0);
  assert.equal(logic.activeMarkerIndex(2, markers), 0);
  assert.equal(logic.activeMarkerIndex(3, markers), 1);
  assert.equal(logic.activeMarkerIndex(6, markers), 2);
});

// ---------------------------------------------------------------------------
// Display helpers
// ---------------------------------------------------------------------------

test('utilizationTone thresholds', () => {
  assert.equal(logic.utilizationTone(20), 'low');
  assert.equal(logic.utilizationTone(70), 'good');
  assert.equal(logic.utilizationTone(92), 'high');
  assert.equal(logic.utilizationTone(100.5), 'over');
});

test('formatPct / formatCbm are stable', () => {
  assert.equal(logic.formatPct(82.456), '82.5%');
  assert.equal(logic.formatPct(Number.NaN), '0.0%');
  assert.equal(logic.formatCbm(54.2149), '54.21');
});

test('nudgedBounds shifts min corner only', () => {
  const item = { x: 100, y: 0, z: 50, dx: 400, dy: 300, dz: 200, rotation: 'LWH' as const };
  assert.deepEqual(logic.nudgedBounds(item, { x: 50 }), { ...item, x: 150 });
  assert.deepEqual(logic.nudgedBounds(item, { y: -50, z: 50 }), { ...item, y: -50, z: 100 });
});

console.log(`\n${passed} checks passed`);

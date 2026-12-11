import { expect, test } from 'vitest';
import { getContainerById, DEMO_PRESETS, packLoadPlan } from '../index';

const gp = getContainerById('iso-20ft-gp')!;
const cube = { ...DEMO_PRESETS[0]!.items[1]!, lengthMm: 1000, widthMm: 1000, heightMm: 1000,
  stopNumber: 1, quantity: 22, maxLoadOnTopKg: null };

test('fills all 5 × 2 × 2 metre-cube slots in 20ft GP', () => {
  const result = packLoadPlan(gp, [cube]);
  expect(result.totalPlacedQty).toBe(20);
  expect(result.containers[0]!.volumeUtilizationPct).toBeCloseTo(20e11 / (5898 * 2352 * 2391));
  expect(result.unplaced).toMatchObject([{ unplacedQty: 2, reason: 'no_space' }]);
  expect(result.verificationErrors).toEqual([]);
});

test('fills more than 75% when the carton dimensions tile the GP envelope', () => {
  const result = packLoadPlan(gp, [{ ...cube, lengthMm: 1160, widthMm: 1150, heightMm: 1150 }]);
  expect(result.overallVolumeUtilizationPct).toBeGreaterThan(75);
  expect(result.verificationPassed).toBe(true);
});

test('keeps earlier stops at the door and preserves unique instance IDs over splits', () => {
  const items = [cube, { ...cube, id: 'late', stopNumber: 2, quantity: 8 }];
  const result = packLoadPlan(gp, items, { multiContainer: true });
  expect(result.containers).toHaveLength(2);
  const first = result.containers[0]!.placed;
  const xs = (stop: number) => first.filter(p => p.stopNumber === stop).map(p => p.x);
  expect(Math.min(...xs(1))).toBeGreaterThan(Math.max(...xs(2)));
  const placed = result.containers.flatMap((c, i) => {
    expect(c.placed.every(p => p.containerIndex === i)).toBe(true);
    return c.placed;
  });
  expect(new Set(placed.map(p => p.instanceId)).size).toBe(30);
  expect(result.verificationPassed).toBe(true);
});

test('distinguishes blocked door, usable envelope, and crush rejection', () => {
  const result = packLoadPlan({ ...gp, chimneyGapMm: 391 }, [
    { ...cube, quantity: 1, widthMm: 2348 }, { ...cube, id: 'high', quantity: 1, heightMm: 2001 },
    { ...cube, id: 'base', quantity: 12, lengthMm: 1100, widthMm: 1170, maxLoadOnTopKg: 1 },
  ]);
  expect(result.unplaced.map(u => [u.itemId, u.reason])).toEqual(expect.arrayContaining([
    [cube.id, 'door_clearance'], ['high', 'oversized_for_container'], ['base', 'crush_constraint'],
  ]));
  expect(result.containers[0]!.placed.every(p => p.y + p.dy <= 2000)).toBe(true);
});

test('resumes at obstacle faces and stops after ten containers', () => {
  const result = packLoadPlan({ ...gp, obstacles: [{ id: 'bulk', label: 'bulk', x: 0, y: 0, z: 0,
    dx: 200, dy: gp.heightMm, dz: gp.widthMm }], maxPayloadKg: cube.weightKg }, [cube], { multiContainer: true });
  expect(result.containers).toHaveLength(10);
  expect(result.containers.every(c => c.placed[0]!.x >= 200)).toBe(true);
  expect(result.unplaced).toMatchObject([{ reason: 'weight_limit', unplacedQty: 12 }]);
});

test('a dense frontier of narrow gaps cannot hide the empty rear bay', () => {
  const c = { ...getContainerById('iso-40ft-hc')!, lengthMm: 6200 };
  const items = Array.from({ length: 5 }, (_,i) => ({ ...cube, id: String(i), sku: String(i), quantity: 90,
    lengthMm: 400 + 10*i, widthMm: 330, heightMm: 300 + 20*i, weightKg: 9-i }));
  const result = packLoadPlan(c, items);
  expect(result.totalPlacedQty).toBe(450);
  expect(result.verificationErrors).toEqual([]);
});

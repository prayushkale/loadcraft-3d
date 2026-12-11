import { expect, test } from 'vitest';
import { DEFAULT_PACK_OPTIONS, DEMO_PRESETS, getContainerById, packLoadPlan, solveTyresAutoCompare, verifyContainerLoad } from '../index';

const mxl = { ...getContainerById('in-32ft-mxl')!, chimneyGapMm: 200, wallMarginMm: 20 };
const tyre = DEMO_PRESETS[1]!.items[0]!;
test('compares three tyre patterns and fits the tilted AABBs below the chimney', () => {
  const result = solveTyresAutoCompare(mxl, [tyre], 'cross_laced');
  const [vertical, horizontal, cross] = result.comparisons;
  expect(result.comparisons.map(c => c.pattern)).toEqual(['vertical', 'horizontal', 'cross_laced']);
  expect(horizontal!.placedCount).toBeGreaterThan(0);
  expect(cross!.placedCount).toBeGreaterThanOrEqual(vertical!.placedCount);
  expect(result.placed.length).toBe(cross!.placedCount);
  const tilted = result.placed.find(p => p.tiltAngleDeg === 35)!;
  const angle = 35 * Math.PI / 180;
  expect(result.placed.some(p => p.tiltAngleDeg === -35)).toBe(true);
  expect(tilted.dx).toBeCloseTo(650 * Math.cos(angle) + 215 * Math.sin(angle));
  expect(tilted.dy).toBeCloseTo(650 * Math.sin(angle) + 215 * Math.cos(angle));
  for (const p of result.placed) {
    expect(p.tyrePatternUsed).toBe('cross_laced');
    expect(p.rimDiameterMm).toBe(tyre.rimDiameterMm);
    expect(p.x + p.dx).toBeLessThanOrEqual(mxl.lengthMm - 20 + 0.01);
    expect(p.z + p.dz).toBeLessThanOrEqual(mxl.widthMm - 20 + 0.01);
    expect(p.y + p.dy).toBeLessThanOrEqual(mxl.heightMm - 200 + 0.01);
  }
});

test('reserves a rear tyre bay and its remaining payload', () => {
  const box = { ...DEMO_PRESETS[0]!.items[0]!, quantity: 1 };
  const c = { ...mxl, maxPayloadKg: box.weightKg + 3 * tyre.weightKg };
  const result = packLoadPlan(c, [tyre, box]);
  const load = result.containers[0]!;
  const base = load.placed.find(p => p.itemId === box.id)!;
  const tyres = load.placed.filter(p => p.shape === 'tyre');
  expect(tyres).toHaveLength(3);
  expect(tyres.every(p => p.x >= base.x + base.dx)).toBe(true);
  expect(load.tyreComparisons).toHaveLength(3);
  expect(result.unplaced).toMatchObject([{ reason: 'weight_limit' }]);
  expect(verifyContainerLoad(load, new Map([tyre, box].map(i => [i.id, i])), DEFAULT_PACK_OPTIONS).errors).toEqual([]);
});

test('a tyre fitting only upright can be retried after a payload-limited first truck', () => {
  const container = { ...mxl, widthMm: 420, doorWidthMm: 420, maxPayloadKg: 100 };
  const box = { ...DEMO_PRESETS[0]!.items[1]!, widthMm: 300, weightKg: 100, quantity: 1 };
  const result = packLoadPlan(container, [box, { ...tyre, quantity: 5 }], { multiContainer: true });
  expect(result.containers).toHaveLength(2);
  expect(result.containers[1]!.placed).toHaveLength(5);
  expect(result.verificationErrors).toEqual([]);
});

test('a later-stop tyre cannot block earlier-stop cartons in the rear bay', () => {
  const carton = { ...DEMO_PRESETS[0]!.items[1]!, stopNumber: 1, quantity: 4 };
  const lateTyres = { ...tyre, stopNumber: 2, quantity: 4 };
  const split = packLoadPlan(mxl, [lateTyres, carton], { multiContainer: true });
  expect(split.totalPlacedQty).toBe(8);
  expect(split.containers).toHaveLength(2);
  expect(split.verificationPassed).toBe(true);
  const single = packLoadPlan(mxl, [lateTyres, carton]);
  expect(single.unplaced).toMatchObject([{ itemId: tyre.id, unplacedQty: 4, reason: 'no_space' }]);
});

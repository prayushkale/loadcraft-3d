import { expect, test } from 'vitest';
import { DEMO_PRESETS, getContainerById, packLoadPlan, type CargoItemInput } from '../index';
const hc = getContainerById('iso-40ft-hc')!;

test.each(DEMO_PRESETS)('verifies demo $id', preset => {
  const vehicle = getContainerById(preset.containerId)!;
  const result = packLoadPlan({ ...vehicle, chimneyGapMm: preset.chimneyGapMm ?? vehicle.chimneyGapMm }, preset.items, preset.options);
  expect(result.totalPlacedQty).toBeGreaterThan(0);
  expect(result.verificationErrors).toEqual([]);
  expect(result.verificationPassed).toBe(true);
});

test('empty manifest has one empty container and finite metrics', () => {
  const result = packLoadPlan(hc, []);
  expect(result.containers).toHaveLength(1);
  expect(result.containers[0]).toMatchObject({ placed: [], limitingFactor: 'empty', volumeUtilizationPct: 0, weightUtilizationPct: 0 });
  expect(result.verificationPassed).toBe(true);
});

test('1,000-item mixed manifest solves within 2000 ms', () => {
  const base = DEMO_PRESETS[0]!.items[1]!;
  const items: CargoItemInput[] = Array.from({ length: 5 }, (_, i) => ({ ...base, id: String(i), sku: String(i),
    quantity: 180, lengthMm: 400 + 10 * i, widthMm: 330, heightMm: 300 + i * 20, weightKg: 9 - i }));
  items.push({ ...DEMO_PRESETS[1]!.items[0]!, quantity: 100, stopNumber: base.stopNumber });
  const start = performance.now();
  const result = packLoadPlan(hc, items);
  const elapsed = performance.now() - start;
  console.info(`1,000 items: ${elapsed.toFixed(1)} ms, ${result.totalPlacedQty} placed`);
  expect(result.verificationErrors).toEqual([]);
  expect(result.verificationPassed).toBe(true);
  expect(result.totalPlacedQty).toBeGreaterThan(800);
  expect(elapsed).toBeLessThan(2000);
});

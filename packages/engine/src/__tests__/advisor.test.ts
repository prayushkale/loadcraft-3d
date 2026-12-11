import { expect, test } from 'vitest';
import { checkEntitlementGate, compareVehiclesForCargo, DEFAULT_PACK_OPTIONS, DEMO_PRESETS,
  generateRecommendations, getContainerById, packLoadPlan } from '../index';
const steel = DEMO_PRESETS[4]!.items;
const box = { ...DEMO_PRESETS[0]!.items[1]!, quantity: 12 };

test('SXL caps 10 tonnes at 7.5 tonnes and recommends MXL', () => {
  const result = packLoadPlan(getContainerById('in-32ft-sxl')!, steel);
  expect(result.totalWeightUsedKg).toBe(7500);
  const alternative = packLoadPlan(getContainerById('in-32ft-mxl')!, steel);
  expect(alternative.totalWeightUsedKg).toBe(10000);
  expect(alternative.containers[0]!.axleLoad.status).not.toBe('overloaded');
  expect(result.unplaced).toMatchObject([{ unplacedQty: 5, reason: 'weight_limit' }]);
  expect(result.recommendations).toContainEqual(expect.objectContaining({ severity: 'warning', suggestedContainerId: 'in-32ft-mxl' }));
});

test('proves a smaller 20ft GP fits and recommends SXL high cube for a light MXL cube-out', () => {
  const result = packLoadPlan(getContainerById('iso-40ft-hc')!, [{ ...box, quantity: 225 }]);
  expect(result.overallVolumeUtilizationPct).toBeCloseTo(29.2, 0);
  expect(result.recommendations).toContainEqual(expect.objectContaining({ severity: 'savings', suggestedContainerId: 'iso-20ft-gp' }));
  const load = { ...result.containers[0]!, container: getContainerById('in-32ft-mxl')!, volumeUtilizationPct: 88 };
  expect(generateRecommendations([load], [], [box], DEFAULT_PACK_OPTIONS)).toContainEqual(
    expect.objectContaining({ severity: 'savings', suggestedContainerId: 'in-32ft-sxl-hq' }));
});

test('warehouse steps assign consecutive indices, coalesce rows and reference each item once', () => {
  const load = packLoadPlan(getContainerById('iso-20ft-gp')!, [box]).containers[0]!;
  expect(load.placed.map(p => p.stepIndex)).toEqual(Array.from({ length: 12 }, (_, i) => i + 1));
  expect(load.stepGroups.flatMap(g => g.instanceIds)).toEqual(load.placed.map(p => p.instanceId));
  expect(load.stepGroups.some(g => g.count > 1)).toBe(true);
});

test('vehicle comparison filters by region and charges for every container', () => {
  const rows = compareVehiclesForCargo(steel, 'india_truck');
  expect(rows.length).toBeGreaterThan(1);
  expect(rows.every(r => r.container.region === 'india_truck')).toBe(true);
  expect(rows.find(r => r.container.id === 'in-32ft-sxl')!.containersNeeded).toBe(2);
  expect(rows.filter(r => r.unplacedQty === 0).map(r => r.estimatedRelativeCost)).toEqual(
    rows.filter(r => !r.unplacedQty).map(r => r.estimatedRelativeCost).sort((a,b) => a-b));
});

test('gates unique SKUs, quantities and split plans by tier', () => {
  const exact = Array.from({ length: 4 }, (_, i) => ({ ...box, id: String(i), sku: String(i % 3), quantity: 10 }));
  expect(checkEntitlementGate(exact, DEFAULT_PACK_OPTIONS, 'free')).toMatchObject({ allowed: true, skuCount: 3, totalItems: 40 });
  const items = Array.from({ length: 4 }, (_, i) => ({ ...box, sku: String(i) }));
  expect(checkEntitlementGate(items, DEFAULT_PACK_OPTIONS, 'free')).toMatchObject({ allowed: false, exceededSkuLimit: true, exceededItemLimit: true });
  for (const tier of ['day_pass', 'pro_monthly', 'pro_annual'] as const) {
    expect(checkEntitlementGate(items, DEFAULT_PACK_OPTIONS, tier).allowed).toBe(true);
    expect(checkEntitlementGate([{ ...box, quantity: 2501 }], DEFAULT_PACK_OPTIONS, tier).allowed).toBe(false);
  }
  expect(checkEntitlementGate([box], { ...DEFAULT_PACK_OPTIONS, multiContainer: true }, 'free').exceededContainerLimit).toBe(true);
});

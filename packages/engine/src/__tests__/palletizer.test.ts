import { expect, test } from 'vitest';
import { DEFAULT_PACK_OPTIONS, DEMO_PRESETS, getContainerById, packLoadPlan, palletizeCargoItems } from '../index';

test('packs 60 cartons onto height- and weight-limited EUR pallets, then into the HC', () => {
  const carton = { ...DEMO_PRESETS[0]!.items[1]!, lengthMm: 400, widthMm: 400, heightMm: 300, quantity: 60 };
  const loose = { ...carton, id: 'loose', palletize: false, quantity: 1 };
  const options = { ...DEFAULT_PACK_OPTIONS, palletizeEnabled: true };
  const stage = palletizeCargoItems([carton, loose], options);
  expect(stage.palletDetails.reduce((n, p) => n + p.itemCount, 0)).toBe(60);
  expect(stage.passthroughItems).toEqual([loose]);
  for (const p of stage.palletizedItems) {
    expect(p.shape).toBe('pallet');
    expect(p.stackable).toBe(false);
    expect(p.heightMm).toBeLessThanOrEqual(1600);
    expect(p.weightKg).toBeLessThanOrEqual(1000);
  }
  const result = packLoadPlan(getContainerById('iso-40ft-hc')!, [carton, loose], options);
  expect(result.totalPlacedQty).toBe(61);
  expect(result.totalWeightUsedKg).toBe(61 * carton.weightKg + stage.palletDetails.length * 25);
  expect(result.verificationErrors).toEqual([]);
});

test('a carton that cannot ride the selected deck stays on the original unplaced manifest', () => {
  const item = { ...DEMO_PRESETS[0]!.items[1]!, lengthMm: 1600, quantity: 2 };
  const result = packLoadPlan(getContainerById('iso-40ft-hc')!, [item], { palletizeEnabled: true });
  expect(result.totalPlacedQty).toBe(0);
  expect(result.unplaced).toMatchObject([{ itemId: item.id, unplacedQty: 2, reason: 'oversized_for_container' }]);
  expect(result.verificationErrors).toEqual([]);
});

test('a rejected composite pallet counts all its cartons in the payload remainder', () => {
  const item = { ...DEMO_PRESETS[0]!.items[1]!, quantity: 4 };
  const result = packLoadPlan({ ...getContainerById('iso-40ft-hc')!, maxPayloadKg: 25 }, [item], { palletizeEnabled: true });
  expect(result.totalPlacedQty).toBe(0);
  expect(result.unplaced).toMatchObject([{ itemId: item.id, unplacedQty: 4, reason: 'weight_limit' }]);
  expect(result.verificationPassed).toBe(true);
});

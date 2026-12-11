import { expandCargo, packSingleContainerBoxes } from './packer';
import type { CargoItemInput, ContainerSpec, PackOptions, PalletBuildSummary, PalletPreset, UnplacedItemSummary } from './types';

export const PALLET_PRESETS: Record<PalletPreset['id'], PalletPreset> = {
  eur_1200x800: { id: 'eur_1200x800', name: 'EUR pallet', lengthMm: 1200, widthMm: 800, deckHeightMm: 144, tareWeightKg: 25 },
  us_1219x1016: { id: 'us_1219x1016', name: 'US GMA pallet', lengthMm: 1219, widthMm: 1016, deckHeightMm: 144, tareWeightKg: 22 },
  india_1200x1000: { id: 'india_1200x1000', name: 'India standard pallet', lengthMm: 1200, widthMm: 1000, deckHeightMm: 150, tareWeightKg: 25 },
};

export function palletizeCargoItems(items: CargoItemInput[], options: PackOptions) {
  const preset = PALLET_PRESETS[options.palletPresetId ?? 'eur_1200x800'];
  const { lengthMm, widthMm, tareWeightKg } = preset;
  const heightMm = (options.palletMaxHeightMm ?? 1600) - preset.deckHeightMm;
  const maxPayloadKg = (options.palletMaxWeightKg ?? 1000) - tareWeightKg;
  const deck: ContainerSpec = { id: preset.id, name: preset.name, shortName: preset.name, region: 'custom',
    lengthMm, widthMm, heightMm, maxPayloadKg, doorWidthMm: widthMm, doorHeightMm: heightMm,
    wallMarginMm: 0, chimneyGapMm: 0, obstacles: [], axleSpec: { frontAxleXMm: 0, rearAxleXMm: lengthMm,
      maxFrontAxleKg: Math.max(1, maxPayloadKg), maxRearAxleKg: Math.max(1, maxPayloadKg), tareWeightKg, tareCogXMm: lengthMm / 2 } };
  const palletizedItems: CargoItemInput[] = [], passthroughItems: CargoItemInput[] = [], palletDetails: PalletBuildSummary[] = [];
  const unplaced: UnplacedItemSummary[] = [];
  const contents = new Map<string, Map<string, number>>();
  const byId = new Map(items.map(i => [i.id, i]));
  const byStop = new Map<number, CargoItemInput[]>();
  for (const i of items) {
    if (i.shape !== 'box' || i.palletize === false) { passthroughItems.push(i); continue; }
    const group = byStop.get(i.stopNumber) ?? [];
    group.push(i);
    byStop.set(i.stopNumber, group);
  }
  for (const [stopNumber, group] of byStop) {
    let remaining = expandCargo(group);
    while (remaining.length) {
      const { placed, unplacedUnits } = packSingleContainerBoxes(deck, remaining, byId, options);
      remaining = unplacedUnits;
      if (!placed.length) {
        for (const item of group) {
          const rejected = unplacedUnits.filter(u => u.item.id === item.id);
          if (rejected.length) unplaced.push({ itemId: item.id, sku: item.sku, name: item.name,
            unplacedQty: rejected.length, reason: rejected[0]!.reason });
        }
        break;
      }
      const palletIndex = palletizedItems.length;
      let id = 'pallet-' + (palletIndex + 1);
      while (byId.has(id) || contents.has(id)) id += '-deck';
      const quantities = new Map<string, number>(), skus = new Map<string, number>();
      let totalHeightMm = 0, totalWeightKg = tareWeightKg;
      for (const p of placed) {
        quantities.set(p.itemId, (quantities.get(p.itemId) ?? 0) + 1);
        skus.set(p.sku, (skus.get(p.sku) ?? 0) + 1);
        totalHeightMm = Math.max(totalHeightMm, p.y + p.dy + preset.deckHeightMm);
        totalWeightKg += p.weightKg;
      }
      contents.set(id, quantities);
      palletDetails.push({ palletIndex, presetId: preset.id, itemCount: placed.length, totalWeightKg, totalHeightMm,
        skus: [...skus].map(([sku, qty]) => ({ sku, qty })) });
      palletizedItems.push({ id, sku: id.toUpperCase(), name: preset.name + ' ' + (palletIndex + 1),
        shape: 'pallet', color: placed[0]!.color, lengthMm, widthMm, heightMm: totalHeightMm,
        quantity: 1, weightKg: totalWeightKg, orientation: 'upright', stackable: false, fragile: false,
        maxLoadOnTopKg: 0, maxStackLayers: 1, stopNumber });
    }
  }
  return { palletizedItems, passthroughItems, palletDetails, contents, unplaced };
}

import { recomputeCumulativeLoads, validatePlacement } from './physics';
import type { CargoItemInput, ContainerLoadResult, PackOptions, PackResult, PlacedItem } from './types';

type Audit = { valid: boolean; errors: string[] };

function checkFinite(value: unknown, path: string, errors: string[]): void {
  if (typeof value === 'number' && !Number.isFinite(value)) {
    errors.push(`${path}: non-finite number (${value})`);
  } else if (value !== null && typeof value === 'object') {
    for (const [key, child] of Object.entries(value)) checkFinite(child, `${path}.${key}`, errors);
  }
}

export function verifyContainerLoad(result: ContainerLoadResult, itemsById: Map<string, CargoItemInput>,
  options: PackOptions): Audit {
  const errors: string[] = [];
  const label = `Container ${result.containerIndex + 1}`;
  checkFinite(result, label, errors);
  checkFinite(options, 'options', errors);
  for (const [id, item] of itemsById) checkFinite(item, `items.${id}`, errors);
  if (errors.length) return { valid: false, errors };

  // Audit actual geometry and mass even if cached support, load and weight totals are stale.
  const ordered = result.placed.map(p => ({ ...p, loadAboveKg: 0 })).sort((a, b) => a.y - b.y);
  let currentWeightKg = 0;
  const prefix: PlacedItem[] = [];
  for (const p of ordered) {
    const item = itemsById.get(p.itemId);
    if (!item) {
      errors.push(`${label}, ${p.instanceId}: unknown item ${p.itemId}`);
    } else {
      if (p.weightKg !== item.weightKg || p.weightKg < 0) errors.push(`${label}, ${p.instanceId}: invalid cargo weight`);
      const validation = validatePlacement({ ...p, item }, result.container, prefix, itemsById, currentWeightKg, options);
      if (!validation.valid) errors.push(`${label}, ${p.instanceId}: ${validation.reason}`);
    }
    currentWeightKg += p.weightKg;
    prefix.push(p);
  }
  recomputeCumulativeLoads(ordered);
  for (const p of ordered) {
    const limit = itemsById.get(p.itemId)?.maxLoadOnTopKg;
    if (limit != null && p.loadAboveKg > limit + 0.001) {
      errors.push(`${label}, ${p.instanceId}: crush_limit_exceeded (${p.loadAboveKg} kg on ${limit} kg capacity)`);
    }
  }
  return { valid: !errors.length, errors };
}

export function verifyLoadPlan(result: PackResult, items: CargoItemInput[], options: PackOptions): Audit {
  const errors: string[] = [];
  const itemsById = new Map(items.map(item => [item.id, item]));
  const { containers, ...summary } = result;
  checkFinite(summary, 'plan', errors);
  if (!containers.length) {
    checkFinite(items, 'items', errors);
    checkFinite(options, 'options', errors);
  }
  for (const container of containers) {
    for (const error of verifyContainerLoad(container, itemsById, options).errors) errors.push(error);
  }
  const unplaced = result.unplaced.reduce((sum, item) => sum + item.unplacedQty, 0);
  if (result.totalPlacedQty + unplaced !== result.totalRequestedQty) {
    errors.push(`Quantity mismatch: ${result.totalPlacedQty} placed + ${unplaced} unplaced, ${result.totalRequestedQty} requested`);
  }
  // A composite pallet represents multiple manifest units in a single placement.
  if (!options.palletizeEnabled) {
    const count = containers.reduce((sum, c) => sum + c.placed.length, 0);
    const requested = items.reduce((sum, item) => sum + item.quantity, 0);
    if (count !== result.totalPlacedQty) errors.push(`Quantity mismatch: found ${count} placements, reported ${result.totalPlacedQty}`);
    if (requested !== result.totalRequestedQty) errors.push(`Quantity mismatch: manifest requests ${requested}, reported ${result.totalRequestedQty}`);
  }
  return { valid: !errors.length, errors };
}

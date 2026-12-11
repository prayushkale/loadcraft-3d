import { VEHICLE_CATALOG } from './catalog';
import { cargoVolumeCbm, DEFAULT_PACK_OPTIONS, percent, solveCargoManifest, usableVolumeCbm } from './packer';
import { EPS, overlapAreaXZ } from './physics';
import type { CargoItemInput, ContainerLoadResult, ContainerSpec, LoadingStepGroup, PackOptions, PlacedItem,
  UnplacedItemSummary, UtilizationRecommendation, VehicleFitCandidate, VehicleRegion } from './types';

const bay = (p: PlacedItem) => Math.floor(p.x / 500);
export function buildLoadingStepGroups(placed: PlacedItem[]): LoadingStepGroup[] {
  placed.sort((a,b) => bay(a) - bay(b) || a.y - b.y || a.z - b.z || a.x - b.x);
  // A long carton can bridge bays. Emit its actual supporters before the nominal bay order.
  const ordered: PlacedItem[] = [], emitted = new Set<PlacedItem>();
  const topFaces = new Map<number, PlacedItem[]>();
  for (const p of placed) {
    const key = Math.round((p.y + p.dy) / EPS);
    let row = topFaces.get(key);
    if (!row) topFaces.set(key, row = []);
    row.push(p);
  }
  function emit(p: PlacedItem) {
    if (emitted.has(p)) return;
    emitted.add(p);
    if (p.y > EPS) {
      const y = Math.round(p.y / EPS);
      for (let k = y - 1; k <= y + 1; k++) {
        for (const base of topFaces.get(k) ?? []) {
          if (base.y < p.y && Math.abs(base.y + base.dy - p.y) <= EPS && overlapAreaXZ(base, p) > EPS) emit(base);
        }
      }
    }
    ordered.push(p);
  }
  for (const p of placed) emit(p);
  placed.splice(0, placed.length, ...ordered);
  const groups: LoadingStepGroup[] = [];
  let last: PlacedItem | undefined;
  for (const [index,p] of placed.entries()) {
    let group = groups.at(-1);
    if (!group || !last || group.sku !== p.sku || group.stopNumber !== p.stopNumber || bay(p) !== bay(last)
      || Math.abs(last.y - p.y) > EPS || last.tyrePatternUsed !== p.tyrePatternUsed) {
      group = { stepGroupId: groups.length + 1, sku: p.sku, name: p.name, color: p.color, stopNumber: p.stopNumber,
        count: 0, instanceIds: [], bayRangeMm: [p.x,p.x+p.dx], layerYRangeMm: [p.y,p.y+p.dy], instructionText: '' };
      groups.push(group);
    }
    group.instanceIds.push(p.instanceId);
    group.count++;
    group.bayRangeMm[0] = Math.min(group.bayRangeMm[0],p.x);
    group.bayRangeMm[1] = Math.max(group.bayRangeMm[1],p.x+p.dx);
    group.layerYRangeMm[1] = Math.max(group.layerYRangeMm[1],p.y+p.dy);
    p.stepIndex = index + 1;
    p.stepGroupId = group.stepGroupId;
    const pattern = p.tyrePatternUsed ? ' (' + p.tyrePatternUsed.replace('_','-') + ')' : '';
    const layer = p.y <= EPS ? 'floor' : (p.y / 1000).toFixed(2) + ' m above floor';
    group.instructionText = `Load ${group.count} × ${p.name}${pattern} for stop ${p.stopNumber}, bay ${(group.bayRangeMm[0]/1000).toFixed(2)}–${(group.bayRangeMm[1]/1000).toFixed(2)} m, ${layer}.`;
    last = p;
  }
  return groups;
}

const cost = (c: ContainerSpec) => c.costEstimateUsd ?? usableVolumeCbm(c);

export function compareVehiclesForCargo(items: CargoItemInput[], regionFilter: VehicleRegion | 'all' = 'all',
  options?: Partial<PackOptions>): VehicleFitCandidate[] {
  const rows = VEHICLE_CATALOG.filter(c => regionFilter === 'all' || c.region === regionFilter).map(container => {
    const result = solveCargoManifest(container, items, { ...DEFAULT_PACK_OPTIONS, ...options, multiContainer: true });
    const count = result.containers.length;
    const statuses = result.containers.map(c => c.axleLoad.status);
    const axleStatus = statuses.includes('overloaded') ? 'overloaded' : statuses.includes('warning') ? 'warning' : 'safe';
    return { container, containersNeeded: count, placedQty: result.totalPlacedQty,
      unplacedQty: result.totalRequestedQty - result.totalPlacedQty, volumeUtilizationPct: result.overallVolumeUtilizationPct,
      weightUtilizationPct: percent(result.totalWeightUsedKg, count * container.maxPayloadKg),
      axleStatus, estimatedRelativeCost: count * cost(container) } satisfies VehicleFitCandidate;
  });
  return rows.sort((a,b) => a.unplacedQty - b.unplacedQty || a.estimatedRelativeCost - b.estimatedRelativeCost
    || a.containersNeeded - b.containersNeeded || a.container.id.localeCompare(b.container.id));
}

export function generateRecommendations(containers: ContainerLoadResult[], unplaced: UnplacedItemSummary[],
  items: CargoItemInput[], options: PackOptions): UtilizationRecommendation[] {
  const load = containers[0];
  if (!load || !items.some(i => i.quantity > 0)) return [];
  const { container } = load;
  const region = VEHICLE_CATALOG.filter(c => c.region === container.region);
  const payloadLimited = unplaced.some(u => u.reason === 'weight_limit');
  const overloaded = containers.some(c => c.axleLoad.status === 'overloaded');
  const cards: UtilizationRecommendation[] = [];
  if (payloadLimited || overloaded) {
    const target = container.id.startsWith('in-32ft-sxl') ? container.id.replace('sxl','mxl')
      : region.filter(c => c.maxPayloadKg > container.maxPayloadKg).sort((a,b) => cost(a) - cost(b))[0]?.id;
    cards.push({ severity: 'warning', headline: payloadLimited ? 'Shipment exceeds available payload' : 'Axle load exceeds its rating',
      detail: payloadLimited ? 'Split the shipment or check a higher-payload vehicle.' : 'Rebalance heavy items and check the axle loads before dispatch.',
      ...(target && { suggestedContainerId: target }) });
  }
  if (containers.length !== 1 || unplaced.length || !load.placed.length) return cards;
  if (container.id === 'in-32ft-mxl' && load.volumeUtilizationPct > 85 && load.weightUtilizationPct < 45) {
    cards.push({ severity: 'savings', suggestedContainerId: 'in-32ft-sxl-hq',
      headline: 'This shipment cubes out before the payload limit', detail: 'Compare the 32ft SXL High Cube for more headroom on a single-axle truck.' });
  } else if (load.volumeUtilizationPct < 60 && load.weightUtilizationPct < 60) {
    const volume = items.reduce((s,i) => s + cargoVolumeCbm(i) * i.quantity, 0);
    const smaller = region.filter(c => c.id !== container.id && usableVolumeCbm(c) < usableVolumeCbm(container)
      && c.maxPayloadKg >= load.weightUsedKg && usableVolumeCbm(c) >= volume
      && (!container.id.includes('reefer') || c.id.includes('reefer'))
      && (container.id.includes('reefer') || !c.id.includes('reefer'))).sort((a,b) => cost(a) - cost(b));
    for (const candidate of smaller) {
      const trial = solveCargoManifest(candidate, items, { ...options, multiContainer: false });
      if (!trial.verificationPassed || trial.unplaced.length || trial.containers[0]!.axleLoad.status === 'overloaded') continue;
      cards.push({ severity: 'savings', suggestedContainerId: candidate.id, headline: 'The whole shipment fits a smaller vehicle',
        detail: `${candidate.shortName} carries all ${trial.totalPlacedQty} items at ${trial.overallVolumeUtilizationPct.toFixed(0)}% volume utilization.` });
      break;
    }
  }
  return cards;
}

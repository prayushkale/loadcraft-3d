import { DEFAULT_PACK_OPTIONS, cargoVolumeCbm, envelopeFailure, makePlacement, percent, usableVolumeCbm } from './packer';
import { EPS, recomputeCumulativeLoads, validatePlacement } from './physics';
import type { CargoItemInput, ContainerSpec, PackOptions, PlacedItem, TyrePattern, TyrePatternComparison, UnplacedItemSummary } from './types';

type Pattern = Exclude<TyrePattern, 'auto'>;
type Dimensions = Pick<PlacedItem, 'dx' | 'dy' | 'dz' | 'rotation' | 'tiltAngleDeg'>;
interface Layout { dimensions: Dimensions; pitchX: number; pitchZ: number; stagger?: boolean; starter?: boolean }
const patterns: Pattern[] = ['vertical', 'horizontal', 'cross_laced'];

function tyreLayouts(item: CargoItemInput, c: ContainerSpec, pattern: Pattern, options: PackOptions): Layout[] {
  const d = item.lengthMm, t = item.heightMm;
  const flat: Dimensions = { dx: d, dy: t, dz: d, rotation: 'LWH' };
  if (pattern === 'horizontal') return [
    { dimensions: flat, pitchX: d, pitchZ: d },
    { dimensions: flat, pitchX: d, pitchZ: d * Math.sqrt(3) / 2, stagger: true },
  ];
  if (pattern === 'vertical') return [
    { dimensions: { dx: t, dy: d, dz: d, rotation: 'HLW' }, pitchX: t, pitchZ: d },
    { dimensions: { dx: d, dy: d, dz: t, rotation: 'LHW' }, pitchX: d, pitchZ: t },
  ];
  let angle = 35 * Math.PI / 180;
  const ceiling = Math.min(c.heightMm - c.chimneyGapMm, options.enforceDoorClearance ? c.doorHeightMm : Infinity);
  if (d * Math.sin(angle) + t * Math.cos(angle) > ceiling) {
    angle = Math.max(0, Math.asin(Math.min(1, ceiling / Math.hypot(d,t))) - Math.atan2(t,d));
  }
  const dx = d * Math.cos(angle) + t * Math.sin(angle), dy = d * Math.sin(angle) + t * Math.cos(angle);
  const pitch = angle > 0 ? Math.min(dx, t / Math.sin(angle) * 0.62) : dx;
  // A smaller rim cannot accept as much of the preceding tyre.
  const pitchX = Math.max(pitch, dx - (item.rimDiameterMm ?? d * 0.55) - t);
  return [{ dimensions: { dx, dy, dz: d, rotation: 'LWH', tiltAngleDeg: angle * 180 / Math.PI },
    pitchX, pitchZ: d, starter: true }];
}

function runLayout(c: ContainerSpec, item: CargoItemInput, pattern: Pattern, layout: Layout, start: number,
  budget: number, options: PackOptions) {
  const placed: PlacedItem[] = [];
  const itemsById = new Map([[item.id, item]]);
  let weight = 0, crushBlocked = false;
  const d = layout.dimensions;
  const limit = c.lengthMm - c.wallMarginMm;
  const roof = c.heightMm - c.chimneyGapMm;
  const right = c.widthMm - c.wallMarginMm;
  function place(x: number, y: number, z: number, dims: Dimensions) {
    const p = makePlacement({ item, instanceId: item.id + '#' + (placed.length + 1) }, { ...dims, x, y, z });
    p.tyrePatternUsed = pattern;
    p.rimDiameterMm = item.rimDiameterMm ?? item.lengthMm * 0.55;
    const check = validatePlacement({ ...p, item }, c, placed, itemsById, weight, options);
    if (!check.valid) {
      if (['fragile_supporter', 'unstackable_supporter', 'max_stack_layers', 'crush_limit_exceeded'].includes(check.reason ?? '')) crushBlocked = true;
      return false;
    }
    p.supportRatio = check.supportRatio;
    p.stepIndex = placed.length + 1;
    p.stepGroupId = p.stepIndex;
    placed.push(p);
    weight += item.weightKg;
    if (y > EPS && item.maxLoadOnTopKg !== null) recomputeCumulativeLoads(placed);
    return true;
  }
  const flat: Dimensions = { dx: item.lengthMm, dy: item.heightMm, dz: item.lengthMm, rotation: 'LWH', tiltAngleDeg: 0 };
  if (layout.pitchX > 0 && layout.pitchZ > 0 && d.dy > 0 && item.quantity > 0) {
    // Every raised tyre must rest on a top face. The interlocking exception is for collisions only.
    if (layout.starter && item.weightKg <= budget + 0.001 && start + flat.dx <= limit + EPS) {
      place(start, 0, c.wallMarginMm, flat);
    }
    const origin = start + (placed.length ? layout.pitchX : 0);
    outer: for (let col = 0; origin + col * layout.pitchX + d.dx <= limit + EPS; col++) {
      for (let row = 0; c.wallMarginMm + row * layout.pitchZ + d.dz <= right + EPS; row++) {
        const x = origin + col * layout.pitchX + (layout.stagger && row % 2 ? item.lengthMm / 2 : 0);
        if (x + d.dx > limit + EPS) continue;
        for (let layer = 0; (layer + 1) * d.dy <= roof + EPS; layer++) {
          if (placed.length >= item.quantity || weight + item.weightKg > budget + 0.001) break outer;
          const dims = layer % 2 && d.tiltAngleDeg ? { ...d, tiltAngleDeg: -d.tiltAngleDeg } : d;
          if (!place(x, layer * d.dy, c.wallMarginMm + row * layout.pitchZ, dims)) break;
        }
      }
    }
  }
  recomputeCumulativeLoads(placed);
  return { placed, weight, crushBlocked };
}

function bestLayout(c: ContainerSpec, item: CargoItemInput, pattern: Pattern, start: number, budget: number, options: PackOptions) {
  const layouts = tyreLayouts(item, c, pattern, options);
  const empty = { placed: [] as PlacedItem[], weight: 0, crushBlocked: false };
  let best = empty, shortest = Infinity;
  for (const layout of layouts) {
    const valid = !envelopeFailure(layout.dimensions, c, options);
    if (!valid && !layout.starter) continue;
    const trial = runLayout(c, item, pattern, layout, start, budget, options);
    const end = trial.placed.reduce((x,p) => Math.max(x, p.x + p.dx), start);
    if (trial.placed.length > best.placed.length || (trial.placed.length === best.placed.length && end < shortest)) {
      best = trial;
      shortest = end;
    }
  }
  const failures = layouts.map(l => envelopeFailure(l.dimensions, c, options));
  if (pattern === 'cross_laced') failures.push(envelopeFailure({ dx: item.lengthMm, dy: item.heightMm, dz: item.lengthMm }, c, options));
  const reason: UnplacedItemSummary['reason'] = failures.every(Boolean)
    ? failures.includes('door_clearance') ? 'door_clearance' : 'oversized_for_container'
    : best.weight + item.weightKg > budget + 0.001 ? 'weight_limit' : best.crushBlocked ? 'crush_constraint' : 'no_space';
  return { ...best, reason };
}

export function solveTyrePattern(container: ContainerSpec, tyreItem: CargoItemInput, pattern: Pattern,
  startXMm = container.wallMarginMm): { placed: PlacedItem[]; unplacedQty: number } {
  const { placed } = bestLayout(container, tyreItem, pattern, Math.max(container.wallMarginMm, startXMm),
    container.maxPayloadKg, DEFAULT_PACK_OPTIONS);
  return { placed, unplacedQty: tyreItem.quantity - placed.length };
}

export function solveTyresAutoCompare(container: ContainerSpec, tyreItems: CargoItemInput[], selectedPattern: TyrePattern,
  startXMm = container.wallMarginMm, payloadBudget = container.maxPayloadKg, options = DEFAULT_PACK_OPTIONS, lastBoxStop = Infinity) {
  const items = [...tyreItems].sort((a,b) => b.stopNumber - a.stopNumber);
  function solve(pattern: Pattern, honorSelections = false) {
    const placed: PlacedItem[] = [], unplaced: UnplacedItemSummary[] = [];
    let bay = Math.max(container.wallMarginMm, startXMm), totalWeightKg = 0, volume = 0;
    for (const item of items) {
      const use = honorSelections && item.tyrePattern && item.tyrePattern !== 'auto' ? item.tyrePattern : pattern;
      // The rear bay must be unloaded before the cartons. A later-stop tyre has no accessible
      // rear-bay space in this truck and can be retried in the next truck by the split solver.
      const start = item.stopNumber > lastBoxStop ? container.lengthMm - container.wallMarginMm : bay;
      const trial = bestLayout(container, item, use, start, payloadBudget - totalWeightKg, options);
      totalWeightKg += trial.weight;
      volume += cargoVolumeCbm(item) * trial.placed.length;
      for (const p of trial.placed) {
        p.stepIndex = placed.length + 1;
        p.stepGroupId = p.stepIndex;
        placed.push(p);
        bay = Math.max(bay, p.x + p.dx);
      }
      if (trial.placed.length < item.quantity) unplaced.push({ itemId: item.id, sku: item.sku, name: item.name,
        unplacedQty: item.quantity - trial.placed.length, reason: trial.reason });
    }
    const comparison: TyrePatternComparison = { pattern, placedCount: placed.length, totalWeightKg,
      volumeUtilizationPct: percent(volume, usableVolumeCbm(container)), weightUtilizationPct: percent(totalWeightKg, container.maxPayloadKg) };
    return { placed, unplaced, comparison };
  }
  const trials = patterns.map(pattern => solve(pattern));
  // Prefer lacing on a capacity tie so the selected pattern can be inspected in the viewer.
  const chosen = selectedPattern === 'auto' ? trials.reduce((a,b) => b.placed.length >= a.placed.length ? b : a)
    : trials[patterns.indexOf(selectedPattern)]!;
  const winnerPattern = chosen.comparison.pattern;
  const actual = selectedPattern === 'auto' && items.some(i => i.tyrePattern && i.tyrePattern !== 'auto' && i.tyrePattern !== winnerPattern)
    ? solve(winnerPattern, true) : chosen;
  // A pattern can lose a dimensional tie in this bay yet fit in an empty truck in another orientation.
  const byId = new Map(items.map(i => [i.id, i]));
  for (const u of actual.unplaced) {
    const item = byId.get(u.itemId)!;
    if (selectedPattern !== 'auto' || (item.tyrePattern && item.tyrePattern !== 'auto')
      || (u.reason !== 'oversized_for_container' && u.reason !== 'door_clearance')) continue;
    const failures = patterns.flatMap(pattern => tyreLayouts(item, container, pattern, options))
      .map(layout => envelopeFailure(layout.dimensions, container, options));
    if (failures.some(failure => !failure)) {
      u.reason = actual.comparison.totalWeightKg + item.weightKg > payloadBudget + 0.001 ? 'weight_limit' : 'no_space';
    } else if (failures.includes('door_clearance')) u.reason = 'door_clearance';
  }
  return { placed: actual.placed, unplaced: actual.unplaced, comparisons: trials.map(t => t.comparison), winnerPattern };
}

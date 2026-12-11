import { computeAxleLoad, computeCenterOfGravity } from './axle';
import { buildLoadingStepGroups, generateRecommendations } from './advisor';
import { palletizeCargoItems } from './palletizer';
import { EPS, getAllowedRotations, intersectsAABB, overlapAreaXZ, recomputeCumulativeLoads, validatePlacement } from './physics';
import { solveTyresAutoCompare } from './tyreSolver';
import { verifyLoadPlan } from './verifier';
import type { BoxBounds, CargoItemInput, ContainerSpec, PackOptions, PackResult, PlacedItem,
  UnplacedItemSummary, ContainerLoadResult } from './types';

export const DEFAULT_PACK_OPTIONS: PackOptions = {
  multiContainer: false, minSupportRatio: 0.75, enforceDoorClearance: true,
  prioritizeAxleBalance: true, palletizeEnabled: false,
};

type Reason = UnplacedItemSummary['reason'];
type Rotation = ReturnType<typeof getAllowedRotations>[number];
export interface CargoUnit { item: CargoItemInput; instanceId: string }
interface Rejected extends CargoUnit { reason: Reason }

export function expandCargo(items: CargoItemInput[]): CargoUnit[] {
  return items.flatMap(item => Array.from({ length: item.quantity },
    (_, i) => ({ item, instanceId: item.id + '#' + (i + 1) })));
}

export function usableVolumeCbm(c: ContainerSpec): number {
  return Math.max(0, c.lengthMm - 2 * c.wallMarginMm) * Math.max(0, c.widthMm - 2 * c.wallMarginMm)
    * Math.max(0, c.heightMm - c.chimneyGapMm) / 1e9;
}

export function cargoVolumeCbm(item: CargoItemInput): number {
  const prism = item.lengthMm * item.widthMm * item.heightMm / 1e9;
  return item.shape === 'tyre' || item.shape === 'cylinder' ? prism * Math.PI / 4 : prism;
}

export function percent(used: number, capacity: number): number {
  return capacity > 0 ? Math.min(100, used / capacity * 100) : 0;
}

export function envelopeFailure(d: Pick<BoxBounds, 'dx' | 'dy' | 'dz'>, c: ContainerSpec,
  options: PackOptions): 'oversized_for_container' | 'door_clearance' | undefined {
  if (![d.dx, d.dy, d.dz].every(n => Number.isFinite(n) && n > 0)
    || d.dx > c.lengthMm - 2 * c.wallMarginMm + EPS || d.dz > c.widthMm - 2 * c.wallMarginMm + EPS
    || d.dy > c.heightMm - c.chimneyGapMm + EPS) return 'oversized_for_container';
  if (options.enforceDoorClearance && (d.dy > c.doorHeightMm + EPS || d.dz > c.doorWidthMm + EPS)) return 'door_clearance';
}

export function makePlacement(unit: CargoUnit, geometry: BoxBounds & Pick<PlacedItem, 'rotation'>): PlacedItem {
  const { item, instanceId } = unit;
  return { ...geometry, instanceId, itemId: item.id, sku: item.sku, name: item.name, color: item.color,
    shape: item.shape, stopNumber: item.stopNumber, weightKg: item.weightKg, stepIndex: 0, stepGroupId: 0,
    supportRatio: 1, loadAboveKg: 0, containerIndex: 0 };
}

type Point = Pick<BoxBounds, 'x' | 'y' | 'z'>;
const rank = (p: Point) => p.x * 10 + p.y * 6 + p.z * 1.5;
function pointInside(q: Point, b: BoxBounds): boolean {
  return q.x >= b.x - EPS && q.x < b.x + b.dx - EPS && q.y >= b.y - EPS && q.y < b.y + b.dy - EPS
    && q.z >= b.z - EPS && q.z < b.z + b.dz - EPS;
}

// Keep the frontier ordered so a lower bound on score can terminate the candidate search.
function updateFrontier(points: Point[], b: BoxBounds, solids: BoxBounds[], c: ContainerSpec,
  minimum: Pick<BoxBounds, 'dx' | 'dy' | 'dz'>): Point[] {
  const end = { x: b.x + b.dx, y: b.y, z: b.z };
  const side = { x: b.x, y: b.y, z: b.z + b.dz };
  const top = { x: b.x, y: b.y + b.dy, z: b.z };
  const candidates = [end, side, top];
  for (const q of [end, side]) {
    if (q.y <= EPS) continue;
    let y = 0;
    for (const s of solids) {
      if (s.y + s.dy <= q.y + EPS && s.x <= q.x + EPS && q.x < s.x + s.dx - EPS
        && s.z <= q.z + EPS && q.z < s.z + s.dz - EPS) y = Math.max(y, s.y + s.dy);
    }
    if (y < q.y - EPS) candidates.push({ ...q, y });
  }
  if (end.z > c.wallMarginMm) {
    let z = c.wallMarginMm;
    for (const s of solids) {
      if (s.z + s.dz <= end.z + EPS && s.x <= end.x + EPS && end.x < s.x + s.dx - EPS
        && s.y <= end.y + EPS && end.y < s.y + s.dy - EPS) z = Math.max(z, s.z + s.dz);
    }
    candidates.push({ ...end, z });
  }
  // A pocket smaller on any axis than every remaining rotation can never accept cargo.
  const next = points.filter(q => !intersectsAABB({ ...q, ...minimum }, b));
  for (const q of candidates) {
    const smallest = { ...q, ...minimum };
    if (q.x < c.wallMarginMm - EPS || q.z < c.wallMarginMm - EPS || q.y < 0
      || q.x + minimum.dx > c.lengthMm - c.wallMarginMm + EPS || q.z + minimum.dz > c.widthMm - c.wallMarginMm + EPS
      || q.y + minimum.dy > c.heightMm - c.chimneyGapMm + EPS || solids.some(s => intersectsAABB(smallest, s))) continue;
    if (!next.some(p => Math.abs(p.x - q.x) < 1 && Math.abs(p.y - q.y) < 1 && Math.abs(p.z - q.z) < 1)) next.push(q);
  }
  return next.sort((a,b) => rank(a) - rank(b)).slice(0, 180);
}

const volume = (i: CargoItemInput) => i.lengthMm * i.widthMm * i.heightMm;
const base = (i: CargoItemInput) => i.lengthMm * i.widthMm;
const portfolios: Record<string, (a: CargoItemInput, b: CargoItemInput) => number> = {
  strategy_volume_heavy: (a,b) => volume(b) * b.weightKg ** 0.25 - volume(a) * a.weightKg ** 0.25,
  strategy_base_area: (a,b) => base(b) - base(a) || b.weightKg - a.weightKg,
  strategy_weight_first: (a,b) => b.weightKg - a.weightKg || volume(b) - volume(a),
  strategy_height_layers: (a,b) => b.heightMm - a.heightMm || base(b) - base(a),
};

function boxPortfolio(c: ContainerSpec, units: CargoUnit[], itemsById: Map<string, CargoItemInput>, options: PackOptions) {
  const placed: PlacedItem[] = [];
  const solids: BoxBounds[] = [...c.obstacles];
  const unplacedUnits: Rejected[] = [];
  const rotations = new Map<string, { allowed: Rotation[]; reason: Reason }>();
  const failed = new Map<string, Reason>();
  const minimum = { dx: Infinity, dy: Infinity, dz: Infinity };
  for (const item of new Set(units.map(u => u.item))) {
    for (const r of getAllowedRotations(item)) {
      minimum.dx = Math.min(minimum.dx, r.dx);
      minimum.dy = Math.min(minimum.dy, r.dy);
      minimum.dz = Math.min(minimum.dz, r.dz);
    }
  }
  let points: Point[] = [{ x: c.wallMarginMm, y: 0, z: c.wallMarginMm }];
  for (const obstacle of c.obstacles) {
    points = updateFrontier(points, obstacle, solids, c, minimum);
    // An obstacle extending into the dunnage margin still defines a usable floor edge.
    for (const q of [{ x: obstacle.x + obstacle.dx, y: 0, z: c.wallMarginMm },
      { x: c.wallMarginMm, y: 0, z: obstacle.z + obstacle.dz }]) {
      if (q.x >= c.wallMarginMm && q.z >= c.wallMarginMm && !solids.some(s => pointInside(q, s))) points.push(q);
    }
  }
  // X slabs bound the collision/contact work, independently of the number of units behind the current bay.
  const slabs = new Map<number, PlacedItem[]>();
  function neighbors(x: number, dx: number): PlacedItem[] {
    const first = Math.floor((x - EPS) / 500), last = Math.floor((x + dx + EPS) / 500);
    const result: PlacedItem[] = [];
    for (let k = first; k <= last; k++) {
      for (const p of slabs.get(k) ?? []) {
        if (k === first || Math.floor(p.x / 500) === k) result.push(p);
      }
    }
    return result;
  }
  let weight = 0, lateralMoment = 0, frontKg = 0, rearKg = 0;
  const tare = computeAxleLoad([], c);
  let stop = units[0]?.item.stopNumber, boundary = c.wallMarginMm, furthest = boundary;
  for (const unit of units) {
    const { item } = unit;
    if (item.stopNumber !== stop) {
      stop = item.stopNumber;
      boundary = furthest;
      points = points.filter(p => p.x >= boundary - EPS);
      points.push({ x: boundary, y: 0, z: c.wallMarginMm });
      points.sort((a,b) => rank(a) - rank(b));
    }
    let fit = rotations.get(item.id);
    if (!fit) {
      const all = getAllowedRotations(item);
      const failures = all.map(r => envelopeFailure(r, c, options));
      fit = { allowed: all.filter((_, i) => !failures[i]),
        reason: failures.includes('door_clearance') ? 'door_clearance' : 'oversized_for_container' };
      rotations.set(item.id, fit);
    }
    let reason = !fit.allowed.length ? fit.reason : weight + item.weightKg > c.maxPayloadKg + 0.001 ? 'weight_limit' as const : failed.get(item.id);
    let best: PlacedItem | undefined, bestScore = Infinity;
    if (!reason) {
      reason = 'no_space';
      for (const q of points) {
        if (rank(q) - 100 > bestScore) break;
        for (const r of fit.allowed) {
          if (q.x + r.dx > c.lengthMm - c.wallMarginMm + EPS || q.z + r.dz > c.widthMm - c.wallMarginMm + EPS
            || q.y + r.dy > c.heightMm - c.chimneyGapMm + EPS) continue;
          const geom = { ...q, ...r };
          const local = neighbors(q.x, r.dx);
          if (local.some(p => intersectsAABB(geom, p))) continue;
          // Inserting a new support under a loaded bridge would change its crush-load distribution.
          if (local.some(p => Math.abs(q.y + r.dy - p.y) <= EPS && overlapAreaXZ(p, geom) > EPS)) continue;
          let score = rank(q) - (q.y === 0 ? 20 : 0) - (q.z === c.wallMarginMm ? 10 : 0)
            - (q.x === c.wallMarginMm ? 10 : 0);
          const adjacent = local.find(p => (Math.abs(p.x + p.dx - q.x) <= EPS && p.z === q.z && p.y === q.y)
            || (Math.abs(p.z + p.dz - q.z) <= EPS && p.x === q.x && p.y === q.y)
            || (Math.abs(p.y + p.dy - q.y) <= EPS && p.x === q.x && p.z === q.z));
          if (adjacent) score -= adjacent.sku === item.sku ? 30 : 15;
          if (options.prioritizeAxleBalance) {
            const a = c.axleSpec;
            const wb = a.rearAxleXMm - a.frontAxleXMm;
            const share = wb > 0 ? Math.max(0, Math.min(1.25, (q.x + r.dx / 2 - a.frontAxleXMm) / wb)) : 0.5;
            const axleRatio = Math.max((tare.totalRearKg + rearKg + item.weightKg * share) / a.maxRearAxleKg,
              (tare.totalFrontKg + frontKg + item.weightKg * (1 - share)) / a.maxFrontAxleKg);
            score += Math.max(0, axleRatio - 0.85) * 5000;
            if (weight + item.weightKg > 0) score += 0.15 * Math.abs(
              (lateralMoment + (q.z + r.dz / 2) * item.weightKg) / (weight + item.weightKg) - c.widthMm / 2);
          }
          if (score >= bestScore) continue;
          const validation = validatePlacement({ ...geom, item }, c, placed, itemsById, weight, options);
          if (!validation.valid) {
            if (['crush_limit_exceeded', 'unstackable_supporter', 'fragile_supporter', 'max_stack_layers'].includes(validation.reason ?? '')) reason = 'crush_constraint';
            continue;
          }
          bestScore = score;
          best = makePlacement(unit, geom);
          best.supportRatio = validation.supportRatio;
        }
      }
    }
    if (!best) {
      failed.set(item.id, reason);
      unplacedUnits.push({ ...unit, reason });
      continue;
    }
    failed.clear();
    placed.push(best);
    solids.push(best);
    // Update only the support DAG below this placement, from top to bottom.
    if (best.y > EPS) {
      const pending = new Map<PlacedItem, number>([[best, best.weightKg]]);
      while (pending.size) {
        let upper = pending.keys().next().value!;
        for (const p of pending.keys()) if (p.y > upper.y) upper = p;
        const delta = pending.get(upper)!;
        pending.delete(upper);
        const below = neighbors(upper.x, upper.dx).filter(p => Math.abs(p.y + p.dy - upper.y) <= EPS && overlapAreaXZ(p, upper) > EPS);
        const area = below.reduce((s,p) => s + overlapAreaXZ(p, upper), 0);
        for (const p of below) {
          const kg = delta * overlapAreaXZ(p, upper) / area;
          p.loadAboveKg += kg;
          if (p.y > EPS) pending.set(p, (pending.get(p) ?? 0) + kg);
        }
      }
    }
    for (let k = Math.floor(best.x / 500); k <= Math.floor((best.x + best.dx) / 500); k++) {
      let bucket = slabs.get(k);
      if (!bucket) slabs.set(k, bucket = []);
      bucket.push(best);
    }
    weight += item.weightKg;
    lateralMoment += (best.z + best.dz / 2) * item.weightKg;
    const axle = computeAxleLoad([best], c);
    frontKg += axle.cargoFrontKg;
    rearKg += axle.cargoRearKg;
    furthest = Math.max(furthest, best.x + best.dx);
    points = updateFrontier(points, best, solids, c, minimum);
  }
  return { placed, unplacedUnits };
}

export function packSingleContainerBoxes(c: ContainerSpec, units: CargoUnit[], itemsById: Map<string, CargoItemInput>, options: PackOptions) {
  const seen = new Set<string>();
  let best: ReturnType<typeof boxPortfolio> | undefined, strategyUsed = '', bestScore = -Infinity;
  for (const [strategy, compare] of Object.entries(portfolios)) {
    const ordered = [...units].sort(({ item: a }, { item: b }) => b.stopNumber - a.stopNumber
      || Number(a.fragile) - Number(b.fragile) || compare(a,b));
    const key = JSON.stringify(ordered.map(u => u.item.id));
    if (seen.has(key)) continue;
    seen.add(key);
    const trial = boxPortfolio(c, ordered, itemsById, options);
    const score = trial.placed.reduce((n,p) => n + cargoVolumeCbm(itemsById.get(p.itemId)!) * 1000, 0)
      - (computeAxleLoad(trial.placed, c).status === 'overloaded' ? 50000 : 0)
      - Math.abs(computeCenterOfGravity(trial.placed, c).lateralOffsetPct) * 10;
    if (score > bestScore) { best = trial; bestScore = score; strategyUsed = strategy; }
  }
  return { ...best!, strategyUsed };
}

// Sliding the finished load as a unit preserves relative positions, support and stop order.
function rebalanceAxles(placed: PlacedItem[], container: ContainerSpec): void {
  const axle = computeAxleLoad(placed, container);
  if (!placed.length || axle.status !== 'overloaded') return;
  const margin = container.wallMarginMm;
  const travel = axle.frontUtilizationPct > axle.rearUtilizationPct
    ? container.lengthMm - margin - placed.reduce((end,p) => Math.max(end, p.x + p.dx), margin)
    : margin - placed.reduce((start,p) => Math.min(start, p.x), container.lengthMm);
  let bestScore = Math.max(axle.frontUtilizationPct, axle.rearUtilizationPct), bestOffset = 0;
  for (let i = 1; i <= 32; i++) {
    const offset = travel * i / 32;
    const shifted = placed.map(p => ({ ...p, x: p.x + offset }));
    if (container.obstacles.some(o => shifted.some(p => intersectsAABB(o,p)))) continue;
    const trial = computeAxleLoad(shifted, container);
    const score = Math.max(trial.frontUtilizationPct, trial.rearUtilizationPct);
    if (score < bestScore) { bestScore = score; bestOffset = offset; }
    if (score < 85) break;
  }
  for (const p of placed) p.x += bestOffset;
}

function summarizeContainer(container: ContainerSpec, containerIndex: number, placed: PlacedItem[], byId: Map<string, CargoItemInput>,
  tyreComparisons?: ContainerLoadResult['tyreComparisons']): ContainerLoadResult {
  for (const p of placed) p.containerIndex = containerIndex;
  recomputeCumulativeLoads(placed);
  const stepGroups = buildLoadingStepGroups(placed);
  const volumeUsedCbm = placed.reduce((sum,p) => sum + cargoVolumeCbm(byId.get(p.itemId)!), 0);
  const weightUsedKg = placed.reduce((sum,p) => sum + p.weightKg, 0);
  const containerVolumeCbm = usableVolumeCbm(container);
  const volumeUtilizationPct = percent(volumeUsedCbm, containerVolumeCbm);
  const weightUtilizationPct = percent(weightUsedKg, container.maxPayloadKg);
  const limitingFactor = !placed.length ? 'empty' : Math.abs(volumeUtilizationPct - weightUtilizationPct) <= 5
    ? 'balanced' : volumeUtilizationPct > weightUtilizationPct ? 'volume' : 'weight';
  return { container, containerIndex, placed, stepGroups, volumeUsedCbm, containerVolumeCbm, volumeUtilizationPct,
    weightUsedKg, weightUtilizationPct, limitingFactor, cog: computeCenterOfGravity(placed, container),
    axleLoad: computeAxleLoad(placed, container), ...(tyreComparisons && { tyreComparisons }) };
}

// Advisor trial solves use exactly the public solver, without recursively advising about each trial vehicle.
export function solveCargoManifest(container: ContainerSpec, items: CargoItemInput[], options: PackOptions): PackResult {
  const start = performance.now();
  const stage = options.palletizeEnabled ? palletizeCargoItems(items, options) : undefined;
  const manifest = stage ? [...stage.palletizedItems, ...stage.passthroughItems] : items;
  const byId = new Map(manifest.map(i => [i.id, i]));
  let boxes = expandCargo(manifest.filter(i => i.shape !== 'tyre'));
  let tyres = manifest.filter(i => i.shape === 'tyre' && i.quantity > 0);
  const tyreOffsets = new Map<string, number>();
  const containers: ContainerLoadResult[] = [], strategies = new Set<string>();
  const outstanding = new Map<string, UnplacedItemSummary>();
  const originalById = new Map(items.map(i => [i.id, i]));
  function addOutstanding(id: string, qty: number, reason: Reason) {
    for (const [itemId, count] of stage?.contents.get(id) ?? [[id, 1] as const]) {
      const key = JSON.stringify([itemId, reason]);
      const i = originalById.get(itemId)!;
      const summary = outstanding.get(key) ?? { itemId, sku: i.sku, name: i.name, reason, unplacedQty: 0 };
      summary.unplacedQty += count * qty;
      outstanding.set(key, summary);
    }
  }
  for (const u of stage?.unplaced ?? []) addOutstanding(u.itemId, u.unplacedQty, u.reason);
  for (let index = 0; index < (options.multiContainer ? 10 : 1); index++) {
    const trial = packSingleContainerBoxes(container, boxes, byId, options);
    if (boxes.length) strategies.add(trial.strategyUsed);
    const placed = trial.placed;
    let tyreComparisons: ContainerLoadResult['tyreComparisons'];
    let tyreOverflow: UnplacedItemSummary[] = [];
    if (tyres.length) {
      const end = placed.reduce((x,p) => Math.max(x, p.x + p.dx), container.wallMarginMm);
      const weight = placed.reduce((s,p) => s + p.weightKg, 0);
      const common = tyres[0]!.tyrePattern ?? 'auto';
      const selection = tyres.every(i => (i.tyrePattern ?? 'auto') === common) ? common : 'auto';
      const lastBoxStop = placed.reduce((stop,p) => Math.min(stop, p.stopNumber), Infinity);
      const solve = solveTyresAutoCompare(container, tyres, selection, end, container.maxPayloadKg - weight, options, lastBoxStop);
      for (const p of solve.placed) {
        const next = (tyreOffsets.get(p.itemId) ?? 0) + 1;
        tyreOffsets.set(p.itemId, next);
        p.instanceId = p.itemId + '#' + next;
        placed.push(p);
      }
      strategies.add('tyre_' + solve.winnerPattern);
      tyreComparisons = solve.comparisons;
      tyreOverflow = solve.unplaced;
    }
    if (options.prioritizeAxleBalance) rebalanceAxles(placed, container);
    if (placed.length || index === 0) containers.push(summarizeContainer(container, index, placed, byId, tyreComparisons));
    const retry = options.multiContainer && placed.length > 0 && index < 9;
    function canRetry(id: string, reason: Reason) {
      return retry && reason !== 'oversized_for_container' && reason !== 'door_clearance'
        && byId.get(id)!.weightKg <= container.maxPayloadKg + 0.001;
    }
    boxes = [];
    tyres = [];
    for (const u of trial.unplacedUnits) {
      if (canRetry(u.item.id, u.reason)) boxes.push(u);
      else addOutstanding(u.item.id, 1, u.reason);
    }
    for (const u of tyreOverflow) {
      if (canRetry(u.itemId, u.reason)) tyres.push({ ...byId.get(u.itemId)!, quantity: u.unplacedQty });
      else addOutstanding(u.itemId, u.unplacedQty, u.reason);
    }
    if (!boxes.length && !tyres.length) break;
  }

  const totalVolumeUsedCbm = containers.reduce((n,c) => n + c.volumeUsedCbm, 0);
  const unplaced = [...outstanding.values()];
  const totalRequestedQty = items.reduce((n,i) => n + i.quantity, 0);
  const totalPlacedQty = containers.reduce((n,c) => c.placed.reduce((s,p) => {
    const quantities = stage?.contents.get(p.itemId);
    return s + (quantities ? [...quantities.values()].reduce((a,b) => a+b,0) : 1);
  }, n), 0);
  const result: PackResult = { containers, unplaced, totalRequestedQty, totalPlacedQty, totalVolumeUsedCbm,
    overallVolumeUtilizationPct: percent(totalVolumeUsedCbm, containers.reduce((n,c) => n + c.containerVolumeCbm, 0)),
    totalWeightUsedKg: containers.reduce((n,c) => n + c.weightUsedKg, 0), solverStrategyUsed: [...strategies].join(' + ') || 'empty',
    solveTimeMs: 0, recommendations: [], verificationPassed: false, verificationErrors: [] };
  // verifyLoadPlan calls verifyContainerLoad on every container with the effective (including composite) item definitions.
  const audit = verifyLoadPlan(result, manifest, options);
  result.verificationPassed = audit.valid;
  result.verificationErrors = audit.errors;
  result.solveTimeMs = performance.now() - start;
  return result;
}

export function packLoadPlan(container: ContainerSpec, items: CargoItemInput[], options?: Partial<PackOptions>): PackResult {
  const start = performance.now();
  const settings = { ...DEFAULT_PACK_OPTIONS, ...options };
  const result = solveCargoManifest(container, items, settings);
  result.recommendations = generateRecommendations(result.containers, result.unplaced, items, settings);
  result.solveTimeMs = performance.now() - start;
  return result;
}

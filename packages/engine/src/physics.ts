import type {
  BoxBounds, CandidatePlacement, CargoItemInput, ContainerSpec, PackOptions, PlacedItem,
  PlacementValidation, RotationCode, SupportCheckResult,
} from './types';

export const EPS = 0.01;
const MASS_EPS_KG = 0.001;
type Rotation = Pick<PlacedItem, 'rotation' | 'dx' | 'dy' | 'dz'>;
type Contact = SupportCheckResult['supporters'][number];
type Candidate = CandidatePlacement & Pick<PlacedItem, 'tyrePatternUsed'>;

export function getAllowedRotations(item: CargoItemInput): Rotation[] {
  const { lengthMm: l, widthMm: w, heightMm: h, orientation } = item;
  const rotations: Rotation[] = [
    { rotation: 'LWH', dx: l, dy: h, dz: w }, { rotation: 'WLH', dx: w, dy: h, dz: l },
    { rotation: 'LHW', dx: l, dy: w, dz: h }, { rotation: 'HLW', dx: h, dy: w, dz: l },
    { rotation: 'WHL', dx: w, dy: l, dz: h }, { rotation: 'HWL', dx: h, dy: l, dz: w },
  ];
  const allowed = orientation === 'upright_no_rotate' ? rotations.slice(0, 1)
    : orientation === 'upright' ? rotations.slice(0, 2)
    : orientation === 'flat_only' ? rotations.filter(r => r.dy === Math.min(l, w, h))
    : rotations;
  return allowed.filter((r, i) => allowed.findIndex(p => p.dx === r.dx && p.dy === r.dy && p.dz === r.dz) === i);
}

export function overlapAreaXZ(a: BoxBounds, b: BoxBounds): number {
  const width = Math.min(a.x + a.dx, b.x + b.dx) - Math.max(a.x, b.x);
  const depth = Math.min(a.z + a.dz, b.z + b.dz) - Math.max(a.z, b.z);
  return Math.max(0, width) * Math.max(0, depth);
}

export function intersectsAABB(a: BoxBounds, b: BoxBounds): boolean {
  return a.x + a.dx > b.x + EPS && b.x + b.dx > a.x + EPS
    && a.y + a.dy > b.y + EPS && b.y + b.dy > a.y + EPS
    && a.z + a.dz > b.z + EPS && b.z + b.dz > a.z + EPS;
}

function contacts(upper: BoxBounds, placed: readonly PlacedItem[]): Contact[] {
  const result: Contact[] = [];
  if (upper.y <= EPS) return result;
  for (const lower of placed) {
    if (lower.y >= upper.y || Math.abs(upper.y - (lower.y + lower.dy)) > EPS) continue;
    const contactArea = overlapAreaXZ(upper, lower);
    if (contactArea > EPS) result.push({ placed: lower, contactArea });
  }
  return result;
}

function contactArea(supporters: Contact[]): number {
  return supporters.reduce((total, contact) => total + contact.contactArea, 0);
}

function supportAt(candidate: Candidate, placed: readonly PlacedItem[],
  itemsById: Map<string, CargoItemInput>, minSupportRatio: number): SupportCheckResult {
  if (candidate.y <= EPS) return { supported: true, supportRatio: 1, supporters: [] };
  const supporters = contacts(candidate, placed);
  const supportRatio = Math.min(1, contactArea(supporters) / (candidate.dx * candidate.dz));
  const reject = (reason: SupportCheckResult['reason']) => ({ supported: false, supportRatio, supporters, reason });
  if (!supporters.length || supportRatio + Number.EPSILON < minSupportRatio) return reject('insufficient_support');

  let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
  for (const { placed: p } of supporters) {
    const item = itemsById.get(p.itemId);
    if (item?.fragile) return reject('fragile_supporter');
    if (!item?.stackable) return reject('unstackable_supporter');
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x + p.dx);
    minZ = Math.min(minZ, p.z);
    maxZ = Math.max(maxZ, p.z + p.dz);
  }
  const cx = candidate.x + candidate.dx / 2, cz = candidate.z + candidate.dz / 2;
  if (cx < minX - EPS || cx > maxX + EPS || cz < minZ - EPS || cz > maxZ + EPS) {
    return reject('insufficient_support');
  }
  return { supported: true, supportRatio, supporters };
}

function distribute(weight: number, supporters: Contact[], add: (p: PlacedItem, kg: number) => void): void {
  const area = contactArea(supporters);
  for (const contact of supporters) add(contact.placed, weight * (contact.contactArea / area));
}

function stackLimitViolation(candidate: Candidate, initial: Contact[], placed: readonly PlacedItem[],
  itemsById: Map<string, CargoItemInput>): SupportCheckResult['reason'] {
  // Discover just the column(s) under this candidate. Two branches may reach the same base.
  const edges = new Map<PlacedItem, Contact[]>();
  const pending = initial.map(contact => contact.placed);
  while (pending.length) {
    const p = pending.pop()!;
    if (edges.has(p)) continue;
    const below = contacts(p, placed);
    edges.set(p, below);
    for (const contact of below) pending.push(contact.placed);
  }

  const extraKg = new Map<PlacedItem, number>();
  const layers = new Map<PlacedItem, number>();
  const add = (p: PlacedItem, kg: number) => { extraKg.set(p, (extraKg.get(p) ?? 0) + kg); };
  distribute(candidate.item.weightKg, initial, add);
  for (const { placed: p } of initial) {
    if (p.sku === candidate.item.sku) layers.set(p, 2);
  }

  for (const p of [...edges.keys()].sort((a, b) => b.y - a.y)) {
    const limits = itemsById.get(p.itemId);
    const kg = extraKg.get(p)!;
    if (limits?.maxLoadOnTopKg != null && p.loadAboveKg + kg > limits.maxLoadOnTopKg + MASS_EPS_KG) {
      return 'crush_limit_exceeded';
    }
    const depth = layers.get(p) ?? 0;
    if (depth > (candidate.item.maxStackLayers ?? Infinity) || depth > (limits?.maxStackLayers ?? Infinity)) {
      return 'max_stack_layers';
    }
    const below = edges.get(p)!;
    distribute(kg, below, add);
    for (const { placed: base } of below) {
      if (depth && base.sku === candidate.item.sku) layers.set(base, Math.max(layers.get(base) ?? 0, depth + 1));
    }
  }
}

export function computeSupportAndLoads(candidate: CandidatePlacement, placed: readonly PlacedItem[],
  itemsById: Map<string, CargoItemInput>, minSupportRatio: number): SupportCheckResult {
  const support = supportAt(candidate, placed, itemsById, minSupportRatio);
  if (!support.supported || !support.supporters.length) return support;
  const reason = stackLimitViolation(candidate, support.supporters, placed, itemsById);
  return reason ? { ...support, supported: false, reason } : support;
}

function collides(candidate: Candidate, other: PlacedItem, itemsById: Map<string, CargoItemInput>): boolean {
  if (candidate.item.shape === 'tyre' && candidate.tyrePatternUsed === 'cross_laced'
      && other.shape === 'tyre' && other.tyrePatternUsed === 'cross_laced') {
    const tyre = itemsById.get(other.itemId);
    if (tyre) {
      const spacing = (item: CargoItemInput) => Math.min(item.heightMm * 0.55, item.lengthMm * 0.25);
      const separation = Math.hypot(
        candidate.x - other.x + (candidate.dx - other.dx) / 2,
        candidate.y - other.y + (candidate.dy - other.dy) / 2,
        candidate.z - other.z + (candidate.dz - other.dz) / 2,
      );
      return separation + EPS < Math.max(spacing(candidate.item), spacing(tyre));
    }
  }
  return intersectsAABB(candidate, other);
}

export function validatePlacement(candidate: CandidatePlacement, container: ContainerSpec, placed: readonly PlacedItem[],
  itemsById: Map<string, CargoItemInput>, currentWeightKg: number, options: PackOptions): PlacementValidation {
  const { x, y, z, dx, dy, dz } = candidate;
  const margin = container.wallMarginMm;
  const reject = (reason: PlacementValidation['reason']) => ({ valid: false, supportRatio: 0, reason });
  if (![x, y, z, dx, dy, dz].every(Number.isFinite) || Math.min(dx, dy, dz) <= 0
      || x < margin - EPS || y < -EPS || z < margin - EPS
      || x + dx > container.lengthMm - margin + EPS || z + dz > container.widthMm - margin + EPS
      || y + dy > container.heightMm - container.chimneyGapMm + EPS) return reject('out_of_bounds');
  if (options.enforceDoorClearance && (dz > container.doorWidthMm + EPS || dy > container.doorHeightMm + EPS)) {
    return reject('door_clearance');
  }
  const weight = currentWeightKg + candidate.item.weightKg;
  if (!Number.isFinite(weight) || weight > container.maxPayloadKg + MASS_EPS_KG) return reject('weight_limit');
  if (container.obstacles.some(o => intersectsAABB(candidate, o))) return reject('obstacle_collision');
  if (placed.some(p => collides(candidate, p, itemsById))) return reject('overlap');
  const { supported: valid, supportRatio, reason } = computeSupportAndLoads(candidate, placed, itemsById, options.minSupportRatio);
  return reason ? { valid, supportRatio, reason } : { valid, supportRatio };
}

export function recomputeCumulativeLoads(placed: PlacedItem[]): void {
  for (const p of placed) p.loadAboveKg = 0;
  for (const p of [...placed].sort((a, b) => b.y - a.y)) {
    const below = contacts(p, placed);
    p.supportRatio = p.y <= EPS ? 1 : Math.min(1, contactArea(below) / (p.dx * p.dz));
    distribute(p.weightKg + p.loadAboveKg, below, (base, kg) => { base.loadAboveKg += kg; });
  }
}

export function validateManualMove(instanceId: string, next: BoxBounds & { rotation: RotationCode },
  container: ContainerSpec, placed: readonly PlacedItem[], itemsById: Map<string, CargoItemInput>,
  options: PackOptions): PlacementValidation {
  const original = placed.find(p => p.instanceId === instanceId);
  const item = original && itemsById.get(original.itemId);
  if (!original || !item) return { valid: false, reason: 'out_of_bounds', supportRatio: 0 };

  // Replay from the floor: the former support might disappear, or a different base might take its load.
  const moved = { ...original, ...next };
  const ordered = placed.map(p => ({ ...(p === original ? moved : p), loadAboveKg: 0 })).sort((a, b) => a.y - b.y);
  const prefix: PlacedItem[] = [];
  let currentWeightKg = 0, supportRatio = 0;
  for (const p of ordered) {
    const cargo = itemsById.get(p.itemId);
    if (!cargo) return { valid: false, reason: 'unstackable_supporter', supportRatio: 0 };
    const result = validatePlacement({ ...p, item: cargo }, container, prefix, itemsById, currentWeightKg, options);
    if (!result.valid) return result;
    if (p.instanceId === instanceId) supportRatio = result.supportRatio;
    prefix.push(p);
    currentWeightKg += p.weightKg;
  }
  recomputeCumulativeLoads(prefix);
  for (const p of prefix) {
    const limit = itemsById.get(p.itemId)?.maxLoadOnTopKg;
    if (limit != null && p.loadAboveKg > limit + MASS_EPS_KG) return { valid: false, reason: 'crush_limit_exceeded', supportRatio };
  }
  return { valid: true, supportRatio };
}

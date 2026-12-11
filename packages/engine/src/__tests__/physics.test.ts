import { expect, test } from 'vitest';
import {
  EPS, computeSupportAndLoads, getAllowedRotations, intersectsAABB, overlapAreaXZ,
  recomputeCumulativeLoads, validateManualMove, validatePlacement, verifyContainerLoad, verifyLoadPlan,
} from '@loadcraft/engine';
import type {
  BoxBounds, CandidatePlacement, CargoItemInput, ContainerLoadResult, ContainerSpec,
  PackOptions, PackResult, PlacedItem,
} from '@loadcraft/engine';

const box: CargoItemInput = {
  id: 'box', sku: 'BOX', name: 'Carton', shape: 'box', lengthMm: 100, widthMm: 100,
  heightMm: 100, weightKg: 100, quantity: 4, color: '#eee', orientation: 'any',
  stackable: true, fragile: false, maxLoadOnTopKg: null, maxStackLayers: null, stopNumber: 1,
};
const vehicle: ContainerSpec = {
  id: 'test', name: 'Test vehicle', shortName: 'Test', region: 'custom', lengthMm: 2000,
  widthMm: 1000, heightMm: 1000, doorWidthMm: 950, doorHeightMm: 850, chimneyGapMm: 100,
  wallMarginMm: 0, maxPayloadKg: 1000, obstacles: [],
  axleSpec: { frontAxleXMm: 200, rearAxleXMm: 1800, maxFrontAxleKg: 1000,
    maxRearAxleKg: 1000, tareWeightKg: 100, tareCogXMm: 1000 },
};
const options: PackOptions = { minSupportRatio: 0.75, enforceDoorClearance: true,
  prioritizeAxleBalance: true, multiContainer: false, palletizeEnabled: false };
const bounds: BoxBounds = { x: 0, y: 0, z: 0, dx: 100, dy: 100, dz: 100 };
const items = (...inputs: CargoItemInput[]) => new Map(inputs.map(i => [i.id, i]));
function unit(id: string, changes: Partial<PlacedItem> = {}, input = box): PlacedItem {
  return { ...bounds, instanceId: id, itemId: input.id, sku: input.sku, name: input.name,
    shape: input.shape, color: input.color, weightKg: input.weightKg, stopNumber: 1,
    dx: input.lengthMm, dy: input.heightMm, dz: input.widthMm, rotation: 'LWH',
    stepIndex: 1, stepGroupId: 1, supportRatio: 1, loadAboveKg: 0, containerIndex: 0, ...changes };
}
function candidate(changes: Partial<BoxBounds> = {}, item = box): CandidatePlacement {
  return { ...bounds, item, rotation: 'LWH', ...changes };
}
function check(changes: Partial<BoxBounds>, placed: PlacedItem[] = [], container = vehicle,
  input = box, rules = options) {
  return validatePlacement(candidate(changes, input), container, placed, items(input),
    placed.reduce((weight, p) => weight + p.weightKg, 0), rules);
}

test('rotations map L/W/H to world X/Y/Z and obey orientation before deduplication', () => {
  const input = { ...box, lengthMm: 10, widthMm: 20, heightMm: 30 };
  const all = getAllowedRotations(input);
  expect(all.map(r => [r.rotation, r.dx, r.dy, r.dz])).toEqual([
    ['LWH', 10, 30, 20], ['WLH', 20, 30, 10], ['LHW', 10, 20, 30],
    ['HLW', 30, 20, 10], ['WHL', 20, 10, 30], ['HWL', 30, 10, 20],
  ]);
  expect(getAllowedRotations({ ...input, orientation: 'upright' })).toEqual(all.slice(0, 2));
  expect(getAllowedRotations({ ...input, orientation: 'upright_no_rotate' })).toEqual(all.slice(0, 1));
  expect(getAllowedRotations({ ...input, orientation: 'flat_only' })).toEqual(all.slice(4));
  expect(getAllowedRotations(box)).toHaveLength(1);
});

test.each(['tyre', 'cylinder'] as const)('%s uses diameter in X/Z and axial thickness/height in Y', shape => {
  const input = { ...box, shape, lengthMm: 650, widthMm: 650, heightMm: 215 };
  expect(getAllowedRotations(input).map(r => [r.dx, r.dy, r.dz])).toEqual([
    [650, 215, 650], [650, 650, 215], [215, 650, 650],
  ]);
});

test.each([
  [{ x: 4 }, 'out_of_bounds'], [{ x: 1900 }, 'out_of_bounds'],
  [{ z: 4 }, 'out_of_bounds'], [{ z: 900 }, 'out_of_bounds'],
  [{ y: -1 }, 'out_of_bounds'], [{ dy: 901 }, 'out_of_bounds'],
  [{ dz: 951 }, 'door_clearance'], [{ dy: 851 }, 'door_clearance'],
] as const)('rejects envelope violation %o with %s', (changes, reason) => {
  expect(check({ x: 5, z: 5, ...changes }, [], { ...vehicle, wallMarginMm: 5 })).toMatchObject({ valid: false, reason });
});

test('door clearance toggle admits an item up to the usable ceiling', () => {
  expect(check({ dy: 900, dz: 1000 }, [], vehicle, box, { ...options, enforceDoorClearance: false }).valid).toBe(true);
});

test('AABB and obstacle contact use the 0.01 mm separation tolerance', () => {
  expect(EPS).toBe(0.01);
  expect(overlapAreaXZ(bounds, { ...bounds, y: 200, x: 25, z: 20 })).toBe(6000);
  expect(overlapAreaXZ(bounds, { ...bounds, z: 120 })).toBe(0);
  const obstacle = { ...bounds, id: 'arch', label: 'Wheel arch' };
  const container = { ...vehicle, obstacles: [obstacle] };
  for (const [x, collides] of [[100, false], [99.995, false], [99.98, true]] as const) {
    expect(intersectsAABB(bounds, { ...bounds, x })).toBe(collides);
    expect(check({ x }, [unit('a')]).valid).toBe(!collides);
    expect(check({ x }, [], container).reason).toBe(collides ? 'obstacle_collision' : undefined);
  }
});

test('floor, partial support and center of footprint are checked independently', () => {
  expect(computeSupportAndLoads(candidate(), [], items(box), 1)).toMatchObject({ supported: true, supportRatio: 1 });
  const base = unit('base');
  const supported = computeSupportAndLoads(candidate({ x: 25, y: 100 }), [base], items(box), 0.75);
  expect(supported).toEqual({ supported: true, supportRatio: 0.75, supporters: [{ placed: base, contactArea: 7500 }] });
  expect(check({ x: 26, y: 100 }, [base]).reason).toBe('insufficient_support');
  expect(check({ y: 101 }, [base]).reason).toBe('insufficient_support');
  expect(check({ x: 60, y: 100 }, [base], vehicle, box, { ...options, minSupportRatio: 0.4 }).reason).toBe('insufficient_support');
});

test.each([
  [{ fragile: true }, 'fragile_supporter'], [{ stackable: false }, 'unstackable_supporter'],
] as const)('rejects restricted supporter %o', (flags, reason) => {
  expect(check({ y: 100 }, [unit('base')], vehicle, { ...box, ...flags }).reason).toBe(reason);
});

test('enforces maximum layers along a same-SKU column', () => {
  const input = { ...box, maxStackLayers: 2 };
  const base = unit('base'), middle = unit('middle', { y: 100 });
  expect(check({ y: 100 }, [base], vehicle, input).valid).toBe(true);
  expect(check({ y: 200 }, [middle, base], vehicle, input).reason).toBe('max_stack_layers');
  const other = { ...box, id: 'other', sku: 'OTHER' };
  expect(validatePlacement(candidate({ y: 200 }, other), vehicle, [base, middle], items(input, other), 200, options).valid).toBe(true);
});

test('fourth 100 kg carton exceeds the bottom carton’s cumulative 250 kg limit', () => {
  const base = { ...box, id: 'weak', maxLoadOnTopKg: 250 };
  const placed = [unit('floor', {}, base)];
  for (const y of [100, 200, 300]) {
    const result = validatePlacement(candidate({ y }), vehicle, placed, items(box, base), y, options);
    if (y === 300) {
      expect(result).toMatchObject({ valid: false, reason: 'crush_limit_exceeded' });
    } else {
      expect(result.valid).toBe(true);
      placed.push(unit(String(y), { y }));
      recomputeCumulativeLoads(placed);
    }
  }
  expect(placed.map(p => p.loadAboveKg)).toEqual([200, 100, 0]);
});

test('shared branches split 25/75 by contact area and rejoin exactly once at the base', () => {
  const weak = { ...box, id: 'weak', maxLoadOnTopKg: 299 };
  const floor = unit('floor', {}, weak), left = unit('left', { y: 100, dx: 25 });
  const right = unit('right', { y: 100, x: 25, dx: 75 });
  const top = unit('top', { y: 200 });
  const placed = [right, floor, left];
  recomputeCumulativeLoads(placed);
  expect(validatePlacement(candidate(top), vehicle, placed, items(box, weak), 300, options).reason).toBe('crush_limit_exceeded');
  placed.unshift(top);
  for (const p of placed) { p.loadAboveKg = 75; p.supportRatio = 0; }
  recomputeCumulativeLoads(placed);
  expect(placed.map(p => [p.instanceId, p.loadAboveKg, p.supportRatio])).toEqual([
    ['top', 0, 1], ['right', 75, 1], ['floor', 300, 1], ['left', 25, 1],
  ]);
});

test('rejects excess cargo against the current payload, allowing exact capacity', () => {
  expect(validatePlacement(candidate(), vehicle, [], items(box), 900, options).valid).toBe(true);
  expect(validatePlacement(candidate(), vehicle, [], items(box), 901, options).reason).toBe('weight_limit');
});

test('moving a base excludes itself and preserves support for the carton above', () => {
  const base = unit('base'), top = unit('top', { y: 100 });
  const placed = [top, base];
  const move = (x: number) => validateManualMove('base', { ...base, x }, { ...vehicle, maxPayloadKg: 200 }, placed, items(box), options);
  expect(move(0).valid).toBe(true);
  expect(move(25).valid).toBe(true);
  expect(move(26).reason).toBe('insufficient_support');
  expect(base.x).toBe(0);
});

function load(placed: PlacedItem[], container = vehicle): ContainerLoadResult {
  return { containerIndex: 0, container, placed, stepGroups: [], volumeUsedCbm: 0,
    containerVolumeCbm: 2, volumeUtilizationPct: 0, weightUsedKg: 0, weightUtilizationPct: 0,
    cog: { xMm: 0, yMm: 0, zMm: 0, longitudinalPct: 0, lateralOffsetPct: 0, isBalanced: true },
    axleLoad: { cargoFrontKg: 0, cargoRearKg: 0, totalFrontKg: 0, totalRearKg: 0,
      frontUtilizationPct: 0, rearUtilizationPct: 0, frontOverloaded: false, rearOverloaded: false, status: 'safe' },
    limitingFactor: 'volume' };
}

test.each([
  [[unit('a'), unit('b', { x: 50 })], {}, 'overlap'],
  [[unit('a', { z: -10 })], {}, 'out_of_bounds'],
  [[unit('a', { y: 200 })], {}, 'insufficient_support'],
  [[unit('upper', { y: 100 }), unit('lower')], { maxPayloadKg: 150 }, 'weight_limit'],
] as const)('audits injected geometry or payload violations', (placed, settings, reason) => {
  const audit = verifyContainerLoad(load([...placed], { ...vehicle, ...settings }), items(box), options);
  expect(audit.valid).toBe(false);
  expect(audit.errors.join(' ')).toContain(reason);
});

test('auditor rebuilds actual crush loads independently of stored loads and loading order', () => {
  const limited = { ...box, maxLoadOnTopKg: 250 };
  const placed = [300, 100, 200, 0].map(y => unit(String(y), { y }));
  expect(verifyContainerLoad(load(placed.slice(1)), items(limited), options)).toEqual({ valid: true, errors: [] });
  const result = verifyContainerLoad(load(placed), items(limited), options);
  expect(result.errors.join(' ')).toContain('crush_limit_exceeded');
  expect(placed.map(p => p.loadAboveKg)).toEqual([0, 0, 0, 0]);
});

test('only two cross-laced tyres may nest, subject to actual 3D center spacing and the ceiling', () => {
  const tyre: CargoItemInput = { ...box, id: 'tyre', shape: 'tyre', lengthMm: 400, widthMm: 400, heightMm: 100 };
  const first = unit('first', { tyrePatternUsed: 'cross_laced' }, tyre);
  const second = { ...first, instanceId: 'second', x: 55 };
  const verify = (...placed: PlacedItem[]) => verifyContainerLoad(load(placed), items(box, tyre), options);
  expect(verify(first, second).valid).toBe(true);
  expect(verify(first, { ...second, x: 40, z: 40 }).valid).toBe(true);
  expect(verify(first, { ...second, x: 54 }).errors.join(' ')).toContain('overlap');
  expect(verify(first, { ...second, tyrePatternUsed: 'vertical' }).valid).toBe(false);
  expect(verify(first, unit('box', { x: 60 })).valid).toBe(false);
  expect(verify(first, { ...second, y: 801 }).errors.join(' ')).toContain('out_of_bounds');
});

test('whole-plan audit checks every container, reconciles quantities and identifies non-finite fields', () => {
  const second = { ...load([unit('b')]), containerIndex: 1 };
  const plan: PackResult = { containers: [load([unit('a')]), second], unplaced: [{ itemId: 'box', sku: 'BOX',
    name: 'Carton', unplacedQty: 2, reason: 'no_space' }], totalRequestedQty: 4, totalPlacedQty: 2,
    totalWeightUsedKg: 200, totalVolumeUsedCbm: 0.002, overallVolumeUtilizationPct: 1,
    solverStrategyUsed: 'test', solveTimeMs: 1, recommendations: [], verificationPassed: true, verificationErrors: [] };
  const verify = (change: Partial<PackResult>) => verifyLoadPlan({ ...plan, ...change }, [box], options);
  expect(verify({})).toEqual({ valid: true, errors: [] });
  expect(verify({ totalPlacedQty: 1 }).valid).toBe(false);
  expect(verify({ solveTimeMs: NaN }).valid).toBe(false);
  second.cog.xMm = NaN;
  expect(verifyContainerLoad(second, items(box), options).valid).toBe(false);
  second.cog.xMm = 0;
  second.placed = [unit('bad', { y: 50 })];
  expect(verify({}).errors.join(' ')).toContain('insufficient_support');
});

test('cross-laced center spacing alone cannot support a tyre suspended above the floor', () => {
  const tyre: CargoItemInput = { ...box, shape: 'tyre', lengthMm: 400, widthMm: 400 };
  const base = unit('base', { tyrePatternUsed: 'cross_laced' }, tyre);
  const floating = { ...base, instanceId: 'floating', y: 60 };
  const result = verifyContainerLoad(load([base, floating]), items(tyre), options);
  expect(result.errors.join(' ')).toContain('insufficient_support');
});

test('moving one of two supporting cartons transfers the load and can crush the other', () => {
  const weak = { ...box, id: 'weak', maxLoadOnTopKg: 72 };
  const fixed = unit('weak', { dx: 60 }, weak);
  const sliding = unit('sliding', { x: 60, dx: 40 });
  const top = unit('top', { y: 100 });
  const placed = [top, fixed, sliding];
  const move = (x: number) => validateManualMove('sliding', { ...sliding, x }, vehicle, placed, items(box, weak), options);
  expect(move(60).valid).toBe(true);
  expect(move(80).reason).toBe('crush_limit_exceeded');
});

test('consistent summary counters cannot hide a missing placed unit', () => {
  const plan: PackResult = { containers: [load([unit('only')])], unplaced: [],
    totalRequestedQty: 4, totalPlacedQty: 4, totalWeightUsedKg: 400, totalVolumeUsedCbm: 0.004,
    overallVolumeUtilizationPct: 1, solverStrategyUsed: 'test', solveTimeMs: 1,
    recommendations: [], verificationPassed: true, verificationErrors: [] };
  expect(verifyLoadPlan(plan, [box], options).valid).toBe(false);
});

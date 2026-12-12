import { expect, test } from 'vitest';
import { computeAxleLoad, computeCenterOfGravity, computeDetailedAxleLoads, getContainerById } from '@loadcraft/engine';
import type { ContainerSpec, PlacedItem } from '@loadcraft/engine';

const truck: ContainerSpec = {
  id: 'rig', name: 'Axle test rig', shortName: 'Rig', region: 'custom',
  lengthMm: 8000, widthMm: 2000, heightMm: 2500, doorWidthMm: 2000, doorHeightMm: 2400,
  maxPayloadKg: 10000, chimneyGapMm: 0, wallMarginMm: 0, obstacles: [],
  axleSpec: { frontAxleXMm: 1000, rearAxleXMm: 5000, tareCogXMm: 2000,
    tareWeightKg: 2000, maxFrontAxleKg: 5000, maxRearAxleKg: 5000 },
};
function mass(cx: number, weightKg = 1000, cz = 1000, cy = 100): PlacedItem {
  return { instanceId: 'box#1', itemId: 'box', sku: 'BOX', name: 'Carton', color: '#abc',
    shape: 'box', rotation: 'LWH', stopNumber: 1, stepIndex: 1, stepGroupId: 1,
    supportRatio: 1, loadAboveKg: 0, containerIndex: 0, weightKg,
    x: cx - 100, y: cy - 100, z: cz - 100, dx: 200, dy: 200, dz: 200 };
}

test('empty load has geometric center and tare-only equilibrium', () => {
  expect(computeCenterOfGravity([], truck)).toEqual({ xMm: 4000, yMm: 1250, zMm: 1000,
    longitudinalPct: 50, lateralOffsetPct: 0, isBalanced: true });
  expect(computeAxleLoad([], truck)).toEqual({ cargoFrontKg: 0, cargoRearKg: 0,
    totalFrontKg: 1500, totalRearKg: 500, frontUtilizationPct: 30, rearUtilizationPct: 10,
    frontOverloaded: false, rearOverloaded: false, status: 'safe' });
});

test.each([
  [1000, 1000, 0], [3000, 500, 500], [5000, 0, 1000],
  [5400, -100, 1100], [7400, -250, 1250], [200, 1000, 0],
])('1000 kg at X=%i distributes %i kg front and %i kg rear', (x, front, rear) => {
  const load = computeAxleLoad([mass(x)], truck);
  expect(load.cargoFrontKg).toBeCloseTo(front);
  expect(load.cargoRearKg).toBeCloseTo(rear);
  expect(load.totalFrontKg + load.totalRearKg).toBeCloseTo(3000);
});

test.each([
  [3999, 'safe'], [4000, 'warning'], [4500, 'warning'], [4501, 'overloaded'],
] as const)('rear cargo %i kg yields %s after adding tare', (weight, status) => {
  const load = computeAxleLoad([mass(5000, weight)], truck);
  expect(load.status).toBe(status);
  expect(load.rearOverloaded).toBe(weight > 4500);
  expect(load.frontOverloaded).toBe(false);
});

test('lateral offsets use signed percentage of the full width with separate 10% and 12% thresholds', () => {
  for (const [z, pct, balanced, status] of [
    [100, -45, false, 'warning'], [800, -10, true, 'safe'],
    [1240, 12, false, 'safe'], [1241, 12.05, false, 'warning'],
  ] as const) {
    const cargo = [mass(3000, 1000, z)];
    const cog = computeCenterOfGravity(cargo, truck);
    expect(cog.lateralOffsetPct).toBeCloseTo(pct);
    expect(cog.isBalanced).toBe(balanced);
    expect(computeAxleLoad(cargo, truck).status).toBe(status);
  }
});

test('CoG uses mass-weighted centers along all three axes', () => {
  const cargo = [mass(1000, 100, 400, 200), mass(5000, 300, 1200, 600)];
  expect(computeCenterOfGravity(cargo, truck)).toEqual({ xMm: 4000, yMm: 500, zMm: 1000,
    longitudinalPct: 50, lateralOffsetPct: 0, isBalanced: true });
});

test('coincident axles yield finite reactions and conserve gross mass', () => {
  const degenerate = { ...truck, axleSpec: { ...truck.axleSpec, rearAxleXMm: 1000 } };
  const load = computeAxleLoad([mass(1000)], degenerate);
  expect(Number.isFinite(load.frontUtilizationPct) && Number.isFinite(load.rearUtilizationPct)).toBe(true);
  expect(load.totalFrontKg + load.totalRearKg).toBe(3000);
});

test('zero tare and zero axle ratings on an empty custom vehicle produce zero utilization', () => {
  const container = { ...truck, axleSpec: { ...truck.axleSpec, tareWeightKg: 0, maxFrontAxleKg: 0, maxRearAxleKg: 0 } };
  expect(computeAxleLoad([], container)).toMatchObject({
    totalFrontKg: 0, totalRearKg: 0, frontUtilizationPct: 0, rearUtilizationPct: 0, status: 'safe',
  });
});

test('computeDetailedAxleLoads conserves gross mass across multi-axle stations and L/R sides', () => {
  const mega = getContainerById('eu-136m-mega')!;
  const cargo = [mass(3000, 4000, 620), mass(10000, 6000, 1860)];
  const detailed = computeDetailedAxleLoads(cargo, mega);
  expect(detailed.chassisType).toBe('tractor_semitrailer');
  // Steer + Drive + 3 Tridem trailer axles = 5 stations
  expect(detailed.stations).toHaveLength(5);
  const gross = detailed.totalFrontKg + detailed.totalRearKg;
  const stationSum = detailed.stations.reduce((sum, st) => sum + st.loadKg, 0);
  expect(stationSum).toBeCloseTo(gross, 3);
  expect(detailed.leftSideKg + detailed.rightSideKg).toBeCloseTo(gross, 3);
  for (const st of detailed.stations) {
    expect(st.leftWheelKg + st.rightWheelKg).toBeCloseTo(st.loadKg, 3);
  }
});

test('computeDetailedAxleLoads differentiates 32ft SXL (2 axles), 32ft MXL (3 axles), and ISO trailer toggle', () => {
  const sxl = getContainerById('in-32ft-sxl')!;
  const mxl = getContainerById('in-32ft-mxl')!;
  const iso40 = getContainerById('iso-40ft-hc')!;

  expect(computeDetailedAxleLoads([], sxl).stations).toHaveLength(2);
  expect(computeDetailedAxleLoads([], mxl).stations).toHaveLength(3);
  expect(computeDetailedAxleLoads([], iso40, { mountIsoOnTrailer: false }).chassisType).toBe('iso_container');
  expect(computeDetailedAxleLoads([], iso40, { mountIsoOnTrailer: true }).chassisType).toBe('tractor_semitrailer');
  expect(computeDetailedAxleLoads([], iso40, { mountIsoOnTrailer: true }).stations).toHaveLength(5);
});

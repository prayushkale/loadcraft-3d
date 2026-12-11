import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import type {
  ContainerLoadResult,
  ContainerSpec,
  PlacedItem,
  RotationCode,
} from '@loadcraft/engine';

// Enable extensionless relative TypeScript imports under Node --experimental-strip-types
registerHooks({
  resolve(specifier, context, nextResolve) {
    try {
      return nextResolve(specifier, context);
    } catch (err) {
      if (
        (specifier.startsWith('./') || specifier.startsWith('../')) &&
        context.parentURL?.startsWith('file:')
      ) {
        const candidateTs = new URL(`${specifier}.ts`, context.parentURL);
        if (existsSync(fileURLToPath(candidateTs))) {
          return nextResolve(candidateTs.href, context);
        }
      }
      throw err;
    }
  },
});

const geometryMath = await import('../three/geometryMath');
const palette = await import('../three/palette');
const tyreGeom = await import('../three/tyreGeometry');
const sceneUtils = await import('../three/sceneUtils');
const containerMeshMod = await import('../three/containerMesh');
const cargoMeshesMod = await import('../three/cargoMeshes');
const viewportMod = await import('../three/ViewportController');

function approx(actual: number, expected: number, tol = 1e-4, msg?: string): void {
  assert.ok(
    Math.abs(actual - expected) <= tol,
    `${msg ?? 'approx'}: expected ${expected} ± ${tol}, got ${actual}`,
  );
}

function makeContainer(overrides: Partial<ContainerSpec> = {}): ContainerSpec {
  return {
    id: 'iso-40ft-hc',
    name: '40ft High Cube (HC)',
    shortName: '40ft HC',
    region: 'global_iso',
    lengthMm: 12032,
    widthMm: 2352,
    heightMm: 2698,
    doorWidthMm: 2340,
    doorHeightMm: 2585,
    maxPayloadKg: 28600,
    chimneyGapMm: 100,
    wallMarginMm: 0,
    obstacles: [],
    axleSpec: {
      frontAxleXMm: 1200,
      rearAxleXMm: 10400,
      maxFrontAxleKg: 16500,
      maxRearAxleKg: 18500,
      tareWeightKg: 3900,
      tareCogXMm: 5775,
    },
    ...overrides,
  };
}

function makePlacedItem(overrides: Partial<PlacedItem> = {}): PlacedItem {
  return {
    instanceId: 'item#1',
    itemId: 'item',
    sku: 'SKU-1',
    name: 'Test Item',
    shape: 'box',
    color: '#2563eb',
    stopNumber: 1,
    weightKg: 25,
    x: 1000,
    y: 500,
    z: 200,
    dx: 600,
    dy: 400,
    dz: 500,
    rotation: 'LWH',
    stepIndex: 1,
    stepGroupId: 1,
    supportRatio: 1,
    loadAboveKg: 0,
    containerIndex: 0,
    ...overrides,
  };
}

let passed = 0;
function test(name: string, fn: () => void): void {
  fn();
  passed += 1;
  console.log(`  PASS: ${name}`);
}

console.log('Running Three.js geometryMath / tyreGeometry / palette / sceneUtils checks...');

test('SPEC §2.1 placedItemCenterMeters maps mm min-corner+extents to meter center', () => {
  const item = makePlacedItem({ x: 1000, y: 500, z: 200, dx: 600, dy: 400, dz: 500 });
  const center = geometryMath.placedItemCenterMeters(item);
  approx(center.x, 1.3, 1e-6, 'center.x');
  approx(center.y, 0.7, 1e-6, 'center.y');
  approx(center.z, 0.45, 1e-6, 'center.z');
});

test('computeBoxVisualSizeMeters applies tiny anti-z-fighting inset <= 0.5mm without collapsing tiny items', () => {
  const normal = geometryMath.computeBoxVisualSizeMeters({ dx: 600, dy: 400, dz: 500 });
  approx(normal.x, 0.5995, 1e-5, 'normal.x');
  approx(normal.y, 0.3995, 1e-5, 'normal.y');
  approx(normal.z, 0.4995, 1e-5, 'normal.z');

  const tiny = geometryMath.computeBoxVisualSizeMeters({ dx: 2, dy: 2, dz: 2 });
  assert.ok(tiny.x > 0 && tiny.x < 0.002, 'tiny box stays positive and inset');
});

test('computePalletLayoutMeters splits pallet deck and cargo body inside exact AABB', () => {
  const layout = geometryMath.computePalletLayoutMeters({ dx: 1200, dy: 1200, dz: 1100 });
  approx(layout.deckHeightM, 0.144, 1e-4, 'standard deck height');
  approx(layout.deckHeightM + layout.cargoHeightM, 1.2, 1e-4, 'total height equals dy');
  approx(layout.cargoCenterOffsetY, (1.2 - layout.cargoHeightM) / 2, 1e-4, 'cargo sits on top of deck');
  approx(layout.deckCenterOffsetY, -(1.2 - layout.deckHeightM) / 2, 1e-4, 'deck sits at bottom');
  assert.equal(layout.runnerOffsetsZ.length, 3, 'three bottom wooden runners');

  // Short pallet should scale deck proportionally instead of overflowing
  const shortPallet = geometryMath.computePalletLayoutMeters({ dx: 1000, dy: 200, dz: 800 });
  assert.ok(shortPallet.deckHeightM > 0 && shortPallet.deckHeightM < 0.1, 'short pallet deck scales down');
  approx(shortPallet.deckHeightM + shortPallet.cargoHeightM, 0.2, 1e-4, 'short pallet total height');
});

test('computeCylinderTransform matches world AABB for all 6 RotationCodes', () => {
  const D = 585;
  const H = 880;
  const cases: Array<{ rotation: RotationCode; dx: number; dy: number; dz: number }> = [
    { rotation: 'LWH', dx: D, dy: H, dz: D },
    { rotation: 'WLH', dx: D, dy: H, dz: D },
    { rotation: 'LHW', dx: D, dy: D, dz: H },
    { rotation: 'WHL', dx: D, dy: D, dz: H },
    { rotation: 'HLW', dx: H, dy: D, dz: D },
    { rotation: 'HWL', dx: H, dy: D, dz: D },
  ];

  const unitCyl = new THREE.CylinderGeometry(0.5, 0.5, 1, 32);
  for (const c of cases) {
    const item = makePlacedItem({ shape: 'cylinder', ...c, x: 0, y: 0, z: 0 });
    const xform = geometryMath.computeCylinderTransform(item);
    const mesh = new THREE.Mesh(unitCyl);
    mesh.position.set(xform.center.x, xform.center.y, xform.center.z);
    mesh.rotation.set(xform.rotation.x, xform.rotation.y, xform.rotation.z);
    mesh.scale.set(xform.scale.x, xform.scale.y, xform.scale.z);
    mesh.updateMatrixWorld(true);

    const box = new THREE.Box3().setFromObject(mesh);
    const size = new THREE.Vector3();
    box.getSize(size);
    // Tolerance 0.002m (2mm) accounts for 32-segment polygon chord + tiny inset
    approx(size.x, c.dx / 1000, 0.004, `cyl ${c.rotation} AABB X`);
    approx(size.y, c.dy / 1000, 0.004, `cyl ${c.rotation} AABB Y`);
    approx(size.z, c.dz / 1000, 0.004, `cyl ${c.rotation} AABB Z`);
    assert.ok(box.min.x >= -0.001 && box.min.y >= -0.001 && box.min.z >= -0.001, `cyl ${c.rotation} min >= 0`);
    assert.ok(box.max.x <= c.dx / 1000 + 0.001, `cyl ${c.rotation} maxX inside AABB`);
    assert.ok(box.max.y <= c.dy / 1000 + 0.001, `cyl ${c.rotation} maxY inside AABB`);
    assert.ok(box.max.z <= c.dz / 1000 + 0.001, `cyl ${c.rotation} maxZ inside AABB`);
  }
  unitCyl.dispose();
});

test('tyre geometry + transform fits inside and matches AABB for horizontal, vertical (X & Z), and cross-laced tilted tyres', () => {
  const D = 650;
  const T = 215;
  const rim = 357;
  const thetaDeg = 35;
  const rad = (thetaDeg * Math.PI) / 180;
  const tiltedDx = D * Math.cos(rad) + T * Math.sin(rad);
  const tiltedDy = D * Math.sin(rad) + T * Math.cos(rad);

  const tyreCases: Array<{ label: string; item: PlacedItem; exactMatch: boolean }> = [
    {
      label: 'horizontal flat (Y axis)',
      item: makePlacedItem({
        shape: 'tyre',
        x: 0, y: 0, z: 0,
        dx: D, dy: T, dz: D,
        rotation: 'LWH',
        rimDiameterMm: rim,
        tyrePatternUsed: 'horizontal',
      }),
      exactMatch: true,
    },
    {
      label: 'vertical upright (X hole axis)',
      item: makePlacedItem({
        shape: 'tyre',
        x: 0, y: 0, z: 0,
        dx: T, dy: D, dz: D,
        rotation: 'HLW',
        rimDiameterMm: rim,
        tyrePatternUsed: 'vertical',
      }),
      exactMatch: true,
    },
    {
      label: 'vertical upright (Z hole axis)',
      item: makePlacedItem({
        shape: 'tyre',
        x: 0, y: 0, z: 0,
        dx: D, dy: D, dz: T,
        rotation: 'LHW',
        rimDiameterMm: rim,
        tyrePatternUsed: 'vertical',
      }),
      exactMatch: true,
    },
    {
      label: 'cross-laced +35 deg exact tilted AABB',
      item: makePlacedItem({
        shape: 'tyre',
        x: 500, y: 200, z: 100,
        dx: tiltedDx, dy: tiltedDy, dz: D,
        rotation: 'LWH',
        tiltAngleDeg: thetaDeg,
        rimDiameterMm: rim,
        tyrePatternUsed: 'cross_laced',
      }),
      exactMatch: true,
    },
    {
      label: 'cross-laced -35 deg alternating layer',
      item: makePlacedItem({
        shape: 'tyre',
        x: 500, y: 700, z: 100,
        dx: tiltedDx, dy: tiltedDy, dz: D,
        rotation: 'LWH',
        tiltAngleDeg: -thetaDeg,
        rimDiameterMm: rim,
        tyrePatternUsed: 'cross_laced',
      }),
      exactMatch: true,
    },
    {
      label: 'cross-laced tight nested AABB (must never overflow reported AABB)',
      item: makePlacedItem({
        shape: 'tyre',
        x: 0, y: 0, z: 0,
        dx: 480, dy: tiltedDy, dz: D,
        rotation: 'LWH',
        tiltAngleDeg: thetaDeg,
        rimDiameterMm: rim,
        tyrePatternUsed: 'cross_laced',
      }),
      exactMatch: false,
    },
  ];

  for (const tc of tyreCases) {
    const spec = geometryMath.computeTyreTransform(tc.item);
    const pair = tyreGeom.createTyreGeometryPair(
      spec.outerDiameterMm,
      spec.rimDiameterMm,
      spec.treadWidthMm,
    );
    const mesh = new THREE.Mesh(pair.treadGeometry);
    mesh.position.set(spec.center.x, spec.center.y, spec.center.z);
    mesh.rotation.set(spec.rotation.x, spec.rotation.y, spec.rotation.z);
    mesh.updateMatrixWorld(true);

    const box = new THREE.Box3().setFromObject(mesh);
    const size = new THREE.Vector3();
    box.getSize(size);

    const expectedMinX = tc.item.x / 1000;
    const expectedMinY = tc.item.y / 1000;
    const expectedMinZ = tc.item.z / 1000;
    const expectedMaxX = (tc.item.x + tc.item.dx) / 1000;
    const expectedMaxY = (tc.item.y + tc.item.dy) / 1000;
    const expectedMaxZ = (tc.item.z + tc.item.dz) / 1000;

    // Must ALWAYS sit strictly inside reported AABB (within 1.5mm tolerance)
    assert.ok(box.min.x >= expectedMinX - 0.0015, `${tc.label}: min.x ${box.min.x} < ${expectedMinX}`);
    assert.ok(box.min.y >= expectedMinY - 0.0015, `${tc.label}: min.y ${box.min.y} < ${expectedMinY}`);
    assert.ok(box.min.z >= expectedMinZ - 0.0015, `${tc.label}: min.z ${box.min.z} < ${expectedMinZ}`);
    assert.ok(box.max.x <= expectedMaxX + 0.0015, `${tc.label}: max.x ${box.max.x} > ${expectedMaxX}`);
    assert.ok(box.max.y <= expectedMaxY + 0.0015, `${tc.label}: max.y ${box.max.y} > ${expectedMaxY}`);
    assert.ok(box.max.z <= expectedMaxZ + 0.0015, `${tc.label}: max.z ${box.max.z} > ${expectedMaxZ}`);

    if (tc.exactMatch) {
      // Tolerance 6mm accounts for bevel chamfer + circular polygon chord discretization
      approx(size.x, tc.item.dx / 1000, 0.006, `${tc.label} size.x`);
      approx(size.y, tc.item.dy / 1000, 0.006, `${tc.label} size.y`);
      approx(size.z, tc.item.dz / 1000, 0.006, `${tc.label} size.z`);
    }

    // Verify hollow center: there must be no vertex inside radius < rimRadius * 0.85 in XZ plane of raw geometry
    const posAttr = pair.treadGeometry.getAttribute('position');
    const rimRadiusM = (spec.rimDiameterMm / 2) / 1000;
    for (let i = 0; i < posAttr.count; i++) {
      const vx = posAttr.getX(i);
      const vz = posAttr.getZ(i);
      const r = Math.hypot(vx, vz);
      assert.ok(r >= rimRadiusM * 0.9, `${tc.label}: tyre must have hollow center (r=${r}, rimR=${rimRadiusM})`);
    }

    pair.treadGeometry.dispose();
    pair.sidewallGeometry.dispose();
  }
});

test('computeCameraPresetPose frames small and large containers cleanly for all 5 presets', () => {
  const presets = ['iso', 'side', 'top', 'door', 'bulkhead'] as const;
  const containers = [
    makeContainer({ lengthMm: 2134, widthMm: 1463, heightMm: 1524 }), // Tata Ace
    makeContainer({ lengthMm: 12032, widthMm: 2352, heightMm: 2698 }), // 40ft HC
    makeContainer({ lengthMm: 16002, widthMm: 2515, heightMm: 2794 }), // 53ft Dry Van
  ];

  for (const c of containers) {
    const isoPose = geometryMath.computeCameraPresetPose(c, 'iso', 16 / 10, 40);
    for (const preset of presets) {
      const pose = geometryMath.computeCameraPresetPose(c, preset, 16 / 10, 40);
      assert.ok(Number.isFinite(pose.position.x) && Number.isFinite(pose.position.y) && Number.isFinite(pose.position.z));
      assert.ok(Number.isFinite(pose.target.x) && Number.isFinite(pose.target.y) && Number.isFinite(pose.target.z));
      const dist = Math.hypot(
        pose.position.x - pose.target.x,
        pose.position.y - pose.target.y,
        pose.position.z - pose.target.z,
      );
      assert.ok(dist > 0.5, `${c.lengthMm} ${preset}: positive camera distance`);
    }
    // Larger container should place iso camera further away
    if (c.lengthMm === 16002) {
      const smallIso = geometryMath.computeCameraPresetPose(containers[0]!, 'iso', 16 / 10, 40);
      const smallDist = Math.hypot(
        smallIso.position.x - smallIso.target.x,
        smallIso.position.y - smallIso.target.y,
        smallIso.position.z - smallIso.target.z,
      );
      const largeDist = Math.hypot(
        isoPose.position.x - isoPose.target.x,
        isoPose.position.y - isoPose.target.y,
        isoPose.position.z - isoPose.target.z,
      );
      assert.ok(largeDist > smallDist * 3, '53ft van camera is proportionally farther than 7ft Ace');
    }
  }
});

test('selectStepMilestones caps at 6 progressive milestones ending on final step', () => {
  const placed: PlacedItem[] = Array.from({ length: 24 }, (_, idx) =>
    makePlacedItem({
      instanceId: `b#${idx + 1}`,
      stepIndex: idx + 1,
      stepGroupId: Math.floor(idx / 2) + 1,
      sku: `SKU-${(idx % 3) + 1}`,
    }),
  );
  const load: ContainerLoadResult = {
    containerIndex: 0,
    container: makeContainer(),
    placed,
    stepGroups: Array.from({ length: 12 }, (_, g) => ({
      stepGroupId: g + 1,
      sku: `SKU-${(g % 3) + 1}`,
      name: `Group ${g + 1}`,
      color: '#2563eb',
      stopNumber: 1,
      count: 2,
      instanceIds: [`b#${g * 2 + 1}`, `b#${g * 2 + 2}`],
      bayRangeMm: [0, 1000],
      layerYRangeMm: [0, 400],
      instructionText: `Step ${g + 1}`,
    })),
    volumeUsedCbm: 10,
    containerVolumeCbm: 76,
    volumeUtilizationPct: 13,
    weightUsedKg: 600,
    weightUtilizationPct: 2,
    cog: { xMm: 3000, yMm: 500, zMm: 1176, longitudinalPct: 25, lateralOffsetPct: 0, isBalanced: true },
    axleLoad: {
      cargoFrontKg: 400,
      cargoRearKg: 200,
      totalFrontKg: 2400,
      totalRearKg: 2100,
      frontUtilizationPct: 14,
      rearUtilizationPct: 11,
      frontOverloaded: false,
      rearOverloaded: false,
      status: 'safe',
    },
    limitingFactor: 'volume',
  };

  const milestones = geometryMath.selectStepMilestones(load, 6);
  assert.equal(milestones.length, 6, 'capped at 6 milestones');
  assert.equal(milestones[milestones.length - 1]!.placedCount, 24, 'last milestone includes all items');
  assert.equal(milestones[milestones.length - 1]!.visibleStepIndex, 24, 'last milestone visibleStepIndex=24');
  for (let i = 1; i < milestones.length; i++) {
    assert.ok(milestones[i]!.placedCount > milestones[i - 1]!.placedCount, 'strictly increasing counts');
  }

  // Empty load produces 0 milestones
  const emptyMilestones = geometryMath.selectStepMilestones({ ...load, placed: [], stepGroups: [] }, 6);
  assert.equal(emptyMilestones.length, 0);
});

test('palette resolves sku, stop, and weight heatmap colors deterministically', () => {
  const light = makePlacedItem({ instanceId: 'a', color: '#2563eb', stopNumber: 1, weightKg: 5 });
  const heavy = makePlacedItem({ instanceId: 'b', color: '#ea580c', stopNumber: 2, weightKg: 500 });
  const stats = palette.computeWeightRange([light, heavy]);

  assert.equal(palette.resolveCargoColorHex(light, 'sku', stats), '#2563eb');
  assert.notEqual(
    palette.resolveCargoColorHex(light, 'stop', stats),
    palette.resolveCargoColorHex(heavy, 'stop', stats),
    'different stops get distinct colors',
  );
  assert.notEqual(
    palette.resolveCargoColorHex(light, 'weight', stats),
    palette.resolveCargoColorHex(heavy, 'weight', stats),
    'light and heavy items get distinct heatmap colors',
  );
  assert.equal(palette.resolveAxleColorHex(75, false), '#10b981');
  assert.equal(palette.resolveAxleColorHex(92, false), '#f59e0b');
  assert.equal(palette.resolveAxleColorHex(105, true), '#ef4444');
});

test('disposeSceneGroup disposes owned geometries/materials/textures and spares retained shared geometries', () => {
  const group = new THREE.Group();
  const sharedGeo = new THREE.BoxGeometry(1, 1, 1);
  const ownedGeo = new THREE.BoxGeometry(2, 2, 2);
  const tex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  const mat1 = new THREE.MeshStandardMaterial({ map: tex });
  const mat2 = new THREE.MeshBasicMaterial({ color: 0xff0000 });

  let sharedDisposed = 0;
  let ownedDisposed = 0;
  let texDisposed = 0;
  let mat1Disposed = 0;
  let mat2Disposed = 0;

  const origSharedDispose = sharedGeo.dispose.bind(sharedGeo);
  sharedGeo.dispose = () => { sharedDisposed += 1; origSharedDispose(); };
  const origOwnedDispose = ownedGeo.dispose.bind(ownedGeo);
  ownedGeo.dispose = () => { ownedDisposed += 1; origOwnedDispose(); };
  const origTexDispose = tex.dispose.bind(tex);
  tex.dispose = () => { texDisposed += 1; origTexDispose(); };
  const origMat1Dispose = mat1.dispose.bind(mat1);
  mat1.dispose = () => { mat1Disposed += 1; origMat1Dispose(); };
  const origMat2Dispose = mat2.dispose.bind(mat2);
  mat2.dispose = () => { mat2Disposed += 1; origMat2Dispose(); };

  group.add(new THREE.Mesh(sharedGeo, mat1));
  group.add(new THREE.Mesh(ownedGeo, mat2));

  const retained = new Set<THREE.BufferGeometry>([sharedGeo]);
  sceneUtils.disposeSceneGroup(group, retained);

  assert.equal(group.children.length, 0, 'group cleared');
  assert.equal(sharedDisposed, 0, 'retained shared geometry NOT disposed');
  assert.equal(ownedDisposed, 1, 'owned geometry disposed');
  assert.equal(texDisposed, 1, 'material texture disposed');
  assert.equal(mat1Disposed, 1, 'material 1 disposed');
  assert.equal(mat2Disposed, 1, 'material 2 disposed');

  origSharedDispose();
});

test('buildContainerGroup keeps rear doors strictly outside X >= L and swung outward without clipping interior', () => {
  const shared = containerMeshMod.createSharedUnitGeometries();
  const container = makeContainer({
    chimneyGapMm: 100,
    obstacles: [{ id: 'obs1', label: 'Reefer Unit', x: 0, y: 1800, z: 400, dx: 400, dy: 600, dz: 1500 }],
  });
  const cog = { xMm: 5500, yMm: 1100, zMm: 1176, longitudinalPct: 45.7, lateralOffsetPct: 0, isBalanced: true };
  const axleLoad = {
    cargoFrontKg: 8000,
    cargoRearKg: 9000,
    totalFrontKg: 10000,
    totalRearKg: 11000,
    frontUtilizationPct: 60.6,
    rearUtilizationPct: 59.5,
    frontOverloaded: false,
    rearOverloaded: false,
    status: 'safe' as const,
  };

  const built = containerMeshMod.buildContainerGroup(container, cog, axleLoad, true, false, shared);
  built.group.updateMatrixWorld(true);

  const L = container.lengthMm / 1000;
  const W = container.widthMm / 1000;

  const leftDoor = built.group.getObjectByName('rear-door-left');
  const rightDoor = built.group.getObjectByName('rear-door-right');
  assert.ok(leftDoor && rightDoor, 'both rear door pivots present');

  const leftBox = new THREE.Box3().setFromObject(leftDoor);
  const rightBox = new THREE.Box3().setFromObject(rightDoor);

  assert.ok(leftBox.min.x >= L - 0.01, `left door min.x ${leftBox.min.x} >= L ${L}`);
  assert.ok(rightBox.min.x >= L - 0.01, `right door min.x ${rightBox.min.x} >= L ${L}`);
  assert.ok(leftBox.min.z < 0, `left door swings outward into -Z (min.z=${leftBox.min.z})`);
  assert.ok(rightBox.max.z > W, `right door swings outward into +Z (max.z=${rightBox.max.z})`);

  // In-place theme switch to blueprint and back
  containerMeshMod.applyContainerTheme(built.themeHandles, true);
  assert.equal(built.themeHandles.floorMaterial.color.getHexString(), palette.BLUEPRINT_THEME.floorHex.slice(1));
  containerMeshMod.applyContainerTheme(built.themeHandles, false);
  assert.equal(built.themeHandles.floorMaterial.color.getHexString(), palette.DARK_STUDIO_THEME.floorHex.slice(1));

  sceneUtils.disposeSceneGroup(built.group, shared.all);
  containerMeshMod.disposeSharedUnitGeometries(shared);
});

test('CargoMeshLayer batches >250 boxes into InstancedMesh with boundingSphere, step trimming, and raycast resolution', () => {
  const shared = containerMeshMod.createSharedUnitGeometries();
  const layer = new cargoMeshesMod.CargoMeshLayer(shared);

  const boxes: PlacedItem[] = Array.from({ length: 320 }, (_, i) =>
    makePlacedItem({
      instanceId: `box#${i + 1}`,
      sku: `SKU-${(i % 4) + 1}`,
      shape: 'box',
      x: (i % 16) * 600,
      y: Math.floor(i / 64) * 400,
      z: (Math.floor(i / 16) % 4) * 550,
      dx: 600,
      dy: 400,
      dz: 550,
      stepIndex: i + 1,
      weightKg: 10 + (i % 5) * 4,
    }),
  );

  layer.rebuildCargo(boxes, 'sku', false, false, 320);

  const pickables = layer.getPickables();
  assert.equal(pickables.length, 1, 'all 320 boxes batched into 1 InstancedMesh');
  const instMesh = pickables[0] as THREE.InstancedMesh;
  assert.ok(instMesh.isInstancedMesh, 'pickable is an InstancedMesh');
  assert.ok(instMesh.boundingSphere !== null && instMesh.boundingSphere.radius > 1, 'computeBoundingSphere called');
  assert.equal(instMesh.count, 320, 'full visible count = 320');

  // Step scrubbing trims count & drawRange cleanly
  layer.applyVisibleCount(100);
  assert.equal(instMesh.count, 100, 'trimmed to 100 visible boxes');

  const hitVisible = layer.resolveRaycastHit({
    distance: 2,
    point: new THREE.Vector3(),
    object: instMesh,
    instanceId: 42,
  });
  assert.equal(hitVisible?.instanceId, 'box#43', 'raycast resolves visible instance');

  const hitHidden = layer.resolveRaycastHit({
    distance: 2,
    point: new THREE.Vector3(),
    object: instMesh,
    instanceId: 150,
  });
  assert.equal(hitHidden, null, 'raycast rejects hidden instance beyond visibleCount');

  // Step 0 hides all instances
  layer.applyVisibleCount(0);
  assert.equal(instMesh.count, 0, 'visibleCount=0 hides all');

  // Color mode, X-ray, blueprint, selection, and ghost updates work cleanly in-place
  layer.applyVisibleCount(320);
  layer.applyColorMode('stop');
  layer.applyColorMode('weight');
  layer.applyXrayMode(true);
  assert.equal((instMesh.material as THREE.MeshStandardMaterial).opacity, 0.35);
  assert.equal((instMesh.material as THREE.MeshStandardMaterial).transparent, true);
  layer.applyXrayMode(false);
  assert.equal((instMesh.material as THREE.MeshStandardMaterial).opacity, 1);
  layer.applySelection('box#10');
  layer.applyPreviewGhost({ x: 0, y: 0, z: 0, dx: 600, dy: 400, dz: 550, valid: true });
  layer.applyPreviewGhost({ x: 0, y: 0, z: 0, dx: 600, dy: 400, dz: 550, valid: false });
  layer.applyPreviewGhost(null);

  layer.dispose();
  containerMeshMod.disposeSharedUnitGeometries(shared);
});

test('CargoMeshLayer batches 300 tyres + mixed pallets/cylinders cleanly and survives 50x rebuilds with zero shared disposal', () => {
  const shared = containerMeshMod.createSharedUnitGeometries();
  const layer = new cargoMeshesMod.CargoMeshLayer(shared);

  const mixed: PlacedItem[] = [
    makePlacedItem({ instanceId: 'pal#1', shape: 'pallet', x: 0, y: 0, z: 0, dx: 1200, dy: 1100, dz: 1000, stepIndex: 1 }),
    makePlacedItem({ instanceId: 'cyl#1', shape: 'cylinder', x: 1200, y: 0, z: 0, dx: 585, dy: 880, dz: 585, rotation: 'LWH', stepIndex: 2 }),
    ...Array.from({ length: 40 }, (_, i) =>
      makePlacedItem({
        instanceId: `tyre#${i + 1}`,
        shape: 'tyre',
        x: 2000 + (i % 10) * 650,
        y: Math.floor(i / 20) * 215,
        z: (Math.floor(i / 10) % 2) * 650,
        dx: 650,
        dy: 215,
        dz: 650,
        rimDiameterMm: 357,
        tyrePatternUsed: 'horizontal',
        stepIndex: i + 3,
      }),
    ),
  ];

  // Track shared geometry dispose calls (must remain 0 across 50 rebuilds)
  let sharedDisposedCount = 0;
  const originals = new Map<THREE.BufferGeometry, () => void>();
  for (const g of shared.all) {
    const orig = g.dispose.bind(g);
    originals.set(g, orig);
    g.dispose = () => {
      sharedDisposedCount += 1;
      orig();
    };
  }

  for (let iter = 0; iter < 50; iter++) {
    layer.rebuildCargo(mixed, iter % 2 === 0 ? 'sku' : 'stop', iter % 3 === 0, false, mixed.length);
  }
  assert.equal(sharedDisposedCount, 0, 'shared unit geometries never prematurely disposed across 50 rebuilds');

  const pickables = layer.getPickables();
  const hasInstancedTyres = pickables.some((p) => (p as THREE.InstancedMesh).isInstancedMesh);
  assert.ok(hasInstancedTyres, '40 identical tyres batched into InstancedMesh');

  layer.dispose();
  for (const [g, orig] of originals) {
    g.dispose = orig;
  }
  containerMeshMod.disposeSharedUnitGeometries(shared);
});

test('ViewportController throws typed WebGLUnavailableError when WebGL context is unavailable', () => {
  const fakeCanvas = {
    getContext: () => null,
    addEventListener: () => {},
    removeEventListener: () => {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 500 }),
    style: {},
  } as unknown as HTMLCanvasElement;

  assert.throws(
    () =>
      new viewportMod.ViewportController(fakeCanvas, {
        onSelectInstance: () => {},
        onHoverInstance: () => {},
      }),
    (err: unknown) => err instanceof viewportMod.WebGLUnavailableError && err.code === 'WEBGL_UNAVAILABLE',
    'gracefully throws WebGLUnavailableError',
  );
});

console.log(`All ${passed} geometryMath checks passed!`);

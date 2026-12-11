import * as THREE from 'three';
import type {
  AxleLoadResult,
  CenterOfGravity,
  ContainerSpec,
} from '@loadcraft/engine';
import {
  MM_TO_M,
  placedItemCenterMeters,
  placedItemExtentsMeters,
} from './geometryMath';
import {
  BLUEPRINT_THEME,
  CHIMNEY_AMBER_HEX,
  COG_BALANCED_HEX,
  COG_OVERLOAD_HEX,
  COG_WARNING_HEX,
  DARK_STUDIO_THEME,
  resolveAxleColorHex,
  type SceneTheme,
} from './palette';
import {
  createFloorDeckTexture,
  createHazardStripeTexture,
  createLabelSprite,
} from './sceneUtils';

export interface SharedUnitGeometries {
  unitBoxGeo: THREE.BoxGeometry;
  unitBoxEdgesGeo: THREE.EdgesGeometry;
  unitCylinderGeo: THREE.CylinderGeometry;
  unitCylinderEdgesGeo: THREE.EdgesGeometry;
  unitSphereGeo: THREE.SphereGeometry;
  all: ReadonlySet<THREE.BufferGeometry>;
}

export function createSharedUnitGeometries(): SharedUnitGeometries {
  const unitBoxGeo = new THREE.BoxGeometry(1, 1, 1);
  const unitBoxEdgesGeo = new THREE.EdgesGeometry(unitBoxGeo, 15);
  const unitCylinderGeo = new THREE.CylinderGeometry(0.5, 0.5, 1, 24);
  const unitCylinderEdgesGeo = new THREE.EdgesGeometry(unitCylinderGeo, 25);
  const unitSphereGeo = new THREE.SphereGeometry(1, 20, 14);

  const all = new Set<THREE.BufferGeometry>([
    unitBoxGeo,
    unitBoxEdgesGeo,
    unitCylinderGeo,
    unitCylinderEdgesGeo,
    unitSphereGeo,
  ]);

  return {
    unitBoxGeo,
    unitBoxEdgesGeo,
    unitCylinderGeo,
    unitCylinderEdgesGeo,
    unitSphereGeo,
    all,
  };
}

export function disposeSharedUnitGeometries(shared: SharedUnitGeometries): void {
  for (const geo of shared.all) {
    geo.dispose();
  }
}

export interface ContainerThemeHandles {
  floorMaterial: THREE.MeshStandardMaterial;
  frameMaterial: THREE.MeshStandardMaterial;
  wallGlassMaterial: THREE.MeshStandardMaterial;
  bulkheadMaterial: THREE.MeshStandardMaterial;
  doorLeafMaterial: THREE.MeshStandardMaterial;
  doorTrimMaterial: THREE.MeshStandardMaterial;
  rulerLineMaterial: THREE.LineBasicMaterial;
  centerLineMaterial: THREE.LineDashedMaterial;
}

export interface BuiltContainerScene {
  group: THREE.Group;
  themeHandles: ContainerThemeHandles;
}

export function applyContainerTheme(
  handles: ContainerThemeHandles,
  blueprintMode: boolean,
): void {
  const theme: SceneTheme = blueprintMode ? BLUEPRINT_THEME : DARK_STUDIO_THEME;
  handles.floorMaterial.color.set(theme.floorHex);
  handles.frameMaterial.color.set(theme.frameSteelHex);
  handles.wallGlassMaterial.color.set(theme.wallGlassHex);
  handles.wallGlassMaterial.opacity = theme.wallGlassOpacity;
  handles.bulkheadMaterial.color.set(theme.bulkheadHex);
  handles.doorLeafMaterial.color.set(theme.doorLeafHex);
  handles.doorTrimMaterial.color.set(theme.doorTrimHex);
  handles.rulerLineMaterial.color.set(theme.rulerLineHex);
  handles.centerLineMaterial.color.set(theme.centerLineHex);
}

function addBeam(
  parent: THREE.Object3D,
  geo: THREE.BoxGeometry,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
  sx: number,
  sy: number,
  sz: number,
  castShadow = false,
): THREE.Mesh {
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y, z);
  mesh.scale.set(sx, sy, sz);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  mesh.matrixAutoUpdate = false;
  mesh.updateMatrix();
  parent.add(mesh);
  return mesh;
}

/**
 * Builds the complete industrial CAD 3D shell for a container or truck:
 * - Matte deck floor with 1m metric bay ruler lines, centerline, and distance labels
 * - External structural steel frame beams + translucent glass side/roof envelope
 * - Solid highlighted FRONT BULKHEAD plate (X = 0) with corrugations & label
 * - Open hinged REAR DOORS frame (X = L) honoring doorWidthMm/doorHeightMm
 * - Optional amber dashed chimney clearance plane (Y = H - chimneyGapMm)
 * - Diagonal red-striped obstacle no-go zones
 * - Front & rear chassis axle assemblies colored by live utilization / overload status
 * - Glowing 3D Center of Gravity (CoG) sphere, X-ray halo, floor crosshair, and plumb line
 */
export function buildContainerGroup(
  container: ContainerSpec,
  cog: CenterOfGravity | null,
  axleLoad: AxleLoadResult | null,
  hasCargo: boolean,
  blueprintMode: boolean,
  shared: SharedUnitGeometries,
): BuiltContainerScene {
  const group = new THREE.Group();
  group.name = 'container-shell';

  const theme: SceneTheme = blueprintMode ? BLUEPRINT_THEME : DARK_STUDIO_THEME;
  const L = Math.max(0.5, container.lengthMm * MM_TO_M);
  const W = Math.max(0.5, container.widthMm * MM_TO_M);
  const H = Math.max(0.5, container.heightMm * MM_TO_M);
  const doorW = Math.min(W, Math.max(0.3, container.doorWidthMm * MM_TO_M));
  const doorH = Math.min(H, Math.max(0.3, container.doorHeightMm * MM_TO_M));

  // 1. Floor deck slab (top flush at y = 0 so cargo never z-fights with floor)
  const floorThickness = 0.048;
  const floorTex = createFloorDeckTexture('#cbd5e1', '#94a3b8');
  if (floorTex) {
    floorTex.repeat.set(Math.max(1, L / 1.8), Math.max(1, W / 1.2));
  }
  const floorMaterial = new THREE.MeshStandardMaterial({
    color: theme.floorHex,
    ...(floorTex ? { map: floorTex } : {}),
    roughness: 0.86,
    metalness: 0.14,
  });
  const floorMargin = 0.045;
  addBeam(
    group,
    shared.unitBoxGeo,
    floorMaterial,
    L * 0.5,
    -floorThickness * 0.5,
    W * 0.5,
    L + floorMargin * 2,
    floorThickness,
    W + floorMargin * 2,
    false,
  );

  // 2. Floor 1m bay ruler lines, half-meter ticks & longitudinal centerline
  const rulerVerts: number[] = [];
  const rulerY = 0.0025;
  // Perimeter outline of usable interior floor
  rulerVerts.push(
    0, rulerY, 0, L, rulerY, 0,
    L, rulerY, 0, L, rulerY, W,
    L, rulerY, W, 0, rulerY, W,
    0, rulerY, W, 0, rulerY, 0,
  );
  // Every 1m transverse bay line across full width
  const wholeMeters = Math.floor(L + 1e-4);
  for (let m = 1; m <= wholeMeters; m++) {
    if (m >= L - 0.04) continue;
    rulerVerts.push(m, rulerY, 0, m, rulerY, W);
  }
  // Half-meter ticks along right floor rail
  for (let m = 0.5; m < L - 0.05; m += 1) {
    rulerVerts.push(m, rulerY, W - 0.14, m, rulerY, W + 0.04);
  }

  const rulerGeo = new THREE.BufferGeometry();
  rulerGeo.setAttribute('position', new THREE.Float32BufferAttribute(rulerVerts, 3));
  const rulerLineMaterial = new THREE.LineBasicMaterial({
    color: theme.rulerLineHex,
    transparent: true,
    opacity: 0.78,
  });
  const rulerLines = new THREE.LineSegments(rulerGeo, rulerLineMaterial);
  rulerLines.matrixAutoUpdate = false;
  rulerLines.updateMatrix();
  group.add(rulerLines);

  // Longitudinal centerline (z = W/2)
  const centerLineGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(0, rulerY + 0.001, W * 0.5),
    new THREE.Vector3(L, rulerY + 0.001, W * 0.5),
  ]);
  const centerLineMaterial = new THREE.LineDashedMaterial({
    color: theme.centerLineHex,
    dashSize: 0.25,
    gapSize: 0.18,
    transparent: true,
    opacity: 0.72,
  });
  const centerLine = new THREE.Line(centerLineGeo, centerLineMaterial);
  centerLine.computeLineDistances();
  centerLine.matrixAutoUpdate = false;
  centerLine.updateMatrix();
  group.add(centerLine);

  // Metric bay distance sprite labels along right exterior rail (never overlapping cargo)
  const labelStepM = L <= 7.2 ? 1 : 2;
  const labelBadgeStyle = {
    background: 'rgba(15, 23, 42, 0.88)',
    textColor: '#e2e8f0',
    borderColor: 'rgba(148, 163, 184, 0.55)',
    fontSizePx: 28,
    paddingX: 16,
    paddingY: 8,
  };
  const labelHeightM = Math.max(0.16, Math.min(0.24, W * 0.1));
  for (let m = 0; m <= wholeMeters; m += labelStepM) {
    const sprite = createLabelSprite(`${m}m`, labelBadgeStyle, labelHeightM);
    if (sprite) {
      sprite.position.set(m, 0.07, W + 0.26);
      group.add(sprite);
    }
  }
  if (L - Math.floor(L / labelStepM) * labelStepM > 0.6) {
    const endSprite = createLabelSprite(`${L.toFixed(1)}m`, labelBadgeStyle, labelHeightM);
    if (endSprite) {
      endSprite.position.set(L, 0.07, W + 0.26);
      group.add(endSprite);
    }
  }

  // 3. External steel frame beams (strictly outside [0..L, 0..H, 0..W])
  const t = 0.045;
  const frameMaterial = new THREE.MeshStandardMaterial({
    color: theme.frameSteelHex,
    roughness: 0.44,
    metalness: 0.58,
  });

  // 4 corner vertical posts
  const postH = H + t + floorThickness;
  const postY = (H + t - floorThickness) * 0.5;
  addBeam(group, shared.unitBoxGeo, frameMaterial, -t * 0.5, postY, -t * 0.5, t, postH, t);
  addBeam(group, shared.unitBoxGeo, frameMaterial, -t * 0.5, postY, W + t * 0.5, t, postH, t);
  addBeam(group, shared.unitBoxGeo, frameMaterial, L + t * 0.5, postY, -t * 0.5, t, postH, t);
  addBeam(group, shared.unitBoxGeo, frameMaterial, L + t * 0.5, postY, W + t * 0.5, t, postH, t);

  // 4 longitudinal top & bottom side rails
  const railLen = L + t * 2;
  addBeam(group, shared.unitBoxGeo, frameMaterial, L * 0.5, H + t * 0.5, -t * 0.5, railLen, t, t);
  addBeam(group, shared.unitBoxGeo, frameMaterial, L * 0.5, H + t * 0.5, W + t * 0.5, railLen, t, t);
  addBeam(group, shared.unitBoxGeo, frameMaterial, L * 0.5, -floorThickness * 0.5, -t * 0.5, railLen, floorThickness, t);
  addBeam(group, shared.unitBoxGeo, frameMaterial, L * 0.5, -floorThickness * 0.5, W + t * 0.5, railLen, floorThickness, t);

  // Transverse roof crossbars at bulkhead, rear, and intermediate roof bows
  addBeam(group, shared.unitBoxGeo, frameMaterial, -t * 0.5, H + t * 0.5, W * 0.5, t, t, W + t * 2);
  addBeam(group, shared.unitBoxGeo, frameMaterial, L + t * 0.5, H + t * 0.5, W * 0.5, t, t, W + t * 2);

  const bowStep = Math.max(2.0, L / Math.max(2, Math.round(L / 2.4)));
  for (let bx = bowStep; bx < L - 0.8; bx += bowStep) {
    // Roof bow (thin) + back-wall structural rib (z = -t*0.5) so front-right side stays completely open to view
    addBeam(group, shared.unitBoxGeo, frameMaterial, bx, H + t * 0.5, W * 0.5, t * 0.55, t * 0.65, W);
    addBeam(group, shared.unitBoxGeo, frameMaterial, bx, H * 0.5, -t * 0.5, t * 0.55, H, t * 0.65);
  }

  // 4. Translucent side & roof glass envelope
  const wallGlassMaterial = new THREE.MeshStandardMaterial({
    color: theme.wallGlassHex,
    roughness: 0.25,
    metalness: 0.1,
    transparent: true,
    opacity: theme.wallGlassOpacity,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const leftWallGeo = new THREE.PlaneGeometry(L, H);
  const leftWall = new THREE.Mesh(leftWallGeo, wallGlassMaterial);
  leftWall.position.set(L * 0.5, H * 0.5, -0.004);
  leftWall.renderOrder = 1;
  leftWall.matrixAutoUpdate = false;
  leftWall.updateMatrix();
  group.add(leftWall);

  const rightWallGeo = new THREE.PlaneGeometry(L, H);
  const rightWall = new THREE.Mesh(rightWallGeo, wallGlassMaterial);
  rightWall.position.set(L * 0.5, H * 0.5, W + 0.004);
  rightWall.renderOrder = 1;
  rightWall.matrixAutoUpdate = false;
  rightWall.updateMatrix();
  group.add(rightWall);

  const roofGeo = new THREE.PlaneGeometry(L, W);
  const roof = new THREE.Mesh(roofGeo, wallGlassMaterial);
  roof.rotation.x = Math.PI * 0.5;
  roof.position.set(L * 0.5, H + 0.004, W * 0.5);
  roof.renderOrder = 1;
  roof.matrixAutoUpdate = false;
  roof.updateMatrix();
  group.add(roof);

  // 5. Highlighted FRONT BULKHEAD plate (X = 0, built strictly in X <= 0)
  const bulkheadMaterial = new THREE.MeshStandardMaterial({
    color: theme.bulkheadHex,
    roughness: 0.55,
    metalness: 0.42,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  });
  const bulkheadThickness = 0.036;
  const bulkheadMesh = addBeam(
    group,
    shared.unitBoxGeo,
    bulkheadMaterial,
    -bulkheadThickness * 0.5 - 0.002,
    H * 0.5,
    W * 0.5,
    bulkheadThickness,
    H,
    W,
    true,
  );
  const bulkheadOutline = new THREE.LineSegments(
    shared.unitBoxEdgesGeo,
    new THREE.LineBasicMaterial({ color: '#0ea5e9', transparent: true, opacity: 0.55 }),
  );
  bulkheadOutline.position.copy(bulkheadMesh.position);
  bulkheadOutline.scale.copy(bulkheadMesh.scale);
  bulkheadOutline.matrixAutoUpdate = false;
  bulkheadOutline.updateMatrix();
  group.add(bulkheadOutline);

  // Exterior corrugated vertical ribs on bulkhead (-X face)
  const ribCount = Math.max(3, Math.floor(W / 0.45));
  for (let i = 1; i < ribCount; i++) {
    const rz = (i / ribCount) * W;
    addBeam(group, shared.unitBoxGeo, frameMaterial, -bulkheadThickness - 0.014, H * 0.5, rz, 0.024, H * 0.94, 0.055);
  }

  // Crisp FRONT BULKHEAD callout badge above bulkhead header
  const bulkheadSprite = createLabelSprite(
    'FRONT BULKHEAD (X=0)',
    {
      background: 'rgba(15, 23, 42, 0.92)',
      textColor: '#f8fafc',
      borderColor: '#38bdf8',
      accentColor: '#0284c7',
      fontSizePx: 30,
      paddingX: 22,
      paddingY: 10,
    },
    Math.max(0.24, Math.min(0.36, W * 0.14)),
  );
  if (bulkheadSprite) {
    bulkheadSprite.position.set(0, H + 0.28, W * 0.5);
    group.add(bulkheadSprite);
  }

  // 6. Open hinged REAR DOORS frame (X = L, honoring doorWidthMm & doorHeightMm)
  const doorTrimMaterial = new THREE.MeshStandardMaterial({
    color: theme.doorTrimHex,
    roughness: 0.42,
    metalness: 0.62,
  });
  const doorLeafMaterial = new THREE.MeshStandardMaterial({
    color: theme.doorLeafHex,
    roughness: 0.52,
    metalness: 0.46,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  });
  const doorEdgeMat = new THREE.LineBasicMaterial({
    color: '#0f172a',
    transparent: true,
    opacity: 0.55,
  });

  // Door opening header / side jambs if door opening is smaller than internal envelope
  const headerGap = H - doorH;
  if (headerGap > 0.005) {
    addBeam(
      group,
      shared.unitBoxGeo,
      doorTrimMaterial,
      L + 0.018,
      doorH + headerGap * 0.5,
      W * 0.5,
      0.036,
      headerGap,
      W,
    );
  }
  const jambGap = (W - doorW) * 0.5;
  if (jambGap > 0.004) {
    addBeam(group, shared.unitBoxGeo, doorTrimMaterial, L + 0.018, doorH * 0.5, jambGap * 0.5, 0.036, doorH, jambGap);
    addBeam(group, shared.unitBoxGeo, doorTrimMaterial, L + 0.018, doorH * 0.5, W - jambGap * 0.5, 0.036, doorH, jambGap);
  }

  // Two open hinged rear door leaves swung outward ~125° (strictly outside X >= L)
  const leafW = doorW * 0.495;
  const leafT = 0.034;
  const openAngle = THREE.MathUtils.degToRad(125);

  const buildDoorLeaf = (hingeZ: number, dirSign: 1 | -1, name: string): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.name = name;
    pivot.position.set(L + t * 0.6, doorH * 0.5, hingeZ);
    // At angle 0, leaf extends from hinge inward toward container center along -dirSign*Z.
    // Right-handed +Y rotation sends (0, 0, v_z) -> (v_z*sin(a), 0, v_z*cos(a)), so
    // a = -dirSign * openAngle guarantees x' = +leafW/2 * sin(openAngle) > 0 (outward +X)
    // and z' swings wide outside the doorway (left door to -Z, right door to +Z).
    pivot.rotation.y = -dirSign * openAngle;

    const leafMesh = new THREE.Mesh(shared.unitBoxGeo, doorLeafMaterial);
    leafMesh.scale.set(leafT, doorH * 0.985, leafW);
    leafMesh.position.set(0, 0, -dirSign * leafW * 0.5);
    leafMesh.castShadow = true;
    leafMesh.receiveShadow = true;
    pivot.add(leafMesh);

    const leafEdges = new THREE.LineSegments(shared.unitBoxEdgesGeo, doorEdgeMat);
    leafEdges.scale.copy(leafMesh.scale);
    leafEdges.position.copy(leafMesh.position);
    pivot.add(leafEdges);

    // Vertical stainless lock rod on exterior face of door leaf
    const rod = new THREE.Mesh(shared.unitCylinderGeo, doorTrimMaterial);
    rod.scale.set(0.022, doorH * 0.92, 0.022);
    rod.position.set(leafT * 0.65, 0, -dirSign * leafW * 0.72);
    pivot.add(rod);

    return pivot;
  };

  group.add(buildDoorLeaf(jambGap, -1, 'rear-door-left'));      // Left door leaf (hinge at z ≈ 0, swings to +X/-Z)
  group.add(buildDoorLeaf(W - jambGap, 1, 'rear-door-right'));  // Right door leaf (hinge at z ≈ W, swings to +X/+Z)

  const doorSprite = createLabelSprite(
    'REAR DOORS',
    {
      background: 'rgba(15, 23, 42, 0.92)',
      textColor: '#f8fafc',
      borderColor: '#f59e0b',
      accentColor: '#d97706',
      fontSizePx: 30,
      paddingX: 22,
      paddingY: 10,
    },
    Math.max(0.24, Math.min(0.36, W * 0.14)),
  );
  if (doorSprite) {
    doorSprite.position.set(L + 0.08, H + 0.28, W * 0.5);
    group.add(doorSprite);
  }

  // 7. Chimney / Top Ventilation Clearance Plane (chimneyGapMm > 0)
  if (container.chimneyGapMm > 0) {
    const clearY = (container.heightMm - container.chimneyGapMm) * MM_TO_M;
    if (clearY > 0.02 && clearY < H - 0.002) {
      const chimneyPlaneGeo = new THREE.PlaneGeometry(L, W);
      const chimneyPlaneMat = new THREE.MeshBasicMaterial({
        color: CHIMNEY_AMBER_HEX,
        transparent: true,
        opacity: 0.13,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const chimneyPlane = new THREE.Mesh(chimneyPlaneGeo, chimneyPlaneMat);
      chimneyPlane.rotation.x = -Math.PI * 0.5;
      chimneyPlane.position.set(L * 0.5, clearY, W * 0.5);
      chimneyPlane.renderOrder = 3;
      group.add(chimneyPlane);

      const perimeterPts = [
        new THREE.Vector3(0, clearY, 0),
        new THREE.Vector3(L, clearY, 0),
        new THREE.Vector3(L, clearY, W),
        new THREE.Vector3(0, clearY, W),
        new THREE.Vector3(0, clearY, 0),
      ];
      const chimneyBorderGeo = new THREE.BufferGeometry().setFromPoints(perimeterPts);
      const chimneyDashMat = new THREE.LineDashedMaterial({
        color: CHIMNEY_AMBER_HEX,
        dashSize: 0.24,
        gapSize: 0.14,
      });
      const chimneyBorder = new THREE.Line(chimneyBorderGeo, chimneyDashMat);
      chimneyBorder.computeLineDistances();
      group.add(chimneyBorder);

      // Subtle dashed cross-diagonals across chimney ceiling plane
      const diagGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, clearY, 0),
        new THREE.Vector3(L, clearY, W),
        new THREE.Vector3(0, clearY, W),
        new THREE.Vector3(L, clearY, 0),
      ]);
      const diagMat = new THREE.LineDashedMaterial({
        color: CHIMNEY_AMBER_HEX,
        dashSize: 0.3,
        gapSize: 0.25,
        transparent: true,
        opacity: 0.55,
      });
      const diagLines = new THREE.LineSegments(diagGeo, diagMat);
      diagLines.computeLineDistances();
      group.add(diagLines);

      const chimneyLabel = createLabelSprite(
        `CHIMNEY GAP -${Math.round(container.chimneyGapMm)}mm`,
        {
          background: 'rgba(15, 23, 42, 0.92)',
          textColor: '#fde68a',
          borderColor: '#f59e0b',
          accentColor: '#f59e0b',
          fontSizePx: 26,
          paddingX: 18,
          paddingY: 8,
        },
        Math.max(0.2, Math.min(0.28, W * 0.11)),
      );
      if (chimneyLabel) {
        // Keep the badge off the CoG plumb line: park it toward whichever end is farther from the CoG.
        const cogXm = cog && Number.isFinite(cog.xMm) ? cog.xMm * MM_TO_M : L * 0.5;
        const chimneyX = cogXm <= L * 0.5 ? L * 0.8 : L * 0.2;
        chimneyLabel.position.set(chimneyX, clearY + 0.04, W + 0.3);
        group.add(chimneyLabel);
      }
    }
  }

  // 8. Red-Striped Obstacle No-Go Boxes
  if (container.obstacles.length > 0) {
    const hazardTex = createHazardStripeTexture();
    const obstacleMat = new THREE.MeshStandardMaterial({
      color: hazardTex ? '#ffffff' : '#dc2626',
      ...(hazardTex ? { map: hazardTex } : {}),
      roughness: 0.65,
      metalness: 0.12,
      transparent: true,
      opacity: 0.9,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
    });
    const obstacleEdgeMat = new THREE.LineBasicMaterial({ color: '#ef4444' });

    for (const obs of container.obstacles) {
      const c = placedItemCenterMeters(obs);
      const s = placedItemExtentsMeters(obs);

      const obsMesh = new THREE.Mesh(shared.unitBoxGeo, obstacleMat);
      obsMesh.position.set(c.x, c.y, c.z);
      obsMesh.scale.set(s.x, s.y, s.z);
      obsMesh.castShadow = true;
      obsMesh.receiveShadow = true;
      group.add(obsMesh);

      const obsEdges = new THREE.LineSegments(shared.unitBoxEdgesGeo, obstacleEdgeMat);
      obsEdges.position.set(c.x, c.y, c.z);
      obsEdges.scale.set(s.x, s.y, s.z);
      group.add(obsEdges);

      if (obs.label) {
        const obsLabel = createLabelSprite(
          obs.label.toUpperCase().slice(0, 22),
          {
            background: 'rgba(127, 29, 29, 0.92)',
            textColor: '#fecaca',
            borderColor: '#ef4444',
            fontSizePx: 24,
            paddingX: 14,
            paddingY: 7,
          },
          0.18,
        );
        if (obsLabel) {
          obsLabel.position.set(c.x, c.y + s.y * 0.5 + 0.14, c.z);
          group.add(obsLabel);
        }
      }
    }
  }

  // 9. Front & Rear Axle Markers Underneath Chassis (colored by axle status / utilization)
  const frontX = container.axleSpec.frontAxleXMm * MM_TO_M;
  const rearX = container.axleSpec.rearAxleXMm * MM_TO_M;
  const wheelR = Math.max(0.11, Math.min(0.18, H * 0.08));
  const axleY = -floorThickness - wheelR - 0.03;

  const frontPct = axleLoad?.frontUtilizationPct ?? 0;
  const rearPct = axleLoad?.rearUtilizationPct ?? 0;
  const frontHex = resolveAxleColorHex(frontPct, axleLoad?.frontOverloaded ?? false);
  const rearHex = resolveAxleColorHex(rearPct, axleLoad?.rearOverloaded ?? false);

  const wheelTireMat = new THREE.MeshStandardMaterial({
    color: '#1e293b',
    roughness: 0.88,
    metalness: 0.08,
  });

  const buildAxleMarker = (xPos: number, labelPrefix: string, pct: number, statusHex: string): void => {
    const axleColorMat = new THREE.MeshStandardMaterial({
      color: statusHex,
      emissive: statusHex,
      emissiveIntensity: 0.28,
      roughness: 0.4,
      metalness: 0.35,
    });

    // Main horizontal axle beam along Z
    const beam = new THREE.Mesh(shared.unitCylinderGeo, axleColorMat);
    beam.rotation.x = Math.PI * 0.5;
    beam.position.set(xPos, axleY, W * 0.5);
    beam.scale.set(0.08, W + 0.32, 0.08);
    group.add(beam);

    // Two vertical suspension struts connecting axle to container floor
    const strutH = Math.abs(axleY) - floorThickness;
    const strutY = -floorThickness - strutH * 0.5;
    for (const frac of [0.22, 0.78]) {
      const strut = new THREE.Mesh(shared.unitBoxGeo, axleColorMat);
      strut.position.set(xPos, strutY, W * frac);
      strut.scale.set(0.07, strutH, 0.07);
      group.add(strut);
    }

    // Left & right wheel assemblies with status-colored hub caps
    const wheelWidth = 0.11;
    for (const wz of [-0.14, W + 0.14]) {
      const wheel = new THREE.Mesh(shared.unitCylinderGeo, wheelTireMat);
      wheel.rotation.x = Math.PI * 0.5;
      wheel.position.set(xPos, axleY, wz);
      wheel.scale.set(wheelR * 2, wheelWidth, wheelR * 2);
      group.add(wheel);

      const hub = new THREE.Mesh(shared.unitCylinderGeo, axleColorMat);
      hub.rotation.x = Math.PI * 0.5;
      hub.position.set(xPos, axleY, wz);
      hub.scale.set(wheelR * 0.95, wheelWidth + 0.012, wheelR * 0.95);
      group.add(hub);
    }

    // Crisp axle telemetry badge on right side
    const pctText = axleLoad ? ` ${Math.round(pct)}%` : '';
    const axleSprite = createLabelSprite(
      `${labelPrefix}${pctText}`,
      {
        background: 'rgba(15, 23, 42, 0.92)',
        textColor: '#f8fafc',
        borderColor: statusHex,
        accentColor: statusHex,
        fontSizePx: 26,
        paddingX: 18,
        paddingY: 8,
      },
      Math.max(0.2, Math.min(0.28, W * 0.11)),
    );
    if (axleSprite) {
      axleSprite.position.set(xPos, axleY, W + 0.62);
      group.add(axleSprite);
    }
  };

  buildAxleMarker(frontX, 'FRONT AXLE', frontPct, frontHex);
  buildAxleMarker(rearX, 'REAR AXLE', rearPct, rearHex);

  // 10. Glowing 3D Center of Gravity (CoG) Marker + Vertical Plumb Line + Floor Bullseye
  if (cog && hasCargo && Number.isFinite(cog.xMm) && Number.isFinite(cog.yMm) && Number.isFinite(cog.zMm)) {
    const cogX = cog.xMm * MM_TO_M;
    const cogY = cog.yMm * MM_TO_M;
    const cogZ = cog.zMm * MM_TO_M;

    const cogHex =
      axleLoad?.status === 'overloaded'
        ? COG_OVERLOAD_HEX
        : !cog.isBalanced || axleLoad?.status === 'warning'
          ? COG_WARNING_HEX
          : COG_BALANCED_HEX;

    const sphereR = Math.max(0.055, Math.min(0.095, Math.min(W, H) * 0.042));

    // Glowing solid CoG core
    const cogCoreMat = new THREE.MeshStandardMaterial({
      color: cogHex,
      emissive: cogHex,
      emissiveIntensity: 1.35,
      roughness: 0.2,
      metalness: 0.1,
    });
    const cogCore = new THREE.Mesh(shared.unitSphereGeo, cogCoreMat);
    cogCore.position.set(cogX, cogY, cogZ);
    cogCore.scale.setScalar(sphereR);
    group.add(cogCore);

    // Translucent X-ray halo visible even through dense cargo stacks
    const cogHaloMat = new THREE.MeshBasicMaterial({
      color: cogHex,
      transparent: true,
      opacity: 0.42,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });
    const cogHalo = new THREE.Mesh(shared.unitSphereGeo, cogHaloMat);
    cogHalo.position.set(cogX, cogY, cogZ);
    cogHalo.scale.setScalar(sphereR * 1.55);
    cogHalo.renderOrder = 25;
    group.add(cogHalo);

    // Vertical plumb line down to container floor + upward leader to roof CoG badge
    const plumbGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(cogX, 0.005, cogZ),
      new THREE.Vector3(cogX, H + 0.22, cogZ),
    ]);
    const plumbMat = new THREE.LineDashedMaterial({
      color: cogHex,
      dashSize: 0.14,
      gapSize: 0.09,
      transparent: true,
      opacity: 0.85,
      depthTest: false,
    });
    const plumbLine = new THREE.Line(plumbGeo, plumbMat);
    plumbLine.computeLineDistances();
    plumbLine.renderOrder = 24;
    group.add(plumbLine);

    // Floor target crosshair at (cogX, 0.006, cogZ)
    const crossR = Math.max(0.14, Math.min(0.24, W * 0.1));
    const crossVerts = [
      cogX - crossR, 0.006, cogZ, cogX + crossR, 0.006, cogZ,
      cogX, 0.006, cogZ - crossR, cogX, 0.006, cogZ + crossR,
    ];
    const crossGeo = new THREE.BufferGeometry();
    crossGeo.setAttribute('position', new THREE.Float32BufferAttribute(crossVerts, 3));
    const crossMat = new THREE.LineBasicMaterial({
      color: cogHex,
      transparent: true,
      opacity: 0.9,
      depthTest: false,
    });
    const crossLines = new THREE.LineSegments(crossGeo, crossMat);
    crossLines.renderOrder = 24;
    group.add(crossLines);

    const cogBadge = createLabelSprite(
      `CoG ${cog.longitudinalPct.toFixed(0)}%`,
      {
        background: 'rgba(15, 23, 42, 0.94)',
        textColor: '#f8fafc',
        borderColor: cogHex,
        accentColor: cogHex,
        fontSizePx: 26,
        paddingX: 16,
        paddingY: 8,
      },
      Math.max(0.2, Math.min(0.28, W * 0.11)),
    );
    if (cogBadge) {
      cogBadge.position.set(cogX, H + 0.34, cogZ);
      cogBadge.renderOrder = 26;
      group.add(cogBadge);
    }
  }

  return {
    group,
    themeHandles: {
      floorMaterial,
      frameMaterial,
      wallGlassMaterial,
      bulkheadMaterial,
      doorLeafMaterial,
      doorTrimMaterial,
      rulerLineMaterial,
      centerLineMaterial,
    },
  };
}

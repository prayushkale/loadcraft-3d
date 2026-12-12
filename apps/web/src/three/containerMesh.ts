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
  DAYLIGHT_BAY_THEME,
  type SceneTheme,
} from './palette';
import {
  createCorrugatedWallTexture,
  createFloorDeckTexture,
  createHazardStripeTexture,
  createLabelSprite,
} from './sceneUtils';
import type { Vehicle3DProfile } from './vehicleCatalog3d';

export type ContainerBodyStyle = 'cutaway' | 'wireframe';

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
  cutawayWallMaterial: THREE.MeshStandardMaterial;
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

function resolveTheme(blueprintMode: boolean, daylightMode: boolean): SceneTheme {
  if (blueprintMode) return BLUEPRINT_THEME;
  return daylightMode ? DAYLIGHT_BAY_THEME : DARK_STUDIO_THEME;
}

export function applyContainerTheme(
  handles: ContainerThemeHandles,
  blueprintMode: boolean,
  daylightMode = true,
): void {
  const theme = resolveTheme(blueprintMode, daylightMode);
  handles.floorMaterial.color.set(theme.floorHex);
  handles.frameMaterial.color.set(theme.frameSteelHex);
  handles.wallGlassMaterial.color.set(theme.wallGlassHex);
  handles.wallGlassMaterial.opacity = theme.wallGlassOpacity;
  handles.cutawayWallMaterial.color.set(blueprintMode || daylightMode ? '#e5eaf0' : '#475569');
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
 * Builds the millimeter-accurate cargo body shell (X = 0..L, Y = 0..H, Z = 0..W):
 * - Ribbed/hardwood floor deck slab with 1m metric bay lines & centerline
 * - EasyCargo-style solid corrugated far wall (Z = 0) and front bulkhead (X = 0) in 'cutaway' mode,
 *   keeping the near side (+Z) and roof open for crystal-clear cargo inspection
 * - ISO corner castings & Reefer condenser unit when applicable
 * - Hinged rear doors honoring doorWidthMm/doorHeightMm
 * - Optional amber chimney ventilation plane & diagonal red-striped obstacles
 * - Glowing 3D Center of Gravity (CoG) sphere, floor bullseye, and unobtrusive badge
 */
export function buildContainerGroup(
  container: ContainerSpec,
  cog: CenterOfGravity | null,
  axleLoad: AxleLoadResult | null,
  hasCargo: boolean,
  blueprintMode: boolean,
  shared: SharedUnitGeometries,
  opts?: {
    daylightMode?: boolean;
    bodyStyle?: ContainerBodyStyle;
    profile?: Vehicle3DProfile;
    showCogBadge?: boolean;
  },
): BuiltContainerScene {
  const group = new THREE.Group();
  group.name = 'container-shell';

  const daylightMode = opts?.daylightMode ?? true;
  const bodyStyle: ContainerBodyStyle = opts?.bodyStyle ?? 'cutaway';
  const profile = opts?.profile;
  const showCogBadge = opts?.showCogBadge ?? true;
  const theme = resolveTheme(blueprintMode, daylightMode);

  const L = Math.max(0.5, container.lengthMm * MM_TO_M);
  const W = Math.max(0.5, container.widthMm * MM_TO_M);
  const H = Math.max(0.5, container.heightMm * MM_TO_M);
  const doorW = Math.min(W, Math.max(0.3, container.doorWidthMm * MM_TO_M));
  const doorH = Math.min(H, Math.max(0.3, container.doorHeightMm * MM_TO_M));

  // 1. Floor deck slab (top flush at y = 0 so cargo never z-fights with floor)
  const floorThickness = 0.055;
  const floorTex = createFloorDeckTexture('#cbd5e1', '#94a3b8');
  if (floorTex) {
    floorTex.repeat.set(Math.max(1, L / 1.8), Math.max(1, W / 1.2));
  }
  const floorMaterial = new THREE.MeshStandardMaterial({
    color: theme.floorHex,
    ...(floorTex ? { map: floorTex } : {}),
    roughness: 0.84,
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
    true,
  );

  // 2. Floor 1m bay ruler lines, half-meter ticks & longitudinal centerline
  const rulerVerts: number[] = [];
  const rulerY = 0.0025;
  rulerVerts.push(
    0, rulerY, 0, L, rulerY, 0,
    L, rulerY, 0, L, rulerY, W,
    L, rulerY, W, 0, rulerY, W,
    0, rulerY, W, 0, rulerY, 0,
  );
  const wholeMeters = Math.floor(L + 1e-4);
  for (let m = 1; m <= wholeMeters; m++) {
    if (m >= L - 0.04) continue;
    rulerVerts.push(m, rulerY, 0, m, rulerY, W);
  }
  for (let m = 0.5; m < L - 0.05; m += 1) {
    rulerVerts.push(m, rulerY, W - 0.14, m, rulerY, W + 0.04);
  }

  const rulerGeo = new THREE.BufferGeometry();
  rulerGeo.setAttribute('position', new THREE.Float32BufferAttribute(rulerVerts, 3));
  const rulerLineMaterial = new THREE.LineBasicMaterial({
    color: theme.rulerLineHex,
    transparent: true,
    opacity: 0.65,
  });
  const rulerLines = new THREE.LineSegments(rulerGeo, rulerLineMaterial);
  rulerLines.matrixAutoUpdate = false;
  rulerLines.updateMatrix();
  group.add(rulerLines);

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

  // 3. External steel frame beams (strictly outside [0..L, 0..H, 0..W])
  const t = 0.048;
  const frameMaterial = new THREE.MeshStandardMaterial({
    color: theme.frameSteelHex,
    roughness: 0.42,
    metalness: 0.58,
  });

  const postH = H + t + floorThickness;
  const postY = (H + t - floorThickness) * 0.5;
  addBeam(group, shared.unitBoxGeo, frameMaterial, -t * 0.5, postY, -t * 0.5, t, postH, t, true);
  addBeam(group, shared.unitBoxGeo, frameMaterial, -t * 0.5, postY, W + t * 0.5, t, postH, t, true);
  addBeam(group, shared.unitBoxGeo, frameMaterial, L + t * 0.5, postY, -t * 0.5, t, postH, t, true);
  addBeam(group, shared.unitBoxGeo, frameMaterial, L + t * 0.5, postY, W + t * 0.5, t, postH, t, true);

  const railLen = L + t * 2;
  addBeam(group, shared.unitBoxGeo, frameMaterial, L * 0.5, H + t * 0.5, -t * 0.5, railLen, t, t, true);
  addBeam(group, shared.unitBoxGeo, frameMaterial, L * 0.5, H + t * 0.5, W + t * 0.5, railLen, t * 0.65, t * 0.65, false);
  addBeam(group, shared.unitBoxGeo, frameMaterial, L * 0.5, -floorThickness * 0.5, -t * 0.5, railLen, floorThickness, t, true);
  addBeam(group, shared.unitBoxGeo, frameMaterial, L * 0.5, -floorThickness * 0.5, W + t * 0.5, railLen, floorThickness, t, true);

  // Transverse roof crossbars at bulkhead and rear
  addBeam(group, shared.unitBoxGeo, frameMaterial, -t * 0.5, H + t * 0.5, W * 0.5, t, t, W + t * 2, true);
  addBeam(group, shared.unitBoxGeo, frameMaterial, L + t * 0.5, H + t * 0.5, W * 0.5, t, t, W + t * 2, true);

  // ISO container corner twistlock castings
  if (profile?.bodyStyle === 'corrugated_iso' || profile?.bodyStyle === 'reefer_iso') {
    const castMat = new THREE.MeshStandardMaterial({
      color: '#334155',
      roughness: 0.45,
      metalness: 0.68,
    });
    const cs = 0.14;
    for (const cx of [-t * 0.4, L + t * 0.4]) {
      for (const cy of [-floorThickness * 0.5, H + t * 0.4]) {
        for (const cz of [-t * 0.4, W + t * 0.4]) {
          addBeam(group, shared.unitBoxGeo, castMat, cx, cy, cz, cs, cs, cs, false);
        }
      }
    }
  }

  // 4. Cutaway Corrugated Far Wall (Z = 0) & Subtle Wireframe Near Envelope
  const corrTex = createCorrugatedWallTexture('#e2e8f0', '#f8fafc', '#94a3b8');
  if (corrTex) {
    corrTex.repeat.set(Math.max(2, Math.round(L / 1.15)), 1);
  }
  const cutawayWallMaterial = new THREE.MeshStandardMaterial({
    color: blueprintMode || daylightMode ? '#e5eaf0' : '#475569',
    ...(corrTex ? { map: corrTex } : {}),
    roughness: 0.52,
    metalness: 0.36,
    side: THREE.DoubleSide,
  });

  const wallGlassMaterial = new THREE.MeshStandardMaterial({
    color: theme.wallGlassHex,
    roughness: 0.25,
    metalness: 0.1,
    transparent: true,
    opacity: theme.wallGlassOpacity,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const isPickup = profile?.bodyStyle === 'pickup_bed';
  const farWallH = isPickup ? Math.min(H, 0.55) : H;

  if (bodyStyle === 'cutaway') {
    // Solid corrugated far side wall (Z = -0.018, strictly outside cargo Z >= 0) — EasyCargo cutaway look!
    const backWall = addBeam(
      group,
      shared.unitBoxGeo,
      cutawayWallMaterial,
      L * 0.5,
      farWallH * 0.5,
      -0.018,
      L,
      farWallH,
      0.028,
      true,
    );
    backWall.receiveShadow = true;

    // On pickup beds, add a low side rail on the near (+Z) side too
    if (isPickup) {
      addBeam(
        group,
        shared.unitBoxGeo,
        cutawayWallMaterial,
        L * 0.5,
        0.22,
        W + 0.018,
        L,
        0.44,
        0.024,
        true,
      );
    }
  } else {
    // Translucent wireframe envelope mode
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
  }

  // 5. Front Bulkhead Wall (X = 0, strictly in X <= 0)
  const bulkheadTex = createCorrugatedWallTexture('#dce3ec', '#f1f5f9', '#94a3b8');
  if (bulkheadTex) {
    bulkheadTex.repeat.set(Math.max(1, Math.round(W / 0.9)), 1);
  }
  const bulkheadMaterial = new THREE.MeshStandardMaterial({
    color: theme.bulkheadHex,
    ...(bulkheadTex ? { map: bulkheadTex } : {}),
    roughness: 0.5,
    metalness: 0.38,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  });
  const bulkheadThickness = 0.04;
  addBeam(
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

  // Reefer front cooling condenser unit mounted on exterior nose (-X) for refrigerated containers
  if (profile?.bodyStyle === 'reefer_iso') {
    const unitMat = new THREE.MeshStandardMaterial({
      color: '#f8fafc',
      roughness: 0.4,
      metalness: 0.25,
    });
    const grilleMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.7,
      metalness: 0.4,
    });
    addBeam(group, shared.unitBoxGeo, unitMat, -0.22, H * 0.62, W * 0.5, 0.34, H * 0.58, W * 0.78, true);
    addBeam(group, shared.unitBoxGeo, grilleMat, -0.4, H * 0.68, W * 0.5, 0.03, H * 0.34, W * 0.56, false);
  }

  // 6. Open Hinged Rear Doors Frame (X = L, honoring doorWidthMm & doorHeightMm)
  const doorTrimMaterial = new THREE.MeshStandardMaterial({
    color: theme.doorTrimHex,
    roughness: 0.42,
    metalness: 0.62,
  });
  const doorLeafMaterial = new THREE.MeshStandardMaterial({
    color: theme.doorLeafHex,
    roughness: 0.48,
    metalness: 0.42,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  });
  const doorEdgeMat = new THREE.LineBasicMaterial({
    color: '#0f172a',
    transparent: true,
    opacity: 0.45,
  });

  const headerGap = H - doorH;
  if (headerGap > 0.005) {
    addBeam(group, shared.unitBoxGeo, doorTrimMaterial, L + 0.02, doorH + headerGap * 0.5, W * 0.5, 0.04, headerGap, W);
  }
  const jambGap = (W - doorW) * 0.5;
  if (jambGap > 0.004) {
    addBeam(group, shared.unitBoxGeo, doorTrimMaterial, L + 0.02, doorH * 0.5, jambGap * 0.5, 0.04, doorH, jambGap);
    addBeam(group, shared.unitBoxGeo, doorTrimMaterial, L + 0.02, doorH * 0.5, W - jambGap * 0.5, 0.04, doorH, jambGap);
  }

  const leafW = doorW * 0.495;
  const leafT = 0.036;
  const openAngle = THREE.MathUtils.degToRad(132);

  if (!isPickup) {
    const buildDoorLeaf = (hingeZ: number, dirSign: 1 | -1, name: string): THREE.Group => {
      const pivot = new THREE.Group();
      pivot.name = name;
      pivot.position.set(L + t * 0.6, doorH * 0.5, hingeZ);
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

      const rod = new THREE.Mesh(shared.unitCylinderGeo, doorTrimMaterial);
      rod.scale.set(0.022, doorH * 0.92, 0.022);
      rod.position.set(leafT * 0.65, 0, -dirSign * leafW * 0.72);
      pivot.add(rod);

      return pivot;
    };

    group.add(buildDoorLeaf(jambGap, -1, 'rear-door-left'));
    group.add(buildDoorLeaf(W - jambGap, 1, 'rear-door-right'));
  }

  // 7. Chimney / Top Ventilation Clearance Plane (chimneyGapMm > 0)
  if (container.chimneyGapMm > 0) {
    const clearY = (container.heightMm - container.chimneyGapMm) * MM_TO_M;
    if (clearY > 0.02 && clearY < H - 0.002) {
      const chimneyPlaneGeo = new THREE.PlaneGeometry(L, W);
      const chimneyPlaneMat = new THREE.MeshBasicMaterial({
        color: CHIMNEY_AMBER_HEX,
        transparent: true,
        opacity: 0.14,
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

      const chimneyLabel = createLabelSprite(
        `CHIMNEY -${Math.round(container.chimneyGapMm)}mm`,
        {
          background: 'rgba(17, 22, 28, 0.92)',
          textColor: '#fde68a',
          borderColor: '#f59e0b',
          accentColor: '#f59e0b',
          fontSizePx: 24,
          paddingX: 16,
          paddingY: 7,
        },
        Math.max(0.18, Math.min(0.25, W * 0.1)),
      );
      if (chimneyLabel) {
        const cogXm = cog && Number.isFinite(cog.xMm) ? cog.xMm * MM_TO_M : L * 0.5;
        const chimneyX = cogXm <= L * 0.5 ? L * 0.8 : L * 0.2;
        chimneyLabel.position.set(chimneyX, clearY + 0.05, W + 0.28);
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

  // 9. Center of Gravity (CoG) Marker + Floor Crosshair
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

    const sphereR = Math.max(0.055, Math.min(0.09, Math.min(W, H) * 0.04));

    const cogCoreMat = new THREE.MeshStandardMaterial({
      color: cogHex,
      emissive: cogHex,
      emissiveIntensity: 0.9,
      roughness: 0.25,
      metalness: 0.1,
    });
    const cogCore = new THREE.Mesh(shared.unitSphereGeo, cogCoreMat);
    cogCore.position.set(cogX, cogY, cogZ);
    cogCore.scale.setScalar(sphereR);
    group.add(cogCore);

    const cogHaloMat = new THREE.MeshBasicMaterial({
      color: cogHex,
      transparent: true,
      opacity: 0.35,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });
    const cogHalo = new THREE.Mesh(shared.unitSphereGeo, cogHaloMat);
    cogHalo.position.set(cogX, cogY, cogZ);
    cogHalo.scale.setScalar(sphereR * 1.55);
    cogHalo.renderOrder = 25;
    group.add(cogHalo);

    const plumbGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(cogX, 0.005, cogZ),
      new THREE.Vector3(cogX, H + 0.18, cogZ),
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

    if (showCogBadge) {
      const cogBadge = createLabelSprite(
        `CoG ${cog.longitudinalPct.toFixed(0)}%`,
        {
          background: 'rgba(17, 22, 28, 0.92)',
          textColor: '#f8fafc',
          borderColor: cogHex,
          accentColor: cogHex,
          fontSizePx: 24,
          paddingX: 14,
          paddingY: 7,
        },
        Math.max(0.18, Math.min(0.24, W * 0.1)),
      );
      if (cogBadge) {
        cogBadge.position.set(cogX, H + 0.32, cogZ);
        cogBadge.renderOrder = 26;
        group.add(cogBadge);
      }
    }
  }

  return {
    group,
    themeHandles: {
      floorMaterial,
      frameMaterial,
      wallGlassMaterial,
      cutawayWallMaterial,
      bulkheadMaterial,
      doorLeafMaterial,
      doorTrimMaterial,
      rulerLineMaterial,
      centerLineMaterial,
    },
  };
}

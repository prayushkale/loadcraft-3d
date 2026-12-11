import * as THREE from 'three';
import type {
  ColorMode,
  GhostPreview,
  PlacedItem,
} from '@loadcraft/engine';
import type { SharedUnitGeometries } from './containerMesh';
import {
  computeBoxVisualSizeMeters,
  computeCylinderTransform,
  computePalletLayoutMeters,
  computeTyreTransform,
  placedItemCenterMeters,
  placedItemExtentsMeters,
} from './geometryMath';
import {
  BLUEPRINT_THEME,
  DARK_STUDIO_THEME,
  DRUM_RIM_HEX,
  GHOST_INVALID_HEX,
  GHOST_VALID_HEX,
  PALLET_RUNNER_HEX,
  PALLET_TIMBER_HEX,
  TYRE_RUBBER_HEX,
  computeWeightRange,
  resolveCargoColorHex,
  type WeightRange,
} from './palette';
import { disposeSceneGroup } from './sceneUtils';
import { createTyreGeometryPair, type TyreGeometryPair } from './tyreGeometry';

export const PICK_LAYER = 1;
const BOX_INSTANCE_THRESHOLD = 250;
const TYRE_INSTANCE_THRESHOLD = 16;

interface InstancedBoxBatch {
  kind: 'box';
  mesh: THREE.InstancedMesh;
  material: THREE.MeshStandardMaterial;
  edgeSegments: THREE.LineSegments;
  edgeGeometry: THREE.BufferGeometry;
  items: PlacedItem[];
}

interface InstancedTyreBatch {
  kind: 'tyre';
  treadMesh: THREE.InstancedMesh;
  treadMaterial: THREE.MeshStandardMaterial;
  sidewallMesh: THREE.InstancedMesh;
  sidewallMaterial: THREE.MeshStandardMaterial;
  items: PlacedItem[];
}

type InstancedBatch = InstancedBoxBatch | InstancedTyreBatch;

interface IndividualCargoEntry {
  item: PlacedItem;
  root: THREE.Object3D;
  pickableMeshes: THREE.Object3D[];
  colorMaterials: THREE.MeshStandardMaterial[];
  xrayMaterials: THREE.MeshStandardMaterial[];
}

/**
 * Counts how many items in a stepIndex-ascending sorted array satisfy
 * `visibleCount > 0 && item.stepIndex <= visibleCount`.
 */
function countVisibleSorted(items: readonly PlacedItem[], visibleCount: number): number {
  if (visibleCount <= 0 || items.length === 0) return 0;
  let lo = 0;
  let hi = items.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (items[mid]!.stepIndex <= visibleCount) {
      lo = mid + 1;
    } else {
      hi = mid;
    }
  }
  return lo;
}

/**
 * Writes the 12 edges (24 vertices = 72 floats) of a box centered at (cx, cy, cz)
 * with dimensions (sx, sy, sz) into `out` starting at `floatOffset`.
 */
function writeBoxEdgeVertices(
  out: Float32Array,
  floatOffset: number,
  cx: number,
  cy: number,
  cz: number,
  sx: number,
  sy: number,
  sz: number,
): void {
  const x0 = cx - sx * 0.5;
  const x1 = cx + sx * 0.5;
  const y0 = cy - sy * 0.5;
  const y1 = cy + sy * 0.5;
  const z0 = cz - sz * 0.5;
  const z1 = cz + sz * 0.5;

  let o = floatOffset;
  const seg = (ax: number, ay: number, az: number, bx: number, by: number, bz: number): void => {
    out[o++] = ax;
    out[o++] = ay;
    out[o++] = az;
    out[o++] = bx;
    out[o++] = by;
    out[o++] = bz;
  };

  // Bottom rectangle
  seg(x0, y0, z0, x1, y0, z0);
  seg(x1, y0, z0, x1, y0, z1);
  seg(x1, y0, z1, x0, y0, z1);
  seg(x0, y0, z1, x0, y0, z0);
  // Top rectangle
  seg(x0, y1, z0, x1, y1, z0);
  seg(x1, y1, z0, x1, y1, z1);
  seg(x1, y1, z1, x0, y1, z1);
  seg(x0, y1, z1, x0, y1, z0);
  // 4 vertical pillars
  seg(x0, y0, z0, x0, y1, z0);
  seg(x1, y0, z0, x1, y1, z0);
  seg(x1, y0, z1, x1, y1, z1);
  seg(x0, y0, z1, x0, y1, z1);
}

/**
 * Manages cargo 3D meshes (boxes, pallets, cylinders/drums, hollow beveled tyres),
 * instanced batching (> 250 boxes and >= 16 identical tyres), step-visibility trimming,
 * color mode updates, X-ray mode, selection/hover/active-step overlays, and manual edit ghost.
 */
export class CargoMeshLayer {
  readonly cargoGroup = new THREE.Group();
  readonly overlayGroup = new THREE.Group();

  private readonly shared: SharedUnitGeometries;
  private readonly tmpMatrix = new THREE.Matrix4();
  private readonly tmpPos = new THREE.Vector3();
  private readonly tmpQuat = new THREE.Quaternion();
  private readonly tmpEuler = new THREE.Euler();
  private readonly tmpScale = new THREE.Vector3();
  private readonly tmpColor = new THREE.Color();

  private placedItems: PlacedItem[] = [];
  private itemsById = new Map<string, PlacedItem>();
  private maxStepIndex = 0;
  private weightRange: WeightRange = { minKg: 0, maxKg: 1 };

  private instancedBatches: InstancedBatch[] = [];
  private individualEntries: IndividualCargoEntry[] = [];
  private edgeMaterials: THREE.LineBasicMaterial[] = [];
  private pickables: THREE.Object3D[] = [];

  private currentVisibleCount = 0;
  private currentColorMode: ColorMode = 'sku';
  private currentXrayMode = false;
  private currentBlueprintMode = false;

  // Reusable persistent overlay objects (disposed ONLY in dispose())
  private readonly selectionGroup = new THREE.Group();
  private readonly selectionFillMat: THREE.MeshBasicMaterial;
  private readonly selectionWireMat: THREE.LineBasicMaterial;
  private readonly hoverGroup = new THREE.Group();
  private readonly hoverWireMat: THREE.LineBasicMaterial;
  private readonly activeStepGroup = new THREE.Group();
  private readonly activeStepWireMat: THREE.LineBasicMaterial;
  private readonly ghostGroup = new THREE.Group();
  private readonly ghostFillMat: THREE.MeshBasicMaterial;
  private readonly ghostWireMat: THREE.LineBasicMaterial;

  constructor(shared: SharedUnitGeometries) {
    this.shared = shared;
    this.cargoGroup.name = 'cargo-meshes';
    this.overlayGroup.name = 'cargo-overlays';

    // Selection overlay (bright cyan wireframe + translucent emissive shell)
    this.selectionFillMat = new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      toneMapped: false,
    });
    this.selectionWireMat = new THREE.LineBasicMaterial({
      color: '#e0f2fe',
      transparent: true,
      opacity: 0.96,
      toneMapped: false,
    });
    const selFill = new THREE.Mesh(shared.unitBoxGeo, this.selectionFillMat);
    selFill.renderOrder = 15;
    const selWire = new THREE.LineSegments(shared.unitBoxEdgesGeo, this.selectionWireMat);
    selWire.renderOrder = 16;
    this.selectionGroup.add(selFill, selWire);
    this.selectionGroup.visible = false;

    // Hover overlay (crisp white highlight outline)
    this.hoverWireMat = new THREE.LineBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.92,
      toneMapped: false,
    });
    const hoverWire = new THREE.LineSegments(shared.unitBoxEdgesGeo, this.hoverWireMat);
    hoverWire.renderOrder = 14;
    this.hoverGroup.add(hoverWire);
    this.hoverGroup.visible = false;

    // Active step highlight (warm amber outline on current step item while scrubbing)
    this.activeStepWireMat = new THREE.LineBasicMaterial({
      color: '#fbbf24',
      transparent: true,
      opacity: 0.9,
      toneMapped: false,
    });
    const stepWire = new THREE.LineSegments(shared.unitBoxEdgesGeo, this.activeStepWireMat);
    stepWire.renderOrder = 13;
    this.activeStepGroup.add(stepWire);
    this.activeStepGroup.visible = false;

    // Manual edit ghost preview (translucent green when valid, red when invalid)
    this.ghostFillMat = new THREE.MeshBasicMaterial({
      color: GHOST_VALID_HEX,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      toneMapped: false,
    });
    this.ghostWireMat = new THREE.LineBasicMaterial({
      color: '#4ade80',
      transparent: true,
      opacity: 0.96,
      toneMapped: false,
    });
    const ghostFill = new THREE.Mesh(shared.unitBoxGeo, this.ghostFillMat);
    ghostFill.renderOrder = 18;
    const ghostWire = new THREE.LineSegments(shared.unitBoxEdgesGeo, this.ghostWireMat);
    ghostWire.renderOrder = 19;
    this.ghostGroup.add(ghostFill, ghostWire);
    this.ghostGroup.visible = false;

    this.overlayGroup.add(
      this.selectionGroup,
      this.hoverGroup,
      this.activeStepGroup,
      this.ghostGroup,
    );
  }

  getPickables(): readonly THREE.Object3D[] {
    return this.pickables;
  }

  /**
   * Rebuilds all cargo meshes for a new placement topology, disposing every prior
   * cargo geometry/material/instance buffer first while preserving shared unit geometries.
   */
  rebuildCargo(
    placed: readonly PlacedItem[],
    colorMode: ColorMode,
    xrayMode: boolean,
    blueprintMode: boolean,
    visibleCount: number,
  ): void {
    disposeSceneGroup(this.cargoGroup, this.shared.all);

    this.placedItems = [...placed];
    this.itemsById.clear();
    this.instancedBatches = [];
    this.individualEntries = [];
    this.edgeMaterials = [];
    this.pickables = [];
    this.maxStepIndex = 0;

    for (const item of placed) {
      this.itemsById.set(item.instanceId, item);
      if (item.stepIndex > this.maxStepIndex) {
        this.maxStepIndex = item.stepIndex;
      }
    }

    this.weightRange = computeWeightRange(placed);
    this.currentColorMode = colorMode;
    this.currentXrayMode = xrayMode;
    this.currentBlueprintMode = blueprintMode;

    if (placed.length === 0) {
      this.currentVisibleCount = 0;
      this.selectionGroup.visible = false;
      this.hoverGroup.visible = false;
      this.activeStepGroup.visible = false;
      return;
    }

    const theme = blueprintMode ? BLUEPRINT_THEME : DARK_STUDIO_THEME;
    const sharedEdgeMat = new THREE.LineBasicMaterial({
      color: theme.edgeLineHex,
      transparent: true,
      opacity: xrayMode ? 0.25 : theme.edgeLineOpacity,
    });
    this.edgeMaterials.push(sharedEdgeMat);

    // Partition items by shape
    const boxes: PlacedItem[] = [];
    const pallets: PlacedItem[] = [];
    const cylinders: PlacedItem[] = [];
    const tyres: PlacedItem[] = [];

    for (const item of placed) {
      switch (item.shape) {
        case 'box':
          boxes.push(item);
          break;
        case 'pallet':
          pallets.push(item);
          break;
        case 'cylinder':
          cylinders.push(item);
          break;
        case 'tyre':
          tyres.push(item);
          break;
      }
    }

    // 1. Boxes — InstancedMesh when > 250 boxes, individual shared-geometry meshes otherwise
    if (boxes.length > BOX_INSTANCE_THRESHOLD) {
      this.buildInstancedBoxes(boxes, colorMode, xrayMode, sharedEdgeMat);
    } else if (boxes.length > 0) {
      this.buildIndividualBoxes(boxes, colorMode, xrayMode, sharedEdgeMat);
    }

    // 2. Pallets — wooden deck + 3 runners + cargo load block
    if (pallets.length > 0) {
      this.buildPallets(pallets, colorMode, xrayMode, sharedEdgeMat);
    }

    // 3. Cylinders / Drums — accurately rotated per RotationCode with metallic chime & rolling hoops
    if (cylinders.length > 0) {
      this.buildCylinders(cylinders, colorMode, xrayMode, sharedEdgeMat);
    }

    // 4. Tyres — hollow beveled annular ring + color-coded sidewall accent band (instanced when >= 16)
    if (tyres.length > 0) {
      this.buildTyres(tyres, colorMode, xrayMode);
    }

    this.applyVisibleCount(visibleCount);
  }

  private buildInstancedBoxes(
    boxes: PlacedItem[],
    colorMode: ColorMode,
    xrayMode: boolean,
    edgeMaterial: THREE.LineBasicMaterial,
  ): void {
    const sorted = [...boxes].sort((a, b) => a.stepIndex - b.stepIndex);
    const count = sorted.length;

    const material = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.64,
      metalness: 0.06,
      transparent: xrayMode,
      opacity: xrayMode ? 0.35 : 1.0,
      depthWrite: !xrayMode,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
    });

    const instancedMesh = new THREE.InstancedMesh(this.shared.unitBoxGeo, material, count);
    instancedMesh.castShadow = true;
    instancedMesh.receiveShadow = true;
    instancedMesh.layers.enable(PICK_LAYER);
    instancedMesh.userData.batchItems = sorted;

    const edgePositions = new Float32Array(count * 24 * 3);
    this.tmpQuat.identity();

    for (let i = 0; i < count; i++) {
      const item = sorted[i]!;
      const center = placedItemCenterMeters(item);
      const size = computeBoxVisualSizeMeters(item);

      this.tmpPos.set(center.x, center.y, center.z);
      this.tmpScale.set(size.x, size.y, size.z);
      this.tmpMatrix.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
      instancedMesh.setMatrixAt(i, this.tmpMatrix);

      this.tmpColor.set(resolveCargoColorHex(item, colorMode, this.weightRange));
      instancedMesh.setColorAt(i, this.tmpColor);

      writeBoxEdgeVertices(
        edgePositions,
        i * 72,
        center.x,
        center.y,
        center.z,
        size.x,
        size.y,
        size.z,
      );
    }

    instancedMesh.instanceMatrix.needsUpdate = true;
    if (instancedMesh.instanceColor) {
      instancedMesh.instanceColor.needsUpdate = true;
    }
    instancedMesh.computeBoundingSphere();

    const edgeGeometry = new THREE.BufferGeometry();
    edgeGeometry.setAttribute('position', new THREE.BufferAttribute(edgePositions, 3));
    edgeGeometry.computeBoundingSphere();
    const edgeSegments = new THREE.LineSegments(edgeGeometry, edgeMaterial);

    this.cargoGroup.add(instancedMesh, edgeSegments);
    this.pickables.push(instancedMesh);
    this.instancedBatches.push({
      kind: 'box',
      mesh: instancedMesh,
      material,
      edgeSegments,
      edgeGeometry,
      items: sorted,
    });
  }

  private buildIndividualBoxes(
    boxes: PlacedItem[],
    colorMode: ColorMode,
    xrayMode: boolean,
    edgeMaterial: THREE.LineBasicMaterial,
  ): void {
    // Share material per color bucket for low uniform switches when in SKU/Stop mode,
    // or per item when weight varies so applyColorMode can update colors cleanly in-place!
    const matCache = new Map<string, THREE.MeshStandardMaterial>();
    const getMat = (item: PlacedItem): THREE.MeshStandardMaterial => {
      const hex = resolveCargoColorHex(item, colorMode, this.weightRange);
      // Key by item.color + sku + stop + rounded weight so switching between SKU/Stop/Weight modes never collides
      const key = `${item.color}|${item.sku}|${item.stopNumber}|${Math.round(item.weightKg * 10)}`;
      let mat = matCache.get(key);
      if (!mat) {
        mat = new THREE.MeshStandardMaterial({
          color: hex,
          roughness: 0.64,
          metalness: 0.06,
          transparent: xrayMode,
          opacity: xrayMode ? 0.35 : 1.0,
          depthWrite: !xrayMode,
          polygonOffset: true,
          polygonOffsetFactor: 1,
          polygonOffsetUnits: 1,
        });
        matCache.set(key, mat);
      }
      return mat;
    };

    for (const item of boxes) {
      const center = placedItemCenterMeters(item);
      const size = computeBoxVisualSizeMeters(item);
      const mat = getMat(item);

      const container = new THREE.Group();
      container.position.set(center.x, center.y, center.z);

      const mesh = new THREE.Mesh(this.shared.unitBoxGeo, mat);
      mesh.scale.set(size.x, size.y, size.z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.layers.enable(PICK_LAYER);
      mesh.userData.placedItem = item;
      container.add(mesh);

      const edges = new THREE.LineSegments(this.shared.unitBoxEdgesGeo, edgeMaterial);
      edges.scale.set(size.x, size.y, size.z);
      container.add(edges);

      this.cargoGroup.add(container);
      this.pickables.push(mesh);
      this.individualEntries.push({
        item,
        root: container,
        pickableMeshes: [mesh],
        colorMaterials: [mat],
        xrayMaterials: [mat],
      });
    }
  }

  private buildPallets(
    pallets: PlacedItem[],
    colorMode: ColorMode,
    xrayMode: boolean,
    edgeMaterial: THREE.LineBasicMaterial,
  ): void {
    const timberDeckMat = new THREE.MeshStandardMaterial({
      color: PALLET_TIMBER_HEX,
      roughness: 0.84,
      metalness: 0.04,
      transparent: xrayMode,
      opacity: xrayMode ? 0.35 : 1.0,
      depthWrite: !xrayMode,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
    });
    const timberRunnerMat = new THREE.MeshStandardMaterial({
      color: PALLET_RUNNER_HEX,
      roughness: 0.88,
      metalness: 0.04,
      transparent: xrayMode,
      opacity: xrayMode ? 0.35 : 1.0,
      depthWrite: !xrayMode,
    });

    const cargoMatCache = new Map<string, THREE.MeshStandardMaterial>();
    const getCargoMat = (item: PlacedItem): THREE.MeshStandardMaterial => {
      const hex = resolveCargoColorHex(item, colorMode, this.weightRange);
      const key = `${item.color}|${item.sku}|${item.stopNumber}|${Math.round(item.weightKg * 10)}`;
      let mat = cargoMatCache.get(key);
      if (!mat) {
        mat = new THREE.MeshStandardMaterial({
          color: hex,
          roughness: 0.58,
          metalness: 0.08,
          transparent: xrayMode,
          opacity: xrayMode ? 0.35 : 1.0,
          depthWrite: !xrayMode,
          polygonOffset: true,
          polygonOffsetFactor: 1,
          polygonOffsetUnits: 1,
        });
        cargoMatCache.set(key, mat);
      }
      return mat;
    };

    for (const item of pallets) {
      const center = placedItemCenterMeters(item);
      const layout = computePalletLayoutMeters(item);
      const cargoMat = getCargoMat(item);

      const root = new THREE.Group();
      root.position.set(center.x, center.y, center.z);

      // Top wooden deck plate
      const deckTopY =
        layout.deckCenterOffsetY +
        (layout.deckHeightM - layout.deckTopBoardThicknessM) * 0.5;
      const deckMesh = new THREE.Mesh(this.shared.unitBoxGeo, timberDeckMat);
      deckMesh.position.set(0, deckTopY, 0);
      deckMesh.scale.set(
        layout.visualFootprintX,
        layout.deckTopBoardThicknessM,
        layout.visualFootprintZ,
      );
      deckMesh.castShadow = true;
      deckMesh.receiveShadow = true;
      deckMesh.layers.enable(PICK_LAYER);
      deckMesh.userData.placedItem = item;
      root.add(deckMesh);

      const deckEdges = new THREE.LineSegments(this.shared.unitBoxEdgesGeo, edgeMaterial);
      deckEdges.position.copy(deckMesh.position);
      deckEdges.scale.copy(deckMesh.scale);
      root.add(deckEdges);

      // 3 bottom wooden runners (stringers along X)
      const runnerY =
        layout.deckCenterOffsetY -
        (layout.deckHeightM - layout.runnerHeightM) * 0.5;
      for (const rz of layout.runnerOffsetsZ) {
        const runner = new THREE.Mesh(this.shared.unitBoxGeo, timberRunnerMat);
        runner.position.set(0, runnerY, rz);
        runner.scale.set(layout.visualFootprintX, layout.runnerHeightM, layout.runnerWidthM);
        runner.castShadow = true;
        runner.receiveShadow = true;
        root.add(runner);
      }

      // Cargo block sitting flush on wooden deck
      const cargoMesh = new THREE.Mesh(this.shared.unitBoxGeo, cargoMat);
      cargoMesh.position.set(0, layout.cargoCenterOffsetY, 0);
      cargoMesh.scale.set(
        layout.visualFootprintX,
        Math.max(0.001, layout.cargoHeightM - 0.0005),
        layout.visualFootprintZ,
      );
      cargoMesh.castShadow = true;
      cargoMesh.receiveShadow = true;
      cargoMesh.layers.enable(PICK_LAYER);
      cargoMesh.userData.placedItem = item;
      root.add(cargoMesh);

      const cargoEdges = new THREE.LineSegments(this.shared.unitBoxEdgesGeo, edgeMaterial);
      cargoEdges.position.copy(cargoMesh.position);
      cargoEdges.scale.copy(cargoMesh.scale);
      root.add(cargoEdges);

      this.cargoGroup.add(root);
      this.pickables.push(cargoMesh, deckMesh);
      this.individualEntries.push({
        item,
        root,
        pickableMeshes: [cargoMesh, deckMesh],
        colorMaterials: [cargoMat],
        xrayMaterials: [cargoMat, timberDeckMat, timberRunnerMat],
      });
    }
  }

  private buildCylinders(
    cylinders: PlacedItem[],
    colorMode: ColorMode,
    xrayMode: boolean,
    edgeMaterial: THREE.LineBasicMaterial,
  ): void {
    const rimMetalMat = new THREE.MeshStandardMaterial({
      color: DRUM_RIM_HEX,
      roughness: 0.34,
      metalness: 0.72,
      transparent: xrayMode,
      opacity: xrayMode ? 0.35 : 1.0,
      depthWrite: !xrayMode,
    });

    const drumMatCache = new Map<string, THREE.MeshStandardMaterial>();
    const getDrumMat = (item: PlacedItem): THREE.MeshStandardMaterial => {
      const hex = resolveCargoColorHex(item, colorMode, this.weightRange);
      const key = `${item.color}|${item.sku}|${item.stopNumber}|${Math.round(item.weightKg * 10)}`;
      let mat = drumMatCache.get(key);
      if (!mat) {
        mat = new THREE.MeshStandardMaterial({
          color: hex,
          roughness: 0.42,
          metalness: 0.3,
          transparent: xrayMode,
          opacity: xrayMode ? 0.35 : 1.0,
          depthWrite: !xrayMode,
          polygonOffset: true,
          polygonOffsetFactor: 1,
          polygonOffsetUnits: 1,
        });
        drumMatCache.set(key, mat);
      }
      return mat;
    };

    for (const item of cylinders) {
      const xform = computeCylinderTransform(item);
      const drumMat = getDrumMat(item);

      const root = new THREE.Group();
      root.position.set(xform.center.x, xform.center.y, xform.center.z);
      root.rotation.set(xform.rotation.x, xform.rotation.y, xform.rotation.z);

      // Slight radial inset on shell (0.985) so metallic rolling hoops & top/bottom rims sit at exact 1.0 AABB!
      const shellMesh = new THREE.Mesh(this.shared.unitCylinderGeo, drumMat);
      shellMesh.scale.set(xform.scale.x * 0.985, xform.scale.y, xform.scale.z * 0.985);
      shellMesh.castShadow = true;
      shellMesh.receiveShadow = true;
      shellMesh.layers.enable(PICK_LAYER);
      shellMesh.userData.placedItem = item;
      root.add(shellMesh);

      // Metallic top chime, bottom chime, and 2 middle rolling hoops
      for (const yFrac of [-0.475, -0.18, 0.18, 0.475]) {
        const hoop = new THREE.Mesh(this.shared.unitCylinderGeo, rimMetalMat);
        hoop.position.set(0, yFrac * xform.scale.y, 0);
        hoop.scale.set(xform.scale.x, Math.max(0.012, xform.scale.y * 0.032), xform.scale.z);
        root.add(hoop);
      }

      const rimEdges = new THREE.LineSegments(this.shared.unitCylinderEdgesGeo, edgeMaterial);
      rimEdges.scale.set(xform.scale.x, xform.scale.y, xform.scale.z);
      root.add(rimEdges);

      this.cargoGroup.add(root);
      this.pickables.push(shellMesh);
      this.individualEntries.push({
        item,
        root,
        pickableMeshes: [shellMesh],
        colorMaterials: [drumMat],
        xrayMaterials: [drumMat, rimMetalMat],
      });
    }
  }

  private buildTyres(
    tyres: PlacedItem[],
    colorMode: ColorMode,
    xrayMode: boolean,
  ): void {
    // Bucket tyres by quantized (outerD, rimD, treadT) so identical tyres share geometry & instance cleanly
    const buckets = new Map<
      string,
      {
        outerD: number;
        rimD: number;
        treadT: number;
        entries: Array<{ item: PlacedItem; xform: ReturnType<typeof computeTyreTransform> }>;
      }
    >();

    for (const item of tyres) {
      const xform = computeTyreTransform(item);
      const qOuter = Math.round(xform.outerDiameterMm * 2) / 2;
      const qRim = Math.round(xform.rimDiameterMm * 2) / 2;
      const qTread = Math.round(xform.treadWidthMm * 2) / 2;
      const key = `${qOuter}|${qRim}|${qTread}`;
      let bucket = buckets.get(key);
      if (!bucket) {
        bucket = { outerD: qOuter, rimD: qRim, treadT: qTread, entries: [] };
        buckets.set(key, bucket);
      }
      bucket.entries.push({ item, xform });
    }

    for (const bucket of buckets.values()) {
      const pair: TyreGeometryPair = createTyreGeometryPair(
        bucket.outerD,
        bucket.rimD,
        bucket.treadT,
      );

      if (bucket.entries.length >= TYRE_INSTANCE_THRESHOLD) {
        const sorted = [...bucket.entries].sort((a, b) => a.item.stepIndex - b.item.stepIndex);
        const count = sorted.length;

        const treadMaterial = new THREE.MeshStandardMaterial({
          color: TYRE_RUBBER_HEX,
          roughness: 0.86,
          metalness: 0.06,
          transparent: xrayMode,
          opacity: xrayMode ? 0.35 : 1.0,
          depthWrite: !xrayMode,
        });
        const sidewallMaterial = new THREE.MeshStandardMaterial({
          color: 0xffffff,
          roughness: 0.52,
          metalness: 0.14,
          transparent: xrayMode,
          opacity: xrayMode ? 0.45 : 1.0,
          depthWrite: !xrayMode,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -1,
        });

        const treadMesh = new THREE.InstancedMesh(pair.treadGeometry, treadMaterial, count);
        treadMesh.castShadow = true;
        treadMesh.receiveShadow = true;
        treadMesh.layers.enable(PICK_LAYER);
        const sortedItems = sorted.map((e) => e.item);
        treadMesh.userData.batchItems = sortedItems;

        const sidewallMesh = new THREE.InstancedMesh(pair.sidewallGeometry, sidewallMaterial, count);
        sidewallMesh.castShadow = false;
        sidewallMesh.receiveShadow = false;

        this.tmpScale.set(1, 1, 1);
        for (let i = 0; i < count; i++) {
          const { item, xform } = sorted[i]!;
          this.tmpPos.set(xform.center.x, xform.center.y, xform.center.z);
          this.tmpEuler.set(xform.rotation.x, xform.rotation.y, xform.rotation.z);
          this.tmpQuat.setFromEuler(this.tmpEuler);
          this.tmpMatrix.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
          treadMesh.setMatrixAt(i, this.tmpMatrix);
          sidewallMesh.setMatrixAt(i, this.tmpMatrix);

          this.tmpColor.set(resolveCargoColorHex(item, colorMode, this.weightRange));
          sidewallMesh.setColorAt(i, this.tmpColor);
        }

        treadMesh.instanceMatrix.needsUpdate = true;
        sidewallMesh.instanceMatrix.needsUpdate = true;
        if (sidewallMesh.instanceColor) {
          sidewallMesh.instanceColor.needsUpdate = true;
        }
        treadMesh.computeBoundingSphere();
        sidewallMesh.computeBoundingSphere();

        this.cargoGroup.add(treadMesh, sidewallMesh);
        this.pickables.push(treadMesh);
        this.instancedBatches.push({
          kind: 'tyre',
          treadMesh,
          treadMaterial,
          sidewallMesh,
          sidewallMaterial,
          items: sortedItems,
        });
      } else {
        const treadMat = new THREE.MeshStandardMaterial({
          color: TYRE_RUBBER_HEX,
          roughness: 0.86,
          metalness: 0.06,
          transparent: xrayMode,
          opacity: xrayMode ? 0.35 : 1.0,
          depthWrite: !xrayMode,
        });
        const sidewallMatCache = new Map<string, THREE.MeshStandardMaterial>();
        const getSidewallMat = (item: PlacedItem): THREE.MeshStandardMaterial => {
          const hex = resolveCargoColorHex(item, colorMode, this.weightRange);
          const key = `${hex}|${item.sku}|${item.stopNumber}|${Math.round(item.weightKg * 10)}`;
          let mat = sidewallMatCache.get(key);
          if (!mat) {
            mat = new THREE.MeshStandardMaterial({
              color: hex,
              roughness: 0.52,
              metalness: 0.14,
              transparent: xrayMode,
              opacity: xrayMode ? 0.45 : 1.0,
              depthWrite: !xrayMode,
              polygonOffset: true,
              polygonOffsetFactor: -1,
              polygonOffsetUnits: -1,
            });
            sidewallMatCache.set(key, mat);
          }
          return mat;
        };

        for (const { item, xform } of bucket.entries) {
          const sidewallMat = getSidewallMat(item);
          const root = new THREE.Group();
          root.position.set(xform.center.x, xform.center.y, xform.center.z);
          root.rotation.set(xform.rotation.x, xform.rotation.y, xform.rotation.z);

          const treadMesh = new THREE.Mesh(pair.treadGeometry, treadMat);
          treadMesh.castShadow = true;
          treadMesh.receiveShadow = true;
          treadMesh.layers.enable(PICK_LAYER);
          treadMesh.userData.placedItem = item;
          root.add(treadMesh);

          const sidewallMesh = new THREE.Mesh(pair.sidewallGeometry, sidewallMat);
          root.add(sidewallMesh);

          this.cargoGroup.add(root);
          this.pickables.push(treadMesh);
          this.individualEntries.push({
            item,
            root,
            pickableMeshes: [treadMesh],
            colorMaterials: [sidewallMat],
            xrayMaterials: [treadMat, sidewallMat],
          });
        }
      }
    }
  }

  /**
   * In-place step visibility toggle (zero allocations, zero geometry rebuilds).
   */
  applyVisibleCount(visibleCount: number): void {
    this.currentVisibleCount = visibleCount;

    for (const batch of this.instancedBatches) {
      const k = countVisibleSorted(batch.items, visibleCount);
      if (batch.kind === 'box') {
        batch.mesh.count = k;
        batch.edgeGeometry.setDrawRange(0, k * 24);
      } else {
        batch.treadMesh.count = k;
        batch.sidewallMesh.count = k;
      }
    }

    for (const entry of this.individualEntries) {
      const visible = visibleCount > 0 && entry.item.stepIndex <= visibleCount;
      entry.root.visible = visible;
      for (const pick of entry.pickableMeshes) {
        if (visible) {
          pick.layers.enable(PICK_LAYER);
        } else {
          pick.layers.disable(PICK_LAYER);
        }
      }
    }

    // Highlight current-step item while actively scrubbing (0 < visibleCount < maxStepIndex)
    if (visibleCount > 0 && visibleCount < this.maxStepIndex) {
      let stepItem: PlacedItem | null = null;
      for (let i = this.placedItems.length - 1; i >= 0; i--) {
        if (this.placedItems[i]!.stepIndex === visibleCount) {
          stepItem = this.placedItems[i]!;
          break;
        }
      }
      if (stepItem) {
        const c = placedItemCenterMeters(stepItem);
        const s = placedItemExtentsMeters(stepItem);
        this.activeStepGroup.position.set(c.x, c.y, c.z);
        this.activeStepGroup.scale.set(s.x + 0.005, s.y + 0.005, s.z + 0.005);
        this.activeStepGroup.visible = true;
      } else {
        this.activeStepGroup.visible = false;
      }
    } else {
      this.activeStepGroup.visible = false;
    }
  }

  /**
   * Updates cargo colors in-place when switching colorMode ('sku' | 'stop' | 'weight').
   */
  applyColorMode(colorMode: ColorMode): void {
    this.currentColorMode = colorMode;

    for (const batch of this.instancedBatches) {
      const targetMesh = batch.kind === 'box' ? batch.mesh : batch.sidewallMesh;
      for (let i = 0; i < batch.items.length; i++) {
        this.tmpColor.set(resolveCargoColorHex(batch.items[i]!, colorMode, this.weightRange));
        targetMesh.setColorAt(i, this.tmpColor);
      }
      if (targetMesh.instanceColor) {
        targetMesh.instanceColor.needsUpdate = true;
      }
    }

    for (const entry of this.individualEntries) {
      const hex = resolveCargoColorHex(entry.item, colorMode, this.weightRange);
      for (const mat of entry.colorMaterials) {
        mat.color.set(hex);
      }
    }
  }

  /**
   * Toggles X-ray (35% translucent) vs opaque rendering in-place without recreating resources.
   */
  applyXrayMode(xrayMode: boolean): void {
    this.currentXrayMode = xrayMode;
    const opacity = xrayMode ? 0.35 : 1.0;

    const updateMat = (mat: THREE.MeshStandardMaterial, alpha = opacity): void => {
      if (mat.transparent !== xrayMode || mat.opacity !== alpha) {
        mat.transparent = xrayMode;
        mat.opacity = alpha;
        mat.depthWrite = !xrayMode;
        mat.needsUpdate = true;
      }
    };

    for (const batch of this.instancedBatches) {
      if (batch.kind === 'box') {
        updateMat(batch.material);
      } else {
        updateMat(batch.treadMaterial);
        updateMat(batch.sidewallMaterial, xrayMode ? 0.45 : 1.0);
      }
    }

    const updated = new Set<THREE.MeshStandardMaterial>();
    for (const entry of this.individualEntries) {
      for (const mat of entry.xrayMaterials) {
        if (!updated.has(mat)) {
          updated.add(mat);
          updateMat(mat);
        }
      }
    }

    const theme = this.currentBlueprintMode ? BLUEPRINT_THEME : DARK_STUDIO_THEME;
    for (const edgeMat of this.edgeMaterials) {
      edgeMat.opacity = xrayMode ? 0.25 : theme.edgeLineOpacity;
    }
  }

  /**
   * Updates edge line contrast when switching between dark studio and white blueprint mode.
   */
  applyBlueprintMode(blueprintMode: boolean): void {
    this.currentBlueprintMode = blueprintMode;
    const theme = blueprintMode ? BLUEPRINT_THEME : DARK_STUDIO_THEME;
    for (const edgeMat of this.edgeMaterials) {
      edgeMat.color.set(theme.edgeLineHex);
      edgeMat.opacity = this.currentXrayMode ? 0.25 : theme.edgeLineOpacity;
    }
  }

  applySelection(selectedInstanceId: string | null): void {
    if (!selectedInstanceId) {
      this.selectionGroup.visible = false;
      return;
    }
    const item = this.itemsById.get(selectedInstanceId);
    if (!item || this.currentVisibleCount <= 0 || item.stepIndex > this.currentVisibleCount) {
      this.selectionGroup.visible = false;
      return;
    }
    const c = placedItemCenterMeters(item);
    const s = placedItemExtentsMeters(item);
    this.selectionGroup.position.set(c.x, c.y, c.z);
    this.selectionGroup.scale.set(s.x + 0.006, s.y + 0.006, s.z + 0.006);
    this.selectionGroup.visible = true;
  }

  applyHover(hoveredItem: PlacedItem | null, selectedInstanceId: string | null): void {
    if (
      !hoveredItem ||
      hoveredItem.instanceId === selectedInstanceId ||
      this.currentVisibleCount <= 0 ||
      hoveredItem.stepIndex > this.currentVisibleCount
    ) {
      this.hoverGroup.visible = false;
      return;
    }
    const c = placedItemCenterMeters(hoveredItem);
    const s = placedItemExtentsMeters(hoveredItem);
    this.hoverGroup.position.set(c.x, c.y, c.z);
    this.hoverGroup.scale.set(s.x + 0.004, s.y + 0.004, s.z + 0.004);
    this.hoverGroup.visible = true;
  }

  applyPreviewGhost(ghost: GhostPreview | null | undefined): void {
    if (!ghost) {
      this.ghostGroup.visible = false;
      return;
    }
    const c = placedItemCenterMeters(ghost);
    const s = placedItemExtentsMeters(ghost);
    this.ghostGroup.position.set(c.x, c.y, c.z);
    this.ghostGroup.scale.set(s.x + 0.004, s.y + 0.004, s.z + 0.004);

    if (ghost.valid) {
      this.ghostFillMat.color.set(GHOST_VALID_HEX);
      this.ghostWireMat.color.set('#4ade80');
    } else {
      this.ghostFillMat.color.set(GHOST_INVALID_HEX);
      this.ghostWireMat.color.set('#f87171');
    }
    this.ghostGroup.visible = true;
  }

  setOverlaysVisible(visible: boolean): void {
    this.overlayGroup.visible = visible;
  }

  getMaxStepIndex(): number {
    return this.maxStepIndex;
  }

  getCurrentColorMode(): ColorMode {
    return this.currentColorMode;
  }

  getCurrentXrayMode(): boolean {
    return this.currentXrayMode;
  }

  /**
   * Resolves a Three.js Raycaster intersection hit (individual mesh OR InstancedMesh)
   * back to its visible PlacedItem.
   */
  resolveRaycastHit(hit: THREE.Intersection): PlacedItem | null {
    if (this.currentVisibleCount <= 0) return null;
    const obj = hit.object;

    if (hit.instanceId !== undefined && Array.isArray(obj.userData.batchItems)) {
      const item = (obj.userData.batchItems as PlacedItem[])[hit.instanceId];
      if (item && item.stepIndex <= this.currentVisibleCount) {
        return item;
      }
      return null;
    }

    const item = obj.userData.placedItem as PlacedItem | undefined;
    if (item && item.stepIndex <= this.currentVisibleCount) {
      return item;
    }
    return null;
  }

  dispose(): void {
    disposeSceneGroup(this.cargoGroup, this.shared.all);
    disposeSceneGroup(this.overlayGroup, this.shared.all);
    this.instancedBatches = [];
    this.individualEntries = [];
    this.edgeMaterials = [];
    this.pickables = [];
    this.placedItems = [];
    this.itemsById.clear();
  }
}

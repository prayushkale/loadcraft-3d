import type {
  BoxBounds,
  ContainerLoadResult,
  ContainerSpec,
  PlacedItem,
  RotationCode,
} from '@loadcraft/engine';
import type { CameraPreset } from './ViewportController';

export const MM_TO_M = 0.001;
export const BOX_INSET_MM = 0.5;

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface PalletLayoutMeters {
  totalX: number;
  totalY: number;
  totalZ: number;
  deckHeightM: number;
  deckTopBoardThicknessM: number;
  runnerHeightM: number;
  runnerWidthM: number;
  runnerOffsetsZ: [number, number, number];
  deckCenterOffsetY: number;
  cargoHeightM: number;
  cargoCenterOffsetY: number;
  visualFootprintX: number;
  visualFootprintZ: number;
}

export interface CylinderTransform {
  center: Vec3;
  rotation: Vec3;
  scale: Vec3;
  axis: 'x' | 'y' | 'z';
}

export interface TyreTransform {
  center: Vec3;
  rotation: Vec3;
  outerDiameterMm: number;
  rimDiameterMm: number;
  treadWidthMm: number;
  axis: 'x' | 'y' | 'z' | 'tilted_z';
}

export interface CameraPose {
  position: Vec3;
  target: Vec3;
}

export interface StepMilestone {
  stepLabel: string;
  placedCount: number;
  visibleStepIndex: number;
}

export function mmToMeters(mm: number): number {
  return mm * MM_TO_M;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function safeInsetMm(dimMm: number, insetMm: number): number {
  if (dimMm <= 0) return 0;
  return Math.min(insetMm, dimMm * 0.08);
}

/**
 * Exact SPEC §2.1 coordinate mapping:
 * mm -> meters, mesh center = ((x + dx/2)/1000, (y + dy/2)/1000, (z + dz/2)/1000).
 */
export function placedItemCenterMeters(bounds: BoxBounds): Vec3 {
  return {
    x: (bounds.x + bounds.dx * 0.5) * MM_TO_M,
    y: (bounds.y + bounds.dy * 0.5) * MM_TO_M,
    z: (bounds.z + bounds.dz * 0.5) * MM_TO_M,
  };
}

export function placedItemExtentsMeters(dims: Pick<BoxBounds, 'dx' | 'dy' | 'dz'>): Vec3 {
  return {
    x: Math.max(0.0005, dims.dx * MM_TO_M),
    y: Math.max(0.0005, dims.dy * MM_TO_M),
    z: Math.max(0.0005, dims.dz * MM_TO_M),
  };
}

/**
 * Computes visual box dimensions in meters with a tiny anti-z-fighting inset (~0.5 mm)
 * so touching adjacent cartons never shimmer or blend into each other.
 */
export function computeBoxVisualSizeMeters(
  dims: Pick<BoxBounds, 'dx' | 'dy' | 'dz'>,
  insetMm = BOX_INSET_MM,
): Vec3 {
  return {
    x: Math.max(0.0005, (dims.dx - safeInsetMm(dims.dx, insetMm)) * MM_TO_M),
    y: Math.max(0.0005, (dims.dy - safeInsetMm(dims.dy, insetMm)) * MM_TO_M),
    z: Math.max(0.0005, (dims.dz - safeInsetMm(dims.dz, insetMm)) * MM_TO_M),
  };
}

/**
 * Decomposes a placed pallet's AABB into a wooden base deck (3 bottom runners + top deck slats)
 * and the cargo body sitting flush on top, fitting strictly inside (dx, dy, dz).
 */
export function computePalletLayoutMeters(
  dims: Pick<BoxBounds, 'dx' | 'dy' | 'dz'>,
): PalletLayoutMeters {
  const totalX = Math.max(0.002, dims.dx * MM_TO_M);
  const totalY = Math.max(0.002, dims.dy * MM_TO_M);
  const totalZ = Math.max(0.002, dims.dz * MM_TO_M);

  const deckHeightM = clamp(Math.min(0.144, totalY * 0.22), Math.min(0.01, totalY * 0.15), totalY * 0.35);
  const cargoHeightM = Math.max(0.001, totalY - deckHeightM);

  const deckTopBoardThicknessM = deckHeightM * 0.3;
  const runnerHeightM = Math.max(0.001, deckHeightM - deckTopBoardThicknessM);

  const visualFootprintX = Math.max(0.001, (dims.dx - safeInsetMm(dims.dx, BOX_INSET_MM)) * MM_TO_M);
  const visualFootprintZ = Math.max(0.001, (dims.dz - safeInsetMm(dims.dz, BOX_INSET_MM)) * MM_TO_M);

  const runnerWidthM = clamp(Math.min(0.1, visualFootprintZ * 0.13), 0.01, visualFootprintZ * 0.22);
  const edgeOffset = Math.max(0, (visualFootprintZ - runnerWidthM) * 0.5);

  return {
    totalX,
    totalY,
    totalZ,
    deckHeightM,
    deckTopBoardThicknessM,
    runnerHeightM,
    runnerWidthM,
    runnerOffsetsZ: [-edgeOffset, 0, edgeOffset],
    deckCenterOffsetY: -(totalY - deckHeightM) * 0.5,
    cargoHeightM,
    cargoCenterOffsetY: (totalY - cargoHeightM) * 0.5,
    visualFootprintX,
    visualFootprintZ,
  };
}

export function cylinderAxisFromRotation(rotation: RotationCode): 'x' | 'y' | 'z' {
  switch (rotation) {
    case 'LWH':
    case 'WLH':
      return 'y';
    case 'LHW':
    case 'WHL':
      return 'z';
    case 'HLW':
    case 'HWL':
      return 'x';
  }
}

/**
 * Computes position, Euler rotation, and scale for a unit CylinderGeometry(r=0.5, h=1, axis=+Y)
 * so its world AABB equals (dx, dy, dz) minus tiny anti-z-fighting inset.
 */
export function computeCylinderTransform(item: PlacedItem): CylinderTransform {
  const center = placedItemCenterMeters(item);
  const axis = cylinderAxisFromRotation(item.rotation);
  const vis = computeBoxVisualSizeMeters(item, BOX_INSET_MM);

  if (axis === 'y') {
    return {
      center,
      axis,
      rotation: { x: 0, y: 0, z: 0 },
      scale: { x: vis.x, y: vis.y, z: vis.z },
    };
  }
  if (axis === 'z') {
    // Rotate +90° around X: local X -> +X, local Y -> +Z, local Z -> -Y
    return {
      center,
      axis,
      rotation: { x: Math.PI * 0.5, y: 0, z: 0 },
      scale: { x: vis.x, y: vis.z, z: vis.y },
    };
  }
  // axis === 'x': rotate +90° around Z: local X -> +Y, local Y -> -X, local Z -> +Z
  return {
    center,
    axis,
    rotation: { x: 0, y: 0, z: Math.PI * 0.5 },
    scale: { x: vis.y, y: vis.x, z: vis.z },
  };
}

/**
 * Computes hollow tyre dimensions (outerDiameterMm, rimDiameterMm, treadWidthMm) and rotation
 * for a base tyre lying flat in XZ with hole axis along +Y, guaranteeing that the resulting
 * 3D mesh fits cleanly inside and matches the placed item's world AABB (dx, dy, dz) for
 * horizontal, vertical (X or Z axis), and Bridgestone cross-laced tilted placements.
 */
export function computeTyreTransform(item: PlacedItem): TyreTransform {
  const center = placedItemCenterMeters(item);
  const minDim = Math.min(item.dx, item.dy, item.dz);
  const marginMm = Math.min(0.4, minDim * 0.01);
  const availX = Math.max(1, item.dx - marginMm);
  const availY = Math.max(1, item.dy - marginMm);
  const availZ = Math.max(1, item.dz - marginMm);

  const tiltDeg = item.tiltAngleDeg ?? 0;

  if (Math.abs(tiltDeg) > 0.01) {
    // Cross-laced tyres lean in the XY plane (rotating around Z axis from flat XZ baseline):
    // spanX = D*|cos(theta)| + T*|sin(theta)|, spanY = D*|sin(theta)| + T*|cos(theta)|, spanZ = D
    const tiltRad = (tiltDeg * Math.PI) / 180;
    const c = Math.abs(Math.cos(tiltRad));
    const s = Math.abs(Math.sin(tiltRad));

    const dCandidate = availZ;
    const tFromX = s > 1e-4 ? (availX - dCandidate * c) / s : Number.POSITIVE_INFINITY;
    const tFromY = c > 1e-4 ? (availY - dCandidate * s) / c : Number.POSITIVE_INFINITY;
    const tMax = Math.min(tFromX, tFromY);

    let outerDiameterMm: number;
    let treadWidthMm: number;

    if (Number.isFinite(tMax) && tMax >= dCandidate * 0.08) {
      outerDiameterMm = dCandidate;
      treadWidthMm = Math.min(tMax, dCandidate * 0.85);
    } else {
      // Fallback for tight/nested AABBs: pick largest realistic aspect-ratio tyre inside AABB
      const aspectRatio = 0.33;
      const dLimitX = availX / (c + aspectRatio * s);
      const dLimitY = availY / (s + aspectRatio * c);
      outerDiameterMm = Math.max(1, Math.min(availZ, dLimitX, dLimitY));
      treadWidthMm = Math.max(1, outerDiameterMm * aspectRatio);
    }

    const rimDiameterMm = clamp(
      item.rimDiameterMm ?? outerDiameterMm * 0.55,
      outerDiameterMm * 0.28,
      outerDiameterMm * 0.78,
    );

    return {
      center,
      axis: 'tilted_z',
      rotation: { x: 0, y: 0, z: tiltRad },
      outerDiameterMm,
      rimDiameterMm,
      treadWidthMm,
    };
  }

  // Non-tilted: infer hole axis from strictly shortest extent first (robust across solver conventions),
  // falling back to RotationCode when extents are nearly equal.
  const maxDim = Math.max(item.dx, item.dy, item.dz);
  let axis: 'x' | 'y' | 'z';
  if (minDim < maxDim * 0.92) {
    if (item.dy <= item.dx && item.dy <= item.dz) {
      axis = 'y';
    } else if (item.dx <= item.dy && item.dx <= item.dz) {
      axis = 'x';
    } else {
      axis = 'z';
    }
  } else {
    axis = cylinderAxisFromRotation(item.rotation);
  }

  let outerDiameterMm: number;
  let treadWidthMm: number;
  let rotation: Vec3;

  if (axis === 'y') {
    outerDiameterMm = Math.min(availX, availZ);
    treadWidthMm = availY;
    rotation = { x: 0, y: 0, z: 0 };
  } else if (axis === 'x') {
    outerDiameterMm = Math.min(availY, availZ);
    treadWidthMm = availX;
    rotation = { x: 0, y: 0, z: Math.PI * 0.5 };
  } else {
    outerDiameterMm = Math.min(availX, availY);
    treadWidthMm = availZ;
    rotation = { x: Math.PI * 0.5, y: 0, z: 0 };
  }

  const rimDiameterMm = clamp(
    item.rimDiameterMm ?? outerDiameterMm * 0.55,
    outerDiameterMm * 0.28,
    outerDiameterMm * 0.78,
  );

  return {
    center,
    axis,
    rotation,
    outerDiameterMm,
    rimDiameterMm,
    treadWidthMm,
  };
}

function normalizeVec3(v: Vec3): Vec3 {
  const len = Math.hypot(v.x, v.y, v.z) || 1;
  return { x: v.x / len, y: v.y / len, z: v.z / len };
}

function crossVec3(a: Vec3, b: Vec3): Vec3 {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

function dotVec3(a: Vec3, b: Vec3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

export interface CameraFramePadding {
  /** Extra length ahead of bulkhead X=0 (e.g. truck cab + gap in meters). */
  frontExtraM?: number;
  /** Extra depth below floor Y=0 (e.g. chassis + wheel height in meters). */
  bottomExtraM?: number;
}

/**
 * Computes exact camera position and orbit target for a container & preset using
 * full 8-corner bounding-box projection so every vehicle from a 7ft Tata Ace
 * to a 53ft Dry Van (including its 3D truck cab & wheels) fills ~78% of the viewport cleanly.
 */
export function computeCameraPresetPose(
  container: ContainerSpec,
  preset: CameraPreset,
  aspect: number,
  fovDeg: number,
  fillFraction = 0.78,
  framePadding?: CameraFramePadding,
): CameraPose {
  const L = Math.max(0.5, container.lengthMm * MM_TO_M);
  const H = Math.max(0.5, container.heightMm * MM_TO_M);
  const W = Math.max(0.5, container.widthMm * MM_TO_M);

  const frontExtra = Math.max(0, framePadding?.frontExtraM ?? 0);
  const bottomExtra = Math.max(0, framePadding?.bottomExtraM ?? 0);

  // Proportional padding for truck cab, open rear doors, wheels below floor, and tire-load arrows
  const padFront = frontExtra > 0 ? frontExtra + 0.35 : Math.min(0.25, L * 0.06);
  const padBack = Math.min(0.95, W * 0.38);
  const padBottom = bottomExtra > 0 ? bottomExtra + 0.25 : Math.min(0.36, H * 0.2);
  const padTop = Math.min(0.6, H * 0.22);
  const padSide = Math.min(0.65, W * 0.26);

  const minX = -padFront;
  const maxX = L + padBack;
  const minY = -padBottom;
  const maxY = H + padTop;
  const minZ = -padSide;
  const maxZ = W + padSide;

  const target: Vec3 = {
    x: (minX + maxX) * 0.5,
    y: Math.max(0.2, (minY + maxY) * 0.45),
    z: W * 0.5,
  };

  let rawDir: Vec3;
  switch (preset) {
    case 'iso':
      // Classic 3/4 front-right elevated view showing both the realistic truck cab (left) and cutaway cargo bay
      rawDir = { x: -0.42, y: 0.44, z: 0.96 };
      break;
    case 'side':
      rawDir = { x: 0, y: 0.06, z: 1 };
      break;
    case 'top':
      // Tiny +Z tilt avoids OrbitControls polar gimbal lock while keeping cab left & doors right
      rawDir = { x: 0, y: 0.998, z: 0.06 };
      break;
    case 'door':
      rawDir = { x: 1, y: 0.16, z: 0.06 };
      break;
    case 'rear_balance':
      rawDir = { x: 1, y: 0.22, z: 0.01 };
      break;
    case 'bulkhead':
      rawDir = { x: -0.92, y: 0.3, z: 0.42 };
      break;
  }

  const viewDir = normalizeVec3(rawDir); // from target toward camera
  const forward = { x: -viewDir.x, y: -viewDir.y, z: -viewDir.z };
  const worldUp: Vec3 =
    Math.abs(viewDir.y) > 0.99 ? { x: 0, y: 0, z: -1 } : { x: 0, y: 1, z: 0 };
  const right = normalizeVec3(crossVec3(forward, worldUp));
  const up = normalizeVec3(crossVec3(right, forward));

  const safeAspect = clamp(Number.isFinite(aspect) && aspect > 0 ? aspect : 16 / 10, 0.35, 4);
  const tanHalfV = Math.tan(((fovDeg * Math.PI) / 180) * 0.5);
  const tanHalfH = tanHalfV * safeAspect;
  const fill = clamp(fillFraction, 0.45, 0.95);

  const xs = [minX, maxX];
  const ys = [minY, maxY];
  const zs = [minZ, maxZ];

  let requiredDist = 1.5;
  for (const x of xs) {
    for (const y of ys) {
      for (const z of zs) {
        const rel: Vec3 = { x: x - target.x, y: y - target.y, z: z - target.z };
        const rx = Math.abs(dotVec3(rel, right));
        const ry = Math.abs(dotVec3(rel, up));
        const depthTowardCam = dotVec3(rel, viewDir);

        const distForH = depthTowardCam + rx / (tanHalfH * fill);
        const distForV = depthTowardCam + ry / (tanHalfV * fill);
        requiredDist = Math.max(requiredDist, distForH, distForV);
      }
    }
  }

  return {
    target,
    position: {
      x: target.x + viewDir.x * requiredDist,
      y: target.y + viewDir.y * requiredDist,
      z: target.z + viewDir.z * requiredDist,
    },
  };
}

/**
 * Selects up to `maxSteps` (default 6) evenly spaced progressive loading milestones
 * for warehouse PDF step-by-step diagrams, always ending on the complete load.
 */
export function selectStepMilestones(
  containerLoad: ContainerLoadResult,
  maxSteps = 6,
): StepMilestone[] {
  const { placed, stepGroups } = containerLoad;
  if (placed.length === 0 || maxSteps <= 0) {
    return [];
  }

  const total = placed.length;
  const maxStepIndex = placed.reduce((m, p) => Math.max(m, p.stepIndex), 0);

  if (stepGroups.length > 0) {
    const stepByInstance = new Map<string, number>();
    for (const p of placed) {
      stepByInstance.set(p.instanceId, p.stepIndex);
    }

    const sortedGroups = [...stepGroups].sort((a, b) => a.stepGroupId - b.stepGroupId);
    const candidates: Array<{ groupId: number; sku: string; placedCount: number; visibleStepIndex: number }> = [];
    let runningStepIndex = 0;

    for (const g of sortedGroups) {
      for (const id of g.instanceIds) {
        const idx = stepByInstance.get(id);
        if (idx !== undefined && idx > runningStepIndex) {
          runningStepIndex = idx;
        }
      }
      if (runningStepIndex === 0) {
        runningStepIndex = Math.min(maxStepIndex, (candidates[candidates.length - 1]?.visibleStepIndex ?? 0) + g.count);
      }
      const placedCount = placed.reduce(
        (acc, p) => acc + (p.stepIndex <= runningStepIndex ? 1 : 0),
        0,
      );
      if (placedCount > (candidates[candidates.length - 1]?.placedCount ?? 0)) {
        candidates.push({
          groupId: g.stepGroupId,
          sku: g.sku,
          placedCount,
          visibleStepIndex: runningStepIndex,
        });
      }
    }

    // Ensure final candidate reaches 100% of placed items
    const last = candidates[candidates.length - 1];
    if (!last || last.placedCount < total) {
      candidates.push({
        groupId: sortedGroups[sortedGroups.length - 1]?.stepGroupId ?? candidates.length + 1,
        sku: sortedGroups[sortedGroups.length - 1]?.sku ?? 'LOAD',
        placedCount: total,
        visibleStepIndex: maxStepIndex,
      });
    }

    const picked = sampleEvenly(candidates, maxSteps);
    return picked.map((entry, idx) => ({
      stepLabel:
        idx === picked.length - 1
          ? `Final · Step ${entry.groupId} (${entry.placedCount}/${total})`
          : `Step ${entry.groupId} · ${entry.sku} (${entry.placedCount}/${total})`,
      placedCount: entry.placedCount,
      visibleStepIndex: entry.visibleStepIndex,
    }));
  }

  // Fallback when no stepGroups are present
  const sortedSteps = Array.from(new Set(placed.map((p) => p.stepIndex))).sort((a, b) => a - b);
  const pickedSteps = sampleEvenly(sortedSteps, maxSteps);
  return pickedSteps.map((stepIdx, i) => {
    const count = placed.reduce((acc, p) => acc + (p.stepIndex <= stepIdx ? 1 : 0), 0);
    return {
      stepLabel:
        i === pickedSteps.length - 1
          ? `Final (${count}/${total} items)`
          : `Stage ${i + 1} (${count}/${total} items)`,
      placedCount: count,
      visibleStepIndex: stepIdx,
    };
  });
}

function sampleEvenly<T>(items: readonly T[], maxCount: number): T[] {
  if (items.length <= maxCount) {
    return [...items];
  }
  if (maxCount === 1) {
    return [items[items.length - 1]!];
  }
  const result: T[] = [];
  const usedIndices = new Set<number>();
  for (let i = 0; i < maxCount; i++) {
    const idx = Math.round((i * (items.length - 1)) / (maxCount - 1));
    if (!usedIndices.has(idx)) {
      usedIndices.add(idx);
      result.push(items[idx]!);
    }
  }
  return result;
}

import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { SharedUnitGeometries } from './containerMesh';
import type { Vehicle3DProfile } from './vehicleCatalog3d';

interface CachedGlbEntry {
  status: 'loading' | 'ready' | 'failed';
  scene: THREE.Group | null;
  promise: Promise<THREE.Group | null>;
}

const loader = new GLTFLoader();
const glbCache = new Map<string, CachedGlbEntry>();

/**
 * Loads and caches a GLB vehicle cab template once per session.
 * Returned templates are cloned per render; geometries/materials in the cache are retained
 * so switching presets never triggers redundant network fetches or leaks GPU buffers.
 */
export function loadCabGlbTemplate(url: string): Promise<THREE.Group | null> {
  const existing = glbCache.get(url);
  if (existing) {
    return existing.promise;
  }

  const entry: CachedGlbEntry = {
    status: 'loading',
    scene: null,
    promise: Promise.resolve(null),
  };

  entry.promise = new Promise<THREE.Group | null>((resolve) => {
    loader.load(
      url,
      (gltf) => {
        const root = gltf.scene;
        root.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.castShadow = true;
            obj.receiveShadow = true;
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            for (const mat of mats) {
              if (mat instanceof THREE.MeshStandardMaterial) {
                mat.roughness = Math.min(0.82, Math.max(0.28, mat.roughness));
                mat.metalness = Math.min(0.45, mat.metalness);
                mat.envMapIntensity = 0.85;
              }
            }
          }
        });
        entry.status = 'ready';
        entry.scene = root;
        resolve(root);
      },
      undefined,
      () => {
        entry.status = 'failed';
        entry.scene = null;
        resolve(null);
      },
    );
  });

  glbCache.set(url, entry);
  return entry.promise;
}

export function getCachedCabGlbSync(url: string): THREE.Group | null {
  const entry = glbCache.get(url);
  return entry?.status === 'ready' ? entry.scene : null;
}

/** Collects all geometries & materials owned by the GLB cache so disposeSceneGroup preserves them. */
export function collectCachedVehicleResources(): {
  geometries: Set<THREE.BufferGeometry>;
  materials: Set<THREE.Material>;
} {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  for (const entry of glbCache.values()) {
    if (!entry.scene) continue;
    entry.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        if (obj.geometry) geometries.add(obj.geometry);
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (m) materials.add(m);
        }
      }
    });
  }
  return { geometries, materials };
}

/**
 * Clones a cached GLB cab and normalizes its bounding box into LoadCraft world coordinates:
 * - Cab nose faces -X; rear vertical cab face sits flush at X = -profile.cabGapM
 * - Centered laterally at Z = containerWidthM / 2
 * - Bottom tires / bumper sit flush on the ground plane at Y = -profile.deckHeightM
 */
export function mountNormalizedCabGlb(
  template: THREE.Group,
  profile: Vehicle3DProfile,
  containerWidthM: number,
): THREE.Group {
  const wrapper = new THREE.Group();
  wrapper.name = `truck-cab-glb-${profile.cabArchetype ?? 'custom'}`;

  const clone = template.clone(true);
  clone.rotation.set(0, profile.cabYawRad, 0);
  clone.updateMatrixWorld(true);

  const rawBox = new THREE.Box3().setFromObject(clone);
  const rawSize = new THREE.Vector3();
  const rawCenter = new THREE.Vector3();
  rawBox.getSize(rawSize);
  rawBox.getCenter(rawCenter);

  if (rawSize.x < 1e-4 || rawSize.y < 1e-4 || rawSize.z < 1e-4) {
    return wrapper;
  }

  // Uniform scale anchored by target cab width & height so realistic truck proportions stay intact
  const scaleW = profile.cabWidthM / rawSize.z;
  const scaleH = profile.cabHeightM / rawSize.y;
  const scaleL = profile.cabLengthM / rawSize.x;
  const uniformScale = Math.min(scaleW * 1.06, scaleH * 1.08, scaleL * 1.15);

  clone.scale.setScalar(uniformScale);
  clone.updateMatrixWorld(true);

  const scaledBox = new THREE.Box3().setFromObject(clone);
  const scaledCenterZ = (scaledBox.min.z + scaledBox.max.z) * 0.5;

  // Position rear of cab at X = -profile.cabGapM, bottom at Y = -profile.deckHeightM, center Z = containerWidthM / 2
  clone.position.x += -profile.cabGapM - scaledBox.max.x;
  clone.position.y += -profile.deckHeightM - scaledBox.min.y;
  clone.position.z += containerWidthM * 0.5 - scaledCenterZ;

  wrapper.add(clone);
  return wrapper;
}

/**
 * Clean, high-craft procedural truck cab shown immediately while GLB loads (and as an offline fallback).
 * Strictly occupies X <= -profile.cabGapM, Y >= -profile.deckHeightM, centered on Z = containerWidthM / 2.
 */
export function buildProceduralCabFallback(
  profile: Vehicle3DProfile,
  containerWidthM: number,
  shared: SharedUnitGeometries,
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'truck-cab-procedural';

  const groundY = -profile.deckHeightM;
  const cabL = profile.cabLengthM;
  const cabW = profile.cabWidthM;
  const cabH = profile.cabHeightM;
  const rearX = -profile.cabGapM;
  const zMid = containerWidthM * 0.5;
  const wheelR = Math.max(0.24, profile.wheelRadiusM);
  const isLongNose = profile.cabArchetype === 'na-tractor' || profile.cabArchetype === 'in-bolero';

  const paintMat = new THREE.MeshStandardMaterial({
    color: profile.cabColorHex,
    roughness: 0.36,
    metalness: 0.28,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#1e293b',
    roughness: 0.14,
    metalness: 0.65,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: '#27303f',
    roughness: 0.72,
    metalness: 0.25,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: '#cbd5e1',
    roughness: 0.22,
    metalness: 0.85,
  });
  const lampMat = new THREE.MeshStandardMaterial({
    color: '#fef3c7',
    emissive: '#fbbf24',
    emissiveIntensity: 0.35,
    roughness: 0.2,
  });

  const addPart = (
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
  ): THREE.Mesh => {
    const m = new THREE.Mesh(shared.unitBoxGeo, mat);
    m.position.set(x, y, z);
    m.scale.set(sx, sy, sz);
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
    return m;
  };

  const baseY = groundY + wheelR * 0.78;
  const bodyH = Math.max(1.0, cabH - wheelR * 0.78);

  if (isLongNose) {
    // Conventional bonneted cab (Freightliner Cascadia / Mahindra Bolero)
    const cabinL = cabL * 0.54;
    const hoodL = cabL * 0.46;
    const hoodH = bodyH * 0.48;
    // Main cabin
    addPart(paintMat, rearX - cabinL * 0.5, baseY + bodyH * 0.5, zMid, cabinL, bodyH, cabW);
    // Hood
    addPart(paintMat, rearX - cabinL - hoodL * 0.5, baseY + hoodH * 0.5, zMid, hoodL, hoodH, cabW * 0.84);
    // Windshield
    addPart(glassMat, rearX - cabinL - 0.01, baseY + bodyH * 0.72, zMid, 0.05, bodyH * 0.34, cabW * 0.86);
    // Side windows
    addPart(glassMat, rearX - cabinL * 0.52, baseY + bodyH * 0.72, zMid, cabinL * 0.62, bodyH * 0.32, cabW + 0.015);
    // Grille
    addPart(chromeMat, rearX - cabL - 0.01, baseY + hoodH * 0.48, zMid, 0.04, hoodH * 0.68, cabW * 0.52);
  } else {
    // Forward-control cab-over (Scania / Eicher / Tata Prima / Tata Ace)
    addPart(paintMat, rearX - cabL * 0.5, baseY + bodyH * 0.5, zMid, cabL, bodyH, cabW);
    // Roof aero deflector on heavy tractors
    if (profile.chassisType === 'tractor_semitrailer') {
      addPart(paintMat, rearX - cabL * 0.34, baseY + bodyH + 0.18, zMid, cabL * 0.62, 0.36, cabW * 0.94);
    }
    // Windshield
    addPart(glassMat, rearX - cabL - 0.01, baseY + bodyH * 0.68, zMid, 0.05, bodyH * 0.38, cabW * 0.88);
    // Side windows
    addPart(glassMat, rearX - cabL * 0.56, baseY + bodyH * 0.68, zMid, cabL * 0.58, bodyH * 0.34, cabW + 0.015);
    // Front grille slats
    addPart(trimMat, rearX - cabL - 0.01, baseY + bodyH * 0.3, zMid, 0.04, bodyH * 0.28, cabW * 0.76);
  }

  // Front bumper
  const bumperH = Math.max(0.18, wheelR * 0.55);
  addPart(trimMat, rearX - cabL - 0.04, baseY + bumperH * 0.25, zMid, 0.14, bumperH, cabW * 1.02);

  // Headlights
  const lampW = cabW * 0.16;
  const lampH = bumperH * 0.62;
  for (const side of [-1, 1]) {
    addPart(
      lampMat,
      rearX - cabL - 0.06,
      baseY + bumperH * 0.48,
      zMid + side * (cabW * 0.34),
      0.06,
      lampH,
      lampW,
    );
    // Side mirrors
    addPart(
      trimMat,
      rearX - cabL * 0.84,
      baseY + bodyH * 0.68,
      zMid + side * (cabW * 0.58),
      0.09,
      bodyH * 0.24,
      0.06,
    );
  }

  return group;
}

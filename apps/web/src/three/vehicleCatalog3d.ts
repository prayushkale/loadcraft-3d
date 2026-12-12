import type { ContainerSpec, VehicleChassisType } from '@loadcraft/engine';
import { inferChassisType } from '@loadcraft/engine';
import { MM_TO_M } from './geometryMath';

export type CabArchetypeId =
  | 'eu-tractor'
  | 'na-tractor'
  | 'in-heavy-hcv'
  | 'in-medium-lcv'
  | 'in-bolero'
  | 'in-ace';

export type BodyVisualStyle = 'corrugated_iso' | 'reefer_iso' | 'dry_van' | 'india_box' | 'pickup_bed';

export interface Vehicle3DProfile {
  chassisType: VehicleChassisType;
  bodyStyle: BodyVisualStyle;
  cabArchetype: CabArchetypeId | null;
  cabGlbUrl: string | null;
  /** Default Y-axis yaw correction (radians) so the GLB cab nose faces -X cleanly. */
  cabYawRad: number;
  /** Physical cab length ahead of X=0 bulkhead in meters. */
  cabLengthM: number;
  /** Physical cab width in meters. */
  cabWidthM: number;
  /** Physical cab total height from ground to roof in meters. */
  cabHeightM: number;
  /** Clearance gap between cab rear wall and cargo front bulkhead (X=0). */
  cabGapM: number;
  /** Height of cargo deck floor (Y=0) above ground plane in meters. */
  deckHeightM: number;
  /** Outer radius of wheels in meters. */
  wheelRadiusM: number;
  /** Paint color used for procedural fallback cab & chassis accents. */
  cabColorHex: string;
  /** Exterior body corrugated wall tint. */
  bodyWallHex: string;
  /** Whether the GLB cab already includes sculpted front steer wheels. */
  glbIncludesFrontWheels: boolean;
}

const CAB_URLS: Record<CabArchetypeId, string> = {
  'eu-tractor': '/models/vehicles/cab-eu-tractor.glb',
  'na-tractor': '/models/vehicles/cab-na-tractor.glb',
  'in-heavy-hcv': '/models/vehicles/cab-in-heavy-hcv.glb',
  'in-medium-lcv': '/models/vehicles/cab-in-medium-lcv.glb',
  'in-bolero': '/models/vehicles/cab-in-bolero.glb',
  'in-ace': '/models/vehicles/cab-in-ace.glb',
};

/**
 * Calibration table for each generated GLB cab's forward-axis orientation.
 * Updated after inspecting the generated fal-ai/trellis GLBs so every cab nose points along -X.
 */
export const CAB_YAW_RAD: Record<CabArchetypeId, number> = {
  'eu-tractor': Math.PI / 2,
  'na-tractor': -Math.PI / 2,
  'in-heavy-hcv': Math.PI / 2,
  'in-medium-lcv': 0,
  'in-bolero': -Math.PI / 2,
  'in-ace': Math.PI / 2,
};

export function resolveVehicle3DProfile(
  container: ContainerSpec,
  mountIsoOnTrailer = false,
): Vehicle3DProfile {
  const chassisType = inferChassisType(container, mountIsoOnTrailer);
  const W = Math.max(1.2, container.widthMm * MM_TO_M);
  const H = Math.max(1.2, container.heightMm * MM_TO_M);
  const id = container.id;

  // 1. Standalone Global ISO Container (no tractor cab, resting on yard floor / bolster pads)
  if (chassisType === 'iso_container') {
    const isReefer = id.includes('reefer');
    return {
      chassisType,
      bodyStyle: isReefer ? 'reefer_iso' : 'corrugated_iso',
      cabArchetype: null,
      cabGlbUrl: null,
      cabYawRad: 0,
      cabLengthM: 0,
      cabWidthM: W,
      cabHeightM: H,
      cabGapM: 0,
      deckHeightM: 0.16,
      wheelRadiusM: 0,
      cabColorHex: '#334155',
      bodyWallHex: isReefer ? '#e2e8f0' : '#cbd5e1',
      glbIncludesFrontWheels: false,
    };
  }

  // 2. North American 53ft Dry Van (Conventional long-nose sleeper tractor)
  if (id === 'na-53ft-dry') {
    const archetype: CabArchetypeId = 'na-tractor';
    return {
      chassisType: 'tractor_semitrailer',
      bodyStyle: 'dry_van',
      cabArchetype: archetype,
      cabGlbUrl: CAB_URLS[archetype],
      cabYawRad: CAB_YAW_RAD[archetype],
      cabLengthM: 4.85,
      cabWidthM: Math.min(2.58, W * 1.0),
      cabHeightM: 3.85,
      cabGapM: 0.42,
      deckHeightM: 1.24,
      wheelRadiusM: 0.51,
      cabColorHex: '#1e3a5f',
      bodyWallHex: '#dbe2ea',
      glbIncludesFrontWheels: true,
    };
  }

  // 3. European 13.6m Mega OR Global ISO Container mounted on Semitrailer chassis
  if (chassisType === 'tractor_semitrailer') {
    const archetype: CabArchetypeId = 'eu-tractor';
    const isReefer = id.includes('reefer');
    const isIso = container.region === 'global_iso';
    return {
      chassisType: 'tractor_semitrailer',
      bodyStyle: isReefer ? 'reefer_iso' : isIso ? 'corrugated_iso' : 'dry_van',
      cabArchetype: archetype,
      cabGlbUrl: CAB_URLS[archetype],
      cabYawRad: CAB_YAW_RAD[archetype],
      cabLengthM: 2.95,
      cabWidthM: Math.min(2.52, W * 1.02),
      cabHeightM: 3.62,
      cabGapM: 0.45,
      deckHeightM: 1.18,
      wheelRadiusM: 0.49,
      cabColorHex: '#1d4ed8',
      bodyWallHex: isReefer ? '#e2e8f0' : '#d5dce4',
      glbIncludesFrontWheels: true,
    };
  }

  // 4. India 7ft Mini Truck (Tata Ace)
  if (id === 'in-7ft-ace' || container.lengthMm <= 2250) {
    const archetype: CabArchetypeId = 'in-ace';
    return {
      chassisType: 'rigid_truck',
      bodyStyle: 'pickup_bed',
      cabArchetype: archetype,
      cabGlbUrl: CAB_URLS[archetype],
      cabYawRad: CAB_YAW_RAD[archetype],
      cabLengthM: 1.48,
      cabWidthM: Math.min(1.52, W * 0.98),
      cabHeightM: 1.88,
      cabGapM: 0.12,
      deckHeightM: 0.64,
      wheelRadiusM: 0.27,
      cabColorHex: '#f1f5f9',
      bodyWallHex: '#d4dbe3',
      glbIncludesFrontWheels: true,
    };
  }

  // 5. India 8ft Pickup (Mahindra Bolero)
  if (id === 'in-8ft-pickup' || container.lengthMm <= 2700) {
    const archetype: CabArchetypeId = 'in-bolero';
    return {
      chassisType: 'rigid_truck',
      bodyStyle: 'pickup_bed',
      cabArchetype: archetype,
      cabGlbUrl: CAB_URLS[archetype],
      cabYawRad: CAB_YAW_RAD[archetype],
      cabLengthM: 1.98,
      cabWidthM: Math.min(1.68, W * 1.04),
      cabHeightM: 1.94,
      cabGapM: 0.14,
      deckHeightM: 0.72,
      wheelRadiusM: 0.32,
      cabColorHex: '#e8ecf0',
      bodyWallHex: '#d4dbe3',
      glbIncludesFrontWheels: true,
    };
  }

  // 6. India 32ft SXL / SXL HC / MXL / MXL HC Heavy Trucks
  if (id.includes('32ft') || container.lengthMm >= 8500) {
    const archetype: CabArchetypeId = 'in-heavy-hcv';
    return {
      chassisType: 'rigid_truck',
      bodyStyle: 'india_box',
      cabArchetype: archetype,
      cabGlbUrl: CAB_URLS[archetype],
      cabYawRad: CAB_YAW_RAD[archetype],
      cabLengthM: 2.38,
      cabWidthM: Math.min(2.48, W * 0.99),
      cabHeightM: 3.15,
      cabGapM: 0.2,
      deckHeightM: 1.12,
      wheelRadiusM: 0.48,
      cabColorHex: '#f1f5f9',
      bodyWallHex: '#d5dde5',
      glbIncludesFrontWheels: true,
    };
  }

  // 7. India 14ft / 17ft / 19ft / 20ft / 22ft Medium LCV/ICV Trucks (and generic custom trucks)
  const archetype: CabArchetypeId = 'in-medium-lcv';
  return {
    chassisType: 'rigid_truck',
    bodyStyle: 'india_box',
    cabArchetype: archetype,
    cabGlbUrl: CAB_URLS[archetype],
    cabYawRad: CAB_YAW_RAD[archetype],
    cabLengthM: 2.02,
    cabWidthM: Math.min(2.26, W * 0.98),
    cabHeightM: 2.68,
    cabGapM: 0.16,
    deckHeightM: 0.92,
    wheelRadiusM: 0.4,
    cabColorHex: '#d97706',
    bodyWallHex: '#d5dde5',
    glbIncludesFrontWheels: true,
  };
}

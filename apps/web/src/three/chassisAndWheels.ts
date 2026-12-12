import * as THREE from 'three';
import type { AxleStationLoad, ContainerSpec, DetailedAxleLoadResult } from '@loadcraft/engine';
import type { SharedUnitGeometries } from './containerMesh';
import { MM_TO_M } from './geometryMath';
import { resolveAxleColorHex } from './palette';
import type { Vehicle3DProfile } from './vehicleCatalog3d';

/**
 * Builds the physical steel undercarriage, ladder frame rails, rear bumper, side guards,
 * fifth-wheel/landing gear (for semitrailers), and realistic multi-part 3D truck wheels
 * aligned strictly to every physical AxleStationLoad coordinate.
 */
export function buildChassisAndWheelsGroup(
  container: ContainerSpec,
  profile: Vehicle3DProfile,
  detailedAxles: DetailedAxleLoadResult,
  tireLoadActive: boolean,
  hasLoadedCabGlb: boolean,
  shared: SharedUnitGeometries,
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'vehicle-chassis-wheels';

  const L = Math.max(0.5, container.lengthMm * MM_TO_M);
  const W = Math.max(0.5, container.widthMm * MM_TO_M);
  const deckH = profile.deckHeightM;
  const groundY = -deckH;
  const floorThickness = 0.055;

  // Standalone ISO container rests on corner casting blocks directly on yard concrete
  if (profile.chassisType === 'iso_container') {
    const padMat = new THREE.MeshStandardMaterial({
      color: '#334155',
      roughness: 0.6,
      metalness: 0.55,
    });
    const padH = Math.max(0.06, deckH - floorThickness);
    const padY = -floorThickness - padH * 0.5;
    for (const px of [0.14, L - 0.14]) {
      for (const pz of [0.12, W - 0.12]) {
        const pad = new THREE.Mesh(shared.unitBoxGeo, padMat);
        pad.position.set(px, padY, pz);
        pad.scale.set(0.28, padH, 0.24);
        pad.castShadow = true;
        pad.receiveShadow = true;
        group.add(pad);
      }
    }
    return group;
  }

  const wheelR = Math.max(0.24, profile.wheelRadiusM);
  const axleY = groundY + wheelR;

  const steelMat = new THREE.MeshStandardMaterial({
    color: '#26303c',
    roughness: 0.52,
    metalness: 0.62,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: '#1b232c',
    roughness: 0.65,
    metalness: 0.45,
  });
  const alloyMat = new THREE.MeshStandardMaterial({
    color: '#cbd5e1',
    roughness: 0.3,
    metalness: 0.78,
  });
  const tireMat = new THREE.MeshStandardMaterial({
    color: '#1a1e24',
    roughness: 0.9,
    metalness: 0.04,
  });
  const guardMat = new THREE.MeshStandardMaterial({
    color: '#94a3b8',
    roughness: 0.42,
    metalness: 0.55,
  });
  const tailRedMat = new THREE.MeshStandardMaterial({
    color: '#dc2626',
    emissive: '#991b1b',
    emissiveIntensity: 0.35,
    roughness: 0.25,
  });

  const addBox = (
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    castShadow = true,
  ): void => {
    const mesh = new THREE.Mesh(shared.unitBoxGeo, mat);
    mesh.position.set(x, y, z);
    mesh.scale.set(sx, sy, sz);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    group.add(mesh);
  };

  // 1. Longitudinal steel ladder chassis rails running from cab interface to rear overhang
  const railStartX = -profile.cabGapM - (profile.chassisType === 'tractor_semitrailer' ? 1.15 : 0.65);
  const railEndX = L + 0.06;
  const railLen = railEndX - railStartX;
  const railCenterX = (railStartX + railEndX) * 0.5;
  const railH = Math.min(0.24, Math.max(0.11, deckH * 0.22));
  const railY = -floorThickness - railH * 0.55;
  const railOffsetZ = W * 0.28;

  for (const rz of [W * 0.5 - railOffsetZ, W * 0.5 + railOffsetZ]) {
    addBox(steelMat, railCenterX, railY, rz, railLen, railH, 0.075);
  }

  // Transverse structural cross-members every ~1.8m
  const crossCount = Math.max(3, Math.floor(L / 1.8));
  for (let i = 0; i <= crossCount; i++) {
    const cx = (i / crossCount) * (L - 0.3) + 0.15;
    addBox(darkMetalMat, cx, railY + railH * 0.2, W * 0.5, 0.07, railH * 0.55, W * 0.94, false);
  }

  // 2. Rear underrun bumper + taillight pods at X = L
  const bumperY = groundY + Math.max(0.32, wheelR * 0.72);
  addBox(steelMat, L + 0.05, bumperY, W * 0.5, 0.1, 0.13, W * 0.96);
  for (const lz of [0.22, W - 0.22]) {
    addBox(tailRedMat, L + 0.1, bumperY + 0.02, lz, 0.03, 0.09, 0.26, false);
  }

  // 3. Semitrailer landing legs & kingpin fifth-wheel coupling
  if (profile.chassisType === 'tractor_semitrailer') {
    const legX = Math.min(L * 0.26, 2.8);
    const legH = Math.max(0.35, deckH - floorThickness - 0.18);
    const legY = -floorThickness - legH * 0.5;
    for (const lz of [W * 0.24, W * 0.76]) {
      addBox(darkMetalMat, legX, legY, lz, 0.14, legH, 0.14);
      addBox(steelMat, legX, legY - legH * 0.5, lz, 0.32, 0.04, 0.24);
    }
    // Fifth-wheel saddle at drive axle
    const driveStation = detailedAxles.stations.find((s) => s.kind === 'drive');
    if (driveStation) {
      const dx = driveStation.xMm * MM_TO_M;
      addBox(darkMetalMat, dx, railY - railH * 0.35, W * 0.5, 0.78, 0.09, 0.86);
    }
  }

  // 4. Side underrun bars & fuel tank between front and rear axles (for medium/heavy trucks)
  const rearStations = detailedAxles.stations.filter((s) => s.kind !== 'steer');
  const firstRearX = rearStations.length > 0 ? Math.min(...rearStations.map((s) => s.xMm * MM_TO_M)) : L * 0.75;
  if (L >= 4.0 && firstRearX > 2.2) {
    const guardStart = profile.chassisType === 'tractor_semitrailer' ? Math.min(L * 0.3, 3.2) : 0.85;
    const guardEnd = firstRearX - wheelR - 0.35;
    if (guardEnd - guardStart > 1.0) {
      const gx = (guardStart + guardEnd) * 0.5;
      const glen = guardEnd - guardStart;
      for (const gz of [0.05, W - 0.05]) {
        addBox(guardMat, gx, bumperY + 0.12, gz, glen, 0.06, 0.035, false);
        addBox(guardMat, gx, bumperY + 0.28, gz, glen, 0.06, 0.035, false);
      }
    }
    // Diesel fuel tank on rigid trucks
    if (profile.chassisType === 'rigid_truck' && firstRearX > 2.6) {
      const tankLen = Math.min(1.15, (firstRearX - 1.4) * 0.5);
      addBox(darkMetalMat, 1.35, railY - 0.14, W - 0.28, tankLen, 0.36, 0.38);
    }
  }

  // 5. Realistic Multi-Part Wheel & Axle Assemblies at every AxleStationLoad
  const addWheelAssembly = (
    station: AxleStationLoad,
    skipWheelMesh: boolean,
  ): void => {
    if (skipWheelMesh) return;

    const xPos = station.xMm * MM_TO_M;
    const statusHex = resolveAxleColorHex(station.utilizationPct, station.status === 'overloaded');

    // Horizontal solid axle tube
    const axleTube = new THREE.Mesh(shared.unitCylinderGeo, darkMetalMat);
    axleTube.rotation.x = Math.PI * 0.5;
    axleTube.position.set(xPos, axleY, W * 0.5);
    axleTube.scale.set(wheelR * 0.24, W * 0.86, wheelR * 0.24);
    group.add(axleTube);

    // Suspension struts linking axle tube to ladder rails
    const suspH = Math.max(0.08, railY - axleY);
    for (const sz of [W * 0.5 - railOffsetZ, W * 0.5 + railOffsetZ]) {
      addBox(darkMetalMat, xPos, axleY + suspH * 0.5, sz, wheelR * 0.24, suspH, 0.12, false);
    }

    const tireW = station.dualTires ? Math.min(0.24, W * 0.1) : Math.min(0.28, W * 0.12);
    const rimR = wheelR * 0.56;
    const hubR = wheelR * 0.26;
    const statusRingMat = tireLoadActive
      ? new THREE.MeshStandardMaterial({
          color: statusHex,
          emissive: statusHex,
          emissiveIntensity: 0.45,
          roughness: 0.35,
          metalness: 0.2,
        })
      : null;

    const buildSingleWheel = (zPos: number, outerSign: -1 | 1): void => {
      // Main rubber tire
      const tire = new THREE.Mesh(shared.unitCylinderGeo, tireMat);
      tire.rotation.x = Math.PI * 0.5;
      tire.position.set(xPos, axleY, zPos);
      tire.scale.set(wheelR * 2, tireW, wheelR * 2);
      tire.castShadow = true;
      tire.receiveShadow = true;
      group.add(tire);

      // Steel/alloy rim face on outer side
      const rim = new THREE.Mesh(shared.unitCylinderGeo, alloyMat);
      rim.rotation.x = Math.PI * 0.5;
      rim.position.set(xPos, axleY, zPos + outerSign * (tireW * 0.08));
      rim.scale.set(rimR * 2, tireW * 0.92, rimR * 2);
      group.add(rim);

      // Center hubcap
      const hub = new THREE.Mesh(shared.unitCylinderGeo, statusRingMat ?? steelMat);
      hub.rotation.x = Math.PI * 0.5;
      hub.position.set(xPos, axleY, zPos + outerSign * (tireW * 0.14));
      hub.scale.set(hubR * 2, tireW * 0.92, hubR * 2);
      group.add(hub);
    };

    const outerLeftZ = Math.max(tireW * 0.55, 0.08);
    const outerRightZ = W - outerLeftZ;

    if (station.dualTires) {
      const innerGap = tireW + 0.045;
      buildSingleWheel(outerLeftZ, -1);
      buildSingleWheel(outerLeftZ + innerGap, -1);
      buildSingleWheel(outerRightZ, 1);
      buildSingleWheel(outerRightZ - innerGap, 1);
    } else {
      buildSingleWheel(outerLeftZ, -1);
      buildSingleWheel(outerRightZ, 1);
    }

    // Subtle fender / mudguard arch above rear tires
    if (station.kind !== 'steer') {
      const fenderW = station.dualTires ? tireW * 2.3 : tireW * 1.3;
      const fenderY = Math.min(-floorThickness - 0.04, axleY + wheelR + 0.05);
      for (const fz of [outerLeftZ + (station.dualTires ? tireW * 0.55 : 0), outerRightZ - (station.dualTires ? tireW * 0.55 : 0)]) {
        addBox(darkMetalMat, xPos, fenderY, fz, wheelR * 2.15, 0.035, fenderW, false);
      }
    }
  };

  for (const station of detailedAxles.stations) {
    // If a loaded GLB cab already sculpts the front steer wheels inside the cab mesh, avoid overlapping duplicate steer tires
    const skipFrontSteer = station.kind === 'steer' && hasLoadedCabGlb && profile.glbIncludesFrontWheels;
    addWheelAssembly(station, skipFrontSteer);
  }

  return group;
}

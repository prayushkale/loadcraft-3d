import type {
  AxleLoadResult,
  AxleStationLoad,
  AxleStationSpec,
  CenterOfGravity,
  ContainerSpec,
  DetailedAxleLoadResult,
  PlacedItem,
  VehicleChassisType,
} from './types';

function equilibrium(placed: readonly PlacedItem[], container: ContainerSpec): { cog: CenterOfGravity; axle: AxleLoadResult } {
  const { axleSpec: spec } = container;
  const wheelbase = spec.rearAxleXMm - spec.frontAxleXMm;
  function rearReaction(xMm: number, kg: number): number {
    // Coincident or reversed axle coordinates cannot define a lever arm. Split the gross mass evenly.
    if (wheelbase <= 0) return kg / 2;
    const fraction = (xMm - spec.frontAxleXMm) / wheelbase;
    return Math.max(0, Math.min(1.25, fraction)) * kg;
  }

  let mass = 0, momentX = 0, momentY = 0, momentZ = 0, cargoRearKg = 0;
  for (const p of placed) {
    const x = p.x + p.dx / 2;
    mass += p.weightKg;
    momentX += p.weightKg * x;
    momentY += p.weightKg * (p.y + p.dy / 2);
    momentZ += p.weightKg * (p.z + p.dz / 2);
    cargoRearKg += rearReaction(x, p.weightKg);
  }
  const xMm = mass > 0 ? momentX / mass : container.lengthMm / 2;
  const yMm = mass > 0 ? momentY / mass : container.heightMm / 2;
  const zMm = mass > 0 ? momentZ / mass : container.widthMm / 2;
  const longitudinalPct = container.lengthMm > 0 ? xMm / container.lengthMm * 100 : 50;
  const lateralOffsetPct = container.widthMm > 0 ? (zMm - container.widthMm / 2) / container.widthMm * 100 : 0;

  const cargoFrontKg = mass - cargoRearKg;
  const tareRearKg = rearReaction(spec.tareCogXMm, spec.tareWeightKg);
  const totalFrontKg = cargoFrontKg + (spec.tareWeightKg - tareRearKg);
  const totalRearKg = cargoRearKg + tareRearKg;
  const frontUtilizationPct = totalFrontKg === 0 ? 0 : totalFrontKg / spec.maxFrontAxleKg * 100;
  const rearUtilizationPct = totalRearKg === 0 ? 0 : totalRearKg / spec.maxRearAxleKg * 100;
  const frontOverloaded = totalFrontKg > spec.maxFrontAxleKg;
  const rearOverloaded = totalRearKg > spec.maxRearAxleKg;
  const overloaded = frontOverloaded || rearOverloaded;
  const warn = frontUtilizationPct >= 90 || rearUtilizationPct >= 90 || Math.abs(lateralOffsetPct) > 12;
  const isBalanced = mass === 0 || (!overloaded && Math.abs(lateralOffsetPct) <= 10
    && xMm >= spec.frontAxleXMm && xMm <= spec.rearAxleXMm);
  return {
    cog: { xMm, yMm, zMm, longitudinalPct, lateralOffsetPct, isBalanced },
    axle: { cargoFrontKg, cargoRearKg, totalFrontKg, totalRearKg, frontUtilizationPct, rearUtilizationPct,
      frontOverloaded, rearOverloaded, status: overloaded ? 'overloaded' : warn ? 'warning' : 'safe' },
  };
}

export function inferChassisType(container: ContainerSpec, mountIsoOnTrailer = false): VehicleChassisType {
  if (container.axleSpec.chassisType) {
    if (container.axleSpec.chassisType === 'iso_container' && mountIsoOnTrailer) {
      return 'tractor_semitrailer';
    }
    return container.axleSpec.chassisType;
  }
  if (container.region === 'global_iso') {
    return mountIsoOnTrailer ? 'tractor_semitrailer' : 'iso_container';
  }
  if (container.region === 'na_eu_trailer') {
    return 'tractor_semitrailer';
  }
  return 'rigid_truck';
}

export function resolveAxleStations(container: ContainerSpec, mountIsoOnTrailer = false): AxleStationSpec[] {
  const { axleSpec: spec } = container;
  const chassisType = inferChassisType(container, mountIsoOnTrailer);

  // If explicit stations exist and we are not overriding an ISO container onto a trailer, use them.
  if (spec.axleStations && spec.axleStations.length > 0 && !(spec.chassisType === 'iso_container' && mountIsoOnTrailer)) {
    return [...spec.axleStations];
  }

  if (chassisType === 'tractor_semitrailer') {
    const isTridem = container.id === 'eu-136m-mega' || (container.region === 'global_iso' && container.lengthMm >= 10000);
    const rearCount = isTridem ? 3 : 2;
    const spacingMm = 1310;
    const steerMax = Math.round(spec.maxFrontAxleKg * 0.42);
    const driveMax = Math.max(1, spec.maxFrontAxleKg - steerMax);
    const rearPerMax = Math.max(1, Math.round(spec.maxRearAxleKg / rearCount));

    const stations: AxleStationSpec[] = [
      {
        id: 'steer',
        label: 'Front Steer',
        kind: 'steer',
        xMm: -1950,
        maxKg: steerMax,
        dualTires: false,
        group: 'front',
      },
      {
        id: 'drive',
        label: 'Drive Axle',
        kind: 'drive',
        xMm: Math.min(spec.frontAxleXMm, 1100),
        maxKg: driveMax,
        dualTires: true,
        group: 'front',
      },
    ];

    const centerX = spec.rearAxleXMm;
    const startX = centerX - ((rearCount - 1) * spacingMm) / 2;
    for (let i = 0; i < rearCount; i++) {
      stations.push({
        id: `rear-${i + 1}`,
        label: rearCount > 1 ? `Trailer Axle ${i + 1}` : 'Trailer Axle',
        kind: 'trailer',
        xMm: Math.round(startX + i * spacingMm),
        maxKg: rearPerMax,
        dualTires: !isTridem,
        group: 'rear',
      });
    }
    return stations;
  }

  if (chassisType === 'rigid_truck') {
    const isMultiRear = container.id.includes('-mxl');
    const isSmall = container.lengthMm <= 2600;
    const rearCount = isMultiRear ? 2 : 1;
    const spacingMm = 1350;
    const rearPerMax = Math.max(1, Math.round(spec.maxRearAxleKg / rearCount));
    const frontX = isSmall ? -520 : Math.min(-450, -Math.round(container.widthMm * 0.28));

    const stations: AxleStationSpec[] = [
      {
        id: 'steer',
        label: 'Front Steer',
        kind: 'steer',
        xMm: frontX,
        maxKg: spec.maxFrontAxleKg,
        dualTires: false,
        group: 'front',
      },
    ];

    const centerX = spec.rearAxleXMm;
    const startX = centerX - ((rearCount - 1) * spacingMm) / 2;
    for (let i = 0; i < rearCount; i++) {
      stations.push({
        id: `rear-${i + 1}`,
        label: rearCount > 1 ? `Rear Axle ${i + 1}` : 'Rear Drive',
        kind: 'drive',
        xMm: Math.round(startX + i * spacingMm),
        maxKg: rearPerMax,
        dualTires: !isSmall,
        group: 'rear',
      });
    }
    return stations;
  }

  // Standalone ISO container support stations (front & rear twistlock/bolster zones)
  return [
    {
      id: 'front-support',
      label: 'Front Support',
      kind: 'trailer',
      xMm: spec.frontAxleXMm,
      maxKg: spec.maxFrontAxleKg,
      dualTires: false,
      group: 'front',
    },
    {
      id: 'rear-support',
      label: 'Rear Support',
      kind: 'trailer',
      xMm: spec.rearAxleXMm,
      maxKg: spec.maxRearAxleKg,
      dualTires: false,
      group: 'rear',
    },
  ];
}

function stationStatus(utilizationPct: number, overloaded: boolean): 'safe' | 'warning' | 'overloaded' {
  if (overloaded || utilizationPct > 100) return 'overloaded';
  if (utilizationPct >= 90) return 'warning';
  return 'safe';
}

export function computeDetailedAxleLoads(
  placed: readonly PlacedItem[],
  container: ContainerSpec,
  opts?: { mountIsoOnTrailer?: boolean },
): DetailedAxleLoadResult {
  const { cog, axle } = equilibrium(placed, container);
  const mountIsoOnTrailer = Boolean(opts?.mountIsoOnTrailer);
  const chassisType = inferChassisType(container, mountIsoOnTrailer);
  const specs = resolveAxleStations(container, mountIsoOnTrailer);

  const grossKg = axle.totalFrontKg + axle.totalRearKg;
  // Lateral split: tare is centered (50/50); cargo splits according to Z center of mass across width
  const cargoMass = placed.reduce((sum, item) => sum + item.weightKg, 0);
  const halfW = container.widthMm > 0 ? container.widthMm / 2 : 1;
  let cargoRightKg = 0;
  for (const p of placed) {
    const zCenter = p.z + p.dz / 2;
    const rightFrac = Math.max(0, Math.min(1, zCenter / (halfW * 2)));
    cargoRightKg += p.weightKg * rightFrac;
  }
  const cargoLeftKg = cargoMass - cargoRightKg;
  const tareHalf = container.axleSpec.tareWeightKg * 0.5;
  const leftSideKg = cargoLeftKg + tareHalf;
  const rightSideKg = cargoRightKg + tareHalf;
  const leftShare = grossKg > 0 ? leftSideKg / grossKg : 0.5;
  const rightShare = grossKg > 0 ? rightSideKg / grossKg : 0.5;
  const leftSidePct = leftShare * 100;
  const rightSidePct = rightShare * 100;
  const absLateral = Math.abs(cog.lateralOffsetPct);
  const lateralStatus: 'safe' | 'warning' | 'overloaded' =
    absLateral > 20 ? 'overloaded' : absLateral > 12 ? 'warning' : 'safe';

  const frontSpecs = specs.filter((s) => s.group === 'front');
  const rearSpecs = specs.filter((s) => s.group === 'rear');

  // Distribute front group load across front stations (e.g. steer vs drive/kingpin share on semitrailer)
  const frontMaxSum = frontSpecs.reduce((s, st) => s + Math.max(1, st.maxKg), 0);
  const rearMaxSum = rearSpecs.reduce((s, st) => s + Math.max(1, st.maxKg), 0);

  const stations: AxleStationLoad[] = specs.map((st) => {
    const isFront = st.group === 'front';
    const groupLoad = isFront ? axle.totalFrontKg : axle.totalRearKg;
    const groupSpecs = isFront ? frontSpecs : rearSpecs;
    const groupMaxSum = isFront ? frontMaxSum : rearMaxSum;
    const weightShare =
      groupSpecs.length === 1
        ? 1
        : groupMaxSum > 0
          ? Math.max(1, st.maxKg) / groupMaxSum
          : 1 / groupSpecs.length;
    const loadKg = groupLoad * weightShare;
    const utilizationPct = loadKg === 0 ? 0 : st.maxKg > 0 ? (loadKg / st.maxKg) * 100 : 0;
    const overloaded = st.maxKg > 0 && loadKg > st.maxKg;
    return {
      id: st.id,
      label: st.label,
      kind: st.kind,
      xMm: st.xMm,
      loadKg,
      maxKg: st.maxKg,
      utilizationPct,
      leftWheelKg: loadKg * leftShare,
      rightWheelKg: loadKg * rightShare,
      dualTires: st.dualTires,
      status: stationStatus(utilizationPct, overloaded),
    };
  });

  return {
    ...axle,
    chassisType,
    stations,
    leftSideKg,
    rightSideKg,
    leftSidePct,
    rightSidePct,
    lateralStatus,
  };
}

export function computeCenterOfGravity(placed: readonly PlacedItem[], container: ContainerSpec): CenterOfGravity {
  return equilibrium(placed, container).cog;
}

export function computeAxleLoad(placed: readonly PlacedItem[], container: ContainerSpec): AxleLoadResult {
  return equilibrium(placed, container).axle;
}

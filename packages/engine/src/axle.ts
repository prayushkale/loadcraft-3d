import type { AxleLoadResult, CenterOfGravity, ContainerSpec, PlacedItem } from './types';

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

export function computeCenterOfGravity(placed: readonly PlacedItem[], container: ContainerSpec): CenterOfGravity {
  return equilibrium(placed, container).cog;
}

export function computeAxleLoad(placed: readonly PlacedItem[], container: ContainerSpec): AxleLoadResult {
  return equilibrium(placed, container).axle;
}

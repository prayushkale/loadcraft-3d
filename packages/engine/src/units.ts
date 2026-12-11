import type { DisplayLengthUnit, DisplayWeightUnit } from './types';

const mmPerUnit: Record<DisplayLengthUnit, number> = {
  mm: 1,
  cm: 10,
  m: 1000,
  in: 25.4,
  ft: 304.8,
};

const kgPerUnit: Record<DisplayWeightUnit, number> = {
  kg: 1,
  lb: 0.45359237,
};

const formatNumber = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
const formatMeters = new Intl.NumberFormat('en-US', { maximumFractionDigits: 3 });

export function toMm(value: number, unit: DisplayLengthUnit): number {
  return value * mmPerUnit[unit];
}

export function fromMm(mm: number, unit: DisplayLengthUnit): number {
  return mm / mmPerUnit[unit];
}

export function toKg(value: number, unit: DisplayWeightUnit): number {
  return value * kgPerUnit[unit];
}

export function fromKg(kg: number, unit: DisplayWeightUnit): number {
  return kg / kgPerUnit[unit];
}

export function formatLength(mm: number, unit: DisplayLengthUnit): string {
  const formatter = unit === 'm' ? formatMeters : formatNumber;
  return `${formatter.format(fromMm(mm, unit))} ${unit}`;
}

export function formatWeight(kg: number, unit: DisplayWeightUnit): string {
  return `${formatNumber.format(fromKg(kg, unit))} ${unit}`;
}

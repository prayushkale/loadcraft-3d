import type { ColorMode, PlacedItem } from '@loadcraft/engine';

export interface WeightRange {
  minKg: number;
  maxKg: number;
}

export interface SceneTheme {
  backgroundHex: string;
  floorHex: string;
  floorDeckLineHex: string;
  frameSteelHex: string;
  wallGlassHex: string;
  wallGlassOpacity: number;
  bulkheadHex: string;
  doorLeafHex: string;
  doorTrimHex: string;
  rulerLineHex: string;
  centerLineHex: string;
  edgeLineHex: string;
  edgeLineOpacity: number;
  labelBgCss: string;
  labelTextCss: string;
  labelBorderCss: string;
}

export const DAYLIGHT_BAY_THEME: SceneTheme = {
  backgroundHex: '#eceef0',
  floorHex: '#b8c0c9',
  floorDeckLineHex: '#8d98a5',
  frameSteelHex: '#475569',
  wallGlassHex: '#64748b',
  wallGlassOpacity: 0.055,
  bulkheadHex: '#cbd5e1',
  doorLeafHex: '#94a3b8',
  doorTrimHex: '#334155',
  rulerLineHex: '#475569',
  centerLineHex: '#c8430c',
  edgeLineHex: '#11161c',
  edgeLineOpacity: 0.52,
  labelBgCss: 'rgba(17, 22, 28, 0.92)',
  labelTextCss: '#f8fafc',
  labelBorderCss: 'rgba(203, 213, 225, 0.55)',
};

export const DARK_STUDIO_THEME: SceneTheme = {
  backgroundHex: '#10151c',
  floorHex: '#242e3b',
  floorDeckLineHex: '#3b4859',
  frameSteelHex: '#64748b',
  wallGlassHex: '#94a3b8',
  wallGlassOpacity: 0.06,
  bulkheadHex: '#334155',
  doorLeafHex: '#475569',
  doorTrimHex: '#94a3b8',
  rulerLineHex: '#64748b',
  centerLineHex: '#f97316',
  edgeLineHex: '#090d16',
  edgeLineOpacity: 0.5,
  labelBgCss: 'rgba(17, 22, 28, 0.92)',
  labelTextCss: '#f1f5f9',
  labelBorderCss: 'rgba(148, 163, 184, 0.5)',
};

export const BLUEPRINT_THEME: SceneTheme = {
  backgroundHex: '#f8fafc',
  floorHex: '#e2e8f0',
  floorDeckLineHex: '#cbd5e1',
  frameSteelHex: '#334155',
  wallGlassHex: '#64748b',
  wallGlassOpacity: 0.035,
  bulkheadHex: '#475569',
  doorLeafHex: '#64748b',
  doorTrimHex: '#1e293b',
  rulerLineHex: '#64748b',
  centerLineHex: '#0284c7',
  edgeLineHex: '#0f172a',
  edgeLineOpacity: 0.58,
  labelBgCss: 'rgba(255, 255, 255, 0.94)',
  labelTextCss: '#0f172a',
  labelBorderCss: 'rgba(51, 65, 85, 0.55)',
};

export const INDUSTRIAL_SKU_FALLBACKS: readonly string[] = [
  '#2563eb',
  '#ea580c',
  '#059669',
  '#d97706',
  '#0891b2',
  '#dc2626',
  '#4f46e5',
  '#0d9488',
  '#b45309',
  '#be123c',
];

export const STOP_PALETTE: readonly string[] = [
  '#ef4444', // Stop 1 (nearest door — unload first)
  '#2563eb', // Stop 2
  '#10b981', // Stop 3
  '#f59e0b', // Stop 4
  '#06b6d4', // Stop 5
  '#f97316', // Stop 6
  '#84cc16', // Stop 7
  '#ec4899', // Stop 8
];

const HEX_PATTERN = /^#[0-9a-fA-F]{6}$/;

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function sanitizeHexColor(hex: string | undefined, seedKey: string): string {
  if (typeof hex === 'string') {
    const trimmed = hex.trim();
    if (HEX_PATTERN.test(trimmed)) {
      return trimmed.toLowerCase();
    }
  }
  const idx = hashString(seedKey) % INDUSTRIAL_SKU_FALLBACKS.length;
  return INDUSTRIAL_SKU_FALLBACKS[idx]!;
}

export function computeWeightRange(placed: readonly PlacedItem[]): WeightRange {
  if (placed.length === 0) {
    return { minKg: 0, maxKg: 1 };
  }
  let minKg = Number.POSITIVE_INFINITY;
  let maxKg = Number.NEGATIVE_INFINITY;
  for (const item of placed) {
    if (Number.isFinite(item.weightKg)) {
      if (item.weightKg < minKg) minKg = item.weightKg;
      if (item.weightKg > maxKg) maxKg = item.weightKg;
    }
  }
  if (!Number.isFinite(minKg) || !Number.isFinite(maxKg)) {
    return { minKg: 0, maxKg: 1 };
  }
  return { minKg, maxKg };
}

function rgbToHex(r: number, g: number, b: number): string {
  const toByte = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${toByte(r)}${toByte(g)}${toByte(b)}`;
}

const HEATMAP_STOPS: ReadonlyArray<[number, number, number]> = [
  [2, 132, 199],   // #0284c7 cool steel blue (lightest)
  [20, 184, 166],  // #14b8a6 industrial teal
  [245, 158, 11],  // #f59e0b warning amber
  [220, 38, 38],   // #dc2626 dense heavy red
];

export function resolveWeightHeatmapHex(weightKg: number, range: WeightRange): string {
  const span = range.maxKg - range.minKg;
  const t = span > 1e-6 ? Math.max(0, Math.min(1, (weightKg - range.minKg) / span)) : 0.45;
  const scaled = t * (HEATMAP_STOPS.length - 1);
  const lowIdx = Math.min(HEATMAP_STOPS.length - 2, Math.floor(scaled));
  const frac = scaled - lowIdx;
  const a = HEATMAP_STOPS[lowIdx]!;
  const b = HEATMAP_STOPS[lowIdx + 1]!;
  return rgbToHex(
    a[0] + (b[0] - a[0]) * frac,
    a[1] + (b[1] - a[1]) * frac,
    a[2] + (b[2] - a[2]) * frac,
  );
}

export function resolveCargoColorHex(
  item: PlacedItem,
  colorMode: ColorMode,
  weightRange: WeightRange,
): string {
  if (colorMode === 'stop') {
    const idx = Math.max(0, Math.round(item.stopNumber) - 1) % STOP_PALETTE.length;
    return STOP_PALETTE[idx]!;
  }
  if (colorMode === 'weight') {
    return resolveWeightHeatmapHex(item.weightKg, weightRange);
  }
  return sanitizeHexColor(item.color, item.sku || item.itemId);
}

export function resolveAxleColorHex(utilizationPct: number, overloaded: boolean): string {
  if (overloaded || utilizationPct > 100) return '#ef4444';
  if (utilizationPct >= 90) return '#f59e0b';
  return '#10b981';
}

export const TYRE_RUBBER_HEX = '#1f2937';
export const PALLET_TIMBER_HEX = '#b88954';
export const PALLET_RUNNER_HEX = '#8d6237';
export const DRUM_RIM_HEX = '#cbd5e1';
export const CHIMNEY_AMBER_HEX = '#f59e0b';
export const COG_BALANCED_HEX = '#06b6d4';
export const COG_WARNING_HEX = '#f59e0b';
export const COG_OVERLOAD_HEX = '#ef4444';
export const GHOST_VALID_HEX = '#22c55e';
export const GHOST_INVALID_HEX = '#ef4444';

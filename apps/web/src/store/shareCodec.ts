import type {
  AxleSpec,
  CargoItemInput,
  CargoShape,
  ContainerSpec,
   ObstacleZone,
  OrientationRule,
  PackOptions,
  PalletPreset,
  SharedPlanPayload,
  ShipmentMeta,
  TyrePattern,
  VehicleRegion,
} from '@loadcraft/engine';
import * as LZStringNamespace from 'lz-string';

type LZStringModule = typeof LZStringNamespace;
const lzString: LZStringModule =
  'compressToEncodedURIComponent' in LZStringNamespace &&
  typeof LZStringNamespace.compressToEncodedURIComponent === 'function'
    ? LZStringNamespace
    : (LZStringNamespace as unknown as { default: LZStringModule }).default;

const MAX_ENCODED_HASH_CHARS = 262_144; // 256 KB encoded URI limit
const MAX_DECODED_JSON_CHARS = 524_288; // 512 KB decoded JSON limit (matches Worker /api/shares cap)
const MAX_SKU_COUNT = 2_500;
const MAX_TOTAL_QTY = 25_000;
const MAX_OBSTACLES = 64;
const MAX_DIMENSION_MM = 100_000; // 100m safety upper bound
const MAX_WEIGHT_KG = 500_000; // 500t safety upper bound
const MAX_HASH_LOGO_CHARS = 8_192; // omit huge inline base64 logos from hash URLs

const VALID_SHAPES = new Set<CargoShape>(['box', 'pallet', 'cylinder', 'tyre']);
const VALID_ORIENTATIONS = new Set<OrientationRule>([
  'any',
  'upright',
  'upright_no_rotate',
  'flat_only',
]);
const VALID_TYRE_PATTERNS = new Set<TyrePattern>([
  'auto',
  'vertical',
  'horizontal',
  'cross_laced',
]);
const VALID_REGIONS = new Set<VehicleRegion>([
  'global_iso',
  'india_truck',
  'na_eu_trailer',
  'custom',
]);
const VALID_PALLET_PRESETS = new Set<PalletPreset['id']>([
  'eur_1200x800',
  'us_1219x1016',
  'india_1200x1000',
]);

export interface ShareablePlanState {
  title?: string;
  container: ContainerSpec;
  items: CargoItemInput[];
  options: PackOptions;
  shipmentMeta?: ShipmentMeta;
}

export function buildSharedPlanPayload(state: ShareablePlanState): SharedPlanPayload {
  const rawTitle = state.title?.trim() || state.shipmentMeta?.title?.trim() || state.container.name;
  const title = rawTitle.slice(0, 200);

  let sanitizedMeta: ShipmentMeta | undefined;
  if (state.shipmentMeta) {
    const logo =
      state.shipmentMeta.logoDataUrl &&
      state.shipmentMeta.logoDataUrl.length <= MAX_HASH_LOGO_CHARS
        ? state.shipmentMeta.logoDataUrl
        : undefined;
    sanitizedMeta = {
      title: state.shipmentMeta.title.slice(0, 200),
      reference: state.shipmentMeta.reference.slice(0, 120),
      companyName: state.shipmentMeta.companyName.slice(0, 200),
      ...(logo ? { logoDataUrl: logo } : {}),
    };
  }

  return {
    v: 1,
    title,
    container: state.container,
    items: state.items,
    options: state.options,
    ...(sanitizedMeta ? { shipmentMeta: sanitizedMeta } : {}),
  };
}

export function encodePlanToHash(state: ShareablePlanState): string {
  const payload = buildSharedPlanPayload(state);
  const json = JSON.stringify(payload);
  const compressed = lzString.compressToEncodedURIComponent(json);
  return `#plan=${compressed}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
}

function isBoundedString(value: unknown, minLen: number, maxLen: number): value is string {
  return typeof value === 'string' && value.length >= minLen && value.length <= maxLen;
}

function parseObstacle(raw: unknown): ObstacleZone | null {
  if (!isRecord(raw)) return null;
  const { id, label, x, y, z, dx, dy, dz } = raw;
  if (!isBoundedString(id, 1, 120) || !isBoundedString(label, 0, 200)) return null;
  if (
    !isFiniteNumber(x, 0, MAX_DIMENSION_MM) ||
    !isFiniteNumber(y, 0, MAX_DIMENSION_MM) ||
    !isFiniteNumber(z, 0, MAX_DIMENSION_MM) ||
    !isFiniteNumber(dx, 0.01, MAX_DIMENSION_MM) ||
    !isFiniteNumber(dy, 0.01, MAX_DIMENSION_MM) ||
    !isFiniteNumber(dz, 0.01, MAX_DIMENSION_MM)
  ) {
    return null;
  }
  return { id, label, x, y, z, dx, dy, dz };
}

function parseAxleSpec(raw: unknown): AxleSpec | null {
  if (!isRecord(raw)) return null;
  const {
    frontAxleXMm,
    rearAxleXMm,
    maxFrontAxleKg,
    maxRearAxleKg,
    tareWeightKg,
    tareCogXMm,
  } = raw;
  if (
    !isFiniteNumber(frontAxleXMm, 0, MAX_DIMENSION_MM) ||
    !isFiniteNumber(rearAxleXMm, 1, MAX_DIMENSION_MM) ||
    rearAxleXMm <= frontAxleXMm ||
    !isFiniteNumber(maxFrontAxleKg, 1, MAX_WEIGHT_KG) ||
    !isFiniteNumber(maxRearAxleKg, 1, MAX_WEIGHT_KG) ||
    !isFiniteNumber(tareWeightKg, 0, MAX_WEIGHT_KG) ||
    !isFiniteNumber(tareCogXMm, 0, MAX_DIMENSION_MM)
  ) {
    return null;
  }
  return {
    frontAxleXMm,
    rearAxleXMm,
    maxFrontAxleKg,
    maxRearAxleKg,
    tareWeightKg,
    tareCogXMm,
  };
}

function parseContainer(raw: unknown): ContainerSpec | null {
  if (!isRecord(raw)) return null;
  const {
    id,
    name,
    shortName,
    region,
    lengthMm,
    widthMm,
    heightMm,
    doorWidthMm,
    doorHeightMm,
    maxPayloadKg,
    chimneyGapMm,
    wallMarginMm,
    obstacles,
    axleSpec,
    costEstimateUsd,
    notes,
  } = raw;

  if (
    !isBoundedString(id, 1, 120) ||
    !isBoundedString(name, 1, 200) ||
    !isBoundedString(shortName, 1, 120) ||
    typeof region !== 'string' ||
    !VALID_REGIONS.has(region as VehicleRegion)
  ) {
    return null;
  }

  if (
    !isFiniteNumber(lengthMm, 100, MAX_DIMENSION_MM) ||
    !isFiniteNumber(widthMm, 100, MAX_DIMENSION_MM) ||
    !isFiniteNumber(heightMm, 100, MAX_DIMENSION_MM) ||
    !isFiniteNumber(doorWidthMm, 50, widthMm) ||
    !isFiniteNumber(doorHeightMm, 50, heightMm) ||
    !isFiniteNumber(maxPayloadKg, 1, MAX_WEIGHT_KG) ||
    !isFiniteNumber(chimneyGapMm, 0, heightMm - 50) ||
    !isFiniteNumber(wallMarginMm, 0, Math.min(lengthMm, widthMm) / 2 - 10)
  ) {
    return null;
  }

  if (!Array.isArray(obstacles) || obstacles.length > MAX_OBSTACLES) {
    return null;
  }
  const parsedObstacles: ObstacleZone[] = [];
  for (const obs of obstacles) {
    const validObs = parseObstacle(obs);
    if (!validObs) return null;
    parsedObstacles.push(validObs);
  }

  const parsedAxle = parseAxleSpec(axleSpec);
  if (!parsedAxle) return null;

  if (costEstimateUsd !== undefined && !isFiniteNumber(costEstimateUsd, 0, 10_000_000)) {
    return null;
  }
  if (notes !== undefined && !isBoundedString(notes, 0, 1_000)) {
    return null;
  }

  return {
    id,
    name,
    shortName,
    region: region as VehicleRegion,
    lengthMm,
    widthMm,
    heightMm,
    doorWidthMm,
    doorHeightMm,
    maxPayloadKg,
    chimneyGapMm,
    wallMarginMm,
    obstacles: parsedObstacles,
    axleSpec: parsedAxle,
    ...(costEstimateUsd !== undefined ? { costEstimateUsd } : {}),
    ...(notes !== undefined ? { notes } : {}),
  };
}

function parseCargoItem(raw: unknown): CargoItemInput | null {
  if (!isRecord(raw)) return null;
  const {
    id,
    sku,
    name,
    shape,
    lengthMm,
    widthMm,
    heightMm,
    rimDiameterMm,
    weightKg,
    quantity,
    color,
    orientation,
    stackable,
    fragile,
    maxLoadOnTopKg,
    maxStackLayers,
    stopNumber,
    tyrePattern,
    palletize,
  } = raw;

  if (
    !isBoundedString(id, 1, 120) ||
    !isBoundedString(sku, 1, 120) ||
    !isBoundedString(name, 1, 240) ||
    !isBoundedString(color, 3, 32) ||
    typeof shape !== 'string' ||
    !VALID_SHAPES.has(shape as CargoShape) ||
    typeof orientation !== 'string' ||
    !VALID_ORIENTATIONS.has(orientation as OrientationRule)
  ) {
    return null;
  }

  if (
    !isFiniteNumber(lengthMm, 1, MAX_DIMENSION_MM) ||
    !isFiniteNumber(widthMm, 1, MAX_DIMENSION_MM) ||
    !isFiniteNumber(heightMm, 1, MAX_DIMENSION_MM) ||
    !isFiniteNumber(weightKg, 0, MAX_WEIGHT_KG) ||
    typeof quantity !== 'number' ||
    !Number.isInteger(quantity) ||
    quantity < 1 ||
    quantity > MAX_TOTAL_QTY
  ) {
    return null;
  }

  if (typeof stackable !== 'boolean' || typeof fragile !== 'boolean') {
    return null;
  }

  if (maxLoadOnTopKg !== null && !isFiniteNumber(maxLoadOnTopKg, 0, MAX_WEIGHT_KG)) {
    return null;
  }

  if (
    maxStackLayers !== null &&
    (typeof maxStackLayers !== 'number' ||
      !Number.isInteger(maxStackLayers) ||
      maxStackLayers < 1 ||
      maxStackLayers > 1_000)
  ) {
    return null;
  }

  if (
    typeof stopNumber !== 'number' ||
    !Number.isInteger(stopNumber) ||
    stopNumber < 1 ||
    stopNumber > 999
  ) {
    return null;
  }

  if (rimDiameterMm !== undefined && !isFiniteNumber(rimDiameterMm, 1, MAX_DIMENSION_MM)) {
    return null;
  }

  if (
    tyrePattern !== undefined &&
    (typeof tyrePattern !== 'string' || !VALID_TYRE_PATTERNS.has(tyrePattern as TyrePattern))
  ) {
    return null;
  }

  if (palletize !== undefined && typeof palletize !== 'boolean') {
    return null;
  }

  return {
    id,
    sku,
    name,
    shape: shape as CargoShape,
    lengthMm,
    widthMm,
    heightMm,
    weightKg,
    quantity,
    color,
    orientation: orientation as OrientationRule,
    stackable: fragile ? false : stackable,
    fragile,
    maxLoadOnTopKg: fragile ? 0 : maxLoadOnTopKg,
    maxStackLayers,
    stopNumber,
    ...(rimDiameterMm !== undefined ? { rimDiameterMm } : {}),
    ...(tyrePattern !== undefined ? { tyrePattern: tyrePattern as TyrePattern } : {}),
    ...(palletize !== undefined ? { palletize } : {}),
  };
}

function parsePackOptions(raw: unknown): PackOptions | null {
  if (!isRecord(raw)) return null;
  const {
    multiContainer,
    minSupportRatio,
    enforceDoorClearance,
    prioritizeAxleBalance,
    palletizeEnabled,
    palletPresetId,
    palletMaxHeightMm,
    palletMaxWeightKg,
  } = raw;

  if (
    typeof multiContainer !== 'boolean' ||
    !isFiniteNumber(minSupportRatio, 0, 1) ||
    typeof enforceDoorClearance !== 'boolean' ||
    typeof prioritizeAxleBalance !== 'boolean' ||
    typeof palletizeEnabled !== 'boolean'
  ) {
    return null;
  }

  if (
    palletPresetId !== undefined &&
    (typeof palletPresetId !== 'string' ||
      !VALID_PALLET_PRESETS.has(palletPresetId as PalletPreset['id']))
  ) {
    return null;
  }
  if (palletMaxHeightMm !== undefined && !isFiniteNumber(palletMaxHeightMm, 100, MAX_DIMENSION_MM)) {
    return null;
  }
  if (palletMaxWeightKg !== undefined && !isFiniteNumber(palletMaxWeightKg, 1, MAX_WEIGHT_KG)) {
    return null;
  }

  return {
    multiContainer,
    minSupportRatio,
    enforceDoorClearance,
    prioritizeAxleBalance,
    palletizeEnabled,
    ...(palletPresetId !== undefined
      ? { palletPresetId: palletPresetId as PalletPreset['id'] }
      : {}),
    ...(palletMaxHeightMm !== undefined ? { palletMaxHeightMm } : {}),
    ...(palletMaxWeightKg !== undefined ? { palletMaxWeightKg } : {}),
  };
}

function parseShipmentMeta(raw: unknown): ShipmentMeta | null {
  if (!isRecord(raw)) return null;
  const { title, reference, companyName, logoDataUrl } = raw;
  if (
    !isBoundedString(title, 0, 300) ||
    !isBoundedString(reference, 0, 200) ||
    !isBoundedString(companyName, 0, 300)
  ) {
    return null;
  }
  if (logoDataUrl !== undefined && !isBoundedString(logoDataUrl, 0, 262_144)) {
    return null;
  }
  return {
    title,
    reference,
    companyName,
    ...(logoDataUrl !== undefined ? { logoDataUrl } : {}),
  };
}

export function validateSharedPlanPayload(candidate: unknown): SharedPlanPayload | null {
  if (!isRecord(candidate)) return null;
  if (candidate.v !== 1) return null;
  if (!isBoundedString(candidate.title, 0, 300)) return null;

  const container = parseContainer(candidate.container);
  if (!container) return null;

  if (!Array.isArray(candidate.items) || candidate.items.length > MAX_SKU_COUNT) {
    return null;
  }

  const items: CargoItemInput[] = [];
  let totalQty = 0;
  for (const rawItem of candidate.items) {
    const parsedItem = parseCargoItem(rawItem);
    if (!parsedItem) return null;
    totalQty += parsedItem.quantity;
    if (totalQty > MAX_TOTAL_QTY) return null;
    items.push(parsedItem);
  }

  const options = parsePackOptions(candidate.options);
  if (!options) return null;

  let shipmentMeta: ShipmentMeta | undefined;
  if (candidate.shipmentMeta !== undefined) {
    const parsedMeta = parseShipmentMeta(candidate.shipmentMeta);
    if (!parsedMeta) return null;
    shipmentMeta = parsedMeta;
  }

  return {
    v: 1,
    title: candidate.title,
    container,
    items,
    options,
    ...(shipmentMeta ? { shipmentMeta } : {}),
  };
}

function extractPlanToken(hashOrUrl: string): string | null {
  const trimmed = hashOrUrl.trim();
  if (!trimmed || trimmed.length > MAX_ENCODED_HASH_CHARS + 2048) {
    return null;
  }

  const hashIdx = trimmed.indexOf('#');
  const fragment = hashIdx >= 0 ? trimmed.slice(hashIdx + 1) : trimmed;
  if (!fragment) return null;

  // Support `#plan=<data>` or `#foo=1&plan=<data>` or direct `plan=<data>`
  const parts = fragment.split('&');
  for (const part of parts) {
    if (part.startsWith('plan=')) {
      const encoded = part.slice('plan='.length);
      if (!encoded || encoded.length > MAX_ENCODED_HASH_CHARS) {
        return null;
      }
      return encoded;
    }
  }
  return null;
}

export function decodePlanFromHash(hash: string): SharedPlanPayload | null {
  if (typeof hash !== 'string') {
    return null;
  }

  const encoded = extractPlanToken(hash);
  if (!encoded) {
    return null;
  }

  let decompressed: string | null;
  try {
    decompressed = lzString.decompressFromEncodedURIComponent(encoded);
  } catch {
    return null;
  }

  if (
    typeof decompressed !== 'string' ||
    decompressed.length === 0 ||
    decompressed.length > MAX_DECODED_JSON_CHARS
  ) {
    return null;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(decompressed);
  } catch {
    return null;
  }

  return validateSharedPlanPayload(parsed);
}

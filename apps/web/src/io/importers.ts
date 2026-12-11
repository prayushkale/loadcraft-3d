import {
  toKg,
  toMm,
  type CargoItemInput,
  type CargoShape,
  type DisplayLengthUnit,
  type DisplayWeightUnit,
  type ImportParseResult,
  type OrientationRule,
  type TyrePattern,
} from '@loadcraft/engine';
import Papa from 'papaparse';
import { readSheet, type CellValue } from 'read-excel-file/universal-single-thread';

export const CARGO_COLOR_PALETTE = [
  '#2563eb',
  '#ea580c',
  '#059669',
  '#d97706',
  '#7c3aed',
  '#0891b2',
  '#dc2626',
  '#db2777',
  '#65a30d',
  '#4f46e5',
] as const;

type CanonicalField =
  | 'sku'
  | 'name'
  | 'length'
  | 'width'
  | 'height'
  | 'weight'
  | 'quantity'
  | 'shape'
  | 'orientation'
  | 'stackable'
  | 'fragile'
  | 'max_load'
  | 'max_stack_layers'
  | 'stop'
  | 'color'
  | 'rim_diameter'
  | 'tyre_pattern';

const HEADER_ALIASES: Record<string, CanonicalField> = {
  sku: 'sku',
  code: 'sku',
  item_code: 'sku',
  sku_code: 'sku',
  part_no: 'sku',
  part_number: 'sku',
  article: 'sku',

  name: 'name',
  item: 'name',
  item_name: 'name',
  description: 'name',
  desc: 'name',
  product: 'name',
  title: 'name',
  cargo: 'name',
  label: 'name',

  l: 'length',
  len: 'length',
  length: 'length',
  length_mm: 'length',
  length_cm: 'length',
  length_m: 'length',
  length_in: 'length',
  length_ft: 'length',
  outer_diameter: 'length',
  od: 'length',

  w: 'width',
  wid: 'width',
  width: 'width',
  diameter: 'width',
  dia: 'width',
  diam: 'width',
  width_diameter: 'width',
  width_mm: 'width',
  width_cm: 'width',
  width_m: 'width',
  width_in: 'width',
  width_ft: 'width',

  h: 'height',
  ht: 'height',
  height: 'height',
  tread: 'height',
  tread_width: 'height',
  height_tread: 'height',
  depth: 'height',
  height_mm: 'height',
  height_cm: 'height',
  height_m: 'height',
  height_in: 'height',
  height_ft: 'height',

  weight: 'weight',
  wt: 'weight',
  mass: 'weight',
  unit_weight: 'weight',
  weight_kg: 'weight',
  weight_lb: 'weight',
  weight_lbs: 'weight',
  kg: 'weight',
  lb: 'weight',
  lbs: 'weight',

  qty: 'quantity',
  quantity: 'quantity',
  count: 'quantity',
  pcs: 'quantity',
  pieces: 'quantity',
  units: 'quantity',

  shape: 'shape',
  type: 'shape',
  cargo_shape: 'shape',
  kind: 'shape',

  orientation: 'orientation',
  orient: 'orientation',
  rotation: 'orientation',

  stackable: 'stackable',
  stack: 'stackable',
  can_stack: 'stackable',

  fragile: 'fragile',
  breakable: 'fragile',

  max_load: 'max_load',
  max_load_on_top: 'max_load',
  max_load_kg: 'max_load',
  max_load_on_top_kg: 'max_load',
  max_top_load: 'max_load',
  crush_limit: 'max_load',
  maxloadontop: 'max_load',

  max_stack_layers: 'max_stack_layers',
  max_layers: 'max_stack_layers',
  layers: 'max_stack_layers',

  stop: 'stop',
  stop_no: 'stop',
  stop_number: 'stop',
  delivery_stop: 'stop',
  drop: 'stop',

  color: 'color',
  colour: 'color',
  hex: 'color',

  rim: 'rim_diameter',
  rim_diameter: 'rim_diameter',
  rim_mm: 'rim_diameter',

  tyre_pattern: 'tyre_pattern',
  tire_pattern: 'tyre_pattern',
  pattern: 'tyre_pattern',
};

function normalizeHeaderToken(raw: string): string {
  return raw
    .replace(/^\uFEFF/, '')
    .trim()
    .toLowerCase()
    .replace(/\([^)]*\)/g, '') // strip parenthetical unit hints e.g. "Length (mm)"
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function cellToString(cell: CellValue | string | null | undefined): string {
  if (cell === null || cell === undefined) return '';
  if (typeof cell === 'string') return cell.trim();
  if (typeof cell === 'number') return Number.isFinite(cell) ? String(cell) : '';
  if (typeof cell === 'boolean') return cell ? 'true' : 'false';
  if (cell instanceof Date) return cell.toISOString();
  return String(cell).trim();
}

function parseNumericCell(raw: string): number | null {
  const cleaned = raw.replace(/,/g, '').trim();
  if (!cleaned) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

function parseBooleanCell(raw: string, fallback: boolean): boolean {
  const token = raw.trim().toLowerCase();
  if (!token) return fallback;
  if (token === 'true' || token === 'yes' || token === 'y' || token === '1') return true;
  if (token === 'false' || token === 'no' || token === 'n' || token === '0') return false;
  return fallback;
}

function parseShapeCell(
  raw: string,
  rowNum: number,
  warnings: string[],
): CargoShape {
  const token = raw.trim().toLowerCase();
  if (!token || token === 'box' || token === 'carton' || token === 'crate' || token === 'case') {
    return 'box';
  }
  if (token === 'pallet' || token === 'skid') {
    return 'pallet';
  }
  if (token === 'cylinder' || token === 'drum' || token === 'barrel' || token === 'roll') {
    return 'cylinder';
  }
  if (token === 'tyre' || token === 'tire') {
    return 'tyre';
  }
  warnings.push(`Row ${rowNum}: unrecognized shape "${raw}", defaulted to "box".`);
  return 'box';
}

function parseOrientationCell(
  raw: string,
  shape: CargoShape,
  rowNum: number,
  warnings: string[],
): OrientationRule {
  const token = raw.trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (!token) {
    return shape === 'tyre' ? 'any' : 'upright';
  }
  if (token === 'any' || token === 'free' || token === 'all') return 'any';
  if (token === 'upright' || token === 'vertical') return 'upright';
  if (
    token === 'upright_no_rotate' ||
    token === 'no_rotate' ||
    token === 'fixed' ||
    token === 'locked'
  ) {
    return 'upright_no_rotate';
  }
  if (token === 'flat_only' || token === 'flat' || token === 'horizontal') return 'flat_only';

  const fallback: OrientationRule = shape === 'tyre' ? 'any' : 'upright';
  warnings.push(`Row ${rowNum}: unrecognized orientation "${raw}", defaulted to "${fallback}".`);
  return fallback;
}

function parseTyrePatternCell(
  raw: string,
  rowNum: number,
  warnings: string[],
): TyrePattern {
  const token = raw.trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (!token || token === 'auto') return 'auto';
  if (token === 'vertical') return 'vertical';
  if (token === 'horizontal' || token === 'hex' || token === 'chimney') return 'horizontal';
  if (token === 'cross_laced' || token === 'crosslaced' || token === 'herringbone' || token === 'laced') {
    return 'cross_laced';
  }
  warnings.push(`Row ${rowNum}: unrecognized tyre pattern "${raw}", defaulted to "auto".`);
  return 'auto';
}

function roundMm(mm: number): number {
  return Math.round(mm * 100) / 100;
}

function roundKg(kg: number): number {
  return Math.round(kg * 1000) / 1000;
}

function slugId(sku: string, index: number): string {
  const base = sku
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `${base || 'item'}-${index + 1}`;
}

function parseRowMatrix(
  matrix: ReadonlyArray<ReadonlyArray<CellValue | string | null | undefined>>,
  lengthUnit: DisplayLengthUnit,
  weightUnit: DisplayWeightUnit,
): ImportParseResult {
  const warnings: string[] = [];
  const items: CargoItemInput[] = [];
  let skippedRows = 0;

  // Filter completely blank rows while remembering original 1-based row number
  const nonEmptyRows: Array<{ rowNum: number; cells: string[] }> = [];
  for (let i = 0; i < matrix.length; i++) {
    const row = matrix[i] ?? [];
    const cells = row.map((c) => cellToString(c));
    if (cells.some((c) => c.length > 0)) {
      nonEmptyRows.push({ rowNum: i + 1, cells });
    }
  }

  if (nonEmptyRows.length === 0) {
    return { items: [], warnings: ['Input contains no rows.'], skippedRows: 0 };
  }

  const firstRow = nonEmptyRows[0]!;
  const fieldToCol = new Map<CanonicalField, number>();

  for (let colIdx = 0; colIdx < firstRow.cells.length; colIdx++) {
    const rawHeader = firstRow.cells[colIdx] ?? '';
    const norm = normalizeHeaderToken(rawHeader);
    const exactMatch = HEADER_ALIASES[norm];
    if (exactMatch && !fieldToCol.has(exactMatch)) {
      fieldToCol.set(exactMatch, colIdx);
      continue;
    }
    // Prefix fallback e.g. "max_load_kg" or "diameter_in"
    for (const [alias, canonical] of Object.entries(HEADER_ALIASES)) {
      if (alias.length >= 3 && norm.startsWith(`${alias}_`) && !fieldToCol.has(canonical)) {
        fieldToCol.set(canonical, colIdx);
        break;
      }
    }
  }

  let dataStartIndex = 1;
  if (fieldToCol.size === 0) {
    // Positional fallback if user pasted raw spreadsheet cells without a header row:
    // [SKU, Name, Length, Width, Height, Weight, Qty, Stop?]
    if (firstRow.cells.length >= 6 && parseNumericCell(firstRow.cells[2] ?? '') !== null) {
      fieldToCol.set('sku', 0);
      fieldToCol.set('name', 1);
      fieldToCol.set('length', 2);
      fieldToCol.set('width', 3);
      fieldToCol.set('height', 4);
      fieldToCol.set('weight', 5);
      if (firstRow.cells.length >= 7) fieldToCol.set('quantity', 6);
      if (firstRow.cells.length >= 8) fieldToCol.set('stop', 7);
      dataStartIndex = 0;
      warnings.push(
        'No recognized header row found; assumed column order: SKU, Name, Length, Width, Height, Weight, Qty.',
      );
    } else {
      return {
        items: [],
        warnings: [
          'Could not recognize column headers. Expected headers such as: sku, name, length, width, height, weight, qty.',
        ],
        skippedRows: nonEmptyRows.length,
      };
    }
  }

  const getCell = (cells: string[], field: CanonicalField): string => {
    const idx = fieldToCol.get(field);
    return idx !== undefined ? (cells[idx] ?? '').trim() : '';
  };

  for (let r = dataStartIndex; r < nonEmptyRows.length; r++) {
    const { rowNum, cells } = nonEmptyRows[r]!;
    const rawShape = getCell(cells, 'shape');
    const shape = parseShapeCell(rawShape, rowNum, warnings);

    const rawSku = getCell(cells, 'sku');
    const rawName = getCell(cells, 'name');
    const itemIndex = items.length;
    const sku = rawSku || `SKU-${String(itemIndex + 1).padStart(3, '0')}`;
    const name = rawName || sku;

    const rawL = parseNumericCell(getCell(cells, 'length'));
    const rawW = parseNumericCell(getCell(cells, 'width'));
    const rawH = parseNumericCell(getCell(cells, 'height'));

    let effL = rawL;
    let effW = rawW;
    const effH = rawH;

    // For cylinder & tyre, diameter may be supplied in either Width/Diameter OR Length
    if (shape === 'cylinder' || shape === 'tyre') {
      if (effL === null && effW !== null) {
        effL = effW;
      } else if (effW === null && effL !== null) {
        effW = effL;
      } else if (effL !== null && effW !== null && Math.abs(effL - effW) > 0.01) {
        const diameter = Math.max(effL, effW);
        warnings.push(
          `Row ${rowNum} (${sku}): ${shape} requires equal circular diameter; using ${diameter} ${lengthUnit}.`,
        );
        effL = diameter;
        effW = diameter;
      }
    }

    if (
      effL === null ||
      effW === null ||
      effH === null ||
      effL <= 0 ||
      effW <= 0 ||
      effH <= 0
    ) {
      warnings.push(
        `Row ${rowNum} (${sku}): missing or non-positive dimensions (L/W/H) — row skipped.`,
      );
      skippedRows += 1;
      continue;
    }

    const rawWeightStr = getCell(cells, 'weight');
    const rawWeight = rawWeightStr ? parseNumericCell(rawWeightStr) : 1;
    if (rawWeight === null || rawWeight < 0) {
      warnings.push(`Row ${rowNum} (${sku}): invalid weight "${rawWeightStr}" — row skipped.`);
      skippedRows += 1;
      continue;
    }

    const rawQtyStr = getCell(cells, 'quantity');
    let quantity = 1;
    if (rawQtyStr) {
      const parsedQty = parseNumericCell(rawQtyStr);
      if (parsedQty === null || parsedQty < 1) {
        warnings.push(`Row ${rowNum} (${sku}): invalid quantity "${rawQtyStr}" — row skipped.`);
        skippedRows += 1;
        continue;
      }
      quantity = Math.round(parsedQty);
    }

    const lengthMm = roundMm(toMm(effL, lengthUnit));
    const widthMm = roundMm(toMm(effW, lengthUnit));
    const heightMm = roundMm(toMm(effH, lengthUnit));
    const weightKg = roundKg(toKg(rawWeight, weightUnit));

    const fragile = parseBooleanCell(getCell(cells, 'fragile'), false);
    let stackable = parseBooleanCell(getCell(cells, 'stackable'), true);

    const rawMaxLoadStr = getCell(cells, 'max_load');
    let maxLoadOnTopKg: number | null = null;
    if (rawMaxLoadStr && rawMaxLoadStr !== '-' && rawMaxLoadStr.toLowerCase() !== 'null') {
      const parsedMaxLoad = parseNumericCell(rawMaxLoadStr);
      if (parsedMaxLoad !== null && parsedMaxLoad >= 0) {
        maxLoadOnTopKg = roundKg(toKg(parsedMaxLoad, weightUnit));
      } else {
        warnings.push(
          `Row ${rowNum} (${sku}): ignored invalid max_load "${rawMaxLoadStr}".`,
        );
      }
    }

    // Enforce physical fragile & non-stackable invariants
    if (fragile) {
      stackable = false;
      maxLoadOnTopKg = 0;
    } else if (!stackable) {
      maxLoadOnTopKg = 0;
    } else if (maxLoadOnTopKg === 0) {
      stackable = false;
    }

    const rawLayersStr = getCell(cells, 'max_stack_layers');
    let maxStackLayers: number | null = null;
    if (rawLayersStr) {
      const parsedLayers = parseNumericCell(rawLayersStr);
      if (parsedLayers !== null && parsedLayers >= 1) {
        maxStackLayers = Math.round(parsedLayers);
      }
    }

    const rawStopStr = getCell(cells, 'stop');
    let stopNumber = 1;
    if (rawStopStr) {
      const parsedStop = parseNumericCell(rawStopStr);
      if (parsedStop !== null && parsedStop >= 1) {
        stopNumber = Math.min(999, Math.round(parsedStop));
      } else {
        warnings.push(`Row ${rowNum} (${sku}): invalid stop "${rawStopStr}", defaulted to 1.`);
      }
    }

    const rawColor = getCell(cells, 'color');
    const color = /^#[0-9a-fA-F]{6}$/.test(rawColor)
      ? rawColor.toLowerCase()
      : CARGO_COLOR_PALETTE[itemIndex % CARGO_COLOR_PALETTE.length]!;

    const orientation = parseOrientationCell(
      getCell(cells, 'orientation'),
      shape,
      rowNum,
      warnings,
    );

    let rimDiameterMm: number | undefined;
    let tyrePattern: TyrePattern | undefined;
    if (shape === 'tyre') {
      const rawRim = parseNumericCell(getCell(cells, 'rim_diameter'));
      rimDiameterMm =
        rawRim !== null && rawRim > 0 && toMm(rawRim, lengthUnit) < lengthMm
          ? roundMm(toMm(rawRim, lengthUnit))
          : Math.round(lengthMm * 0.55);
      tyrePattern = parseTyrePatternCell(getCell(cells, 'tyre_pattern'), rowNum, warnings);
    }

    items.push({
      id: slugId(sku, itemIndex),
      sku,
      name,
      shape,
      lengthMm,
      widthMm,
      heightMm,
      ...(rimDiameterMm !== undefined ? { rimDiameterMm } : {}),
      weightKg,
      quantity,
      color,
      orientation,
      stackable,
      fragile,
      maxLoadOnTopKg,
      maxStackLayers,
      stopNumber,
      ...(tyrePattern !== undefined ? { tyrePattern } : {}),
    });
  }

  return { items, warnings, skippedRows };
}

export function parseTabularText(
  rawText: string,
  lengthUnit: DisplayLengthUnit = 'mm',
  weightUnit: DisplayWeightUnit = 'kg',
): ImportParseResult {
  const trimmed = rawText.replace(/^\uFEFF/, '').trim();
  if (!trimmed) {
    return { items: [], warnings: ['No data provided.'], skippedRows: 0 };
  }

  const firstLine = trimmed.split(/\r?\n/, 1)[0] ?? '';
  // Prefer explicit tab delimiter when Excel / Google Sheets TSV is pasted
  const delimiter = firstLine.includes('\t') ? '\t' : '';

  const parsed = Papa.parse<string[]>(trimmed, {
    delimiter,
    skipEmptyLines: 'greedy',
  });

  const baseResult = parseRowMatrix(parsed.data, lengthUnit, weightUnit);

  for (const err of parsed.errors) {
    if (err.code !== 'UndetectableDelimiter') {
      const rowLabel = typeof err.row === 'number' ? ` (row ${err.row + 1})` : '';
      baseResult.warnings.push(`CSV parser notice${rowLabel}: ${err.message}`);
    }
  }

  return baseResult;
}

export async function parseExcelFile(
  file: File,
  lengthUnit: DisplayLengthUnit = 'mm',
  weightUnit: DisplayWeightUnit = 'kg',
): Promise<ImportParseResult> {
  try {
    const sheetRows = await readSheet(file);
    return parseRowMatrix(sheetRows, lengthUnit, weightUnit);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      items: [],
      warnings: [`Failed to parse Excel (.xlsx) file: ${message}`],
      skippedRows: 0,
    };
  }
}

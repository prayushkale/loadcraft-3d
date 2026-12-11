import {
  formatLength,
  formatWeight,
  type AxleLoadResult,
  type ContainerLoadResult,
  type DisplayLengthUnit,
  type DisplayWeightUnit,
  type LoadingStepGroup,
  type PackResult,
  type PlacedItem,
  type ReportSnapshotBundle,
  type ShipmentMeta,
  type UnplacedItemSummary,
} from '@loadcraft/engine';
import { GState, jsPDF } from 'jspdf';
import autoTable, { type CellHookData } from 'jspdf-autotable';

export interface PdfExportArgs {
  result: PackResult;
  snapshots: ReportSnapshotBundle;
  meta: ShipmentMeta;
  lengthUnit: DisplayLengthUnit;
  weightUnit: DisplayWeightUnit;
  isPro: boolean;
}

interface JsPdfWithAutoTable extends jsPDF {
  lastAutoTable?: {
    finalY?: number;
  };
}

type RgbTuple = [number, number, number];

const PAGE_W = 210;
const PAGE_H = 297;
const MARGIN_X = 14;
const CONTENT_W = PAGE_W - MARGIN_X * 2; // 182 mm
const SAFE_TOP_Y = 31;
const SAFE_BOTTOM_MARGIN = 18;
const MAX_CONTENT_Y = PAGE_H - SAFE_BOTTOM_MARGIN; // 279 mm

const SLATE_900: RgbTuple = [15, 23, 42];
const SLATE_800: RgbTuple = [30, 41, 59];
const SLATE_600: RgbTuple = [71, 85, 105];
const SLATE_400: RgbTuple = [148, 163, 184];
const SLATE_200: RgbTuple = [226, 232, 240];
const SLATE_100: RgbTuple = [241, 245, 249];
const SLATE_50: RgbTuple = [248, 250, 252];
const BLUE_600: RgbTuple = [37, 99, 235];
const EMERALD_600: RgbTuple = [5, 150, 105];
const AMBER_600: RgbTuple = [217, 119, 6];
const RED_600: RgbTuple = [220, 38, 38];
const WHITE: RgbTuple = [255, 255, 255];

function hexToRgb(hex: string): RgbTuple {
  const clean = hex.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    return [
      Number.parseInt(clean.slice(0, 2), 16),
      Number.parseInt(clean.slice(2, 4), 16),
      Number.parseInt(clean.slice(4, 6), 16),
    ];
  }
  return BLUE_600;
}

function getStatusColor(status: AxleLoadResult['status']): RgbTuple {
  if (status === 'overloaded') return RED_600;
  if (status === 'warning') return AMBER_600;
  return EMERALD_600;
}

function isValidImageDataUrl(dataUrl: string | undefined): dataUrl is string {
  return (
    typeof dataUrl === 'string' &&
    dataUrl.length > 64 &&
    /^data:image\/(png|jpeg|jpg|webp);base64,/i.test(dataUrl)
  );
}

/** Snapshots are captured at 1200×750 (1.6:1); frames add a caption bar + padding around them. */
const SNAPSHOT_ASPECT = 1.6;
function snapshotFrameHeightForWidth(frameW: number): number {
  return (frameW - 3.6) / SNAPSHOT_ASPECT + 8.4;
}

function detectImageFormat(dataUrl: string): 'PNG' | 'JPEG' | 'WEBP' {
  if (/^data:image\/(jpeg|jpg)/i.test(dataUrl)) return 'JPEG';
  if (/^data:image\/webp/i.test(dataUrl)) return 'WEBP';
  return 'PNG';
}

function getLastTableY(doc: jsPDF, fallbackY: number): number {
  const finalY = (doc as JsPdfWithAutoTable).lastAutoTable?.finalY;
  return typeof finalY === 'number' && Number.isFinite(finalY) ? finalY : fallbackY;
}

function formatUtcTimestamp(): string {
  const iso = new Date().toISOString();
  return `${iso.slice(0, 10)} ${iso.slice(11, 16)} UTC`;
}

function humanizeUnplacedReason(reason: UnplacedItemSummary['reason']): string {
  switch (reason) {
    case 'door_clearance':
      return 'Exceeds Door Opening Clearance';
    case 'weight_limit':
      return 'Exceeds Vehicle Max Payload Weight';
    case 'oversized_for_container':
      return 'Oversized for Internal Usable Envelope';
    case 'crush_constraint':
      return 'Blocked by Stack / Crush Weight Limit';
    case 'no_space':
    default:
      return 'Insufficient Remaining Cubic Space';
  }
}

function drawPageHeader(
  doc: jsPDF,
  args: PdfExportArgs,
  subtitle: string,
  drawnPages: Set<number>,
  timestamp: string,
): void {
  const pageNum = doc.getCurrentPageInfo().pageNumber;
  if (drawnPages.has(pageNum)) {
    return;
  }
  drawnPages.add(pageNum);

  const headerY = 9;
  const headerH = 18;

  doc.setFillColor(...SLATE_900);
  doc.roundedRect(MARGIN_X, headerY, CONTENT_W, headerH, 1.5, 1.5, 'F');

  // Crisp industrial blue bottom accent rule
  doc.setFillColor(...BLUE_600);
  doc.rect(MARGIN_X, headerY + headerH - 1.2, CONTENT_W, 1.2, 'F');

  let textStartX = MARGIN_X + 4;
  const hasCustomCompany = args.isPro && args.meta.companyName.trim().length > 0;

  if (args.isPro && isValidImageDataUrl(args.meta.logoDataUrl)) {
    try {
      doc.setFillColor(...WHITE);
      doc.roundedRect(MARGIN_X + 3, headerY + 2.5, 12, 12, 1, 1, 'F');
      doc.addImage(
        args.meta.logoDataUrl,
        detectImageFormat(args.meta.logoDataUrl),
        MARGIN_X + 3.6,
        headerY + 3.1,
        10.8,
        10.8,
        undefined,
        'FAST',
      );
      textStartX = MARGIN_X + 18;
    } catch {
      // Fall back cleanly to text-only header if custom logo cannot be decoded
      textStartX = MARGIN_X + 4;
    }
  }

  const brandHeadline = hasCustomCompany
    ? args.meta.companyName.trim().slice(0, 48)
    : 'LOADCRAFT 3D';

  doc.setTextColor(...WHITE);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(brandHeadline, textStartX, headerY + 7.2);

  doc.setTextColor(191, 219, 254);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  const subLabel = hasCustomCompany
    ? `${subtitle}  ·  LoadCraft 3D Pro Engineering Report`
    : subtitle;
  doc.text(subLabel, textStartX, headerY + 12.8);

  // Right metadata column
  const rightX = MARGIN_X + CONTENT_W - 4;
  const planTitle = (args.meta.title.trim() || 'Commercial Shipment Plan').slice(0, 42);
  const refCode = (args.meta.reference.trim() || 'UNASSIGNED').slice(0, 28);

  doc.setTextColor(...WHITE);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text(planTitle, rightX, headerY + 6.8, { align: 'right' });

  doc.setTextColor(...SLATE_200);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.text(
    `Ref: ${refCode}  |  ${timestamp}  |  Units: ${args.lengthUnit.toUpperCase()} / ${args.weightUnit.toUpperCase()}`,
    rightX,
    headerY + 12.6,
    { align: 'right' },
  );
}

function ensureVerticalSpace(
  doc: jsPDF,
  currentY: number,
  requiredMm: number,
  args: PdfExportArgs,
  subtitle: string,
  drawnPages: Set<number>,
  timestamp: string,
): number {
  if (currentY + requiredMm <= MAX_CONTENT_Y) {
    return currentY;
  }
  doc.addPage();
  drawPageHeader(doc, args, subtitle, drawnPages, timestamp);
  return SAFE_TOP_Y;
}

function drawSectionHeading(
  doc: jsPDF,
  title: string,
  y: number,
  accent: RgbTuple = BLUE_600,
): number {
  doc.setFillColor(...accent);
  doc.rect(MARGIN_X, y, 2.2, 5.2, 'F');
  doc.setTextColor(...SLATE_900);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.8);
  doc.text(title, MARGIN_X + 4.5, y + 4);
  return y + 7.2;
}

function drawSnapshotFrame(
  doc: jsPDF,
  x: number,
  y: number,
  w: number,
  h: number,
  caption: string,
  dataUrl: string | undefined,
): void {
  doc.setFillColor(...SLATE_50);
  doc.setDrawColor(...SLATE_200);
  doc.setLineWidth(0.35);
  doc.roundedRect(x, y, w, h, 1.2, 1.2, 'FD');

  // Top caption bar inside frame
  doc.setFillColor(...SLATE_100);
  doc.rect(x + 0.3, y + 0.3, w - 0.6, 5.6, 'F');
  doc.setTextColor(...SLATE_800);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.text(caption, x + 2.5, y + 4.1);

  const innerX = x + 1.8;
  const innerY = y + 6.8;
  const innerW = w - 3.6;
  const innerH = h - 8.4;

  // White well matches the white blueprint snapshot background, so any letterbox is invisible.
  doc.setFillColor(...WHITE);
  doc.rect(innerX, innerY, innerW, innerH, 'F');

  let rendered = false;
  if (isValidImageDataUrl(dataUrl)) {
    try {
      const props = doc.getImageProperties(dataUrl);
      const srcRatio = props.width > 0 && props.height > 0 ? props.width / props.height : 1.6;
      const boxRatio = innerW / innerH;
      let drawW = innerW;
      let drawH = innerH;
      if (srcRatio > boxRatio) {
        drawH = innerW / srcRatio;
      } else {
        drawW = innerH * srcRatio;
      }
      const drawX = innerX + (innerW - drawW) / 2;
      const drawY = innerY + (innerH - drawH) / 2;

      doc.addImage(dataUrl, detectImageFormat(dataUrl), drawX, drawY, drawW, drawH, undefined, 'FAST');
      rendered = true;
    } catch {
      rendered = false;
    }
  }

  if (!rendered) {
    // Clean CAD blueprint placeholder schematic when 3D snapshot is unavailable
    doc.setDrawColor(...SLATE_200);
    doc.setLineWidth(0.2);
    const stepX = innerW / 6;
    const stepY = innerH / 4;
    for (let i = 1; i < 6; i++) {
      doc.line(innerX + stepX * i, innerY, innerX + stepX * i, innerY + innerH);
    }
    for (let j = 1; j < 4; j++) {
      doc.line(innerX, innerY + stepY * j, innerX + innerW, innerY + stepY * j);
    }

    // Wireframe container box icon in center
    const cx = innerX + innerW / 2;
    const cy = innerY + innerH / 2 - 2;
    doc.setDrawColor(...SLATE_400);
    doc.setLineWidth(0.4);
    doc.rect(cx - 12, cy - 5, 20, 10, 'S');
    doc.rect(cx - 8, cy - 8, 20, 10, 'S');
    doc.line(cx - 12, cy - 5, cx - 8, cy - 8);
    doc.line(cx + 8, cy - 5, cx + 12, cy - 8);
    doc.line(cx - 12, cy + 5, cx - 8, cy + 2);
    doc.line(cx + 8, cy + 5, cx + 12, cy + 2);

    doc.setTextColor(...SLATE_600);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.text('3D VIEWPORT SNAPSHOT PLACEHOLDER', cx, innerY + innerH - 3.5, {
      align: 'center',
    });
  }
}

function drawKpiCard(
  doc: jsPDF,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  primaryValue: string,
  secondaryValue: string,
  accent: RgbTuple,
  progressPct?: number,
): void {
  doc.setFillColor(...WHITE);
  doc.setDrawColor(...SLATE_200);
  doc.setLineWidth(0.35);
  doc.roundedRect(x, y, w, h, 1.2, 1.2, 'FD');

  doc.setFillColor(...accent);
  doc.rect(x, y, 1.4, h, 'F');

  doc.setTextColor(...SLATE_600);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.3);
  doc.text(label, x + 3.4, y + 4.3);

  doc.setTextColor(...SLATE_900);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(primaryValue, x + 3.4, y + 9.8);

  doc.setTextColor(...SLATE_600);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.5);
  doc.text(secondaryValue, x + 3.4, y + 13.6);

  if (typeof progressPct === 'number') {
    const clamped = Math.max(0, Math.min(100, Number.isFinite(progressPct) ? progressPct : 0));
    const barX = x + 3.4;
    const barY = y + h - 2.6;
    const barW = w - 6.4;
    doc.setFillColor(...SLATE_200);
    doc.rect(barX, barY, barW, 1.3, 'F');
    doc.setFillColor(...accent);
    doc.rect(barX, barY, (barW * clamped) / 100, 1.3, 'F');
  }
}

function drawAxleBalanceDiagram(
  doc: jsPDF,
  primary: ContainerLoadResult | undefined,
  x: number,
  y: number,
  w: number,
): void {
  const boxH = 12;
  doc.setFillColor(...SLATE_50);
  doc.setDrawColor(...SLATE_200);
  doc.setLineWidth(0.3);
  doc.roundedRect(x, y, w, boxH, 1, 1, 'FD');

  if (!primary) {
    doc.setTextColor(...SLATE_600);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.text(
      'No active container load — add cargo items to compute Center of Gravity and axle equilibrium.',
      x + 4,
      y + 7.2,
    );
    return;
  }

  const spec = primary.container;
  const trackX = x + 28;
  const trackW = w - 58;
  const trackY = y + 6.2;

  doc.setTextColor(...SLATE_800);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.5);
  doc.text('BULKHEAD (X=0)', x + 3, y + 7.2);
  doc.text('REAR DOORS', x + w - 3, y + 7.2, { align: 'right' });

  // Chassis beam
  doc.setDrawColor(...SLATE_400);
  doc.setLineWidth(0.8);
  doc.line(trackX, trackY, trackX + trackW, trackY);

  const lengthMm = Math.max(1, spec.lengthMm);
  const frontNorm = Math.max(0, Math.min(1, spec.axleSpec.frontAxleXMm / lengthMm));
  const rearNorm = Math.max(0, Math.min(1, spec.axleSpec.rearAxleXMm / lengthMm));
  const cogNorm = Math.max(0, Math.min(1, (primary.cog.longitudinalPct || 0) / 100));

  const frontPx = trackX + trackW * frontNorm;
  const rearPx = trackX + trackW * rearNorm;
  const cogPx = trackX + trackW * cogNorm;

  // Front & Rear Axle markers
  const frontColor = primary.axleLoad.frontOverloaded ? RED_600 : SLATE_800;
  const rearColor = primary.axleLoad.rearOverloaded ? RED_600 : SLATE_800;

  doc.setFillColor(...frontColor);
  doc.circle(frontPx, trackY + 1.8, 1.5, 'F');
  doc.setFontSize(5.8);
  doc.setTextColor(...frontColor);
  doc.text(
    `FA ${primary.axleLoad.frontUtilizationPct.toFixed(0)}%`,
    frontPx,
    y + 3.4,
    { align: 'center' },
  );

  doc.setFillColor(...rearColor);
  doc.circle(rearPx, trackY + 1.8, 1.5, 'F');
  doc.setTextColor(...rearColor);
  doc.text(
    `RA ${primary.axleLoad.rearUtilizationPct.toFixed(0)}%`,
    rearPx,
    y + 3.4,
    { align: 'center' },
  );

  // CoG diamond/circle indicator
  const cogColor = primary.cog.isBalanced ? BLUE_600 : AMBER_600;
  doc.setFillColor(...cogColor);
  doc.circle(cogPx, trackY, 1.8, 'F');
  doc.setTextColor(...cogColor);
  doc.setFont('helvetica', 'bold');
  doc.text(
    `CoG ${primary.cog.longitudinalPct.toFixed(1)}%`,
    cogPx,
    y + 10.8,
    { align: 'center' },
  );
}

function drawFreeWatermark(doc: jsPDF): void {
  doc.saveGraphicsState();
  try {
    doc.setGState(new GState({ opacity: 0.16 }));
  } catch {
    // Continue cleanly if GState unsupported in environment
  }
  doc.setTextColor(185, 28, 28);
  doc.setFont('helvetica', 'bold');

  const text = 'LOADCRAFT 3D FREE PREVIEW — UPGRADE FOR FULL STEP-BY-STEP PLAN';
  const angleDeg = 34;
  const rad = (angleDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const maxSpanX = PAGE_W - 2 * MARGIN_X;
  const maxSpanY = PAGE_H - 2 * MARGIN_X;

  // Shrink until the rotated bounding box (text run + glyph height) fits inside the page margins.
  let fontSize = 17;
  let textW = 0;
  let textH = 0;
  for (; fontSize > 6; fontSize -= 0.5) {
    doc.setFontSize(fontSize);
    textW = doc.getTextWidth(text);
    textH = (fontSize * 25.4) / 72;
    if (textW * cos + textH * sin <= maxSpanX && textW * sin + textH * cos <= maxSpanY) break;
  }
  doc.setFontSize(fontSize);

  // jsPDF's `align: 'center'` offsets before rotating, so compute the rotated start point manually:
  // walk half the run back along the text direction (+x, -y in page coords) from the page centre,
  // then drop half a glyph height perpendicular so the run is optically centred on the baseline.
  const cx = PAGE_W / 2;
  const cy = PAGE_H / 2;
  const startX = cx - (textW / 2) * cos + (textH / 2) * 0.7 * sin;
  const startY = cy + (textW / 2) * sin + (textH / 2) * 0.7 * cos;
  doc.text(text, startX, startY, { angle: angleDeg });
  doc.restoreGraphicsState();
}

function stampPageFooters(doc: jsPDF, args: PdfExportArgs): void {
  const totalPages = doc.getNumberOfPages();
  const ref = args.meta.reference.trim() || 'N/A';
  const tierBadge = args.isPro ? 'LoadCraft 3D Pro · Verified Load Plan' : 'LoadCraft 3D Free Summary Preview';

  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(...SLATE_200);
    doc.setLineWidth(0.25);
    doc.line(MARGIN_X, PAGE_H - 12, MARGIN_X + CONTENT_W, PAGE_H - 12);

    doc.setTextColor(...SLATE_600);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.text(`${tierBadge}  |  Shipment Ref: ${ref}`, MARGIN_X, PAGE_H - 7.8);
    doc.text(
      `Page ${p} of ${totalPages}`,
      MARGIN_X + CONTENT_W,
      PAGE_H - 7.8,
      { align: 'right' },
    );
  }
}

function renderSummaryPageOne(
  doc: jsPDF,
  args: PdfExportArgs,
  drawnPages: Set<number>,
  timestamp: string,
): void {
  const { result, snapshots, lengthUnit, weightUnit, isPro } = args;
  drawPageHeader(
    doc,
    args,
    'EXECUTIVE LOAD SUMMARY, 3D VIEWS & AXLE COMPLIANCE',
    drawnPages,
    timestamp,
  );

  const primary = result.containers[0];

  // Vehicle specification bar
  const specY = 29.5;
  const specH = 10.5;
  doc.setFillColor(...SLATE_100);
  doc.setDrawColor(...SLATE_200);
  doc.setLineWidth(0.3);
  doc.roundedRect(MARGIN_X, specY, CONTENT_W, specH, 1, 1, 'FD');

  doc.setTextColor(...SLATE_900);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);

  if (primary) {
    const c = primary.container;
    const dimsText = `${formatLength(c.lengthMm, lengthUnit)} × ${formatLength(c.widthMm, lengthUnit)} × ${formatLength(c.heightMm, lengthUnit)}`;
    const doorText = `Door ${formatLength(c.doorWidthMm, lengthUnit)} × ${formatLength(c.doorHeightMm, lengthUnit)}`;
    const chimneyText =
      c.chimneyGapMm > 0 ? `  |  Chimney Gap: ${formatLength(c.chimneyGapMm, lengthUnit)}` : '';

    doc.text(
      `${c.name}  (${result.containers.length} Container${result.containers.length === 1 ? '' : 's'})`,
      MARGIN_X + 3,
      specY + 4.3,
    );

    doc.setTextColor(...SLATE_600);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.9);
    doc.text(
      `Internal: ${dimsText}  |  ${doorText}  |  Max Payload: ${formatWeight(c.maxPayloadKg, weightUnit)}${chimneyText}`,
      MARGIN_X + 3,
      specY + 8.5,
    );
  } else {
    doc.text('No Containers Packed (Empty Manifest)', MARGIN_X + 3, specY + 6.5);
  }

  // Verification status pill on right of vehicle bar
  const verified = result.verificationPassed;
  const pillColor = verified ? EMERALD_600 : RED_600;
  doc.setFillColor(...pillColor);
  doc.roundedRect(MARGIN_X + CONTENT_W - 34, specY + 2.3, 31, 5.8, 1, 1, 'F');
  doc.setTextColor(...WHITE);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.3);
  doc.text(
    verified ? 'PHYSICS VERIFIED' : 'CHECK WARNINGS',
    MARGIN_X + CONTENT_W - 18.5,
    specY + 6.1,
    { align: 'center' },
  );

  // 4 Telemetry KPI cards
  const kpiY = 42.2;
  const kpiH = 16.5;
  const gap = 3.2;
  const cardW = (CONTENT_W - gap * 3) / 4;

  const totalMaxWeight =
    result.containers.length > 0
      ? result.containers.reduce((s, c) => s + c.container.maxPayloadKg, 0)
      : 1;
  const overallWeightPct =
    result.containers.length > 0 ? (result.totalWeightUsedKg / totalMaxWeight) * 100 : 0;
  const unplacedTotal = result.unplaced.reduce((s, u) => s + u.unplacedQty, 0);

  const worstAxleStatus: AxleLoadResult['status'] = result.containers.some(
    (c) => c.axleLoad.status === 'overloaded',
  )
    ? 'overloaded'
    : result.containers.some((c) => c.axleLoad.status === 'warning')
      ? 'warning'
      : 'safe';

  drawKpiCard(
    doc,
    MARGIN_X,
    kpiY,
    cardW,
    kpiH,
    'VOLUME UTILIZATION',
    `${(result.overallVolumeUtilizationPct || 0).toFixed(1)}%`,
    `${(result.totalVolumeUsedCbm || 0).toFixed(2)} CBM loaded`,
    BLUE_600,
    result.overallVolumeUtilizationPct || 0,
  );

  drawKpiCard(
    doc,
    MARGIN_X + (cardW + gap),
    kpiY,
    cardW,
    kpiH,
    'PAYLOAD WEIGHT',
    `${(overallWeightPct || 0).toFixed(1)}%`,
    formatWeight(result.totalWeightUsedKg || 0, weightUnit),
    SLATE_800,
    overallWeightPct || 0,
  );

  drawKpiCard(
    doc,
    MARGIN_X + (cardW + gap) * 2,
    kpiY,
    cardW,
    kpiH,
    'ITEMS PLACED',
    `${result.totalPlacedQty} / ${result.totalRequestedQty}`,
    unplacedTotal > 0 ? `${unplacedTotal} unplaced overflow` : '100% manifest placed',
    unplacedTotal > 0 ? AMBER_600 : EMERALD_600,
    result.totalRequestedQty > 0
      ? (result.totalPlacedQty / result.totalRequestedQty) * 100
      : 0,
  );

  drawKpiCard(
    doc,
    MARGIN_X + (cardW + gap) * 3,
    kpiY,
    cardW,
    kpiH,
    'AXLE & CoG SAFETY',
    worstAxleStatus.toUpperCase(),
    primary
      ? `Lat ${primary.cog.lateralOffsetPct >= 0 ? '+' : ''}${primary.cog.lateralOffsetPct.toFixed(1)}% · ${primary.limitingFactor}`
      : 'Empty floor',
    getStatusColor(worstAxleStatus),
  );

  // 3D Multi-Angle Blueprint Views
  // Frames are sized from the 1.6:1 snapshot aspect so the renders fill their cards.
  const isoY = 61.2;
  const isoH = 92;
  drawSnapshotFrame(
    doc,
    MARGIN_X,
    isoY,
    CONTENT_W,
    isoH,
    'FIG 1. ISOMETRIC 3/4 VIEW — PACKED CONTAINER ENVELOPE',
    snapshots.iso,
  );

  const subViewY = isoY + isoH + 2.8;
  const subViewW = (CONTENT_W - 3.2) / 2;
  const subViewH = snapshotFrameHeightForWidth(subViewW);

  drawSnapshotFrame(
    doc,
    MARGIN_X,
    subViewY,
    subViewW,
    subViewH,
    'FIG 2. SIDE ELEVATION — LAYERS, CoG & AXLES',
    snapshots.side,
  );

  drawSnapshotFrame(
    doc,
    MARGIN_X + subViewW + 3.2,
    subViewY,
    subViewW,
    subViewH,
    'FIG 3. TOP-DOWN PLAN — FLOOR & LATERAL BALANCE',
    snapshots.top,
  );

  // Axle Load & Center of Gravity Safety Card
  let cursorY = subViewY + subViewH + 3.5;
  cursorY = drawSectionHeading(doc, 'AXLE EQUILIBRIUM & 3D CENTER OF GRAVITY AUDIT', cursorY);

  drawAxleBalanceDiagram(doc, primary, MARGIN_X, cursorY, CONTENT_W);
  cursorY += 14.2;

  const containersForPage1 = isPro ? result.containers : result.containers.slice(0, 2);
  const axleRows =
    containersForPage1.length > 0
      ? containersForPage1.map((c) => [
          `#${c.containerIndex + 1} ${c.container.shortName}`,
          `${formatLength(c.cog.xMm, lengthUnit)}, ${formatLength(c.cog.yMm, lengthUnit)}, ${formatLength(c.cog.zMm, lengthUnit)}`,
          `${c.cog.longitudinalPct.toFixed(1)}% / ${c.cog.lateralOffsetPct >= 0 ? '+' : ''}${c.cog.lateralOffsetPct.toFixed(1)}%`,
          `${formatWeight(c.axleLoad.totalFrontKg, weightUnit)} (${c.axleLoad.frontUtilizationPct.toFixed(1)}%)`,
          `${formatWeight(c.axleLoad.totalRearKg, weightUnit)} (${c.axleLoad.rearUtilizationPct.toFixed(1)}%)`,
          c.axleLoad.status.toUpperCase(),
        ])
      : [['—', 'No cargo loaded', '0.0% / 0.0%', 'Tare only', 'Tare only', 'SAFE']];

  autoTable(doc, {
    startY: cursorY,
    margin: { top: SAFE_TOP_Y, bottom: SAFE_BOTTOM_MARGIN, left: MARGIN_X, right: MARGIN_X },
    head: [['Container', '3D CoG (X, Y, Z)', 'Long. / Lat. %', 'Front Axle (Total)', 'Rear Axle (Total)', 'Status']],
    body: axleRows,
    theme: 'grid',
    rowPageBreak: 'avoid',
    styles: {
      font: 'helvetica',
      fontSize: 7,
      cellPadding: 1.8,
      textColor: SLATE_800,
      lineColor: SLATE_200,
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: SLATE_800,
      textColor: WHITE,
      fontStyle: 'bold',
    },
    didParseCell: (hookData: CellHookData) => {
      if (hookData.section === 'body' && hookData.column.index === 5) {
        const val = String(hookData.cell.raw ?? '');
        hookData.cell.styles.fontStyle = 'bold';
        if (val === 'OVERLOADED') {
          hookData.cell.styles.textColor = RED_600;
        } else if (val === 'WARNING') {
          hookData.cell.styles.textColor = AMBER_600;
        } else {
          hookData.cell.styles.textColor = EMERALD_600;
        }
      }
    },
    didDrawPage: () => {
      drawPageHeader(
        doc,
        args,
        'EXECUTIVE LOAD SUMMARY (CONTINUED)',
        drawnPages,
        timestamp,
      );
    },
  });

  if (!isPro) {
    // Strictly enforce single-page limit on Free tier
    while (doc.getNumberOfPages() > 1) {
      doc.deletePage(doc.getNumberOfPages());
    }
    doc.setPage(1);
    drawFreeWatermark(doc);
  }
}

interface AggregatedSkuRow {
  containerLabel: string;
  sku: string;
  name: string;
  color: string;
  shape: string;
  dimsText: string;
  unitWeightKg: number;
  stopNumber: number;
  qty: number;
  totalWeightKg: number;
}

function aggregatePlacedManifest(
  result: PackResult,
  lengthUnit: DisplayLengthUnit,
): AggregatedSkuRow[] {
  const map = new Map<string, AggregatedSkuRow>();

  for (const containerLoad of result.containers) {
    const cLabel = `#${containerLoad.containerIndex + 1}`;
    for (const item of containerLoad.placed) {
      const key = `${containerLoad.containerIndex}::${item.sku}::${item.stopNumber}::${item.dx}x${item.dy}x${item.dz}`;
      const existing = map.get(key);
      if (existing) {
        existing.qty += 1;
        existing.totalWeightKg += item.weightKg;
      } else {
        map.set(key, {
          containerLabel: cLabel,
          sku: item.sku,
          name: item.name,
          color: item.color,
          shape: item.shape.toUpperCase(),
          dimsText: `${formatLength(item.dx, lengthUnit)} × ${formatLength(item.dz, lengthUnit)} × ${formatLength(item.dy, lengthUnit)}`,
          unitWeightKg: item.weightKg,
          stopNumber: item.stopNumber,
          qty: 1,
          totalWeightKg: item.weightKg,
        });
      }
    }
  }

  return Array.from(map.values());
}

function renderManifestAndAdvisorPages(
  doc: jsPDF,
  args: PdfExportArgs,
  drawnPages: Set<number>,
  timestamp: string,
): void {
  const subtitle = 'CARGO MANIFEST, TYRE MATRIX & FLEET ADVISOR';
  doc.addPage();
  drawPageHeader(doc, args, subtitle, drawnPages, timestamp);

  let cursorY = SAFE_TOP_Y;
  cursorY = drawSectionHeading(doc, 'COLOR-CODED SKU LOADING MANIFEST', cursorY);

  const manifestRows = aggregatePlacedManifest(args.result, args.lengthUnit);
  const swatchColors = manifestRows.map((r) => r.color);

  const tableBody =
    manifestRows.length > 0
      ? manifestRows.map((r) => [
          '',
          r.containerLabel,
          r.sku,
          r.name,
          r.shape,
          r.dimsText,
          `Stop ${r.stopNumber}`,
          String(r.qty),
          formatWeight(r.unitWeightKg, args.weightUnit),
          formatWeight(r.totalWeightKg, args.weightUnit),
        ])
      : [['', '—', '—', 'No cargo items placed in manifest', '—', '—', '—', '0', '0', '0']];

  autoTable(doc, {
    startY: cursorY,
    margin: { top: SAFE_TOP_Y, bottom: SAFE_BOTTOM_MARGIN, left: MARGIN_X, right: MARGIN_X },
    head: [['Color', 'Cntr', 'SKU', 'Cargo Description', 'Shape', 'Placed Footprint (L×W×H)', 'Stop', 'Qty', 'Unit Wt', 'Total Wt']],
    body: tableBody,
    theme: 'striped',
    showHead: 'everyPage',
    rowPageBreak: 'avoid',
    styles: {
      font: 'helvetica',
      fontSize: 7,
      cellPadding: 2,
      textColor: SLATE_800,
    },
    headStyles: {
      fillColor: SLATE_900,
      textColor: WHITE,
      fontStyle: 'bold',
    },
    columnStyles: {
      0: { cellWidth: 11 },
      1: { cellWidth: 11 },
      6: { cellWidth: 14 },
      7: { cellWidth: 11, halign: 'right' },
      8: { cellWidth: 18, halign: 'right' },
      9: { cellWidth: 20, halign: 'right' },
    },
    didDrawCell: (hookData: CellHookData) => {
      if (
        hookData.section === 'body' &&
        hookData.column.index === 0 &&
        manifestRows.length > 0
      ) {
        const hex = swatchColors[hookData.row.index];
        if (hex) {
          const rgb = hexToRgb(hex);
          doc.setFillColor(...rgb);
          doc.setDrawColor(...SLATE_800);
          doc.setLineWidth(0.15);
          const sz = 3.8;
          const cx = hookData.cell.x + (hookData.cell.width - sz) / 2;
          const cy = hookData.cell.y + (hookData.cell.height - sz) / 2;
          doc.roundedRect(cx, cy, sz, sz, 0.5, 0.5, 'FD');
        }
      }
    },
    didDrawPage: () => {
      drawPageHeader(doc, args, subtitle, drawnPages, timestamp);
    },
  });

  cursorY = getLastTableY(doc, cursorY + 14) + 7;

  // Unplaced items table (if any)
  if (args.result.unplaced.length > 0) {
    cursorY = ensureVerticalSpace(doc, cursorY, 28, args, subtitle, drawnPages, timestamp);
    cursorY = drawSectionHeading(
      doc,
      'UNPLACED / OVERFLOW CARGO EXCEPTIONS',
      cursorY,
      AMBER_600,
    );

    autoTable(doc, {
      startY: cursorY,
      margin: { top: SAFE_TOP_Y, bottom: SAFE_BOTTOM_MARGIN, left: MARGIN_X, right: MARGIN_X },
      head: [['SKU', 'Item Name', 'Unplaced Qty', 'Constraint / Rejection Reason']],
      body: args.result.unplaced.map((u) => [
        u.sku,
        u.name,
        String(u.unplacedQty),
        humanizeUnplacedReason(u.reason),
      ]),
      theme: 'grid',
      showHead: 'everyPage',
      rowPageBreak: 'avoid',
      styles: {
        font: 'helvetica',
        fontSize: 7.4,
        cellPadding: 2.2,
        textColor: SLATE_800,
      },
      headStyles: {
        fillColor: AMBER_600,
        textColor: WHITE,
        fontStyle: 'bold',
      },
      didDrawPage: () => {
        drawPageHeader(doc, args, subtitle, drawnPages, timestamp);
      },
    });

    cursorY = getLastTableY(doc, cursorY + 14) + 7;
  }

  // Bridgestone Tyre Pattern Comparison Matrix (if present on any container)
  const containerWithTyres = args.result.containers.find(
    (c) => c.tyreComparisons && c.tyreComparisons.length > 0,
  );
  if (containerWithTyres?.tyreComparisons) {
    cursorY = ensureVerticalSpace(doc, cursorY, 32, args, subtitle, drawnPages, timestamp);
    cursorY = drawSectionHeading(
      doc,
      'BRIDGESTONE TYRE LOADING PATTERN COMPARISON',
      cursorY,
      BLUE_600,
    );

    const bestCount = Math.max(
      ...containerWithTyres.tyreComparisons.map((t) => t.placedCount),
    );

    const patternLabels: Record<string, string> = {
      vertical: 'Vertical (Upright Standing Columns)',
      horizontal: 'Horizontal (Hexagonal Close-Packed Chimneys)',
      cross_laced: 'Cross-Laced (35° Herringbone Rim-Interlock)',
    };

    autoTable(doc, {
      startY: cursorY,
      margin: { top: SAFE_TOP_Y, bottom: SAFE_BOTTOM_MARGIN, left: MARGIN_X, right: MARGIN_X },
      head: [['Arrangement Pattern', 'Tyres Loaded', 'Volume Util %', 'Weight Util %', 'Total Cargo Mass', 'Benchmark']],
      body: containerWithTyres.tyreComparisons.map((tc) => [
        patternLabels[tc.pattern] ?? tc.pattern,
        String(tc.placedCount),
        `${tc.volumeUtilizationPct.toFixed(1)}%`,
        `${tc.weightUtilizationPct.toFixed(1)}%`,
        formatWeight(tc.totalWeightKg, args.weightUnit),
        tc.placedCount === bestCount ? 'OPTIMAL DENSITY' : 'Baseline',
      ]),
      theme: 'grid',
      rowPageBreak: 'avoid',
      styles: {
        font: 'helvetica',
        fontSize: 7.3,
        cellPadding: 2.2,
        textColor: SLATE_800,
      },
      headStyles: {
        fillColor: SLATE_800,
        textColor: WHITE,
        fontStyle: 'bold',
      },
      didDrawPage: () => {
        drawPageHeader(doc, args, subtitle, drawnPages, timestamp);
      },
    });

    cursorY = getLastTableY(doc, cursorY + 14) + 7;
  }

  // Smart Fleet & Utilization Advisor Recommendations
  if (args.result.recommendations.length > 0) {
    cursorY = ensureVerticalSpace(doc, cursorY, 26, args, subtitle, drawnPages, timestamp);
    cursorY = drawSectionHeading(
      doc,
      'SMART UTILIZATION & VEHICLE FIT ADVISOR',
      cursorY,
      EMERALD_600,
    );

    autoTable(doc, {
      startY: cursorY,
      margin: { top: SAFE_TOP_Y, bottom: SAFE_BOTTOM_MARGIN, left: MARGIN_X, right: MARGIN_X },
      head: [['Type', 'Finding', 'Recommended Action']],
      body: args.result.recommendations.map((rec) => [
        rec.severity.toUpperCase(),
        rec.headline,
        rec.detail,
      ]),
      theme: 'grid',
      rowPageBreak: 'avoid',
      styles: {
        font: 'helvetica',
        fontSize: 7.3,
        cellPadding: 2.2,
        textColor: SLATE_800,
      },
      headStyles: {
        fillColor: EMERALD_600,
        textColor: WHITE,
        fontStyle: 'bold',
      },
      columnStyles: {
        0: { cellWidth: 20, fontStyle: 'bold' },
        1: { cellWidth: 52, fontStyle: 'bold' },
      },
      didDrawPage: () => {
        drawPageHeader(doc, args, subtitle, drawnPages, timestamp);
      },
    });
  }
}

function synthesizeFallbackStepGroups(placed: readonly PlacedItem[]): LoadingStepGroup[] {
  const sorted = [...placed].sort((a, b) => a.stepIndex - b.stepIndex);
  return sorted.map((p, idx) => ({
    stepGroupId: idx + 1,
    sku: p.sku,
    name: p.name,
    color: p.color,
    stopNumber: p.stopNumber,
    count: 1,
    instanceIds: [p.instanceId],
    bayRangeMm: [p.x, p.x + p.dx],
    layerYRangeMm: [p.y, p.y + p.dy],
    instructionText: `Step ${idx + 1}: Load 1x ${p.name} (${p.rotation}) at X=${(p.x / 1000).toFixed(2)}m, Y=${(p.y / 1000).toFixed(2)}m`,
  }));
}

function drawSupervisorSignoffBox(doc: jsPDF, y: number, containerLabel: string): void {
  const boxH = 32;
  doc.setFillColor(...SLATE_50);
  doc.setDrawColor(...SLATE_400);
  doc.setLineWidth(0.35);
  doc.roundedRect(MARGIN_X, y, CONTENT_W, boxH, 1.2, 1.2, 'FD');

  doc.setTextColor(...SLATE_900);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text(
    `WAREHOUSE DOCK SUPERVISOR SIGN-OFF — ${containerLabel}`,
    MARGIN_X + 3.5,
    y + 5.2,
  );

  // Pre-departure verification checkboxes
  const checks = [
    'Floor swept & dry',
    'LIFO stop order & fragile top-load verified',
    'Dunnage, lashing & door clearance inspected',
  ];
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.8);
  doc.setTextColor(...SLATE_800);

  let checkX = MARGIN_X + 3.5;
  for (const label of checks) {
    doc.setDrawColor(...SLATE_800);
    doc.setLineWidth(0.3);
    doc.rect(checkX, y + 7.6, 2.8, 2.8, 'S');
    doc.text(label, checkX + 4.2, y + 10);
    checkX += 58;
  }

  // Signature lines
  const fields = [
    'Warehouse Supervisor Name & Signature',
    'Date & Time Loaded',
    'Vehicle / Container No.',
    'Security Seal Number',
  ];
  const colW = (CONTENT_W - 16) / 4;
  for (let i = 0; i < fields.length; i++) {
    const fx = MARGIN_X + 3.5 + i * (colW + 3);
    doc.setDrawColor(...SLATE_400);
    doc.setLineWidth(0.3);
    doc.line(fx, y + 23.5, fx + colW, y + 23.5);
    doc.setTextColor(...SLATE_600);
    doc.setFontSize(6.3);
    doc.text(fields[i]!, fx, y + 27.6);
  }
}

function renderStepByStepPages(
  doc: jsPDF,
  args: PdfExportArgs,
  drawnPages: Set<number>,
  timestamp: string,
): void {
  const { result, snapshots, lengthUnit, weightUnit } = args;

  if (result.containers.length === 0) {
    const subtitle = 'STEP-BY-STEP WAREHOUSE LOADING PLAN';
    doc.addPage();
    drawPageHeader(doc, args, subtitle, drawnPages, timestamp);
    const y = drawSectionHeading(doc, 'STEP-BY-STEP LOADING SEQUENCE (EMPTY MANIFEST)', SAFE_TOP_Y);
    drawSnapshotFrame(
      doc,
      MARGIN_X,
      y + 2,
      CONTENT_W,
      54,
      'NO CONTAINERS PACKED — ADD CARGO ITEMS TO GENERATE LOADING STEPS',
      undefined,
    );
    drawSupervisorSignoffBox(doc, y + 64, 'UNASSIGNED CONTAINER');
    return;
  }

  for (let cIdx = 0; cIdx < result.containers.length; cIdx++) {
    const containerLoad = result.containers[cIdx]!;
    const containerTitle = `CONTAINER ${cIdx + 1} OF ${result.containers.length} (${containerLoad.container.shortName})`;
    const subtitle = `STEP-BY-STEP WAREHOUSE LOADING PLAN — ${containerTitle}`;

    doc.addPage();
    drawPageHeader(doc, args, subtitle, drawnPages, timestamp);

    let cursorY = SAFE_TOP_Y;

    // Container section banner
    doc.setFillColor(...SLATE_100);
    doc.setDrawColor(...SLATE_200);
    doc.setLineWidth(0.3);
    doc.roundedRect(MARGIN_X, cursorY, CONTENT_W, 9.5, 1, 1, 'FD');

    doc.setTextColor(...SLATE_900);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.text(
      `${containerTitle}: ${containerLoad.container.name}`,
      MARGIN_X + 3,
      cursorY + 6.1,
    );

    doc.setTextColor(...SLATE_600);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.text(
      `Vol ${containerLoad.volumeUtilizationPct.toFixed(1)}%  |  Wt ${formatWeight(containerLoad.weightUsedKg, weightUnit)}  |  Units ${containerLoad.placed.length}  |  Axle ${containerLoad.axleLoad.status.toUpperCase()}`,
      MARGIN_X + CONTENT_W - 3,
      cursorY + 6.1,
      { align: 'right' },
    );

    cursorY += 12.5;

    // Progressive 3D Step Snapshot Thumbnails Grid (up to 6 milestones)
    const milestones =
      cIdx === 0 && snapshots.stepSnapshots.length > 0
        ? snapshots.stepSnapshots.slice(0, 6)
        : [];

    if (milestones.length > 0) {
      cursorY = drawSectionHeading(doc, 'PROGRESSIVE 3D LOADING MILESTONES', cursorY);
      const cols = 3;
      const gap = 3.1;
      const thumbW = (CONTENT_W - gap * (cols - 1)) / cols;
      const thumbH = snapshotFrameHeightForWidth(thumbW);

      for (let m = 0; m < milestones.length; m++) {
        const snap = milestones[m]!;
        const col = m % cols;
        const row = Math.floor(m / cols);
        const tx = MARGIN_X + col * (thumbW + gap);
        const ty = cursorY + row * (thumbH + 2.6);
        drawSnapshotFrame(
          doc,
          tx,
          ty,
          thumbW,
          thumbH,
          `${snap.stepLabel} (${snap.placedCount} pcs)`,
          snap.dataUrl,
        );
      }

      const totalRows = Math.ceil(milestones.length / cols);
      cursorY += totalRows * (thumbH + 2.6) + 2.5;
    }

    // Step-by-step instruction checklist table
    cursorY = ensureVerticalSpace(doc, cursorY, 28, args, subtitle, drawnPages, timestamp);
    cursorY = drawSectionHeading(
      doc,
      'DOCK CREW LOADING SEQUENCE & VERIFICATION CHECKLIST',
      cursorY,
    );

    const groups =
      containerLoad.stepGroups.length > 0
        ? containerLoad.stepGroups
        : synthesizeFallbackStepGroups(containerLoad.placed);

    const stepColors = groups.map((g) => g.color);

    const stepBody =
      groups.length > 0
        ? groups.map((g) => [
            `#${g.stepGroupId}`,
            '',
            `${g.sku}\n${g.name}`,
            `${g.count}x`,
            `Stop ${g.stopNumber}`,
            `Bay ${formatLength(g.bayRangeMm[0], lengthUnit)}–${formatLength(g.bayRangeMm[1], lengthUnit)}\nY ${formatLength(g.layerYRangeMm[0], lengthUnit)}`,
            g.instructionText,
            '     [ ] Loaded',
          ])
        : [['—', '', 'No steps', '0', '—', '—', 'Container has zero placed cargo units.', '     [ ] Loaded']];

    autoTable(doc, {
      startY: cursorY,
      margin: { top: SAFE_TOP_Y, bottom: SAFE_BOTTOM_MARGIN + 2, left: MARGIN_X, right: MARGIN_X },
      head: [['Step', 'Clr', 'SKU & Item', 'Qty', 'Stop', 'Bay & Elevation', 'Loading Instruction', 'Dock Check']],
      body: stepBody,
      theme: 'grid',
      showHead: 'everyPage',
      rowPageBreak: 'avoid',
      styles: {
        font: 'helvetica',
        fontSize: 6.9,
        cellPadding: 2,
        textColor: SLATE_800,
        lineColor: SLATE_200,
        lineWidth: 0.2,
        valign: 'middle',
      },
      headStyles: {
        fillColor: SLATE_900,
        textColor: WHITE,
        fontStyle: 'bold',
      },
      columnStyles: {
        0: { cellWidth: 11, fontStyle: 'bold', halign: 'center' },
        1: { cellWidth: 8 },
        2: { cellWidth: 32 },
        3: { cellWidth: 10, fontStyle: 'bold', halign: 'right' },
        4: { cellWidth: 13, halign: 'center' },
        5: { cellWidth: 28 },
        6: { cellWidth: 58 },
        7: { cellWidth: 22, fontStyle: 'bold' },
      },
      didDrawCell: (hookData: CellHookData) => {
        if (hookData.section === 'body') {
          if (hookData.column.index === 1 && groups.length > 0) {
            const hex = stepColors[hookData.row.index];
            if (hex) {
              const rgb = hexToRgb(hex);
              doc.setFillColor(...rgb);
              doc.setDrawColor(...SLATE_800);
              doc.setLineWidth(0.15);
              const sz = 3.6;
              const cx = hookData.cell.x + (hookData.cell.width - sz) / 2;
              const cy = hookData.cell.y + (hookData.cell.height - sz) / 2;
              doc.roundedRect(cx, cy, sz, sz, 0.4, 0.4, 'FD');
            }
          }
          if (hookData.column.index === 7) {
            // Crisp printable checkbox square on left of cell
            doc.setDrawColor(...SLATE_900);
            doc.setLineWidth(0.35);
            const sz = 3.2;
            const bx = hookData.cell.x + 2.2;
            const by = hookData.cell.y + (hookData.cell.height - sz) / 2;
            doc.rect(bx, by, sz, sz, 'S');
          }
        }
      },
      didDrawPage: () => {
        drawPageHeader(doc, args, subtitle, drawnPages, timestamp);
      },
    });

    cursorY = getLastTableY(doc, cursorY + 16) + 6;
    cursorY = ensureVerticalSpace(doc, cursorY, 34, args, subtitle, drawnPages, timestamp);
    drawSupervisorSignoffBox(doc, cursorY, containerTitle);
  }
}

export function generateWarehousePdf(args: PdfExportArgs): Uint8Array {
  // Page content streams stay uncompressed so text remains greppable in the raw bytes (E2E asserts on
  // the watermark string); image weight is handled by JPEG snapshots + per-image 'FAST' Flate for PNGs.
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: false,
  });

  doc.setProperties({
    title: args.meta.title.trim() || 'LoadCraft 3D Warehouse Loading Plan',
    subject: `Shipment Ref: ${args.meta.reference.trim() || 'N/A'}`,
    author: args.isPro && args.meta.companyName.trim() ? args.meta.companyName.trim() : 'LoadCraft 3D',
    creator: 'LoadCraft 3D Planner',
  });

  const drawnHeaderPages = new Set<number>();
  const timestamp = formatUtcTimestamp();

  // Page 1: Summary, KPIs, 3D Multi-Angle Snapshots & Axle/CoG Compliance
  renderSummaryPageOne(doc, args, drawnHeaderPages, timestamp);

  if (args.isPro) {
    // Page 2+: Color-coded SKU Manifest, Unplaced Cargo, Tyre Matrix & Fleet Advisor
    renderManifestAndAdvisorPages(doc, args, drawnHeaderPages, timestamp);

    // Page 3+: Per-Container Step-by-Step Loading Plan + Checkboxes + Supervisor Sign-Off
    renderStepByStepPages(doc, args, drawnHeaderPages, timestamp);
  }

  stampPageFooters(doc, args);

  const arrayBuffer = doc.output('arraybuffer');
  return new Uint8Array(arrayBuffer);
}

function slugifyFilename(raw: string): string {
  const slug = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || 'warehouse-load-plan';
}

export function downloadWarehousePdf(args: PdfExportArgs, filename?: string): void {
  const pdfBytes = generateWarehousePdf(args);
  if (typeof document === 'undefined' || typeof URL === 'undefined') {
    return;
  }

  const resolvedFilename =
    filename ??
    `loadcraft-${slugifyFilename(args.meta.reference || args.meta.title)}${args.isPro ? '' : '-preview'}.pdf`;

  const copy = new Uint8Array(pdfBytes.byteLength);
  copy.set(pdfBytes);
  const blob = new Blob([copy.buffer], { type: 'application/pdf' });
  const objectUrl = URL.createObjectURL(blob);

  try {
    const anchor = document.createElement('a');
    anchor.href = objectUrl;
    anchor.download = resolvedFilename;
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
  } finally {
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
  }
}

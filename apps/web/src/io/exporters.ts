import type { PackResult } from '@loadcraft/engine';

function escapeCsvField(value: string | number): string {
  const text = String(value);
  if (text.includes(',') || text.includes('"') || text.includes('\n') || text.includes('\r')) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

function formatNum(value: number, decimals = 2): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

export function exportManifestCsv(result: PackResult): string {
  const headers = [
    'container',
    'step',
    'sku',
    'name',
    'x_mm',
    'y_mm',
    'z_mm',
    'dx_mm',
    'dy_mm',
    'dz_mm',
    'rotation',
    'weight_kg',
    'stop',
  ];

  const lines: string[] = [headers.join(',')];
  const sortedContainers = [...result.containers].sort(
    (a, b) => a.containerIndex - b.containerIndex,
  );

  for (const containerLoad of sortedContainers) {
    const containerNumber = containerLoad.containerIndex + 1;
    const sortedPlaced = [...containerLoad.placed].sort((a, b) => a.stepIndex - b.stepIndex);

    for (const item of sortedPlaced) {
      const row = [
        containerNumber,
        item.stepIndex,
        item.sku,
        item.name,
        formatNum(item.x, 2),
        formatNum(item.y, 2),
        formatNum(item.z, 2),
        formatNum(item.dx, 2),
        formatNum(item.dy, 2),
        formatNum(item.dz, 2),
        item.rotation,
        formatNum(item.weightKg, 3),
        item.stopNumber,
      ].map(escapeCsvField);

      lines.push(row.join(','));
    }
  }

  return lines.join('\n');
}

export function exportManifestJson(result: PackResult): string {
  return JSON.stringify(result, null, 2);
}

export function downloadTextFile(
  filename: string,
  content: string,
  mimeType = 'text/plain;charset=utf-8',
): void {
  if (typeof document === 'undefined' || typeof URL === 'undefined') {
    return;
  }

  const blob = new Blob([content], { type: mimeType });
  const objectUrl = URL.createObjectURL(blob);
  try {
    const anchor = document.createElement('a');
    anchor.href = objectUrl;
    anchor.download = filename;
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
  } finally {
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  }
}

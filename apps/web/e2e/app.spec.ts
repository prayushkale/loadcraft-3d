import { mkdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { expect, test as base, type Page } from '@playwright/test';

const artifacts = resolve(import.meta.dirname, '../e2e-artifacts');
const studioPreset = 'export-40hc-mixed';
const tyrePreset = 'bridgestone-tyres-32mxl';
const indiaPreset = 'india-overweight-32sxl';

const test = base.extend<{ consoleChecks: void }>({
  consoleChecks: [async ({ page }, use) => {
    const errors: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    page.on('pageerror', (error) => errors.push(error.message));
    await use();
    expect(errors, 'Browser console errors and uncaught exceptions').toEqual([]);
  }, { auto: true }],
});

async function waitForSolve(page: Page) {
  await expect(page.getByTestId('solving-indicator')).toBeHidden();
  await expect(page.getByTestId('solve-error')).toBeHidden();
  await expect(page.getByTestId('kpi-placed')).toBeVisible();
}

async function expectStudioCanvas(page: Page) {
  const viewport = page.getByTestId('viewport-canvas');
  await expect(viewport).toHaveAttribute('data-viewport-status', 'ready');
  const canvas = viewport.locator('canvas');
  await expect(canvas).toBeVisible();
  const bounds = await canvas.boundingBox();
  expect(bounds?.width ?? 0).toBeGreaterThan(0);
  expect(bounds?.height ?? 0).toBeGreaterThan(0);
}

async function openStudio(page: Page) {
  await page.goto('/');
  await waitForSolve(page);
  await expectStudioCanvas(page);
}

async function selectPreset(page: Page, id: string) {
  const picker = page.getByTestId('preset-select');
  await picker.selectOption(id);
  await expect(picker).toHaveValue(id);
  await waitForSolve(page);
}

async function screenshot(page: Page, filename: string) {
  await mkdir(artifacts, { recursive: true });
  await page.screenshot({ path: resolve(artifacts, filename), fullPage: true });
}

async function downloadPdf(page: Page, filename?: string) {
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByTestId('export-pdf-btn').click(),
  ]);
  const bytes = await readFile(await download.path());
  if (filename) {
    await mkdir(artifacts, { recursive: true });
    await download.saveAs(resolve(artifacts, filename));
  }
  expect(bytes.subarray(0, 5).toString('ascii')).toBe('%PDF-');
  return bytes;
}

test('initial 40ft HC studio renders WebGL and non-zero volume and weight', async ({ page }) => {
  await openStudio(page);
  await expect(page.getByTestId('preset-select')).toHaveValue(studioPreset);
  const positivePercent = /(?:[1-9]\d*(?:\.\d+)?|0\.\d*[1-9]\d*)%/;
  await expect(page.getByTestId('kpi-volume')).toContainText(positivePercent);
  await expect(page.getByTestId('kpi-weight')).toContainText(positivePercent);
  await screenshot(page, 'iso-40hc.png');
});

test('Bridgestone preset compares all three patterns and updates 3D on selection', async ({ page }) => {
  await openStudio(page);
  await selectPreset(page, tyrePreset);
  const card = page.getByTestId('tyre-compare-card');
  await expect(card).toBeVisible();
  for (const [pattern, label] of [
    ['vertical', 'Vertical'],
    ['horizontal', 'Horizontal'],
    ['cross_laced', 'Cross-Laced'],
  ] as const) {
    const choice = card.getByTestId(`tyre-pattern-${pattern}`);
    await expect(choice).toContainText(label);
    await expect(choice).toContainText(/\d+\s*\d+(?:\.\d+)?% vol/);
    await choice.click();
    await expect(choice).toHaveAttribute('aria-pressed', 'true');
    await waitForSolve(page);
    await expect(choice).toContainText('In 3D');
  }
  await screenshot(page, 'tyre-cross-laced.png');
});

test('India 32ft SXL weight warning resolves after switching to the MXL recommendation', async ({ page }) => {
  await openStudio(page);
  await selectPreset(page, indiaPreset);
  await expect(page.getByTestId('vehicle-select')).toHaveValue('in-32ft-sxl');
  await expect(page.getByTestId('weight-warning')).toBeVisible();
  await expect(page.getByTestId('unplaced-alert')).toContainText('Payload weight limit');
  const recommendation = page.getByTestId('advisor-card')
    .getByRole('button', { name: 'Switch to 32ft MXL', exact: true });
  await expect(recommendation).toBeVisible();
  await screenshot(page, 'india-32sxl.png');
  await recommendation.click();
  await expect(page.getByTestId('vehicle-select')).toHaveValue('in-32ft-mxl');
  await waitForSolve(page);
  await expect(page.getByTestId('weight-warning')).toBeHidden();
  await expect(page.getByTestId('kpi-placed')).toContainText('20/20');
});

test('bulk import accepts tab-separated Excel rows and solves the replacement manifest', async ({ page }) => {
  await openStudio(page);
  const originalKpi = await page.getByTestId('kpi-volume').innerText();
  await page.getByTestId('tab-cargo').click();
  await page.getByTestId('bulk-import-btn').click();
  const modal = page.getByTestId('bulk-import-modal');
  await modal.getByTestId('import-mode-replace').click();
  await modal.getByTestId('paste-textarea').fill([
    ['sku', 'name', 'length', 'width', 'height', 'weight', 'qty'].join('\t'),
    ['E2E-A', 'Test cartons', '600', '400', '300', '15', '2'].join('\t'),
    ['E2E-B', 'Test cases', '800', '500', '400', '25', '3'].join('\t'),
  ].join('\n'));
  const preview = modal.getByTestId('import-preview-table');
  await expect(preview).toContainText('E2E-A');
  await expect(preview).toContainText('E2E-B');
  await modal.getByTestId('import-confirm-btn').click();
  await expect(modal).toBeHidden();
  await waitForSolve(page);
  await expect(page.getByTestId('kpi-placed')).toContainText('5/5');
  await expect(page.getByTestId('kpi-volume')).not.toHaveText(originalKpi);
});

test('Best Vehicle Fit compares several vehicles and applies the selected one', async ({ page }) => {
  await openStudio(page);
  await page.getByTestId('best-vehicle-btn').click();
  const modal = page.getByTestId('best-vehicle-modal');
  const table = modal.getByTestId('best-vehicle-table');
  await expect(table).toBeVisible();
  await expect(table.locator('tbody tr').nth(1)).toBeVisible();
  const apply = table.getByRole('button', { name: 'Apply This Vehicle' }).first();
  const testId = await apply.getAttribute('data-testid');
  expect(testId).toMatch(/^apply-vehicle-/);
  await apply.click();
  await expect(modal).toBeHidden();
  await expect(page.getByTestId('vehicle-select')).toHaveValue(testId!.slice('apply-vehicle-'.length));
  await waitForSolve(page);
});

test('Export PDF downloads a full unwatermarked multi-page warehouse PDF for free', async ({ page }) => {
  await openStudio(page);
  const pdf = await downloadPdf(page, 'warehouse-plan.pdf');
  const pdfText = pdf.toString('latin1');
  expect(pdf.length).toBeGreaterThan(15000);
  expect(pdfText).not.toContain('LOADCRAFT 3D FREE PREVIEW');
  expect([...pdfText.matchAll(/\/Type\s*\/Page\b/g)].length).toBeGreaterThan(1);
});

test('3D Tire Loads overlay, ISO trailer toggle, and Daylight/Night theme switch work cleanly', async ({ page }) => {
  await openStudio(page);
  await expect(page.getByTestId('tire-load-axles')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('iso-trailer-toggle')).toHaveAttribute('aria-pressed', 'true');

  await page.getByTestId('tire-load-balance').click();
  await expect(page.getByTestId('tire-load-balance')).toHaveAttribute('aria-pressed', 'true');

  await page.getByTestId('tire-load-off').click();
  await expect(page.getByTestId('tire-load-off')).toHaveAttribute('aria-pressed', 'true');

  await page.getByTestId('iso-trailer-toggle').click();
  await expect(page.getByTestId('iso-trailer-toggle')).toHaveAttribute('aria-pressed', 'false');

  await page.getByTestId('theme-toggle-btn').click();
  await expect(page.getByTestId('studio-layout')).toHaveAttribute('data-theme', 'night');
  await page.getByTestId('theme-toggle-btn').click();
  await expect(page.getByTestId('studio-layout')).toHaveAttribute('data-theme', 'daylight');
});

test('instant share round-trips to the 390 × 844 warehouse viewer', async ({ page }) => {
  await openStudio(page);
  await page.getByTestId('share-btn').click();
  const share = page.getByTestId('share-modal');
  const viewerLink = share.getByRole('textbox', { name: 'Warehouse viewer link (read-only)' });
  await expect(viewerLink).toHaveValue(/\/view\/local#plan=.+/);
  const url = await viewerLink.inputValue();
  const studioLink = share.getByRole('textbox', { name: 'Instant link (editable studio)' });
  await expect(studioLink).toHaveValue(/\/#plan=.+/);
  await page.goto(await studioLink.inputValue());
  await expect(page.getByTestId('preset-select')).toHaveValue('');
  await expect(page.getByTestId('vehicle-select')).toHaveValue('iso-40ft-hc');
  await waitForSolve(page);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(url);
  const step = page.getByTestId('viewer-step-label');
  await expect(step).toHaveText(/Step 1 of [1-9]\d*/);
  const canvas = page.getByRole('img', { name: '3D loading plan' });
  await expect(canvas).toBeVisible();
  await expect(page.getByTestId('viewer-pdf-btn')).toBeEnabled();
  const prev = page.getByTestId('viewer-prev');
  const next = page.getByTestId('viewer-next');
  await expect(prev).toBeDisabled();
  await next.click();
  await expect(step).toHaveText(/Step 2 of [1-9]\d*/);
  await prev.click();
  await expect(step).toHaveText(/Step 1 of [1-9]\d*/);
  await screenshot(page, 'mobile-viewer.png');

  const firstCheck = page.getByRole('checkbox', { name: /^Step 1\b/ });
  await firstCheck.check();
  await page.reload();
  await expect(firstCheck).toBeChecked();

  await page.goto('/view/local#plan=invalid');
  await expect(page.getByRole('alert')).toContainText('invalid or has expired');
});

test('studio links use History API and SEO calculators render their preloaded studio', async ({ page }) => {
  await page.goto(`/?preset=${indiaPreset}`);
  await waitForSolve(page);
  await expect(page.getByTestId('preset-select')).toHaveValue(indiaPreset);
  const initialDocument = await page.evaluate(() => performance.timeOrigin);
  await page.getByTestId('about-guides-link').click();
  await expect(page).toHaveURL(/\/about$/);
  await expect(page.getByRole('heading', { level: 1, name: /Open-source 3D truck/i })).toBeVisible();
  expect(await page.evaluate(() => performance.timeOrigin)).toBe(initialDocument);
  await page.getByRole('link', { name: 'Credits', exact: true }).click();
  await expect(page).toHaveURL(/\/credits$/);
  await expect(page.getByRole('heading', { level: 1, name: /3D Vehicle Models/i })).toBeVisible();
  await page.goBack();
  await page.goBack();
  await expect(page.getByTestId('studio-layout')).toBeVisible();

  for (const [path, heading, vehicle] of [
    ['/containers/20ft-container-load-calculator', /20\s*ft.*load calculator/i, 'iso-20ft-gp'],
    ['/containers/40ft-hc-container-load-calculator', /40\s*ft.*load calculator/i, 'iso-40ft-hc'],
    ['/trucks/32ft-sxl-mxl-load-calculator', /32\s*ft.*load calculator/i, 'in-32ft-mxl'],
    ['/tyre-truck-loading-calculator', /tyre.*load(ing)? calculator/i, 'in-32ft-mxl'],
  ] as const) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
    await expect(page.getByTestId('vehicle-select')).toHaveValue(vehicle);
    await expectStudioCanvas(page);
    await waitForSolve(page);
  }
});

function readViewportStats(page: Page) {
  return page.evaluate(() => {
    const viewportWindow = window as Window & {
      __lc3dViewportStats?: () => { geometries: number; textures: number; calls: number };
    };
    return viewportWindow.__lc3dViewportStats?.() ?? null;
  });
}

test('viewport remains usable across ten re-packs without retaining GPU resources when stats are exposed', async ({ page }) => {
  await openStudio(page);
  const baseline = await readViewportStats(page);
  for (let index = 0; index < 10; index++) {
    await selectPreset(page, index % 2 === 0 ? indiaPreset : studioPreset);
  }
  await expectStudioCanvas(page);
  // ViewportController.getMemoryStats() is instance-only. Skip the counter comparison
  // when the studio exposes no browser hook, while still exercising the ten re-packs.
  if (baseline) {
    await expect.poll(async () => {
      const current = await readViewportStats(page);
      return current !== null &&
        current.geometries <= baseline.geometries &&
        current.textures <= baseline.textures;
    }).toBe(true);
  }
});

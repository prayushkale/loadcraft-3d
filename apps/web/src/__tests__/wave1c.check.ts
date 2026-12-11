import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// Enable extensionless TypeScript relative imports used by @loadcraft/engine under Bundler resolution
registerHooks({
  resolve(specifier, context, nextResolve) {
    try {
      return nextResolve(specifier, context);
    } catch (err) {
      if (
        (specifier.startsWith('./') || specifier.startsWith('../')) &&
        context.parentURL?.startsWith('file:')
      ) {
        const candidateTs = new URL(`${specifier}.ts`, context.parentURL);
        if (existsSync(fileURLToPath(candidateTs))) {
          return nextResolve(candidateTs.href, context);
        }
        const candidateTsx = new URL(`${specifier}.tsx`, context.parentURL);
        if (existsSync(fileURLToPath(candidateTsx))) {
          return nextResolve(candidateTsx.href, context);
        }
      }
      throw err;
    }
  },
});

// Minimal in-memory localStorage polyfill for Node store persistence tests
class MemoryStorage implements Storage {
  private map = new Map<string, string>();
  get length(): number {
    return this.map.size;
  }
  clear(): void {
    this.map.clear();
  }
  getItem(key: string): string | null {
    return this.map.has(key) ? (this.map.get(key) ?? null) : null;
  }
  key(index: number): string | null {
    return Array.from(this.map.keys())[index] ?? null;
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
  setItem(key: string, value: string): void {
    this.map.set(key, String(value));
  }
}

Object.defineProperty(globalThis, 'localStorage', {
  value: new MemoryStorage(),
  configurable: true,
  writable: true,
});

const __dirname = dirname(fileURLToPath(import.meta.url));

function makeTestPngDataUrl(seedByte: number): string {
  // Valid 32x32 uncompressed RGBA PNG wrapped as data URL so jsPDF fast-png decodes it cleanly
  // Construct a valid PNG using zlib store/deflate via node:zlib
  return buildPngDataUrl(160, 100, seedByte);
}

import { deflateSync } from 'node:zlib';

function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i]!;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Uint8Array): Buffer {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([typeBuf, Buffer.from(data)]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([lenBuf, body, crcBuf]);
}

function buildPngDataUrl(width: number, height: number, seed: number): string {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const rowStride = 1 + width * 3;
  const raw = Buffer.alloc(height * rowStride);
  for (let y = 0; y < height; y++) {
    const rowStart = y * rowStride;
    raw[rowStart] = 0; // filter None
    for (let x = 0; x < width; x++) {
      const px = rowStart + 1 + x * 3;
      raw[px] = (x * 7 + y * 3 + seed) & 0xff;
      raw[px + 1] = (x * 5 + y * 11 + seed * 3) & 0xff;
      raw[px + 2] = (x * 13 + y * 2 + seed * 7) & 0xff;
    }
  }
  const compressed = deflateSync(raw, { level: 1 });
  const png = Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', new Uint8Array(0)),
  ]);
  return `data:image/png;base64,${png.toString('base64')}`;
}

async function main(): Promise<void> {
  const engine = await import('@loadcraft/engine');
  const solverMod = await import('../workers/solverClient');
  const shareMod = await import('../store/shareCodec');
  const importersMod = await import('../io/importers');
  const exportersMod = await import('../io/exporters');
  const storeMod = await import('../store/usePlannerStore');
  const pdfMod = await import('../pdf/pdfExporter');

  const iso40hc = engine.getContainerById('iso-40ft-hc');
  assert.ok(iso40hc, 'iso-40ft-hc must exist in catalog');
  const preset = engine.DEMO_PRESETS.find((p) => p.id === 'export-40hc-mixed');
  assert.ok(preset, 'export-40hc-mixed preset must exist');

  // -------------------------------------------------------------------------
  // 1. solverClient tests: request ID ordering, SupersededError, errors, terminate
  // -------------------------------------------------------------------------
  {
    let terminatedCount = 0;
    const inbox: Array<{ id: number; shouldFail?: boolean }> = [];
    const bridge: { postBack: ((msg: unknown) => void) | null } = { postBack: null };

    solverMod.setWorkerFactoryForTests(() => {
      const mock: import('../workers/solverClient').WorkerLike = {
        onmessage: null,
        onerror: null,
        onmessageerror: null,
        postMessage(data) {
          inbox.push({ id: data.id, shouldFail: data.items[0]?.sku === 'BOOM' });
          bridge.postBack = (payload: unknown) => {
            mock.onmessage?.({
              data: payload,
            } as MessageEvent<import('../workers/solver.worker').SolverWorkerResponse>);
          };
        },
        terminate() {
          terminatedCount += 1;
        },
      };
      return mock;
    });

    const p1 = solverMod.solveAsync(iso40hc, preset.items, engine.DEFAULT_PACK_OPTIONS);
    const p2 = solverMod.solveAsync(iso40hc, preset.items, engine.DEFAULT_PACK_OPTIONS);

    // p1 MUST be rejected with SupersededError
    await assert.rejects(
      p1,
      (err: unknown) => err instanceof solverMod.SupersededError,
      'Stale request p1 must reject with SupersededError',
    );
    assert.ok(inbox[1]!.id > inbox[0]!.id, 'Request IDs must increase monotonically');

    // Stale response arriving out of order is ignored
    const emptyResult = engine.packLoadPlan(iso40hc, [], engine.DEFAULT_PACK_OPTIONS);
    bridge.postBack?.({ id: inbox[0]!.id, ok: true, result: emptyResult });
    bridge.postBack?.({ id: inbox[1]!.id, ok: true, result: emptyResult });

    const r2 = await p2;
    assert.equal(r2.verificationPassed, true);

    // Worker error surfaces as rejected promise
    const boomItem = { ...preset.items[0]!, sku: 'BOOM' };
    const pErr = solverMod.solveAsync(iso40hc, [boomItem], engine.DEFAULT_PACK_OPTIONS);
    const lastId = inbox[inbox.length - 1]!.id;
    bridge.postBack?.({ id: lastId, ok: false, error: 'Simulated solver failure' });
    await assert.rejects(pErr, /Simulated solver failure/);

    // terminate() cleans up worker and rejects in-flight request
    const pTerm = solverMod.solveAsync(iso40hc, preset.items, engine.DEFAULT_PACK_OPTIONS);
    solverMod.terminate();
    assert.ok(terminatedCount >= 1, 'terminate() must call worker.terminate()');
    await assert.rejects(pTerm);

    // Restore default worker factory
    solverMod.setWorkerFactoryForTests(null);
  }

  // -------------------------------------------------------------------------
  // 2. shareCodec tests: #plan= encoding, decoding, strict validation
  // -------------------------------------------------------------------------
  {
    const hash = shareMod.encodePlanToHash({
      title: 'Test Export Plan',
      container: iso40hc,
      items: preset.items,
      options: engine.DEFAULT_PACK_OPTIONS,
      shipmentMeta: {
        title: 'Test Export Plan',
        reference: 'REF-100',
        companyName: 'Acme Freight',
      },
    });
    assert.ok(hash.startsWith('#plan='), 'Encoded hash must start with #plan=');

    const decoded = shareMod.decodePlanFromHash(hash);
    assert.ok(decoded, 'Valid hash must decode');
    assert.equal(decoded.v, 1);
    assert.equal(decoded.title, 'Test Export Plan');
    assert.equal(decoded.container.id, 'iso-40ft-hc');
    assert.equal(decoded.items.length, preset.items.length);
    assert.equal(decoded.shipmentMeta?.companyName, 'Acme Freight');

    // Also works with full URL or raw plan= string
    assert.ok(shareMod.decodePlanFromHash(`https://loadcraft.app/view/local${hash}`));
    assert.ok(shareMod.decodePlanFromHash(hash.slice(1)));

    // Malformed / tampered inputs return null
    assert.equal(shareMod.decodePlanFromHash(''), null);
    assert.equal(shareMod.decodePlanFromHash('#other=123'), null);
    assert.equal(shareMod.decodePlanFromHash('#plan=!!!not-valid-lz!!!'), null);

    const LZ = await import('lz-string');
    const compress =
      'compressToEncodedURIComponent' in LZ && typeof LZ.compressToEncodedURIComponent === 'function'
        ? LZ.compressToEncodedURIComponent
        : (LZ as unknown as { default: typeof LZ }).default.compressToEncodedURIComponent;

    const badVersion = compress(JSON.stringify({ ...decoded, v: 2 }));
    assert.equal(shareMod.decodePlanFromHash(`#plan=${badVersion}`), null);

    const badContainer = compress(
      JSON.stringify({
        ...decoded,
        container: { ...decoded.container, lengthMm: -500 },
      }),
    );
    assert.equal(shareMod.decodePlanFromHash(`#plan=${badContainer}`), null);

    const badItem = compress(
      JSON.stringify({
        ...decoded,
        items: [{ ...decoded.items[0], shape: 'pyramid' }],
      }),
    );
    assert.equal(shareMod.decodePlanFromHash(`#plan=${badItem}`), null);
  }

  // -------------------------------------------------------------------------
  // 3. importers + sample-manifest.csv + exporters tests
  // -------------------------------------------------------------------------
  {
    // Tab-separated Excel paste with imperial units + header aliases + fragile + palette
    const tsv = [
      'Code\tDescription\tL\tDiameter\tTread\tWt\tCount\tShape\tFragile\tMax_Load\tStop',
      'SKU-1\tHeavy Crate\t40\t30\t20\t100\t4\tbox\tno\t500\t2',
      'SKU-2\tGlass Display\t24\t20\t18\t30\t2\tbox\tyes\t200\t1',
      'SKU-3\tPCR Tyre\t\t25\t8.5\t22\t20\ttyre\tfalse\t\t1',
      'SKU-BAD\tBroken Row\t-10\t20\t10\t15\t2\tbox\tno\t\t1',
    ].join('\n');

    const parsedTsv = importersMod.parseTabularText(tsv, 'in', 'lb');
    assert.equal(parsedTsv.items.length, 3);
    assert.equal(parsedTsv.skippedRows, 1);
    assert.ok(parsedTsv.warnings.length >= 1, 'Invalid row should produce warning');

    // Unit conversion checks: 40 in = 1016 mm, 100 lb = 45.359 kg
    assert.ok(Math.abs(parsedTsv.items[0]!.lengthMm - 1016) < 0.05);
    assert.ok(Math.abs(parsedTsv.items[0]!.weightKg - 45.359) < 0.05);
    assert.equal(parsedTsv.items[0]!.stopNumber, 2);
    assert.equal(parsedTsv.items[0]!.color, '#2563eb');

    // Fragile rule: fragile => stackable false & maxLoadOnTopKg 0
    assert.equal(parsedTsv.items[1]!.fragile, true);
    assert.equal(parsedTsv.items[1]!.stackable, false);
    assert.equal(parsedTsv.items[1]!.maxLoadOnTopKg, 0);
    assert.equal(parsedTsv.items[1]!.color, '#ea580c');

    // Tyre diameter mirroring: length blank + diameter=25in => lengthMm = widthMm = 635mm
    assert.equal(parsedTsv.items[2]!.shape, 'tyre');
    assert.ok(Math.abs(parsedTsv.items[2]!.lengthMm - 635) < 0.05);
    assert.equal(parsedTsv.items[2]!.lengthMm, parsedTsv.items[2]!.widthMm);
    assert.equal(parsedTsv.items[2]!.color, '#059669');

    // Verify public/sample-manifest.csv has ~12 realistic mixed rows and parses cleanly
    const sampleCsvPath = resolve(__dirname, '../../public/sample-manifest.csv');
    assert.ok(existsSync(sampleCsvPath), 'public/sample-manifest.csv must exist');
    const sampleCsvText = readFileSync(sampleCsvPath, 'utf8');
    const sampleParsed = importersMod.parseTabularText(sampleCsvText, 'mm', 'kg');
    assert.ok(
      sampleParsed.items.length >= 10 && sampleParsed.items.length <= 15,
      `Expected ~12 rows in sample-manifest.csv, got ${sampleParsed.items.length}`,
    );
    assert.equal(sampleParsed.skippedRows, 0);
    const shapes = new Set(sampleParsed.items.map((i) => i.shape));
    assert.ok(shapes.has('box') && shapes.has('pallet') && shapes.has('cylinder') && shapes.has('tyre'));

    // parseExcelFile end-to-end on real valid .xlsx zip + graceful failure on corrupt file
    const validXlsxFile = buildMinimalXlsxFile([
      ['SKU', 'Item', 'Length', 'Width', 'Height', 'Weight', 'Qty', 'Shape', 'Stop'],
      ['XLS-01', 'CNC Spindle Box', '100', '80', '60', '45', '5', 'box', '2'],
      ['XLS-02', 'Hydraulic Drum', '58', '58', '88', '180', '4', 'cylinder', '1'],
    ]);
    const validXlsxRes = await importersMod.parseExcelFile(validXlsxFile, 'cm', 'kg');
    assert.equal(validXlsxRes.items.length, 2, `Expected 2 xlsx items, warnings: ${validXlsxRes.warnings.join('; ')}`);
    assert.equal(validXlsxRes.items[0]!.lengthMm, 1000); // 100 cm -> 1000 mm
    assert.equal(validXlsxRes.items[1]!.shape, 'cylinder');

    const badFile = new File([new Uint8Array([1, 2, 3, 4])], 'bad.xlsx');
    const badXlsxRes = await importersMod.parseExcelFile(badFile, 'mm', 'kg');
    assert.equal(badXlsxRes.items.length, 0);
    assert.ok(badXlsxRes.warnings.length > 0);

    // Exporters check
    const mockPackResult = buildFixturePackResult(iso40hc, preset.items);
    const csvOut = exportersMod.exportManifestCsv(mockPackResult);
    const csvLines = csvOut.trim().split('\n');
    assert.equal(csvLines.length, 1 + 3); // header + 3 placed instances across 2 containers
    assert.ok(csvLines[0]!.includes('container') && csvLines[0]!.includes('step') && csvLines[0]!.includes('rotation'));
    const jsonOut = exportersMod.exportManifestJson(mockPackResult);
    assert.equal(JSON.parse(jsonOut).totalPlacedQty, 3);
  }

  // -------------------------------------------------------------------------
  // 4. usePlannerStore tests: init preset, entitlements, licensing, undo/redo
  // -------------------------------------------------------------------------
  {
    const store = storeMod.usePlannerStore;
    const initial = store.getState();
    assert.equal(initial.container.id, 'iso-40ft-hc');
    assert.equal(initial.items.length, 5);

    // Wait briefly for initial solveAsync() microtask
    await new Promise((r) => setTimeout(r, 30));
    assert.equal(store.getState().isSolving, false);

    // Entitlement gate: 5 SKUs / 336 items on free tier => allowed === false
    const freeEnt = store.getState().getEntitlement();
    assert.equal(freeEnt.allowed, false);
    assert.equal(freeEnt.exceededSkuLimit, true);
    assert.equal(freeEnt.exceededItemLimit, true);

    // Units, colorMode, xray, step,shipmentMeta, applyVehicle, setTyrePattern
    store.getState().setUnits('cm', 'lb');
    assert.equal(store.getState().lengthUnit, 'cm');
    assert.equal(store.getState().weightUnit, 'lb');
    store.getState().setUnits('mm', 'kg');

    store.getState().setColorMode('stop');
    assert.equal(store.getState().colorMode, 'stop');
    store.getState().toggleXray();
    assert.equal(store.getState().xrayMode, true);
    store.getState().toggleXray();
    assert.equal(store.getState().xrayMode, false);

    store.getState().setShipmentMeta({ companyName: 'Bridgestone Logistics India' });
    assert.equal(store.getState().shipmentMeta.companyName, 'Bridgestone Logistics India');

    store.getState().loadPreset('bridgestone-tyres-32mxl');
    assert.equal(store.getState().container.id, 'in-32ft-mxl');
    store.getState().setTyrePattern('tyre-650', 'cross_laced');
    assert.equal(
      store.getState().items.find((i) => i.id === 'tyre-650')?.tyrePattern,
      'cross_laced',
    );

    store.getState().applyVehicle('iso-20ft-gp');
    assert.equal(store.getState().container.id, 'iso-20ft-gp');

    // Undo / Redo across vehicle & tyre edits + history cap 100 check
    store.getState().undo();
    assert.equal(store.getState().container.id, 'in-32ft-mxl');
    store.getState().redo();
    assert.equal(store.getState().container.id, 'iso-20ft-gp');

    for (let i = 0; i < 105; i++) {
      store.getState().setOptions({ minSupportRatio: 0.75 + (i % 10) * 0.01 });
    }
    assert.equal(store.getState().historyPast.length, 100, 'historyPast must cap at 100 entries');

    // Expired token rejected cleanly
    const expiredIso = new Date(Date.now() - 60_000).toISOString();
    const expiredTokenPayload = Buffer.from(
      JSON.stringify({ licenseKey: 'LC3D-EXP-000', tier: 'day_pass', expiresAt: expiredIso }),
    ).toString('base64url');
    const expiredSig = Buffer.from('hmac-sha256-valid-signature-bytes').toString('base64url');
    const origFetchBeforeExp = globalThis.fetch;
    globalThis.fetch = (async () => {
      throw new Error('Offline');
    }) as unknown as typeof fetch;
    const expRes = await store.getState().activateLicense(`${expiredTokenPayload}.${expiredSig}`);
    assert.equal(expRes.ok, false);
    globalThis.fetch = origFetchBeforeExp;

    // Signed token activation + localStorage persistence + entitlement pass
    const futureIso = new Date(Date.now() + 86_400_000).toISOString();
    const tokenPayload = Buffer.from(
      JSON.stringify({
        licenseKey: 'LC3D-PRO-9999',
        tier: 'pro_monthly',
        expiresAt: futureIso,
      }),
    ).toString('base64url');
    const fakeSig = Buffer.from('hmac-sha256-valid-signature-bytes').toString('base64url');
    const signedToken = `${tokenPayload}.${fakeSig}`;

    // Mock fetch to simulate offline network so signed token path is exercised
    const origFetch = globalThis.fetch;
    globalThis.fetch = (async () => {
      throw new Error('Network offline');
    }) as unknown as typeof fetch;

    const actRes = await store.getState().activateLicense(signedToken);
    assert.equal(actRes.ok, true);
    assert.equal(actRes.tier, 'pro_monthly');
    assert.equal(store.getState().getEntitlement().allowed, true);
    assert.ok(globalThis.localStorage.getItem('loadcraft:license:v1')?.includes('pro_monthly'));

    // claimCheckout test with mocked API response
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          ready: true,
          licenseKey: 'LC3D-DAY-1234',
          tier: 'day_pass',
          expiresAt: futureIso,
          signedToken,
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      )) as unknown as typeof fetch;

    const claimRes = await store.getState().claimCheckout('sess_test_123', {
      maxAttempts: 2,
      intervalMs: 5,
    });
    assert.equal(claimRes.claimed, true);
    assert.equal(store.getState().license.tier, 'day_pass');
    globalThis.fetch = origFetch;

    // Manual edit guard against engine contract stubs throwing at runtime:
    // Inject a fixture packResult, select an item, call nudgeSelectedItem;
    // even if Wave 1A physics stub throws "not implemented yet", store must catch & surface manualMoveError cleanly!
    const fixtureResult = buildFixturePackResult(iso40hc, preset.items);
    store.setState({
      container: iso40hc,
      items: [...preset.items],
      packResult: fixtureResult,
      activeContainerIndex: 0,
      selectedInstanceId: 'exp-hardware#0',
      manualMoveError: null,
    });
    const moveRes = store.getState().nudgeSelectedItem({ x: 50 });
    if (!moveRes.valid) {
      // Either stub threw or physics rejected: must record error without crashing
      assert.ok(store.getState().manualMoveError, 'Rejected/stubbed manual move must record manualMoveError');
    } else {
      // Once Wave 1A lands real physics, valid move mutates x and pushes history!
      assert.equal(
        store.getState().packResult?.containers[0]?.placed.find((p) => p.instanceId === 'exp-hardware#0')?.x,
        50,
      );
      store.getState().undo();
      assert.equal(
        store.getState().packResult?.containers[0]?.placed.find((p) => p.instanceId === 'exp-hardware#0')?.x,
        0,
      );
    }
  }

  // -------------------------------------------------------------------------
  // 5. pdfExporter tests: Free (1 page + watermark + >15KB) vs Pro (multi-page + >freeSize) + empty resilience
  // -------------------------------------------------------------------------
  {
    const fixtureResult = buildFixturePackResult(iso40hc, preset.items, 38);
    const isoImg = makeTestPngDataUrl(17);
    const sideImg = makeTestPngDataUrl(53);
    const topImg = makeTestPngDataUrl(99);
    const snapshots = {
      iso: isoImg,
      side: sideImg,
      top: topImg,
      stepSnapshots: [
        { stepLabel: 'Step 1 — Bulkhead Base', placedCount: 1, dataUrl: isoImg },
        { stepLabel: 'Step 2 — Mid Bay Stack', placedCount: 2, dataUrl: sideImg },
        { stepLabel: 'Step 3 — Final Door Tier', placedCount: 3, dataUrl: topImg },
      ],
    };
    const meta = {
      title: 'Mumbai Export Consolidation',
      reference: 'SHP-2026-8841',
      companyName: 'Apex Global Freight Pvt Ltd',
      logoDataUrl: isoImg,
    };

    // Free PDF
    const freeBytes = pdfMod.generateWarehousePdf({
      result: fixtureResult,
      snapshots,
      meta,
      lengthUnit: 'mm',
      weightUnit: 'kg',
      isPro: false,
    });
    const freeText = Buffer.from(freeBytes).toString('latin1');
    assert.ok(freeText.startsWith('%PDF-'), 'Free PDF must start with %PDF-');
    assert.ok(
      freeBytes.byteLength > 15_000,
      `Free PDF with snapshots must be > 15 KB, got ${freeBytes.byteLength} bytes`,
    );
    const freePageMatches = freeText.match(/\/Type\s*\/Page\b/g) ?? [];
    assert.equal(freePageMatches.length, 1, 'Free tier PDF must be strictly 1 page');
    assert.ok(
      freeText.includes('LOADCRAFT 3D FREE PREVIEW'),
      'Free tier PDF must include diagonal watermark text',
    );

    // Pro PDF (multi-page, multi-container, 38 step rows -> paginates cleanly across pages, > freeBytes)
    const proBytes = pdfMod.generateWarehousePdf({
      result: fixtureResult,
      snapshots,
      meta,
      lengthUnit: 'cm',
      weightUnit: 'kg',
      isPro: true,
    });
    const proText = Buffer.from(proBytes).toString('latin1');
    assert.ok(proText.startsWith('%PDF-'), 'Pro PDF must start with %PDF-');
    assert.ok(
      proBytes.byteLength > freeBytes.byteLength,
      `Pro PDF (${proBytes.byteLength}) must be larger than Free PDF (${freeBytes.byteLength})`,
    );
    const proPageMatches = proText.match(/\/Type\s*\/Page\b/g) ?? [];
    assert.ok(
      proPageMatches.length >= 4,
      `Pro PDF with 2 containers & 38 steps should span >= 4 pages, got ${proPageMatches.length}`,
    );
    assert.ok(
      !proText.includes('LOADCRAFT 3D FREE PREVIEW'),
      'Pro tier PDF must NOT contain Free preview watermark',
    );
    assert.ok(proText.includes('Apex Global Freight Pvt Ltd'), 'Pro PDF must display custom company name');
    assert.ok(proText.includes('Loaded'), 'Pro PDF must include Loaded checkboxes');
    assert.ok(proText.includes('Supervisor'), 'Pro PDF must include Supervisor sign-off footer');

    // Zero-container & missing-snapshots resilience check
    const emptyBytes = pdfMod.generateWarehousePdf({
      result: {
        containers: [],
        unplaced: [],
        totalRequestedQty: 0,
        totalPlacedQty: 0,
        totalVolumeUsedCbm: 0,
        overallVolumeUtilizationPct: 0,
        totalWeightUsedKg: 0,
        solverStrategyUsed: 'none',
        solveTimeMs: 0,
        recommendations: [],
        verificationPassed: true,
        verificationErrors: [],
      },
      snapshots: { iso: '', side: '', top: '', stepSnapshots: [] },
      meta: { title: '', reference: '', companyName: '' },
      lengthUnit: 'mm',
      weightUnit: 'kg',
      isPro: true,
    });
    assert.ok(Buffer.from(emptyBytes).toString('latin1').startsWith('%PDF-'));
  }

  console.log('ALL WAVE 1C CHECKS PASSED!');
}

function buildFixturePackResult(
  container: import('@loadcraft/engine').ContainerSpec,
  items: readonly import('@loadcraft/engine').CargoItemInput[],
  extraStepCount = 2,
): import('@loadcraft/engine').PackResult {
  const first = items[0]!;
  const second = items[1] ?? first;
  const stepGroups: import('@loadcraft/engine').LoadingStepGroup[] = [];
  for (let s = 1; s <= extraStepCount; s++) {
    stepGroups.push({
      stepGroupId: s,
      sku: s % 2 === 1 ? first.sku : second.sku,
      name: s % 2 === 1 ? first.name : second.name,
      color: s % 2 === 1 ? first.color : second.color,
      stopNumber: s % 2 === 1 ? 2 : 1,
      count: 4,
      instanceIds: [`${first.id}#${s - 1}`],
      bayRangeMm: [(s - 1) * 600, s * 600],
      layerYRangeMm: [0, 1200],
      instructionText: `Step ${s}: Load 4x ${s % 2 === 1 ? first.name : second.name} upright at Bay ${((s - 1) * 0.6).toFixed(1)}m-${(s * 0.6).toFixed(1)}m`,
    });
  }

  const c1: import('@loadcraft/engine').ContainerLoadResult = {
    containerIndex: 0,
    container,
    placed: [
      {
        instanceId: 'exp-hardware#0',
        itemId: first.id,
        sku: first.sku,
        name: first.name,
        shape: first.shape,
        color: first.color,
        stopNumber: 2,
        weightKg: first.weightKg,
        x: 0,
        y: 0,
        z: 0,
        dx: first.lengthMm,
        dy: first.heightMm,
        dz: first.widthMm,
        rotation: 'LWH',
        stepIndex: 1,
        stepGroupId: 1,
        supportRatio: 1,
        loadAboveKg: 0,
        containerIndex: 0,
      },
      {
        instanceId: 'exp-linen#0',
        itemId: second.id,
        sku: second.sku,
        name: second.name,
        shape: second.shape,
        color: second.color,
        stopNumber: 1,
        weightKg: second.weightKg,
        x: 1200,
        y: 0,
        z: 0,
        dx: second.lengthMm,
        dy: second.heightMm,
        dz: second.widthMm,
        rotation: 'LWH',
        stepIndex: 2,
        stepGroupId: 2,
        supportRatio: 1,
        loadAboveKg: 0,
        containerIndex: 0,
      },
    ],
    stepGroups,
    volumeUsedCbm: 48.4,
    containerVolumeCbm: 76.3,
    volumeUtilizationPct: 63.4,
    weightUsedKg: 14200,
    weightUtilizationPct: 49.7,
    cog: {
      xMm: 5820,
      yMm: 980,
      zMm: 1175,
      longitudinalPct: 48.4,
      lateralOffsetPct: -0.1,
      isBalanced: true,
    },
    axleLoad: {
      cargoFrontKg: 7300,
      cargoRearKg: 6900,
      totalFrontKg: 9300,
      totalRearKg: 8800,
      frontUtilizationPct: 56.4,
      rearUtilizationPct: 47.6,
      frontOverloaded: false,
      rearOverloaded: false,
      status: 'safe',
    },
    limitingFactor: 'volume',
    tyreComparisons: [
      { pattern: 'vertical', placedCount: 180, volumeUtilizationPct: 52.1, weightUtilizationPct: 24.8, totalWeightKg: 1980 },
      { pattern: 'horizontal', placedCount: 204, volumeUtilizationPct: 59.0, weightUtilizationPct: 28.1, totalWeightKg: 2244 },
      { pattern: 'cross_laced', placedCount: 238, volumeUtilizationPct: 68.9, weightUtilizationPct: 32.7, totalWeightKg: 2618 },
    ],
  };

  const c2: import('@loadcraft/engine').ContainerLoadResult = {
    ...c1,
    containerIndex: 1,
    placed: [
      {
        instanceId: 'exp-linen#1',
        itemId: second.id,
        sku: second.sku,
        name: second.name,
        shape: second.shape,
        color: second.color,
        stopNumber: 1,
        weightKg: second.weightKg,
        x: 0,
        y: 0,
        z: 0,
        dx: second.lengthMm,
        dy: second.heightMm,
        dz: second.widthMm,
        rotation: 'WLH',
        stepIndex: 1,
        stepGroupId: 1,
        supportRatio: 1,
        loadAboveKg: 0,
        containerIndex: 1,
      },
    ],
    stepGroups: stepGroups.slice(0, 3),
    volumeUsedCbm: 18.2,
    volumeUtilizationPct: 23.9,
    weightUsedKg: 4100,
    weightUtilizationPct: 14.3,
  };

  return {
    containers: [c1, c2],
    unplaced: [
      {
        itemId: 'oversized-1',
        sku: 'OVR-MACH-01',
        name: 'Oversized Industrial Press',
        unplacedQty: 1,
        reason: 'door_clearance',
      },
    ],
    totalRequestedQty: 4,
    totalPlacedQty: 3,
    totalVolumeUsedCbm: 66.6,
    overallVolumeUtilizationPct: 43.6,
    totalWeightUsedKg: 18300,
    solverStrategyUsed: 'strategy_height_layers',
    solveTimeMs: 24.5,
    recommendations: [
      {
        severity: 'savings',
        headline: 'Container 2 under-utilized (23.9% vol)',
        detail: 'Consolidate overflow 18.2 CBM into a 20ft Standard Container to reduce drayage cost.',
        suggestedContainerId: 'iso-20ft-gp',
      },
    ],
    verificationPassed: true,
    verificationErrors: [],
  };
}

function buildMinimalXlsxFile(rows: string[][]): File {
  const esc = (s: string): string =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const colLetter = (idx: number): string => String.fromCharCode(65 + idx);
  const sheetRowsXml = rows
    .map(
      (r, rIdx) =>
        `<row r="${rIdx + 1}">${r
          .map(
            (val, cIdx) =>
              `<c r="${colLetter(cIdx)}${rIdx + 1}" t="inlineStr"><is><t>${esc(val)}</t></is></c>`,
          )
          .join('')}</row>`,
    )
    .join('');

  const files: Array<{ name: string; content: string }> = [
    {
      name: '[Content_Types].xml',
      content:
        '<?xml version="1.0" encoding="UTF-8"?>' +
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/>' +
        '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
        '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
        '</Types>',
    },
    {
      name: '_rels/.rels',
      content:
        '<?xml version="1.0" encoding="UTF-8"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
        '</Relationships>',
    },
    {
      name: 'xl/workbook.xml',
      content:
        '<?xml version="1.0" encoding="UTF-8"?>' +
        '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
        '<sheets><sheet name="Manifest" sheetId="1" r:id="rId1"/></sheets>' +
        '</workbook>',
    },
    {
      name: 'xl/_rels/workbook.xml.rels',
      content:
        '<?xml version="1.0" encoding="UTF-8"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
        '</Relationships>',
    },
    {
      name: 'xl/worksheets/sheet1.xml',
      content:
        '<?xml version="1.0" encoding="UTF-8"?>' +
        '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
        `<sheetData>${sheetRowsXml}</sheetData>` +
        '</worksheet>',
    },
  ];

  // Pack uncompressed ZIP (method 0)
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const entry of files) {
    const nameBuf = Buffer.from(entry.name, 'utf8');
    const dataBuf = Buffer.from(entry.content, 'utf8');
    const crc = crc32(dataBuf);

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0, 6);
    localHeader.writeUInt16LE(0, 8); // store
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(dataBuf.length, 18);
    localHeader.writeUInt32LE(dataBuf.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);

    localParts.push(localHeader, nameBuf, dataBuf);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(dataBuf.length, 20);
    centralHeader.writeUInt32LE(dataBuf.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt32LE(offset, 42);

    centralParts.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + dataBuf.length;
  }

  const centralDir = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(centralDir.length, 12);
  eocd.writeUInt32LE(offset, 16);

  const zipBytes = Buffer.concat([...localParts, centralDir, eocd]);
  return new File([zipBytes], 'manifest.xlsx', {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

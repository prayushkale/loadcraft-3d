import { FREE_LIMITS, type DisplayLengthUnit, type DisplayWeightUnit, type ImportParseResult } from '@loadcraft/engine';
import { ClipboardPaste, Crown, Download, FileSpreadsheet, TriangleExclamationPoint, Upload } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { parseExcelFile, parseTabularText } from '../io/importers';
import { selectIsPro, usePlannerStore } from '../store/usePlannerStore';
import { useStudio } from './studioContext';
import { Button, Modal, Notice, Segmented, SelectField, TabList, TabPanel, cx } from './ui';

type ImportTab = 'paste' | 'upload';

const LENGTH_UNITS: ReadonlyArray<{ value: DisplayLengthUnit; label: string }> = [
  { value: 'mm', label: 'Millimetres (mm)' },
  { value: 'cm', label: 'Centimetres (cm)' },
  { value: 'm', label: 'Metres (m)' },
  { value: 'in', label: 'Inches (in)' },
  { value: 'ft', label: 'Feet (ft)' },
];
const WEIGHT_UNITS: ReadonlyArray<{ value: DisplayWeightUnit; label: string }> = [
  { value: 'kg', label: 'Kilograms (kg)' },
  { value: 'lb', label: 'Pounds (lb)' },
];

const PLACEHOLDER = `sku\tname\tshape\tlength\twidth\theight\tweight\tqty\tstop
CTN-A\tCarton A\tbox\t600\t400\t400\t18\t40\t1
PLT-B\tEuro pallet\tpallet\t1200\t800\t1100\t320\t6\t2`;

export function BulkImportModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { openModal } = useStudio();
  const isPro = usePlannerStore(selectIsPro);
  const [tab, setTab] = useState<ImportTab>('paste');
  const [text, setText] = useState('');
  const [lengthUnit, setLengthUnit] = useState<DisplayLengthUnit>('mm');
  const [weightUnit, setWeightUnit] = useState<DisplayWeightUnit>('kg');
  const [mode, setMode] = useState<'replace' | 'append'>('replace');
  const [fileResult, setFileResult] = useState<ImportParseResult | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [fileBusy, setFileBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const lastFile = useRef<File | null>(null);

  const pasteResult = useMemo<ImportParseResult | null>(() => {
    if (!text.trim()) return null;
    try {
      return parseTabularText(text, lengthUnit, weightUnit);
    } catch (err) {
      return { items: [], warnings: [err instanceof Error ? err.message : 'Could not parse pasted data.'], skippedRows: 0 };
    }
  }, [text, lengthUnit, weightUnit]);

  const parseFile = async (file: File, lu = lengthUnit, wu = weightUnit) => {
    setFileBusy(true);
    setFileName(file.name);
    lastFile.current = file;
    try {
      const isExcel = /\.xlsx$/i.test(file.name) || file.type.includes('spreadsheetml');
      setFileResult(isExcel ? await parseExcelFile(file, lu, wu) : parseTabularText(await file.text(), lu, wu));
    } catch (err) {
      setFileResult({ items: [], warnings: [err instanceof Error ? err.message : 'Could not read file.'], skippedRows: 0 });
    } finally {
      setFileBusy(false);
    }
  };

  const result = tab === 'paste' ? pasteResult : fileResult;
  const items = result?.items ?? [];
  const limited = !isPro && items.length > FREE_LIMITS.maxSkus;
  const importable = limited ? items.slice(0, FREE_LIMITS.maxSkus) : items;

  const changeUnits = (lu: DisplayLengthUnit, wu: DisplayWeightUnit) => {
    setLengthUnit(lu);
    setWeightUnit(wu);
    if (tab === 'upload' && lastFile.current) void parseFile(lastFile.current, lu, wu);
  };

  const confirm = () => {
    if (importable.length === 0) return;
    usePlannerStore.getState().bulkImportItems(importable, mode);
    setText('');
    setFileResult(null);
    setFileName(null);
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      testId="bulk-import-modal"
      icon={<FileSpreadsheet size={15} className="text-cyan-300" aria-hidden />}
      title="Bulk import cargo"
      description="Paste rows straight from Excel / Google Sheets, or upload a .csv / .xlsx manifest. Headers are matched automatically."
      footer={
        <>
          <a href="/sample-manifest.csv" download="loadcraft-sample-manifest.csv" className="mr-auto inline-flex h-8 items-center gap-1.5 text-xs text-zinc-400 hover:text-white">
            <Download size={13} aria-hidden /> Sample CSV template
          </a>
          <Segmented
            ariaLabel="Import mode"
            value={mode}
            onChange={setMode}
            options={[
              { value: 'replace', label: 'Replace manifest', testId: 'import-mode-replace' },
              { value: 'append', label: 'Append', testId: 'import-mode-append' },
            ]}
          />
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" testId="import-confirm-btn" disabled={importable.length === 0} onClick={confirm}>
            Import {importable.length > 0 ? `${importable.length} SKU${importable.length === 1 ? '' : 's'}` : ''}
          </Button>
        </>
      }
    >
      <TabList
        idBase="lc-import"
        ariaLabel="Import source"
        value={tab}
        onChange={setTab}
        tabs={[
          { value: 'paste', label: 'Paste from Excel', icon: <ClipboardPaste size={13} aria-hidden />, testId: 'import-tab-paste' },
          { value: 'upload', label: 'Upload .csv / .xlsx', icon: <Upload size={13} aria-hidden />, testId: 'import-tab-upload' },
        ]}
      />

      <div className="mt-3 grid grid-cols-2 gap-2 sm:max-w-sm">
        <SelectField label="Length unit in file" value={lengthUnit} onChange={(lu) => changeUnits(lu, weightUnit)} options={LENGTH_UNITS} testId="import-length-unit" />
        <SelectField label="Weight unit in file" value={weightUnit} onChange={(wu) => changeUnits(lengthUnit, wu)} options={WEIGHT_UNITS} testId="import-weight-unit" />
      </div>

      {tab === 'paste' ? (
        <TabPanel idBase="lc-import" value="paste" className="mt-3">
          <label htmlFor="lc-paste" className="sr-only">
            Pasted rows
          </label>
          <textarea
            id="lc-paste"
            data-testid="paste-textarea"
            data-autofocus
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={PLACEHOLDER}
            spellCheck={false}
            rows={7}
            className="lc-num w-full resize-y border border-zinc-700 bg-zinc-950 p-2 text-[12px] text-zinc-100 placeholder:text-zinc-600 focus:border-cyan-400 focus:outline-none"
          />
        </TabPanel>
      ) : (
        <TabPanel idBase="lc-import" value="upload" className="mt-3">
          <input
            ref={fileRef}
            type="file"
            accept=".csv,.tsv,.txt,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            className="sr-only"
            data-testid="import-file-input"
            aria-label="Choose manifest file"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void parseFile(f);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const f = e.dataTransfer.files[0];
              if (f) void parseFile(f);
            }}
            className="flex w-full flex-col items-center justify-center gap-1.5 border border-dashed border-zinc-600 bg-zinc-950 px-4 py-8 text-xs text-zinc-400 hover:border-cyan-500 hover:text-zinc-200"
          >
            <Upload size={20} aria-hidden />
            {fileBusy ? 'Reading file…' : fileName ? `Loaded ${fileName} — click to choose another` : 'Drop a .csv or .xlsx file here, or click to browse'}
          </button>
        </TabPanel>
      )}

      {result ? (
        <div className="mt-3 grid gap-2">
          {result.warnings.length > 0 ? (
            <Notice tone="warn" icon={<TriangleExclamationPoint size={13} aria-hidden />}>
              <ul className="grid gap-0.5">
                {result.warnings.slice(0, 6).map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
                {result.warnings.length > 6 ? <li>…and {result.warnings.length - 6} more</li> : null}
              </ul>
            </Notice>
          ) : null}
          {limited ? (
            <Notice
              tone="accent"
              icon={<Crown size={13} aria-hidden />}
              testId="import-free-limit"
              action={
                <Button size="xs" variant="secondary" onClick={() => openModal('upgrade')}>
                  Unlock
                </Button>
              }
            >
              Free plan previews the first {FREE_LIMITS.maxSkus} SKUs of an import ({items.length} found). Unlock to import the full manifest.
            </Notice>
          ) : null}
          <div className="text-[11px] text-zinc-400" aria-live="polite">
            <span className="lc-num text-zinc-200">{items.length}</span> SKUs parsed
            {result.skippedRows > 0 ? (
              <>
                {' '}
                · <span className="lc-num text-amber-300">{result.skippedRows}</span> rows skipped
              </>
            ) : null}
          </div>
          {items.length > 0 ? (
            <div className="lc-scroll max-h-56 overflow-auto border border-zinc-800">
              <table className="w-full text-left text-[11px]" data-testid="import-preview-table">
                <thead className="sticky top-0 bg-zinc-900 text-[10px] uppercase tracking-wide text-zinc-500">
                  <tr>
                    <th className="px-2 py-1.5 font-medium">SKU</th>
                    <th className="px-2 py-1.5 font-medium">Name</th>
                    <th className="px-2 py-1.5 font-medium">Shape</th>
                    <th className="px-2 py-1.5 text-right font-medium">L×W×H mm</th>
                    <th className="px-2 py-1.5 text-right font-medium">kg</th>
                    <th className="px-2 py-1.5 text-right font-medium">Qty</th>
                    <th className="px-2 py-1.5 text-right font-medium">Stop</th>
                  </tr>
                </thead>
                <tbody className="lc-num">
                  {items.map((it, i) => (
                    <tr key={it.id} className={cx('border-t border-zinc-800', limited && i >= FREE_LIMITS.maxSkus && 'opacity-35')}>
                      <td className="px-2 py-1 text-zinc-100">
                        <span aria-hidden className="mr-1.5 inline-block h-2 w-2 align-middle" style={{ backgroundColor: it.color }} />
                        {it.sku}
                      </td>
                      <td className="max-w-[160px] truncate px-2 py-1 font-sans text-zinc-300">{it.name}</td>
                      <td className="px-2 py-1 text-zinc-400">{it.shape}</td>
                      <td className="px-2 py-1 text-right text-zinc-200">
                        {Math.round(it.lengthMm)}×{Math.round(it.widthMm)}×{Math.round(it.heightMm)}
                      </td>
                      <td className="px-2 py-1 text-right text-zinc-200">{Number(it.weightKg.toFixed(2))}</td>
                      <td className="px-2 py-1 text-right text-zinc-200">{it.quantity}</td>
                      <td className="px-2 py-1 text-right text-zinc-400">{it.stopNumber}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </div>
      ) : null}
    </Modal>
  );
}

import { Building, Crown, FileJson, FolderOpen, ImageUp, Save, Settings2, Sheet, Trash } from 'lucide-react';
import { useRef, useState } from 'react';
import { downloadTextFile, exportManifestCsv, exportManifestJson } from '../io/exporters';
import { isSaasMonetizationEnabled, selectIsPro, usePlannerStore } from '../store/usePlannerStore';
import { useStudio } from './studioContext';
import { Badge, Button, FieldLabel, Notice, Section, TextField, Toggle } from './ui';

const MAX_LOGO_BYTES = 300 * 1024;

function ProTag() {
  return (
    <Badge tone="warn">
      <Crown size={9} aria-hidden /> Pro
    </Badge>
  );
}

export function SettingsPanel() {
  const { openModal } = useStudio();
  const options = usePlannerStore((s) => s.options);
  const meta = usePlannerStore((s) => s.shipmentMeta);
  const savedProjects = usePlannerStore((s) => s.savedProjects);
  const hasResult = usePlannerStore((s) => s.packResult !== null);
  const isPro = usePlannerStore(selectIsPro);
  const saasMode = isSaasMonetizationEnabled();
  const [projectName, setProjectName] = useState('');
  const [logoError, setLogoError] = useState<string | null>(null);
  const [savedFlash, setSavedFlash] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const store = usePlannerStore.getState;

  const supportPct = Math.round(options.minSupportRatio * 100);

  const onLogo = (file: File | undefined) => {
    setLogoError(null);
    if (!file) return;
    if (!/^image\/(png|jpeg|svg\+xml|webp)$/.test(file.type)) {
      setLogoError('Use a PNG, JPEG, WebP or SVG image.');
      return;
    }
    if (file.size > MAX_LOGO_BYTES) {
      setLogoError('Logo must be under 300 KB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') store().setShipmentMeta({ logoDataUrl: reader.result });
    };
    reader.onerror = () => setLogoError('Could not read that file.');
    reader.readAsDataURL(file);
  };

  const exportData = (kind: 'json' | 'csv') => {
    if (!isPro) {
      openModal('upgrade');
      return;
    }
    const result = store().packResult;
    if (!result) return;
    const base = (meta.reference || 'loadcraft-plan').replace(/[^a-z0-9-_]+/gi, '-');
    if (kind === 'json') downloadTextFile(`${base}-coordinates.json`, exportManifestJson(result), 'application/json');
    else downloadTextFile(`${base}-coordinates.csv`, exportManifestCsv(result), 'text/csv;charset=utf-8');
  };

  return (
    <div>
      <Section title="Packing Rules" icon={<Settings2 size={12} aria-hidden />}>
        <Toggle
          label="Multi-container auto-split"
          badge={saasMode && !isPro ? <ProTag /> : null}
          description="Spawn additional vehicles (up to 10) until every valid item is placed."
          checked={options.multiContainer}
          testId="multi-container-toggle"
          onChange={(multiContainer) => {
            if (multiContainer && !isPro) {
              openModal('upgrade');
              return;
            }
            store().setOptions({ multiContainer });
          }}
        />
        <Toggle
          label="Auto-rebalance heavy items"
          description="Prefer placements that keep the centre of gravity between the axles."
          checked={options.prioritizeAxleBalance}
          testId="axle-balance-toggle"
          onChange={(prioritizeAxleBalance) => store().setOptions({ prioritizeAxleBalance })}
        />
        <Toggle
          label="Enforce door clearance"
          description="Reject items that cannot physically pass through the rear door opening."
          checked={options.enforceDoorClearance}
          testId="door-clearance-toggle"
          onChange={(enforceDoorClearance) => store().setOptions({ enforceDoorClearance })}
        />
        <div className="mt-2">
          <FieldLabel htmlFor="lc-min-support" hint={<span className="lc-num font-semibold text-[var(--ink-primary)]">{supportPct}%</span>}>
            Min base support
          </FieldLabel>
          <input
            id="lc-min-support"
            data-testid="min-support-slider"
            type="range"
            min={60}
            max={100}
            step={5}
            value={supportPct}
            aria-valuetext={`${supportPct} percent`}
            onChange={(e) => store().setOptions({ minSupportRatio: Number(e.target.value) / 100 })}
            className="lc-range w-full"
            style={{ ['--lc-fill' as string]: `${((supportPct - 60) / 40) * 100}%` }}
          />
          <div className="lc-num flex justify-between text-[10px] text-[var(--ink-muted)]">
            <span>60%</span>
            <span>75% default</span>
            <span>100%</span>
          </div>
        </div>
      </Section>

      <Section title="PDF Header & Branding" icon={<Building size={12} aria-hidden />}>
        <div className="grid gap-2">
          <TextField label="Shipment title" value={meta.title} maxLength={200} onChange={(title) => store().setShipmentMeta({ title })} testId="shipment-title-input" />
          <div className="grid grid-cols-2 gap-2">
            <TextField label="Shipment ref" mono value={meta.reference} maxLength={120} onChange={(reference) => store().setShipmentMeta({ reference })} testId="shipment-ref-input" />
            <TextField label="Company" value={meta.companyName} maxLength={200} onChange={(companyName) => store().setShipmentMeta({ companyName })} testId="company-name-input" />
          </div>
          <div>
            <FieldLabel hint={saasMode && !isPro ? 'printed on Pro PDFs' : 'printed on exported PDFs'}>Company logo</FieldLabel>
            <div className="flex items-center gap-2">
              <div className="flex h-10 w-20 items-center justify-center border border-[var(--border-subtle)] bg-[var(--surface-card)]">
                {meta.logoDataUrl ? (
                  <img src={meta.logoDataUrl} alt="Company logo preview" className="max-h-8 max-w-[72px] object-contain" />
                ) : (
                  <span className="text-[10px] text-[var(--ink-muted)]">No logo</span>
                )}
              </div>
              <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" className="sr-only" aria-label="Upload company logo" data-testid="logo-upload-input" onChange={(e) => onLogo(e.target.files?.[0])} />
              <Button size="sm" variant="outline" onClick={() => fileRef.current?.click()}>
                <ImageUp size={13} aria-hidden /> Upload
              </Button>
              {meta.logoDataUrl ? (
                <Button size="sm" variant="ghost" onClick={() => store().setShipmentMeta({ logoDataUrl: undefined })}>
                  Remove
                </Button>
              ) : null}
            </div>
            {logoError ? <p role="alert" className="mt-1 text-[11px] text-[var(--status-danger)]">{logoError}</p> : null}
          </div>
        </div>
      </Section>

      <Section title="Saved Projects" icon={<FolderOpen size={12} aria-hidden />}>
        <form
          className="flex items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const rec = store().saveLocalProject(projectName.trim() || undefined);
            setProjectName('');
            setSavedFlash(rec.name);
            window.setTimeout(() => setSavedFlash(null), 2500);
          }}
        >
          <TextField label="Project name" value={projectName} onChange={setProjectName} placeholder={meta.title || 'Untitled plan'} className="flex-1" testId="project-name-input" />
          <Button type="submit" size="md" variant="secondary" testId="save-project-btn">
            <Save size={13} aria-hidden /> Save
          </Button>
        </form>
        {savedFlash ? (
          <p role="status" className="mt-1.5 text-[11px] font-medium text-[var(--status-safe)]">
            Saved “{savedFlash}” in this browser.
          </p>
        ) : null}
        {savedProjects.length === 0 ? (
          <p className="mt-2 text-[11.5px] text-[var(--ink-secondary)]">Projects are stored locally in this browser — nothing is uploaded.</p>
        ) : (
          <ul className="mt-2 grid gap-1.5" aria-label="Saved projects">
            {savedProjects.map((p) => (
              <li key={p.id} className="flex items-center gap-2 border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2.5 py-1.5">
                <button type="button" onClick={() => store().loadLocalProject(p.id)} className="min-w-0 flex-1 text-left" data-testid={`load-project-${p.id}`}>
                  <span className="block truncate text-xs font-medium text-[var(--ink-primary)]">{p.name}</span>
                  <span className="lc-num block text-[10px] text-[var(--ink-muted)]">
                    {new Date(p.savedAt).toLocaleString()} · {p.items.length} SKUs · {p.container.shortName}
                  </span>
                </button>
                <button type="button" aria-label={`Delete ${p.name}`} onClick={() => store().deleteLocalProject(p.id)} className="flex h-7 w-7 items-center justify-center text-[var(--ink-muted)] hover:text-[var(--status-danger)]">
                  <Trash size={12} aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title="Coordinate Export" icon={<FileJson size={12} aria-hidden />} actions={saasMode && !isPro ? <ProTag /> : null}>
        <div className="grid grid-cols-2 gap-2">
          <Button size="sm" variant="outline" disabled={!hasResult} onClick={() => exportData('json')} testId="export-json-btn">
            <FileJson size={13} aria-hidden /> JSON
          </Button>
          <Button size="sm" variant="outline" disabled={!hasResult} onClick={() => exportData('csv')} testId="export-csv-btn">
            <Sheet size={13} aria-hidden /> CSV
          </Button>
        </div>
        {saasMode && !isPro ? (
          <div className="mt-2">
            <Notice tone="neutral">Exact placement coordinates (mm) for WMS / ERP hand-off are included with any paid plan.</Notice>
          </div>
        ) : (
          <p className="mt-2 text-[11px] text-[var(--ink-secondary)]">
            Export exact placement coordinates (mm) and orientations for WMS / ERP integration — free with no limits.
          </p>
        )}
      </Section>
    </div>
  );
}

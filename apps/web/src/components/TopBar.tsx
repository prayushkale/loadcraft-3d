import { DEMO_PRESETS, VEHICLE_CATALOG, type VehicleRegion } from '@loadcraft/engine';
import { BadgeCheck, BookOpen, Crown, FileDown, LoaderCircle, Moon, Redo2, Share2, Sun, Truck, Undo2 } from 'lucide-react';
import { useState } from 'react';
import { downloadWarehousePdf } from '../pdf/pdfExporter';
import {
  isSaasMonetizationEnabled,
  selectActiveContainerLoad,
  selectCanRedo,
  selectCanUndo,
  selectIsPro,
  usePlannerStore,
} from '../store/usePlannerStore';
import { useStudio } from './studioContext';
import { TIER_LABELS } from './studioLogic';
import { Button, IconButton, cx } from './ui';

export const REGION_LABELS: Record<VehicleRegion, string> = {
  global_iso: 'Global ISO Containers',
  india_truck: 'India Trucks',
  na_eu_trailer: 'NA / EU Trailers',
  custom: 'Custom',
};

const REGION_ORDER: VehicleRegion[] = ['global_iso', 'india_truck', 'na_eu_trailer'];

export function BrandMark({ className }: { className?: string }) {
  return (
    <a href="/" className={cx('flex items-center gap-2 focus:outline-none', className)}>
      <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden className="shrink-0">
        <path d="M12 2.5 21 7.5v9L12 21.5 3 16.5v-9z" fill="none" stroke="currentColor" strokeWidth="1.8" className="text-[var(--accent-primary)]" />
        <path d="M3 7.5 12 12.5 21 7.5M12 12.5v9" fill="none" stroke="currentColor" strokeWidth="1.6" className="text-[var(--accent-primary)]" />
        <path d="M7.5 5 16.5 10" stroke="currentColor" strokeWidth="1.4" className="text-[var(--ink-primary)]" />
      </svg>
      <span className="font-display text-sm font-bold tracking-tight text-[var(--ink-primary)]">
        LoadCraft<span className="ml-1 text-[var(--accent-primary)]">3D</span>
      </span>
    </a>
  );
}

function slugify(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'loadcraft'
  );
}

const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)));

type ExportState = 'idle' | 'capturing' | 'building' | 'error';

export function TopBar() {
  const { openModal, captureSnapshots } = useStudio();
  const activePresetId = usePlannerStore((s) => s.activePresetId);
  const container = usePlannerStore((s) => s.container);
  const lengthUnit = usePlannerStore((s) => s.lengthUnit);
  const themeMode = usePlannerStore((s) => s.themeMode);
  const isSolving = usePlannerStore((s) => s.isSolving);
  const hasResult = usePlannerStore((s) => s.packResult !== null);
  const canUndo = usePlannerStore(selectCanUndo);
  const canRedo = usePlannerStore(selectCanRedo);
  const isPro = usePlannerStore(selectIsPro);
  const tier = usePlannerStore((s) => s.license.tier);
  const [exportState, setExportState] = useState<ExportState>('idle');

  const saasMode = isSaasMonetizationEnabled();
  const isImperial = lengthUnit === 'in' || lengthUnit === 'ft';
  const inCatalog = VEHICLE_CATALOG.some((v) => v.id === container.id);
  const exporting = exportState === 'capturing' || exportState === 'building';

  const onExportPdf = async () => {
    const state = usePlannerStore.getState();
    const result = state.packResult;
    if (!result || exporting) return;
    try {
      setExportState('capturing');
      await nextFrame();
      const load = selectActiveContainerLoad(state);
      const snapshots = load ? captureSnapshots(load) : { iso: '', side: '', top: '', stepSnapshots: [] };
      setExportState('building');
      await nextFrame();
      const base = state.shipmentMeta.reference || state.shipmentMeta.title || state.container.shortName;
      downloadWarehousePdf(
        {
          result,
          snapshots,
          meta: state.shipmentMeta,
          lengthUnit: state.lengthUnit,
          weightUnit: state.weightUnit,
          isPro: selectIsPro(state),
        },
        `${slugify(base)}-loading-plan.pdf`,
      );
      setExportState('idle');
    } catch (err) {
      console.error('[LoadCraft] PDF export failed', err);
      setExportState('error');
      window.setTimeout(() => setExportState('idle'), 4000);
    }
  };

  const exportLabel =
    exportState === 'capturing'
      ? 'Capturing 3D…'
      : exportState === 'building'
        ? 'Building PDF…'
        : exportState === 'error'
          ? 'Export failed — retry'
          : 'Export PDF';

  return (
    <header
      role="banner"
      className="lc-scroll flex h-14 shrink-0 items-center gap-2 overflow-x-auto border-b border-[var(--border-subtle)] bg-[var(--surface-panel)] px-3.5"
    >
      <BrandMark className="mr-1 shrink-0" />
      {!saasMode ? (
        <span className="lc-num hidden shrink-0 border border-[var(--status-safe-border)] bg-[var(--status-safe-bg)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--status-safe)] sm:inline-flex">
          MIT FREE
        </span>
      ) : null}
      <span aria-hidden className="mx-1 hidden h-5 w-px bg-[var(--border-subtle)] sm:inline-block" />

      <label className="sr-only" htmlFor="lc-preset-select">
        Demo preset
      </label>
      <select
        id="lc-preset-select"
        data-testid="preset-select"
        value={activePresetId ?? ''}
        onChange={(e) => {
          if (e.target.value) usePlannerStore.getState().loadPreset(e.target.value);
        }}
        className="h-9 max-w-[200px] border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2 text-xs font-medium text-[var(--ink-primary)] hover:border-[var(--border-strong)] focus:border-[var(--accent-primary)] focus:outline-none"
      >
        <option value="" disabled>
          Custom plan
        </option>
        {DEMO_PRESETS.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}
          </option>
        ))}
      </select>

      <div className="flex h-9 items-center border border-[var(--border-subtle)] bg-[var(--surface-card)] pl-2.5 hover:border-[var(--border-strong)] focus-within:border-[var(--accent-primary)]">
        <Truck size={14} className="shrink-0 text-[var(--accent-primary)]" aria-hidden />
        <label className="sr-only" htmlFor="lc-vehicle-select">
          Vehicle
        </label>
        <select
          id="lc-vehicle-select"
          data-testid="vehicle-select"
          value={container.id}
          onChange={(e) => usePlannerStore.getState().applyVehicle(e.target.value)}
          className="h-full max-w-[180px] bg-transparent px-1.5 text-xs font-semibold text-[var(--ink-primary)] focus:outline-none"
        >
          {!inCatalog ? <option value={container.id}>{container.shortName || 'Custom vehicle'} (custom)</option> : null}
          {REGION_ORDER.map((region) => (
            <optgroup key={region} label={REGION_LABELS[region]}>
              {VEHICLE_CATALOG.filter((v) => v.region === region).map((v) => (
                <option key={v.id} value={v.id}>
                  {v.shortName}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </div>

      <button
        type="button"
        role="switch"
        aria-checked={isImperial}
        aria-label={`Units: ${isImperial ? 'imperial (in, lb)' : 'metric (mm, kg)'}. Toggle measurement system.`}
        data-testid="metric-toggle"
        data-units={isImperial ? 'imperial' : 'metric'}
        onClick={() => {
          const s = usePlannerStore.getState();
          if (isImperial) s.setUnits('mm', 'kg');
          else s.setUnits('in', 'lb');
        }}
        className="lc-num hidden h-8 shrink-0 border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[11px] sm:inline-flex"
      >
        <span className={cx('flex items-center px-2', !isImperial ? 'bg-[var(--ink-primary)] font-semibold text-[var(--surface-card)]' : 'text-[var(--ink-secondary)]')}>
          mm·kg
        </span>
        <span className={cx('flex items-center border-l border-[var(--border-subtle)] px-2', isImperial ? 'bg-[var(--ink-primary)] font-semibold text-[var(--surface-card)]' : 'text-[var(--ink-secondary)]')}>
          in·lb
        </span>
      </button>

      <div className="hidden items-center md:flex">
        <IconButton
          label="Undo (Ctrl+Z)"
          icon={<Undo2 size={14} />}
          variant="ghost"
          testId="undo-btn"
          disabled={!canUndo}
          onClick={() => usePlannerStore.getState().undo()}
        />
        <IconButton
          label="Redo (Ctrl+Y)"
          icon={<Redo2 size={14} />}
          variant="ghost"
          testId="redo-btn"
          disabled={!canRedo}
          onClick={() => usePlannerStore.getState().redo()}
        />
      </div>

      <div className="ml-auto flex items-center gap-1.5 pl-2">
        <Button variant="outline" size="md" testId="best-vehicle-btn" onClick={() => openModal('best')} className="hidden md:inline-flex">
          <BadgeCheck size={14} aria-hidden />
          <span className="hidden xl:inline">Best Vehicle Fit</span>
          <span className="xl:hidden">Best Fit</span>
        </Button>
        <Button variant="outline" size="md" testId="share-btn" onClick={() => openModal('share')} className="hidden sm:inline-flex">
          <Share2 size={14} aria-hidden />
          <span className="hidden xl:inline">Share 3D Link</span>
          <span className="xl:hidden">Share</span>
        </Button>
        <Button
          variant="primary"
          size="md"
          testId="export-pdf-btn"
          disabled={isSolving || !hasResult || exporting}
          aria-busy={exporting}
          title={isSolving ? 'Waiting for the solver to finish…' : 'Download the full warehouse loading plan PDF (free, unwatermarked)'}
          onClick={() => void onExportPdf()}
          className={cx(exportState === 'error' && 'bg-[var(--status-danger)] border-[var(--status-danger)] text-white')}
        >
          {exporting ? <LoaderCircle size={14} className="animate-spin" aria-hidden /> : <FileDown size={14} aria-hidden />}
          <span aria-live="polite">{exportLabel}</span>
        </Button>

        <IconButton
          label={themeMode === 'daylight' ? 'Switch to Night Shift theme' : 'Switch to Daylight Bay theme'}
          icon={themeMode === 'daylight' ? <Moon size={15} /> : <Sun size={15} />}
          variant="outline"
          size="md"
          testId="theme-toggle-btn"
          onClick={() => usePlannerStore.getState().setThemeMode(themeMode === 'daylight' ? 'night' : 'daylight')}
        />

        {saasMode ? (
          isPro ? (
            <button
              type="button"
              data-testid="pro-badge"
              onClick={() => openModal('upgrade')}
              title="Manage license"
              className="inline-flex h-8 items-center gap-1.5 border border-[var(--status-safe-border)] bg-[var(--status-safe-bg)] px-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--status-safe)]"
            >
              <Crown size={12} aria-hidden />
              {TIER_LABELS[tier]}
            </button>
          ) : (
            <Button variant="secondary" size="md" testId="upgrade-btn" onClick={() => openModal('upgrade')}>
              <Crown size={14} aria-hidden className="text-[var(--status-warn)]" />
              Unlock Pro
            </Button>
          )
        ) : (
          <>
            <a
              href="/about"
              data-testid="about-guides-link"
              className="hidden h-9 items-center gap-1.5 border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2.5 text-xs font-medium text-[var(--ink-primary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--surface-subtle)] lg:inline-flex"
            >
              <BookOpen size={13} className="text-[var(--accent-primary)]" aria-hidden />
              Guides &amp; MIT
            </a>
            <a
              href="https://github.com/prayushkale/loadcraft-3d"
              target="_blank"
              rel="noreferrer"
              aria-label="Open LoadCraft 3D on GitHub"
              title="Open source on GitHub"
              className="hidden h-9 w-9 items-center justify-center border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--ink-primary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--surface-subtle)] xl:inline-flex"
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.57.1.78-.25.78-.55 0-.27-.01-1.17-.02-2.12-3.2.69-3.87-1.36-3.87-1.36-.52-1.33-1.28-1.69-1.28-1.69-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.71 1.26 3.37.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.28 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.18 1.18a11.1 11.1 0 0 1 5.79 0c2.21-1.49 3.18-1.18 3.18-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.83 1.19 3.09 0 4.42-2.7 5.39-5.27 5.68.41.36.78 1.07.78 2.15 0 1.55-.01 2.8-.01 3.18 0 .31.21.66.79.55A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z" />
              </svg>
            </a>
          </>
        )}
      </div>
    </header>
  );
}

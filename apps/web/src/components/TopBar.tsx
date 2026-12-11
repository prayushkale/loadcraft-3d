import { DEMO_PRESETS, VEHICLE_CATALOG, type VehicleRegion } from '@loadcraft/engine';
import { BadgeCheck, Crown, FileDown, LoaderCircle, Redo2, Share2, Truck, Undo2 } from 'lucide-react';
import { useState } from 'react';
import { downloadWarehousePdf } from '../pdf/pdfExporter';
import {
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
    <span className={cx('flex items-center gap-2', className)}>
      <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden className="shrink-0">
        <path d="M12 2.5 21 7.5v9L12 21.5 3 16.5v-9z" fill="none" stroke="#22d3ee" strokeWidth="1.6" strokeLinejoin="miter" />
        <path d="M3 7.5 12 12.5 21 7.5M12 12.5v9" fill="none" stroke="#22d3ee" strokeWidth="1.6" />
        <path d="M7.5 5 16.5 10" stroke="#a5f3fc" strokeWidth="1.2" />
      </svg>
      <span className="text-[13px] font-semibold tracking-tight text-white">
        LoadCraft<span className="ml-1 text-cyan-300">3D</span>
      </span>
    </span>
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
  const isSolving = usePlannerStore((s) => s.isSolving);
  const hasResult = usePlannerStore((s) => s.packResult !== null);
  const canUndo = usePlannerStore(selectCanUndo);
  const canRedo = usePlannerStore(selectCanRedo);
  const isPro = usePlannerStore(selectIsPro);
  const tier = usePlannerStore((s) => s.license.tier);
  const [exportState, setExportState] = useState<ExportState>('idle');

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
      className="lc-scroll flex h-[52px] shrink-0 items-center gap-2 overflow-x-auto border-b border-zinc-800 bg-zinc-950 px-3"
    >
      <BrandMark className="mr-1" />
      <span aria-hidden className="mx-1 h-5 w-px bg-zinc-800" />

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
        className="h-8 max-w-[210px] border border-zinc-700 bg-zinc-900 px-2 text-xs text-zinc-200 hover:border-zinc-500 focus:border-cyan-400 focus:outline-none"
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

      <div className="flex h-8 items-center border border-zinc-700 bg-zinc-900 pl-2 hover:border-zinc-500 focus-within:border-cyan-400">
        <Truck size={14} className="text-cyan-300" aria-hidden />
        <label className="sr-only" htmlFor="lc-vehicle-select">
          Vehicle
        </label>
        <select
          id="lc-vehicle-select"
          data-testid="vehicle-select"
          value={container.id}
          onChange={(e) => usePlannerStore.getState().applyVehicle(e.target.value)}
          className="h-full max-w-[190px] bg-transparent px-1.5 text-xs font-medium text-zinc-100 focus:outline-none"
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
        className="lc-num inline-flex h-7 shrink-0 border border-zinc-700 text-[11px]"
      >
        <span className={cx('flex items-center px-2', !isImperial ? 'bg-zinc-100 font-semibold text-zinc-950' : 'text-zinc-400')}>mm·kg</span>
        <span className={cx('flex items-center border-l border-zinc-700 px-2', isImperial ? 'bg-zinc-100 font-semibold text-zinc-950' : 'text-zinc-400')}>in·lb</span>
      </button>

      <div className="flex items-center">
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

      <div className="ml-auto flex items-center gap-2 pl-2">
        <Button variant="outline" size="md" testId="best-vehicle-btn" onClick={() => openModal('best')}>
          <BadgeCheck size={14} aria-hidden />
          <span className="hidden xl:inline">Best Vehicle Fit</span>
          <span className="xl:hidden">Best Fit</span>
        </Button>
        <Button variant="outline" size="md" testId="share-btn" onClick={() => openModal('share')}>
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
          title={isSolving ? 'Waiting for the solver to finish…' : 'Download the warehouse loading plan PDF'}
          onClick={() => void onExportPdf()}
          className={cx(exportState === 'error' && 'bg-red-400 border-red-300 text-red-950')}
        >
          {exporting ? <LoaderCircle size={14} className="animate-spin" aria-hidden /> : <FileDown size={14} aria-hidden />}
          <span aria-live="polite">{exportLabel}</span>
        </Button>
        <span aria-hidden className="mx-0.5 h-5 w-px bg-zinc-800" />
        {isPro ? (
          <button
            type="button"
            data-testid="pro-badge"
            onClick={() => openModal('upgrade')}
            title="Manage license"
            className="inline-flex h-7 items-center gap-1.5 border border-emerald-700 bg-emerald-950 px-2 text-[11px] font-semibold uppercase tracking-wider text-emerald-300 hover:border-emerald-500"
          >
            <Crown size={12} aria-hidden />
            {TIER_LABELS[tier]}
          </button>
        ) : (
          <Button variant="secondary" size="md" testId="upgrade-btn" onClick={() => openModal('upgrade')} className="border-amber-700/70 text-amber-200 hover:border-amber-500">
            <Crown size={14} aria-hidden className="text-amber-300" />
            Unlock Pro
          </Button>
        )}
      </div>
    </header>
  );
}

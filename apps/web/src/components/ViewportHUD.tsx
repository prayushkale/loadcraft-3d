import type { ColorMode } from '@loadcraft/engine';
import { CircleCheck, Eye, Layers, LoaderCircle, Scale, ScanEye, TriangleExclamationPoint, Truck } from 'lucide-react';
import { usePlannerStore } from '../store/usePlannerStore';
import type { TireLoadViewMode } from '../three/tireLoadOverlay';
import type { CameraPreset } from '../three/ViewportController';
import { useStudio } from './studioContext';
import { cx } from './ui';

const CAMERAS: ReadonlyArray<{ value: CameraPreset; label: string; key: string; title: string }> = [
  { value: 'iso', label: 'Iso', key: '1', title: 'Isometric 3/4 view' },
  { value: 'side', label: 'Side', key: '2', title: 'Side elevation' },
  { value: 'top', label: 'Top', key: '3', title: 'Top-down plan' },
  { value: 'door', label: 'Door', key: '4', title: 'Rear door view' },
  { value: 'bulkhead', label: 'Front', key: '5', title: 'Front bulkhead view' },
];

const COLORS: ReadonlyArray<{ value: ColorMode; label: string }> = [
  { value: 'sku', label: 'SKU' },
  { value: 'stop', label: 'Stop' },
  { value: 'weight', label: 'Weight' },
];

const TIRE_MODES: ReadonlyArray<{ value: TireLoadViewMode; label: string; title: string }> = [
  { value: 'off', label: 'Off', title: 'Hide 3D tire load arrows' },
  { value: 'axles', label: 'Axles', title: 'Show 3D downward load arrows on every tire/axle (W)' },
  { value: 'balance', label: 'L/R', title: 'Show rear Left vs. Right lateral tire balance arrows (W)' },
];

const pill = 'h-8 px-2.5 text-[11px] font-medium transition-colors duration-150 inline-flex items-center gap-1';
const pillIdle = 'text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink-primary)]';
const pillActive = 'bg-[var(--ink-primary)] text-[var(--surface-card)] font-semibold';
const pillAccent = 'bg-[var(--accent-primary)] text-[var(--accent-ink)] font-semibold';

function PillGroup({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div
      role="group"
      aria-label={label}
      style={{ boxShadow: 'var(--shadow-hud)' }}
      className="flex border border-[var(--border-subtle)] bg-[var(--surface-hud)] backdrop-blur-sm [&>*+*]:border-l [&>*+*]:border-[var(--border-subtle)]"
    >
      {children}
    </div>
  );
}

export function ViewportHUD() {
  const { cameraPreset, setCameraPreset } = useStudio();
  const colorMode = usePlannerStore((s) => s.colorMode);
  const xrayMode = usePlannerStore((s) => s.xrayMode);
  const tireLoadMode = usePlannerStore((s) => s.tireLoadMode);
  const bodyStyle = usePlannerStore((s) => s.bodyStyle);
  const mountIsoOnTrailer = usePlannerStore((s) => s.mountIsoOnTrailer);
  const containerRegion = usePlannerStore((s) => s.container.region);
  const containers = usePlannerStore((s) => s.packResult?.containers);
  const activeIdx = usePlannerStore((s) => s.activeContainerIndex);
  const isSolving = usePlannerStore((s) => s.isSolving);
  const solveError = usePlannerStore((s) => s.solveError);
  const verified = usePlannerStore((s) => s.packResult?.verificationPassed);
  const solveMs = usePlannerStore((s) => s.packResult?.solveTimeMs);
  const containerName = usePlannerStore((s) => s.container.shortName);

  const onSelectTireMode = (mode: TireLoadViewMode) => {
    usePlannerStore.getState().setTireLoadMode(mode);
    if (mode === 'balance') {
      setCameraPreset('rear_balance');
    } else if (mode === 'axles' && cameraPreset === 'rear_balance') {
      setCameraPreset('iso');
    }
  };

  return (
    <div className="pointer-events-none absolute inset-x-3 top-3 z-10 flex flex-wrap items-start justify-between gap-2">
      <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
        <PillGroup label="Camera view">
          {CAMERAS.map((c) => (
            <button
              key={c.value}
              type="button"
              data-testid={`camera-${c.value}`}
              aria-pressed={cameraPreset === c.value}
              title={`${c.title} (${c.key})`}
              onClick={() => setCameraPreset(c.value)}
              className={cx(pill, cameraPreset === c.value ? pillActive : pillIdle)}
            >
              {c.label}
            </button>
          ))}
        </PillGroup>

        <PillGroup label="3D Tire load overlay">
          <span className="inline-flex h-8 items-center gap-1 px-2 text-[11px] font-semibold text-[var(--ink-primary)]">
            <Scale size={12} className="text-[var(--accent-primary)]" aria-hidden />
            <span className="hidden sm:inline">Tire Loads</span>
          </span>
          {TIRE_MODES.map((m) => (
            <button
              key={m.value}
              type="button"
              data-testid={`tire-load-${m.value}`}
              aria-pressed={tireLoadMode === m.value}
              title={m.title}
              onClick={() => onSelectTireMode(m.value)}
              className={cx(pill, tireLoadMode === m.value ? (m.value === 'off' ? pillActive : pillAccent) : pillIdle)}
            >
              {m.label}
            </button>
          ))}
        </PillGroup>

        <PillGroup label="Colour and cutaway mode">
          {COLORS.map((c) => (
            <button
              key={c.value}
              type="button"
              data-testid={`color-${c.value}`}
              aria-pressed={colorMode === c.value}
              title={`Colour by ${c.label.toLowerCase()}`}
              onClick={() => usePlannerStore.getState().setColorMode(c.value)}
              className={cx(pill, colorMode === c.value ? pillActive : pillIdle)}
            >
              {c.label}
            </button>
          ))}
          <button
            type="button"
            data-testid="body-style-toggle"
            aria-pressed={bodyStyle === 'cutaway'}
            title={bodyStyle === 'cutaway' ? 'Switch to wireframe walls' : 'Switch to corrugated cutaway body'}
            onClick={() => usePlannerStore.getState().setBodyStyle(bodyStyle === 'cutaway' ? 'wireframe' : 'cutaway')}
            className={cx(pill, bodyStyle === 'cutaway' ? pillActive : pillIdle)}
          >
            {bodyStyle === 'cutaway' ? <Layers size={12} aria-hidden /> : <Eye size={12} aria-hidden />}
            <span className="hidden xl:inline">{bodyStyle === 'cutaway' ? 'Cutaway' : 'Wireframe'}</span>
          </button>
          <button
            type="button"
            data-testid="color-xray"
            aria-pressed={xrayMode}
            title="X-Ray: 35% cargo opacity"
            onClick={() => usePlannerStore.getState().toggleXray()}
            className={cx(pill, xrayMode ? pillAccent : pillIdle)}
          >
            <ScanEye size={12} aria-hidden />
            X-Ray
          </button>
        </PillGroup>

        {containerRegion === 'global_iso' ? (
          <PillGroup label="ISO container mount">
            <button
              type="button"
              data-testid="iso-trailer-toggle"
              aria-pressed={mountIsoOnTrailer}
              title="Mount this ISO shipping container onto a semi-trailer chassis with tractor cab"
              onClick={() => usePlannerStore.getState().setMountIsoOnTrailer(!mountIsoOnTrailer)}
              className={cx(pill, mountIsoOnTrailer ? pillAccent : pillIdle)}
            >
              <Truck size={12} aria-hidden />
              {mountIsoOnTrailer ? 'On Semitrailer' : 'Mount on Truck'}
            </button>
          </PillGroup>
        ) : null}

        {containers && containers.length > 1 ? (
          <div
            role="tablist"
            aria-label="Containers"
            style={{ boxShadow: 'var(--shadow-hud)' }}
            className="flex border border-[var(--border-subtle)] bg-[var(--surface-hud)] [&>*+*]:border-l [&>*+*]:border-[var(--border-subtle)]"
          >
            {containers.map((c, i) => (
              <button
                key={c.containerIndex}
                type="button"
                role="tab"
                aria-selected={i === activeIdx}
                data-testid={`container-tab-${i + 1}`}
                onClick={() => usePlannerStore.getState().setActiveContainer(i)}
                className={cx(pill, 'lc-num', i === activeIdx ? pillAccent : pillIdle)}
              >
                {containerName} {i + 1}
                <span className="ml-1 opacity-75">· {c.placed.length}</span>
              </button>
            ))}
          </div>
        ) : null}
      </div>

      <div className="pointer-events-auto flex items-center gap-1.5" aria-live="polite">
        {isSolving ? (
          <span
            style={{ boxShadow: 'var(--shadow-hud)' }}
            className="inline-flex h-8 items-center gap-1.5 border border-[var(--border-subtle)] bg-[var(--surface-hud)] px-2.5 text-[11px] font-medium text-[var(--ink-primary)]"
            data-testid="solving-indicator"
          >
            <LoaderCircle size={12} className="animate-spin text-[var(--accent-primary)]" aria-hidden /> Packing…
          </span>
        ) : solveError ? (
          <span
            role="alert"
            title={solveError}
            style={{ boxShadow: 'var(--shadow-hud)' }}
            className="inline-flex h-8 max-w-[280px] items-center gap-1.5 truncate border border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] px-2.5 text-[11px] font-medium text-[var(--status-danger)]"
            data-testid="solve-error"
          >
            <TriangleExclamationPoint size={12} aria-hidden /> Solver error: {solveError}
          </span>
        ) : verified !== undefined ? (
          <span
            style={{ boxShadow: 'var(--shadow-hud)' }}
            className={cx(
              'lc-num inline-flex h-8 items-center gap-1.5 border px-2.5 text-[11px] font-medium',
              verified
                ? 'border-[var(--status-safe-border)] bg-[var(--surface-hud)] text-[var(--status-safe)]'
                : 'border-[var(--status-warn-border)] bg-[var(--status-warn-bg)] text-[var(--status-warn)]',
            )}
            title={verified ? 'Every placed item passed bounds, overlap, support and crush checks' : 'Post-solve physics audit reported issues'}
            data-testid="verification-chip"
          >
            {verified ? <CircleCheck size={12} aria-hidden /> : <TriangleExclamationPoint size={12} aria-hidden />}
            {verified ? 'Physics verified' : 'Audit warnings'}
            {solveMs !== undefined ? <span className="text-[var(--ink-muted)]">· {Math.round(solveMs)} ms</span> : null}
          </span>
        ) : null}
      </div>
    </div>
  );
}

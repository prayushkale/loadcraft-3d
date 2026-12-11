import type { ColorMode } from '@loadcraft/engine';
import { CircleCheck, LoaderCircle, ScanEye, TriangleExclamationPoint } from 'lucide-react';
import { usePlannerStore } from '../store/usePlannerStore';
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

const pill = 'h-7 px-2.5 text-[11px] font-medium transition-colors';
const pillIdle = 'text-zinc-300 hover:bg-zinc-800 hover:text-white';
const pillActive = 'bg-zinc-100 text-zinc-950';

function PillGroup({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div role="group" aria-label={label} className="flex border border-zinc-700/80 bg-zinc-950/85 backdrop-blur-sm [&>*+*]:border-l [&>*+*]:border-zinc-700/80">
      {children}
    </div>
  );
}

export function ViewportHUD() {
  const { cameraPreset, setCameraPreset } = useStudio();
  const colorMode = usePlannerStore((s) => s.colorMode);
  const xrayMode = usePlannerStore((s) => s.xrayMode);
  const containers = usePlannerStore((s) => s.packResult?.containers);
  const activeIdx = usePlannerStore((s) => s.activeContainerIndex);
  const isSolving = usePlannerStore((s) => s.isSolving);
  const solveError = usePlannerStore((s) => s.solveError);
  const verified = usePlannerStore((s) => s.packResult?.verificationPassed);
  const solveMs = usePlannerStore((s) => s.packResult?.solveTimeMs);
  const containerName = usePlannerStore((s) => s.container.shortName);

  return (
    <>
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
          <PillGroup label="Colour mode">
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
              data-testid="color-xray"
              aria-pressed={xrayMode}
              title="X-Ray: 35% opacity"
              onClick={() => usePlannerStore.getState().toggleXray()}
              className={cx(pill, 'inline-flex items-center gap-1', xrayMode ? 'bg-cyan-400 text-cyan-950' : pillIdle)}
            >
              <ScanEye size={12} aria-hidden />
              X-Ray
            </button>
          </PillGroup>
          {containers && containers.length > 1 ? (
            <div role="tablist" aria-label="Containers" className="flex border border-zinc-700/80 bg-zinc-950/85 [&>*+*]:border-l [&>*+*]:border-zinc-700/80">
              {containers.map((c, i) => (
                <button
                  key={c.containerIndex}
                  type="button"
                  role="tab"
                  aria-selected={i === activeIdx}
                  data-testid={`container-tab-${i + 1}`}
                  onClick={() => usePlannerStore.getState().setActiveContainer(i)}
                  className={cx(pill, 'lc-num', i === activeIdx ? 'bg-cyan-400 text-cyan-950' : pillIdle)}
                >
                  {containerName} {i + 1}
                  <span className="ml-1 opacity-70">· {c.placed.length}</span>
                </button>
              ))}
            </div>
          ) : null}
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5" aria-live="polite">
          {isSolving ? (
            <span className="inline-flex h-7 items-center gap-1.5 border border-zinc-700/80 bg-zinc-950/85 px-2 text-[11px] text-zinc-300" data-testid="solving-indicator">
              <LoaderCircle size={12} className="animate-spin text-cyan-300" aria-hidden /> Packing…
            </span>
          ) : solveError ? (
            <span role="alert" title={solveError} className="inline-flex h-7 max-w-[280px] items-center gap-1.5 truncate border border-red-800 bg-red-950/90 px-2 text-[11px] text-red-200" data-testid="solve-error">
              <TriangleExclamationPoint size={12} aria-hidden /> Solver error: {solveError}
            </span>
          ) : verified !== undefined ? (
            <span
              className={cx(
                'lc-num inline-flex h-7 items-center gap-1.5 border px-2 text-[11px]',
                verified ? 'border-emerald-800/80 bg-zinc-950/85 text-emerald-300' : 'border-amber-800 bg-amber-950/90 text-amber-200',
              )}
              title={verified ? 'Every placed item passed bounds, overlap, support and crush checks' : 'Post-solve physics audit reported issues'}
              data-testid="verification-chip"
            >
              {verified ? <CircleCheck size={12} aria-hidden /> : <TriangleExclamationPoint size={12} aria-hidden />}
              {verified ? 'Physics verified' : 'Audit warnings'}
              {solveMs !== undefined ? <span className="text-zinc-500">· {Math.round(solveMs)} ms</span> : null}
            </span>
          ) : null}
        </div>
      </div>
    </>
  );
}

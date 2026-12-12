import type { PackResult, SharedPlanPayload } from '@loadcraft/engine';
import { Gauge } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { downloadWarehousePdf } from '../pdf/pdfExporter';
import { decodePlanFromHash, validateSharedPlanPayload } from '../store/shareCodec';
import { selectIsPro, usePlannerStore } from '../store/usePlannerStore';
import type { TireLoadViewMode } from '../three/tireLoadOverlay';
import { ViewportController } from '../three/ViewportController';
import type { SolverWorkerRequest, SolverWorkerResponse } from '../workers/solver.worker';
import '../components/studio.css';

const apiBase = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/+$/, '');
const invalidLink = 'This loading plan link is invalid or has expired. Ask the sender for a new link.';
const buttonClass =
  'min-h-12 rounded-[4px] border border-[var(--lc-border-strong)] bg-[var(--lc-bg-elevated)] px-3 text-sm font-semibold text-[var(--lc-ink-primary)] hover:border-[var(--lc-accent)] disabled:opacity-50';

type ViewerState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; payload: SharedPlanPayload; result: PackResult };

async function loadPlan(slug: string, hash: string, signal: AbortSignal): Promise<SharedPlanPayload> {
  if (slug === 'local') {
    const payload = decodePlanFromHash(hash);
    if (!payload) throw new Error(invalidLink);
    return payload;
  }

  let response: Response;
  try {
    const shareSlug = encodeURIComponent(decodeURIComponent(slug));
    response = await fetch(`${apiBase}/api/shares/${shareSlug}`, { signal });
  } catch (error) {
    if (error instanceof URIError) throw new Error(invalidLink);
    throw new Error('Could not reach the share service. Check your connection and reload the page.');
  }
  if (response.status === 404 || response.status === 410) throw new Error(invalidLink);
  if (!response.ok) throw new Error('Could not load the shared plan. Reload the page to try again.');

  const body: unknown = await response.json().catch(() => null);
  const payload = body && typeof body === 'object' && 'payload' in body
    ? validateSharedPlanPayload(body.payload)
    : null;
  if (!payload) throw new Error(invalidLink);
  return payload;
}

function readChecklist(key: string): Set<string> {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) ?? '[]');
    if (Array.isArray(value)) return new Set(value.filter((entry): entry is string => typeof entry === 'string'));
  } catch {
    // The checklist still works for this visit if storage is unavailable.
  }
  return new Set();
}

function ViewerPlan({ payload, result, checklistKey }: {
  payload: SharedPlanPayload;
  result: PackResult;
  checklistKey: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [controller, setController] = useState<ViewportController | null>(null);
  const [viewportError, setViewportError] = useState(false);
  const [pdfError, setPdfError] = useState(false);
  const [loadIndex, setLoadIndex] = useState(0);
  const [stepIndex, setStepIndex] = useState(0);
  const [tireLoadMode, setTireLoadMode] = useState<TireLoadViewMode>('axles');
  const [checked, setChecked] = useState(() => readChecklist(checklistKey));
  const isPro = usePlannerStore(selectIsPro);
  const themeMode = usePlannerStore((s) => s.themeMode);

  const load = result.containers[loadIndex] ?? null;
  const steps = load?.stepGroups ?? [];
  const step = steps[stepIndex];
  const visibleCount = steps.slice(0, stepIndex + 1).reduce((count, group) => count + group.count, 0);

  useEffect(() => {
    let stopped = false;
    let instance: ViewportController | undefined;

    queueMicrotask(() => {
      if (stopped || !canvasRef.current) return;
      try {
        instance = new ViewportController(canvasRef.current, {
          onSelectInstance: () => {},
          onHoverInstance: () => {},
        });
        setController(instance);
      } catch {
        setViewportError(true);
      }
    });

    return () => {
      stopped = true;
      instance?.dispose();
    };
  }, []);

  useEffect(() => {
    if (!controller) return;
    try {
      controller.setPlan(load, {
        visibleCount,
        colorMode: 'sku',
        xrayMode: false,
        selectedInstanceId: null,
        tireLoadMode,
        themeMode,
        mountIsoOnTrailer: true,
        bodyStyle: 'cutaway',
      });
    } catch {
      setViewportError(true);
    }
  }, [controller, load, visibleCount, tireLoadMode, themeMode]);

  function toggleStep(id: string, complete: boolean) {
    const updated = new Set(checked);
    if (complete) updated.add(id);
    else updated.delete(id);
    setChecked(updated);
    try {
      localStorage.setItem(checklistKey, JSON.stringify([...updated]));
    } catch {
      // In-memory progress remains available.
    }
  }

  function downloadPdf() {
    setPdfError(false);
    try {
      const primaryLoad = result.containers[0];
      const snapshots = controller && primaryLoad && !viewportError
        ? controller.captureReportSnapshots(primaryLoad)
        : { iso: '', side: '', top: '', stepSnapshots: [] };
      downloadWarehousePdf({
        result,
        snapshots,
        meta: {
          title: payload.shipmentMeta?.title || payload.title,
          reference: payload.shipmentMeta?.reference ?? '',
          companyName: payload.shipmentMeta?.companyName ?? '',
          logoDataUrl: payload.shipmentMeta?.logoDataUrl,
        },
        lengthUnit: 'mm',
        weightUnit: 'kg',
        isPro,
      });
    } catch {
      setPdfError(true);
    }
  }

  return (
    <>
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="break-words font-['Space_Grotesk',sans-serif] text-xl font-bold text-[var(--lc-ink-primary)]">
            {payload.title || payload.container.name}
          </h1>
          <p className="mt-0.5 text-sm text-[var(--lc-ink-secondary)]">{payload.container.shortName} · Warehouse loading plan</p>
        </div>
        <button type="button" className={`${buttonClass} shrink-0`} data-testid="viewer-pdf-btn" onClick={downloadPdf}>
          Download PDF
        </button>
      </header>
      {pdfError && <p role="alert" className="text-sm text-[var(--lc-warn)]">PDF export failed. Tap Download PDF to retry.</p>}
      <div className="flex flex-wrap items-center justify-between gap-2">
        {result.containers.length > 1 ? (
          <label className="flex items-center gap-3 text-sm">
            Vehicle
            <select
              className="min-h-10 rounded-[4px] border border-[var(--lc-border-strong)] bg-[var(--lc-bg-elevated)] px-3 text-[var(--lc-ink-primary)]"
              value={loadIndex}
              onChange={(event) => {
                setLoadIndex(Number(event.target.value));
                setStepIndex(0);
              }}
            >
              {result.containers.map((vehicle, index) => (
                <option key={vehicle.containerIndex} value={index}>{vehicle.container.shortName} {index + 1}</option>
              ))}
            </select>
          </label>
        ) : <span />}
        <button
          type="button"
          onClick={() => setTireLoadMode((m) => (m === 'off' ? 'axles' : m === 'axles' ? 'balance' : 'off'))}
          className="inline-flex h-9 items-center gap-1.5 rounded-[4px] border border-[var(--lc-border-strong)] bg-[var(--lc-bg-elevated)] px-3 text-xs font-medium text-[var(--lc-ink-primary)]"
        >
          <Gauge size={13} aria-hidden /> Tire Loads: {tireLoadMode === 'off' ? 'Off' : tireLoadMode === 'axles' ? 'Axles' : 'Axles + L/R'}
        </button>
      </div>
      <div className="relative h-[clamp(240px,36dvh,380px)] overflow-hidden rounded-[6px] border border-[var(--lc-border)] bg-[var(--lc-bg-bay)]">
        <canvas
          ref={canvasRef}
          className="block h-full w-full touch-none"
          aria-label="3D loading plan"
          role="img"
        />
        {viewportError && (
          <p className="absolute inset-0 grid place-items-center bg-[var(--lc-bg-panel)] p-4 text-center text-sm" role="status">
            3D is unavailable on this device. You can still use the checklist and download the PDF.
          </p>
        )}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          className={buttonClass}
          data-testid="viewer-prev"
          disabled={stepIndex === 0}
          onClick={() => setStepIndex((index) => Math.max(0, index - 1))}
        >
          Prev Step
        </button>
        <button
          type="button"
          className="min-h-12 rounded-[4px] border border-[var(--lc-accent)] bg-[var(--lc-accent)] px-3 text-sm font-semibold text-white hover:opacity-95 disabled:opacity-50"
          data-testid="viewer-next"
          disabled={stepIndex + 1 >= steps.length}
          onClick={() => setStepIndex((index) => Math.min(steps.length - 1, index + 1))}
        >
          Next Step
        </button>
      </div>
      <section className="rounded-[6px] border border-[var(--lc-border)] bg-[var(--lc-bg-elevated)] p-3.5" aria-live="polite">
        <h2 className="lc-num text-sm font-semibold text-[var(--lc-accent-ink)]" data-testid="viewer-step-label">
          {step ? `Step ${stepIndex + 1} of ${steps.length}` : 'No loading steps'}
        </h2>
        <p className="mt-1 text-sm leading-relaxed text-[var(--lc-ink-primary)]">{step?.instructionText ?? 'This plan has no placed cargo.'}</p>
      </section>
      {steps.length > 0 && (
        <section aria-labelledby="warehouse-checklist-heading">
          <h2 id="warehouse-checklist-heading" className="mb-2 font-['Space_Grotesk',sans-serif] text-base font-bold">Loading checklist</h2>
          <ol className="max-h-64 divide-y divide-[var(--lc-border)] overflow-y-auto rounded-[6px] border border-[var(--lc-border)] bg-[var(--lc-bg-elevated)]">
            {steps.map((group, index) => {
              const id = `${loadIndex}:${group.stepGroupId}`;
              return (
                <li key={id}>
                  <label className="flex min-h-12 cursor-pointer items-center gap-3 px-3 py-2 text-sm">
                    <input
                      type="checkbox"
                      className="lc-checkbox h-5 w-5 shrink-0"
                      checked={checked.has(id)}
                      onChange={(event) => toggleStep(id, event.target.checked)}
                    />
                    <span className="break-words">Step {index + 1} · {group.count} × {group.name}</span>
                  </label>
                </li>
              );
            })}
          </ol>
        </section>
      )}
    </>
  );
}

export default function WarehouseViewerPage({ slug, hash }: { slug: string; hash: string }) {
  const [state, setState] = useState<ViewerState>({ status: 'loading' });
  const themeMode = usePlannerStore((s) => s.themeMode);

  useEffect(() => {
    const abort = new AbortController();
    let worker: Worker | undefined;
    const stopWorker = () => {
      worker?.terminate();
      worker = undefined;
    };
    const solveFailed = () => {
      stopWorker();
      if (!abort.signal.aborted) {
        setState({ status: 'error', message: 'Could not prepare the loading steps. Reload the page to try again.' });
      }
    };

    void loadPlan(slug, hash, abort.signal).then((payload) => {
      if (abort.signal.aborted) return;

      try {
        worker = new Worker(new URL('../workers/solver.worker.ts', import.meta.url), { type: 'module' });
        worker.onmessage = (event: MessageEvent<SolverWorkerResponse>) => {
          if (abort.signal.aborted) return;
          const message = event.data;
          if (!message.ok) {
            solveFailed();
            return;
          }
          stopWorker();
          setState({ status: 'ready', payload, result: message.result });
        };
        worker.onerror = solveFailed;
        worker.onmessageerror = solveFailed;
        worker.postMessage({
          id: 1,
          container: payload.container,
          items: payload.items,
          options: payload.options,
        } satisfies SolverWorkerRequest);
      } catch {
        solveFailed();
      }
    }, (error: Error) => {
      if (!abort.signal.aborted) setState({ status: 'error', message: error.message });
    });

    return () => {
      abort.abort();
      stopWorker();
    };
  }, [slug, hash]);

  return (
    <main data-theme={themeMode} className="lc-studio min-h-dvh bg-[var(--lc-bg-canvas)] text-[var(--lc-ink-primary)]">
      <div className="mx-auto grid w-full max-w-3xl gap-3 px-4 py-4 sm:px-6">
        {state.status === 'loading' && <p role="status" className="py-6 text-sm text-[var(--lc-ink-secondary)]">Preparing the loading plan…</p>}
        {state.status === 'error' && (
          <section role="alert" className="rounded-[6px] border border-[var(--lc-border)] bg-[var(--lc-bg-elevated)] p-4">
            <h1 className="font-semibold">Loading plan unavailable</h1>
            <p className="mt-2 text-sm text-[var(--lc-ink-secondary)]">{state.message}</p>
            <a href="/" className="mt-4 inline-flex min-h-12 items-center text-sm font-semibold text-[var(--lc-accent-ink)] underline">
              Open LoadCraft 3D
            </a>
          </section>
        )}
        {state.status === 'ready' && (
          <ViewerPlan
            payload={state.payload}
            result={state.result}
            checklistKey={`loadcraft:viewer-checklist:v1:${slug}${hash}`}
          />
        )}
      </div>
    </main>
  );
}

import type { PlacedItem } from '@loadcraft/engine';
import { MonitorX, RefreshCw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { selectActiveContainerLoad, usePlannerStore } from '../store/usePlannerStore';
import { ViewportController, WebGLUnavailableError } from '../three/ViewportController';
import { useStudio, useUnits } from './studioContext';
import { isActivatableElement, isTypingElement, resolveShortcut } from './studioLogic';
import { Button } from './ui';

interface HoverChip {
  item: PlacedItem;
  x: number;
  y: number;
}

function describeInitError(err: unknown): string {
  const name = err instanceof Error ? err.name : '';
  if (err instanceof WebGLUnavailableError || name === 'WebGLUnavailableError' || /webgl/i.test(err instanceof Error ? err.message : String(err))) {
    const cause = err instanceof Error && (err as Error & { cause?: unknown }).cause;
    const detail = cause instanceof Error ? ` (${cause.message})` : '';
    return `Your browser or device has WebGL disabled or unavailable, so the 3D view cannot start.${detail}`;
  }
  return 'The 3D engine failed to start on this device.';
}

/** Global studio keyboard shortcuts: Space play/pause, Ctrl/Cmd+Z undo, Ctrl/Cmd+Y | Shift+Ctrl/Cmd+Z redo, 1–5 cameras. */
function useStudioShortcuts(setCameraPreset: ReturnType<typeof useStudio>['setCameraPreset']) {
  const setCameraRef = useRef(setCameraPreset);
  setCameraRef.current = setCameraPreset;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.repeat) return;
      const target = e.target instanceof HTMLElement ? e.target : null;
      const action = resolveShortcut(e, {
        isTypingTarget: isTypingElement(target),
        isActivatableTarget: isActivatableElement(target),
        modalOpen: document.querySelector('[role="dialog"][aria-modal="true"]') !== null,
      });
      if (!action) return;
      e.preventDefault();
      const s = usePlannerStore.getState();
      switch (action.type) {
        case 'toggle-play': {
          const total = selectActiveContainerLoad(s)?.placed.length ?? 0;
          if (!s.isPlaying && s.currentStepCount >= total) s.setStep(0);
          s.setPlaying(!s.isPlaying);
          break;
        }
        case 'toggle-tire-loads': {
          const next = s.tireLoadMode === 'off' ? 'axles' : s.tireLoadMode === 'axles' ? 'balance' : 'off';
          s.setTireLoadMode(next);
          if (next === 'balance') setCameraRef.current('rear_balance');
          break;
        }
        case 'undo':
          s.undo();
          break;
        case 'redo':
          s.redo();
          break;
        case 'camera':
          setCameraRef.current(action.preset);
          break;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
}

export function ViewportCanvas() {
  const hostRef = useRef<HTMLDivElement>(null);
  const controllerRef = useRef<ViewportController | null>(null);
  const { registerController, setViewportStatus, viewportStatus, setCameraPreset, cameraPreset } = useStudio();
  const { len, wt } = useUnits();
  const [initError, setInitError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [hover, setHover] = useState<HoverChip | null>(null);

  const activeLoad = usePlannerStore(selectActiveContainerLoad);
  const currentStepCount = usePlannerStore((s) => s.currentStepCount);
  const colorMode = usePlannerStore((s) => s.colorMode);
  const xrayMode = usePlannerStore((s) => s.xrayMode);
  const tireLoadMode = usePlannerStore((s) => s.tireLoadMode);
  const mountIsoOnTrailer = usePlannerStore((s) => s.mountIsoOnTrailer);
  const bodyStyle = usePlannerStore((s) => s.bodyStyle);
  const themeMode = usePlannerStore((s) => s.themeMode);
  const weightUnit = usePlannerStore((s) => s.weightUnit);
  const selectedInstanceId = usePlannerStore((s) => s.selectedInstanceId);
  const previewGhost = usePlannerStore((s) => s.previewGhost);

  useStudioShortcuts(setCameraPreset);

  // Create the controller exactly once per mount; StrictMode's mount→unmount→mount disposes the first instance.
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    // A fresh <canvas> per controller: dispose() force-loses the GL context, and a lost context can never be
    // re-acquired on the same element (React StrictMode / HMR / Retry would otherwise remount onto a dead canvas).
    const canvas = document.createElement('canvas');
    canvas.className = 'block h-full w-full touch-none outline-none';
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', 'Interactive 3D load plan. Drag to orbit, scroll to zoom, click a cargo item to inspect it.');
    canvas.tabIndex = -1;
    host.appendChild(canvas);
    let controller: ViewportController | null = null;
    setViewportStatus('initializing');
    try {
      controller = new ViewportController(canvas, {
        onSelectInstance: (id) => usePlannerStore.getState().selectInstance(id),
        onHoverInstance: (item, pos) => setHover(item && pos ? { item, x: pos.x, y: pos.y } : null),
      });
      controllerRef.current = controller;
      registerController(controller);
      setInitError(null);
      setViewportStatus('ready');
    } catch (err) {
      console.error('[LoadCraft] 3D viewport failed to initialise', err);
      controllerRef.current = null;
      registerController(null);
      setInitError(describeInitError(err));
      setViewportStatus('unavailable');
    }
    return () => {
      if (controller) {
        try {
          controller.dispose();
        } catch {
          // ignore teardown errors
        }
      }
      if (controllerRef.current === controller) controllerRef.current = null;
      registerController(null);
      setHover(null);
      canvas.remove();
    };
  }, [attempt, registerController, setViewportStatus]);

  // Push plan + view options into the controller whenever they change.
  useEffect(() => {
    const controller = controllerRef.current;
    if (!controller || viewportStatus !== 'ready') return;
    try {
      controller.setPlan(activeLoad, {
        visibleCount: currentStepCount,
        colorMode,
        xrayMode,
        selectedInstanceId,
        previewGhost,
        tireLoadMode,
        mountIsoOnTrailer,
        bodyStyle,
        themeMode,
        weightUnit,
      });
    } catch (err) {
      console.error('[LoadCraft] viewport setPlan failed', err);
    }
  }, [
    activeLoad,
    currentStepCount,
    colorMode,
    xrayMode,
    tireLoadMode,
    mountIsoOnTrailer,
    bodyStyle,
    themeMode,
    weightUnit,
    selectedInstanceId,
    previewGhost,
    viewportStatus,
  ]);

  // Re-apply the chosen camera after (re)initialisation.
  useEffect(() => {
    if (viewportStatus === 'ready') {
      try {
        controllerRef.current?.setCameraPreset(cameraPreset);
      } catch {
        // cosmetic
      }
    }
    // Only on readiness changes — preset clicks already call the controller directly.
  }, [viewportStatus]); // intentionally omits cameraPreset

  return (
    <div className="absolute inset-0" data-testid="viewport-canvas" data-viewport-status={viewportStatus}>
      <div ref={hostRef} className="absolute inset-0" />

      {hover && viewportStatus === 'ready' ? (
        <div
          role="tooltip"
          className="pointer-events-none absolute z-10 border border-[var(--border-strong)] bg-[var(--surface-card)] px-2.5 py-1.5 text-[11px] text-[var(--ink-primary)] shadow-lg"
          style={{ left: hover.x + 14, top: hover.y + 14 }}
        >
          <div className="flex items-center gap-1.5">
            <span aria-hidden className="h-2.5 w-2.5 shrink-0" style={{ backgroundColor: hover.item.color }} />
            <span className="lc-num font-semibold">{hover.item.sku}</span>
            <span className="text-[var(--ink-muted)]">#{hover.item.stepIndex}</span>
          </div>
          <div className="lc-num text-[var(--ink-secondary)]">
            {len(hover.item.dx)} × {len(hover.item.dz)} × {len(hover.item.dy)} · {wt(hover.item.weightKg)}
          </div>
        </div>
      ) : null}

      {initError ? (
        <div role="alert" className="lc-blueprint absolute inset-0 z-20 flex items-center justify-center p-6" data-testid="viewport-fallback">
          <div className="max-w-sm border border-[var(--border-strong)] bg-[var(--surface-card)] p-5 text-center shadow-lg">
            <MonitorX size={28} className="mx-auto text-[var(--status-warn)]" aria-hidden />
            <h2 className="mt-3 font-display text-sm font-semibold text-[var(--ink-primary)]">3D view unavailable</h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--ink-secondary)]">{initError}</p>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--ink-secondary)]">
              Packing, KPIs, axle loads, the step list and PDF export still work. Try enabling hardware acceleration or another browser for the 3D view.
            </p>
            <Button className="mt-4" size="sm" variant="secondary" onClick={() => setAttempt((a) => a + 1)} testId="viewport-retry-btn">
              <RefreshCw size={13} aria-hidden /> Retry 3D
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

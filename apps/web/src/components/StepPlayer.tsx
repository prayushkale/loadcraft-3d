import { Pause, Play, SkipBack, SkipForward } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useActiveContainerLoad, usePlannerStore } from '../store/usePlannerStore';
import { activeMarkerIndex, buildStepMarkers, nextPlaybackCount, type StepMarker } from './studioLogic';
import { cx } from './ui';

export type StepMode = 'group' | 'item';

const BASE_INTERVAL_MS = { item: 260, group: 900 } as const;
const SPEEDS = [1, 2, 5] as const;

export function useStepMarkers(): StepMarker[] {
  const load = useActiveContainerLoad();
  return useMemo(() => (load ? buildStepMarkers(load.placed, load.stepGroups) : []), [load]);
}

export function StepPlayer() {
  const load = useActiveContainerLoad();
  const current = usePlannerStore((s) => s.currentStepCount);
  const isPlaying = usePlannerStore((s) => s.isPlaying);
  const speed = usePlannerStore((s) => s.playbackSpeed);
  const markers = useStepMarkers();
  const [mode, setMode] = useState<StepMode>('group');
  const total = load?.placed.length ?? 0;

  useEffect(() => {
    if (!isPlaying) return;
    const id = window.setInterval(() => {
      const s = usePlannerStore.getState();
      const max = s.packResult?.containers[s.activeContainerIndex]?.placed.length ?? 0;
      const next = nextPlaybackCount(s.currentStepCount, max, mode, markers);
      s.setStep(next);
      if (next >= max) s.setPlaying(false);
    }, BASE_INTERVAL_MS[mode] / speed);
    return () => window.clearInterval(id);
  }, [isPlaying, mode, speed, markers]);

  const markerIdx = activeMarkerIndex(current, markers);
  const group = markerIdx >= 0 ? load?.stepGroups[markerIdx] : undefined;
  const fillPct = total > 0 ? (current / total) * 100 : 0;

  const togglePlay = () => {
    const s = usePlannerStore.getState();
    if (!s.isPlaying && s.currentStepCount >= total) s.setStep(0);
    s.setPlaying(!s.isPlaying);
  };

  const stepBy = (dir: 1 | -1) => {
    const s = usePlannerStore.getState();
    s.setPlaying(false);
    if (dir === 1) {
      s.setStep(nextPlaybackCount(current, total, mode, markers));
    } else if (mode === 'item' || markers.length === 0) {
      s.setStep(current - 1);
    } else {
      const prev = [...markers].reverse().find((m) => m.endCount < current);
      s.setStep(prev ? prev.endCount : 0);
    }
  };

  const disabled = total === 0;

  return (
    <div className="pointer-events-none absolute inset-x-3 bottom-3 z-10 flex justify-center">
      <div
        style={{ boxShadow: 'var(--shadow-hud)' }}
        className="pointer-events-auto w-full max-w-[680px] border border-[var(--border-subtle)] bg-[var(--surface-hud)] backdrop-blur-sm"
        role="region"
        aria-label="Loading sequence player"
      >
        <div className="flex min-h-9 items-center gap-2 border-b border-[var(--border-subtle)] px-3 py-1.5 text-xs" aria-live="polite">
          {group ? (
            <>
              <span aria-hidden className="h-2.5 w-2.5 shrink-0" style={{ backgroundColor: group.color }} />
              <span className="lc-num shrink-0 font-semibold text-[var(--accent-primary)]">
                Step {markerIdx + 1}/{markers.length}
              </span>
              <span className="min-w-0 line-clamp-2 break-words text-[var(--ink-primary)]" data-testid="step-instruction" title={group.instructionText}>
                {group.instructionText}
              </span>
            </>
          ) : (
            <span className="text-[var(--ink-secondary)]" data-testid="step-instruction">
              {disabled ? 'Nothing placed yet — add cargo to see the loading sequence.' : 'Empty vehicle. Press play to watch the loading sequence.'}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2 px-2.5 py-1.5">
          <button
            type="button"
            aria-label="Previous step"
            onClick={() => stepBy(-1)}
            disabled={disabled || current === 0}
            className="flex h-8 w-8 items-center justify-center text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink-primary)] disabled:opacity-30"
          >
            <SkipBack size={13} aria-hidden />
          </button>
          <button
            type="button"
            data-testid="step-play-btn"
            aria-label={isPlaying ? 'Pause loading sequence (Space)' : 'Play loading sequence (Space)'}
            aria-pressed={isPlaying}
            onClick={togglePlay}
            disabled={disabled}
            className="flex h-8 w-8 items-center justify-center bg-[var(--accent-primary)] text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:opacity-40"
          >
            {isPlaying ? <Pause size={14} aria-hidden /> : <Play size={14} aria-hidden className="translate-x-px" />}
          </button>
          <button
            type="button"
            aria-label="Next step"
            onClick={() => stepBy(1)}
            disabled={disabled || current >= total}
            className="flex h-8 w-8 items-center justify-center text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink-primary)] disabled:opacity-30"
          >
            <SkipForward size={13} aria-hidden />
          </button>

          <label htmlFor="lc-step-slider" className="sr-only">
            Loading step
          </label>
          <input
            id="lc-step-slider"
            data-testid="step-slider"
            type="range"
            min={0}
            max={total}
            step={1}
            value={Math.min(current, total)}
            disabled={disabled}
            aria-valuetext={`${current} of ${total} items loaded`}
            onChange={(e) => {
              const s = usePlannerStore.getState();
              s.setPlaying(false);
              s.setStep(Number(e.target.value));
            }}
            className="lc-range min-w-0 flex-1"
            style={{ ['--lc-fill' as string]: `${fillPct}%` }}
          />
          <span className="lc-num w-[68px] shrink-0 text-right text-[11px] font-medium text-[var(--ink-primary)]" data-testid="step-counter">
            {current}/{total}
          </span>

          <div role="group" aria-label="Playback speed" className="flex border border-[var(--border-subtle)] bg-[var(--surface-card)]">
            {SPEEDS.map((sp) => (
              <button
                key={sp}
                type="button"
                aria-pressed={speed === sp}
                data-testid={`speed-${sp}x`}
                onClick={() => usePlannerStore.getState().setPlaybackSpeed(sp)}
                className={cx(
                  'lc-num h-7 px-1.5 text-[10.5px]',
                  speed === sp ? 'bg-[var(--ink-primary)] font-semibold text-[var(--surface-card)]' : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]',
                  sp !== 1 && 'border-l border-[var(--border-subtle)]',
                )}
              >
                {sp}x
              </button>
            ))}
          </div>
          <div role="group" aria-label="Step granularity" className="hidden border border-[var(--border-subtle)] bg-[var(--surface-card)] sm:flex">
            {(['group', 'item'] as const).map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={mode === m}
                data-testid={`step-mode-${m}`}
                onClick={() => setMode(m)}
                className={cx(
                  'h-7 px-2 text-[10.5px]',
                  mode === m ? 'bg-[var(--ink-primary)] font-semibold text-[var(--surface-card)]' : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]',
                  m === 'item' && 'border-l border-[var(--border-subtle)]',
                )}
              >
                {m === 'group' ? 'By step' : 'By item'}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

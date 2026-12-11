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

  // Playback clock: the store holds the scrubber position, this component advances it.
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
      <div className="pointer-events-auto w-full max-w-[680px] border border-zinc-700/80 bg-zinc-950/90 backdrop-blur-sm" role="region" aria-label="Loading sequence player">
        <div className="flex min-h-9 items-center gap-2 border-b border-zinc-800 px-3 py-1.5 text-xs" aria-live="polite">
          {group ? (
            <>
              <span aria-hidden className="h-2.5 w-2.5 shrink-0" style={{ backgroundColor: group.color }} />
              <span className="lc-num shrink-0 font-semibold text-cyan-300">
                Step {markerIdx + 1}/{markers.length}
              </span>
              <span className="min-w-0 line-clamp-2 break-words text-zinc-200" data-testid="step-instruction" title={group.instructionText}>
                {group.instructionText}
              </span>
            </>
          ) : (
            <span className="text-zinc-400" data-testid="step-instruction">
              {disabled ? 'Nothing placed yet — add cargo to see the loading sequence.' : 'Empty vehicle. Press play to watch the loading sequence.'}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2 px-2 py-1.5">
          <button type="button" aria-label="Previous step" onClick={() => stepBy(-1)} disabled={disabled || current === 0} className="flex h-7 w-7 items-center justify-center text-zinc-300 hover:bg-zinc-800 hover:text-white disabled:opacity-30">
            <SkipBack size={13} aria-hidden />
          </button>
          <button
            type="button"
            data-testid="step-play-btn"
            aria-label={isPlaying ? 'Pause loading sequence (Space)' : 'Play loading sequence (Space)'}
            aria-pressed={isPlaying}
            onClick={togglePlay}
            disabled={disabled}
            className="flex h-8 w-8 items-center justify-center bg-cyan-400 text-cyan-950 hover:bg-cyan-300 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {isPlaying ? <Pause size={14} aria-hidden /> : <Play size={14} aria-hidden className="translate-x-px" />}
          </button>
          <button type="button" aria-label="Next step" onClick={() => stepBy(1)} disabled={disabled || current >= total} className="flex h-7 w-7 items-center justify-center text-zinc-300 hover:bg-zinc-800 hover:text-white disabled:opacity-30">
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
          <span className="lc-num w-[68px] shrink-0 text-right text-[11px] text-zinc-300" data-testid="step-counter">
            {current}/{total}
          </span>

          <div role="group" aria-label="Playback speed" className="flex border border-zinc-700">
            {SPEEDS.map((sp) => (
              <button
                key={sp}
                type="button"
                aria-pressed={speed === sp}
                data-testid={`speed-${sp}x`}
                onClick={() => usePlannerStore.getState().setPlaybackSpeed(sp)}
                className={cx('lc-num h-6 px-1.5 text-[10.5px]', speed === sp ? 'bg-zinc-100 text-zinc-950' : 'text-zinc-400 hover:text-white', sp !== 1 && 'border-l border-zinc-700')}
              >
                {sp}x
              </button>
            ))}
          </div>
          <div role="group" aria-label="Step granularity" className="hidden border border-zinc-700 sm:flex">
            {(['group', 'item'] as const).map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={mode === m}
                data-testid={`step-mode-${m}`}
                onClick={() => setMode(m)}
                className={cx('h-6 px-1.5 text-[10.5px]', mode === m ? 'bg-zinc-100 text-zinc-950' : 'text-zinc-400 hover:text-white', m === 'item' && 'border-l border-zinc-700')}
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

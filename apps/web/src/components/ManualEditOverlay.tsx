import { validateManualMove, type CargoItemInput, type PlacementValidation } from '@loadcraft/engine';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, CircleCheck, Move3d, RotateCw, Trash, TriangleExclamationPoint, Undo2, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { selectCanUndo, useActiveContainerLoad, useSelectedPlacedItem, usePlannerStore } from '../store/usePlannerStore';
import { useUnits } from './studioContext';
import { formatPct, nudgedBounds } from './studioLogic';
import { cx } from './ui';

const STEP_MM = 50;

type Axis = 'x' | 'y' | 'z';
type Delta = Partial<Record<Axis, number>>;

const REASON_TEXT: Record<string, string> = {
  out_of_bounds: 'Outside the vehicle walls or floor.',
  chimney_gap: 'Intrudes into the reserved chimney gap.',
  door_clearance: 'Too large for the door opening.',
  obstacle_collision: 'Collides with an obstacle zone.',
  overlap: 'Overlaps another item.',
  weight_limit: 'Exceeds the payload limit.',
  insufficient_support: 'Not enough base support underneath.',
  unstackable_supporter: 'Would rest on a non-stackable item.',
  fragile_supporter: 'Would rest on a fragile item.',
  crush_limit_exceeded: 'Exceeds the crush limit of an item below.',
  max_stack_layers: 'Exceeds the max stack layers for this SKU.',
};

function NudgeButton({
  testId,
  label,
  icon,
  delta,
  onPreview,
}: {
  testId: string;
  label: string;
  icon: ReactNode;
  delta: Delta;
  onPreview: (delta: Delta | null) => void;
}) {
  return (
    <button
      type="button"
      data-testid={testId}
      aria-label={label}
      title={label}
      onMouseEnter={() => onPreview(delta)}
      onMouseLeave={() => onPreview(null)}
      onFocus={() => onPreview(delta)}
      onBlur={() => onPreview(null)}
      onClick={() => usePlannerStore.getState().nudgeSelectedItem(delta)}
      className="flex h-7 items-center justify-center gap-0.5 border border-zinc-700 bg-zinc-900 text-[11px] text-zinc-200 hover:border-cyan-500 hover:text-white"
    >
      {icon}
    </button>
  );
}

export function ManualEditOverlay() {
  const item = useSelectedPlacedItem();
  const load = useActiveContainerLoad();
  const lastValidation = usePlannerStore((s) => s.lastMoveValidation);
  const moveError = usePlannerStore((s) => s.manualMoveError);
  const canUndo = usePlannerStore(selectCanUndo);
  const { len, wt } = useUnits();

  if (!item || !load) return null;

  const preview = (delta: Delta | null) => {
    const s = usePlannerStore.getState();
    if (!delta) {
      s.setGhostPreview(null);
      return;
    }
    const next = nudgedBounds(item, delta);
    let validation: PlacementValidation;
    try {
      const itemsById = new Map<string, CargoItemInput>(s.items.map((i) => [i.id, i]));
      validation = validateManualMove(item.instanceId, next, load.container, load.placed, itemsById, s.options);
    } catch {
      return; // engine not ready — skip ghost preview silently
    }
    s.setGhostPreview({
      x: next.x,
      y: next.y,
      z: next.z,
      dx: next.dx,
      dy: next.dy,
      dz: next.dz,
      valid: validation.valid,
      ...(validation.reason ? { reason: validation.reason } : {}),
    });
  };

  const step = len(STEP_MM);
  const status: { ok: boolean; text: string } | null = moveError
    ? { ok: false, text: moveError }
    : lastValidation
      ? lastValidation.valid
        ? { ok: true, text: `Valid placement · ${formatPct(lastValidation.supportRatio * 100, 0)} base support` }
        : { ok: false, text: REASON_TEXT[lastValidation.reason ?? ''] ?? 'Invalid move.' }
      : null;

  return (
    <aside
      aria-label={`Inspect ${item.sku}`}
      data-testid="manual-edit-overlay"
      className="lc-pop absolute bottom-[104px] right-3 z-20 w-[268px] border border-zinc-700 bg-zinc-950/95 text-xs shadow-xl shadow-black/40 backdrop-blur-sm"
    >
      <header className="flex items-center gap-2 border-b border-zinc-800 px-2.5 py-2">
        <span aria-hidden className="h-3 w-3 shrink-0" style={{ backgroundColor: item.color }} />
        <div className="min-w-0 flex-1">
          <div className="lc-num truncate font-semibold text-white">{item.sku}</div>
          <div className="truncate text-[10.5px] text-zinc-400">{item.name}</div>
        </div>
        <span className="lc-num text-[10.5px] text-zinc-500">#{item.stepIndex}</span>
        <button type="button" aria-label="Close inspector" data-testid="close-inspector-btn" onClick={() => usePlannerStore.getState().selectInstance(null)} className="flex h-6 w-6 items-center justify-center text-zinc-400 hover:text-white">
          <X size={13} aria-hidden />
        </button>
      </header>

      <dl className="lc-num grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 px-2.5 py-2 text-[11px]">
        <dt className="text-zinc-500">Position</dt>
        <dd className="text-right text-zinc-200" data-testid="inspector-position">
          {len(item.x)}, {len(item.y)}, {len(item.z)}
        </dd>
        <dt className="text-zinc-500">Size L×W×H</dt>
        <dd className="text-right text-zinc-200">
          {len(item.dx)} × {len(item.dz)} × {len(item.dy)}
        </dd>
        <dt className="text-zinc-500">Weight</dt>
        <dd className="text-right text-zinc-200">{wt(item.weightKg)}</dd>
        <dt className="text-zinc-500">Load on top</dt>
        <dd className="text-right text-zinc-200">{wt(item.loadAboveKg)}</dd>
        <dt className="text-zinc-500">Support</dt>
        <dd className={cx('text-right', item.supportRatio >= 0.75 ? 'text-emerald-300' : 'text-amber-300')}>{formatPct(item.supportRatio * 100, 0)}</dd>
        <dt className="text-zinc-500">Stop</dt>
        <dd className="text-right text-zinc-200">{item.stopNumber}</dd>
      </dl>

      <div className="border-t border-zinc-800 px-2.5 py-2">
        <div className="mb-1.5 flex items-center justify-between text-[10.5px] uppercase tracking-wide text-zinc-500">
          <span className="flex items-center gap-1">
            <Move3d size={11} aria-hidden /> Nudge
          </span>
          <span className="lc-num normal-case tracking-normal">±{step}</span>
        </div>
        <div className="grid grid-cols-[auto_1fr_1fr] items-center gap-1">
          <span className="lc-num w-14 text-[10.5px] text-zinc-400">X · length</span>
          <NudgeButton testId="nudge-x-minus" label={`Move ${step} toward bulkhead (−X)`} icon={<><ArrowLeft size={11} aria-hidden />Front</>} delta={{ x: -STEP_MM }} onPreview={preview} />
          <NudgeButton testId="nudge-x-plus" label={`Move ${step} toward door (+X)`} icon={<>Door<ArrowRight size={11} aria-hidden /></>} delta={{ x: STEP_MM }} onPreview={preview} />
          <span className="lc-num w-14 text-[10.5px] text-zinc-400">Z · width</span>
          <NudgeButton testId="nudge-z-minus" label={`Move ${step} left (−Z)`} icon={<><ArrowLeft size={11} aria-hidden />Left</>} delta={{ z: -STEP_MM }} onPreview={preview} />
          <NudgeButton testId="nudge-z-plus" label={`Move ${step} right (+Z)`} icon={<>Right<ArrowRight size={11} aria-hidden /></>} delta={{ z: STEP_MM }} onPreview={preview} />
          <span className="lc-num w-14 text-[10.5px] text-zinc-400">Y · height</span>
          <NudgeButton testId="nudge-y-minus" label={`Move ${step} down (−Y)`} icon={<><ArrowDown size={11} aria-hidden />Down</>} delta={{ y: -STEP_MM }} onPreview={preview} />
          <NudgeButton testId="nudge-y-plus" label={`Move ${step} up (+Y)`} icon={<><ArrowUp size={11} aria-hidden />Up</>} delta={{ y: STEP_MM }} onPreview={preview} />
        </div>
      </div>

      {status ? (
        <p
          role="status"
          data-testid="move-validation"
          data-valid={status.ok}
          className={cx('flex items-start gap-1.5 border-t px-2.5 py-1.5 text-[11px]', status.ok ? 'border-emerald-900 bg-emerald-950/50 text-emerald-300' : 'border-red-900 bg-red-950/50 text-red-300')}
        >
          {status.ok ? <CircleCheck size={12} className="mt-px shrink-0" aria-hidden /> : <TriangleExclamationPoint size={12} className="mt-px shrink-0" aria-hidden />}
          {status.text}
        </p>
      ) : null}

      <div className="grid grid-cols-3 gap-1 border-t border-zinc-800 p-2">
        <button type="button" data-testid="rotate-btn" onClick={() => usePlannerStore.getState().rotateSelectedItem()} className="flex h-7 items-center justify-center gap-1 border border-zinc-700 text-[11px] text-zinc-200 hover:border-zinc-500 hover:text-white">
          <RotateCw size={12} aria-hidden /> 90°
        </button>
        <button type="button" data-testid="overlay-undo-btn" disabled={!canUndo} onClick={() => usePlannerStore.getState().undo()} className="flex h-7 items-center justify-center gap-1 border border-zinc-700 text-[11px] text-zinc-200 hover:border-zinc-500 hover:text-white disabled:opacity-40">
          <Undo2 size={12} aria-hidden /> Undo
        </button>
        <button type="button" data-testid="remove-btn" onClick={() => usePlannerStore.getState().deletePlacedItem(item.instanceId)} className="flex h-7 items-center justify-center gap-1 border border-red-900/70 text-[11px] text-red-300 hover:border-red-600 hover:bg-red-950">
          <Trash size={12} aria-hidden /> Remove
        </button>
      </div>
    </aside>
  );
}

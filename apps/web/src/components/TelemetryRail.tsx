import { getContainerById, type UtilizationRecommendation } from '@loadcraft/engine';
import { ArrowRightLeft, Gauge, Info, Lightbulb, ListOrdered, PackageX, PiggyBank, TriangleExclamationPoint } from 'lucide-react';
import { useActiveContainerLoad, usePlannerStore } from '../store/usePlannerStore';
import { AxleLoadCard } from './AxleLoadCard';
import { useStepMarkers } from './StepPlayer';
import { useUnits } from './studioContext';
import { UNPLACED_REASON_LABELS, activeMarkerIndex, formatCbm, formatPct, utilizationTone, type UtilizationTone } from './studioLogic';
import { TyreCompareCard } from './TyreCompareCard';
import { Button, Meter, Notice, Section, TONE_TEXT, cx, type Tone } from './ui';

const UTIL_TONE: Record<UtilizationTone, Tone> = { low: 'neutral', good: 'accent', high: 'warn', over: 'danger' };
const RING_STROKE: Record<Tone, string> = {
  neutral: 'var(--ink-muted)',
  accent: 'var(--accent-primary)',
  warn: 'var(--status-warn)',
  danger: 'var(--status-danger)',
  safe: 'var(--status-safe)',
};

function Ring({ pct, tone }: { pct: number; tone: Tone }) {
  const r = 26;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(100, Number.isFinite(pct) ? pct : 0));
  return (
    <svg width="64" height="64" viewBox="0 0 64 64" aria-hidden className="shrink-0">
      <circle cx="32" cy="32" r={r} fill="none" stroke="var(--surface-subtle)" strokeWidth="6" />
      <circle
        cx="32"
        cy="32"
        r={r}
        fill="none"
        stroke={RING_STROKE[tone]}
        strokeWidth="6"
        strokeDasharray={`${(v / 100) * c} ${c}`}
        transform="rotate(-90 32 32)"
        strokeLinecap="butt"
      />
    </svg>
  );
}

const SEVERITY: Record<UtilizationRecommendation['severity'], { tone: Tone; icon: React.ReactNode }> = {
  info: { tone: 'neutral', icon: <Info size={13} aria-hidden /> },
  savings: { tone: 'safe', icon: <PiggyBank size={13} aria-hidden /> },
  warning: { tone: 'warn', icon: <TriangleExclamationPoint size={13} aria-hidden /> },
};

export function TelemetryRail() {
  const load = useActiveContainerLoad();
  const result = usePlannerStore((s) => s.packResult);
  const currentContainerId = usePlannerStore((s) => s.container.id);
  const current = usePlannerStore((s) => s.currentStepCount);
  const activeIdx = usePlannerStore((s) => s.activeContainerIndex);
  const markers = useStepMarkers();
  const { len, wt } = useUnits();

  if (!result || !load) {
    return (
      <div className="p-4 text-xs text-[var(--ink-secondary)]" aria-live="polite">
        Packing your cargo… telemetry appears as soon as the first solve finishes.
      </div>
    );
  }

  const volTone = UTIL_TONE[utilizationTone(load.volumeUtilizationPct)];
  const wtTone = UTIL_TONE[utilizationTone(load.weightUtilizationPct)];
  const totalRequested = result.totalRequestedQty;
  const placedAll = result.totalPlacedQty;
  const unplacedQty = result.unplaced.reduce((s, u) => s + u.unplacedQty, 0);
  const multi = result.containers.length > 1;
  const weightLimited = result.unplaced.some((u) => u.reason === 'weight_limit');
  const showWeightWarning = load.weightUtilizationPct >= 90 || load.axleLoad.status !== 'safe' || weightLimited;
  const markerIdx = activeMarkerIndex(current, markers);
  let switchCount = 0;

  return (
    <div>
      <Section title={multi ? `Utilisation · ${load.container.shortName} ${activeIdx + 1}/${result.containers.length}` : 'Utilisation'} icon={<Gauge size={12} aria-hidden />}>
        <div className="flex items-center gap-3" data-testid="kpi-volume">
          <div className="relative">
            <Ring pct={load.volumeUtilizationPct} tone={volTone} />
            <span className={cx('lc-num absolute inset-0 flex items-center justify-center text-[13px] font-semibold', TONE_TEXT[volTone])}>
              {Math.round(load.volumeUtilizationPct)}
              <span className="text-[9px]">%</span>
            </span>
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-medium text-[var(--ink-secondary)]">Volume</div>
            <div className="lc-num text-xl font-semibold leading-tight text-[var(--ink-primary)]">{formatPct(load.volumeUtilizationPct)}</div>
            <div className="lc-num text-[11px] text-[var(--ink-muted)]">
              {formatCbm(load.volumeUsedCbm)} / {formatCbm(load.containerVolumeCbm)} CBM
            </div>
          </div>
        </div>

        <div className="mt-3" data-testid="kpi-weight">
          <div className="mb-1 flex items-baseline justify-between">
            <span className="text-[11px] font-medium text-[var(--ink-secondary)]">Weight</span>
            <span className={cx('lc-num text-base font-semibold', wtTone === 'neutral' ? 'text-[var(--ink-primary)]' : TONE_TEXT[wtTone])}>
              {formatPct(load.weightUtilizationPct)}
            </span>
          </div>
          <Meter pct={load.weightUtilizationPct} tone={wtTone} label="Weight utilisation" />
          <div className="lc-num mt-1 text-[11px] text-[var(--ink-muted)]">
            {wt(load.weightUsedKg)} / {wt(load.container.maxPayloadKg)}
          </div>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2">
          <div className="border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2.5 py-2" data-testid="kpi-placed">
            <div className="text-[10.5px] font-medium text-[var(--ink-secondary)]">Placed</div>
            <div className="lc-num text-base font-semibold text-[var(--ink-primary)]">
              {placedAll}
              <span className="text-xs text-[var(--ink-muted)]">/{totalRequested}</span>
            </div>
          </div>
          <div
            className={cx(
              'border px-2.5 py-2',
              unplacedQty > 0
                ? 'border-[var(--status-danger-border)] bg-[var(--status-danger-bg)]'
                : 'border-[var(--border-subtle)] bg-[var(--surface-card)]',
            )}
          >
            <div className="text-[10.5px] font-medium text-[var(--ink-secondary)]">Unplaced</div>
            <div className={cx('lc-num text-base font-semibold', unplacedQty > 0 ? 'text-[var(--status-danger)]' : 'text-[var(--ink-primary)]')}>
              {unplacedQty}
            </div>
          </div>
        </div>
        <p className="mt-2 text-[11px] text-[var(--ink-muted)]">
          Limiting factor: <span className="font-medium text-[var(--ink-primary)]">{load.limitingFactor}</span>
          {multi ? <span className="lc-num"> · {result.containers.length} vehicles · {formatPct(result.overallVolumeUtilizationPct)} overall</span> : null}
        </p>
      </Section>

      {showWeightWarning ? (
        <div className="border-b border-[var(--border-subtle)] px-3.5 py-3">
          <Notice
            tone={load.axleLoad.status === 'overloaded' || load.weightUtilizationPct > 100 ? 'danger' : 'warn'}
            icon={<TriangleExclamationPoint size={13} aria-hidden />}
            testId="weight-warning"
          >
            {load.axleLoad.status === 'overloaded'
              ? 'An axle is overloaded. Toggle 3D Axle Loads to inspect, move heavy items toward the lighter axle, or switch vehicle.'
              : weightLimited
                ? 'Payload limit reached — some items were left out because of weight, not space.'
                : load.axleLoad.status === 'warning'
                  ? 'Axle load is above 90% of its rating. Check the 3D tire loads before dispatch.'
                  : `Payload is at ${formatPct(load.weightUtilizationPct, 0)} of the vehicle limit.`}
          </Notice>
        </div>
      ) : null}

      <AxleLoadCard load={load} />
      <TyreCompareCard load={load} />

      {result.recommendations.length > 0 ? (
        <Section title="Advisor" icon={<Lightbulb size={12} aria-hidden />}>
          <ul className="grid gap-2">
            {result.recommendations.map((rec, i) => {
              const sev = SEVERITY[rec.severity];
              const target = rec.suggestedContainerId ? getContainerById(rec.suggestedContainerId) : undefined;
              const canSwitch = target !== undefined && target.id !== currentContainerId;
              const testId = canSwitch ? (switchCount++ === 0 ? 'advisor-switch-vehicle' : `advisor-switch-vehicle-${switchCount}`) : undefined;
              return (
                <li key={`${rec.headline}-${i}`} className="border border-[var(--border-subtle)] bg-[var(--surface-card)] p-2.5" data-testid="advisor-card">
                  <div className={cx('flex items-start gap-1.5 text-xs font-semibold', TONE_TEXT[sev.tone])}>
                    <span className="mt-px shrink-0">{sev.icon}</span>
                    <span>{rec.headline}</span>
                  </div>
                  <p className="mt-1 text-[11.5px] leading-snug text-[var(--ink-secondary)]">{rec.detail}</p>
                  {canSwitch ? (
                    <Button size="xs" variant="secondary" className="mt-2" testId={testId} onClick={() => usePlannerStore.getState().applyVehicle(target.id)}>
                      <ArrowRightLeft size={11} aria-hidden /> Switch to {target.shortName}
                    </Button>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </Section>
      ) : null}

      {result.unplaced.length > 0 ? (
        <Section title="Unplaced Items" icon={<PackageX size={12} aria-hidden />} className="bg-[var(--status-danger-bg)]" testId="unplaced-alert">
          <ul className="grid gap-1.5" role="list">
            {result.unplaced.map((u) => (
              <li
                key={`${u.itemId}-${u.reason}`}
                className="flex items-center justify-between gap-2 border border-[var(--status-danger-border)] bg-[var(--surface-card)] px-2.5 py-1.5"
              >
                <span className="min-w-0">
                  <span className="lc-num block truncate text-xs font-semibold text-[var(--ink-primary)]">{u.sku}</span>
                  <span className="block text-[10.5px] font-medium text-[var(--status-danger)]">{UNPLACED_REASON_LABELS[u.reason] ?? u.reason}</span>
                </span>
                <span className="lc-num shrink-0 text-sm font-semibold text-[var(--status-danger)]">×{u.unplacedQty}</span>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}

      <Section title={`Loading Steps · ${load.stepGroups.length}`} icon={<ListOrdered size={12} aria-hidden />}>
        {load.stepGroups.length === 0 ? (
          <p className="text-[11.5px] text-[var(--ink-secondary)]">No loading steps yet.</p>
        ) : (
          <ol className="grid gap-0.5" aria-label="Loading steps">
            {load.stepGroups.map((g, i) => {
              const marker = markers[i];
              const active = i === markerIdx;
              const done = marker !== undefined && current >= marker.endCount;
              return (
                <li key={g.stepGroupId}>
                  <button
                    type="button"
                    data-testid={`step-item-${i + 1}`}
                    aria-current={active ? 'step' : undefined}
                    onClick={() => {
                      const s = usePlannerStore.getState();
                      s.setPlaying(false);
                      s.setStep(marker?.endCount ?? 0);
                    }}
                    className={cx(
                      'grid w-full grid-cols-[22px_8px_1fr] items-start gap-x-2 border-l-2 px-1.5 py-1.5 text-left transition-colors',
                      active
                        ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)]'
                        : 'border-transparent hover:bg-[var(--surface-subtle)]',
                    )}
                  >
                    <span className={cx('lc-num pt-px text-[11px] font-medium', active ? 'text-[var(--accent-primary)]' : done ? 'text-[var(--ink-secondary)]' : 'text-[var(--ink-muted)]')}>
                      {String(i + 1).padStart(2, '0')}
                    </span>
                    <span aria-hidden className="mt-[5px] h-2 w-2" style={{ backgroundColor: g.color }} />
                    <span className="min-w-0">
                      <span className={cx('block text-[11.5px] leading-snug', done || active ? 'text-[var(--ink-primary)]' : 'text-[var(--ink-muted)]')}>
                        {g.instructionText}
                      </span>
                      <span className="lc-num block text-[10px] text-[var(--ink-muted)]">
                        {g.count}× {g.sku} · stop {g.stopNumber} · bay {len(g.bayRangeMm[0])}–{len(g.bayRangeMm[1])}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        )}
      </Section>
    </div>
  );
}

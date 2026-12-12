import { computeDetailedAxleLoads, type AxleLoadResult, type ContainerLoadResult } from '@loadcraft/engine';
import { ArrowDownToLine, Columns2, Scale } from 'lucide-react';
import { useMemo } from 'react';
import { usePlannerStore } from '../store/usePlannerStore';
import { useStudio, useUnits } from './studioContext';
import { formatPct } from './studioLogic';
import { Badge, Meter, Section, TONE_TEXT, cx, type Tone } from './ui';

const STATUS_TONE: Record<AxleLoadResult['status'], Tone> = { safe: 'safe', warning: 'warn', overloaded: 'danger' };
const STATUS_LABEL: Record<AxleLoadResult['status'], string> = { safe: 'Safe', warning: 'Near limit', overloaded: 'Overloaded' };
const TONE_HEX: Record<Tone, string> = {
  safe: '#047857',
  warn: '#b45309',
  danger: '#dc2626',
  neutral: '#64748b',
  accent: '#c8430c',
};

function pctTone(pct: number): Tone {
  if (pct > 100) return 'danger';
  if (pct >= 90) return 'warn';
  return 'safe';
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0));

/** Side-elevation silhouette showing cab, cargo deck, real multi-axle wheels, and CoG plumb line. */
function TruckSilhouette({ load, stationCount }: { load: ContainerLoadResult; stationCount: number }) {
  const { container, axleLoad, cog } = load;
  const bodyX0 = 46;
  const bodyX1 = 272;
  const bodyW = bodyX1 - bodyX0;
  const at = (mm: number) => bodyX0 + clamp01(mm / Math.max(1, container.lengthMm)) * bodyW;
  const frontX = at(container.axleSpec.frontAxleXMm);
  const rearX = at(container.axleSpec.rearAxleXMm);
  const cogX = bodyX0 + clamp01(cog.longitudinalPct / 100) * bodyW;
  const cogY = 58 - clamp01(cog.yMm / Math.max(1, container.heightMm)) * 46;
  const frontTone = pctTone(axleLoad.frontUtilizationPct);
  const rearTone = pctTone(axleLoad.rearUtilizationPct);
  const hasCargo = load.placed.length > 0;
  const fillPct = clamp01(load.volumeUtilizationPct / 100);

  const rearWheels =
    stationCount >= 5
      ? [rearX - 18, rearX, rearX + 18]
      : stationCount >= 3
        ? [rearX - 11, rearX + 11]
        : [rearX];

  return (
    <svg
      viewBox="0 0 280 92"
      className="w-full"
      role="img"
      aria-label={`Vehicle side view. Centre of gravity at ${formatPct(cog.longitudinalPct, 0)} of length from the bulkhead.`}
    >
      {/* cab */}
      <path d="M6 64V34l10-16h24v46z" fill="var(--surface-subtle)" stroke="var(--border-strong)" strokeWidth="1.2" />
      <path d="M17 22h19v14H11z" fill="var(--ink-secondary)" opacity="0.35" />
      {/* body */}
      <rect x={bodyX0} y={10} width={bodyW} height={50} fill="var(--surface-card)" stroke="var(--border-strong)" strokeWidth="1.2" />
      {hasCargo ? (
        <rect x={bodyX0 + 1} y={59 - 48 * fillPct} width={bodyW - 2} height={48 * fillPct} fill="var(--accent-primary)" opacity="0.14" />
      ) : null}
      <text x={bodyX0 + 4} y={20} fill="var(--ink-muted)" fontSize="7" fontFamily="var(--font-mono)">
        FRONT
      </text>
      <text x={bodyX1 - 4} y={20} fill="var(--ink-muted)" fontSize="7" textAnchor="end" fontFamily="var(--font-mono)">
        DOOR
      </text>
      {/* chassis */}
      <line x1="4" y1="66" x2="276" y2="66" stroke="var(--border-strong)" strokeWidth="2.2" />
      {/* front wheel */}
      <g>
        <circle cx={frontX} cy={74} r={8.5} fill="var(--ink-primary)" stroke={TONE_HEX[frontTone]} strokeWidth="2.5" />
        <circle cx={frontX} cy={74} r={2.8} fill={TONE_HEX[frontTone]} />
        <text x={frontX} y={90} fill="var(--ink-secondary)" fontSize="7" textAnchor="middle" fontFamily="var(--font-mono)">
          F
        </text>
      </g>
      {/* rear wheels (single / tandem / tridem) */}
      {rearWheels.map((wx, idx) => (
        <g key={idx}>
          <circle cx={wx} cy={74} r={8.5} fill="var(--ink-primary)" stroke={TONE_HEX[rearTone]} strokeWidth="2.5" />
          <circle cx={wx} cy={74} r={2.8} fill={TONE_HEX[rearTone]} />
        </g>
      ))}
      <text x={rearX} y={90} fill="var(--ink-secondary)" fontSize="7" textAnchor="middle" fontFamily="var(--font-mono)">
        {rearWheels.length > 1 ? `R×${rearWheels.length}` : 'R'}
      </text>
      {/* CoG plumb line */}
      {hasCargo ? (
        <g>
          <line x1={cogX} y1={cogY} x2={cogX} y2={66} stroke="var(--accent-primary)" strokeWidth="1.2" strokeDasharray="2.5 2" />
          <circle cx={cogX} cy={cogY} r={4} fill="var(--accent-primary)" stroke="var(--surface-card)" strokeWidth="1.5" />
          <text x={cogX + 6} y={cogY + 2.5} fill="var(--accent-primary)" fontSize="7.5" fontWeight="600" fontFamily="var(--font-mono)">
            CoG
          </text>
        </g>
      ) : null}
    </svg>
  );
}

function AxleBar({
  label,
  kg,
  maxKg,
  pct,
  sub,
}: {
  label: string;
  kg: number;
  maxKg: number;
  pct: number;
  sub?: string;
}) {
  const { wt } = useUnits();
  const tone = pctTone(pct);
  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between gap-2 text-[11px]">
        <span className="truncate font-medium text-[var(--ink-primary)]">
          {label}
          {sub ? <span className="ml-1 text-[10px] font-normal text-[var(--ink-muted)]">{sub}</span> : null}
        </span>
        <span className="lc-num shrink-0">
          <span className={cx('font-semibold', TONE_TEXT[tone])}>{formatPct(pct, 0)}</span>
          <span className="text-[var(--ink-muted)]">
            {' '}
            · {wt(kg)} / {wt(maxKg)}
          </span>
        </span>
      </div>
      <Meter pct={pct} tone={tone} label={`${label} utilisation`} />
    </div>
  );
}

function LateralGauge({ offsetPct, leftKg, rightKg }: { offsetPct: number; leftKg: number; rightKg: number }) {
  const { wt } = useUnits();
  const v = Math.max(-50, Math.min(50, Number.isFinite(offsetPct) ? offsetPct : 0));
  const tone: Tone = Math.abs(v) <= 10 ? 'safe' : Math.abs(v) <= 20 ? 'warn' : 'danger';
  const pos = ((v + 50) / 100) * 100;
  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between text-[11px]">
        <span className="font-medium text-[var(--ink-primary)]">Lateral L/R balance</span>
        <span className={cx('lc-num font-semibold', TONE_TEXT[tone])}>
          {Math.abs(v) < 0.5 ? 'Centred' : `${Math.abs(v).toFixed(1)}% ${v < 0 ? 'left' : 'right'}`}
        </span>
      </div>
      <div
        className="relative h-3"
        role="meter"
        aria-label="Lateral centre of gravity offset"
        aria-valuemin={-50}
        aria-valuemax={50}
        aria-valuenow={Math.round(v)}
      >
        <div className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-[var(--border-strong)]" />
        <div className="absolute inset-y-0.5 left-[40%] right-[40%] bg-[var(--status-safe-bg)] outline outline-1 outline-[var(--status-safe-border)]" />
        <div className="absolute inset-y-0 left-1/2 w-px bg-[var(--ink-muted)]" />
        <div
          className={cx(
            'absolute top-0 h-3 w-1.5 -translate-x-1/2',
            tone === 'safe' ? 'bg-[var(--status-safe)]' : tone === 'warn' ? 'bg-[var(--status-warn)]' : 'bg-[var(--status-danger)]',
          )}
          style={{ left: `${pos}%` }}
        />
      </div>
      <div className="lc-num mt-1 flex justify-between text-[10px] text-[var(--ink-secondary)]">
        <span>L: {wt(leftKg)}</span>
        <span className="text-[var(--ink-muted)]">±10%</span>
        <span>R: {wt(rightKg)}</span>
      </div>
    </div>
  );
}

export function AxleLoadCard({ load }: { load: ContainerLoadResult }) {
  const { axleLoad, cog, container } = load;
  const { len } = useUnits();
  const { setCameraPreset } = useStudio();
  const tireLoadMode = usePlannerStore((s) => s.tireLoadMode);
  const mountIsoOnTrailer = usePlannerStore((s) => s.mountIsoOnTrailer);

  const detailed = useMemo(
    () => computeDetailedAxleLoads(load.placed, container, { mountIsoOnTrailer }),
    [load.placed, container, mountIsoOnTrailer],
  );

  const toggleAxleArrows = () => {
    const next = tireLoadMode === 'axles' ? 'off' : 'axles';
    usePlannerStore.getState().setTireLoadMode(next);
    if (next === 'axles') setCameraPreset('iso');
  };

  const toggleBalanceView = () => {
    const next = tireLoadMode === 'balance' ? 'off' : 'balance';
    usePlannerStore.getState().setTireLoadMode(next);
    setCameraPreset(next === 'balance' ? 'rear_balance' : 'iso');
  };

  return (
    <Section
      title="Tire & Axle Loads"
      icon={<Scale size={12} aria-hidden />}
      actions={
        <span data-testid="axle-status" data-status={axleLoad.status}>
          <Badge tone={STATUS_TONE[axleLoad.status]}>{STATUS_LABEL[axleLoad.status]}</Badge>
        </span>
      }
    >
      {/* Direct 3D Tire Load inspection controls (EasyCargo Weight View parity) */}
      <div className="mb-2.5 grid grid-cols-2 gap-1.5">
        <button
          type="button"
          data-testid="card-tire-axles-btn"
          aria-pressed={tireLoadMode === 'axles'}
          onClick={toggleAxleArrows}
          className={cx(
            'inline-flex h-8 items-center justify-center gap-1.5 border text-[11px] font-semibold transition-colors',
            tireLoadMode === 'axles'
              ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--accent-ink)]'
              : 'border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--ink-primary)] hover:border-[var(--border-strong)] hover:bg-[var(--surface-subtle)]',
          )}
        >
          <ArrowDownToLine size={12} aria-hidden />
          3D Axle Loads
        </button>
        <button
          type="button"
          data-testid="card-tire-balance-btn"
          aria-pressed={tireLoadMode === 'balance'}
          onClick={toggleBalanceView}
          className={cx(
            'inline-flex h-8 items-center justify-center gap-1.5 border text-[11px] font-semibold transition-colors',
            tireLoadMode === 'balance'
              ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--accent-ink)]'
              : 'border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--ink-primary)] hover:border-[var(--border-strong)] hover:bg-[var(--surface-subtle)]',
          )}
        >
          <Columns2 size={12} aria-hidden />
          Rear L/R View
        </button>
      </div>

      <TruckSilhouette load={load} stationCount={detailed.stations.length} />

      <div className="mt-2.5 grid gap-2.5">
        {detailed.stations.map((st) => (
          <AxleBar
            key={st.id}
            label={st.label}
            sub={st.dualTires ? 'dual' : undefined}
            kg={st.loadKg}
            maxKg={st.maxKg}
            pct={st.utilizationPct}
          />
        ))}
        <LateralGauge offsetPct={cog.lateralOffsetPct} leftKg={detailed.leftSideKg} rightKg={detailed.rightSideKg} />
        <p className="lc-num text-[10.5px] text-[var(--ink-muted)]">
          CoG x {len(cog.xMm)} · y {len(cog.yMm)} · z {len(cog.zMm)} ({formatPct(cog.longitudinalPct, 0)} from bulkhead)
        </p>
      </div>
    </Section>
  );
}

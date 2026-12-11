import type { AxleLoadResult, ContainerLoadResult } from '@loadcraft/engine';
import { Scale } from 'lucide-react';
import { useUnits } from './studioContext';
import { formatPct } from './studioLogic';
import { Badge, Meter, Section, TONE_TEXT, cx, type Tone } from './ui';

const STATUS_TONE: Record<AxleLoadResult['status'], Tone> = { safe: 'safe', warning: 'warn', overloaded: 'danger' };
const STATUS_LABEL: Record<AxleLoadResult['status'], string> = { safe: 'Safe', warning: 'Near limit', overloaded: 'Overloaded' };
const TONE_HEX: Record<Tone, string> = { safe: '#34d399', warn: '#fbbf24', danger: '#ef4444', neutral: '#a1a1aa', accent: '#22d3ee' };

function pctTone(pct: number): Tone {
  if (pct > 100) return 'danger';
  if (pct >= 90) return 'warn';
  return 'safe';
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0));

/** Side-elevation silhouette: cab at the bulkhead (X=0, left), doors at the right, wheels at the axle stations. */
function TruckSilhouette({ load }: { load: ContainerLoadResult }) {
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

  return (
    <svg viewBox="0 0 280 92" className="w-full" role="img" aria-label={`Vehicle side view. Centre of gravity at ${formatPct(cog.longitudinalPct, 0)} of length from the bulkhead.`}>
      {/* cab */}
      <path d="M6 64V34l10-16h24v46z" fill="#27272a" stroke="#52525b" strokeWidth="1" />
      <path d="M17 22h19v14H11z" fill="#3f3f46" />
      {/* body */}
      <rect x={bodyX0} y={10} width={bodyW} height={50} fill="#18181b" stroke="#71717a" strokeWidth="1" />
      {hasCargo ? <rect x={bodyX0 + 1} y={59 - 48 * fillPct} width={bodyW - 2} height={48 * fillPct} fill="#22d3ee" opacity="0.12" /> : null}
      <text x={bodyX0 + 4} y={20} fill="#71717a" fontSize="7" fontFamily="ui-monospace, monospace">FRONT</text>
      <text x={bodyX1 - 4} y={20} fill="#71717a" fontSize="7" textAnchor="end" fontFamily="ui-monospace, monospace">DOOR</text>
      {/* chassis */}
      <line x1="4" y1="66" x2="276" y2="66" stroke="#52525b" strokeWidth="2" />
      {/* wheels */}
      {[
        { x: frontX, tone: frontTone, label: 'F' },
        { x: rearX, tone: rearTone, label: 'R' },
      ].map((w) => (
        <g key={w.label}>
          <circle cx={w.x} cy={74} r={9} fill="#09090b" stroke={TONE_HEX[w.tone]} strokeWidth="2.5" />
          <circle cx={w.x} cy={74} r={3} fill={TONE_HEX[w.tone]} />
          <text x={w.x} y={90} fill="#a1a1aa" fontSize="7" textAnchor="middle" fontFamily="ui-monospace, monospace">
            {w.label}
          </text>
        </g>
      ))}
      {/* CoG plumb line */}
      {hasCargo ? (
        <g>
          <line x1={cogX} y1={cogY} x2={cogX} y2={66} stroke="#f472b6" strokeWidth="1" strokeDasharray="2 2" />
          <circle cx={cogX} cy={cogY} r={4} fill="#f472b6" stroke="#09090b" strokeWidth="1.5" />
          <text x={cogX + 6} y={cogY + 2.5} fill="#f9a8d4" fontSize="7" fontFamily="ui-monospace, monospace">CoG</text>
        </g>
      ) : null}
    </svg>
  );
}

function AxleBar({ label, kg, maxKg, pct }: { label: string; kg: number; maxKg: number; pct: number }) {
  const { wt } = useUnits();
  const tone = pctTone(pct);
  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between text-[11px]">
        <span className="text-zinc-400">{label}</span>
        <span className="lc-num">
          <span className={TONE_TEXT[tone]}>{formatPct(pct, 0)}</span>
          <span className="text-zinc-500">
            {' '}
            · {wt(kg)} / {wt(maxKg)}
          </span>
        </span>
      </div>
      <Meter pct={pct} tone={tone} label={`${label} utilisation`} />
    </div>
  );
}

function LateralGauge({ offsetPct }: { offsetPct: number }) {
  const v = Math.max(-50, Math.min(50, Number.isFinite(offsetPct) ? offsetPct : 0));
  const tone: Tone = Math.abs(v) <= 10 ? 'safe' : Math.abs(v) <= 20 ? 'warn' : 'danger';
  const pos = ((v + 50) / 100) * 100;
  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between text-[11px]">
        <span className="text-zinc-400">Lateral balance</span>
        <span className={cx('lc-num', TONE_TEXT[tone])}>
          {Math.abs(v) < 0.5 ? 'Centred' : `${Math.abs(v).toFixed(1)}% ${v < 0 ? 'left' : 'right'}`}
        </span>
      </div>
      <div className="relative h-3" role="meter" aria-label="Lateral centre of gravity offset" aria-valuemin={-50} aria-valuemax={50} aria-valuenow={Math.round(v)}>
        <div className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-zinc-700" />
        <div className="absolute inset-y-0.5 left-[40%] right-[40%] bg-emerald-500/15 outline outline-1 outline-emerald-700/40" />
        <div className="absolute inset-y-0 left-1/2 w-px bg-zinc-500" />
        <div className={cx('absolute top-0 h-3 w-1 -translate-x-1/2', tone === 'safe' ? 'bg-emerald-400' : tone === 'warn' ? 'bg-amber-400' : 'bg-red-500')} style={{ left: `${pos}%` }} />
      </div>
      <div className="lc-num mt-0.5 flex justify-between text-[9.5px] text-zinc-600">
        <span>L</span>
        <span>±10%</span>
        <span>R</span>
      </div>
    </div>
  );
}

export function AxleLoadCard({ load }: { load: ContainerLoadResult }) {
  const { axleLoad, cog, container } = load;
  const { len } = useUnits();
  return (
    <Section
      title="Axle Load & CoG"
      icon={<Scale size={12} aria-hidden />}
      actions={
        <span data-testid="axle-status" data-status={axleLoad.status}>
          <Badge tone={STATUS_TONE[axleLoad.status]}>{STATUS_LABEL[axleLoad.status]}</Badge>
        </span>
      }
    >
      <TruckSilhouette load={load} />
      <div className="mt-2 grid gap-2.5">
        <AxleBar label="Front axle" kg={axleLoad.totalFrontKg} maxKg={container.axleSpec.maxFrontAxleKg} pct={axleLoad.frontUtilizationPct} />
        <AxleBar label="Rear axle" kg={axleLoad.totalRearKg} maxKg={container.axleSpec.maxRearAxleKg} pct={axleLoad.rearUtilizationPct} />
        <LateralGauge offsetPct={cog.lateralOffsetPct} />
        <p className="lc-num text-[10.5px] text-zinc-500">
          CoG x {len(cog.xMm)} · y {len(cog.yMm)} · z {len(cog.zMm)} ({formatPct(cog.longitudinalPct, 0)} from bulkhead)
        </p>
      </div>
    </Section>
  );
}

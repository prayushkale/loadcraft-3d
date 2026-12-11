import type { ContainerLoadResult, TyrePattern } from '@loadcraft/engine';
import { Disc3 } from 'lucide-react';
import { useMemo } from 'react';
import { usePlannerStore } from '../store/usePlannerStore';
import { formatPct } from './studioLogic';
import { Badge, Section, cx } from './ui';

type ConcretePattern = Exclude<TyrePattern, 'auto'>;

const PATTERNS: ReadonlyArray<{ value: ConcretePattern; label: string; hint: string }> = [
  { value: 'vertical', label: 'Vertical', hint: 'Tread on floor, rows side by side' },
  { value: 'horizontal', label: 'Horizontal', hint: 'Flat stacks in a hex / grid chimney' },
  { value: 'cross_laced', label: 'Cross-Laced', hint: 'Tilted, interlocking herringbone' },
];

export function TyreCompareCard({ load }: { load: ContainerLoadResult | null }) {
  const items = usePlannerStore((s) => s.items);
  const tyres = useMemo(() => items.filter((i) => i.shape === 'tyre'), [items]);
  if (tyres.length === 0) return null;

  const patterns = new Set(tyres.map((t) => t.tyrePattern ?? 'auto'));
  const selected: TyrePattern = patterns.size === 1 ? [...patterns][0]! : 'auto';
  const used = load?.placed.find((p) => p.shape === 'tyre')?.tyrePatternUsed;
  const comparisons = load?.tyreComparisons ?? [];
  const byPattern = new Map(comparisons.map((c) => [c.pattern, c]));
  const best = comparisons.reduce<number>((m, c) => Math.max(m, c.placedCount), 0);
  const worst = comparisons.length > 0 ? comparisons.reduce<number>((m, c) => Math.min(m, c.placedCount), Number.POSITIVE_INFINITY) : 0;
  const totalTyres = tyres.reduce((s, t) => s + t.quantity, 0);

  const apply = (pattern: TyrePattern) => {
    const s = usePlannerStore.getState();
    for (const t of tyres) s.setTyrePattern(t.id, pattern);
  };

  return (
    <Section
      title="Tyre Pattern Matrix"
      icon={<Disc3 size={12} aria-hidden />}
      testId="tyre-compare-card"
      actions={
        <button
          type="button"
          data-testid="tyre-pattern-auto"
          aria-pressed={selected === 'auto'}
          onClick={() => apply('auto')}
          className={cx('h-6 border px-1.5 text-[10.5px]', selected === 'auto' ? 'border-cyan-500 bg-cyan-950 text-cyan-200' : 'border-zinc-700 text-zinc-400 hover:text-white')}
        >
          Auto-best
        </button>
      }
    >
      <div className="grid gap-1.5" role="group" aria-label="Tyre loading pattern">
        {PATTERNS.map((p) => {
          const c = byPattern.get(p.value);
          const isSelected = selected === p.value;
          const isBest = c !== undefined && c.placedCount === best && best > 0;
          const gain = c !== undefined && comparisons.length > 1 ? c.placedCount - worst : 0;
          return (
            <button
              key={p.value}
              type="button"
              data-testid={`tyre-pattern-${p.value}`}
              aria-pressed={isSelected}
              onClick={() => apply(p.value)}
              className={cx(
                'grid grid-cols-[1fr_auto] items-center gap-x-2 border px-2 py-1.5 text-left transition-colors',
                isSelected ? 'border-cyan-500 bg-cyan-950/40' : 'border-zinc-800 bg-zinc-900 hover:border-zinc-600',
              )}
            >
              <span className="min-w-0">
                <span className="flex items-center gap-1.5 text-xs font-medium text-zinc-100">
                  {p.label}
                  {isBest ? <Badge tone="safe">Best</Badge> : null}
                  {used === p.value ? <Badge tone="accent">In 3D</Badge> : null}
                </span>
                <span className="block truncate text-[10.5px] text-zinc-500">{p.hint}</span>
              </span>
              <span className="lc-num text-right">
                <span className="block text-sm font-semibold text-white">{c ? c.placedCount : '—'}</span>
                <span className="block text-[10px] text-zinc-500">
                  {c ? `${formatPct(c.volumeUtilizationPct, 0)} vol` : 'tyres'}
                  {gain > 0 ? <span className="text-emerald-300"> · +{gain}</span> : null}
                </span>
              </span>
            </button>
          );
        })}
      </div>
      <p className="lc-num mt-2 text-[10.5px] text-zinc-500">
        {comparisons.length > 0
          ? `${totalTyres} tyres requested. Counts show how many fit this vehicle with each pattern.`
          : 'Pattern comparison appears after the tyre solver runs for this vehicle.'}
      </p>
    </Section>
  );
}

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
          className={cx(
            'h-6 rounded-[4px] border px-1.5 text-[10.5px] font-medium transition-colors',
            selected === 'auto'
              ? 'border-[var(--lc-accent)] bg-[var(--lc-accent-soft)] text-[var(--lc-accent-ink)]'
              : 'border-[var(--lc-border)] bg-[var(--lc-bg-elevated)] text-[var(--lc-ink-secondary)] hover:border-[var(--lc-border-strong)] hover:text-[var(--lc-ink-primary)]',
          )}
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
                'grid grid-cols-[1fr_auto] items-center gap-x-2 rounded-[4px] border px-2 py-1.5 text-left transition-colors',
                isSelected
                  ? 'border-[var(--lc-accent)] bg-[var(--lc-accent-soft)]'
                  : 'border-[var(--lc-border)] bg-[var(--lc-bg-elevated)] hover:border-[var(--lc-border-strong)]',
              )}
            >
              <span className="min-w-0">
                <span className="flex items-center gap-1.5 text-xs font-medium text-[var(--lc-ink-primary)]">
                  {p.label}
                  {isBest ? <Badge tone="safe">Best</Badge> : null}
                  {used === p.value ? <Badge tone="accent">In 3D</Badge> : null}
                </span>
                <span className="block truncate text-[10.5px] text-[var(--lc-ink-muted)]">{p.hint}</span>
              </span>
              <span className="lc-num text-right">
                <span className="block text-sm font-semibold text-[var(--lc-ink-primary)]">{c ? c.placedCount : '—'}</span>
                <span className="block text-[10px] text-[var(--lc-ink-muted)]">
                  {c ? `${formatPct(c.volumeUtilizationPct, 0)} vol` : 'tyres'}
                  {gain > 0 ? <span className="text-[var(--lc-safe)]"> · +{gain}</span> : null}
                </span>
              </span>
            </button>
          );
        })}
      </div>
      <p className="lc-num mt-2 text-[10.5px] text-[var(--lc-ink-muted)]">
        {comparisons.length > 0
          ? `${totalTyres} tyres requested. Counts show how many fit this vehicle with each pattern.`
          : 'Pattern comparison appears after the tyre solver runs for this vehicle.'}
      </p>
    </Section>
  );
}

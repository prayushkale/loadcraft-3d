import type { AxleLoadResult, VehicleFitCandidate, VehicleRegion } from '@loadcraft/engine';
import { BadgeCheck, Check, LoaderCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { usePlannerStore } from '../store/usePlannerStore';
import { useUnits } from './studioContext';
import { formatPct } from './studioLogic';
import { Badge, Button, Modal, Notice, Segmented, cx, type Tone } from './ui';

type RegionFilter = VehicleRegion | 'all';

const REGIONS: ReadonlyArray<{ value: RegionFilter; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'global_iso', label: 'Global ISO' },
  { value: 'india_truck', label: 'India Trucks' },
  { value: 'na_eu_trailer', label: 'NA / EU' },
];

const AXLE_TONE: Record<AxleLoadResult['status'], Tone> = { safe: 'safe', warning: 'warn', overloaded: 'danger' };

type LoadState = { status: 'loading' } | { status: 'ready'; candidates: VehicleFitCandidate[] } | { status: 'error' };

export function BestVehicleModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [region, setRegion] = useState<RegionFilter>('all');
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const currentId = usePlannerStore((s) => s.container.id);
  const itemCount = usePlannerStore((s) => s.items.length);
  const { wt } = useUnits();

  useEffect(() => {
    if (!open) return;
    setState({ status: 'loading' });
    const id = window.setTimeout(() => {
      try {
        setState({ status: 'ready', candidates: usePlannerStore.getState().getBestVehicleCandidates(region) });
      } catch {
        setState({ status: 'error' });
      }
    }, 30);
    return () => window.clearTimeout(id);
  }, [open, region]);

  const candidates = state.status === 'ready' ? state.candidates : [];

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="xl"
      testId="best-vehicle-modal"
      icon={<BadgeCheck size={15} className="text-[var(--lc-accent)]" aria-hidden />}
      title="Best vehicle fit"
      description="Packs your current manifest into every catalog vehicle and ranks them by vehicles needed, then relative cost."
    >
      <Segmented ariaLabel="Region filter" value={region} onChange={setRegion} options={REGIONS.map((r) => ({ ...r, testId: `best-region-${r.value}` }))} />

      <div className="mt-3" aria-live="polite" aria-busy={state.status === 'loading'}>
        {itemCount === 0 ? (
          <Notice tone="neutral">Add some cargo first — the comparison needs a manifest to pack.</Notice>
        ) : state.status === 'loading' ? (
          <div className="flex items-center justify-center gap-2 py-10 text-xs text-[var(--lc-ink-secondary)]">
            <LoaderCircle size={15} className="animate-spin text-[var(--lc-accent)]" aria-hidden /> Packing your manifest into each vehicle…
          </div>
        ) : state.status === 'error' || candidates.length === 0 ? (
          <Notice tone="warn">The vehicle comparison isn’t available right now. Your current plan is unaffected — try again in a moment.</Notice>
        ) : (
          <div className="lc-scroll overflow-x-auto rounded-[4px] border border-[var(--lc-border)]">
            <table className="w-full min-w-[720px] text-left text-xs" data-testid="best-vehicle-table">
              <thead className="bg-[var(--lc-bg-panel)] text-[10px] uppercase tracking-wide text-[var(--lc-ink-muted)]">
                <tr>
                  <th className="px-2.5 py-2 font-medium">Vehicle</th>
                  <th className="px-2.5 py-2 text-right font-medium">Vehicles</th>
                  <th className="px-2.5 py-2 text-right font-medium">Placed</th>
                  <th className="px-2.5 py-2 text-right font-medium">Volume</th>
                  <th className="px-2.5 py-2 text-right font-medium">Weight</th>
                  <th className="px-2.5 py-2 font-medium">Axles</th>
                  <th className="px-2.5 py-2 text-right font-medium">Rel. cost</th>
                  <th className="px-2.5 py-2" aria-label="Actions" />
                </tr>
              </thead>
              <tbody className="lc-num">
                {candidates.map((c, i) => {
                  const current = c.container.id === currentId;
                  return (
                    <tr key={c.container.id} className={cx('border-t border-[var(--lc-border)]', i === 0 && 'bg-[var(--lc-accent-soft)]')}>
                      <td className="px-2.5 py-2">
                        <div className="flex items-center gap-1.5 font-sans">
                          <span className="font-medium text-[var(--lc-ink-primary)]">{c.container.shortName}</span>
                          {i === 0 ? <Badge tone="accent">Best</Badge> : null}
                          {current ? <Badge>Current</Badge> : null}
                        </div>
                        <div className="text-[10.5px] text-[var(--lc-ink-muted)]">max {wt(c.container.maxPayloadKg)}</div>
                      </td>
                      <td className="px-2.5 py-2 text-right text-[var(--lc-ink-primary)]">{c.containersNeeded}</td>
                      <td className="px-2.5 py-2 text-right">
                        <span className="text-[var(--lc-ink-primary)]">{c.placedQty}</span>
                        {c.unplacedQty > 0 ? <span className="text-[var(--lc-danger)]"> (−{c.unplacedQty})</span> : null}
                      </td>
                      <td className="px-2.5 py-2 text-right text-[var(--lc-ink-secondary)]">{formatPct(c.volumeUtilizationPct)}</td>
                      <td className="px-2.5 py-2 text-right text-[var(--lc-ink-secondary)]">{formatPct(c.weightUtilizationPct)}</td>
                      <td className="px-2.5 py-2">
                        <Badge tone={AXLE_TONE[c.axleStatus]}>{c.axleStatus}</Badge>
                      </td>
                      <td className="px-2.5 py-2 text-right text-[var(--lc-ink-muted)]">{c.estimatedRelativeCost.toFixed(2)}</td>
                      <td className="px-2.5 py-2 text-right">
                        {current ? (
                          <span className="inline-flex items-center gap-1 text-[11px] text-[var(--lc-ink-muted)]">
                            <Check size={12} aria-hidden /> In use
                          </span>
                        ) : (
                          <Button
                            size="xs"
                            variant={i === 0 ? 'primary' : 'secondary'}
                            testId={`apply-vehicle-${c.container.id}`}
                            onClick={() => {
                              usePlannerStore.getState().applyVehicle(c.container.id);
                              onClose();
                            }}
                          >
                            Apply This Vehicle
                          </Button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <p className="mt-2 text-[10.5px] text-[var(--lc-ink-muted)]">Relative cost is an indicative index for comparing vehicle classes, not a freight quote.</p>
    </Modal>
  );
}

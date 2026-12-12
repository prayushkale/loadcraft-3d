import {
  fromKg,
  fromMm,
  toKg,
  toMm,
  type CargoItemInput,
  type CargoShape,
  type OrientationRule,
  type TyrePattern,
} from '@loadcraft/engine';
import { Box, ChevronDown, Crown, Cylinder, Disc3, Download, FileSpreadsheet, Minus, Package, Pencil, Plus, Trash, TriangleExclamationPoint } from 'lucide-react';
import { useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { CARGO_COLOR_PALETTE } from '../io/importers';
import { isSaasMonetizationEnabled, selectIsPro, usePlannerStore } from '../store/usePlannerStore';
import { useStudio, useUnits } from './studioContext';
import { FREE_TIER_BANNER_COPY, wouldExceedFreeTier } from './studioLogic';
import { Badge, Button, FieldLabel, NumberField, Notice, Section, Segmented, SelectField, TextField, Toggle, cx } from './ui';

const SHAPES: ReadonlyArray<{ value: CargoShape; label: string; icon: ReactNode }> = [
  { value: 'box', label: 'Box', icon: <Box size={13} aria-hidden /> },
  { value: 'pallet', label: 'Pallet', icon: <Package size={13} aria-hidden /> },
  { value: 'cylinder', label: 'Drum', icon: <Cylinder size={13} aria-hidden /> },
  { value: 'tyre', label: 'Tyre', icon: <Disc3 size={13} aria-hidden /> },
];

const ORIENTATIONS: ReadonlyArray<{ value: OrientationRule; label: string }> = [
  { value: 'any', label: 'Any rotation' },
  { value: 'upright', label: 'Upright (yaw ok)' },
  { value: 'upright_no_rotate', label: 'Upright, no rotate' },
  { value: 'flat_only', label: 'Flat only' },
];

const TYRE_PATTERNS: ReadonlyArray<{ value: TyrePattern; label: string }> = [
  { value: 'auto', label: 'Auto (best fit)' },
  { value: 'vertical', label: 'Vertical' },
  { value: 'horizontal', label: 'Horizontal' },
  { value: 'cross_laced', label: 'Cross-laced' },
];

const SHAPE_DEFAULTS: Record<CargoShape, Partial<CargoItemInput>> = {
  box: { lengthMm: 600, widthMm: 400, heightMm: 400, weightKg: 18, orientation: 'upright', stackable: true },
  pallet: { lengthMm: 1200, widthMm: 1000, heightMm: 1200, weightKg: 450, orientation: 'upright_no_rotate', stackable: true },
  cylinder: { lengthMm: 585, widthMm: 585, heightMm: 880, weightKg: 200, orientation: 'upright', stackable: true },
  tyre: { lengthMm: 1000, widthMm: 1000, heightMm: 300, rimDiameterMm: 560, weightKg: 55, orientation: 'any', stackable: true, tyrePattern: 'auto' },
};

function newDraft(index: number): CargoItemInput {
  return {
    id: '',
    sku: `SKU-${String(index + 1).padStart(2, '0')}`,
    name: '',
    shape: 'box',
    lengthMm: 600,
    widthMm: 400,
    heightMm: 400,
    weightKg: 18,
    quantity: 10,
    color: CARGO_COLOR_PALETTE[index % CARGO_COLOR_PALETTE.length] ?? '#2563eb',
    orientation: 'upright',
    stackable: true,
    fragile: false,
    maxLoadOnTopKg: null,
    maxStackLayers: null,
    stopNumber: 1,
  };
}

function makeId(sku: string): string {
  const base = sku.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'sku';
  return `${base}-${Math.random().toString(36).slice(2, 7)}`;
}

function CargoForm({
  initial,
  mode,
  onSubmit,
  onCancel,
}: {
  initial: CargoItemInput;
  mode: 'add' | 'edit';
  onSubmit: (item: CargoItemInput) => void;
  onCancel?: () => void;
}) {
  const { lengthUnit, weightUnit, lengthDecimals } = useUnits();
  const [d, setD] = useState<CargoItemInput>(initial);
  const [showConstraints, setShowConstraints] = useState(mode === 'edit');
  const [error, setError] = useState<string | null>(null);
  const set = (patch: Partial<CargoItemInput>) => setD((prev) => ({ ...prev, ...patch }));
  const L = (mm: number) => fromMm(mm, lengthUnit);
  const M = (v: number) => Math.round(toMm(v, lengthUnit));
  const idp = mode === 'add' ? 'lc-cargo-form' : `lc-cargo-edit-${initial.id}`;

  const round = d.shape === 'cylinder' || d.shape === 'tyre';

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!d.sku.trim()) return setError('SKU code is required.');
    if (!(d.lengthMm > 0 && d.widthMm > 0 && d.heightMm > 0)) return setError('All dimensions must be greater than zero.');
    if (!(d.weightKg > 0)) return setError('Unit weight must be greater than zero.');
    if (!(Number.isInteger(d.quantity) && d.quantity >= 1)) return setError('Quantity must be a whole number ≥ 1.');
    setError(null);
    const item: CargoItemInput = {
      ...d,
      sku: d.sku.trim(),
      name: d.name.trim() || d.sku.trim(),
      widthMm: round ? d.lengthMm : d.widthMm,
      ...(d.shape === 'tyre' ? { tyrePattern: d.tyrePattern ?? 'auto', rimDiameterMm: d.rimDiameterMm ?? Math.round(d.lengthMm * 0.55) } : {}),
    };
    if (d.shape !== 'tyre') {
      delete item.tyrePattern;
      delete item.rimDiameterMm;
    }
    onSubmit(item);
  };

  return (
    <form onSubmit={submit} className="grid gap-2" aria-label={mode === 'add' ? 'Add cargo SKU' : `Edit ${initial.sku}`} noValidate>
      <div>
        <FieldLabel>Shape</FieldLabel>
        <Segmented
          ariaLabel="Cargo shape"
          stretch
          size="xs"
          value={d.shape}
          onChange={(shape) => set({ shape, ...SHAPE_DEFAULTS[shape] })}
          options={SHAPES.map((s) => ({ value: s.value, label: s.label, icon: s.icon, testId: `${mode}-shape-${s.value}` }))}
        />
      </div>
      <div className="grid grid-cols-[1fr_1.4fr_auto] items-end gap-2">
        <div>
          <FieldLabel htmlFor={`${idp}-sku`}>SKU</FieldLabel>
          <input
            id={`${idp}-sku`}
            data-testid={mode === 'add' ? 'cargo-sku-input' : undefined}
            value={d.sku}
            onChange={(e) => set({ sku: e.target.value })}
            className="lc-num h-8 w-full rounded-[4px] border border-[var(--lc-border)] bg-[var(--lc-bg-elevated)] px-2 text-base text-[var(--lc-ink-primary)] hover:border-[var(--lc-border-strong)] focus:border-[var(--lc-accent)] focus:outline-none sm:text-[13px]"
          />
        </div>
        <TextField label="Name" value={d.name} onChange={(name) => set({ name })} placeholder="Description" testId={mode === 'add' ? 'cargo-name-input' : undefined} />
        <label className="relative block h-8 w-8 cursor-pointer rounded-[4px] border border-[var(--lc-border-strong)]" title="SKU colour" style={{ backgroundColor: d.color }}>
          <span className="sr-only">SKU colour</span>
          <input type="color" value={d.color} onChange={(e) => set({ color: e.target.value })} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
        </label>
      </div>

      <div className="grid grid-cols-3 gap-2">
        <NumberField label={d.shape === 'tyre' ? 'Outer Ø' : round ? 'Diameter' : 'Length'} unit={lengthUnit} decimals={lengthDecimals} min={0} value={L(d.lengthMm)} onCommit={(v) => set({ lengthMm: M(v) })} testId={mode === 'add' ? 'cargo-length-input' : undefined} />
        {round ? (
          d.shape === 'tyre' ? (
            <NumberField label="Rim Ø" unit={lengthUnit} decimals={lengthDecimals} min={0} value={L(d.rimDiameterMm ?? d.lengthMm * 0.55)} onCommit={(v) => set({ rimDiameterMm: M(v) })} />
          ) : (
            <div aria-hidden />
          )
        ) : (
          <NumberField label="Width" unit={lengthUnit} decimals={lengthDecimals} min={0} value={L(d.widthMm)} onCommit={(v) => set({ widthMm: M(v) })} testId={mode === 'add' ? 'cargo-width-input' : undefined} />
        )}
        <NumberField label={d.shape === 'tyre' ? 'Tread W' : 'Height'} unit={lengthUnit} decimals={lengthDecimals} min={0} value={L(d.heightMm)} onCommit={(v) => set({ heightMm: M(v) })} testId={mode === 'add' ? 'cargo-height-input' : undefined} />
        <NumberField label="Unit wt" unit={weightUnit} decimals={2} min={0} value={fromKg(d.weightKg, weightUnit)} onCommit={(v) => set({ weightKg: Number(toKg(v, weightUnit).toFixed(3)) })} testId={mode === 'add' ? 'cargo-weight-input' : undefined} />
        <NumberField label="Qty" min={1} max={2500} step={1} value={d.quantity} onCommit={(v) => set({ quantity: Math.max(1, Math.round(v)) })} testId={mode === 'add' ? 'cargo-qty-input' : undefined} />
        <NumberField label="Stop #" min={1} max={20} step={1} value={d.stopNumber} onCommit={(v) => set({ stopNumber: Math.max(1, Math.round(v)) })} testId={mode === 'add' ? 'cargo-stop-input' : undefined} />
      </div>

      <button
        type="button"
        aria-expanded={showConstraints}
        onClick={() => setShowConstraints((s) => !s)}
        className="flex items-center gap-1 self-start text-[11px] font-medium uppercase tracking-wide text-[var(--lc-ink-secondary)] hover:text-[var(--lc-ink-primary)]"
      >
        <ChevronDown size={12} className={cx('transition-transform', !showConstraints && '-rotate-90')} aria-hidden />
        Constraints
      </button>
      {showConstraints ? (
        <div className="grid gap-1 border-l border-[var(--lc-border)] pl-2.5">
          <SelectField label="Orientation" value={d.orientation} onChange={(orientation) => set({ orientation })} options={ORIENTATIONS} />
          {d.shape === 'tyre' ? (
            <SelectField label="Tyre pattern" value={d.tyrePattern ?? 'auto'} onChange={(tyrePattern) => set({ tyrePattern })} options={TYRE_PATTERNS} testId={mode === 'add' ? 'cargo-tyre-pattern' : undefined} />
          ) : null}
          <Toggle label="Stackable" description="Other cargo may rest on top." checked={d.stackable && !d.fragile} disabled={d.fragile} onChange={(stackable) => set({ stackable, maxLoadOnTopKg: stackable ? d.maxLoadOnTopKg : 0 })} />
          <Toggle label="Fragile" description="Nothing may be placed on top." checked={d.fragile} onChange={(fragile) => set({ fragile, ...(fragile ? { stackable: false, maxLoadOnTopKg: 0 } : { stackable: true, maxLoadOnTopKg: null }) })} />
          {d.shape === 'box' ? (
            <Toggle label="Palletize" description="Pre-stack onto pallets when 2-stage palletization is on." checked={d.palletize ?? false} onChange={(palletize) => set({ palletize })} />
          ) : null}
          <div className="grid grid-cols-2 gap-2">
            <NumberField
              label="Max load on top"
              hint={d.maxLoadOnTopKg === null ? 'unlimited' : undefined}
              unit={weightUnit}
              min={0}
              disabled={d.fragile || !d.stackable}
              value={d.maxLoadOnTopKg === null ? Number.NaN : fromKg(d.maxLoadOnTopKg, weightUnit)}
              onCommit={(v) => set({ maxLoadOnTopKg: Math.round(toKg(v, weightUnit)) })}
            />
            <NumberField
              label="Max layers"
              hint={d.maxStackLayers === null ? 'no cap' : undefined}
              min={1}
              max={50}
              value={d.maxStackLayers ?? Number.NaN}
              onCommit={(v) => set({ maxStackLayers: Math.max(1, Math.round(v)) })}
            />
          </div>
        </div>
      ) : null}

      {error ? (
        <p role="alert" className="text-[11px] font-medium text-[var(--lc-danger)]">
          {error}
        </p>
      ) : null}
      <div className="flex gap-2">
        <Button type="submit" variant="primary" size="sm" testId={mode === 'add' ? 'add-cargo-btn' : `save-cargo-${initial.id}`} className="flex-1">
          {mode === 'add' ? (
            <>
              <Plus size={13} aria-hidden /> Add to load
            </>
          ) : (
            'Save changes'
          )}
        </Button>
        {onCancel ? (
          <Button variant="ghost" size="sm" onClick={onCancel}>
            Cancel
          </Button>
        ) : null}
      </div>
    </form>
  );
}

export function CargoPanel() {
  const { openModal } = useStudio();
  const items = usePlannerStore((s) => s.items);
  const options = usePlannerStore((s) => s.options);
  const license = usePlannerStore((s) => s.license);
  const unplaced = usePlannerStore((s) => s.packResult?.unplaced);
  const isPro = usePlannerStore(selectIsPro);
  const isDemoPreset = usePlannerStore((s) => s.activePresetId !== null);
  const saasMode = isSaasMonetizationEnabled();
  const { len, wt } = useUnits();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formKey, setFormKey] = useState(0);
  const [attemptedOverLimit, setAttemptedOverLimit] = useState(false);

  const entitlement = useMemo(() => usePlannerStore.getState().getEntitlement(), [items, options, license]);
  const showFreeBanner = saasMode && !isPro && (attemptedOverLimit || (!entitlement.allowed && !isDemoPreset));
  const totalQty = items.reduce((s, i) => s + i.quantity, 0);
  const totalKg = items.reduce((s, i) => s + i.quantity * i.weightKg, 0);
  const unplacedById = useMemo(() => {
    const m = new Map<string, number>();
    for (const u of unplaced ?? []) m.set(u.itemId, (m.get(u.itemId) ?? 0) + u.unplacedQty);
    return m;
  }, [unplaced]);

  const upsert = (item: CargoItemInput) => {
    if (saasMode && !isPro && wouldExceedFreeTier(items, item)) setAttemptedOverLimit(true);
    usePlannerStore.getState().upsertItem(item);
  };

  const setQty = (item: CargoItemInput, quantity: number) => {
    if (quantity < 1) return;
    upsert({ ...item, quantity });
  };

  return (
    <div>
      <Section title="Add Cargo" icon={<Plus size={12} aria-hidden />}>
        <CargoForm
          key={formKey}
          mode="add"
          initial={newDraft(items.length)}
          onSubmit={(draft) => {
            upsert({ ...draft, id: makeId(draft.sku) });
            setFormKey((k) => k + 1);
          }}
        />
        <div className="mt-2.5 grid grid-cols-2 gap-2">
          <Button variant="outline" size="sm" testId="bulk-import-btn" onClick={() => openModal('bulk')}>
            <FileSpreadsheet size={13} aria-hidden /> Bulk Import
          </Button>
          <a
            href="/sample-manifest.csv"
            download="loadcraft-sample-manifest.csv"
            data-testid="download-sample-csv"
            className="inline-flex h-7 items-center justify-center gap-1.5 rounded-[4px] border border-[var(--lc-border)] bg-[var(--lc-bg-elevated)] text-xs font-medium text-[var(--lc-ink-secondary)] hover:border-[var(--lc-border-strong)] hover:text-[var(--lc-ink-primary)]"
          >
            <Download size={13} aria-hidden /> Sample CSV
          </a>
        </div>
      </Section>

      {showFreeBanner ? (
        <div className="px-3 pt-3">
          <Notice
            tone="warn"
            testId="free-tier-banner"
            icon={<Crown size={13} aria-hidden />}
            action={
              <Button size="xs" variant="secondary" onClick={() => openModal('upgrade')} testId="free-tier-unlock-btn">
                Unlock
              </Button>
            }
          >
            {FREE_TIER_BANNER_COPY}
            <span className="mt-0.5 block opacity-80">
              You can keep previewing — currently {entitlement.skuCount} SKUs / {entitlement.totalItems} items.
            </span>
          </Notice>
        </div>
      ) : null}

      <Section
        title={`Manifest · ${items.length} SKU${items.length === 1 ? '' : 's'}`}
        actions={
          items.length > 0 ? (
            <button
              type="button"
              data-testid="clear-cargo-btn"
              onClick={() => {
                if (window.confirm('Remove all cargo from this plan? You can undo with Ctrl+Z.')) usePlannerStore.getState().clearItems();
              }}
              className="text-[11px] text-[var(--lc-ink-muted)] hover:text-[var(--lc-danger)]"
            >
              Clear all
            </button>
          ) : null
        }
      >
        <p className="lc-num mb-2 text-[11px] text-[var(--lc-ink-secondary)]">
          {totalQty.toLocaleString('en-US')} units · {wt(totalKg)}
        </p>
        {items.length === 0 ? (
          <div className="rounded-[4px] border border-dashed border-[var(--lc-border-strong)] px-3 py-6 text-center text-xs text-[var(--lc-ink-muted)]">
            No cargo yet. Add a SKU above or paste rows from Excel with <span className="font-medium text-[var(--lc-ink-primary)]">Bulk Import</span>.
          </div>
        ) : (
          <ul className="grid gap-1.5" aria-label="Cargo SKUs">
            {items.map((item) => {
              const missing = unplacedById.get(item.id) ?? 0;
              const round = item.shape === 'cylinder' || item.shape === 'tyre';
              return (
                <li key={item.id} data-testid={`sku-card-${item.id}`} className="overflow-hidden rounded-[4px] border border-[var(--lc-border)] bg-[var(--lc-bg-elevated)]">
                  <div className="flex items-stretch">
                    <span aria-hidden className="w-1.5 shrink-0" style={{ backgroundColor: item.color }} />
                    <div className="min-w-0 flex-1 px-2 py-1.5">
                      <div className="flex items-center gap-1.5">
                        <span className="lc-num truncate text-xs font-semibold text-[var(--lc-ink-primary)]">{item.sku}</span>
                        <span className="truncate text-[11px] text-[var(--lc-ink-secondary)]">{item.name !== item.sku ? item.name : ''}</span>
                      </div>
                      <div className="lc-num mt-0.5 text-[10.5px] text-[var(--lc-ink-muted)]">
                        {round ? `Ø${len(item.lengthMm)} × ${len(item.heightMm)}` : `${len(item.lengthMm)} × ${len(item.widthMm)} × ${len(item.heightMm)}`} · {wt(item.weightKg)}
                      </div>
                      <div className="mt-1 flex flex-wrap gap-1">
                        <Badge>Stop {item.stopNumber}</Badge>
                        {item.shape !== 'box' ? <Badge>{item.shape}</Badge> : null}
                        {item.fragile ? <Badge tone="danger">Fragile</Badge> : !item.stackable ? <Badge tone="warn">No stack</Badge> : null}
                        {item.orientation !== 'any' ? <Badge>{item.orientation === 'flat_only' ? 'Flat' : 'Upright'}</Badge> : null}
                        {item.shape === 'tyre' && item.tyrePattern && item.tyrePattern !== 'auto' ? <Badge tone="accent">{item.tyrePattern.replace('_', '-')}</Badge> : null}
                        {missing > 0 ? (
                          <Badge tone="danger">
                            <TriangleExclamationPoint size={10} aria-hidden /> {missing} unplaced
                          </Badge>
                        ) : null}
                      </div>
                    </div>
                    <div className="flex shrink-0 flex-col items-end justify-between gap-1 px-1.5 py-1.5">
                      <div className="flex items-center rounded-[4px] border border-[var(--lc-border)] bg-[var(--lc-bg-panel)]">
                        <button type="button" aria-label={`Decrease ${item.sku} quantity`} data-testid={`qty-minus-${item.id}`} disabled={item.quantity <= 1} onClick={() => setQty(item, item.quantity - 1)} className="flex h-6 w-6 items-center justify-center text-[var(--lc-ink-secondary)] hover:bg-[var(--lc-bg-subtle)] hover:text-[var(--lc-ink-primary)] disabled:opacity-30">
                          <Minus size={11} aria-hidden />
                        </button>
                        <span className="lc-num min-w-8 border-x border-[var(--lc-border)] px-1 text-center text-xs text-[var(--lc-ink-primary)]" aria-label={`${item.quantity} units`}>
                          {item.quantity}
                        </span>
                        <button type="button" aria-label={`Increase ${item.sku} quantity`} data-testid={`qty-plus-${item.id}`} onClick={() => setQty(item, item.quantity + 1)} className="flex h-6 w-6 items-center justify-center text-[var(--lc-ink-secondary)] hover:bg-[var(--lc-bg-subtle)] hover:text-[var(--lc-ink-primary)]">
                          <Plus size={11} aria-hidden />
                        </button>
                      </div>
                      <div className="flex items-center">
                        <button type="button" aria-label={`Edit ${item.sku}`} aria-expanded={editingId === item.id} data-testid={`edit-sku-${item.id}`} onClick={() => setEditingId(editingId === item.id ? null : item.id)} className="flex h-6 w-6 items-center justify-center text-[var(--lc-ink-muted)] hover:text-[var(--lc-accent-ink)]">
                          <Pencil size={12} aria-hidden />
                        </button>
                        <button type="button" aria-label={`Remove ${item.sku}`} data-testid={`remove-sku-${item.id}`} onClick={() => usePlannerStore.getState().removeItem(item.id)} className="flex h-6 w-6 items-center justify-center text-[var(--lc-ink-muted)] hover:text-[var(--lc-danger)]">
                          <Trash size={12} aria-hidden />
                        </button>
                      </div>
                    </div>
                  </div>
                  {editingId === item.id ? (
                    <div className="border-t border-[var(--lc-border)] bg-[var(--lc-bg-panel)] p-2">
                      <CargoForm
                        mode="edit"
                        initial={item}
                        onSubmit={(next) => {
                          upsert({ ...next, id: item.id });
                          setEditingId(null);
                        }}
                        onCancel={() => setEditingId(null)}
                      />
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </Section>
    </div>
  );
}

import { VEHICLE_CATALOG, fromMm, toKg, toMm, fromKg, type ContainerSpec, type ObstacleZone, type PackOptions, type VehicleRegion } from '@loadcraft/engine';
import { Check, Layers, Plus, Ruler, Trash, Truck } from 'lucide-react';
import { useMemo, useState } from 'react';
import { usePlannerStore } from '../store/usePlannerStore';
import { useUnits } from './studioContext';
import { Badge, NumberField, Section, Segmented, TextField, Toggle, cx } from './ui';

type RegionFilter = Exclude<VehicleRegion, 'custom'> | 'custom';

const REGION_PILLS: ReadonlyArray<{ value: RegionFilter; label: string }> = [
  { value: 'global_iso', label: 'Global ISO' },
  { value: 'india_truck', label: 'India Trucks' },
  { value: 'na_eu_trailer', label: 'NA / EU' },
  { value: 'custom', label: 'Custom' },
];

const PALLET_PRESETS: ReadonlyArray<{ value: NonNullable<PackOptions['palletPresetId']>; label: string; title: string }> = [
  { value: 'eur_1200x800', label: 'EUR', title: 'EUR pallet 1200 × 800 mm' },
  { value: 'us_1219x1016', label: 'US', title: 'US GMA pallet 1219 × 1016 mm' },
  { value: 'india_1200x1000', label: 'India', title: 'India pallet 1200 × 1000 mm' },
];

function vehicleAxleTag(v: ContainerSpec): string {
  if (v.region === 'global_iso') return v.id.includes('reefer') ? 'ISO Reefer' : 'ISO Box';
  if (v.id === 'eu-136m-mega') return 'Tridem Semi';
  if (v.id === 'na-53ft-dry') return 'Tandem Semi';
  if (v.id.includes('-mxl')) return '6×2 Multi-Axle';
  if (v.lengthMm <= 2600) return '4×2 Light';
  return '4×2 Dual';
}

export function VehiclePanel() {
  const container = usePlannerStore((s) => s.container);
  const options = usePlannerStore((s) => s.options);
  const mountIsoOnTrailer = usePlannerStore((s) => s.mountIsoOnTrailer);
  const { lengthUnit, weightUnit, lengthDecimals, len, wt } = useUnits();
  const [region, setRegion] = useState<RegionFilter>(container.region);

  const vehicles = useMemo(() => VEHICLE_CATALOG.filter((v) => v.region === region), [region]);
  const update = usePlannerStore.getState().updateContainer;

  const L = (mm: number) => fromMm(mm, lengthUnit);
  const commitL = (key: 'lengthMm' | 'widthMm' | 'heightMm' | 'doorWidthMm' | 'doorHeightMm' | 'chimneyGapMm' | 'wallMarginMm') => (v: number) =>
    update({ [key]: Math.round(toMm(v, lengthUnit)) });

  const addObstacle = () => {
    const id = `obs-${Date.now().toString(36)}`;
    const obstacle: ObstacleZone = {
      id,
      label: `Obstacle ${container.obstacles.length + 1}`,
      x: 0,
      y: 0,
      z: 0,
      dx: Math.min(600, container.lengthMm),
      dy: Math.min(400, container.heightMm),
      dz: Math.min(container.widthMm, 600),
    };
    update({ obstacles: [...container.obstacles, obstacle] });
  };

  const patchObstacle = (id: string, patch: Partial<ObstacleZone>) => {
    update({ obstacles: container.obstacles.map((o) => (o.id === id ? { ...o, ...patch } : o)) });
  };

  const usableCbm = ((container.lengthMm * container.widthMm * Math.max(0, container.heightMm - container.chimneyGapMm)) / 1e9).toFixed(2);

  return (
    <div>
      <Section title="Vehicle & 3D Chassis" icon={<Truck size={12} aria-hidden />}>
        <Segmented ariaLabel="Vehicle region" stretch size="xs" value={region} onChange={setRegion} options={REGION_PILLS.map((p) => ({ ...p, testId: `region-${p.value}` }))} />
        {container.region === 'global_iso' ? (
          <div className="mt-2.5 border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2.5 py-1.5">
            <Toggle
              label="Mount ISO container on semi-trailer"
              description="Attaches a 3D European tractor cab & skeletal trailer bogie beneath the container."
              checked={mountIsoOnTrailer}
              onChange={(mounted) => usePlannerStore.getState().setMountIsoOnTrailer(mounted)}
              testId="panel-iso-trailer-toggle"
            />
          </div>
        ) : null}
        {region === 'custom' ? (
          <p className="mt-2 text-[11.5px] leading-snug text-[var(--ink-secondary)]">
            Start from any catalog vehicle below, then edit its dimensions, payload, doors and chimney gap — the plan repacks instantly.
          </p>
        ) : null}
        <ul className="mt-2.5 grid gap-1.5" aria-label="Vehicles">
          {(region === 'custom' ? VEHICLE_CATALOG : vehicles).map((v) => {
            const active = v.id === container.id;
            return (
              <li key={v.id}>
                <button
                  type="button"
                  data-testid={`vehicle-option-${v.id}`}
                  aria-pressed={active}
                  onClick={() => usePlannerStore.getState().applyVehicle(v.id)}
                  className={cx(
                    'flex w-full items-center justify-between gap-2 border px-2.5 py-2 text-left transition-colors',
                    active
                      ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)]'
                      : 'border-[var(--border-subtle)] bg-[var(--surface-card)] hover:border-[var(--border-strong)]',
                  )}
                >
                  <span className="min-w-0">
                    <span className="flex items-center gap-1.5">
                      <span className="truncate text-xs font-semibold text-[var(--ink-primary)]">{v.shortName}</span>
                      <Badge tone={active ? 'accent' : 'neutral'} className="h-4 px-1 text-[9.5px]">
                        {vehicleAxleTag(v)}
                      </Badge>
                    </span>
                    <span className="lc-num mt-0.5 block text-[10.5px] text-[var(--ink-secondary)]">
                      {len(v.lengthMm)} × {len(v.widthMm)} × {len(v.heightMm)}
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-1.5">
                    <span className="lc-num text-[11px] font-medium text-[var(--ink-primary)]">{wt(v.maxPayloadKg)}</span>
                    {active ? <Check size={14} className="text-[var(--accent-primary)]" aria-label="Selected" /> : null}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </Section>

      <Section
        title="Internal Spec"
        icon={<Ruler size={12} aria-hidden />}
        actions={<span className="lc-num text-[11px] font-medium text-[var(--ink-secondary)]">{usableCbm} m³ usable</span>}
      >
        <TextField label="Name" value={container.name} onChange={(name) => update({ name, region: 'custom' })} className="mb-2" testId="vehicle-name-input" />
        <div className="grid grid-cols-3 gap-2">
          <NumberField label="Length" unit={lengthUnit} decimals={lengthDecimals} min={L(500)} value={L(container.lengthMm)} onCommit={commitL('lengthMm')} testId="vehicle-length-input" />
          <NumberField label="Width" unit={lengthUnit} decimals={lengthDecimals} min={L(500)} value={L(container.widthMm)} onCommit={commitL('widthMm')} testId="vehicle-width-input" />
          <NumberField label="Height" unit={lengthUnit} decimals={lengthDecimals} min={L(500)} value={L(container.heightMm)} onCommit={commitL('heightMm')} testId="vehicle-height-input" />
          <NumberField label="Door W" unit={lengthUnit} decimals={lengthDecimals} min={0} max={L(container.widthMm)} value={L(container.doorWidthMm)} onCommit={commitL('doorWidthMm')} testId="vehicle-door-width-input" />
          <NumberField label="Door H" unit={lengthUnit} decimals={lengthDecimals} min={0} max={L(container.heightMm)} value={L(container.doorHeightMm)} onCommit={commitL('doorHeightMm')} testId="vehicle-door-height-input" />
          <NumberField
            label="Chimney"
            hint="gap"
            unit={lengthUnit}
            decimals={lengthDecimals}
            min={0}
            max={L(container.heightMm / 2)}
            value={L(container.chimneyGapMm)}
            onCommit={commitL('chimneyGapMm')}
            testId="chimney-gap-input"
          />
          <NumberField
            label="Payload"
            unit={weightUnit}
            min={1}
            value={fromKg(container.maxPayloadKg, weightUnit)}
            onCommit={(v) => update({ maxPayloadKg: Math.round(toKg(v, weightUnit)) })}
            testId="vehicle-payload-input"
            className="col-span-2"
          />
          <NumberField label="Wall margin" unit={lengthUnit} decimals={lengthDecimals} min={0} value={L(container.wallMarginMm)} onCommit={commitL('wallMarginMm')} testId="wall-margin-input" />
        </div>
        <p className="mt-2 text-[11px] leading-snug text-[var(--ink-secondary)]">
          Chimney gap reserves ceiling clearance for airflow / tyre chimneys. Shown as an amber plane in 3D.
        </p>
      </Section>

      <Section
        title="Obstacles"
        actions={
          <button
            type="button"
            data-testid="add-obstacle-btn"
            onClick={addObstacle}
            className="inline-flex h-7 items-center gap-1 border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2 text-[11px] font-medium text-[var(--ink-primary)] hover:border-[var(--border-strong)]"
          >
            <Plus size={12} aria-hidden /> Add
          </button>
        }
      >
        {container.obstacles.length === 0 ? (
          <p className="text-[11.5px] text-[var(--ink-secondary)]">None. Add wheel arches, reefer units or fixed racks the packer must avoid.</p>
        ) : (
          <ul className="grid gap-2">
            {container.obstacles.map((o) => (
              <li key={o.id} className="border border-[var(--border-subtle)] bg-[var(--surface-card)] p-2.5">
                <div className="mb-1.5 flex items-center gap-2">
                  <input
                    aria-label="Obstacle label"
                    value={o.label}
                    onChange={(e) => patchObstacle(o.id, { label: e.target.value })}
                    className="h-7 min-w-0 flex-1 border border-transparent bg-transparent px-1 text-xs font-medium text-[var(--ink-primary)] hover:border-[var(--border-subtle)] focus:border-[var(--accent-primary)] focus:outline-none"
                  />
                  <button
                    type="button"
                    aria-label={`Remove ${o.label}`}
                    data-testid={`remove-obstacle-${o.id}`}
                    onClick={() => update({ obstacles: container.obstacles.filter((x) => x.id !== o.id) })}
                    className="inline-flex h-7 w-7 items-center justify-center text-[var(--ink-muted)] hover:text-[var(--status-danger)]"
                  >
                    <Trash size={13} aria-hidden />
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['x', 'y', 'z', 'dx', 'dy', 'dz'] as const).map((k) => (
                    <NumberField
                      key={k}
                      label={k.toUpperCase()}
                      unit={lengthUnit}
                      decimals={lengthDecimals}
                      min={0}
                      value={L(o[k])}
                      onCommit={(v) => patchObstacle(o.id, { [k]: Math.round(toMm(v, lengthUnit)) })}
                    />
                  ))}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title="2-Stage Palletization" icon={<Layers size={12} aria-hidden />}>
        <Toggle
          label="Pack cartons onto pallets first"
          description="Cartons flagged “palletize” are stacked onto pallets, then pallets are loaded into the vehicle."
          checked={options.palletizeEnabled}
          onChange={(palletizeEnabled) =>
            usePlannerStore.getState().setOptions({ palletizeEnabled, palletPresetId: options.palletPresetId ?? 'eur_1200x800' })
          }
          testId="palletize-toggle"
        />
        {options.palletizeEnabled ? (
          <div className="mt-2 grid gap-2">
            <Segmented
              ariaLabel="Pallet standard"
              stretch
              size="xs"
              value={options.palletPresetId ?? 'eur_1200x800'}
              onChange={(palletPresetId) => usePlannerStore.getState().setOptions({ palletPresetId })}
              options={PALLET_PRESETS.map((p) => ({ ...p, testId: `pallet-preset-${p.value}` }))}
            />
            <div className="grid grid-cols-2 gap-2">
              <NumberField
                label="Max pallet H"
                unit={lengthUnit}
                decimals={lengthDecimals}
                min={L(300)}
                value={L(options.palletMaxHeightMm ?? 1600)}
                onCommit={(v) => usePlannerStore.getState().setOptions({ palletMaxHeightMm: Math.round(toMm(v, lengthUnit)) })}
              />
              <NumberField
                label="Max pallet wt"
                unit={weightUnit}
                min={1}
                value={fromKg(options.palletMaxWeightKg ?? 1000, weightUnit)}
                onCommit={(v) => usePlannerStore.getState().setOptions({ palletMaxWeightKg: Math.round(toKg(v, weightUnit)) })}
              />
            </div>
          </div>
        ) : null}
      </Section>
    </div>
  );
}

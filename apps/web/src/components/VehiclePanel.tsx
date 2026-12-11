import { VEHICLE_CATALOG, fromMm, toKg, toMm, fromKg, type ObstacleZone, type PackOptions, type VehicleRegion } from '@loadcraft/engine';
import { Check, Layers, Plus, Ruler, Trash, Truck } from 'lucide-react';
import { useMemo, useState } from 'react';
import { usePlannerStore } from '../store/usePlannerStore';
import { useUnits } from './studioContext';
import { NumberField, Section, Segmented, TextField, Toggle, cx } from './ui';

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

export function VehiclePanel() {
  const container = usePlannerStore((s) => s.container);
  const options = usePlannerStore((s) => s.options);
  const { lengthUnit, weightUnit, lengthDecimals, len, wt } = useUnits();
  const [region, setRegion] = useState<RegionFilter>(container.region);

  const vehicles = useMemo(() => VEHICLE_CATALOG.filter((v) => v.region === region), [region]);
  const update = usePlannerStore.getState().updateContainer;

  // Display-unit adapters for spec inputs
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
      <Section title="Vehicle" icon={<Truck size={12} aria-hidden />}>
        <Segmented ariaLabel="Vehicle region" stretch size="xs" value={region} onChange={setRegion} options={REGION_PILLS.map((p) => ({ ...p, testId: `region-${p.value}` }))} />
        {region === 'custom' ? (
          <p className="mt-2 text-[11px] leading-snug text-zinc-500">
            Start from any catalog vehicle below, then edit its dimensions, payload, doors and chimney gap — the plan repacks instantly.
          </p>
        ) : null}
        <ul className="mt-2 grid gap-1" aria-label="Vehicles">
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
                    'flex w-full items-center justify-between gap-2 border px-2 py-1.5 text-left transition-colors',
                    active ? 'border-cyan-500/70 bg-cyan-950/40' : 'border-zinc-800 bg-zinc-900 hover:border-zinc-600',
                  )}
                >
                  <span className="min-w-0">
                    <span className="block truncate text-xs font-medium text-zinc-100">{v.shortName}</span>
                    <span className="lc-num block text-[10.5px] text-zinc-500">
                      {len(v.lengthMm)} × {len(v.widthMm)} × {len(v.heightMm)}
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-1.5">
                    <span className="lc-num text-[10.5px] text-zinc-400">{wt(v.maxPayloadKg)}</span>
                    {active ? <Check size={13} className="text-cyan-300" aria-label="Selected" /> : null}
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
        actions={<span className="lc-num text-[11px] text-zinc-400">{usableCbm} m³ usable</span>}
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
        <p className="mt-2 text-[11px] leading-snug text-zinc-500">
          Chimney gap reserves ceiling clearance for airflow / tyre chimneys. Shown as an amber plane in 3D.
        </p>
      </Section>

      <Section
        title="Obstacles"
        actions={
          <button type="button" data-testid="add-obstacle-btn" onClick={addObstacle} className="inline-flex h-6 items-center gap-1 border border-zinc-700 px-1.5 text-[11px] text-zinc-300 hover:border-zinc-500 hover:text-white">
            <Plus size={12} aria-hidden /> Add
          </button>
        }
      >
        {container.obstacles.length === 0 ? (
          <p className="text-[11px] text-zinc-500">None. Add wheel arches, reefer units or fixed racks the packer must avoid.</p>
        ) : (
          <ul className="grid gap-2">
            {container.obstacles.map((o) => (
              <li key={o.id} className="border border-zinc-800 bg-zinc-950/60 p-2">
                <div className="mb-1.5 flex items-center gap-2">
                  <input
                    aria-label="Obstacle label"
                    value={o.label}
                    onChange={(e) => patchObstacle(o.id, { label: e.target.value })}
                    className="h-6 min-w-0 flex-1 border border-transparent bg-transparent px-1 text-xs text-zinc-200 hover:border-zinc-700 focus:border-cyan-400 focus:outline-none"
                  />
                  <button
                    type="button"
                    aria-label={`Remove ${o.label}`}
                    data-testid={`remove-obstacle-${o.id}`}
                    onClick={() => update({ obstacles: container.obstacles.filter((x) => x.id !== o.id) })}
                    className="inline-flex h-6 w-6 items-center justify-center text-zinc-500 hover:text-red-300"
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

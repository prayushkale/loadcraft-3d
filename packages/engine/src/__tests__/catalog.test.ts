import { expect, test } from 'vitest';
import { getContainerById, VEHICLE_CATALOG } from '../catalog';
import { DEMO_PRESETS } from '../presets';

test('all 19 vehicles have valid dimensions, doors, and positive wheelbases', () => {
  expect(VEHICLE_CATALOG).toHaveLength(19);
  expect(new Set(VEHICLE_CATALOG.map((vehicle) => vehicle.id)).size).toBe(19);
  for (const vehicle of VEHICLE_CATALOG) {
    expect(vehicle.doorWidthMm).toBeGreaterThan(0);
    expect(vehicle.doorHeightMm).toBeGreaterThan(0);
    expect(vehicle.doorWidthMm).toBeLessThanOrEqual(vehicle.widthMm);
    expect(vehicle.doorHeightMm).toBeLessThanOrEqual(vehicle.heightMm);
    expect(vehicle.axleSpec.rearAxleXMm).toBeGreaterThan(vehicle.axleSpec.frontAxleXMm);
    expect(vehicle.axleSpec.rearAxleXMm).toBeLessThanOrEqual(vehicle.lengthMm);
    expect(vehicle.maxPayloadKg).toBeGreaterThan(0);
    expect(vehicle.axleSpec.tareCogXMm).toBe(Math.round(vehicle.lengthMm * 0.48));
    expect(vehicle.wallMarginMm).toBe(0);
    expect(vehicle.obstacles).toEqual([]);
    expect(vehicle.chimneyGapMm).toBe(vehicle.id.endsWith('-reefer') ? 100 : 0);
  }
  expect(getContainerById('iso-40ft-hc')?.heightMm).toBe(2698);
  expect(getContainerById('in-32ft-sxl')?.maxPayloadKg).toBe(7500);
  expect(getContainerById('in-32ft-mxl')?.maxPayloadKg).toBe(16000);
  expect(getContainerById('unknown')).toBeUndefined();
});

test('all six demos reference catalog vehicles and contain valid cargo', () => {
  expect(DEMO_PRESETS.map((preset) => preset.id)).toEqual([
    'export-40hc-mixed',
    'bridgestone-tyres-32mxl',
    'india-fmcg-multistop-17ft',
    'drums-pallets-20gp',
    'india-overweight-32sxl',
    'multi-container-export',
  ]);

  for (const preset of DEMO_PRESETS) {
    expect(getContainerById(preset.containerId)).toBeDefined();
    expect(preset.items.length).toBeGreaterThan(0);
    expect(new Set(preset.items.map((item) => item.id)).size).toBe(preset.items.length);
    expect(new Set(preset.items.map((item) => item.color)).size).toBe(preset.items.length);
    for (const item of preset.items) {
      expect(Number.isInteger(item.quantity)).toBe(true);
      expect(item.quantity).toBeGreaterThanOrEqual(1);
      if (item.fragile) {
        expect(item.stackable).toBe(false);
        expect(item.maxLoadOnTopKg).toBe(0);
      }
    }
  }
});

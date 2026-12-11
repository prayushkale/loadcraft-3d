import { expect, test } from 'vitest';
import { formatLength, formatWeight, fromKg, fromMm, toKg, toMm } from '../units';

test('converts mm/cm/m/in/ft round-trip within 0.01 mm', () => {
  expect(toMm(12, 'in')).toBeCloseTo(304.8, 2);
  expect(toMm(1, 'ft')).toBeCloseTo(304.8, 2);
  expect(fromMm(2540, 'in')).toBeCloseTo(100, 2);
  expect(toMm(42, 'mm')).toBe(42);
  expect(toMm(42, 'cm')).toBe(420);
  expect(toMm(4.2, 'm')).toBe(4200);

  for (const unit of ['mm', 'cm', 'm', 'in', 'ft'] as const) {
    expect(toMm(fromMm(1234.56, unit), unit)).toBeCloseTo(1234.56, 2);
  }
});

test('converts kilograms and pounds using the international pound', () => {
  expect(toKg(100, 'lb')).toBeCloseTo(45.3592, 3);
  expect(fromKg(1000, 'lb')).toBeCloseTo(2204.62, 1);
  expect(toKg(17.25, 'kg')).toBe(17.25);
  expect(fromKg(17.25, 'kg')).toBe(17.25);
});

test('formats converted values with their unit suffix', () => {
  expect(formatLength(2540, 'in')).toBe('100 in');
  expect(formatLength(1234, 'm')).toBe('1.234 m');
  expect(formatWeight(1000, 'lb')).toBe('2,204.62 lb');
});

// Run with:  node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildVehicle, runAllTests, summarize, findRecordCars, allDesigns } from '../js/physics.js';
import { DEFAULT_DESIGN } from '../js/data.js';
import { DRIVE, cycleStats } from '../js/cycles.js';

const run = (changes) => summarize(runAllTests({ ...DEFAULT_DESIGN, ...changes }));
const base = run({});

test('default design gives realistic numbers', () => {
  assert.ok(base.accel > 4 && base.accel < 12, `0-100 ${base.accel}`);
  assert.ok(base.kwhPerKm > 0.10 && base.kwhPerKm < 0.20, `kWh/km ${base.kwhPerKm}`);
  assert.ok(base.range > 250 && base.range < 600, `range ${base.range}`);
  assert.ok(base.keptUp);
});

test('energy test drive is a sensible length and speed', () => {
  const s = cycleStats(DRIVE);
  assert.ok(s.km > 25 && s.km < 35, `km ${s.km}`);
  assert.ok(s.avgKmh > 35 && s.avgKmh < 60, `avg ${s.avgKmh}`);
});

test('heavier body is slower and uses more energy', () => {
  const heavy = run({ chassis: 'pickup' });
  assert.ok(heavy.accel > base.accel);
  assert.ok(heavy.kwhPerKm > base.kwhPerKm);
});

test('2 motors (AWD) speed up faster than 1 motor', () => {
  const fwd = run({ motor: 'large', battery: 80, drive: 'fwd' });
  const awd = run({ motor: 'large', battery: 80, drive: 'awd' });
  assert.ok(awd.accel < fwd.accel);
  assert.ok(awd.cost > fwd.cost);
});

test('bigger battery goes farther, but cost grows faster past 80 kWh', () => {
  const ranges = [40, 60, 80, 100].map((b) => run({ chassis: 'suv', battery: b }).range);
  for (let i = 1; i < ranges.length; i++) assert.ok(ranges[i] > ranges[i - 1]);
  const c = (b) => buildVehicle({ ...DEFAULT_DESIGN, chassis: 'suv', battery: b }).cost.battery;
  assert.ok(c(100) - c(90) > c(70) - c(60));
});

test('small battery limits big motors', () => {
  const car = buildVehicle({ ...DEFAULT_DESIGN, motor: 'large', drive: 'awd', battery: 30 });
  assert.ok(car.packKw < car.motorKw);
  const weak = run({ motor: 'large', drive: 'awd', battery: 30 });
  const strong = run({ motor: 'large', drive: 'awd', battery: 80 });
  assert.ok(strong.accel < weak.accel);
});

test('battery is clamped to what the chassis can hold', () => {
  const car = buildVehicle({ ...DEFAULT_DESIGN, chassis: 'sedan', battery: 130 });
  assert.equal(car.kwh, 80);
});

test('record cars are the true best (fully min/maxed) and all different', () => {
  const rec = findRecordCars();
  const all = allDesigns().map((d) => summarize(runAllTests(d))).filter((s) => s.keptUp);
  assert.equal(rec.fastest.summary.accel, Math.min(...all.map((s) => s.accel)));
  assert.equal(rec.efficient.summary.kwhPerKm, Math.min(...all.map((s) => s.kwhPerKm)));
  assert.equal(rec.range.summary.range, Math.max(...all.map((s) => s.range)));
  assert.equal(rec.cheapest.summary.cost, Math.min(...all.map((s) => s.cost)));
  const keys = Object.values(rec).map((r) => JSON.stringify(r.design));
  assert.equal(new Set(keys).size, 4, 'each record car should be a different design');
});

// Run with:  node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildVehicle, runAllTests, summarize, findRecordCars, allDesigns, fixDesign, seatRows, physicsKey,
} from '../js/physics.js';
import { DEFAULT_DESIGN, BODIES, TOW_LEVELS } from '../js/data.js';
import { DRIVE, CITY_END, cycleStats } from '../js/cycles.js';
import { cabinLayout } from '../js/layout.js';
import { RECORD_DESIGNS } from '../js/records.js';
import { METRICS, CHALLENGES, BONUS, challengeTargets, starsFor, checkTargets, clampTargets, defaultTargets } from '../js/goals.js';

const run = (changes) => summarize(runAllTests({ ...DEFAULT_DESIGN, ...changes }));
const base = run({});
const body = (id) => BODIES.find((b) => b.id === id);

test('default design gives realistic numbers', () => {
  assert.ok(base.accel > 4 && base.accel < 12, `0-100 ${base.accel}`);
  assert.ok(base.topSpeed >= 150 && base.topSpeed <= 250, `top ${base.topSpeed}`);
  assert.ok(base.kwhPerKm > 0.10 && base.kwhPerKm < 0.20, `kWh/km ${base.kwhPerKm}`);
  assert.ok(base.range > 250 && base.range < 600, `range ${base.range}`);
  assert.ok(base.tow >= 0, 'default car can climb the towing hill');
  assert.ok(base.keptUp);
});

test('energy test drive: town at 60 km/h or less, highway at 100 or less', () => {
  const s = cycleStats(DRIVE);
  assert.ok(s.km > 25 && s.km < 35, `km ${s.km}`);
  assert.ok(s.avgKmh > 35 && s.avgKmh < 60, `avg ${s.avgKmh}`);
  assert.ok(Math.max(...DRIVE.slice(0, CITY_END + 1)) * 3.6 <= 60 + 1e-9, 'town part over 60');
  assert.ok(Math.max(...DRIVE) * 3.6 <= 100 + 1e-9, 'highway part over 100');
});

test('heavier body is slower and uses more energy', () => {
  const heavy = run({ body: 'pickup', seats: 5 });
  assert.ok(heavy.accel > base.accel);
  assert.ok(heavy.kwhPerKm > base.kwhPerKm);
});

test('2 motors (AWD) speed up faster than 1 motor and cost more', () => {
  const fwd = run({ motor: 'large', battery: 80, drive: 'fwd' });
  const awd = run({ motor: 'large', battery: 80, drive: 'awd' });
  assert.ok(awd.accel < fwd.accel);
  assert.ok(awd.cost > fwd.cost);
});

test('bigger battery goes farther, but cost grows faster past 100 kWh', () => {
  const ranges = [40, 60, 80, 100, 120].map((b) => run({ body: 'fullsuv', seats: 2, battery: b }).range);
  for (let i = 1; i < ranges.length; i++) assert.ok(ranges[i] > ranges[i - 1]);
  const c = (b) => buildVehicle({ ...DEFAULT_DESIGN, body: 'van', seats: 2, battery: b }).cost.battery;
  assert.ok(c(160) - c(150) > c(70) - c(60));
});

test('small battery limits big motors', () => {
  const car = buildVehicle({ ...DEFAULT_DESIGN, motor: 'large', drive: 'awd', battery: 30 });
  assert.ok(car.packKw < car.motorKw);
  const weak = run({ motor: 'large', drive: 'awd', battery: 30 });
  const strong = run({ motor: 'large', drive: 'awd', battery: 80 });
  assert.ok(strong.accel < weak.accel);
});

test('shape: sporty has less drag than boxy, uses less energy, costs more', () => {
  const sporty = buildVehicle({ ...DEFAULT_DESIGN, shape: 'sporty' });
  const boxy = buildVehicle({ ...DEFAULT_DESIGN, shape: 'boxy' });
  assert.ok(sporty.dragNum < boxy.dragNum);
  assert.ok(sporty.totalCost > boxy.totalCost);
  assert.ok(run({ shape: 'sporty' }).kwhPerKm < run({ shape: 'boxy' }).kwhPerKm);
  for (const b of BODIES) for (const s of ['curvy', 'boxy', 'sporty']) {
    const d = buildVehicle({ ...DEFAULT_DESIGN, body: b.id, shape: s }).dragNum;
    assert.ok(d >= 1 && d <= 10, `${b.id} ${s} drag ${d}`);
  }
});

test('seats: more seats add mass and cost; an extra row cuts suitcases and battery', () => {
  const two = buildVehicle({ ...DEFAULT_DESIGN, body: 'van', seats: 2 });
  const five = buildVehicle({ ...DEFAULT_DESIGN, body: 'van', seats: 5 });
  const eight = buildVehicle({ ...DEFAULT_DESIGN, body: 'van', seats: 8 });
  assert.ok(five.totalMass > two.totalMass && five.totalCost > two.totalCost);
  assert.ok(two.suitcases > five.suitcases && five.suitcases > eight.suitcases);
  assert.ok(two.maxBattery > five.maxBattery && five.maxBattery > eight.maxBattery);
  assert.deepEqual(seatRows(body('van'), 6), [2, 2, 2]);
  assert.deepEqual(seatRows(body('van'), 7), [2, 3, 2]);
  const coupe2 = buildVehicle({ ...DEFAULT_DESIGN, body: 'coupe', seats: 2 });
  const coupe4 = buildVehicle({ ...DEFAULT_DESIGN, body: 'coupe', seats: 4 });
  assert.ok(coupe4.maxBattery <= coupe2.maxBattery - 20 && coupe4.suitcases < coupe2.suitcases);
});

test('suitcases: the number is exactly what is drawn, and empty seat spots hold suitcases', () => {
  for (const b of BODIES) {
    const max = b.rows.reduce((a, c) => a + c, 0);
    for (let s = b.rows[0]; s <= max; s++) {
      const car = buildVehicle({ ...DEFAULT_DESIGN, body: b.id, seats: s });
      const lay = cabinLayout(b.id, car.rows);
      assert.equal(car.suitcases, lay.bags.length);
      assert.equal(lay.seats.length, s, `${b.id} ${s} seats drawn`);
      assert.ok(car.suitcases > 0, `${b.id} with ${s} seats has room for a suitcase`);
    }
  }
  // a 3-seat car (1 seat in the back) has suitcases beside the back seat
  const three = cabinLayout('midsuv', [2, 1]);
  const four = cabinLayout('midsuv', [2, 2]);
  assert.ok(three.bags.length > four.bags.length);
});

test('seat limits: extra rows only where allowed', () => {
  const max = (id) => body(id).rows.reduce((a, b) => a + b, 0);
  assert.equal(max('coupe'), 4); assert.equal(max('hatch'), 4);
  assert.equal(max('midsedan'), 5); assert.equal(max('midsuv'), 5);
  assert.equal(max('fullsedan'), 5); assert.equal(max('fullsuv'), 8);
  assert.equal(max('pickup'), 5); assert.equal(max('van'), 8);
});

test('design is cleaned up: battery and seats clamped, bad values fixed', () => {
  const d = fixDesign({ body: 'midsedan', seats: 99, battery: 500, motor: 'huge', color: 'red' });
  assert.equal(d.seats, 5);
  assert.equal(d.battery, 80); // 2 rows in a mid-size sedan
  assert.equal(d.motor, 'small');
  assert.equal(d.color, DEFAULT_DESIGN.color);
  assert.equal(buildVehicle({ ...DEFAULT_DESIGN, body: 'coupe', seats: 4, battery: 100 }).kwh, 65);
});

test('top speed: no motor limit, so it depends on power and drag and varies a lot', () => {
  const coupe = run({ body: 'coupe', shape: 'sporty', seats: 2, motor: 'large', drive: 'awd', battery: 100 });
  assert.ok(coupe.topSpeed > 350, `maxed sports coupe ${coupe.topSpeed}`);
  const boxyVan = run({ body: 'van', shape: 'boxy', seats: 2, motor: 'large', drive: 'awd', battery: 100 });
  assert.ok(boxyVan.topSpeed < coupe.topSpeed - 50, 'more drag = lower top speed');
  assert.ok(run({ motor: 'large', drive: 'awd' }).topSpeed > run({ motor: 'small' }).topSpeed + 50, 'more power = higher top speed');
  // lots of different top speeds, not a few cars stuck at the same limit
  const tops = allDesigns().filter((d, i) => i % 7 === 0).map((d) => Math.round(summarize(runAllTests(d)).topSpeed / 10));
  assert.ok(new Set(tops).size > 15, `only ${new Set(tops).size} different top speeds`);
});

test('towing: only physics decides (no body limits); weak cars can fail the hill', () => {
  const small = run({ body: 'pickup', seats: 2, motor: 'small', battery: 60 });
  const big = run({ body: 'pickup', seats: 2, motor: 'large', drive: 'awd', battery: 100 });
  assert.ok(big.towKg > small.towKg);
  const rv = TOW_LEVELS.length - 1;
  assert.equal(big.tow, rv);
  assert.equal(run({ body: 'van', shape: 'boxy', seats: 2, motor: 'large', drive: 'awd', battery: 180 }).tow, rv, 'maxed van tows an RV');
  assert.equal(run({ body: 'fullsuv', seats: 8, motor: 'small', battery: 40 }).tow, -1);
});

test('towing: a trailer can be at most 1.25x the loaded car, so light cars cannot tow an RV', () => {
  const rv = TOW_LEVELS.length - 1;
  const hatch = runAllTests({ ...DEFAULT_DESIGN, body: 'hatch', seats: 2, motor: 'large', drive: 'awd', battery: 90 });
  assert.ok(hatch.tow.level < rv, 'a strong hatchback still can\'t control an RV');
  assert.equal(hatch.tow.tries[hatch.tow.tries.length - 1].why, 'heavy');
  const all = allDesigns().filter((d, i) => i % 5 === 0).map((d) => summarize(runAllTests(d))).filter((s) => s.keptUp);
  const share = all.filter((s) => s.tow === rv).length / all.length;
  assert.ok(share > 0.1 && share < 0.3, `${Math.round(share * 100)}% of cars tow an RV`);
});

test('looks never change the results', () => {
  const a = run({ color: '#ff0000', accent: '#00ff00', wheels: 'offroad' });
  assert.deepEqual(a, base);
});

test('stars: more stars means a harder target, and 5 stars is possible for every target', () => {
  const all = allDesigns().map((d) => summarize(runAllTests(d))).filter((s) => s.keptUp);
  for (const m of METRICS) {
    const vals = m.levels.map(([v]) => v);
    for (let i = 1; i < vals.length; i++) assert.ok(m.low ? vals[i] < vals[i - 1] : vals[i] > vals[i - 1], `${m.id} levels in order`);
    assert.ok(all.some((s) => starsFor(m, s[m.id]) === 5), `some car gets 5 stars for ${m.id}`);
  }
});

test('targets: clamp to 0-5 stars; 0 stars = no target', () => {
  const t = clampTargets({ accel: 9, seats: 2.4, tow: -2 });
  assert.equal(t.accel, 5);
  assert.equal(t.seats, 2);
  assert.equal(t.tow, 0);
  const none = Object.fromEntries(METRICS.map((m) => [m.id, 0]));
  assert.equal(checkTargets(base, none).total, 0);
  const chk = checkTargets(base, defaultTargets());
  assert.equal(chk.total, METRICS.filter((m) => defaultTargets()[m.id] > 0).length);
});

test('saved record cars are the true best (run: node tools/make-records.mjs) and all different', () => {
  const rec = findRecordCars();
  assert.deepEqual(Object.keys(RECORD_DESIGNS).sort(), Object.keys(rec).sort());
  for (const [id, r] of Object.entries(rec)) {
    assert.equal(physicsKey({ ...DEFAULT_DESIGN, ...RECORD_DESIGNS[id] }), physicsKey(r.design),
      `js/records.js is out of date for "${id}": run  node tools/make-records.mjs`);
  }
  const all = allDesigns().map((d) => summarize(runAllTests(d))).filter((s) => s.keptUp);
  assert.equal(rec.fastest.summary.topSpeed, Math.max(...all.map((s) => s.topSpeed)));
  assert.equal(rec.range.summary.range, Math.max(...all.map((s) => s.range)));
  assert.equal(rec.cheapest.summary.cost, Math.min(...all.map((s) => s.cost)));
  assert.equal(rec.room.summary.seats, Math.max(...all.map((s) => s.seats)));
  const keys = Object.values(rec).map((r) => physicsKey(r.design));
  assert.equal(new Set(keys).size, keys.length, 'each record car should be a different design');
});

test('challenges: not too easy, but many different cars can win', () => {
  const all = allDesigns().map((d) => ({ d, s: summarize(runAllTests(d)) })).filter((x) => x.s.keptUp);
  for (const ch of CHALLENGES) {
    const t = challengeTargets(ch);
    const wins = all.filter((x) => { const c = checkTargets(x.s, t); return c.total > 0 && c.met === c.total; });
    const share = wins.length / all.length;
    const kinds = new Set(wins.map((x) => `${x.d.body} ${x.d.motor} ${x.d.drive}`));
    const bodies = new Set(wins.map((x) => x.d.body));
    assert.ok(share > 0.005 && share < 0.08, `${ch.id}: ${(share * 100).toFixed(1)}% of cars win`);
    assert.ok(kinds.size >= 8, `${ch.id}: only ${kinds.size} kinds of car win`);
    assert.ok(bodies.size >= 3, `${ch.id}: only ${bodies.size} bodies win`);
  }
});

test('tight fit: big batteries and large motors cost much more in a small body', () => {
  const fit = (changes) => buildVehicle({ ...DEFAULT_DESIGN, ...changes }).cost.fit;
  assert.equal(fit({ body: 'hatch', battery: 40, motor: 'medium' }), 0, 'a small battery fits easily');
  assert.ok(fit({ body: 'coupe', seats: 2, battery: 100, motor: 'large', drive: 'awd' }) > 30000);
  assert.ok(fit({ body: 'coupe', seats: 2, battery: 90 }) > fit({ body: 'fullsedan', seats: 2, battery: 90 }), 'same battery costs more in a small body');
  assert.equal(fit({ body: 'van', seats: 2, battery: 150, motor: 'large' }), 0, 'a big van has room');
  const fastest = run({ body: 'coupe', shape: 'sporty', seats: 2, motor: 'large', drive: 'awd', battery: 100 });
  assert.ok(fastest.cost > 90000, `fastest coupe costs ${Math.round(fastest.cost)}`);
});

test('exact-value targets and body requirements', () => {
  const t = { ...challengeTargets({ targets: { cost: { v: base.cost + 1 }, range: { v: base.range + 1 } } }) };
  const chk = checkTargets(base, t);
  assert.equal(chk.total, 2);
  assert.equal(chk.met, 1, 'cost met, range just missed');
  const withBody = checkTargets(base, { ...t, bodies: ['pickup'] });
  assert.equal(withBody.total, 3);
  assert.equal(withBody.list.find((x) => x.metric.id === 'body').ok, false);
  assert.equal(checkTargets(base, { ...t, bodies: [DEFAULT_DESIGN.body] }).list.find((x) => x.metric.id === 'body').ok, true);
});

test('bonus challenges: each can be won in more than one way, and they get harder 1 to 10', () => {
  const all = allDesigns().map((d) => ({ d, s: summarize(runAllTests(d)) })).filter((x) => x.s.keptUp);
  let prev = Infinity;
  BONUS.forEach((b, i) => {
    const t = challengeTargets(b);
    const wins = all.filter((x) => { const c = checkTargets(x.s, t); return c.met === c.total; });
    const kinds = new Set(wins.map((x) => `${x.d.body} ${x.d.motor} ${x.d.drive}`));
    assert.ok(wins.length >= 5, `bonus ${i + 1} (${b.id}): only ${wins.length} winning cars`);
    assert.ok(kinds.size >= 2, `bonus ${i + 1} (${b.id}): only ${kinds.size} kind of car wins`);
    assert.ok(wins.length < prev, `bonus ${i + 1} (${wins.length} winners) should be harder than bonus ${i} (${prev})`);
    if (t.bodies) assert.ok(wins.every((x) => t.bodies.includes(x.d.body)), `bonus ${i + 1}: body rule`);
    prev = wins.length;
  });
});

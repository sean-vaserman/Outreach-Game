// =============================================================================
//  TARGETS (0-5 STARS), RECORD CARS, HINTS AND SAVING
// =============================================================================
import { TOW_LEVELS, DEFAULT_DESIGN } from './data.js';
import { runAllTests, summarize } from './physics.js';
import { RECORD_DESIGNS } from './records.js';

const money = (v) => `$${Math.round(v).toLocaleString('en-US')}`;

// ---------- the 8 things students set targets for ----------
//  low: true = smaller is better
//  levels: what you need for 1, 2, 3, 4 and 5 stars, and a car that is about that good.
//  goal(v): the target in words. fmt(v): a result in words.
//  To change what a star means, change its number here.
export const METRICS = [
  {
    id: 'accel', icon: '⚡', label: 'Acceleration', low: true,
    what: 'Seconds to go from 0 to 100 km/h',
    levels: [[14, 'a loaded delivery van'], [11, 'a small city car'], [8, 'a family car'], [6, 'a sporty car'], [4, 'a supercar']],
    goal: (v) => `0–100 km/h in ${v} s or less`,
    fmt: (v) => (Number.isFinite(v) ? `${v.toFixed(1)} s` : 'too slow'),
  },
  {
    id: 'topSpeed', icon: '🏎️', label: 'Top speed', low: false,
    what: 'The fastest it can go',
    levels: [[140, 'a delivery van'], [170, 'a small city car'], [200, 'a family car'], [240, 'a sports car'], [300, 'a race car']],
    goal: (v) => `Can go ${v} km/h or faster`,
    fmt: (v) => `${Math.round(v)} km/h`,
  },
  {
    id: 'kwhPerKm', icon: '🍃', label: 'Energy use', low: true,
    what: 'Energy used for each km (less is better)',
    levels: [[0.25, 'a big pickup truck'], [0.21, 'a big SUV'], [0.17, 'a family SUV'], [0.14, 'a family sedan'], [0.11, 'a tiny, sleek car']],
    goal: (v) => `Uses ${v.toFixed(2)} kWh per km or less`,
    fmt: (v) => `${v.toFixed(3)} kWh/km`,
  },
  {
    id: 'range', icon: '🔋', label: 'Range', low: false,
    what: 'How far it goes on a full battery',
    levels: [[150, 'a small city car'], [250, 'an older electric car'], [400, 'most new electric cars'], [550, 'a long-range electric car'], [700, 'the longest-range cars in the world']],
    goal: (v) => `Goes ${v} km or more`,
    fmt: (v) => `${Math.round(v)} km`,
  },
  {
    id: 'cost', icon: '💲', label: 'Price', low: true,
    what: 'How much it costs to build',
    levels: [[90000, 'a luxury car'], [70000, 'a big, fancy SUV'], [50000, 'a family SUV'], [38000, 'a family sedan'], [28000, 'a small city car']],
    goal: (v) => `Costs ${money(v)} or less`,
    fmt: money,
  },
  {
    id: 'seats', icon: '👥', label: 'People', low: false,
    what: 'How many people fit',
    levels: [[2, 'a sports car'], [4, 'a small car'], [5, 'a family car'], [7, 'a big SUV'], [8, 'a minivan']],
    goal: (v) => `Carries ${v} people or more`,
    fmt: (v) => `${v} people`,
  },
  {
    id: 'suitcases', icon: '🧳', label: 'Suitcases', low: false,
    what: 'How many suitcases fit',
    levels: [[2, 'a sports car'], [6, 'a small car'], [10, 'a family SUV'], [18, 'a pickup truck'], [26, 'a cargo van']],
    goal: (v) => `Fits ${v} suitcases or more`,
    fmt: (v) => `${v} suitcase${v === 1 ? '' : 's'}`,
  },
  {
    id: 'tow', icon: '🔗', label: 'Towing', low: false,
    what: 'Heaviest thing it can pull up a steep hill, full of people and bags',
    levels: [[1, 'a small car with a hitch'], [2, 'a small SUV'], [3, 'a family SUV'], [4, 'a big SUV'], [5, 'a big pickup truck']],
    goal: (v) => `Tows a ${TOW_LEVELS[v].name.toLowerCase()} ${TOW_LEVELS[v].icon} up a steep hill`,
    fmt: (v) => (v < 0 ? 'Can\'t climb the hill' : v === 0 ? 'Climbs, can\'t tow' : `${TOW_LEVELS[v].icon} ${TOW_LEVELS[v].name}`),
  },
];
export const metric = (id) => METRICS.find((m) => m.id === id);

/** How many stars (0-5) a result earns. */
export function starsFor(m, value) {
  let n = 0;
  for (const [v] of m.levels) if (m.low ? value <= v + 1e-9 : value >= v - 1e-9) n++;
  return n;
}

/** "0–100 km/h in 8 s or less · like a family car" for a number of stars (0 = no target). */
export function levelText(m, n) {
  if (!n) return 'No target: we don\'t mind.';
  const [v, ex] = m.levels[n - 1];
  return `${m.goal(v)} · like ${ex}`;
}

/** ★★★☆☆ */
export function starsHtml(n) {
  return `<span class="stars" role="img" aria-label="${n} of 5 stars">${'★'.repeat(n)}<span class="off">${'★'.repeat(5 - n)}</span></span>`;
}

export function defaultTargets() {
  return { accel: 0, topSpeed: 0, kwhPerKm: 0, range: 0, cost: 0, seats: 0, suitcases: 0, tow: 0 };
}

export function clampTargets(t) {
  const out = defaultTargets();
  for (const m of METRICS) {
    const v = Math.round(Number(t?.[m.id]));
    if (Number.isFinite(v)) out[m.id] = Math.min(5, Math.max(0, v));
  }
  return out;
}

/**
 * Does a car meet each target? A target is met when the car earns at least that many stars.
 * Targets with 0 stars don't count.
 */
export function checkTargets(summary, targets) {
  const list = METRICS.map((m) => {
    const value = summary[m.id];
    const stars = starsFor(m, value);
    const target = targets[m.id] ?? 0;
    return { metric: m, value, stars, target, active: target > 0, ok: stars >= target };
  });
  const active = list.filter((x) => x.active);
  return { list, met: active.filter((x) => x.ok).length, total: active.length };
}

// ---------- challenges ----------
// Groups do these two first (we set the targets), then design their own car.
// Each one was checked by testing every possible car: about 3% of all cars solve it,
// in 15 or more different kinds (body + motors), so there are many ways to win.
// tests/physics.test.js checks this stays true if numbers change.
export const CHALLENGES = [
  {
    id: 'pizza', icon: '🍕', name: 'Pizza delivery', tab: 'Pizza', who: 'Priya', customer: 'Priya, who owns a pizza shop',
    profile: 'Priya owns a busy pizza shop. Her drivers zoom around town all evening. She needs a car that is cheap to buy and uses very little energy, with room for lots of pizza bags (each bag is as big as a suitcase). It doesn\'t have to be fast, but it can\'t be super slow.',
    targets: { cost: 4, kwhPerKm: 4, suitcases: 3, range: 2, accel: 1 },
  },
  {
    id: 'camping', icon: '🏕️', name: 'Camping trip', tab: 'Camping', who: 'The Charles family', customer: 'The Charles family (2 parents and 3 kids)',
    profile: 'The Charles family goes camping in the mountains every summer. They need a seat for all 5 of them, room for their bags, and they want to tow their boat up the mountain to the lake. It\'s a long drive with few chargers, so the car has to go far without using too much energy. They can spend up to $70,000.',
    targets: { seats: 3, suitcases: 3, tow: 4, range: 3, cost: 2, kwhPerKm: 2 },
  },
];

/** A challenge's targets with every target filled in (0 = doesn't matter). */
export function challengeTargets(ch) {
  return { ...Object.fromEntries(METRICS.map((m) => [m.id, 0])), ...ch.targets };
}

// ---------- record cars (found by tools/make-records.mjs) ----------
// Each one is the very best possible car at one thing. Each gets its own look.
export const RECORD_INFO = [
  { id: 'fastest',  metric: 'topSpeed', icon: '🏎️', name: 'The fastest',        color: '#e23b3b', accent: '#111111', wheels: 'sport' },
  { id: 'range',    metric: 'range',    icon: '🔋', name: 'Goes the farthest',  color: '#2f6fde', accent: '#FFBD38', wheels: 'aero' },
  { id: 'cheapest', metric: 'cost',     icon: '💲', name: 'The cheapest',       color: '#9aa0a6', accent: '#333333', wheels: 'classic' },
  { id: 'room',     metric: 'seats',    icon: '👥', name: 'The most room',      color: '#9b5de5', accent: '#ffffff', wheels: 'turbine' },
];

export const RECORDS = Object.fromEntries(RECORD_INFO.map((info) => {
  const design = { ...DEFAULT_DESIGN, ...RECORD_DESIGNS[info.id], color: info.color, accent: info.accent, wheels: info.wheels };
  return [info.id, { design, summary: summarize(runAllTests(design)) }];
}));

// ---------- "Why?" hints, in simple words. Missed targets come first. ----------
export function makeHints(results, targets) {
  const { car, accel, drive } = results;
  const s = summarize(results);
  const missed = new Set(checkTargets(s, targets).list.filter((x) => x.active && !x.ok).map((x) => x.metric.id));
  const h = [];
  if (!drive.keptUp || !accel.reached) {
    h.push('🐢 Your car was too weak to keep up with the other cars! Try a bigger motor.');
  }
  if (missed.has('accel')) {
    if (car.packKw < car.motorKw) h.push(`🔋 Your battery can only give ${Math.round(car.packKw)} kW, but your motors want ${car.motorKw} kW. A bigger battery gives more power.`);
    else if (accel.gripFrac > 0.35 && car.drive.id === 'fwd') h.push('🛞 Your front wheels are spinning! Try 2 motors (all-wheel drive) so all 4 wheels push.');
    else h.push('⚡ To speed up faster, try bigger motors, 2 motors, or a lighter car.');
  }
  if (missed.has('topSpeed')) {
    h.push(`💨 At high speed, the air pushes back really hard. More power (bigger motors and a battery big enough to feed them) or less drag (yours is ${car.dragNum} out of 10) will raise your top speed.`);
  }
  if (missed.has('kwhPerKm')) {
    h.push(`🍃 Heavy cars and cars with lots of drag use more energy. Yours weighs ${Math.round(car.totalMass).toLocaleString()} kg and has drag ${car.dragNum} out of 10.`);
  }
  if (missed.has('range')) {
    h.push(car.kwh >= car.maxBattery
      ? '📏 Your battery is as big as this car can hold. Fewer seats or a bigger body would fit a bigger battery.'
      : '📏 A bigger battery would let your car go farther.');
  }
  if (missed.has('cost')) h.push('💸 Big batteries, big motors and fancy shapes cost a lot. What can you make smaller?');
  if (missed.has('seats')) h.push('👥 You need more seats. Some bodies have room for an extra row.');
  if (missed.has('suitcases')) h.push('🧳 Not enough room for suitcases! Fewer seats or a bigger body gives more space.');
  if (missed.has('tow')) {
    const fail = results.tow.tries[results.tow.tries.length - 1];
    if (fail && fail.why === 'heavy') {
      h.push('🔗 A trailer can\'t be much heavier than the car pulling it, or it pushes the car around. A heavier car (bigger body, bigger battery, more seats) can tow more.');
    } else {
      h.push('⛰️ Your car couldn\'t pull the load up the hill. Try bigger motors, 2 motors, or a bigger battery for more power.');
    }
  }
  const facts = [
    '♻️ Cool fact: when an electric car slows down, the motor puts energy back into the battery. This is called regen braking.',
    '🌬️ Cool fact: going fast means pushing through lots of air. A smooth shape (low drag) helps a lot on the highway.',
    '⚖️ Cool fact: every part adds weight. A heavier car needs more energy to speed up.',
  ];
  if (car.drive.id === 'awd') facts.unshift('♻️ Cool fact: with 2 motors, your car can catch more energy when it slows down.');
  for (const f of facts) if (h.length < 3) h.push(f);
  return h.slice(0, 3);
}

// ---------- Saving (in this browser only) ----------
const KEY = 'ev-designer-v4';

// mission = which car they are working on: a challenge id, or 'own' (their own targets)
// done = challenges finished, finals = the car saved as final for each mission
export function loadSave() {
  const base = {
    groupName: '', whoFor: '', targets: defaultTargets(), design: null,
    mission: CHALLENGES[0].id, done: {}, finals: {},
  };
  try {
    const raw = JSON.parse(localStorage.getItem(KEY));
    if (raw && typeof raw === 'object') {
      const s = { ...base, ...raw };
      s.targets = clampTargets(s.targets);
      if (s.final && !s.finals.own) s.finals.own = s.final; // older saves had one final car
      delete s.final;
      if (s.mission !== 'own' && !CHALLENGES.some((c) => c.id === s.mission)) s.mission = base.mission;
      return s;
    }
  } catch { /* ignore broken save */ }
  return base;
}

export function writeSave(state) {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* storage full or blocked */ }
}

export function clearSave() {
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
}

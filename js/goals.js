// =============================================================================
//  TARGETS (0-5 STARS), RECORD CARS, HINTS AND SAVING
// =============================================================================
import { TOW_LEVELS, DEFAULT_DESIGN, BODIES, SIZES } from './data.js';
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

// A target is either a number of stars (0-5, 0 = no target) or an exact value: { v: 27000 }.
// Bonus challenges use exact values. targets.bodies (optional) = the bodies the customer accepts.

/** The number a result must reach for this target, or null if there is no target. */
export function goalValue(m, t) {
  if (t && typeof t === 'object') return t.v;
  return t > 0 ? m.levels[t - 1][0] : null;
}

/** Short goal text: "≤ $27,000", "≥ 5 people", "🛥️ Boat". */
export function goalShort(m, t) {
  const v = goalValue(m, t);
  if (v === null) return '';
  if (m.id === 'tow') return `${TOW_LEVELS[v].icon} ${TOW_LEVELS[v].name}`;
  return `${m.low ? '≤' : '≥'} ${m.fmt(v)}`;
}

/** Goal in words, for a challenge's Plan screen. */
export function goalLong(m, t) {
  if (t && typeof t === 'object') return m.goal(t.v);
  return levelText(m, t);
}

// The "body" requirement looks like a target in tables.
export const BODY_REQ = {
  id: 'body', icon: '🚙', label: 'Body', what: 'The kind of car the customer needs',
  fmt: (id) => bodyName(id),
};
export function bodyName(id) {
  const b = BODIES.find((x) => x.id === id);
  if (!b) return id;
  const size = SIZES.find((s) => s.id === b.size).name;
  return b.size === 'mid' || b.size === 'full' ? `${size.toLowerCase()} ${b.name}` : b.name.toLowerCase();
}
export const bodyList = (ids) => ids.map(bodyName).join(' or ');

/**
 * Does a car meet each target? Star targets: the car must earn at least that many stars.
 * Value targets: the result must be at least as good as the number. Targets of 0 stars don't count.
 */
export function checkTargets(summary, targets) {
  const list = METRICS.map((m) => {
    const value = summary[m.id];
    const stars = starsFor(m, value);
    const target = targets[m.id] ?? 0;
    const gv = goalValue(m, target);
    const ok = gv === null || (m.low ? value <= gv + 1e-9 : value >= gv - 1e-9);
    return { metric: m, value, stars, target, active: gv !== null, ok };
  });
  if (targets.bodies?.length) {
    list.push({ metric: BODY_REQ, value: summary.body, stars: null, target: targets.bodies, active: true, ok: targets.bodies.includes(summary.body) });
  }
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

// ---------- bonus challenges (level select) ----------
// They unlock after the main activity (both challenges + our own car), one after another.
// Harder: exact numbers instead of stars, and some customers need a certain body.
// Each was checked by testing every possible car (tests/physics.test.js): each one can be won,
// in more than one way, and they get harder (fewer winning cars) from 1 to 10.
const v = (x) => ({ v: x });
export const BONUS = [
  {
    id: 'b1', icon: '🎓', name: 'First car', who: 'Mia', customer: 'Mia, a university student',
    profile: 'Mia just got her licence. She doesn\'t have much money. She drives to class and her part-time job, and visits her parents in the next city on weekends, so it has to go a fair way on a charge. It can\'t be painfully slow.',
    targets: { cost: v(35000), range: v(250), accel: v(12) },
  },
  {
    id: 'b2', icon: '🏗️', name: 'Construction site', who: 'Marco', customer: 'Marco, a builder',
    profile: 'Marco builds houses. He needs a pickup truck with room for his tools and lumber, and he tows a dirt bike up the hill to get around the building site. The site is far out of town.',
    targets: { bodies: ['pickup'], suitcases: v(16), tow: v(2), range: v(350), cost: v(60000) },
  },
  {
    id: 'b3', icon: '🚕', name: 'Taxi', who: 'Sam', customer: 'Sam, a taxi driver',
    profile: 'Sam drives a taxi all day long. The car needs room for 4 riders plus Sam, and space for luggage from the airport. Every kWh costs Sam money, so it has to use little energy.',
    targets: { seats: v(5), suitcases: v(6), kwhPerKm: v(0.16), range: v(300), cost: v(50000) },
  },
  {
    id: 'b4', icon: '📦', name: 'Delivery van', who: 'Dana', customer: 'Dana, who delivers packages',
    profile: 'Dana drives a delivery van with hundreds of stops a day. The van must carry as many boxes as 28 suitcases, drive a long route on one charge, and not use too much energy.',
    targets: { bodies: ['van'], suitcases: v(28), range: v(350), kwhPerKm: v(0.2), cost: v(60000) },
  },
  {
    id: 'b5', icon: '⚽', name: 'Soccer team', who: 'Coach Rosa', customer: 'Coach Rosa and her soccer team',
    profile: 'Coach Rosa drives 7 players to games all over the province. Everyone has a sports bag, and some tournaments are far away. The team has a small budget.',
    targets: { seats: v(8), suitcases: v(9), range: v(450), cost: v(65000) },
  },
  {
    id: 'b6', icon: '🏁', name: 'Track day', who: 'Leo', customer: 'Leo, a race fan',
    profile: 'Leo wants a car for track days: super quick off the line and a very high top speed. He has a big budget, but not an unlimited one. Watch out: squeezing big parts into a small car costs a lot!',
    targets: { accel: v(4), topSpeed: v(300), cost: v(90000) },
  },
  {
    id: 'b7', icon: '🏔️', name: 'Mountain guide', who: 'Kai', customer: 'Kai, a mountain guide',
    profile: 'Kai takes groups of hikers deep into the mountains. He needs an SUV with 7 seats and room for packs, that can tow the group\'s boat up steep roads, far from any charger.',
    targets: { bodies: ['fullsuv', 'midsuv'], seats: v(7), suitcases: v(5), tow: v(4), range: v(390), cost: v(85000) },
  },
  {
    id: 'b8', icon: '🐴', name: 'Horse farm', who: 'Grace', customer: 'Grace, who runs a horse farm',
    profile: 'Grace pulls a big horse trailer (as heavy as an RV) to shows. She needs a pickup or a van with room for 5. It must be quick to get up to highway speed, and the shows are far away.',
    targets: { bodies: ['pickup', 'van'], tow: v(5), seats: v(5), accel: v(5.5), range: v(500), cost: v(90000) },
  },
  {
    id: 'b9', icon: '🗺️', name: 'Road trip', who: 'Ana and Raj', plural: true, customer: 'Ana and Raj, who love road trips',
    profile: 'Ana and Raj drive across the country every summer. They want to go really far between charges, use very little energy, and still pass trucks easily on the highway.',
    targets: { range: v(600), kwhPerKm: v(0.16), accel: v(8), cost: v(80000) },
  },
  {
    id: 'b10', icon: '🏆', name: 'Do-it-all car', who: 'The Lee family', customer: 'The Lee family',
    profile: 'The Lees want ONE car that does everything: 5 seats, room for bags, tow their boat, go far, be quick, use little energy, and still not cost a fortune. Is it even possible?',
    targets: { seats: v(5), suitcases: v(8), tow: v(4), range: v(500), accel: v(5.5), kwhPerKm: v(0.18), cost: v(80000) },
  },
];
BONUS.forEach((b, i) => { b.tab = `Bonus ${i + 1}`; b.bonus = true; });

/** Any challenge (main or bonus) by id. */
export const findChallenge = (id) => CHALLENGES.find((c) => c.id === id) ?? BONUS.find((c) => c.id === id) ?? null;

/** A challenge's targets with every target filled in (0 = doesn't matter), plus allowed bodies. */
export function challengeTargets(ch) {
  const { bodies, ...rest } = ch.targets;
  return { ...Object.fromEntries(METRICS.map((m) => [m.id, 0])), ...rest, ...(bodies ? { bodies } : {}) };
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
  if (missed.has('cost')) {
    h.push(car.cost.fit > 0
      ? `💸 Squeezing big parts into a small car cost you ${money(car.cost.fit)} extra! A bigger body or smaller parts would be cheaper.`
      : '💸 Big batteries, big motors and fancy shapes cost a lot. What can you make smaller?');
  }
  if (missed.has('seats')) h.push('👥 You need more seats. Some bodies have room for an extra row.');
  if (missed.has('suitcases')) h.push('🧳 Not enough room for suitcases! Fewer seats or a bigger body gives more space.');
  if (missed.has('body')) h.unshift(`🚙 This customer needs a ${bodyList(targets.bodies)}. Change the body first!`);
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
    picks: {}, // guided build: what has been picked so far in this challenge (null = all of it)
  };
  try {
    const raw = JSON.parse(localStorage.getItem(KEY));
    if (raw && typeof raw === 'object') {
      const s = { ...base, ...raw };
      if (!('picks' in raw)) s.picks = null; // saved before the guided build: the car is already built
      s.targets = clampTargets(s.targets);
      if (s.final && !s.finals.own) s.finals.own = s.final; // older saves had one final car
      delete s.final;
      if (s.mission !== 'own' && !findChallenge(s.mission)) s.mission = base.mission;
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

// =============================================================================
//  TARGETS, RECORD CARS, HINTS AND SAVING
// =============================================================================
import { findRecordCars } from './physics.js';

// The 4 things students care about. "low" = smaller is better.
export const METRICS = [
  {
    id: 'accel', icon: '⚡', label: 'Speed', unit: 's', low: true,
    what: '0–100 km/h time',
    targetText: (v) => `Gets to 100 km/h in ${v} seconds or less`,
    fmt: (v) => (isFinite(v) ? `${v.toFixed(1)} s` : 'too slow'),
  },
  {
    id: 'kwhPerKm', icon: '🍃', label: 'Energy use', unit: 'kWh/km', low: true,
    what: 'Energy used for each km',
    targetText: (v) => `Uses ${v.toFixed(2)} kWh per km or less`,
    fmt: (v) => `${v.toFixed(3)} kWh/km`,
  },
  {
    id: 'range', icon: '🔋', label: 'Range', unit: 'km', low: false,
    what: 'How far it goes on a full battery',
    targetText: (v) => `Goes at least ${v} km on a full battery`,
    fmt: (v) => `${Math.round(v)} km`,
  },
  {
    id: 'cost', icon: '💲', label: 'Price', unit: '$', low: true,
    what: 'How much it costs to build',
    targetText: (v) => `Costs $${v.toLocaleString('en-US')} or less`,
    fmt: (v) => `$${Math.round(v).toLocaleString('en-US')}`,
  },
];

// Record cars: the very best possible car for ONE thing.
export const RECORD_INFO = [
  { id: 'fastest',   metric: 'accel',    icon: '⚡', name: 'Fastest car' },
  { id: 'efficient', metric: 'kwhPerKm', icon: '🍃', name: 'Uses the least energy' },
  { id: 'range',     metric: 'range',    icon: '🔋', name: 'Goes the farthest' },
  { id: 'cheapest',  metric: 'cost',     icon: '💲', name: 'Cheapest car' },
];

export const RECORDS = findRecordCars();

// Target slider settings, built from the record cars so they always make sense.
const rec = (id) => RECORDS[id].summary;
export const TARGET_SLIDERS = {
  accel:    { min: Math.floor(rec('fastest').accel * 2) / 2, max: 16, step: 0.5, start: 8 },
  kwhPerKm: { min: Math.floor(rec('efficient').kwhPerKm * 100) / 100, max: 0.25, step: 0.01, start: 0.16 },
  range:    { min: 100, max: Math.ceil(rec('range').range / 25) * 25, step: 25, start: 350 },
  cost:     { min: Math.floor(rec('cheapest').cost / 1000) * 1000, max: 80000, step: 1000, start: 45000 },
};

export function defaultTargets() {
  return Object.fromEntries(Object.entries(TARGET_SLIDERS).map(([k, s]) => [k, s.start]));
}

export function clampTargets(t) {
  const out = defaultTargets();
  for (const [k, s] of Object.entries(TARGET_SLIDERS)) {
    const v = Number(t?.[k]);
    if (Number.isFinite(v)) out[k] = Math.min(s.max, Math.max(s.min, v));
  }
  return out;
}

/** Does a car meet each target? */
export function checkTargets(summary, targets) {
  const list = METRICS.map((m) => {
    const v = summary[m.id];
    const t = targets[m.id];
    const ok = m.low ? v <= t + 1e-9 : v >= t - 1e-9;
    return { metric: m, value: v, target: t, ok };
  });
  return { list, met: list.filter((x) => x.ok).length };
}

// ---------- "Why?" hints, in simple words ----------
export function makeHints(results) {
  const { car, accel, drive } = results;
  const h = [];
  if (!drive.keptUp || !accel.reached) {
    h.push('🐢 Your car was too weak to keep up with the other cars! Try a bigger motor.');
  }
  if (car.packKw < car.motorKw) {
    h.push(`🔋 Your battery can only give ${Math.round(car.packKw)} kW, but your motors want ${car.motorKw} kW. A bigger battery can give more power.`);
  }
  if (accel.gripFrac > 0.35 && car.drive.id === 'fwd') {
    h.push('🛞 Your wheels are spinning! Too much power for the front wheels. Try 2 motors (all-wheel drive).');
  }
  if (car.totalMass > 2300) {
    h.push(`🏋️ Your car is heavy (${Math.round(car.totalMass).toLocaleString()} kg). Heavy cars are slower and use more energy.`);
  }
  if (car.chassis.drag === 'high') {
    h.push('💨 Your car has high drag (the air pushes hard on it). That uses lots of energy when you drive fast.');
  }
  if (drive.range < 250) {
    h.push('📏 Your car can\'t go very far. A bigger battery would help.');
  }
  if (car.totalCost > 55000) {
    h.push('💸 This car costs a lot! Big batteries and big motors are expensive.');
  }
  if (h.length < 3 && car.drive.id === 'awd') {
    h.push('♻️ Cool fact: when your car slows down, the motors put energy back into the battery. With 2 motors, it catches even more!');
  }
  if (h.length < 3) {
    h.push('♻️ Cool fact: when an electric car slows down, the motor puts energy back into the battery. This is called regen braking.');
  }
  if (h.length < 3) {
    h.push('🌬️ Going fast means pushing through lots of air. A smooth shape (low drag) helps.');
  }
  return h.slice(0, 4);
}

// ---------- Saving (in this browser only) ----------
const KEY = 'ev-designer-v2';

export function loadSave() {
  const base = { groupName: '', whoFor: '', targets: defaultTargets(), design: null, final: null };
  try {
    const raw = JSON.parse(localStorage.getItem(KEY));
    if (raw && typeof raw === 'object') {
      const s = { ...base, ...raw };
      s.targets = clampTargets(s.targets);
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

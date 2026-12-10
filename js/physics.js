// =============================================================================
//  SIMPLE VEHICLE MODEL
//  A single "point mass" car that only moves forward/backward. It is the same
//  idea as a Simulink longitudinal vehicle model, made very simple.
// =============================================================================
import {
  SIZES, BODIES, SHAPES, MOTORS, DRIVES, DRAG, SEAT, BATTERY, TIRES, VEHICLE, TOW, TOW_LEVELS,
  WHEEL_STYLES, DEFAULT_DESIGN, TIGHT_FIT,
} from './data.js';
import { DRIVE } from './cycles.js';
import { cabinLayout } from './layout.js';

const KMH100 = 100 / 3.6; // 27.78 m/s

export const findBody = (id) => BODIES.find((b) => b.id === id) ?? BODIES[0];
export const findSize = (id) => SIZES.find((s) => s.id === id) ?? SIZES[0];
export const findShape = (id) => SHAPES.find((s) => s.id === id) ?? SHAPES[0];
export const findMotor = (id) => MOTORS.find((m) => m.id === id) ?? MOTORS[0];
export const findDrive = (id) => DRIVES.find((d) => d.id === id) ?? DRIVES[0];

export function batteryCost(kwh) {
  const over = Math.max(0, kwh - BATTERY.bigPackStart);
  return BATTERY.baseCost + BATTERY.costPerKwh * kwh + BATTERY.bigPackCost * over * over;
}

/** Extra cost of squeezing a big battery or large motors into a small body. */
export function tightFitCost(size, kwh, motor, nMotors) {
  const over = Math.max(0, kwh - size.roomyKwh);
  const motorExtra = motor.id === 'large' ? nMotors * size.largeMotor : 0;
  return TIGHT_FIT.kwhCost * over * over + motorExtra;
}

function tireCostEach(size) {
  const d = size - 15;
  return TIRES.costBase + TIRES.costLinear * d + TIRES.costSquare * d * d;
}

/** Seats allowed in a body: [min, max]. */
export function seatRange(body) {
  return [body.rows[0], body.rows.reduce((a, b) => a + b, 0)];
}

/** How many seats go in each row, e.g. 7 seats in an SUV -> [2, 3, 2]. */
export function seatRows(body, seats) {
  const out = [];
  let left = seats;
  for (const cap of body.rows) {
    if (left <= 0) break;
    out.push(Math.min(cap, left));
    left -= cap;
  }
  // Even out the back rows (6 seats -> 2, 2, 2 rather than 2, 3, 1)
  if (out.length === 3 && out[2] < out[1] - 1) {
    const total = out[1] + out[2];
    out[1] = Math.ceil(total / 2);
    out[2] = total - out[1];
  }
  return out;
}

/** Biggest battery for a body with this many seats. */
export function maxBattery(body, seats) {
  return body.battery[seatRows(body, seats).length - 1];
}

/** Clean up a design so every choice is allowed (old saves, wrong ids, too many seats...). */
export function fixDesign(d = {}) {
  const body = findBody(d.body);
  const [sMin, sMax] = seatRange(body);
  const seats = Math.min(sMax, Math.max(sMin, Math.round(Number(d.seats) || DEFAULT_DESIGN.seats)));
  const maxB = maxBattery(body, seats);
  let battery = Math.round((Number(d.battery) || DEFAULT_DESIGN.battery) / BATTERY.step) * BATTERY.step;
  battery = Math.min(maxB, Math.max(BATTERY.min, battery));
  const hex = (c, def) => (/^#[0-9a-f]{6}$/i.test(c ?? '') ? c : def);
  return {
    body: body.id,
    shape: findShape(d.shape).id,
    seats,
    motor: findMotor(d.motor).id,
    drive: findDrive(d.drive).id,
    battery,
    color: hex(d.color, DEFAULT_DESIGN.color),
    accent: hex(d.accent, DEFAULT_DESIGN.accent),
    wheels: (WHEEL_STYLES.find((w) => w.id === d.wheels) ?? WHEEL_STYLES[0]).id,
  };
}

/** The parts of a design that change how the car drives (not colours or wheel style). */
export function physicsKey(d) {
  return [d.body, d.shape, d.seats, d.motor, d.drive, d.battery].join('|');
}

/** Turn a design (the student's choices) into numbers the model can use. */
export function buildVehicle(input) {
  const design = fixDesign(input);
  const body = findBody(design.body);
  const shape = findShape(design.shape);
  const motor = findMotor(design.motor);
  const drive = findDrive(design.drive);
  const nMotors = drive.motors;
  const kwh = design.battery;
  const tire = body.tire;
  const rows = seatRows(body, design.seats);

  const mass = {
    body: body.mass + 4 * (TIRES.massBase + TIRES.massPerInch * tire),
    seats: design.seats * SEAT.mass,
    motors: nMotors * motor.mass,
    battery: BATTERY.baseMass + BATTERY.kgPerKwh * kwh,
    driver: VEHICLE.driverMass,
  };
  const totalMass = Object.values(mass).reduce((a, b) => a + b, 0);

  const cost = {
    body: body.cost + 4 * tireCostEach(tire) + shape.cost,
    seats: design.seats * SEAT.cost,
    motors: nMotors * motor.cost,
    battery: batteryCost(kwh),
    fit: tightFitCost(findSize(body.size), kwh, motor, nMotors),
  };
  const totalCost = Object.values(cost).reduce((a, b) => a + b, 0);

  const dragNum = Math.min(DRAG.max, Math.max(DRAG.min, body.drag + shape.drag));
  const d = tire - 15;
  return {
    design,
    body, shape, motor, drive, nMotors, size: findSize(body.size),
    seats: design.seats,
    rows,
    suitcases: cabinLayout(body.id, rows).bags.length,
    maxBattery: body.battery[rows.length - 1],
    mass, totalMass, cost, totalCost,
    kwh,
    usableKwh: kwh * BATTERY.usable,
    motorKw: nMotors * motor.power,
    packKw: kwh * BATTERY.kwPerKwh,
    torque: nMotors * motor.torque,
    vMax: motor.maxKmh ? motor.maxKmh / 3.6 : Infinity, // no motor has a limit now, but it can be added in data.js
    dragNum,
    cda: DRAG.cdaBase + DRAG.cdaPerPoint * dragNum,
    crr: TIRES.rollBase + TIRES.rollPerInch * d,
    mu: TIRES.gripBase + TIRES.gripPerInch * d,
    wheelR: (tire * 0.0254) / 2 + TIRES.sidewall,
    eff: VEHICLE.drivetrainEff - VEHICLE.extraMotorLoss * (nMotors - 1),
    gripShare: drive.gripShare,
  };
}

function resistForce(car, v, mass = car.totalMass) {
  const drag = 0.5 * VEHICLE.rho * car.cda * v * v;
  const roll = v > 0.05 ? car.crr * mass * VEHICLE.g : 0;
  return drag + roll;
}

/**
 * Biggest push the wheels can give at speed v, and what is limiting it.
 * gripMass/normal: weight pressing the tires down (more people = more grip; a hill = a bit less).
 */
function driveForce(car, v, gripMass = car.totalMass, normal = 1) {
  if (v >= car.vMax - 1e-9) return { f: 0, limit: 'motor' };
  const usableKw = Math.min(car.motorKw, car.packKw);
  const fTorque = (car.torque * VEHICLE.gear * car.eff) / car.wheelR;
  const fPower = (usableKw * 1000 * car.eff) / Math.max(v, 0.1);
  const fGrip = car.mu * gripMass * VEHICLE.g * normal * car.gripShare;
  const f = Math.min(fTorque, fPower, fGrip);
  let limit = 'torque';
  if (f === fGrip) limit = 'grip';
  else if (f === fPower) limit = car.packKw < car.motorKw ? 'battery' : 'power';
  return { f, limit };
}

/** Top speed (m/s): where the push from the motors equals the push from the air, or the motor's limit. */
export function topSpeed(car) {
  const net = (v) => driveForce(car, v).f - resistForce(car, v);
  const lim = Math.min(car.vMax, 150) - 1e-6; // 150 m/s = 540 km/h: nothing here gets close
  if (net(lim) >= 0) return Math.min(car.vMax, 150);
  let lo = 0, hi = lim;
  for (let i = 0; i < 50; i++) {
    const mid = (lo + hi) / 2;
    if (net(mid) > 0) lo = mid; else hi = mid;
  }
  return lo;
}

/** Speed test: floor it from 0 until the car is (almost) at top speed. */
export function runSpeedTest(car) {
  const dt = 0.05;
  const mEff = car.totalMass * VEHICLE.rotInertia;
  const vTop = topSpeed(car);
  let v = 0, t = 0, x = 0, t100 = Infinity, n = 0;
  const trace = [{ t: 0, v: 0, x: 0 }];
  const limits = { grip: 0, torque: 0, power: 0, battery: 0, motor: 0 };
  while (t < 60) {
    const { f, limit } = driveForce(car, v);
    const a = (f - resistForce(car, v)) / mEff;
    if (a <= 1e-4) break;
    if (v < KMH100) limits[limit] += dt;
    const vNew = Math.min(v + a * dt, vTop);
    if (v < KMH100 && vNew >= KMH100) t100 = t + (dt * (KMH100 - v)) / (vNew - v);
    x += ((v + vNew) / 2) * dt;
    v = vNew;
    t += dt;
    n++;
    if (n % 2 === 0) trace.push({ t, v, x });
    if (v >= vTop - 0.4) break; // close enough to top speed
  }
  if (trace[trace.length - 1].t !== t) trace.push({ t, v, x });
  const total = limits.grip + limits.torque + limits.power + limits.battery || 1;
  return {
    time: t100,
    reached: Number.isFinite(t100),
    topSpeed: vTop * 3.6,
    motorLimited: vTop >= car.vMax - 1e-6,
    trace,
    gripFrac: limits.grip / total,
    batteryFrac: limits.battery / total,
  };
}

/** Drive a speed trace (1 point per second). Tracks energy used. */
export function runCycle(car, target) {
  const dt = 1;
  const mEff = car.totalMass * VEHICLE.rotInertia;
  const regenMaxW = Math.min(car.motorKw, car.packKw * VEHICLE.regenPackLimit) * 1000;
  let v = 0, joules = 0, dist = 0, worstGap = 0, regenJ = 0;
  const speeds = [0], energy = [0], distance = [0];

  for (let i = 1; i < target.length; i++) {
    const want = (target[i] - v) / dt;
    let a = want;
    if (want > 0) {
      const { f } = driveForce(car, v);
      const aMax = (f - resistForce(car, v)) / mEff;
      a = Math.min(want, aMax);
    }
    const vNew = Math.max(0, v + a * dt);
    const vMid = (v + vNew) / 2;
    const fWheel = mEff * ((vNew - v) / dt) + resistForce(car, vMid);
    const pWheel = fWheel * vMid;
    if (pWheel >= 0) {
      joules += (pWheel / car.eff) * dt;
    } else {
      const back = Math.min(-pWheel, regenMaxW) * car.drive.regenEff * dt;
      joules -= back;
      regenJ += back;
    }
    joules += VEHICLE.auxKw * 1000 * dt;
    dist += vMid * dt;
    v = vNew;
    worstGap = Math.max(worstGap, target[i] - v);
    speeds.push(v);
    energy.push(joules / 3.6e6);
    distance.push(dist / 1000);
  }

  const kwh = joules / 3.6e6;
  const km = dist / 1000;
  const kwhPerKm = kwh / km;
  return {
    kwh, km, kwhPerKm,
    range: car.usableKwh / kwhPerKm,
    regenKwh: regenJ / 3.6e6,
    keptUp: worstGap < 8 / 3.6, // never more than 8 km/h behind
    speeds, energy, distance,
  };
}

// ---------- towing test ----------
const SIN = Math.sin(Math.atan(TOW.grade));
const COS = Math.cos(Math.atan(TOW.grade));
const CLIMB = TOW.climbKmh / 3.6;

/** Car mass with every seat full and every suitcase packed (people replace the driver). */
export function loadedMass(car) {
  return car.totalMass - VEHICLE.driverMass + car.seats * TOW.personMass + car.suitcases * TOW.suitcaseMass;
}

function hillNeed(car, M, v) {
  return M * VEHICLE.g * (SIN + car.crr * COS) + 0.5 * VEHICLE.rho * car.cda * v * v;
}

/** Can the fully loaded car pull this much extra mass up the hill? */
function canPull(car, trailerKg) {
  const load = loadedMass(car);
  const M = load + trailerKg;
  const startOk = driveForce(car, 0.5, load, COS).f >= TOW.startMargin * hillNeed(car, M, 0);
  const climbOk = CLIMB < car.vMax && driveForce(car, CLIMB, load, COS).f >= hillNeed(car, M, CLIMB);
  return startOk && climbOk;
}

/** Heaviest extra mass the motors could pull up the hill. -1 = can't even climb loaded. */
function maxPullKg(car) {
  if (!canPull(car, 0)) return -1;
  let lo = 0, hi = 20000;
  if (canPull(car, hi)) return hi;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (canPull(car, mid)) lo = mid; else hi = mid;
  }
  return lo;
}

/** Speeds (every 0.1 s, for 12 s) as the car tries to climb with a load. */
function climbTrace(car, trailerKg) {
  const load = loadedMass(car);
  const M = load + trailerKg;
  const mEff = M * VEHICLE.rotInertia;
  const vCap = (TOW.climbKmh + 10) / 3.6; // a car that passes cruises a bit above the minimum speed
  const out = [0];
  let v = 0;
  for (let i = 0; i < 120; i++) {
    const a = (driveForce(car, v, load, COS).f - hillNeed(car, M, v)) / mEff;
    v = Math.min(vCap, Math.max(0, v + a * 0.1));
    out.push(v);
  }
  return out;
}

/** Is the car heavy enough to control this trailer? (A much heavier trailer pushes the car around.) */
function canControl(car, trailerKg) {
  return trailerKg <= TOW.maxTrailerRatio * loadedMass(car) + 1e-9;
}

/**
 * Towing test. Loads get heavier (same list as the targets) until the car can't climb the hill,
 * or the load is too heavy for the car to control.
 * level = index into TOW_LEVELS of the heaviest load it passed (-1 = can't climb at all).
 * Each try says why it failed: 'heavy' (too heavy to control) or 'weak' (can't climb).
 */
export function runTowTest(car) {
  const pull = maxPullKg(car);
  const maxKg = pull < 0 ? -1 : Math.min(pull, TOW.maxTrailerRatio * loadedMass(car));
  const tries = [];
  let level = -1;
  for (let i = 0; i < TOW_LEVELS.length; i++) {
    const lvl = TOW_LEVELS[i];
    if (!canControl(car, lvl.mass)) {
      tries.push({ level: i, ok: false, why: 'heavy', speeds: [0] });
      break;
    }
    const ok = canPull(car, lvl.mass);
    tries.push({ level: i, ok, why: ok ? '' : 'weak', speeds: climbTrace(car, lvl.mass) });
    if (!ok) break;
    level = i;
  }
  return { level, maxKg, loaded: loadedMass(car), tries };
}

/** Run all three tests on a design. */
export function runAllTests(design) {
  const car = buildVehicle(design);
  const accel = runSpeedTest(car);
  const drive = runCycle(car, DRIVE);
  const tow = runTowTest(car);
  return { car, accel, drive, tow, cost: car.totalCost };
}

/** The numbers students see (no long traces, so it can be saved). */
export function summarize(r) {
  return {
    accel: r.accel.time,
    topSpeed: r.accel.topSpeed,
    kwhPerKm: r.drive.kwhPerKm,
    range: r.drive.range,
    cost: r.cost,
    seats: r.car.seats,
    suitcases: r.car.suitcases,
    tow: r.tow.level,
    towKg: r.tow.maxKg,
    mass: r.car.totalMass,
    body: r.car.body.id,
    keptUp: r.drive.keptUp && r.accel.reached,
  };
}

/** Every possible design (looks are left at the default). */
export function allDesigns() {
  const out = [];
  for (const body of BODIES) {
    const [sMin, sMax] = seatRange(body);
    for (const shape of SHAPES) for (let seats = sMin; seats <= sMax; seats++) {
      const maxB = maxBattery(body, seats);
      for (const m of MOTORS) for (const d of DRIVES) {
        for (let b = BATTERY.min; b <= maxB; b += BATTERY.step) {
          out.push({ ...DEFAULT_DESIGN, body: body.id, shape: shape.id, seats, motor: m.id, drive: d.id, battery: b });
        }
      }
    }
  }
  return out;
}

/**
 * Record cars: test every possible design and keep the very best at one
 * single thing (fully min/maxed, no other rules). Ties go to the cheaper car.
 * Slow (thousands of cars), so it is run by tools/make-records.mjs, not in the browser.
 */
export function findRecordCars() {
  const tested = allDesigns()
    .map((d) => ({ design: d, summary: summarize(runAllTests(d)) }))
    .filter((x) => x.summary.keptUp);
  const EPS = 1e-9;
  // better(a, b): is a better than b? Compare one number, then break ties.
  const by = (key, low, ...ties) => (a, b) => {
    const d = low ? b[key] - a[key] : a[key] - b[key];
    if (Math.abs(d) > EPS * Math.max(1, Math.abs(a[key]))) return d > 0;
    for (const t of ties) { const r = t(a, b); if (r !== null) return r; }
    return false;
  };
  const cheaper = (a, b) => (Math.abs(a.cost - b.cost) > EPS ? a.cost < b.cost : null);
  const lessEnergy = (a, b) => (Math.abs(a.kwhPerKm - b.kwhPerKm) > EPS ? a.kwhPerKm < b.kwhPerKm : null);
  const quicker = (a, b) => (Math.abs(a.accel - b.accel) > EPS ? a.accel < b.accel : null);
  const moreBags = (a, b) => (a.suitcases !== b.suitcases ? a.suitcases > b.suitcases : null);
  const pick = (better) => tested.reduce((best, x) => (better(x.summary, best.summary) ? x : best));
  return {
    fastest:  pick(by('topSpeed', false, quicker, cheaper)),
    range:    pick(by('range', false, cheaper)),
    cheapest: pick(by('cost', true, lessEnergy)),
    room:     pick(by('seats', false, moreBags, cheaper)),
  };
}

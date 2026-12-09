// =============================================================================
//  SIMPLE VEHICLE MODEL
//  A single "point mass" car that only moves forward/backward. It is the same
//  idea as a Simulink longitudinal vehicle model, made very simple.
// =============================================================================
import { CHASSIS, MOTORS, DRIVES, DRAG, BATTERY, TIRES, VEHICLE } from './data.js';
import { DRIVE } from './cycles.js';

const KMH100 = 100 / 3.6; // 27.78 m/s

export const findChassis = (id) => CHASSIS.find((c) => c.id === id) ?? CHASSIS[0];
export const findMotor = (id) => MOTORS.find((m) => m.id === id) ?? MOTORS[0];
export const findDrive = (id) => DRIVES.find((d) => d.id === id) ?? DRIVES[0];

export function batteryCost(kwh) {
  const over = Math.max(0, kwh - BATTERY.bigPackStart);
  return BATTERY.baseCost + BATTERY.costPerKwh * kwh + BATTERY.bigPackCost * over * over;
}

function tireCostEach(size) {
  const d = size - 15;
  return TIRES.costBase + TIRES.costLinear * d + TIRES.costSquare * d * d;
}

/** Turn a design (the student's choices) into numbers the model can use. */
export function buildVehicle(design) {
  const chassis = findChassis(design.chassis);
  const motor = findMotor(design.motor);
  const drive = findDrive(design.drive);
  const nMotors = drive.motors;
  const kwh = Math.max(BATTERY.min, Math.min(design.battery, chassis.maxBattery));
  const tire = chassis.tire;

  const mass = {
    chassis: chassis.mass + 4 * (TIRES.massBase + TIRES.massPerInch * tire),
    motors: nMotors * motor.mass,
    battery: BATTERY.baseMass + BATTERY.kgPerKwh * kwh,
    driver: VEHICLE.driverMass,
  };
  const totalMass = Object.values(mass).reduce((a, b) => a + b, 0);

  const cost = {
    chassis: chassis.cost + 4 * tireCostEach(tire),
    motors: nMotors * motor.cost,
    battery: batteryCost(kwh),
  };
  const totalCost = Object.values(cost).reduce((a, b) => a + b, 0);

  const d = tire - 15;
  return {
    design: { chassis: chassis.id, motor: motor.id, drive: drive.id, battery: kwh },
    chassis, motor, drive, nMotors,
    mass, totalMass, cost, totalCost,
    kwh,
    usableKwh: kwh * BATTERY.usable,
    motorKw: nMotors * motor.power,
    packKw: kwh * BATTERY.kwPerKwh,
    torque: nMotors * motor.torque,
    cda: DRAG[chassis.drag].cda,
    crr: TIRES.rollBase + TIRES.rollPerInch * d,
    mu: TIRES.gripBase + TIRES.gripPerInch * d,
    wheelR: (tire * 0.0254) / 2 + TIRES.sidewall,
    eff: VEHICLE.drivetrainEff - VEHICLE.extraMotorLoss * (nMotors - 1),
    gripShare: drive.gripShare,
  };
}

function resistForce(car, v) {
  const drag = 0.5 * VEHICLE.rho * car.cda * v * v;
  const roll = v > 0.05 ? car.crr * car.totalMass * VEHICLE.g : 0;
  return drag + roll;
}

/** Biggest push the wheels can give at speed v, and what is limiting it. */
function driveForce(car, v) {
  const usableKw = Math.min(car.motorKw, car.packKw);
  const fTorque = (car.torque * VEHICLE.gear * car.eff) / car.wheelR;
  const fPower = (usableKw * 1000 * car.eff) / Math.max(v, 0.1);
  const fGrip = car.mu * car.totalMass * VEHICLE.g * car.gripShare;
  const f = Math.min(fTorque, fPower, fGrip);
  let limit = 'torque';
  if (f === fGrip) limit = 'grip';
  else if (f === fPower) limit = car.packKw < car.motorKw ? 'battery' : 'power';
  return { f, limit };
}

/** 0-100 km/h test. Returns time and a speed trace every 0.1 s. */
export function run0to100(car) {
  const dt = 0.05;
  const mEff = car.totalMass * VEHICLE.rotInertia;
  let v = 0, t = 0, x = 0;
  const trace = [{ t: 0, v: 0, x: 0 }];
  const limits = { grip: 0, torque: 0, power: 0, battery: 0 };
  while (v < KMH100 && t < 60) {
    const { f, limit } = driveForce(car, v);
    const a = (f - resistForce(car, v)) / mEff;
    if (a <= 0) break; // can never reach 100 km/h
    limits[limit] += dt;
    const vNew = Math.min(v + a * dt, KMH100);
    x += ((v + vNew) / 2) * dt;
    v = vNew;
    t += dt;
    if (Math.round(t / dt) % 2 === 0 || v >= KMH100) trace.push({ t, v, x });
  }
  const reached = v >= KMH100 - 1e-6;
  const total = Object.values(limits).reduce((a, b) => a + b, 0) || 1;
  return {
    time: reached ? t : Infinity,
    reached,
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

/** Run both tests on a design. */
export function runAllTests(design) {
  const car = buildVehicle(design);
  const accel = run0to100(car);
  const drive = runCycle(car, DRIVE);
  return { car, accel, drive, cost: car.totalCost };
}

/** The 4 numbers students see (no long traces, so it can be saved). */
export function summarize(r) {
  return {
    accel: r.accel.time,
    kwhPerKm: r.drive.kwhPerKm,
    range: r.drive.range,
    cost: r.cost,
    mass: r.car.totalMass,
    keptUp: r.drive.keptUp && r.accel.reached,
  };
}

/** Every possible design (about 100). */
export function allDesigns() {
  const out = [];
  for (const c of CHASSIS) for (const m of MOTORS) for (const d of DRIVES) {
    for (let b = BATTERY.min; b <= c.maxBattery; b += BATTERY.step) {
      out.push({ chassis: c.id, motor: m.id, drive: d.id, battery: b });
    }
  }
  return out;
}

/**
 * Record cars: test every possible design and keep the very best at each
 * single thing (fully min/maxed, no other rules). Ties go to the cheaper car.
 */
export function findRecordCars() {
  const tested = allDesigns()
    .map((d) => ({ design: d, summary: summarize(runAllTests(d)) }))
    .filter((x) => x.summary.keptUp);
  const pick = (better) => tested.reduce((best, x) => (better(x.summary, best.summary) ? x : best));
  const tie = (a, b) => a.cost < b.cost;
  return {
    fastest: pick((a, b) => a.accel < b.accel - 1e-9 || (Math.abs(a.accel - b.accel) < 1e-9 && tie(a, b))),
    efficient: pick((a, b) => a.kwhPerKm < b.kwhPerKm - 1e-12 || (Math.abs(a.kwhPerKm - b.kwhPerKm) < 1e-12 && tie(a, b))),
    range: pick((a, b) => a.range > b.range + 1e-9 || (Math.abs(a.range - b.range) < 1e-9 && tie(a, b))),
    cheapest: pick((a, b) => a.cost < b.cost - 1e-9 || (Math.abs(a.cost - b.cost) < 1e-9 && a.kwhPerKm < b.kwhPerKm)),
  };
}

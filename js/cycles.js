// =============================================================================
//  DRIVE CYCLES
//  Students only see one combined "energy test" (DRIVE, at the bottom).
//  Simplified speed traces (one point per second, in m/s).
//  They are built from short "trips" and are shaped like the US EPA city (UDDS)
//  and highway (HWFET) test cycles, with similar length, average and top speed.
//  To use real EPA data instead, replace CITY / HIGHWAY with arrays of m/s.
// =============================================================================

const KMH = 1 / 3.6;

// Build a 1 Hz trace from a list of steps:
//   { to: km/h, rate: m/s^2 }  speed up/slow down to a speed
//   { hold: seconds, wiggle: km/h }  stay at the current speed (with a gentle wobble)
function buildCycle(steps) {
  const out = [0];
  let v = 0;
  for (const s of steps) {
    if (s.to !== undefined) {
      const target = s.to * KMH;
      const rate = s.rate ?? 1.2;
      while (Math.abs(target - v) > 1e-6) {
        const dv = Math.sign(target - v) * Math.min(rate, Math.abs(target - v));
        v += dv;
        out.push(v);
      }
    } else if (s.hold !== undefined) {
      const base = v;
      const w = (s.wiggle ?? 0) * KMH;
      for (let i = 1; i <= s.hold; i++) {
        const val = base + w * Math.sin((i / s.hold) * Math.PI * 2);
        out.push(Math.max(0, val));
      }
      v = base;
    }
  }
  return out;
}

// One city "trip": speed up, cruise, brake, wait at a stop sign.
// City speed limit is 60 km/h, highway is 100 km/h.
const trip = (kmh, cruise, stop, wiggle = 3) => [
  { to: kmh, rate: 1.1 },
  { hold: cruise, wiggle },
  { to: 0, rate: 1.3 },
  { hold: stop },
];

export const CITY = buildCycle([
  { hold: 20 },
  ...trip(48, 35, 15),
  { to: 57, rate: 1.0 }, { hold: 90, wiggle: 3 }, { to: 0, rate: 1.3 }, { hold: 20 },
  ...trip(40, 30, 20),
  ...trip(55, 45, 15),
  ...trip(30, 20, 25),
  ...trip(50, 60, 20),
  ...trip(35, 25, 15),
  ...trip(55, 50, 25),
  ...trip(45, 40, 20),
  ...trip(25, 15, 20),
  ...trip(50, 55, 20),
  ...trip(40, 35, 15),
  ...trip(55, 40, 20),
  ...trip(45, 50, 15),
  ...trip(50, 45, 20),
  ...trip(40, 30, 25),
]);

export const HIGHWAY = buildCycle([
  { hold: 5 },
  { to: 60, rate: 0.9 }, { hold: 30, wiggle: 3 },
  { to: 80, rate: 0.6 }, { hold: 90, wiggle: 4 },
  { to: 95, rate: 0.4 }, { hold: 80, wiggle: 2 },
  { to: 75, rate: 0.5 }, { hold: 60, wiggle: 4 },
  { to: 90, rate: 0.4 }, { hold: 120, wiggle: 3 },
  { to: 70, rate: 0.5 }, { hold: 60, wiggle: 4 },
  { to: 85, rate: 0.4 }, { hold: 100, wiggle: 3 },
  { to: 95, rate: 0.3 }, { hold: 60, wiggle: 2 },
  { to: 0, rate: 1.2 }, { hold: 5 },
]);

// The one "energy test" drive the students see: the stop-and-go part,
// then the fast steady part, back to back (about 29 km).
export const DRIVE = CITY.concat(HIGHWAY.slice(1));
export const CITY_END = CITY.length - 1; // index in DRIVE where the highway part starts

export function cycleStats(trace) {
  const dist = trace.reduce((s, v) => s + v, 0); // 1 s steps
  return {
    seconds: trace.length - 1,
    km: dist / 1000,
    avgKmh: (dist / (trace.length - 1)) * 3.6,
    maxKmh: Math.max(...trace) * 3.6,
  };
}

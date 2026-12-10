// =============================================================================
//  COMPONENT CATALOG
//  This is the file to edit if you want to change parts, prices or masses.
//  All numbers are invented but realistic. Units are in the comments.
//  After changing numbers here, run:  node tools/make-records.mjs
//  (it finds the record cars again and saves them in js/records.js)
// =============================================================================

// Size classes (first choice in the Body tab)
//   roomyKwh   = a battery up to this size fits easily. Bigger ones must be squeezed in with
//                special parts and extra cooling: TIGHT_FIT.kwhCost x (kWh over roomyKwh)^2 dollars.
//   largeMotor = extra $ for each large motor (squeezing it in, stronger mounts and cooling)
export const SIZES = [
  { id: 'small',   name: '2-door',    blurb: 'Small and light',     roomyKwh: 45,  largeMotor: 5000 },
  { id: 'mid',     name: 'Mid-size',  blurb: 'A family car',        roomyKwh: 70,  largeMotor: 2500 },
  { id: 'full',    name: 'Full-size', blurb: 'Big and roomy',       roomyKwh: 110, largeMotor: 0 },
  { id: 'utility', name: 'Cargo',     blurb: 'Built to carry lots', roomyKwh: 160, largeMotor: 0 },
];
export const TIGHT_FIT = { kwhCost: 12 }; // $ x (kWh over roomy)^2

// Car bodies. Each size class has two types.
//   mass, cost  = body with its 4 wheels (no seats, motors or battery), kg and $
//   drag        = how hard the air pushes on it, 1 (slippery) to 10 (like a wall), before the shape choice
//   tire        = rim size in inches (students never see this)
//   rows        = how many seats fit in each row. More seats than the first row holds = an extra row.
//   battery     = biggest battery (kWh) for 1 row, 2 rows, 3 rows of seats
// How many suitcases fit is measured from the drawing (see js/layout.js).
export const BODIES = [
  { id: 'hatch', size: 'small', name: 'Hatchback', mass: 1000, cost: 15000, drag: 4, tire: 17,
    rows: [2, 2], battery: [90, 60] },
  { id: 'coupe', size: 'small', name: 'Coupe', mass: 980, cost: 17000, drag: 3, tire: 18,
    rows: [2, 2], battery: [100, 65] },
  { id: 'midsuv', size: 'mid', name: 'SUV', mass: 1300, cost: 22000, drag: 6, tire: 19,
    rows: [2, 3], battery: [100, 90] },
  { id: 'midsedan', size: 'mid', name: 'Sedan', mass: 1150, cost: 19000, drag: 4, tire: 18,
    rows: [2, 3], battery: [90, 80] },
  { id: 'fullsuv', size: 'full', name: 'SUV', mass: 1550, cost: 28000, drag: 7, tire: 20,
    rows: [2, 3, 3], battery: [130, 120, 100] },
  { id: 'fullsedan', size: 'full', name: 'Sedan', mass: 1350, cost: 25000, drag: 5, tire: 19,
    rows: [2, 3], battery: [110, 100] },
  { id: 'van', size: 'utility', name: 'Van', mass: 1600, cost: 26000, drag: 8, tire: 17,
    rows: [2, 3, 3], battery: [180, 150, 120] },
  { id: 'pickup', size: 'utility', name: 'Pickup', mass: 1750, cost: 30000, drag: 9, tire: 20,
    rows: [2, 3], battery: [160, 140] },
];

// Body shape: changes the look, the price and the drag number.
// (in order of price, cheapest first)
export const SHAPES = [
  { id: 'boxy',   name: 'Boxy',   drag: +1, cost: 0,    blurb: 'Simple and cheap' },
  { id: 'curvy',  name: 'Curvy',  drag: -1, cost: 1500, blurb: 'Smooth and round' },
  { id: 'sporty', name: 'Sporty', drag: -2, cost: 9000, blurb: 'Low and sleek' },
];

// Drag number (1-10) -> CdA (drag coefficient x frontal area, m^2)
export const DRAG = {
  min: 1,
  max: 10,
  cdaBase: 0.35,     // CdA = cdaBase + cdaPerPoint x drag number
  cdaPerPoint: 0.1,  // so drag 1 = 0.45 m^2 (sleek sports car), drag 10 = 1.35 m^2 (big pickup)
};

// Each seat
export const SEAT = { mass: 20, cost: 500 }; // kg, $

// Motors. power in kW, torque in N*m, mass in kg, cost in $ (each motor)
// There is no speed limit: top speed is where the motors' push equals the air's push.
export const MOTORS = [
  { id: 'small',  name: 'Small',  power: 80,  torque: 200, mass: 35, cost: 2000 },
  { id: 'medium', name: 'Medium', power: 150, torque: 320, mass: 55, cost: 3500 },
  { id: 'large',  name: 'Large',  power: 250, torque: 450, mass: 85, cost: 6000 },
];

// Drive layouts. fwd = 1 motor on the front wheels. awd = 1 front + 1 back.
export const DRIVES = [
  { id: 'fwd', name: '1 motor', sub: 'Front-wheel drive', motors: 1, gripShare: 0.50, regenEff: 0.50 },
  { id: 'awd', name: '2 motors', sub: 'All-wheel drive', motors: 2, gripShare: 1.00, regenEff: 0.70 },
];
// gripShare = fraction of the car's weight on the driven wheels while speeding up
// (front-wheel drive loses grip because weight shifts to the back).
// regenEff = fraction of braking energy put back in the battery
// (2 motors can brake with all 4 wheels, so they catch more energy).

// Battery pack (slider in kWh)
export const BATTERY = {
  min: 20,            // kWh
  step: 5,            // kWh
  kgPerKwh: 6.5,      // pack mass per kWh
  baseMass: 20,       // kg: case, wiring, cooling
  kwPerKwh: 4,        // max pack power = 4 kW for every kWh (bigger pack = more power)
  costPerKwh: 140,    // $
  baseCost: 1500,     // $: battery management system, case
  bigPackStart: 100,  // kWh: above this, packs get extra expensive...
  bigPackCost: 4,     // ...$4 x (kWh over 100)^2 for extra cooling and structure
  usable: 0.9,        // fraction of energy we let the driver use
};

// Towing test: drive up a steep hill with every seat full and every suitcase packed.
// The load gets heavier until the car can't do it.
export const TOW = {
  grade: 0.15,        // 15% hill (15 m up for every 100 m along)
  climbKmh: 60,       // minimum speed: must be able to keep going up the hill at 60 km/h
  startMargin: 1.15,  // must have 15% extra push to get going from a stop on the hill
  maxTrailerRatio: 1.25, // a trailer can weigh at most 1.25x the loaded car, or it pushes the car around
  personMass: 75,     // kg per person
  suitcaseMass: 18,   // kg per suitcase
};

// Towing loads, lightest to heaviest (mass includes the trailer). Used for targets and the test.
export const TOW_LEVELS = [
  { id: 'none',     name: 'Nothing',       icon: '🧍', mass: 0 },
  { id: 'trailer',  name: 'Small trailer', icon: '📦', mass: 350 },
  { id: 'dirtbike', name: 'Dirt bike',     icon: '🏍️', mass: 500 },
  { id: 'jetski',   name: 'Jet ski',       icon: '🌊', mass: 800 },
  { id: 'boat',     name: 'Boat',          icon: '🛥️', mass: 1800 },
  { id: 'rv',       name: 'RV',            icon: '🏕️', mass: 3200 },
];

// Tires (size comes from the body)
export const TIRES = {
  sidewall: 0.11,            // m of rubber between rim and road
  massBase: 9,               // kg per tire = massBase + massPerInch x size
  massPerInch: 0.9,
  costBase: 80,              // $ per tire = costBase + costLinear x (size-15) + costSquare x (size-15)^2
  costLinear: 30,
  costSquare: 8,
  gripBase: 0.90,            // friction coefficient at 15"
  gripPerInch: 0.02,
  rollBase: 0.010,           // rolling resistance coefficient at 15"
  rollPerInch: 0.0005,
};

// Whole-car constants
export const VEHICLE = {
  driverMass: 75,        // kg
  gear: 9,               // motor turns 9 times for every wheel turn
  g: 9.81,               // m/s^2
  rho: 1.2,              // air density kg/m^3
  rotInertia: 1.05,      // extra "mass" from spinning wheels and motors
  drivetrainEff: 0.88,   // battery -> wheels efficiency with one motor
  extraMotorLoss: 0.01,  // efficiency lost for the second motor
  regenPackLimit: 0.5,   // pack can only take back half of its max power
  auxKw: 0.3,            // kW for lights, screens, fans
};

// Looks only: these never change how the car drives.
export const WHEEL_STYLES = [
  { id: 'classic', name: 'Classic' },
  { id: 'sport',   name: 'Sport' },
  { id: 'aero',    name: 'Aero' },
  { id: 'turbine', name: 'Turbine' },
  { id: 'offroad', name: 'Off-road' },
];
export const SWATCHES = ['#FFBD38', '#111111', '#ffffff', '#e23b3b', '#2f6fde', '#22a35a', '#9b5de5', '#ff7a1a'];

export const DEFAULT_DESIGN = {
  body: 'midsedan',
  shape: 'curvy',
  seats: 5,
  motor: 'medium',
  drive: 'fwd',
  battery: 60,          // kWh
  color: '#FFBD38',
  accent: '#111111',
  wheels: 'classic',
};

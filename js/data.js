// =============================================================================
//  COMPONENT CATALOG
//  This is the file to edit if you want to change parts, prices or masses.
//  All numbers are invented but realistic. Units are in the comments.
// =============================================================================

// Drag rating -> CdA (drag coefficient x frontal area, m^2)
export const DRAG = {
  low:    { label: 'Low',    cda: 0.55 },
  medium: { label: 'Medium', cda: 0.75 },
  high:   { label: 'High',   cda: 1.10 },
};

// Car bodies. mass = body, seats, suspension, etc. (no motors or battery)
// tire = rim size in inches (fixed for each body; students don't change it)
export const CHASSIS = [
  {
    id: 'sedan', name: 'Sedan', mass: 1150, cost: 20000, drag: 'low', maxBattery: 80, tire: 18,
    blurb: 'Smooth shape slips through the air.',
  },
  {
    id: 'suv', name: 'SUV', mass: 1450, cost: 26000, drag: 'medium', maxBattery: 110, tire: 19,
    blurb: 'Big and roomy. Fits a big battery.',
  },
  {
    id: 'pickup', name: 'Pickup', mass: 1700, cost: 30000, drag: 'high', maxBattery: 130, tire: 20,
    blurb: 'Huge and heavy. Fits the biggest battery.',
  },
];

// Motors. power in kW, torque in N*m, mass in kg, cost in $ (each motor)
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
  kwPerKwh: 3,        // max pack power = 3 kW for every kWh (bigger pack = more power)
  costPerKwh: 140,    // $
  baseCost: 1500,     // $: battery management system, case
  bigPackStart: 80,   // kWh: above this, packs get extra expensive...
  bigPackCost: 6,     // ...$6 x (kWh over 80)^2 for extra cooling and structure
  usable: 0.9,        // fraction of energy we let the driver use
};

// Tires (size comes from the chassis)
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

export const DEFAULT_DESIGN = {
  chassis: 'sedan',
  motor: 'medium',
  drive: 'fwd',
  battery: 60,    // kWh
};

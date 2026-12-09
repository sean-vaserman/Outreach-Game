// =============================================================================
//  CAR DRAWING (side view, facing right)
//  The car is put together from the student's parts:
//  body shape (chassis, which also sets the wheel size), motors on the
//  axles, battery in the floor.
//  Drawing space: 600 x 260, ground at y = 230.
// =============================================================================
import { buildVehicle } from './physics.js';

const GROUND = 230;
const YELLOW = '#FFBD38';
const INK = '#111';

// Body outlines: points from the back-bottom, over the roof, to the front-bottom.
// The wheel arches along the bottom are added in code. Bottom of body is y = 200.
const BODIES = {
  sedan: {
    rear: 150, front: 450,
    outline: [[45, 200], [40, 172], [58, 148], [150, 140], [228, 97], [360, 93], [440, 140], [530, 152], [558, 175], [555, 200]],
    windows: ['M 172 140 L 236 104 L 300 101 L 300 140 Z', 'M 310 140 L 310 101 L 355 100 L 422 140 Z'],
    head: [546, 160], tail: [46, 165],
  },
  suv: {
    rear: 155, front: 445,
    outline: [[55, 200], [50, 150], [62, 84], [80, 76], [380, 75], [452, 128], [535, 138], [550, 168], [545, 200]],
    windows: ['M 80 130 L 88 90 L 200 88 L 200 130 Z', 'M 210 130 L 210 88 L 300 87 L 300 130 Z', 'M 310 130 L 310 87 L 372 86 L 430 130 Z'],
    head: [538, 148], tail: [56, 120],
  },
  pickup: {
    rear: 140, front: 460,
    outline: [[35, 200], [30, 140], [270, 140], [276, 78], [290, 72], [390, 72], [452, 128], [552, 136], [570, 165], [565, 200]],
    windows: ['M 292 128 L 292 85 L 345 83 L 345 128 Z', 'M 355 128 L 355 83 L 386 82 L 432 128 Z'],
    head: [560, 146], tail: [33, 150],
    extra: '<path d="M 270 140 L 270 196" stroke="#111" stroke-width="3" opacity=".5"/>',
  },
};

/** Wheel radius on screen, from tire size in inches. */
function wheelRadius(tire) {
  return 30 + (tire - 15) * 2;
}

function wheelSvg(x, cy, r, tire, cls) {
  const rim = 13 + (tire - 15) * 1.6;
  let spokes = '';
  for (let i = 0; i < 5; i++) {
    const a = (i * 72 * Math.PI) / 180;
    spokes += `<line x1="0" y1="0" x2="${(Math.cos(a) * rim * 0.9).toFixed(1)}" y2="${(Math.sin(a) * rim * 0.9).toFixed(1)}"/>`;
  }
  return `
  <g class="${cls}" transform="translate(${x} ${cy})">
    <circle r="${r}" fill="#1b1b1b" stroke="${INK}" stroke-width="3"/>
    <g class="spin">
      <circle r="${rim}" fill="#c9c9c9" stroke="#777" stroke-width="2"/>
      <g stroke="#777" stroke-width="4" stroke-linecap="round">${spokes}</g>
      <circle r="4" fill="#555"/>
    </g>
  </g>`;
}

function motorSvg(cx, cy, size) {
  const s = size;
  return `
  <g transform="translate(${cx} ${cy})">
    <rect x="${-s / 2}" y="${-s / 2}" width="${s}" height="${s}" rx="5" fill="#3b82f6" stroke="${INK}" stroke-width="2.5"/>
    <path d="M ${s * 0.08} ${-s * 0.34} L ${-s * 0.2} ${s * 0.04} L ${-s * 0.01} ${s * 0.04} L ${-s * 0.1} ${s * 0.34} L ${s * 0.22} ${-s * 0.06} L ${s * 0.02} ${-s * 0.06} Z" fill="#fff"/>
  </g>`;
}

/**
 * Returns SVG markup (a <g>) for the whole car.
 * opts.xray: show motors and battery inside the car (default true)
 */
export function carSvg(design, opts = {}) {
  const xray = opts.xray !== false;
  const car = buildVehicle(design);
  const body = BODIES[car.chassis.id] ?? BODIES.sedan;
  const tire = car.chassis.tire;
  const r = wheelRadius(tire);
  const R = r + 7; // wheel arch
  const lift = 30 - r; // bigger wheels lift the body

  let d = `M ${body.outline[0][0]} ${body.outline[0][1]}`;
  for (const [x, y] of body.outline.slice(1)) d += ` L ${x} ${y}`;
  d += ` L ${body.front + R} 200 A ${R} ${R} 0 0 0 ${body.front - R} 200`;
  d += ` L ${body.rear + R} 200 A ${R} ${R} 0 0 0 ${body.rear - R} 200 Z`;

  // Battery in the floor: length grows with kWh (max 130 kWh fills the space)
  const span = body.front - R - (body.rear + R) - 12;
  const battW = Math.max(24, span * (car.kwh / 130));
  const battX = (body.rear + body.front) / 2 - battW / 2;
  const cells = Math.max(1, Math.round(car.kwh / 10));
  let cellLines = '';
  for (let i = 1; i < cells; i++) {
    const x = battX + (battW * i) / cells;
    cellLines += `<line x1="${x.toFixed(1)}" y1="181" x2="${x.toFixed(1)}" y2="195"/>`;
  }

  const motorSize = { small: 20, medium: 25, large: 31 }[car.motor.id] ?? 24;
  const motorY = 200 - R - motorSize / 2 - 2;

  return `
<g class="car">
  <ellipse cx="300" cy="${GROUND + 4}" rx="270" ry="9" fill="#000" opacity=".35"/>
  <g class="car-body" transform="translate(0 ${lift})">
    <path d="${d}" fill="${YELLOW}" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
    ${body.windows.map((w) => `<path d="${w}" fill="#26323d" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>`).join('')}
    ${body.extra ?? ''}
    <ellipse cx="${body.head[0]}" cy="${body.head[1]}" rx="9" ry="6" fill="#fffbe6" stroke="${INK}" stroke-width="2"/>
    <rect x="${body.tail[0] - 3}" y="${body.tail[1] - 7}" width="9" height="14" rx="3" fill="#e23b3b" stroke="${INK}" stroke-width="2"/>
    ${xray ? `
    <g class="xray">
      <rect x="${battX.toFixed(1)}" y="179" width="${battW.toFixed(1)}" height="18" rx="4" fill="#22c55e" stroke="${INK}" stroke-width="2.5"/>
      <g stroke="#14532d" stroke-width="2">${cellLines}</g>
      ${car.nMotors > 1 ? motorSvg(body.rear, motorY, motorSize) : ''}
      ${motorSvg(body.front, motorY, motorSize)}
    </g>` : ''}
  </g>
  ${wheelSvg(body.rear, GROUND - r, r, tire, 'wheel wheel-rear')}
  ${wheelSvg(body.front, GROUND - r, r, tire, 'wheel wheel-front')}
</g>`;
}

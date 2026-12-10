// =============================================================================
//  BODY SHAPES AND CABIN LAYOUT
//  Shared by the drawings and the physics, so the number of suitcases
//  is always exactly the number that fit in the picture.
// =============================================================================
import { BODIES } from './data.js';

// Body geometry in the side view (car facing right). Bottom of the body is y = 200.
//  style: sedan (trunk), hatch (sloped back), box (SUV), van, pickup
//  rear/front: ends of the car. axleR/axleF: wheel centres.
//  roofY, beltY (bottom of the windows), hoodY, noseY: heights.
//  ws/wsTop: bottom/top of the windshield. roofRear: where the roof ends at the back.
//  row1: x of the front seats, pitch: space between rows. width: for the views from above/below.
//  cargoBack: how far in from the back the cargo space starts (default 16 for a trunk, 12 otherwise).
//  stack: how many suitcases high the cargo space is (a hatchback's tall back fits 2 layers).
export const GEO = {
  hatch:     { style: 'hatch',  rear: 95, front: 505, axleR: 170, axleF: 425, roofY: 92, beltY: 134, hoodY: 136, noseY: 142, tailY: 130, roofRear: 142, wsTop: 315, ws: 382, row1: 300, pitch: 78, width: 150, stack: 2 },
  coupe:     { style: 'sedan',  rear: 80, front: 520, axleR: 160, axleF: 432, roofY: 100, beltY: 136, hoodY: 139, noseY: 144, deckY: 134, rg: 172, roofRear: 252, cargoBack: 34, wsTop: 332, ws: 404, row1: 306, pitch: 70, width: 150 },
  midsedan:  { style: 'sedan',  rear: 65, front: 535, axleR: 155, axleF: 440, roofY: 92, beltY: 136, hoodY: 138, noseY: 144, deckY: 132, rg: 145, roofRear: 215, cargoBack: 26, wsTop: 345, ws: 412, row1: 322, pitch: 82, width: 160 },
  midsuv:    { style: 'box',    rear: 70, front: 530, axleR: 155, axleF: 440, roofY: 80, beltY: 130, hoodY: 130, noseY: 138, roofRear: 84, wsTop: 362, ws: 428, row1: 325, pitch: 86, width: 174 },
  fullsedan: { style: 'sedan',  rear: 50, front: 550, axleR: 150, axleF: 452, roofY: 90, beltY: 134, hoodY: 136, noseY: 142, deckY: 130, rg: 132, roofRear: 208, cargoBack: 30, wsTop: 356, ws: 428, row1: 335, pitch: 86, width: 166 },
  fullsuv:   { style: 'box',    rear: 40, front: 560, axleR: 140, axleF: 462, roofY: 70, beltY: 126, hoodY: 124, noseY: 134, roofRear: 52, wsTop: 382, ws: 448, row1: 350, pitch: 86, width: 176 },
  van:       { style: 'van',    rear: 40, front: 560, axleR: 135, axleF: 458, roofY: 62, beltY: 126, hoodY: 134, noseY: 142, roofRear: 50, wsTop: 402, ws: 482, row1: 375, pitch: 90, width: 180 },
  pickup:    { style: 'pickup', rear: 20, front: 580, axleR: 120, axleF: 470, roofY: 72, beltY: 126, hoodY: 122, noseY: 130, cabBack: [292, 214], wsTop: 392, ws: 452, row1: 355, pitch: 82, width: 180 },
};

// Views from above/below: car centred on y = 110, cabin floor inset from the sides.
export const TOP = { cy: 110, inset: 11 };
// One suitcase, seen from above: BAG.l along the car, BAG.w across it (drawing units).
export const BAG = { l: 28, w: 46 };
const SEAT_D = 36; // seat depth along the car

/** Which seat spots in a row are used. Empty spots can hold suitcases. */
function usedSpots(n, cap) {
  if (n >= cap) return [...Array(cap).keys()];
  if (cap === 3) return n === 1 ? [1] : [0, 2];
  return [0];
}

/**
 * Fill a box with as many suitcases as fit, in an even grid, centred.
 * canTurn: suitcases may also lie the long way (along the car) if that fits more.
 * A turned bag is marked rot: true; its cell is BAG.w along the car and BAG.l across.
 */
function fillGrid(out, x0, x1, y0, y1, canTurn = false) {
  const fit = (l, w) => [Math.floor((x1 - x0) / l), Math.floor((y1 - y0) / w)];
  let [cols, rows] = fit(BAG.l, BAG.w);
  let rot = false;
  if (canTurn) {
    const [c2, r2] = fit(BAG.w, BAG.l);
    if (c2 * r2 > cols * rows) { cols = c2; rows = r2; rot = true; }
  }
  if (cols < 1 || rows < 1) return;
  const cl = rot ? BAG.w : BAG.l, cw = rot ? BAG.l : BAG.w; // cell size along / across the car
  const ox = x0 + ((x1 - x0) - cols * cl) / 2;
  const oy = y0 + ((y1 - y0) - rows * cw) / 2;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) out.push({ x: ox + c * cl, y: oy + r * cw, rot });
}

/**
 * Where the seats and suitcases go (view from above).
 * rows = seats in each row, e.g. [2, 3]. Returns seats, bags (top-left corners) and the cabin size.
 */
export function cabinLayout(bodyId, rows) {
  const body = BODIES.find((b) => b.id === bodyId) ?? BODIES[0];
  const g = GEO[body.id];
  const cy = TOP.cy;
  const hw = g.width / 2;
  const innerW = 2 * (hw - TOP.inset) - 8;
  const y0 = cy - innerW / 2;
  const seats = [];
  const bags = [];
  rows.forEach((n, k) => {
    const cap = body.rows[k];
    const x = g.row1 - k * g.pitch;
    const space = innerW / cap;
    const used = usedSpots(n, cap);
    for (let s = 0; s < cap; s++) {
      const y = y0 + space * (s + 0.5);
      if (used.includes(s)) seats.push({ x, y, w: Math.min(40, space - 6), driver: k === 0 && s === 0 });
      // an empty seat spot: the seat and its legroom (up to the back of the row in front) hold suitcases
      else fillGrid(bags, x - SEAT_D / 2 - 4, x + g.pitch - SEAT_D / 2 - 8, y - space / 2 + 1, y + space / 2 - 1, true);
    }
  });
  const lastX = g.row1 - (rows.length - 1) * g.pitch;
  let x0, x1, cab = null;
  if (g.style === 'pickup') {
    cab = g.cabBack[rows.length - 1] ?? g.cabBack[0];
    x0 = g.rear + 14; x1 = cab - 14; // the open bed
  } else {
    x0 = g.rear + (g.cargoBack ?? (g.style === 'sedan' ? 16 : 12)) + 4;
    x1 = lastX - SEAT_D / 2 - 6;
  }
  const cargo = [];
  fillGrid(cargo, x0, x1, y0 + 2, y0 + innerW - 2);
  bags.push(...cargo);
  // A tall cargo space holds more layers: drawn on top, a little bit crooked.
  for (let layer = 1; layer < (g.stack ?? 1); layer++) {
    cargo.forEach((b, i) => bags.push({ x: b.x + 3 * layer, y: b.y - 4 * layer, layer, tilt: i % 2 ? -7 : 6 }));
  }
  return { seats, bags, cy, hw, innerW, cab };
}

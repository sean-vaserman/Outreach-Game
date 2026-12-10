// =============================================================================
//  CAR DRAWING
//  carSvg()       side view, facing right. Drawing space 600 x 260, ground at y = 230.
//  carTopSvg()    view from above (seats and suitcases). Drawing space 600 x 220.
//  carBottomSvg() view from below (battery and motors). Drawing space 600 x 220.
//  The car is put together from the student's choices: body, shape, seats,
//  motors, battery, colours and wheels.
// =============================================================================
import { buildVehicle } from './physics.js';
import { GEO, TOP, BAG, cabinLayout } from './layout.js';

const GROUND = 230;
const INK = '#111';
let uid = 0; // unique ids for clip paths (many cars can be on the page at once)

/** Geometry after the shape choice (curvy / boxy / sporty), seat rows and wheel size. */
function shaped(bodyId, shapeId, nRows, tire) {
  const g = { ...GEO[bodyId] ?? GEO.midsedan };
  if (g.style === 'pickup') g.cab = g.cabBack[nRows - 1] ?? g.cabBack[0];
  if (shapeId === 'sporty') {
    // lower and sleeker: a slightly lower roof, a raked windshield, a sloping back
    g.roofY += 5; g.wsTop -= 10; g.noseY += 6; g.hoodY += 4; g.beltY += 5;
    if (g.deckY) g.deckY += 4;
    if (g.style === 'sedan') { g.roofRear -= 14; g.rg -= 10; }
    if (g.style === 'hatch') g.roofRear -= 8;
    if (g.style === 'box' || g.style === 'van') g.roofRear += 16;
    g.radius = 20; g.winR = 10; g.lower = 4; g.archGap = 4; g.noseGap = 11;
  } else if (shapeId === 'boxy') {
    g.roofY -= 4; g.wsTop += Math.round((g.ws - g.wsTop) * 0.3); g.noseY -= 6; g.hoodY -= 2;
    if (g.style === 'sedan' || g.style === 'hatch') g.roofRear += 12;
    g.radius = 4; g.winR = 3; g.lower = 0;
  } else {
    g.radius = 30; g.winR = 14; g.arch = 7; g.lower = 2;
  }
  // wheels: bigger wheels lift the body. Keep the hood and trunk well above the wheel arches.
  g.r = wheelRadius(tire);
  g.R = g.r + (g.archGap ?? 7) + g.lower; // wheel arch
  g.lift = 30 - g.r + g.lower;
  const archTop = 200 - g.R;
  g.noseY = Math.min(g.noseY, archTop - (g.noseGap ?? 18));
  g.hoodY = Math.min(g.hoodY, g.noseY - 2);
  if (g.deckY) g.deckY = Math.min(g.deckY, archTop - 20);
  if (g.tailY) g.tailY = Math.min(g.tailY, archTop - 24);
  return g;
}

const f1 = (n) => (Math.round(n * 10) / 10).toString();
const pt = (p) => `${f1(p[0])} ${f1(p[1])}`;
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const toward = (p, q, d) => {
  const L = dist(p, q) || 1;
  return [p[0] + ((q[0] - p[0]) * d) / L, p[1] + ((q[1] - p[1]) * d) / L];
};

/** Path through points with rounded corners (radius r). */
function roundPath(pts, r, closed = false) {
  const n = pts.length;
  let d = '';
  for (let i = 0; i < n; i++) {
    const p = pts[i];
    const cmd = i === 0 ? 'M' : ' L';
    if ((!closed && (i === 0 || i === n - 1)) || r <= 0) { d += `${cmd} ${pt(p)}`; continue; }
    const a = pts[(i - 1 + n) % n], b = pts[(i + 1) % n];
    const p1 = toward(p, a, Math.min(r, dist(p, a) / 2));
    const p2 = toward(p, b, Math.min(r, dist(p, b) / 2));
    d += `${cmd} ${pt(p1)} Q ${pt(p)} ${pt(p2)}`;
  }
  return closed ? `${d} Z` : d;
}

/** Top outline of the body, from the back bumper over the roof to the front bumper. */
function outlinePoints(g) {
  const { rear, front, roofY } = g;
  let back;
  if (g.style === 'sedan') back = [[rear, 200], [rear - 4, g.deckY + 16], [rear + 6, g.deckY], [g.rg, g.deckY - 2], [g.roofRear, roofY]];
  else if (g.style === 'hatch') back = [[rear, 200], [rear - 4, g.tailY + 14], [rear + 6, g.tailY], [g.roofRear, roofY]];
  else if (g.style === 'pickup') back = [[rear, 200], [rear, g.beltY], [g.cab, g.beltY], [g.cab, roofY + 4], [g.cab + 6, roofY]];
  else back = [[rear, 200], [rear - 3, roofY + 30], [g.roofRear, roofY]];
  const roofStart = back[back.length - 1][0];
  const arch = g.arch ? [[(roofStart + g.wsTop) / 2, roofY - g.arch]] : [];
  const nose = [[g.wsTop, roofY], [g.ws, g.hoodY], [front - 14, g.noseY], [front, g.noseY + 18], [front, 200]];
  return [...back, ...arch, ...nose];
}

/** x where a line (two points) reaches height y. */
function xAt(line, y) {
  const [[x1, y1], [x2, y2]] = line;
  return y2 === y1 ? x1 : x1 + ((y - y1) * (x2 - x1)) / (y2 - y1);
}

/** Side windows: one piece per gap between pillars. */
function windowPolys(g, nRows, maxRows) {
  const yt = g.roofY + 7, yb = g.beltY - 3;
  const aPillar = [[g.ws, g.hoodY], [g.wsTop, g.roofY]];
  let left;
  if (g.style === 'sedan') left = (y) => xAt([[g.rg, g.deckY - 2], [g.roofRear, g.roofY]], y) + 16;
  else if (g.style === 'hatch') left = (y) => xAt([[g.rear + 6, g.tailY], [g.roofRear, g.roofY]], y) + 14;
  else if (g.style === 'pickup') left = () => g.cab + 9;
  // SUVs and vans: keep a thick back pillar so the glass never reaches the back of the car
  else left = (y) => xAt([[g.rear + 24, g.beltY], [g.roofRear + 14 + g.radius * 0.4, g.roofY]], y);
  // Keep the front window a fixed distance (8 units) away from the windshield edge, measured
  // square to the windshield, so a very sloped windshield doesn't squeeze the gap to nothing.
  const sinA = (g.hoodY - g.roofY) / Math.hypot(g.ws - g.wsTop, g.hoodY - g.roofY);
  const aGap = 8 / sinA;
  const right = (y) => xAt(aPillar, y) - aGap;

  // pillars between seat rows
  const rowsShown = g.style === 'pickup' ? nRows : maxRows;
  const cuts = [];
  for (let k = 1; k < rowsShown; k++) cuts.push(g.row1 - (k - 0.5) * g.pitch - 6);
  // a van with empty space behind the seats has metal panels instead of windows there
  let vanStop = null;
  if (g.style === 'van' && nRows < maxRows) vanStop = g.row1 - (nRows - 0.5) * g.pitch - 6;

  // Window pieces from front to back. Piece i sits between edges[i-1] and edges[i].
  const edges = [...cuts].sort((a, b) => b - a);
  const nPieces = vanStop !== null ? nRows : edges.length + 1;
  const polys = [];
  for (let i = 0; i < nPieces; i++) {
    const rx = i === 0 ? right : () => edges[i - 1] - 4;
    const lx = i === edges.length ? left : () => edges[i] + 4;
    const p = [[lx(yb), yb], [lx(yt), yt], [rx(yt), yt], [rx(yb), yb]];
    if (p[2][0] - p[1][0] < 6) p[1][0] = p[2][0] - 6; // very sloped back: the window becomes a triangle
    if (p[3][0] - p[0][0] > 14) polys.push(p);
  }
  return { polys, cuts: vanStop !== null ? cuts.filter((c) => c >= vanStop - 1) : cuts };
}

// ---------- wheels ----------
export function wheelRadius(tire) {
  return 30 + (tire - 15) * 2;
}

function wheelInner(style, rim, accent) {
  let s = '';
  const spokes = (n, w, color, len = 0.92, rot = 0) => {
    let out = '';
    for (let i = 0; i < n; i++) {
      const a = ((i * 360) / n + rot) * (Math.PI / 180);
      out += `<line x1="0" y1="0" x2="${f1(Math.cos(a) * rim * len)}" y2="${f1(Math.sin(a) * rim * len)}"/>`;
    }
    return `<g stroke="${color}" stroke-width="${w}" stroke-linecap="round">${out}</g>`;
  };
  switch (style) {
    case 'sport':
      s = `<circle r="${rim}" fill="#2a2a2a" stroke="#555" stroke-width="2"/>${spokes(10, 2.5, '#bdbdbd')}<circle r="5" fill="#bdbdbd"/>`;
      break;
    case 'aero':
      s = `<circle r="${rim}" fill="${accent}" stroke="#444" stroke-width="2"/>
        <circle r="${f1(rim * 0.62)}" fill="none" stroke="#000" stroke-opacity=".25" stroke-width="3"/>
        ${[0, 120, 240].map((d) => { const a = (d * Math.PI) / 180; return `<circle cx="${f1(Math.cos(a) * rim * 0.78)}" cy="${f1(Math.sin(a) * rim * 0.78)}" r="${f1(rim * 0.12)}" fill="#222"/>`; }).join('')}
        <circle r="4" fill="#333"/>`;
      break;
    case 'turbine': {
      let blades = '';
      for (let i = 0; i < 7; i++) {
        const a = (i * 360) / 7;
        blades += `<path d="M 0 0 Q ${f1(rim * 0.55)} ${f1(-rim * 0.15)} ${f1(rim * 0.9)} ${f1(rim * 0.25)}" transform="rotate(${f1(a)})"/>`;
      }
      s = `<circle r="${rim}" fill="#d9d9d9" stroke="#777" stroke-width="2"/><g fill="none" stroke="#666" stroke-width="4" stroke-linecap="round">${blades}</g><circle r="5" fill="#555"/>`;
      break;
    }
    case 'offroad': {
      const r2 = rim * 0.78;
      s = `<circle r="${f1(r2)}" fill="#3a3a3a" stroke="#222" stroke-width="2"/>
        ${[0, 60, 120, 180, 240, 300].map((d) => { const a = (d * Math.PI) / 180; return `<circle cx="${f1(Math.cos(a) * r2 * 0.6)}" cy="${f1(Math.sin(a) * r2 * 0.6)}" r="${f1(r2 * 0.16)}" fill="#111"/>`; }).join('')}
        <circle r="5" fill="${accent}"/>`;
      break;
    }
    default: // classic
      s = `<circle r="${rim}" fill="#c9c9c9" stroke="#777" stroke-width="2"/>${spokes(5, 4, '#777', 0.9)}<circle r="4" fill="#555"/>`;
  }
  return s;
}

function wheelSvg(x, cy, r, tire, style, accent, cls) {
  const rim = 13 + (tire - 15) * 1.6;
  let tread = '';
  if (style === 'offroad') {
    for (let i = 0; i < 16; i++) {
      tread += `<rect x="-4" y="${f1(-r - 2)}" width="8" height="7" rx="1.5" transform="rotate(${i * 22.5})"/>`;
    }
    tread = `<g fill="#1b1b1b" stroke="${INK}" stroke-width="1.5">${tread}</g>`;
  }
  return `
  <g class="${cls}" transform="translate(${f1(x)} ${f1(cy)})">
    <circle r="${r}" fill="#1b1b1b" stroke="${INK}" stroke-width="3"/>
    <g class="spin">${tread}${wheelInner(style, rim, accent)}</g>
  </g>`;
}

/** Small picture of one wheel style (for the Looks tab). */
export function wheelThumb(style, accent) {
  return wheelSvg(40, 40, 34, 18, style, accent, 'thumb');
}


const SKIN = ['#f1c27d', '#8d5524', '#e0ac69', '#c68642', '#ffdbac'];

/**
 * Side view. Returns SVG markup (a <g>) for the whole car.
 * opts.people: show heads in the windows (for the towing test)
 */
export function carSvg(design, opts = {}) {
  const car = buildVehicle(design);
  const d = car.design;
  const nRows = car.rows.length;
  const g = shaped(d.body, d.shape, nRows, car.body.tire);
  const { r, R, lift } = g;
  const id = `cb${++uid}`;

  let path = roundPath(outlinePoints(g), g.radius);
  path += ` L ${g.axleF + R} 200 A ${R} ${R} 0 0 0 ${g.axleF - R} 200`;
  path += ` L ${g.axleR + R} 200 A ${R} ${R} 0 0 0 ${g.axleR - R} 200 Z`;

  const { polys, cuts } = windowPolys(g, nRows, car.body.rows.length);
  const windows = polys.map((p) => `<path d="${roundPath(p, g.winR, true)}" fill="#26323d" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>`).join('');
  const seams = cuts.map((x) => `<line x1="${f1(x)}" y1="${g.beltY + 2}" x2="${f1(x)}" y2="192"/>`).join('');

  // accent-coloured areas (clipped to the body so they follow its shape)
  let accent = '';
  if (d.shape === 'curvy') accent = `<rect x="0" y="176" width="600" height="40"/>`;
  else if (d.shape === 'boxy') accent = `<rect x="0" y="0" width="600" height="${g.roofY + 7}"/><rect x="0" y="190" width="600" height="20"/>`;
  else {
    // sporty: a racing stripe along the doors and a thin dark sill
    const sy = Math.round((g.beltY + 196) / 2) - 4;
    accent = `<rect x="0" y="${sy}" width="600" height="8"/><rect x="0" y="193" width="600" height="20"/>`;
  }

  // sporty spoilers: a small "ducktail" lip on a trunk, or a roof spoiler on a hatch/SUV/van
  let spoiler = '', ducktail = '';
  if (d.shape === 'sporty') {
    if (g.style === 'sedan') ducktail = `<path d="M ${g.rear + 44} ${g.deckY + 1} Q ${g.rear + 20} ${g.deckY - 2} ${g.rear - 1} ${g.deckY - 9} L ${g.rear - 3} ${g.deckY + 4} Z" fill="${d.accent}" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/>`;
    else if (g.style !== 'pickup') spoiler = `<rect x="${g.roofRear - 8}" y="${g.roofY - 5}" width="36" height="7" rx="3" fill="${d.accent}" stroke="${INK}" stroke-width="2.5"/>`;
  }
  const bed = g.style === 'pickup'
    ? `<rect x="${g.rear + 6}" y="${g.beltY}" width="${g.cab - g.rear - 12}" height="5" fill="#000" opacity=".35"/>
       <line x1="${g.rear + 6}" y1="${g.beltY + 8}" x2="${g.rear + 6}" y2="194" stroke="${INK}" stroke-width="2" opacity=".5"/>`
    : '';

  let heads = '';
  if (opts.people) {
    const yHead = g.beltY - 16;
    car.rows.forEach((n, k) => {
      const x = g.row1 - k * g.pitch - 8;
      heads += `<circle cx="${x}" cy="${yHead}" r="9" fill="${SKIN[k % SKIN.length]}" stroke="${INK}" stroke-width="1.5"/>`;
    });
  }

  // side mirror: a rounded mirror on a short arm at the bottom of the windshield
  const mx = g.ws - 16, my = Math.min(g.beltY, g.hoodY) - 10;
  const mirror = `<path d="M ${g.ws - 2} ${my + 9} L ${mx + 4} ${my + 4}" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>
    <rect x="${mx - 10}" y="${my - 6}" width="20" height="13" rx="6.5" fill="${d.accent}" stroke="${INK}" stroke-width="2.5"/>`;

  const tailTop = g.style === 'sedan' ? g.deckY : g.style === 'hatch' ? g.tailY : g.style === 'pickup' ? g.beltY : g.roofY + 34;
  return `
<g class="car">
  <defs><clipPath id="${id}"><path d="${path}"/></clipPath></defs>
  <ellipse cx="${(g.rear + g.front) / 2}" cy="${GROUND + 4}" rx="${(g.front - g.rear) / 2 + 10}" ry="9" fill="#000" opacity=".35"/>
  <g class="car-body" transform="translate(0 ${lift})">
    ${spoiler}
    <path d="${path}" fill="${d.color}"/>
    <g clip-path="url(#${id})" fill="${d.accent}">${accent}</g>
    <path d="${path}" fill="none" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
    ${ducktail}
    ${bed}
    <g stroke="${INK}" stroke-width="2" opacity=".45">${seams}</g>
    ${windows}
    ${heads}
    ${mirror}
    <ellipse cx="${g.front - 9}" cy="${g.noseY + 6}" rx="9" ry="6" fill="#fffbe6" stroke="${INK}" stroke-width="2"/>
    <rect x="${g.rear - 3}" y="${tailTop + 6}" width="9" height="14" rx="3" fill="#e23b3b" stroke="${INK}" stroke-width="2"/>
  </g>
  ${wheelSvg(g.axleR, GROUND - r, r, car.body.tire, d.wheels, d.accent, 'wheel wheel-rear')}
  ${wheelSvg(g.axleF, GROUND - r, r, car.body.tire, d.wheels, d.accent, 'wheel wheel-front')}
</g>`;
}

/** Back and front ends of the car (side view, car drawing space). The hitch is at the back. */
export function carEnds(design) {
  const g = GEO[buildVehicle(design).body.id] ?? GEO.midsedan;
  return { rear: g.rear, front: g.front };
}

// ---------- views from above and below ----------
/** Outline of the car seen from above (or below). */
function planOutline(g, shape) {
  const cy = TOP.cy, hw = g.width / 2;
  const nose = shape === 'sporty' ? 0.74 : shape === 'curvy' ? 0.84 : 0.94;
  const tail = shape === 'boxy' ? 0.97 : 0.88;
  const rad = shape === 'curvy' ? 34 : shape === 'sporty' ? 24 : 10;
  return roundPath([
    [g.rear, cy - hw * tail], [g.rear + 40, cy - hw], [g.front - 70, cy - hw], [g.front, cy - hw * nose],
    [g.front, cy + hw * nose], [g.front - 70, cy + hw], [g.rear + 40, cy + hw], [g.rear, cy + hw * tail],
  ], rad, true);
}

function planWheels(g) {
  const cy = TOP.cy, hw = g.width / 2;
  return [g.axleR, g.axleF].map((x) => [-1, 1].map((s) =>
    `<rect x="${f1(x - g.r * 0.75)}" y="${f1(s < 0 ? cy - hw - 5 : cy + hw - 17)}" width="${f1(g.r * 1.5)}" height="22" rx="6" fill="#1b1b1b" stroke="${INK}" stroke-width="2"/>`).join('')).join('');
}

const BAG_COLORS = ['#e76f51', '#4dabf7', '#9b5de5', '#2a9d8f', '#f4a261', '#ef476f'];

/** One suitcase in a BAG-sized cell (top-left corner x, y): a case with a handle, ribs and wheels. */
function suitcaseSvg(x, y, color, l = BAG.l, w = BAG.w) {
  const bx = x + 2, by = y + 7, bw = l - 4, bh = w - 11;
  const cx = x + l / 2;
  return `<g>
    <path d="M ${f1(cx - 5)} ${f1(by + 1)} v -3.5 q 0 -2.5 2.5 -2.5 h 5 q 2.5 0 2.5 2.5 v 3.5" fill="none" stroke="${INK}" stroke-width="2"/>
    <rect x="${f1(bx)}" y="${f1(by)}" width="${f1(bw)}" height="${f1(bh)}" rx="4" fill="${color}" stroke="${INK}" stroke-width="1.6"/>
    <path d="M ${f1(bx + bw * 0.33)} ${f1(by + 4)} V ${f1(by + bh - 4)} M ${f1(bx + bw * 0.67)} ${f1(by + 4)} V ${f1(by + bh - 4)}" stroke="#000" stroke-opacity=".3" stroke-width="2"/>
    <circle cx="${f1(bx + 4)}" cy="${f1(by + bh + 1.5)}" r="1.8" fill="${INK}"/><circle cx="${f1(bx + bw - 4)}" cy="${f1(by + bh + 1.5)}" r="1.8" fill="${INK}"/>
  </g>`;
}

/** Small suitcase picture for the colour key. */
export function suitcaseIcon() {
  return `<svg viewBox="0 0 ${BAG.l} ${BAG.w}" aria-hidden="true">${suitcaseSvg(0, 0, BAG_COLORS[0])}</svg>`;
}

/**
 * View from above: seats and suitcases.
 * Drawing space 600 x 220, car centred on y = 110, facing right.
 */
export function carTopSvg(design, opts = {}) {
  // opts.seats === false: an empty cabin (while building, before the seats are picked)
  const car = buildVehicle(design);
  const d = car.design;
  const g = shaped(d.body, d.shape, car.rows.length, car.body.tire);
  const lay = cabinLayout(d.body, car.rows);
  const cy = TOP.cy, hw = g.width / 2;
  const id = `ct${++uid}`;
  const outline = planOutline(g, d.shape);

  // accent: bumpers for all, racing stripes for sporty
  let accent = `<rect x="0" y="0" width="${g.rear + 9}" height="220"/><rect x="${g.front - 9}" y="0" width="100" height="220"/>`;
  if (d.shape === 'sporty') accent += `<rect x="0" y="${cy - 20}" width="600" height="12"/><rect x="0" y="${cy + 8}" width="600" height="12"/>`;

  // inside: cabin floor (and the open bed for a pickup)
  const inset = TOP.inset;
  const dash = g.ws - 8;
  let inside = '';
  if (g.style === 'pickup') {
    inside += `<rect x="${g.cab + 6}" y="${cy - hw + inset}" width="${dash - g.cab - 6}" height="${2 * (hw - inset)}" rx="10" fill="#2b2b2b"/>`;
    inside += `<rect x="${g.rear + 8}" y="${cy - hw + inset}" width="${g.cab - g.rear - 16}" height="${2 * (hw - inset)}" rx="4" fill="#4a3f33" stroke="${INK}" stroke-width="2"/>`;
  } else {
    const back = g.rear + (g.cargoBack ?? (g.style === 'sedan' ? 16 : 12));
    inside += `<rect x="${back}" y="${cy - hw + inset}" width="${dash - back}" height="${2 * (hw - inset)}" rx="${d.shape === 'boxy' ? 6 : 16}" fill="#2b2b2b"/>`;
  }

  let seats = '';
  for (const s of lay.seats) {
    seats += `<g transform="translate(${f1(s.x)} ${f1(s.y)})">
      <rect x="-17" y="${f1(-s.w / 2)}" width="34" height="${f1(s.w)}" rx="7" fill="#6b7c8f" stroke="${INK}" stroke-width="2"/>
      <rect x="-19" y="${f1(-s.w / 2)}" width="10" height="${f1(s.w)}" rx="4" fill="#4d5b6a" stroke="${INK}" stroke-width="2"/>
    </g>`;
    if (s.driver) {
      const wr = Math.min(12, s.w / 2);
      seats += `<ellipse cx="${f1(s.x + 28)}" cy="${f1(s.y)}" rx="4.5" ry="${f1(wr)}" fill="none" stroke="#ddd" stroke-width="3"/>
        <line x1="${f1(s.x + 28)}" y1="${f1(s.y - wr)}" x2="${f1(s.x + 28)}" y2="${f1(s.y + wr)}" stroke="#ddd" stroke-width="2"/>`;
    }
  }
  // suitcases; a second layer (hatchback) sits on top, a bit crooked, with a shadow under it
  const bags = lay.bags.map((b, i) => {
    const color = BAG_COLORS[(i * 5 + (b.layer ?? 0)) % BAG_COLORS.length];
    if (b.rot) {
      // lying the long way: its cell is BAG.w along the car and BAG.l across; turn a normal bag 90°
      const cx = b.x + BAG.w / 2, cyB = b.y + BAG.l / 2;
      return `<g transform="rotate(90 ${f1(cx)} ${f1(cyB)})">${suitcaseSvg(cx - BAG.l / 2, cyB - BAG.w / 2, color)}</g>`;
    }
    const bag = suitcaseSvg(b.x, b.y, color);
    if (!b.layer) return bag;
    const cx = b.x + BAG.l / 2, cyB = b.y + BAG.w / 2;
    return `<g transform="rotate(${b.tilt} ${f1(cx)} ${f1(cyB)})">
      <rect x="${f1(b.x + 4)}" y="${f1(b.y + 10)}" width="${BAG.l - 4}" height="${BAG.w - 10}" rx="4" fill="#000" opacity=".45"/>${bag}</g>`;
  }).join('');
  const mirrors = [-1, 1].map((s) => `<ellipse cx="${g.ws - 4}" cy="${cy + s * (hw + 5)}" rx="7" ry="5" fill="${d.accent}" stroke="${INK}" stroke-width="2"/>`).join('');

  return `
<g class="car-top">
  <defs><clipPath id="${id}"><path d="${outline}"/></clipPath></defs>
  ${mirrors}
  <path d="${outline}" fill="${d.color}"/>
  <g clip-path="url(#${id})" fill="${d.accent}">${accent}</g>
  <path d="${outline}" fill="none" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
  ${inside}
  ${planWheels(g)}
  ${opts.seats === false ? '' : `${bags}${seats}`}
</g>`;
}

const MOTOR_SIZE = { small: { d: 32, l: 54 }, medium: { d: 38, l: 64 }, large: { d: 46, l: 76 } };

/**
 * An electric drive unit seen from below: a finned motor (a cylinder lying
 * across the car), a gearbox at one end and an inverter box with an orange
 * high-voltage plug. Centred on (cx, cy).
 */
function driveUnitSvg(cx, cy, size, side = 1) {
  // side: which way the inverter and its orange plug face (1 = towards the front, -1 = towards the back)
  const { d, l } = size;
  const x0 = cx - d / 2, y0 = cy - l / 2;
  const invX = side > 0 ? x0 + d - 2 : x0 - 12;
  const plugX = side > 0 ? x0 + d + 9 : x0 - 15;
  let fins = '';
  for (let y = y0 + 9; y < y0 + l - 8; y += 4.5) fins += `<line x1="${f1(x0 + 3)}" y1="${f1(y)}" x2="${f1(x0 + d - 3)}" y2="${f1(y)}"/>`;
  return `<g>
    <rect x="${f1(x0 + 5)}" y="${f1(y0 + l - 3)}" width="${f1(d - 10)}" height="16" rx="4" fill="#7d8794" stroke="${INK}" stroke-width="2"/>
    <rect x="${f1(invX)}" y="${f1(cy - 12)}" width="14" height="24" rx="3" fill="#59626e" stroke="${INK}" stroke-width="2"/>
    <rect x="${f1(plugX)}" y="${f1(cy - 5)}" width="6" height="10" rx="2" fill="#ff8a00" stroke="${INK}" stroke-width="1.5"/>
    <rect x="${f1(x0)}" y="${f1(y0)}" width="${d}" height="${l}" rx="${f1(d / 3)}" fill="#c3cad3" stroke="${INK}" stroke-width="2.5"/>
    <g stroke="#7d8794" stroke-width="1.6">${fins}</g>
    <rect x="${f1(x0 + 2)}" y="${f1(y0 + 2)}" width="${d - 4}" height="5" rx="2.5" fill="#3b82f6"/>
    <rect x="${f1(x0 + 2)}" y="${f1(y0 + l - 7)}" width="${d - 4}" height="5" rx="2.5" fill="#3b82f6"/>
  </g>`;
}

/** Small motor picture for the colour key. */
export function motorIcon() {
  return `<svg viewBox="-24 -30 54 64" aria-hidden="true">${driveUnitSvg(0, 0, MOTOR_SIZE.small)}</svg>`;
}

/**
 * View from below: the battery pack in the floor, the motors on the axles,
 * the orange high-voltage cables and the axles. Drawing space 600 x 220.
 * opts.motors: how many motors to draw (while building: 0 until a motor is picked)
 * opts.battery: draw the battery (while building: not until its size is picked)
 */
export function carBottomSvg(design, opts = {}) {
  const car = buildVehicle(design);
  const d = car.design;
  const g = shaped(d.body, d.shape, car.rows.length, car.body.tire);
  const cy = TOP.cy, hw = g.width / 2;
  const id = `cu${++uid}`;
  const outline = planOutline(g, d.shape);
  const size = MOTOR_SIZE[car.motor.id] ?? MOTOR_SIZE.medium;
  const wheelIn = hw - 16; // inner side of the tires

  // axles: half-shafts from a motor to the wheels, or a plain beam if no motor
  const axle = (x, driven) => (driven
    ? [-1, 1].map((s) => `<line x1="${x}" y1="${f1(cy + s * size.l / 2)}" x2="${x}" y2="${f1(cy + s * wheelIn)}" stroke="#9aa3ad" stroke-width="6"/>
        <ellipse cx="${x}" cy="${f1(cy + s * (wheelIn - 6))}" rx="6" ry="4" fill="#333"/>`).join('')
    : `<line x1="${x}" y1="${f1(cy - wheelIn)}" x2="${x}" y2="${f1(cy + wheelIn)}" stroke="#6b7280" stroke-width="7"/>`);

  // battery pack between the axles: length grows with kWh (180 kWh fills the space)
  const room = size.d / 2 + 30;
  const span = g.axleF - g.axleR - 2 * room;
  const battL = Math.max(36, span * Math.min(1, car.kwh / 180));
  const bx = (g.axleR + g.axleF) / 2 - battL / 2;
  const bw = 2 * (hw - 24);
  const by = cy - bw / 2;
  const cols = Math.max(1, Math.round(car.kwh / 20));
  const mw = (battL - 8) / cols, mh = (bw - 8) / 3;
  let modules = '';
  for (let c = 0; c < cols; c++) for (let rr = 0; rr < 3; rr++) {
    modules += `<rect x="${f1(bx + 4 + c * mw + 1)}" y="${f1(by + 4 + rr * mh + 1)}" width="${f1(mw - 2)}" height="${f1(mh - 2)}" rx="2" fill="#2fd36b" stroke="#14532d" stroke-width="1.2"/>`;
  }
  const nShown = opts.motors ?? car.nMotors;
  const showBatt = opts.battery !== false;
  const front = g.axleF, frontM = nShown > 0, rearM = nShown > 1;
  // high-voltage cables run straight from the battery to each motor's plug (plugs face the battery)
  const cables = `<g stroke="#ff8a00" stroke-width="4" fill="none" stroke-linecap="round">
      ${frontM ? `<path d="M ${f1(bx + battL)} ${cy} L ${f1(front - size.d / 2 - 12)} ${cy}"/>` : ''}
      ${rearM ? `<path d="M ${f1(bx)} ${cy} L ${f1(g.axleR + size.d / 2 + 12)} ${cy}"/>` : ''}
    </g>`;

  return `
<g class="car-bottom">
  <defs><clipPath id="${id}"><path d="${outline}"/></clipPath></defs>
  <path d="${outline}" fill="${d.color}"/>
  <g clip-path="url(#${id})"><rect x="${g.rear + 10}" y="${cy - hw + 9}" width="${g.front - g.rear - 20}" height="${2 * (hw - 9)}" rx="18" fill="#2d2f33"/></g>
  <path d="${outline}" fill="none" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
  ${axle(g.axleF, frontM)}
  ${axle(g.axleR, rearM)}
  ${planWheels(g)}
  ${showBatt ? `<rect x="${f1(bx)}" y="${f1(by)}" width="${f1(battL)}" height="${f1(bw)}" rx="6" fill="#15803d" stroke="${INK}" stroke-width="2.5"/>
  ${modules}
  ${cables}` : ''}
  ${frontM ? driveUnitSvg(front, cy, size, -1) : ''}
  ${rearM ? driveUnitSvg(g.axleR, cy, size, 1) : ''}
  ${showBatt ? `<text x="${f1(bx + battL / 2)}" y="${cy + 6}" font-size="17" font-weight="800" text-anchor="middle" fill="#fff" stroke="#0b3d1d" stroke-width="4" paint-order="stroke" font-family="system-ui, Arial, sans-serif">${car.kwh} kWh</text>` : ''}
</g>`;
}

// ---------- trailers for the towing test ----------
// Drawn in the car's drawing space with the hitch at x = 0 and the ground at y = 230.
// They stretch out to the left (negative x).
function smallWheel(x, r = 20) {
  return `<g class="wheel" transform="translate(${x} ${GROUND - r})"><circle r="${r}" fill="#1b1b1b" stroke="${INK}" stroke-width="3"/>
    <g class="spin"><circle r="${r * 0.5}" fill="#bbb" stroke="#666" stroke-width="2"/><line x1="0" y1="0" x2="${r * 0.45}" y2="0" stroke="#666" stroke-width="3"/></g></g>`;
}

export const TRAILER_LENGTH = { none: 0, trailer: 200, dirtbike: 220, jetski: 240, boat: 350, rv: 440 };

export function trailerSvg(levelId, accent = '#FFBD38') {
  const tongue = (to) => `<path d="M 0 198 L ${to} 198" stroke="#333" stroke-width="5"/><circle cx="0" cy="198" r="5" fill="#333"/>`;
  const flat = (x0, x1) => `<rect x="${x1}" y="192" width="${x0 - x1}" height="10" rx="2" fill="#555" stroke="${INK}" stroke-width="2"/>`;
  switch (levelId) {
    case 'trailer':
      return `${tongue(-40)}
        <rect x="-190" y="150" width="150" height="52" rx="4" fill="#8a8f96" stroke="${INK}" stroke-width="3"/>
        <rect x="-178" y="132" width="34" height="22" fill="#c8a165" stroke="${INK}" stroke-width="2"/>
        <rect x="-140" y="138" width="44" height="16" fill="#b78a4d" stroke="${INK}" stroke-width="2"/>
        <rect x="-92" y="128" width="30" height="26" fill="#c8a165" stroke="${INK}" stroke-width="2"/>
        ${smallWheel(-115, 22)}`;
    case 'dirtbike': {
      // a motocross bike facing forward, strapped onto a flat trailer
      const knobby = (cx) => {
        let spokes = '';
        for (let i = 0; i < 10; i++) {
          const a = (i * 36 * Math.PI) / 180;
          spokes += `<line x1="0" y1="0" x2="${f1(Math.cos(a) * 14)}" y2="${f1(Math.sin(a) * 14)}"/>`;
        }
        return `<g transform="translate(${cx} 170)">
          <circle r="22" fill="#1b1b1b"/>
          <circle r="21" fill="none" stroke="#000" stroke-width="4" stroke-dasharray="4 3"/>
          <circle r="14" fill="none" stroke="#c9c9c9" stroke-width="2.5"/>
          <g stroke="#c9c9c9" stroke-width="1.2">${spokes}</g>
          <circle r="4" fill="#888" stroke="${INK}" stroke-width="1.5"/></g>`;
      };
      const o = '#ff7a1a';
      return `${tongue(-40)}${flat(-40, -210)}
        <g transform="translate(-125 0)">
          ${knobby(-50)}${knobby(52)}
          <path d="M -50 170 L -6 152" stroke="#444" stroke-width="7" stroke-linecap="round"/>
          <path d="M 6 158 Q -8 170 -24 152 L -54 134" stroke="#b0b0b0" stroke-width="5" fill="none" stroke-linecap="round"/>
          <path d="M -26 158 L -14 130" stroke="#e23b3b" stroke-width="5" stroke-linecap="round"/>
          <path d="M -6 152 L 4 132 L 30 116 M 4 132 L -30 128" stroke="#333" stroke-width="5" fill="none" stroke-linecap="round"/>
          <rect x="-14" y="138" width="26" height="22" rx="4" fill="#6b6b6b" stroke="${INK}" stroke-width="2"/>
          <path d="M -8 142 V 156 M -2 142 V 156 M 4 142 V 156" stroke="#444" stroke-width="2"/>
          <path d="M 52 170 L 32 112" stroke="#d4d4d4" stroke-width="6" stroke-linecap="round"/>
          <path d="M 52 170 L 44 148" stroke="#555" stroke-width="7" stroke-linecap="round"/>
          <path d="M 25 110 L 37 104 L 45 106" stroke="#222" stroke-width="4" fill="none" stroke-linecap="round"/>
          <path d="M 40 139 Q 58 130 76 141 L 71 146 Q 57 138 43 144 Z" fill="${o}" stroke="${INK}" stroke-width="2"/>
          <path d="M -2 128 L -62 123 L -72 130 L -62 135 L -8 141 Z" fill="${o}" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
          <path d="M -54 122 Q -22 115 10 120 L 9 127 L -52 128 Z" fill="#222" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
          <path d="M 0 127 Q 14 115 31 118 L 36 129 Q 22 132 7 143 Z" fill="${o}" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
          <ellipse cx="35" cy="121" rx="7" ry="9" fill="#fff" stroke="${INK}" stroke-width="2"/>
          <text x="35" y="125" font-size="11" font-weight="800" text-anchor="middle" font-family="Arial, sans-serif">7</text>
          <path d="M 30 108 L 62 192 M -40 124 L -76 192" stroke="${accent}" stroke-width="2"/>
        </g>
        ${smallWheel(-125, 20)}`;
    }
    case 'jetski':
      // a jet ski on bunks (wooden supports) on a trailer, nose towards the car
      return `${tongue(-40)}${flat(-40, -230)}
        <rect x="-205" y="185" width="12" height="8" fill="#7a5a32" stroke="${INK}" stroke-width="1.5"/>
        <rect x="-110" y="185" width="12" height="8" fill="#7a5a32" stroke="${INK}" stroke-width="1.5"/>
        <path d="M -224 184 L -224 156 Q -224 150 -216 150 L -170 150 L -160 144 L -110 144 L -102 134 L -84 132 Q -64 140 -52 158 Q -44 168 -38 170 Q -56 184 -96 186 L -216 186 Q -224 186 -224 184 Z" fill="#2f9fd8" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
        <path d="M -222 171 L -46 165 Q -56 183 -96 185 L -216 185 Q -222 185 -222 183 Z" fill="#f4f4f4"/>
        <path d="M -222 171 L -46 165" stroke="${accent}" stroke-width="4"/>
        <path d="M -224 184 L -224 156 Q -224 150 -216 150 L -170 150 L -160 144 L -110 144 L -102 134 L -84 132 Q -64 140 -52 158 Q -44 168 -38 170 Q -56 184 -96 186 L -216 186 Q -224 186 -224 184 Z" fill="none" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
        <path d="M -162 145 Q -150 131 -128 133 Q -113 135 -109 145 Z" fill="#222" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
        <path d="M -84 132 L -77 121 L -68 128 Z" fill="#26323d" stroke="${INK}" stroke-width="1.5"/>
        <path d="M -97 133 L -91 120 M -98 121 L -84 118" stroke="#222" stroke-width="4" stroke-linecap="round"/>
        ${smallWheel(-135, 20)}`;
    case 'boat':
      return `${tongue(-40)}${flat(-40, -340)}
        <path d="M -350 120 L -40 120 Q -50 170 -110 188 L -330 188 Q -348 160 -350 120 Z" fill="#fff" stroke="${INK}" stroke-width="3"/>
        <path d="M -346 150 L -60 150" stroke="${accent}" stroke-width="8"/>
        <path d="M -250 120 L -230 88 L -140 88 L -120 120 Z" fill="#e8eef3" stroke="${INK}" stroke-width="3"/>
        <path d="M -225 94 L -150 94 L -138 114 L -238 114 Z" fill="#26323d"/>
        ${smallWheel(-205, 20)}${smallWheel(-250, 20)}`;
    case 'rv':
      return `${tongue(-50)}
        <rect x="-440" y="58" width="390" height="142" rx="26" fill="#f4f1ea" stroke="${INK}" stroke-width="3"/>
        <path d="M -438 150 L -52 150" stroke="${accent}" stroke-width="10"/>
        <path d="M -438 166 L -52 166" stroke="#6b4f2a" stroke-width="5"/>
        <rect x="-410" y="80" width="80" height="44" rx="8" fill="#26323d" stroke="${INK}" stroke-width="2"/>
        <rect x="-300" y="80" width="60" height="44" rx="8" fill="#26323d" stroke="${INK}" stroke-width="2"/>
        <rect x="-200" y="78" width="46" height="112" rx="6" fill="#d8d2c4" stroke="${INK}" stroke-width="2"/>
        <rect x="-130" y="80" width="62" height="40" rx="8" fill="#26323d" stroke="${INK}" stroke-width="2"/>
        ${smallWheel(-255, 24)}${smallWheel(-305, 24)}`;
    default:
      return '';
  }
}

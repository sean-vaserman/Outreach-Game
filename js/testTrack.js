// =============================================================================
//  TEST TRACK ANIMATION
//  The physics is already done. This only plays back the saved speed traces,
//  so it is cheap: one requestAnimationFrame loop, ~30 fps, transforms only.
//  Tests: 1 speed (0-100 + top speed), 2 energy drive, 3 towing up a hill.
// =============================================================================
import { carSvg, carEnds, trailerSvg, TRAILER_LENGTH } from './carRenderer.js';
import { CITY_END } from './cycles.js';
import { TOW, TOW_LEVELS } from './data.js';

const W = 1000;          // scene tile width
const ROAD_Y = 318;      // top of road
const PX_PER_M = 14;     // how fast the ground scrolls for a given speed (speed + tow tests)
const DRIVE_PX_PER_M = 0.4; // energy test: ground scrolls by distance, so signs line up with stops
const CAR_SCALE = 0.62;
const CAR_X = 150;
const CAR_Y = 352 - 230 * CAR_SCALE;
const FRAME_MS = 1000 / 30;
const SPEEDO_MAX = 400;

// towing hill
const HILL_DEG = (Math.atan(TOW.grade) * 180) / Math.PI;
const T_PIVOT_X = 520;
const T_ROAD_Y = 258;
const T_SCALE = 0.5;
const T_CAR_X = 560;
const T_CAR_Y = T_ROAD_Y + 34 - 230 * T_SCALE;

// --- tiny seeded random so scenes look the same every time ---
function rng(seed) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

function tile(content) {
  // two copies side by side so the layer can scroll forever
  return `<g>${content}</g><g transform="translate(${W} 0)">${content}</g>`;
}

function sky(top, bottom) {
  return `<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${top}"/><stop offset="1" stop-color="${bottom}"/>
    </linearGradient></defs>
    <rect width="${W}" height="380" fill="url(#sky)"/>`;
}

function ground(grass) {
  return `<rect y="${ROAD_Y - 18}" width="${W}" height="18" fill="${grass}"/>
    <rect y="${ROAD_Y}" width="${W}" height="${380 - ROAD_Y}" fill="#3a3a3a"/>
    <rect y="${ROAD_Y}" width="${W}" height="4" fill="#d6d6d6"/>`;
}

const dashes = (y, x0, x1) => {
  let s = '';
  for (let x = x0; x < x1; x += 125) s += `<rect x="${x + 20}" y="${y + 44}" width="60" height="6" rx="2" fill="#FFBD38"/>`;
  return s;
};

function mountains(r, base, color = '#7d8fa6') {
  let s = '';
  for (let x = -100; x < W; x += 180 + r() * 60) {
    const h = 110 + r() * 90, w = 180 + r() * 100;
    s += `<path d="M ${f(x)} ${base} L ${f(x + w / 2)} ${f(base - h)} L ${f(x + w)} ${base} Z" fill="${color}"/>
      <path d="M ${f(x + w / 2 - 22)} ${f(base - h + 30)} L ${f(x + w / 2)} ${f(base - h)} L ${f(x + w / 2 + 22)} ${f(base - h + 30)} Z" fill="#fff"/>`;
  }
  return s;
}
const f = (n) => Math.round(n * 10) / 10;

function driveScene() {
  const r = rng(3);
  const base = ROAD_Y - 18;
  let far = mountains(r, base);
  // rolling green hills: both bumps go up, so they never dip into the road
  far += `<path d="M 0 ${base} Q 250 ${base - 80} 500 ${base} Q 750 ${base - 80} ${W} ${base} Z" fill="#6fb55f"/>`;
  const houses = ['#e76f51', '#4dabf7', '#f4a261', '#9b5de5'];
  let near = '';
  for (let x = 0, i = 0; x < W; x += 250, i++) {
    near += `<rect x="${x + 20}" y="${ROAD_Y - 70}" width="70" height="52" fill="${houses[i % houses.length]}" stroke="#111" stroke-width="2"/>
      <path d="M ${x + 12} ${ROAD_Y - 68} L ${x + 55} ${ROAD_Y - 100} L ${x + 98} ${ROAD_Y - 68} Z" fill="#5b3a29" stroke="#111" stroke-width="2"/>
      <rect x="${x + 48}" y="${ROAD_Y - 44}" width="14" height="26" fill="#3b2a1e"/>
      <rect x="${x + 28}" y="${ROAD_Y - 60}" width="14" height="12" fill="#ffe7a3"/>
      <rect x="${x + 68}" y="${ROAD_Y - 60}" width="14" height="12" fill="#ffe7a3"/>
      <circle cx="${x + 150}" cy="${ROAD_Y - 62}" r="30" fill="#2f8a3c"/>
      <circle cx="${x + 132}" cy="${ROAD_Y - 48}" r="22" fill="#3aa14a"/>
      <rect x="${x + 146}" y="${ROAD_Y - 40}" width="8" height="24" fill="#6b4423"/>`;
  }
  return { back: sky('#5fb0ff', '#d9efff') + `<g id="lay-far">${tile(far)}</g>` + ground('#5fa354'), near };
}

function dragScene() {
  const r = rng(11);
  let far = '';
  for (let x = 0; x < W; x += 250) {
    far += `<rect x="${x}" y="${ROAD_Y - 140}" width="230" height="122" fill="#555c66"/>
      <rect x="${x}" y="${ROAD_Y - 148}" width="230" height="10" fill="#FFBD38"/>`;
    for (let i = 0; i < 40; i++) {
      const colors = ['#ff6b6b', '#4dabf7', '#ffd43b', '#69db7c', '#f783ac', '#fff'];
      far += `<circle cx="${f(x + 10 + r() * 210)}" cy="${f(ROAD_Y - 130 + r() * 90)}" r="4" fill="${colors[Math.floor(r() * colors.length)]}"/>`;
    }
  }
  let near = '';
  for (let x = 0; x < W; x += 200) {
    near += `<path d="M ${x + 20} ${ROAD_Y - 4} l 9 -26 l 9 26 Z" fill="#ff7a1a" stroke="#111" stroke-width="2"/>`;
  }
  return { back: sky('#ffd88a', '#fff6e0') + `<g id="lay-far">${tile(far)}</g>` + ground('#4f9a4a'), near };
}

// ---------- road signs (energy test) ----------
function stopSign(x) {
  const r = 17, cy = ROAD_Y - 84;
  const pts = Array.from({ length: 8 }, (_, i) => {
    const a = ((i * 45 + 22.5) * Math.PI) / 180;
    return `${f(x + Math.cos(a) * r)},${f(cy + Math.sin(a) * r)}`;
  }).join(' ');
  return `<rect x="${x - 2.5}" y="${cy}" width="5" height="${ROAD_Y + 4 - cy}" fill="#777"/>
    <polygon points="${pts}" fill="#d62828" stroke="#fff" stroke-width="2.5"/>
    <text x="${x}" y="${cy + 4}" font-size="10.5" font-weight="800" fill="#fff" text-anchor="middle" font-family="Arial, sans-serif">STOP</text>`;
}

function limitSign(x, kmh) {
  const top = ROAD_Y - 116;
  return `<rect x="${x - 2.5}" y="${top + 30}" width="5" height="${ROAD_Y + 4 - top - 30}" fill="#777"/>
    <rect x="${x - 17}" y="${top}" width="34" height="44" rx="3" fill="#fff" stroke="#111" stroke-width="2.5"/>
    <text x="${x}" y="${top + 11}" font-size="6.5" font-weight="700" text-anchor="middle" font-family="Arial, sans-serif">SPEED</text>
    <text x="${x}" y="${top + 18}" font-size="6.5" font-weight="700" text-anchor="middle" font-family="Arial, sans-serif">LIMIT</text>
    <text x="${x}" y="${top + 37}" font-size="${kmh >= 100 ? 14 : 16}" font-weight="800" text-anchor="middle" font-family="Arial, sans-serif">${kmh}</text>`;
}

/** Stop signs where the car stops, and speed limit signs (60 in town, 100 on the highway). */
function driveSigns(drive, noseX) {
  const at = (m) => noseX + 22 + m * DRIVE_PX_PER_M;
  let s = '';
  for (let i = 1; i < drive.speeds.length; i++) {
    if (drive.speeds[i] < 0.05 && drive.speeds[i - 1] >= 0.05) s += stopSign(at(drive.distance[i] * 1000));
  }
  const cityEnd = drive.distance[Math.min(CITY_END, drive.distance.length - 1)] * 1000;
  for (let m = 40; m < cityEnd - 400; m += 3000) s += limitSign(at(m) + 60, 60);
  for (let m = cityEnd + 200; m < drive.km * 1000 - 400; m += 6000) s += limitSign(at(m) + 60, 100);
  return s;
}

// ---------- towing hill ----------
function towScene() {
  const r = rng(7);
  const far = mountains(r, 250, '#8b9bb0');
  let posts = '';
  for (let x = -1500; x < 3500; x += 100) {
    posts += `<rect x="${x}" y="${T_ROAD_Y - 30}" width="6" height="28" fill="#ccc" stroke="#555" stroke-width="1"/>`;
  }
  posts += `<rect x="-1500" y="${T_ROAD_Y - 30}" width="5000" height="7" fill="#ddd" stroke="#777" stroke-width="1"/>`;
  for (let x = -1000; x < 3500; x += 1000) {
    // yellow "steep hill" warning sign
    posts += `<rect x="${x + 297}" y="${T_ROAD_Y - 80}" width="5" height="80" fill="#777"/>
      <rect x="${x + 280}" y="${T_ROAD_Y - 112}" width="40" height="40" rx="4" fill="#FFBD38" stroke="#111" stroke-width="2.5" transform="rotate(45 ${x + 300} ${T_ROAD_Y - 92})"/>
      <path d="M ${x + 286} ${T_ROAD_Y - 84} L ${x + 314} ${T_ROAD_Y - 98} L ${x + 314} ${T_ROAD_Y - 84} Z" fill="#111"/>
      <text x="${x + 300}" y="${T_ROAD_Y - 100}" font-size="9" font-weight="800" text-anchor="middle" font-family="Arial, sans-serif">${Math.round(TOW.grade * 100)}%</text>`;
    // white "minimum speed" sign
    const mx = x + 700;
    posts += `<rect x="${mx - 2.5}" y="${T_ROAD_Y - 80}" width="5" height="80" fill="#777"/>
      <rect x="${mx - 20}" y="${T_ROAD_Y - 128}" width="40" height="50" rx="3" fill="#fff" stroke="#111" stroke-width="2.5"/>
      <text x="${mx}" y="${T_ROAD_Y - 116}" font-size="7" font-weight="800" text-anchor="middle" font-family="Arial, sans-serif">MINIMUM</text>
      <text x="${mx}" y="${T_ROAD_Y - 98}" font-size="16" font-weight="800" text-anchor="middle" font-family="Arial, sans-serif">${TOW.climbKmh}</text>
      <text x="${mx}" y="${T_ROAD_Y - 86}" font-size="7" font-weight="700" text-anchor="middle" font-family="Arial, sans-serif">km/h</text>`;
  }
  return `${sky('#7cc4ff', '#e6f4ff')}
    <g id="lay-far">${tile(far)}</g>
    <rect y="248" width="${W}" height="140" fill="#8fbf7a"/>
    <g transform="rotate(${f(-HILL_DEG)} ${T_PIVOT_X} ${T_ROAD_Y})">
      <rect x="-1500" y="${T_ROAD_Y - 600}" width="5000" height="600" fill="none"/>
      <rect x="-1500" y="${T_ROAD_Y - 18}" width="5000" height="18" fill="#5fa354"/>
      <g id="lay-near">${posts}</g>
      <rect x="-1500" y="${T_ROAD_Y}" width="5000" height="62" fill="#3a3a3a"/>
      <rect x="-1500" y="${T_ROAD_Y}" width="5000" height="4" fill="#d6d6d6"/>
      <rect x="-1500" y="${T_ROAD_Y + 62}" width="5000" height="900" fill="#7a5a32"/>
      <g id="lay-road">${dashes(T_ROAD_Y, -1500, 3500)}</g>
      <g id="tow-rig" transform="translate(${T_CAR_X} ${T_CAR_Y}) scale(${T_SCALE})"></g>
    </g>`;
}

function speedoSvg() {
  let ticks = '';
  for (let k = 0; k <= SPEEDO_MAX; k += 50) {
    const a = ((-120 + (k / SPEEDO_MAX) * 240 - 90) * Math.PI) / 180;
    const x1 = 100 + Math.cos(a) * 78, y1 = 100 + Math.sin(a) * 78;
    const x2 = 100 + Math.cos(a) * 66, y2 = 100 + Math.sin(a) * 66;
    const tx = 100 + Math.cos(a) * 52, ty = 104 + Math.sin(a) * 52;
    ticks += `<line x1="${f(x1)}" y1="${f(y1)}" x2="${f(x2)}" y2="${f(y2)}" stroke="#fff" stroke-width="3"/>
      <text x="${f(tx)}" y="${f(ty)}" font-size="12" fill="#ccc" text-anchor="middle">${k}</text>`;
  }
  return `<circle cx="100" cy="100" r="88" fill="#1a1a1a" stroke="#FFBD38" stroke-width="5"/>
    ${ticks}
    <g id="speedo-needle"><line x1="100" y1="100" x2="100" y2="30" stroke="#FFBD38" stroke-width="5" stroke-linecap="round"/></g>
    <circle cx="100" cy="100" r="8" fill="#FFBD38"/>
    <text id="speedo-num" x="100" y="150" font-size="26" font-weight="700" fill="#fff" text-anchor="middle">0</text>
    <text x="100" y="168" font-size="12" fill="#aaa" text-anchor="middle">km/h</text>`;
}

const fmtClock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const kg = (x) => `${Math.round(x).toLocaleString('en-US')} kg`;

export class TestTrack {
  constructor(root) {
    this.root = root;
    this.svg = root.querySelector('#track-svg');
    this.title = root.querySelector('#track-title');
    this.sub = root.querySelector('#track-sub');
    this.banner = root.querySelector('#track-banner');
    this.lights = root.querySelector('#start-lights');
    this.boxes = [...root.querySelectorAll('.hud-box[data-k]')].map((el) => ({
      el, label: el.querySelector('span'), value: el.querySelector('b'),
      bar: el.querySelector('.batt'), fill: el.querySelector('.batt div'),
    }));
    this.limitBox = root.querySelector('#hud-limit');
    this.limitNum = root.querySelector('#hud-limit-num');
    this.steps = root.querySelectorAll('.test-steps li');
    root.querySelector('#speedo').innerHTML = speedoSvg();
    this.needle = root.querySelector('#speedo-needle');
    this.speedNum = root.querySelector('#speedo-num');
    this.skipOne = false;
    this.skipAll = false;
    root.querySelector('#skip-btn').addEventListener('click', () => { this.skipOne = true; });
    root.querySelector('#skip-all-btn').addEventListener('click', () => { this.skipAll = true; this.skipOne = true; });
  }

  async run(design, results) {
    this.skipAll = false;
    const tests = [
      { kind: 'speed', title: 'Test 1 of 3: Speed test', sub: 'How fast does it speed up? How fast can it go?' },
      { kind: 'drive', title: 'Test 2 of 3: Energy test', sub: 'A long drive: stop signs in town, then the highway.' },
      { kind: 'tow', title: 'Test 3 of 3: Towing test', sub: `Every seat full, every suitcase packed, up a steep hill at ${TOW.climbKmh} km/h or faster. Can it pull a load too?` },
    ];
    for (let i = 0; i < tests.length; i++) {
      if (this.skipAll) break;
      this.steps.forEach((li, j) => { li.classList.toggle('active', j === i); li.classList.toggle('done', j < i); });
      await this[tests[i].kind](tests[i], design, results);
    }
    this.steps.forEach((li) => { li.classList.remove('active'); li.classList.add('done'); });
  }

  // ---------- HUD helpers ----------
  setBox(k, label, value = '—') {
    const b = this.boxes[k];
    b.label.textContent = label;
    b.value.textContent = value;
    b.bar.hidden = true;
  }

  setVal(k, value) {
    this.boxes[k].value.textContent = value;
  }

  setBattery(k, fracLeft) {
    const pct = Math.max(0, Math.min(100, fracLeft * 100));
    this.boxes[k].value.textContent = `${pct.toFixed(1)}%`;
    this.boxes[k].bar.hidden = false;
    this.boxes[k].fill.style.width = `${pct}%`;
  }

  begin(test) {
    this.skipOne = false;
    this.title.textContent = test.title;
    this.sub.textContent = test.sub;
    this.banner.hidden = true;
    this.limitBox.hidden = true;
  }

  // ---------- scene drawing ----------
  setupScene(kind, design, extra = '') {
    if (kind === 'tow') {
      this.svg.innerHTML = towScene();
    } else {
      const sc = kind === 'speed' ? dragScene() : driveScene();
      const ends = carEnds(design);
      this.svg.innerHTML = `
        ${sc.back}
        <g id="lay-near">${tile(sc.near)}</g>
        <g id="lay-signs">${extra}</g>
        <g id="lay-road">${dashes(ROAD_Y, 0, 2 * W)}</g>
        ${kind === 'speed' ? `<g id="lay-start"><rect x="${f(CAR_X + ends.front * CAR_SCALE + 6)}" y="${ROAD_Y}" width="14" height="62" fill="#fff"/></g>` : ''}
        <g transform="translate(${CAR_X} ${CAR_Y}) scale(${CAR_SCALE})">${carSvg(design, { xray: false })}</g>`;
    }
    const q = (s) => this.svg.querySelector(s);
    this.layers = { far: q('#lay-far'), near: q('#lay-near'), road: q('#lay-road'), start: q('#lay-start'), signs: q('#lay-signs') };
    this.wheels = [...this.svg.querySelectorAll('.wheel .spin')];
    this.scroll = 0;
    this.spin = 0;
  }

  /** Put the car (with people) and a trailer on the hill. */
  setRig(design, levelId) {
    const ends = carEnds(design);
    this.svg.querySelector('#tow-rig').innerHTML = `
      <g transform="translate(${ends.rear - 4} 0)">${trailerSvg(levelId, design.accent)}</g>
      ${carSvg(design, { xray: false, people: true })}`;
    this.wheels = [...this.svg.querySelectorAll('.wheel .spin')];
  }

  /**
   * v in m/s. Normally the world scrolls at "real" speed so slow/fast looks right.
   * scrollTo: set the scroll directly (energy test, so signs line up). spin: extra wheel spin.
   */
  draw(v, dtReal, scrollTo, spin = 0) {
    if (scrollTo !== undefined) this.scroll = scrollTo;
    else this.scroll += v * PX_PER_M * dtReal;
    this.spin = (this.spin + v * 25 * dtReal + spin * dtReal) % 360;
    const s = this.scroll;
    const L = this.layers;
    if (L.far) L.far.setAttribute('transform', `translate(${f(-((s * 0.15) % W))} 0)`);
    if (L.near) L.near.setAttribute('transform', `translate(${f(-((s * 0.6) % W))} 0)`);
    if (L.road) L.road.setAttribute('transform', `translate(${f(-(s % W))} 0)`);
    if (L.start) L.start.setAttribute('transform', `translate(${f(-s)} 0)`);
    if (L.signs) L.signs.setAttribute('transform', `translate(${f(-s)} 0)`);
    for (const w of this.wheels) w.setAttribute('transform', `rotate(${this.spin.toFixed(1)})`);
    const kmh = v * 3.6;
    this.needle.setAttribute('transform', `rotate(${(-120 + (Math.min(kmh, SPEEDO_MAX) / SPEEDO_MAX) * 240).toFixed(1)} 100 100)`);
    this.speedNum.textContent = Math.round(kmh);
  }

  showBanner(html, ms) {
    return new Promise((res) => {
      this.banner.innerHTML = html;
      this.banner.hidden = false;
      setTimeout(() => { this.banner.hidden = true; res(); }, this.skipAll ? 0 : this.skipOne ? Math.min(ms, 250) : ms);
    });
  }

  async startLights() {
    const bulbs = this.lights.querySelectorAll('span');
    this.lights.hidden = false;
    bulbs.forEach((b) => (b.className = ''));
    const wait = (ms) => new Promise((r) => setTimeout(r, this.skipOne ? 0 : ms));
    await wait(300); bulbs[0].className = 'red';
    await wait(500); bulbs[1].className = 'red';
    await wait(500); bulbs[2].className = 'green';
    await wait(250);
    this.lights.hidden = true;
  }

  // ---------- test 1: speed ----------
  async speed(test, design, results) {
    this.begin(test);
    this.setupScene('speed', design);
    this.draw(0, 0);
    const a = results.accel;
    this.setBox(0, '⏱️ Time', '0.00 s');
    this.setBox(1, '⚡ 0–100 km/h', '—');
    this.setBox(2, '🏎️ Top speed', '—');
    this.setBox(3, '📏 Distance', '0.00 km');
    await this.startLights();
    const trace = a.trace;
    const endT = trace[trace.length - 1].t;
    const t100 = a.reached ? a.time : endT;
    // real time up to 100 km/h (sped up if slow), then fast-forward to top speed
    const speedUp = (t) => (t < t100 ? Math.max(1, t100 / 8) : Math.max(1, (endT - t100) / 5));
    let i = 0, best = 0;
    await this.loop(endT, speedUp, (t) => {
      if (t < trace[i].t) i = 0;
      while (i < trace.length - 2 && trace[i + 1].t < t) i++;
      const p = trace[i], q = trace[i + 1] ?? p;
      const k = q.t > p.t ? Math.min(1, (t - p.t) / (q.t - p.t)) : 0;
      const v = p.v + (q.v - p.v) * k;
      best = Math.max(best, v);
      this.setVal(0, `${t.toFixed(2)} s`);
      this.setVal(3, `${((p.x + (q.x - p.x) * k) / 1000).toFixed(2)} km`);
      if (a.reached && t >= a.time) this.setVal(1, `${a.time.toFixed(1)} s`);
      this.setVal(2, `${Math.round(best * 3.6)} km/h`);
      return v;
    });
    this.setVal(0, `${endT.toFixed(1)} s`);
    this.setVal(1, a.reached ? `${a.time.toFixed(1)} s` : 'too slow');
    this.setVal(2, `${Math.round(a.topSpeed)} km/h`);
    await this.showBanner(a.reached
      ? `<div>🏁 0–100 km/h: ${a.time.toFixed(1)} s</div><div>🏎️ Top speed: ${Math.round(a.topSpeed)} km/h</div>`
      : `<div>🐢 Too slow to reach 100 km/h!</div><div>🏎️ Top speed: ${Math.round(a.topSpeed)} km/h</div>`, 2200);
  }

  // ---------- test 2: energy ----------
  async drive(test, design, results) {
    this.begin(test);
    const r = results.drive;
    const noseX = CAR_X + carEnds(design).front * CAR_SCALE;
    this.setupScene('drive', design, driveSigns(r, noseX));
    this.draw(0, 0, 0);
    const kwh = results.car.kwh;
    this.setBox(0, '⏱️ Time', '0:00');
    this.setBox(1, '📏 Distance', '0.00 km');
    this.setBox(2, '⚡ Energy used', '0.00 kWh');
    this.setBox(3, '🔋 Battery left');
    this.setBattery(3, 1);
    this.limitBox.hidden = false;
    const endT = r.speeds.length - 1;
    const playSeconds = 40;
    let distM = 0;
    await this.loop(endT, endT / playSeconds, (t) => {
      const i = Math.min(Math.floor(t), endT - 1);
      const k = t - i;
      const v = r.speeds[i] + (r.speeds[i + 1] - r.speeds[i]) * k;
      const e = r.energy[i] + (r.energy[i + 1] - r.energy[i]) * k;
      const km = r.distance[i] + (r.distance[i + 1] - r.distance[i]) * k;
      distM = km * 1000;
      this.setVal(0, fmtClock(t));
      this.setVal(1, `${km.toFixed(2)} km`);
      this.setVal(2, `${e.toFixed(2)} kWh`);
      this.setBattery(3, 1 - e / kwh);
      this.limitNum.textContent = t < CITY_END ? '60' : '100';
      return v;
    }, () => distM * DRIVE_PX_PER_M);
    this.setVal(2, `${r.kwh.toFixed(2)} kWh`);
    this.setBattery(3, 1 - r.kwh / kwh);
    await this.showBanner(`<div>⚡ Energy use: ${r.kwhPerKm.toFixed(3)} kWh per km</div><div>🔋 Range: ${Math.round(r.range)} km</div>`, 2200);
  }

  // ---------- test 3: towing ----------
  async tow(test, design, results) {
    this.begin(test);
    const tw = results.tow;
    const car = results.car;
    this.setupScene('tow', design);
    this.setBox(0, '🔗 Pulling', '—');
    this.setBox(1, '⚖️ Total weight', kg(tw.loaded));
    this.setBox(2, '👥 Inside', `${car.seats} people, ${car.suitcases} bag${car.suitcases === 1 ? '' : 's'}`);
    this.setBox(3, '✅ Can tow', '—');
    for (const tr of tw.tries) {
      if (this.skipOne) break;
      const lvl = TOW_LEVELS[tr.level];
      this.setRig(design, lvl.id);
      this.setVal(0, tr.level === 0 ? 'Nothing' : `${lvl.icon} ${lvl.name}`);
      this.setVal(1, kg(tw.loaded + lvl.mass));
      this.draw(0, 0);
      if (tr.why === 'heavy') {
        await this.showBanner(`<div>⚠️ Too heavy to control!</div><div class="small">The ${lvl.name.toLowerCase()} is much heavier than our car. It would push our car around.</div>`, 2200);
        break;
      }
      const sp = tr.speeds;
      const endT = (sp.length - 1) / 10;
      const stuck = !tr.ok && Math.max(...sp) < 0.3;
      await this.loop(endT, endT / (TRAILER_LENGTH[lvl.id] > 300 ? 2.6 : 2.2), (t) => {
        const i = Math.min(Math.floor(t * 10), sp.length - 2);
        const k = t * 10 - i;
        return sp[i] + (sp[i + 1] - sp[i]) * k;
      }, undefined, stuck ? 900 : 0);
      if (tr.ok) {
        this.setVal(3, tr.level === 0 ? 'Climbs the hill' : `${lvl.icon} ${lvl.name}`);
        await this.showBanner(tr.level === 0 ? '✅ It climbs the hill!' : `✅ Pulled the ${lvl.name.toLowerCase()}!`, 900);
      } else {
        await this.showBanner(`<div>😓 Too heavy!</div><div class="small">${stuck ? 'The wheels just spin.' : `It can't keep going ${TOW.climbKmh} km/h up the hill.`}</div>`, 1600);
      }
    }
    const best = tw.level;
    this.setVal(3, best < 0 ? 'Nothing' : best === 0 ? 'Climbs the hill' : `${TOW_LEVELS[best].icon} ${TOW_LEVELS[best].name}`);
    this.draw(0, 0);
    await this.showBanner(best < 0
      ? '<div>😓 It can\'t climb the hill when it\'s full!</div>'
      : best === 0
        ? '<div>⛰️ It climbs the hill full of people and bags,</div><div>but it can\'t tow anything.</div>'
        : `<div>🔗 Can tow: ${TOW_LEVELS[best].icon} ${TOW_LEVELS[best].name}</div>`, 2200);
  }

  /**
   * Runs the frame loop from sim time 0 to endT. step(t) returns speed (m/s).
   * speedUp: sim seconds per real second (a number, or a function of t).
   * scrollFn: optional, returns the scroll position. spin: extra wheel spin (deg/s).
   */
  loop(endT, speedUp, step, scrollFn, spin = 0) {
    const rate = typeof speedUp === 'function' ? speedUp : () => speedUp;
    return new Promise((resolve) => {
      let t = 0;
      let last = performance.now();
      const finish = () => {
        const v = step(endT);
        this.draw(0, 0, scrollFn?.());
        resolve(v);
      };
      const frame = (now) => {
        if (this.skipOne) { finish(); return; }
        if (now - last < FRAME_MS - 2) { requestAnimationFrame(frame); return; }
        const dtReal = Math.min(0.1, (now - last) / 1000);
        last = now;
        t = Math.min(endT, t + dtReal * rate(t));
        const v = step(t);
        this.draw(v, dtReal, scrollFn?.(), spin);
        if (t >= endT) { resolve(); return; }
        requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
    });
  }
}

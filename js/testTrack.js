// =============================================================================
//  TEST TRACK ANIMATION
//  The physics is already done. This only plays back the saved speed traces,
//  so it is cheap: one requestAnimationFrame loop, ~30 fps, transforms only.
// =============================================================================
import { carSvg } from './carRenderer.js';
import { DRIVE } from './cycles.js';

const W = 1000;          // scene tile width
const ROAD_Y = 318;      // top of road
const PX_PER_M = 20;     // how fast the ground scrolls for a given speed
const CAR_SCALE = 0.62;
const CAR_X = 150;
const CAR_Y = 352 - 230 * CAR_SCALE;
const FRAME_MS = 1000 / 30;

// --- tiny seeded random so scenes look the same every time ---
function rng(seed) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

function tile(content) {
  // two copies side by side so the layer can scroll forever
  return `<g>${content}</g><g transform="translate(${W} 0)">${content}</g>`;
}

function skyAndGround(top, bottom, grass) {
  return `
    <defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${top}"/><stop offset="1" stop-color="${bottom}"/>
    </linearGradient></defs>
    <rect width="${W}" height="${ROAD_Y}" fill="url(#sky)"/>
    <rect y="${ROAD_Y - 18}" width="${W}" height="18" fill="${grass}"/>
    <rect y="${ROAD_Y}" width="${W}" height="${380 - ROAD_Y}" fill="#3a3a3a"/>
    <rect y="${ROAD_Y}" width="${W}" height="4" fill="#d6d6d6"/>`;
}

const roadDashes = tile(
  Array.from({ length: 8 }, (_, i) => `<rect x="${i * 125 + 20}" y="${ROAD_Y + 44}" width="60" height="6" rx="2" fill="#FFBD38"/>`).join(''),
);

function driveScene() {
  const r = rng(3);
  let far = '';
  for (let x = -100; x < W; x += 180 + r() * 60) {
    const h = 110 + r() * 90, w = 180 + r() * 100;
    far += `<path d="M ${x} ${ROAD_Y - 18} L ${x + w / 2} ${ROAD_Y - 18 - h} L ${x + w} ${ROAD_Y - 18} Z" fill="#7d8fa6"/>
      <path d="M ${x + w / 2 - 22} ${ROAD_Y - 18 - h + 30} L ${x + w / 2} ${ROAD_Y - 18 - h} L ${x + w / 2 + 22} ${ROAD_Y - 18 - h + 30} Z" fill="#fff"/>`;
  }
  far += `<path d="M 0 ${ROAD_Y - 18} Q 250 ${ROAD_Y - 80} 500 ${ROAD_Y - 18} T ${W} ${ROAD_Y - 18} Z" fill="#6fb55f"/>`;
  const houses = ['#e76f51', '#4dabf7', '#f4a261', '#9b5de5'];
  let near = '';
  for (let x = 0, i = 0; x < W; x += 250, i++) {
    // a little house
    near += `<rect x="${x + 20}" y="${ROAD_Y - 70}" width="70" height="52" fill="${houses[i % houses.length]}" stroke="#111" stroke-width="2"/>
      <path d="M ${x + 12} ${ROAD_Y - 68} L ${x + 55} ${ROAD_Y - 100} L ${x + 98} ${ROAD_Y - 68} Z" fill="#5b3a29" stroke="#111" stroke-width="2"/>
      <rect x="${x + 48}" y="${ROAD_Y - 44}" width="14" height="26" fill="#3b2a1e"/>
      <rect x="${x + 28}" y="${ROAD_Y - 60}" width="14" height="12" fill="#ffe7a3"/>
      <rect x="${x + 68}" y="${ROAD_Y - 60}" width="14" height="12" fill="#ffe7a3"/>`;
    // a tree and a lamp post
    near += `<circle cx="${x + 150}" cy="${ROAD_Y - 62}" r="30" fill="#2f8a3c"/>
      <circle cx="${x + 132}" cy="${ROAD_Y - 48}" r="22" fill="#3aa14a"/>
      <rect x="${x + 146}" y="${ROAD_Y - 40}" width="8" height="24" fill="#6b4423"/>
      <rect x="${x + 215}" y="${ROAD_Y - 110}" width="6" height="95" fill="#2b2b2b"/>
      <rect x="${x + 201}" y="${ROAD_Y - 116}" width="34" height="8" rx="4" fill="#2b2b2b"/>`;
  }
  return { sky: skyAndGround('#5fb0ff', '#d9efff', '#5fa354'), far, near };
}

function dragScene() {
  const r = rng(11);
  let far = '';
  for (let x = 0; x < W; x += 250) {
    far += `<rect x="${x}" y="${ROAD_Y - 140}" width="230" height="122" fill="#555c66"/>
      <rect x="${x}" y="${ROAD_Y - 148}" width="230" height="10" fill="#FFBD38"/>`;
    for (let i = 0; i < 40; i++) {
      const colors = ['#ff6b6b', '#4dabf7', '#ffd43b', '#69db7c', '#f783ac', '#fff'];
      far += `<circle cx="${x + 10 + r() * 210}" cy="${ROAD_Y - 130 + r() * 90}" r="4" fill="${colors[Math.floor(r() * colors.length)]}"/>`;
    }
  }
  let near = '';
  for (let x = 0; x < W; x += 200) {
    near += `<path d="M ${x + 20} ${ROAD_Y - 4} l 9 -26 l 9 26 Z" fill="#ff7a1a" stroke="#111" stroke-width="2"/>`;
  }
  return { sky: skyAndGround('#ffd88a', '#fff6e0', '#4f9a4a'), far, near };
}

const SCENES = { drag: dragScene, drive: driveScene };

function speedoSvg() {
  let ticks = '';
  for (let k = 0; k <= 160; k += 20) {
    const a = ((-120 + (k / 160) * 240 - 90) * Math.PI) / 180;
    const x1 = 100 + Math.cos(a) * 78, y1 = 100 + Math.sin(a) * 78;
    const x2 = 100 + Math.cos(a) * 66, y2 = 100 + Math.sin(a) * 66;
    const tx = 100 + Math.cos(a) * 54, ty = 104 + Math.sin(a) * 54;
    ticks += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#fff" stroke-width="3"/>
      <text x="${tx}" y="${ty}" font-size="12" fill="#ccc" text-anchor="middle">${k}</text>`;
  }
  return `<circle cx="100" cy="100" r="88" fill="#1a1a1a" stroke="#FFBD38" stroke-width="5"/>
    ${ticks}
    <g id="speedo-needle"><line x1="100" y1="100" x2="100" y2="30" stroke="#FFBD38" stroke-width="5" stroke-linecap="round"/></g>
    <circle cx="100" cy="100" r="8" fill="#FFBD38"/>
    <text id="speedo-num" x="100" y="150" font-size="26" font-weight="700" fill="#fff" text-anchor="middle">0</text>
    <text x="100" y="168" font-size="12" fill="#aaa" text-anchor="middle">km/h</text>`;
}

const fmtClock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export class TestTrack {
  constructor(root) {
    this.root = root;
    this.svg = root.querySelector('#track-svg');
    this.title = root.querySelector('#track-title');
    this.sub = root.querySelector('#track-sub');
    this.banner = root.querySelector('#track-banner');
    this.lights = root.querySelector('#start-lights');
    this.hud = {
      time: root.querySelector('#hud-time'),
      dist: root.querySelector('#hud-dist'),
      energy: root.querySelector('#hud-energy'),
      battery: root.querySelector('#hud-battery'),
      batteryFill: root.querySelector('#hud-battery-fill'),
      signal: root.querySelector('#hud-signal'),
      signalBox: root.querySelector('#hud-signal-box'),
      steps: root.querySelectorAll('.test-steps li'),
    };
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
      { kind: 'drag', title: 'Test 1 of 2: 0–100 km/h', sub: 'How fast can it speed up?' },
      { kind: 'drive', title: 'Test 2 of 2: Energy test', sub: 'A long drive with stops, slow parts and fast parts.' },
    ];
    for (let i = 0; i < tests.length; i++) {
      if (this.skipAll) break;
      this.hud.steps.forEach((li, j) => li.classList.toggle('active', j === i));
      this.hud.steps.forEach((li, j) => li.classList.toggle('done', j < i));
      await this.play(tests[i], design, results);
    }
    this.hud.steps.forEach((li) => { li.classList.remove('active'); li.classList.add('done'); });
  }

  setupScene(kind, design) {
    const sc = SCENES[kind]();
    this.svg.innerHTML = `
      ${sc.sky}
      <g id="lay-far">${tile(sc.far)}</g>
      <g id="lay-near">${tile(sc.near)}</g>
      <g id="lay-road">${roadDashes}</g>
      ${kind === 'drag' ? `<g id="lay-start"><rect x="${CAR_X + 372 * 0.86}" y="${ROAD_Y}" width="14" height="62" fill="#fff"/>
        <rect x="${CAR_X + 372 * 0.86 + 7}" y="${ROAD_Y}" width="7" height="62" fill="#111" opacity=".25"/></g>` : ''}
      <g transform="translate(${CAR_X} ${CAR_Y}) scale(${CAR_SCALE})">${carSvg(design, { xray: false })}</g>`;
    this.layers = {
      far: this.svg.querySelector('#lay-far'),
      near: this.svg.querySelector('#lay-near'),
      road: this.svg.querySelector('#lay-road'),
      start: this.svg.querySelector('#lay-start'),
    };
    this.wheels = [...this.svg.querySelectorAll('.wheel .spin')];
    this.scroll = 0;
    this.spin = 0;
  }

  draw(v, dtReal) {
    // v in m/s. Scroll the world at "real" speed so slow/fast looks right.
    this.scroll += v * PX_PER_M * dtReal;
    this.spin = (this.spin + (v * 25 * dtReal)) % 360;
    const s = this.scroll;
    this.layers.far.setAttribute('transform', `translate(${-((s * 0.15) % W)} 0)`);
    this.layers.near.setAttribute('transform', `translate(${-((s * 0.6) % W)} 0)`);
    this.layers.road.setAttribute('transform', `translate(${-(s % W)} 0)`);
    if (this.layers.start) this.layers.start.setAttribute('transform', `translate(${-s} 0)`);
    for (const w of this.wheels) w.setAttribute('transform', `rotate(${this.spin.toFixed(1)})`);
    const kmh = v * 3.6;
    this.needle.setAttribute('transform', `rotate(${(-120 + Math.min(kmh, 160) / 160 * 240).toFixed(1)} 100 100)`);
    this.speedNum.textContent = Math.round(kmh);
  }

  setBattery(fracLeft) {
    const pct = Math.max(0, Math.min(100, fracLeft * 100));
    this.hud.battery.textContent = `${pct.toFixed(1)}%`;
    this.hud.batteryFill.style.width = `${pct}%`;
  }

  showBanner(text, ms) {
    return new Promise((res) => {
      this.banner.textContent = text;
      this.banner.hidden = false;
      setTimeout(() => { this.banner.hidden = true; res(); }, this.skipAll ? 0 : ms);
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

  async play(test, design, results) {
    this.skipOne = false;
    this.title.textContent = test.title;
    this.sub.textContent = test.sub;
    this.banner.hidden = true;
    this.setupScene(test.kind, design);
    this.draw(0, 0);
    const kwh = results.car.kwh;
    this.setBattery(1);
    this.hud.signalBox.hidden = test.kind !== 'drive';
    this.hud.energy.textContent = '0.00 kWh';
    this.hud.dist.textContent = '0.00 km';
    this.hud.time.textContent = test.kind === 'drag' ? '0.00 s' : '0:00';

    if (test.kind === 'drag') {
      await this.startLights();
      const a = results.accel;
      const trace = a.trace;
      const endT = trace[trace.length - 1].t;
      const speedUp = Math.max(1, endT / 10);
      await this.loop(endT, speedUp, (t) => {
        let i = 0;
        while (i < trace.length - 2 && trace[i + 1].t < t) i++;
        const p = trace[i], q = trace[i + 1] ?? p;
        const f = q.t > p.t ? Math.min(1, (t - p.t) / (q.t - p.t)) : 0;
        const v = p.v + (q.v - p.v) * f;
        this.hud.time.textContent = `${t.toFixed(2)} s`;
        this.hud.dist.textContent = `${((p.x + (q.x - p.x) * f) / 1000).toFixed(2)} km`;
        return v;
      });
      this.hud.time.textContent = a.reached ? `${a.time.toFixed(2)} s` : 'too slow';
      await this.showBanner(a.reached ? `🏁 ${a.time.toFixed(1)} seconds!` : '🐢 Too slow to reach 100 km/h!', 1300);
      return;
    }

    const r = results.drive;
    const endT = r.speeds.length - 1;
    const playSeconds = 40;
    await this.loop(endT, endT / playSeconds, (t) => {
      const i = Math.min(Math.floor(t), endT - 1);
      const f = t - i;
      const v = r.speeds[i] + (r.speeds[i + 1] - r.speeds[i]) * f;
      const e = r.energy[i] + (r.energy[i + 1] - r.energy[i]) * f;
      this.hud.time.textContent = fmtClock(t);
      this.hud.dist.textContent = `${(r.distance[i] + (r.distance[i + 1] - r.distance[i]) * f).toFixed(2)} km`;
      this.hud.energy.textContent = `${e.toFixed(2)} kWh`;
      this.setBattery(1 - e / kwh);
      const stopped = DRIVE[Math.round(t)] < 0.3;
      this.hud.signal.className = stopped ? 'red' : 'green';
      return v;
    });
    this.hud.energy.textContent = `${r.kwh.toFixed(2)} kWh`;
    this.setBattery(1 - r.kwh / kwh);
    await this.showBanner(`⚡ ${r.kwhPerKm.toFixed(3)} kWh per km`, 1300);
  }

  /** Runs the frame loop from sim time 0 to endT. step(t) returns speed (m/s). */
  loop(endT, speedUp, step) {
    return new Promise((resolve) => {
      let t = 0;
      let last = performance.now();
      const frame = (now) => {
        if (this.skipOne) { this.draw(0, 0); step(endT); resolve(); return; }
        const dtReal = Math.min(0.1, (now - last) / 1000);
        if (now - last < FRAME_MS - 2) { requestAnimationFrame(frame); return; }
        last = now;
        t = Math.min(endT, t + dtReal * speedUp);
        const v = step(t);
        this.draw(v, dtReal);
        if (t >= endT) { resolve(); return; }
        requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
    });
  }
}

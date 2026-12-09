// =============================================================================
//  APP: wires the screens, controls and saving together
//  Flow: 1 Plan (who + targets) -> 2 Build -> 3 Test -> 4 Results
// =============================================================================
import { CHASSIS, MOTORS, DRIVES, BATTERY, DRAG, DEFAULT_DESIGN } from './data.js';
import { buildVehicle, runAllTests, summarize, batteryCost } from './physics.js';
import { carSvg } from './carRenderer.js';
import { TestTrack } from './testTrack.js';
import {
  METRICS, RECORDS, RECORD_INFO, TARGET_SLIDERS, checkTargets, makeHints, loadSave, writeSave, clearSave,
} from './goals.js';

const $ = (s) => document.querySelector(s);
const money = (x) => `$${Math.round(x).toLocaleString('en-US')}`;
const kg = (x) => `${Math.round(x).toLocaleString('en-US')} kg`;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------- state ----------
const save = loadSave();
let design = { ...DEFAULT_DESIGN, ...(save.design ?? {}) };
if (!CHASSIS.some((c) => c.id === design.chassis)) design = { ...DEFAULT_DESIGN };
let last = null; // { design, results, summary } from the latest test

function persist() {
  save.design = design;
  writeSave(save);
}

// ---------- views / steps ----------
function showView(id) {
  for (const v of document.querySelectorAll('.view')) v.hidden = v.id !== id;
  document.body.dataset.view = id;
  const stepFor = { 'view-plan': 'view-plan', 'view-design': 'view-design', 'view-track': 'test', 'view-results': 'view-results' };
  document.querySelectorAll('#steps [data-go]').forEach((b) => {
    b.classList.toggle('active', b.dataset.go === stepFor[id]);
    if (b.dataset.go === 'view-results') b.disabled = !last;
  });
  if (id === 'view-design') renderDesigner();
}

function partsText(d) {
  const car = buildVehicle(d);
  return `${car.chassis.name}, ${car.nMotors} ${car.motor.name.toLowerCase()} motor${car.nMotors > 1 ? 's' : ''}, ${car.kwh} kWh battery`;
}

// ---------- step 1: plan ----------
function buildTargetSliders() {
  $('#target-sliders').innerHTML = METRICS.map((m) => {
    const s = TARGET_SLIDERS[m.id];
    return `<div class="target-row">
      <p class="target-text">${m.icon} <b>${m.label}:</b> <span id="tt-${m.id}"></span></p>
      <input type="range" data-target="${m.id}" min="${s.min}" max="${s.max}" step="${s.step}" aria-label="${m.label} target">
    </div>`;
  }).join('');
}

function renderTargets() {
  for (const m of METRICS) {
    const input = document.querySelector(`[data-target="${m.id}"]`);
    input.value = save.targets[m.id];
    $(`#tt-${m.id}`).textContent = m.targetText(save.targets[m.id]);
  }
}

function recordCard(info) {
  const r = RECORDS[info.id];
  const s = r.summary;
  return `<div class="record">
    <div class="record-head"><span class="m-icon">${info.icon}</span><b>${info.name}</b></div>
    <svg viewBox="20 60 570 180" aria-hidden="true">${carSvg(r.design)}</svg>
    <div class="mini">${partsText(r.design)}</div>
    <table class="rec-stats">${METRICS.map((m) => `<tr class="${m.id === info.metric ? 'star' : ''}">
      <td>${m.icon} ${m.label}</td><td>${m.fmt(s[m.id])}</td></tr>`).join('')}</table>
  </div>`;
}

function renderPlan() {
  $('#who-for').value = save.whoFor;
  renderTargets();
  $('#records').innerHTML = RECORD_INFO.map(recordCard).join('');
}

// ---------- step 2: build ----------
function buildControls() {
  $('#chassis-opts').innerHTML = CHASSIS.map((c) => {
    const body = buildVehicle({ ...DEFAULT_DESIGN, chassis: c.id }); // body price/weight include its wheels
    return `
    <button class="card" data-chassis="${c.id}">
      <svg viewBox="20 60 570 180" aria-hidden="true">${carSvg({ ...DEFAULT_DESIGN, chassis: c.id }, { xray: false })}</svg>
      <b>${c.name}</b>
      <span class="mini">${money(body.cost.chassis)}</span>
      <span class="mini">${kg(body.mass.chassis)}</span>
      <span class="mini">Drag: <b class="drag-${c.drag}">${DRAG[c.drag].label}</b></span>
      <span class="mini">Battery up to ${c.maxBattery} kWh</span>
    </button>`;
  }).join('');

  $('#motor-opts').innerHTML = MOTORS.map((m) => `
    <button class="seg-btn" data-motor="${m.id}">
      <b>${m.name}</b><span class="mini">${m.power} kW</span><span class="mini">${money(m.cost)} · ${m.mass} kg</span>
    </button>`).join('');

  $('#drive-opts').innerHTML = DRIVES.map((d) => `
    <button class="seg-btn" data-drive="${d.id}">
      <b>${d.name}</b><span class="mini">${d.sub}</span>
    </button>`).join('');

  const bat = $('#battery');
  bat.min = BATTERY.min;
  bat.step = BATTERY.step;
}

function stackBar(parts, max) {
  const colors = { chassis: '#FFBD38', motors: '#3b82f6', battery: '#22c55e', driver: '#f472b6' };
  return `<div class="stack">${Object.entries(parts).map(([k, v]) =>
    `<span style="width:${(v / max) * 100}%;background:${colors[k]}" title="${k}"></span>`).join('')}</div>`;
}

function renderTargetCard() {
  const car = buildVehicle(design);
  $('#target-card').innerHTML = `
    <div class="mc-label">Our car is for</div>
    <p class="who">${save.whoFor ? esc(save.whoFor) : '<i>(you haven\'t said yet: go back to Plan)</i>'}</p>
    <div class="mc-label">Our targets</div>
    <ul class="target-list">${METRICS.map((m) => {
      let mark = '';
      if (m.id === 'cost') mark = car.totalCost <= save.targets.cost ? ' <span class="ok">✓</span>' : ' <span class="no">✗</span>';
      return `<li>${m.icon} ${m.targetText(save.targets[m.id])}${mark}</li>`;
    }).join('')}</ul>`;
}

function renderDesigner() {
  const maxBatt = CHASSIS.find((c) => c.id === design.chassis)?.maxBattery ?? BATTERY.min;
  if (design.battery > maxBatt) design.battery = maxBatt;
  const car = buildVehicle(design);
  const ch = car.chassis;

  document.querySelectorAll('[data-chassis]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.chassis === design.chassis));
  document.querySelectorAll('[data-motor]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.motor === design.motor));
  document.querySelectorAll('[data-drive]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.drive === design.drive));

  const bat = $('#battery');
  bat.max = ch.maxBattery;
  bat.value = design.battery;
  $('#battery-out').textContent = `${design.battery} kWh`;
  $('#battery-note').innerHTML = `Gives up to <b>${Math.round(car.packKw)} kW</b> of power · ${kg(car.mass.battery)} · ${money(batteryCost(design.battery))}.
    The ${ch.name} fits up to ${ch.maxBattery} kWh.`;

  $('#car-preview').innerHTML = carSvg(design);

  const usable = Math.min(car.motorKw, car.packKw);
  const pwrMax = Math.max(car.motorKw, car.packKw, 1);
  $('#stats').innerHTML = `
    <div class="stat"><div class="stat-top"><span>⚖️ Weight</span><b>${kg(car.totalMass)}</b></div>${stackBar(car.mass, 3000)}</div>
    <div class="stat"><div class="stat-top"><span>💲 Price</span><b>${money(car.totalCost)}</b></div>${stackBar(car.cost, 80000)}</div>
    <div class="stat"><div class="stat-top"><span>⚡ Power</span><b>${Math.round(usable)} kW</b></div>
      <div class="pbar"><span>Motors</span><div><i style="width:${(car.motorKw / pwrMax) * 100}%;background:#3b82f6"></i></div><em>${car.motorKw} kW</em></div>
      <div class="pbar"><span>Battery</span><div><i style="width:${(car.packKw / pwrMax) * 100}%;background:#22c55e"></i></div><em>${Math.round(car.packKw)} kW</em></div>
    </div>
    <div class="legend"><span style="--c:#FFBD38">Body</span><span style="--c:#3b82f6">Motors</span><span style="--c:#22c55e">Battery</span><span style="--c:#f472b6">Driver</span></div>`;

  const warn = [];
  if (car.packKw < car.motorKw) warn.push(`Your battery can only give ${Math.round(car.packKw)} kW. Your motors want ${car.motorKw} kW! A bigger battery gives more power.`);
  if (car.totalCost > save.targets.cost) warn.push(`This car costs more than your target (${money(save.targets.cost)}).`);
  $('#warnings').innerHTML = warn.map((w) => `<p>⚠️ ${w}</p>`).join('');

  renderTargetCard();
  persist();
}

// ---------- step 4: results ----------
function renderResults() {
  if (!last) return;
  const { results: r, summary: s } = last;
  $('#results-car').innerHTML = carSvg(last.design);
  $('#results-who').innerHTML = save.whoFor ? `Our car is for: <b>${esc(save.whoFor)}</b>` : '';
  const chk = checkTargets(s, save.targets);
  $('#results-table').innerHTML = `<table class="res">
    <thead><tr><th></th><th></th><th>Our car</th><th>Our target</th><th></th></tr></thead>
    <tbody>${chk.list.map((x) => `<tr class="${x.ok ? 'ok' : 'no'}">
      <td class="ri">${x.metric.icon}</td>
      <td>${x.metric.label}<div class="mini">${x.metric.what}</div></td>
      <td class="rv">${x.metric.fmt(x.value)}</td>
      <td class="rt">${x.metric.low ? '≤' : '≥'} ${x.metric.fmt(x.target)}</td>
      <td class="rc">${x.ok ? '✅' : '❌'}</td></tr>`).join('')}</tbody>
  </table>
  <p class="verdict ${chk.met === 4 ? 'ok' : 'no'}">${chk.met === 4
    ? '🎉 Our car hits all 4 targets!'
    : `Our car hits ${chk.met} of 4 targets. Change it and test again!`}</p>
  ${s.keptUp ? '' : '<p class="bad">🐢 Your car could not keep up with traffic!</p>'}`;
  $('#hints').innerHTML = makeHints(r).map((h) => `<li>${h}</li>`).join('');
  renderCompare();
}

function renderCompare() {
  const rows = [];
  if (last) rows.push({ label: '🧪 Our car (just tested)', design: last.design, s: last.summary, cls: 'current' });
  if (save.final) rows.push({ label: '💾 Our final car', design: save.final.design, s: save.final.summary, cls: 'final' });
  for (const info of RECORD_INFO) {
    rows.push({ label: `${info.icon} ${info.name}`, design: RECORDS[info.id].design, s: RECORDS[info.id].summary, cls: 'record-row' });
  }
  $('#compare').innerHTML = `<table class="cmp">
    <thead><tr><th>Car</th>${METRICS.map((m) => `<th>${m.icon} ${m.label}</th>`).join('')}</tr></thead>
    <tbody>${rows.map((r) => `<tr class="${r.cls}">
      <td><b>${r.label}</b><div class="mini">${partsText(r.design)}</div></td>
      ${METRICS.map((m) => {
        const hit = r.cls !== 'record-row' && checkTargets(r.s, save.targets).list.find((x) => x.metric.id === m.id).ok;
        return `<td class="${hit ? 'hit' : ''}">${m.fmt(r.s[m.id])}</td>`;
      }).join('')}
    </tr>`).join('')}</tbody></table>
    <p class="mini">Green = hits our target. Each record car is the best at one thing, but none of them is good at everything!</p>`;
}

function saveFinal() {
  if (!last) return;
  save.final = { design: { ...last.design }, summary: last.summary };
  persist();
  renderResults();
  flash('Saved as our final car! ✓');
}

function flash(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(flash.timer);
  flash.timer = setTimeout(() => { t.hidden = true; }, 2000);
}

// ---------- printing ----------
function buildPrintSheet() {
  const date = new Date().toLocaleDateString('en-CA', { year: 'numeric', month: 'long', day: 'numeric' });
  const car = save.final ?? (last ? { design: last.design, summary: last.summary } : null);
  let carBlock = '<p>No car tested yet.</p>';
  if (car) {
    const chk = checkTargets(car.summary, save.targets);
    carBlock = `<div class="p-row">
      <svg viewBox="20 60 570 180">${carSvg(car.design)}</svg>
      <div><p><b>Parts:</b> ${partsText(car.design)}</p>
      <p><b>Weight:</b> ${kg(car.summary.mass)}</p></div></div>
      <table class="p-table"><tr><th></th><th>Our car</th><th>Our target</th><th>Hit it?</th></tr>
      ${chk.list.map((x) => `<tr><td>${x.metric.icon} ${x.metric.label}</td><td>${x.metric.fmt(x.value)}</td>
        <td>${x.metric.low ? '≤' : '≥'} ${x.metric.fmt(x.target)}</td><td>${x.ok ? '✅ Yes' : '❌ No'}</td></tr>`).join('')}
      </table>
      <p><b>Our car hits ${chk.met} of 4 targets.</b>${save.final ? '' : ' <i>(last car tested; not saved as final)</i>'}</p>`;
  }
  $('#print-sheet').innerHTML = `
    <h1>Our Electric Car Design</h1>
    <p><b>Group:</b> ${esc(save.groupName) || '________________'} &nbsp; · &nbsp; <b>Date:</b> ${date}</p>
    <div class="p-block"><h3>👥 Our car is for</h3><p>${esc(save.whoFor) || '______________________________________________'}</p></div>
    <div class="p-block"><h3>🚗 Our car</h3>${carBlock}</div>
    <div class="p-block"><h3>🏆 Record cars (best at one thing)</h3>
      <table class="p-table"><tr><th>Car</th>${METRICS.map((m) => `<th>${m.icon} ${m.label}</th>`).join('')}</tr>
      ${RECORD_INFO.map((info) => `<tr><td>${info.icon} ${info.name}</td>${METRICS.map((m) => `<td>${m.fmt(RECORDS[info.id].summary[m.id])}</td>`).join('')}</tr>`).join('')}
      </table></div>
    <div class="p-block"><h3>✏️ What did we have to give up to hit our targets?</h3>
      <div class="lines"></div><div class="lines"></div></div>`;
}

// ---------- tests ----------
let track;
let running = false;
async function runTests() {
  if (running) return;
  running = true;
  const d = { ...design };
  const results = runAllTests(d);
  last = { design: d, results, summary: summarize(results) };
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!reduced) {
    showView('view-track');
    await track.run(d, results);
  }
  showView('view-results');
  renderResults();
  running = false;
}

// ---------- events ----------
function bindEvents() {
  $('#steps').addEventListener('click', (e) => {
    const b = e.target.closest('[data-go]');
    if (!b || b.disabled || running) return;
    if (b.dataset.go === 'test') runTests();
    else {
      showView(b.dataset.go);
      if (b.dataset.go === 'view-results') renderResults();
    }
  });

  $('#who-for').addEventListener('input', (e) => { save.whoFor = e.target.value; persist(); });
  $('#target-sliders').addEventListener('input', (e) => {
    const id = e.target.dataset.target;
    if (!id) return;
    save.targets[id] = +e.target.value;
    renderTargets();
    persist();
  });
  $('#to-build').addEventListener('click', () => showView('view-design'));

  $('#chassis-opts').addEventListener('click', (e) => {
    const b = e.target.closest('[data-chassis]');
    if (b) { design.chassis = b.dataset.chassis; renderDesigner(); }
  });
  $('#motor-opts').addEventListener('click', (e) => {
    const b = e.target.closest('[data-motor]');
    if (b) { design.motor = b.dataset.motor; renderDesigner(); }
  });
  $('#drive-opts').addEventListener('click', (e) => {
    const b = e.target.closest('[data-drive]');
    if (b) { design.drive = b.dataset.drive; renderDesigner(); }
  });
  $('#battery').addEventListener('input', (e) => { design.battery = +e.target.value; renderDesigner(); });

  $('#run-btn').addEventListener('click', runTests);
  $('#retest-btn').addEventListener('click', runTests);
  $('#back-btn').addEventListener('click', () => showView('view-design'));
  $('#targets-btn').addEventListener('click', () => showView('view-plan'));
  $('#save-btn').addEventListener('click', saveFinal);

  $('#group-name').addEventListener('input', (e) => { save.groupName = e.target.value; persist(); });
  $('#print-btn').addEventListener('click', () => { buildPrintSheet(); window.print(); });
  window.addEventListener('beforeprint', buildPrintSheet);
  $('#help-btn').addEventListener('click', () => $('#help-dialog').showModal());
  $('#help-close').addEventListener('click', () => $('#help-dialog').close());
  $('#reset-btn').addEventListener('click', () => {
    if (!confirm('Start over? This deletes your plan and saved car on this computer.')) return;
    clearSave();
    location.reload();
  });
}

// ---------- start ----------
function init() {
  $('#group-name').value = save.groupName;
  buildTargetSliders();
  buildControls();
  bindEvents();
  track = new TestTrack($('#view-track'));
  renderPlan();
  showView('view-plan');
}

init();

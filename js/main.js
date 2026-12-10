// =============================================================================
//  APP: wires the screens, controls and saving together
//  Flow: 1 Plan (who + targets) -> 2 Build -> 3 Test -> 4 Results
// =============================================================================
import {
  SIZES, BODIES, SHAPES, MOTORS, DRIVES, BATTERY, SWATCHES, WHEEL_STYLES, DEFAULT_DESIGN,
} from './data.js';
import {
  buildVehicle, runAllTests, summarize, batteryCost, fixDesign, physicsKey, seatRange, seatRows, findBody,
} from './physics.js';
import { carSvg, carTopSvg, carBottomSvg, wheelThumb, motorIcon, suitcaseIcon } from './carRenderer.js';
import { TestTrack } from './testTrack.js';
import {
  METRICS, RECORDS, RECORD_INFO, CHALLENGES, challengeTargets, starsFor, starsHtml, levelText, checkTargets,
  clampTargets, makeHints, loadSave, writeSave, clearSave,
} from './goals.js';

const $ = (s) => document.querySelector(s);
const $$ = (s) => document.querySelectorAll(s);
const money = (x) => `$${Math.round(x).toLocaleString('en-US')}`;
const kg = (x) => `${Math.round(x).toLocaleString('en-US')} kg`;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------- state ----------
const save = loadSave();
let design = fixDesign({ ...DEFAULT_DESIGN, ...(save.design ?? {}) });
let last = null; // { design, results, summary } from the latest test
let tab = 'body';

function persist() {
  save.design = design;
  writeSave(save);
}

// ---------- missions: 2 challenges (we set the targets), then their own car ----------
/** The challenge being worked on, or null for "our own car". */
const challenge = () => CHALLENGES.find((c) => c.id === save.mission) ?? null;
/** Targets that count right now. */
const activeTargets = () => (challenge() ? challengeTargets(challenge()) : save.targets);
/** Who the car is for right now (plain text). */
const whoText = () => (challenge() ? challenge().customer : save.whoFor);
/** A mission is open once the one before it is done. "own" comes after the last challenge. */
function isUnlocked(id) {
  const i = CHALLENGES.findIndex((c) => c.id === id);
  if (i === 0) return true;
  const before = i > 0 ? CHALLENGES[i - 1] : CHALLENGES[CHALLENGES.length - 1];
  return !!save.done[before.id];
}
const missionIds = () => [...CHALLENGES.map((c) => c.id), 'own'];
function missionLabel(id) {
  const i = CHALLENGES.findIndex((c) => c.id === id);
  return i >= 0 ? `${CHALLENGES[i].icon} Challenge ${i + 1}: ${CHALLENGES[i].name}` : '⭐ Our own car';
}

function renderMissions() {
  $('#missions').innerHTML = missionIds().map((id, i) => {
    const open = isUnlocked(id);
    const mark = save.done[id] ? ' ✓' : open ? '' : ' 🔒';
    const short = id === 'own' ? '⭐ Our own' : `${CHALLENGES[i].icon} ${i + 1} ${CHALLENGES[i].tab}`;
    return `<button class="mission" data-mission="${id}" aria-pressed="${save.mission === id}" ${open ? '' : 'disabled'}
      title="${open ? missionLabel(id) : 'Finish the challenge before this one first'}">${short}${mark}</button>`;
  }).join('');
}

function setMission(id) {
  if (!isUnlocked(id) || running) return;
  save.mission = id;
  persist();
  renderMissions();
  renderPlan();
  showView('view-plan');
}

// ---------- views / steps ----------
function showView(id) {
  for (const v of $$('.view')) v.hidden = v.id !== id;
  document.body.dataset.view = id;
  const stepFor = { 'view-plan': 'view-plan', 'view-design': 'view-design', 'view-track': 'test', 'view-results': 'view-results' };
  $$('#steps [data-go]').forEach((b) => {
    b.classList.toggle('active', b.dataset.go === stepFor[id]);
    if (b.dataset.go === 'view-results') b.disabled = !last;
  });
  if (id === 'view-design') renderDesigner();
}

/** "Sporty mid-size sedan · 5 seats · 2 large motors · 90 kWh" */
function partsText(d) {
  const car = buildVehicle(d);
  const motors = `${car.nMotors} ${car.motor.name.toLowerCase()} motor${car.nMotors > 1 ? 's' : ''}`;
  const body = `${car.shape.name} ${car.size.name.toLowerCase()} ${car.body.name === 'SUV' ? 'SUV' : car.body.name.toLowerCase()}`;
  return [body, `${car.seats} seats`, motors, `${car.kwh} kWh`].join(' · ');
}

/**
 * Cars side by side: one column per car, one row per target, rated in stars.
 * cars: [{ label, design, s (results), star (record's target id), hits (target id -> true/false) }]
 */
function starTable(cars, { pictures = true, parts = true } = {}) {
  return `<table class="stbl">
    <thead><tr><th></th>${cars.map((c) => `<th class="${c.cls ?? ''}">
      ${pictures ? `<svg viewBox="10 55 590 185" aria-hidden="true">${carSvg(c.design)}</svg>` : ''}
      <b>${c.label}</b>${parts ? `<div class="mini">${partsText(c.design)}</div>` : ''}</th>`).join('')}</tr></thead>
    <tbody>${METRICS.map((m) => `<tr>
      <th class="rowh" title="${m.what}">${m.icon} ${m.label}</th>
      ${cars.map((c) => {
        const v = c.s[m.id];
        const cls = c.star === m.id ? 'star' : c.hits?.[m.id] === true ? 'hit' : c.hits?.[m.id] === false ? 'miss' : '';
        return `<td class="${cls}">${starsHtml(starsFor(m, v))}<small>${m.fmt(v)}</small></td>`;
      }).join('')}
    </tr>`).join('')}</tbody></table>`;
}

const recordCols = () => RECORD_INFO.map((info) => ({
  label: `${info.icon} ${info.name}`, design: RECORDS[info.id].design, s: RECORDS[info.id].summary, star: info.metric, cls: 'record-col',
}));

// ---------- step 1: plan ----------
function buildTargets() {
  $('#targets').innerHTML = METRICS.map((m) => `<div class="tgt" data-metric="${m.id}">
      <div class="tgt-head" title="${m.what}">${m.icon} <b>${m.label}</b></div>
      <div class="star-pick" role="group" aria-label="${m.label} target">
        <button type="button" class="zero" data-tgt="${m.id}" data-n="0" title="${levelText(m, 0)}" aria-label="No target">✕</button>
        ${[1, 2, 3, 4, 5].map((n) => `<button type="button" class="star-btn" data-tgt="${m.id}" data-n="${n}"
          title="${n} star${n > 1 ? 's' : ''}: ${levelText(m, n)}" aria-label="${n} star${n > 1 ? 's' : ''}">★</button>`).join('')}
      </div>
      <div class="tgt-text" id="tt-${m.id}"></div>
    </div>`).join('');
}

/** Show the target's value and example. preview: a star the pointer is on (not chosen yet). */
function renderTarget(m, preview) {
  const n = preview ?? save.targets[m.id];
  $$(`[data-tgt="${m.id}"]`).forEach((b) => {
    const k = +b.dataset.n;
    b.setAttribute('aria-pressed', k === 0 ? save.targets[m.id] === 0 : k <= save.targets[m.id]);
    b.classList.toggle('lit', k > 0 && k <= n);
  });
  const el = $(`#tt-${m.id}`);
  el.textContent = levelText(m, n);
  el.classList.toggle('preview', preview !== undefined);
}

function renderTargets() {
  for (const m of METRICS) renderTarget(m);
}

function setTarget(id, n) {
  save.targets = clampTargets({ ...save.targets, [id]: n });
  renderTargets();
  persist();
}

function renderPlan() {
  const ch = challenge();
  $('#plan-challenge').hidden = !ch;
  $('#plan-own').hidden = !!ch;
  if (ch) {
    const i = CHALLENGES.indexOf(ch);
    const t = challengeTargets(ch);
    $('#cust-title').textContent = `${ch.icon} Challenge ${i + 1}: ${ch.name}`;
    $('#cust-who').textContent = ch.customer;
    $('#cust-profile').textContent = ch.profile;
    $('#cust-done').hidden = !save.done[ch.id];
    $('#cust-name').textContent = ch.who;
    $('#cust-targets').innerHTML = METRICS.filter((m) => t[m.id] > 0).map((m) => `<div class="tgt fixed">
        <div class="tgt-head" title="${m.what}">${m.icon} <b>${m.label}</b></div>
        <div class="stars-big">${starsHtml(t[m.id])}</div>
        <div class="tgt-text">${levelText(m, t[m.id])}</div>
      </div>`).join('');
    const free = METRICS.filter((m) => !t[m.id]).map((m) => m.label.toLowerCase());
    $('#cust-free').textContent = free.length ? `${ch.who} doesn't mind about: ${free.join(', ')}.` : '';
  } else {
    $('#who-for').value = save.whoFor;
    renderTargets();
  }
  $('#records').innerHTML = starTable(recordCols());
}

// ---------- step 2: build ----------
const thumbSvg = (d) => `<svg viewBox="10 55 590 185" aria-hidden="true">${carSvg(d)}</svg>`;

function buildControls() {
  $('#size-opts').innerHTML = SIZES.map((s) => {
    const b = BODIES.find((x) => x.size === s.id);
    const types = BODIES.filter((x) => x.size === s.id);
    const seatMax = Math.max(...types.map((x) => seatRange(x)[1]));
    return `<button class="card" data-size="${s.id}">
      ${thumbSvg({ ...DEFAULT_DESIGN, body: b.id, seats: 2, battery: 40 })}
      <b>${s.name}</b><span class="mini">2–${seatMax} seats</span></button>`;
  }).join('');

  $('#motor-opts').innerHTML = MOTORS.map((m) => `
    <button class="seg-btn" data-motor="${m.id}">
      <b>${m.name}</b><span class="mini">${m.power} kW · ${money(m.cost)}</span>
      <span class="mini">${m.mass} kg each</span>
    </button>`).join('');

  $('#drive-opts').innerHTML = DRIVES.map((d) => `
    <button class="seg-btn" data-drive="${d.id}">
      <b>${d.name}</b><span class="mini">${d.sub}</span>
    </button>`).join('');

  for (const el of $$('.swatches')) {
    el.innerHTML = SWATCHES.map((c) => `<button class="swatch" data-colour="${c}" style="--c:${c}" aria-label="Colour ${c}"></button>`).join('');
  }

  $('.car-key').innerHTML = `<span class="k-batt"></span> battery <span class="k-icon">${motorIcon()}</span> motor
    <span class="k-seat"></span> seat <span class="k-icon">${suitcaseIcon()}</span> suitcase`;

  const bat = $('#battery');
  bat.min = BATTERY.min;
  bat.step = BATTERY.step;
}

function setTab(name) {
  tab = name;
  $$('.tabs [data-tab]').forEach((b) => b.setAttribute('aria-selected', b.dataset.tab === name));
  $$('.tab-panel').forEach((p) => { p.hidden = p.dataset.panel !== name; });
}

function stackBar(parts, max, colors) {
  return `<div class="stack">${Object.entries(parts).map(([k, v]) =>
    `<span style="width:${Math.min(100, (v / max) * 100)}%;background:${colors[k]}" title="${k}"></span>`).join('')}</div>`;
}
const PART_COLORS = { body: '#FFBD38', seats: '#a78bfa', motors: '#3b82f6', battery: '#22c55e', driver: '#f472b6' };

/** Our targets, with what this car has now. Things that need a test show "?" until it is tested. */
function renderTargetCard(car) {
  const tested = last && physicsKey(last.design) === physicsKey(design) ? last.summary : null;
  const live = { cost: car.totalCost, seats: car.seats, suitcases: car.suitcases };
  const targets = activeTargets();
  const rows = METRICS.map((m) => {
    const t = targets[m.id];
    const v = m.id in live ? live[m.id] : tested ? tested[m.id] : null;
    let now = '<span class="q" title="Test the car to find out">?</span>';
    if (v !== null) {
      const st = starsFor(m, v);
      // the ✓/✗ always takes the same space (empty when there's no target) so the stars line up
      now = `${starsHtml(st)}<span class="mark ${t ? (st >= t ? 'ok' : 'no') : ''}">${t ? (st >= t ? '✓' : '✗') : ''}</span>`;
    }
    return `<tr class="${t ? '' : 'off'}"><td>${m.icon} ${m.label}</td><td class="goal">${t ? starsHtml(t) : '<span class="q">none</span>'}</td><td class="now">${now}</td></tr>`;
  }).join('');
  const ch = challenge();
  $('#target-card').innerHTML = `
    <div class="mc-label">${ch ? `${ch.icon} Challenge ${CHALLENGES.indexOf(ch) + 1}: our car is for` : 'Our car is for'}</div>
    <p class="who">${whoText() ? esc(whoText()) : '<i>(you haven\'t said yet: go back to Plan)</i>'}</p>
    <table class="tc"><thead><tr><th>Target</th><th>Goal</th><th>Now</th></tr></thead><tbody>${rows}</tbody></table>
    <p class="mini">${tested ? '✓ = hits the target.' : '? = test the car to find out.'}</p>`;
}

function renderDesigner() {
  design = fixDesign(design);
  const car = buildVehicle(design);
  const body = car.body;

  // Pictures that only depend on the body, seats and looks are redrawn only when those change
  // (so dragging the battery slider stays quick on slow Chromebooks).
  const looksKey = [design.body, design.shape, design.seats, design.color, design.accent, design.wheels].join('|');
  const looksChanged = looksKey !== renderDesigner.looksKey;
  renderDesigner.looksKey = looksKey;

  // body tab
  $$('[data-size]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.size === body.size));
  const types = BODIES.filter((b) => b.size === body.size);
  if (looksChanged) $('#type-opts').innerHTML = types.map((b) => {
    const c = buildVehicle({ ...design, body: b.id });
    return `<button class="seg-btn type-btn" data-body="${b.id}" aria-pressed="${b.id === body.id}">
      ${thumbSvg({ ...design, body: b.id })}
      <b>${b.name}</b><span class="mini">${money(c.cost.body)} · drag ${c.dragNum}</span></button>`;
  }).join('');
  $('#drag-out').innerHTML = `<span class="drag-label">Drag ${car.dragNum}/10</span><span class="dragbar">${Array.from({ length: 10 }, (_, i) => `<i class="${i < car.dragNum ? 'on' : ''}"></i>`).join('')}</span>`;
  if (looksChanged) $('#shape-opts').innerHTML = SHAPES.map((s) => `
    <button class="seg-btn type-btn" data-shape="${s.id}" aria-pressed="${s.id === design.shape}">
      ${thumbSvg({ ...design, shape: s.id })}
      <b>${s.name}</b><span class="mini">Drag ${s.drag > 0 ? '+' : '−'}${Math.abs(s.drag)} · ${s.cost ? `+${money(s.cost)}` : '+$0'}</span>
    </button>`).join('');

  const [sMin, sMax] = seatRange(body);
  const seats = $('#seats');
  seats.min = sMin;
  seats.max = sMax;
  seats.value = design.seats;
  $('#seats-out').textContent = `${design.seats}`;
  const rows = seatRows(body, design.seats);
  const inRows = rows.reduce((a, b) => a + b, 0);
  const roomLeft = body.rows.slice(0, rows.length).reduce((a, b) => a + b, 0);
  const nextRow = rows.length < body.rows.length && design.seats === roomLeft
    ? ' One more seat = a new row (fewer suitcases, smaller battery).' : '';
  $('#seats-note').innerHTML = `<b>${rows.length} row${rows.length > 1 ? 's' : ''}</b> (${rows.join(' + ')} = ${inRows}) · 🧳 <b>${car.suitcases}</b> suitcases · 🔋 up to <b>${car.maxBattery} kWh</b>.${nextRow}`;

  // power tab
  $$('[data-motor]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.motor === design.motor));
  $$('[data-drive]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.drive === design.drive));
  const bat = $('#battery');
  bat.max = car.maxBattery;
  bat.value = design.battery;
  $('#battery-out').textContent = `${design.battery} kWh`;
  $('#battery-note').innerHTML = `Gives up to <b>${Math.round(car.packKw)} kW</b> of power · ${kg(car.mass.battery)} · ${money(batteryCost(design.battery))}.
    This ${body.name.toLowerCase()} with ${design.seats} seats fits up to <b>${car.maxBattery} kWh</b>.`;

  // looks tab
  $('#color').value = design.color;
  $('#accent').value = design.accent;
  $$('.swatch').forEach((s) => {
    const which = s.parentElement.dataset.for;
    s.setAttribute('aria-pressed', s.dataset.colour.toLowerCase() === design[which].toLowerCase());
  });
  if (looksChanged) {
    $('#wheel-opts').innerHTML = WHEEL_STYLES.map((w) => `
      <button class="wheel-btn" data-wheels="${w.id}" aria-pressed="${w.id === design.wheels}">
        <svg viewBox="0 0 80 80" aria-hidden="true">${wheelThumb(w.id, design.accent)}</svg><span class="mini">${w.name}</span></button>`).join('');
    $('#car-side').innerHTML = carSvg(design);
    $('#car-top').innerHTML = carTopSvg(design);
  }
  $('#car-bottom').innerHTML = carBottomSvg(design);

  // right side
  renderTargetCard(car);
  const usable = Math.min(car.motorKw, car.packKw);
  const pwrMax = Math.max(car.motorKw, car.packKw, 1);
  $('#stats').innerHTML = `
    <div class="stat"><div class="stat-top"><span>⚖️ Weight</span><b>${kg(car.totalMass)}</b></div>${stackBar(car.mass, 3200, PART_COLORS)}</div>
    <div class="stat"><div class="stat-top"><span>💲 Price</span><b>${money(car.totalCost)}</b></div>${stackBar(car.cost, 100000, PART_COLORS)}</div>
    <div class="legend">${['body', 'seats', 'motors', 'battery', 'driver'].map((k) => `<span style="--c:${PART_COLORS[k]}">${k[0].toUpperCase() + k.slice(1)}</span>`).join('')}</div>`;
  $('#power-stat').innerHTML = `<div class="stat-top"><span>⚡ Power the car can use</span><b>${Math.round(usable)} kW</b></div>
    <div class="pbar"><span>Motors</span><div><i style="width:${(car.motorKw / pwrMax) * 100}%;background:#3b82f6"></i></div><em>${car.motorKw} kW</em></div>
    <div class="pbar"><span>Battery</span><div><i style="width:${(car.packKw / pwrMax) * 100}%;background:#22c55e"></i></div><em>${Math.round(car.packKw)} kW</em></div>`;

  const warn = [];
  if (car.packKw < car.motorKw) warn.push(`Your battery can only give ${Math.round(car.packKw)} kW. Your motors want ${car.motorKw} kW! A bigger battery gives more power.`);
  $('#warnings').innerHTML = warn.map((w) => `<p>⚠️ ${w}</p>`).join('');

  persist();
}

function changeDesign(changes) {
  design = fixDesign({ ...design, ...changes });
  renderDesigner();
}

// ---------- step 4: results ----------
function hitsFor(s) {
  return Object.fromEntries(checkTargets(s, activeTargets()).list.filter((x) => x.active).map((x) => [x.metric.id, x.ok]));
}

function verdictText(chk) {
  const ch = challenge();
  if (chk.total === 0) return 'You didn\'t set any targets. Go back to Plan and pick some stars!';
  if (chk.met === chk.total) return ch ? `🎉 Challenge complete! ${ch.who} loves it!` : `🎉 Our car hits all ${chk.total} targets!`;
  return `Our car hits ${chk.met} of ${chk.total} targets. Change it and test again!`;
}

/** The button after a finished challenge: on to the next challenge, or to our own car. */
function renderNextMission(allHit) {
  const btn = $('#next-mission');
  const ch = challenge();
  if (!ch || !allHit) { btn.hidden = true; return; }
  const ids = missionIds();
  const next = ids[ids.indexOf(ch.id) + 1];
  btn.dataset.mission = next;
  const i = CHALLENGES.findIndex((c) => c.id === next);
  btn.textContent = next === 'own' ? '⭐ Next: our own car →' : `${CHALLENGES[i].icon} Next: Challenge ${i + 1} →`;
  btn.hidden = false;
}

function renderResults() {
  if (!last) return;
  const { results: r, summary: s } = last;
  $('#results-car').innerHTML = carSvg(last.design);
  const ch = challenge();
  $('#results-who').innerHTML = whoText()
    ? `${ch ? `${ch.icon} <b>Challenge ${CHALLENGES.indexOf(ch) + 1}</b> · ` : ''}Our car is for: <b>${esc(whoText())}</b>` : '';
  const chk = checkTargets(s, activeTargets());
  const allHit = chk.total > 0 && chk.met === chk.total;
  if (ch && allHit && !save.done[ch.id]) {
    save.done[ch.id] = true;
    persist();
    renderMissions();
  }
  renderNextMission(allHit);
  $('#targets-btn').textContent = ch ? '👤 Customer' : '🎯 Targets';
  $('#results-table').innerHTML = `<table class="res">
    <thead><tr><th></th><th></th><th>Our car</th><th>Our target</th><th></th></tr></thead>
    <tbody>${chk.list.map((x) => `<tr class="${!x.active ? 'off' : x.ok ? 'ok' : 'no'}">
      <td class="ri">${x.metric.icon}</td>
      <td title="${x.metric.what}">${x.metric.label}</td>
      <td class="rv">${starsHtml(x.stars)}<small>${x.metric.fmt(x.value)}</small></td>
      <td class="rt">${x.active ? starsHtml(x.target) : '<span class="q">no target</span>'}</td>
      <td class="rc">${!x.active ? '' : x.ok ? '✅' : '❌'}</td></tr>`).join('')}</tbody>
  </table>
  <p class="verdict ${chk.total && chk.met === chk.total ? 'ok' : 'no'}">${verdictText(chk)}</p>
  ${s.keptUp ? '' : '<p class="bad">🐢 Your car could not keep up with traffic!</p>'}`;
  $('#hints').innerHTML = makeHints(r, activeTargets()).map((h) => `<li>${h}</li>`).join('');
  // Nothing missed (or no targets): there's nothing to explain, so the hints are just cool facts.
  const missedAny = chk.met < chk.total || !s.keptUp;
  $('#hints-title').textContent = missedAny ? '💡 Why?' : '💡 Did you know?';
  renderCompare();
}

function renderCompare() {
  const cols = [];
  if (last) cols.push({ label: '🧪 Our car', design: last.design, s: last.summary, cls: 'current', hits: hitsFor(last.summary) });
  const final = save.finals[save.mission];
  if (final && (!last || physicsKey(final.design) !== physicsKey(last.design))) {
    cols.push({ label: '💾 Our final car', design: final.design, s: final.summary, cls: 'final', hits: hitsFor(final.summary) });
  }
  $('#compare').innerHTML = `${starTable([...cols, ...recordCols()], { parts: false })}
    <p class="mini"><span class="key-hit">Green</span> = hits our target · <span class="key-miss">Red</span> = misses it · <span class="key-star">Yellow box</span> = the record. No car is good at everything!</p>`;
}

function saveFinal() {
  if (!last) return;
  save.finals[save.mission] = { design: { ...last.design }, summary: last.summary };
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
  const final = save.finals[save.mission];
  const car = final ?? (last ? { design: last.design, summary: last.summary } : null);
  const ch = challenge();
  let carBlock = '<p>No car tested yet.</p>';
  if (car) {
    const chk = checkTargets(car.summary, activeTargets());
    carBlock = `<div class="p-row">
      <svg viewBox="0 50 600 200">${carSvg(car.design)}</svg>
      <svg viewBox="0 0 600 220">${carTopSvg(car.design)}</svg>
      <svg viewBox="0 0 600 220">${carBottomSvg(car.design)}</svg></div>
      <p><b>Parts:</b> ${partsText(car.design)} · <b>Weight:</b> ${kg(car.summary.mass)}</p>
      <table class="p-table"><tr><th></th><th>Our car</th><th>Our target</th><th>Hit it?</th></tr>
      ${chk.list.map((x) => `<tr><td>${x.metric.icon} ${x.metric.label}</td><td>${starsHtml(x.stars)} ${x.metric.fmt(x.value)}</td>
        <td>${x.active ? `${starsHtml(x.target)} ${levelText(x.metric, x.target).split(' · ')[0]}` : 'no target'}</td>
        <td>${!x.active ? '' : x.ok ? '✅ Yes' : '❌ No'}</td></tr>`).join('')}
      </table>
      <p><b>${verdictText(chk).replace(' Change it and test again!', '')}</b>${final ? '' : ' <i>(last car tested; not saved as final)</i>'}</p>`;
  }
  const doneList = CHALLENGES.map((c, i) => `${save.done[c.id] ? '✅' : '⬜'} Challenge ${i + 1}: ${c.name}`).join(' &nbsp; ');
  $('#print-sheet').innerHTML = `
    <h1>Our Electric Car Design${ch ? ` · ${ch.icon} Challenge ${CHALLENGES.indexOf(ch) + 1}: ${ch.name}` : ''}</h1>
    <p><b>Group:</b> ${esc(save.groupName) || '________________'} &nbsp; · &nbsp; <b>Date:</b> ${date} &nbsp; · &nbsp; ${doneList}</p>
    <div class="p-block"><h3>👥 Our car is for</h3><p>${ch ? `<b>${esc(ch.customer)}.</b> ${esc(ch.profile)}` : esc(save.whoFor) || '______________________________________________'}</p></div>
    <div class="p-block"><h3>🚗 Our car</h3>${carBlock}</div>
    <div class="p-block"><h3>🏆 Record cars (best at one thing)</h3>${starTable(recordCols(), { pictures: false })}</div>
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

  // plan: star targets (hover or focus a star to see what it means, tap to choose)
  $('#who-for').addEventListener('input', (e) => { save.whoFor = e.target.value; persist(); });
  const targets = $('#targets');
  targets.addEventListener('click', (e) => {
    const b = e.target.closest('[data-tgt]');
    if (b) setTarget(b.dataset.tgt, +b.dataset.n);
  });
  const preview = (e) => {
    const b = e.target.closest('[data-tgt]');
    if (b) renderTarget(METRICS.find((m) => m.id === b.dataset.tgt), +b.dataset.n);
  };
  const unpreview = (e) => {
    const b = e.target.closest('[data-tgt]');
    if (b) renderTarget(METRICS.find((m) => m.id === b.dataset.tgt));
  };
  targets.addEventListener('pointerover', (e) => { if (e.pointerType === 'mouse') preview(e); });
  targets.addEventListener('pointerout', unpreview);
  targets.addEventListener('focusin', preview);
  targets.addEventListener('focusout', unpreview);
  $('#to-build').addEventListener('click', () => showView('view-design'));
  $('#missions').addEventListener('click', (e) => {
    const b = e.target.closest('[data-mission]');
    if (b && !b.disabled) setMission(b.dataset.mission);
  });
  $('#next-mission').addEventListener('click', (e) => setMission(e.currentTarget.dataset.mission));

  // build
  $('.tabs').addEventListener('click', (e) => {
    const b = e.target.closest('[data-tab]');
    if (b) setTab(b.dataset.tab);
  });
  $$('.next-tab').forEach((b) => b.addEventListener('click', () => setTab(b.dataset.next)));
  $('.controls').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const ds = b.dataset;
    if (ds.size) {
      const cur = findBody(design.body);
      if (cur.size !== ds.size) {
        // Keep the type they picked for this size before; otherwise the type in the same spot
        // (SUV -> SUV, sedan -> sedan, hatchback -> van, coupe -> pickup).
        const types = BODIES.filter((x) => x.size === ds.size);
        const spot = BODIES.filter((x) => x.size === cur.size).indexOf(cur);
        const remembered = types.find((x) => x.id === save.typeFor?.[ds.size]);
        const next = remembered ?? types[spot] ?? types[0];
        save.typeFor = { ...save.typeFor, [cur.size]: cur.id, [ds.size]: next.id };
        changeDesign({ body: next.id });
      }
    } else if (ds.body) {
      save.typeFor = { ...save.typeFor, [findBody(ds.body).size]: ds.body };
      changeDesign({ body: ds.body });
    }
    else if (ds.shape) changeDesign({ shape: ds.shape });
    else if (ds.motor) changeDesign({ motor: ds.motor });
    else if (ds.drive) changeDesign({ drive: ds.drive });
    else if (ds.wheels) changeDesign({ wheels: ds.wheels });
    else if (ds.colour) changeDesign({ [b.parentElement.dataset.for]: ds.colour });
  });
  $('#seats').addEventListener('input', (e) => changeDesign({ seats: +e.target.value }));
  $('#battery').addEventListener('input', (e) => changeDesign({ battery: +e.target.value }));
  $('#color').addEventListener('input', (e) => changeDesign({ color: e.target.value }));
  $('#accent').addEventListener('input', (e) => changeDesign({ accent: e.target.value }));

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
  buildTargets();
  buildControls();
  bindEvents();
  setTab(tab);
  track = new TestTrack($('#view-track'));
  renderMissions();
  renderPlan();
  showView('view-plan');
}

init();

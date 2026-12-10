// =============================================================================
//  APP: wires the screens, controls and saving together
//  Flow: 1 Plan (who + targets) -> 2 Build -> 3 Test -> 4 Results
// =============================================================================
import {
  SIZES, BODIES, SHAPES, MOTORS, DRIVES, BATTERY, SWATCHES, WHEEL_STYLES, DEFAULT_DESIGN, TIGHT_FIT,
} from './data.js';
import {
  buildVehicle, runAllTests, summarize, batteryCost, fixDesign, physicsKey, seatRange, seatRows, findBody,
} from './physics.js';
import { carSvg, carTopSvg, carBottomSvg, wheelThumb, motorIcon, suitcaseIcon } from './carRenderer.js';
import { TestTrack } from './testTrack.js';
import {
  METRICS, RECORDS, RECORD_INFO, CHALLENGES, BONUS, findChallenge, challengeTargets, starsFor, starsHtml, levelText,
  goalValue, goalShort, goalLong, bodyName, bodyList, checkTargets, clampTargets, makeHints, loadSave, writeSave, clearSave,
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

// ---------- missions ----------
// Main activity: 2 challenges (we set the targets), then their own car.
// After that, 10 bonus challenges unlock one by one (level select).
/** The challenge being worked on (main or bonus), or null for "our own car". */
const challenge = () => findChallenge(save.mission);
/** Targets that count right now. */
const activeTargets = () => (challenge() ? challengeTargets(challenge()) : save.targets);
/** Who the car is for right now (plain text). */
const whoText = () => (challenge() ? challenge().customer : save.whoFor);
/** Every mission in order: challenges, own car, bonus 1-10. */
const missionIds = () => [...CHALLENGES.map((c) => c.id), 'own', ...BONUS.map((b) => b.id)];
const mainDone = () => CHALLENGES.every((c) => save.done[c.id]) && !!save.done.own;
/** A mission is open once the one before it is done. */
function isUnlocked(id) {
  const ids = missionIds();
  const i = ids.indexOf(id);
  return i === 0 || (i > 0 && !!save.done[ids[i - 1]]);
}
/** "🍕 Challenge 1: Pizza delivery", "🚕 Bonus 3: Taxi", "⭐ Our own car" */
function missionLabel(id) {
  const ch = findChallenge(id);
  if (!ch) return '⭐ Our own car';
  return ch.bonus ? `${ch.icon} Bonus ${BONUS.indexOf(ch) + 1}: ${ch.name}` : `${ch.icon} Challenge ${CHALLENGES.indexOf(ch) + 1}: ${ch.name}`;
}
const missionShort = (id) => {
  const ch = findChallenge(id);
  if (!ch) return 'Our own car';
  return ch.bonus ? `Bonus ${BONUS.indexOf(ch) + 1}` : `Challenge ${CHALLENGES.indexOf(ch) + 1}`;
};

function renderMissions() {
  const main = [...CHALLENGES.map((c) => c.id), 'own'].map((id, i) => {
    const open = isUnlocked(id);
    const mark = save.done[id] ? ' ✓' : open ? '' : ' 🔒';
    const short = id === 'own' ? '⭐ Our own' : `${CHALLENGES[i].icon} ${i + 1} ${CHALLENGES[i].tab}`;
    return `<button class="mission" data-mission="${id}" aria-pressed="${save.mission === id}" ${open ? '' : 'disabled'}
      title="${open ? missionLabel(id) : 'Finish the one before this first'}">${short}${mark}</button>`;
  });
  const doneB = BONUS.filter((b) => save.done[b.id]).length;
  const onBonus = !!challenge()?.bonus;
  main.push(`<button class="mission bonus-btn" data-levels="1" aria-pressed="${onBonus}" ${mainDone() ? '' : 'disabled'}
    title="${mainDone() ? 'Pick a bonus challenge' : 'Finish both challenges and our own car to unlock 10 bonus challenges'}">🏆 Bonus ${mainDone() ? `${doneB}/${BONUS.length}` : '🔒'}</button>`);
  $('#missions').innerHTML = main.join('');
}

/** Level select: the 10 bonus challenges, harder and harder. */
function renderLevels() {
  $('#level-grid').innerHTML = BONUS.map((b, i) => {
    const open = isUnlocked(b.id);
    const done = !!save.done[b.id];
    const dots = Math.ceil((i + 1) / 2);
    return `<button class="level ${done ? 'done' : ''}" data-mission="${b.id}" ${open ? '' : 'disabled'} aria-pressed="${save.mission === b.id}">
      <span class="level-num">${done ? '✓' : open ? i + 1 : '🔒'}</span>
      <span class="level-icon">${b.icon}</span>
      <b>${b.name}</b>
      <span class="mini">${esc(b.customer)}</span>
      <span class="level-diff" title="How hard">${'●'.repeat(dots)}<span class="off">${'●'.repeat(5 - dots)}</span></span>
    </button>`;
  }).join('');
}

function setMission(id) {
  if (!isUnlocked(id) || running) return;
  save.mission = id;
  // Each mission keeps its saved car (the car that beat it). Switching to it loads that car,
  // already tested, so Results shows it straight away. No saved car yet: keep building this one.
  const saved = save.finals[id];
  if (saved) {
    design = fixDesign(saved.design);
    const results = runAllTests(design);
    last = { design: { ...design }, results, summary: summarize(results) };
    save.picks = null; // a saved car is already built
  } else {
    // a new challenge: build the car step by step, starting on the Body tab with nothing picked
    save.picks = {};
    last = null;
    setTab('body');
  }
  persist();
  renderMissions();
  renderPlan();
  renderDesigner();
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
  else updateGuide();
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
    const t = challengeTargets(ch);
    $('#cust-title').textContent = missionLabel(ch.id);
    $('#cust-who').textContent = ch.customer;
    $('#cust-profile').textContent = ch.profile;
    $('#cust-done').hidden = !save.done[ch.id];
    $('#cust-name').textContent = ch.who;
    // star targets show stars; bonus targets show the exact number to beat
    const cards = METRICS.filter((m) => goalValue(m, t[m.id]) !== null).map((m) => {
      const exact = typeof t[m.id] === 'object';
      return `<div class="tgt fixed">
        <div class="tgt-head" title="${m.what}">${m.icon} <b>${m.label}</b></div>
        <div class="stars-big">${exact ? `<span class="exact">${goalShort(m, t[m.id])}</span>` : starsHtml(t[m.id])}</div>
        <div class="tgt-text">${goalLong(m, t[m.id])}</div>
      </div>`;
    });
    if (t.bodies) {
      cards.unshift(`<div class="tgt fixed must">
        <div class="tgt-head">🚙 <b>Body</b></div>
        <div class="stars-big"><span class="exact">must be</span></div>
        <div class="tgt-text">${ch.who} needs a ${bodyList(t.bodies)}.</div>
      </div>`);
    }
    $('#cust-targets').innerHTML = cards.join('');
    const free = METRICS.filter((m) => goalValue(m, t[m.id]) === null).map((m) => m.label.toLowerCase());
    $('#cust-free').textContent = free.length ? `${ch.who} doesn't mind about: ${free.join(', ')}.` : '';
  } else {
    $('#who-for').value = save.whoFor;
    renderTargets();
  }
}

// ---------- example cars (the record cars), one at a time ----------
let exIndex = 0;
function renderExample() {
  const n = RECORD_INFO.length;
  const info = RECORD_INFO[exIndex];
  const rec = RECORDS[info.id];
  const best = METRICS.find((m) => m.id === info.metric);
  $('#ex-car').innerHTML = `
    <div class="ex-head"><h3>${info.icon} ${info.name}</h3><span class="mini">Car ${exIndex + 1} of ${n}</span></div>
    <p class="ex-best">Best at: <b>${best.icon} ${best.label}</b></p>
    <svg class="ex-pic" viewBox="10 55 590 185" role="img" aria-label="${info.name}">${carSvg(rec.design)}</svg>
    <p class="mini ex-parts">${partsText(rec.design)}</p>
    <div class="ex-stats">${METRICS.map((m) => {
      const v = rec.summary[m.id];
      return `<div class="ex-stat${m.id === info.metric ? ' star' : ''}" title="${m.what}">
        <span class="ex-label">${m.icon} ${m.label}</span>${starsHtml(starsFor(m, v))}<small>${m.fmt(v)}</small></div>`;
    }).join('')}</div>`;
  $('#ex-dots').innerHTML = RECORD_INFO.map((r, i) => `<button type="button" data-ex="${i}" aria-label="${r.name}"
    aria-pressed="${i === exIndex}">${r.icon}</button>`).join('');
}
function stepExample(by) {
  exIndex = (exIndex + by + RECORD_INFO.length) % RECORD_INFO.length;
  renderExample();
}
function openExamples() {
  renderExample();
  $('#examples-dialog').showModal();
  $('#ex-next').focus();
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
  updateGuide();
}

// ---------- guided build ----------
// In a new challenge nothing is picked. Each step shows up after the one before it is picked,
// and stays until the next new challenge. save.picks = null means everything is picked.
const BODY_STEPS = ['size', 'type', 'shape', 'seats'];
const POWER_STEPS = ['motor', 'drive', 'battery'];
const STEP_NAMES = { size: 'a size', type: 'a type', shape: 'a shape', seats: 'the seats', motor: 'a motor size', drive: 'how many motors', battery: 'a battery size' };
const picked = (k) => !save.picks || !!save.picks[k];
const bodyDone = () => BODY_STEPS.every(picked);
const powerDone = () => POWER_STEPS.every(picked);
const buildDone = () => bodyDone() && powerDone();
function pick(k) {
  if (save.picks) save.picks[k] = true;
}
let cardFailing = []; // targets showing ✗ on the target card right now
let currentWarnings = []; // part problems right now: [{ key, text }]
const seenWarnings = new Set(); // warnings the group already opened (a new one makes the button pulse)

/** unbuilt (grey), warn (orange: a part problem or a target showing ✗) or ready (green). */
function readiness() {
  if (!buildDone()) return 'unbuilt';
  return currentWarnings.length || cardFailing.length ? 'warn' : 'ready';
}

/** The readiness button above "Test our car!", and the colour of both test buttons. */
function renderReadiness() {
  const state = readiness();
  const btn = $('#ready-btn');
  btn.dataset.state = state;
  const n = currentWarnings.length + cardFailing.length;
  btn.innerHTML = state === 'unbuilt' ? '🚧 Car not built yet'
    : state === 'warn' ? `⚠️ View warnings <span class="ready-count">${n}</span>`
    : '✅ Ready to test!';
  btn.title = state === 'warn' ? 'See what could be better' : '';
  $$('#run-btn, #steps [data-go="test"]').forEach((b) => {
    b.classList.toggle('greyed', state === 'unbuilt');
    b.classList.toggle('warned', state === 'warn');
  });
  // a warning that went away can pulse again if it comes back
  const now = new Set(currentWarnings.map((w) => w.key));
  [...seenWarnings].forEach((k) => { if (!now.has(k)) seenWarnings.delete(k); });
  btn.classList.toggle('pulse-new', currentWarnings.some((w) => !seenWarnings.has(w.key)));
}

/** What is wrong with the car right now, in a pop-up. */
function openWarnings({ fromTest = false } = {}) {
  currentWarnings.forEach((w) => seenWarnings.add(w.key));
  $('#ready-btn').classList.remove('pulse-new');
  const parts = currentWarnings.map((w) => `<li>${w.text}</li>`).join('');
  const targets = cardFailing.map((t) => `<li>❌ ${t}</li>`).join('');
  openCheck({
    title: fromTest ? '🤔 Are you sure?' : '⚠️ Warnings',
    body: (targets ? `<p>These targets are not hit yet:</p><ul>${targets}</ul>` : '')
      + (parts ? `<p>${targets ? 'Also, look' : 'Look'} at this:</p><ul class="warn-list">${parts}</ul>` : '')
      + (fromTest ? '<p>Test the car anyway?</p>' : ''),
    back: '🔧 Go back and fix it',
    go: '🏁 Test anyway',
    onBack: () => showView('view-design'),
    onGo: runTests,
  });
}

/**
 * Slowly pulsing hints, only in the first challenge: what to click next.
 * The test button only pulses when the car is built and no target shows ✗.
 */
function updateGuide() {
  $$('.pulse').forEach((el) => el.classList.remove('pulse'));
  if (save.mission !== CHALLENGES[0].id) return;
  const add = (...sels) => sels.forEach((s) => $(s)?.classList.add('pulse'));
  const view = document.body.dataset.view;
  if (view === 'view-plan') { add('#to-build'); return; }
  if (view === 'view-results') { add($('#next-mission').hidden ? '#back-btn' : '#next-mission'); return; }
  if (view !== 'view-design') return;
  if (readiness() === 'ready') add('#run-btn');
  const nextBody = BODY_STEPS.find((k) => !picked(k));
  const nextPower = POWER_STEPS.find((k) => !picked(k));
  const optsFor = { size: '#size-opts', type: '#type-opts', shape: '#shape-opts', motor: '#motor-opts', drive: '#drive-opts' };
  if (tab === 'body') {
    if (nextBody) add(optsFor[nextBody]); // (the seats slider has its own pulsing ring)
    else if (nextPower) add('#next-power');
  } else if (tab === 'power') {
    if (nextBody) add('[data-tab="body"]');
    else if (nextPower) add(optsFor[nextPower]);
    else if (readiness() === 'ready') add('#next-looks');
  } else if (tab === 'looks') {
    if (nextBody) add('[data-tab="body"]');
    if (nextPower) add('[data-tab="power"]');
    if (!nextBody && !nextPower && readiness() === 'warn') add('[data-tab="body"]', '[data-tab="power"]');
  }
}

function stackBar(parts, max, colors) {
  return `<div class="stack">${Object.entries(parts).map(([k, v]) =>
    `<span style="width:${Math.min(100, (v / max) * 100)}%;background:${colors[k]}" title="${k}"></span>`).join('')}</div>`;
}
const PART_COLORS = { body: '#FFBD38', seats: '#a78bfa', motors: '#3b82f6', battery: '#22c55e', driver: '#f472b6', fit: '#ef4444' };
const PART_NAMES = { body: 'Body', seats: 'Seats', motors: 'Motors', battery: 'Battery', driver: 'Driver', fit: 'Tight fit' };

/** Our targets, with what this car has now. Things that need a test show "?" until it is tested. */
function renderTargetCard(car) {
  const tested = last && physicsKey(last.design) === physicsKey(design) ? last.summary : null;
  // numbers we know without testing, once that part of the car has been picked
  const live = {};
  if (buildDone()) live.cost = car.totalCost;
  if (picked('seats')) { live.seats = car.seats; live.suitcases = car.suitcases; }
  const targets = activeTargets();
  const failing = [];
  // Stars or numbers: a button switches the whole card. Exact (bonus) targets have no stars,
  // so their rows always show numbers.
  // Bonus challenges use exact numbers, so their card always shows numbers (no switch).
  const isBonus = !!challenge()?.bonus;
  const numbers = isBonus || save.cardView === 'numbers';
  // short words so the card stays narrow: "sedan", "SUV", "pickup or van"; energy goals have 2 decimals
  const shortBody = (id) => { const n = findBody(id).name; return n === 'SUV' ? n : n.toLowerCase(); };
  const shortBodies = (ids) => [...new Set(ids.map(shortBody))].join(' or ');
  const goalText = (m, t) => (m.id === 'kwhPerKm' ? `≤ ${goalValue(m, t).toFixed(2)} kWh/km` : goalShort(m, t));
  const mark = (ok) => `<span class="mark ${ok === null ? '' : ok ? 'ok' : 'no'}">${ok === null ? '' : ok ? '✓' : '✗'}</span>`;
  let rows = METRICS.map((m) => {
    const t = targets[m.id];
    const gv = goalValue(m, t);
    const asNumber = numbers || typeof t === 'object';
    const v = m.id in live ? live[m.id] : tested ? tested[m.id] : null;
    let now = '<span class="q" title="Test the car to find out">?</span>';
    if (v !== null) {
      const ok = gv === null ? null : (m.low ? v <= gv + 1e-9 : v >= gv - 1e-9);
      if (ok === false) failing.push(m.label);
      // the ✓/✗ always takes the same space (empty when there's no target) so things line up
      now = `${asNumber ? `<span class="val">${m.fmt(v)}</span>` : starsHtml(starsFor(m, v))}${mark(ok)}`;
    }
    let goal = '<span class="q">none</span>';
    if (gv !== null) goal = asNumber ? `<span class="val">${goalText(m, t)}</span>` : starsHtml(t);
    return `<tr class="${gv === null ? 'off' : ''}"><td>${m.icon} ${m.label}</td><td class="goal">${goal}</td><td class="now">${now}</td></tr>`;
  }).join('');
  if (targets.bodies) {
    const okBody = targets.bodies.includes(car.body.id);
    if (picked('type') && !okBody) failing.unshift('Body');
    rows = `<tr><td>🚙 Body</td><td class="goal"><span class="val">${shortBodies(targets.bodies)}</span></td>
      <td class="now">${picked('type') ? `<span class="val">${shortBody(car.body.id)}</span>${mark(okBody)}` : '<span class="q">?</span><span class="mark"></span>'}</td></tr>${rows}`;
  }
  cardFailing = failing;
  const ch = challenge();
  $('#target-card').innerHTML = `
    <div class="mc-label">${ch ? missionLabel(ch.id) : 'Our car is for'}</div>
    <p class="who">${whoText() ? esc(whoText()) : '<i>(you haven\'t said yet: go back to Plan)</i>'}</p>
    <table class="tc"><thead><tr><th>Target</th><th>Goal</th><th>Now</th></tr></thead><tbody>${rows}</tbody></table>
    <div class="tc-foot">
      <span class="mini">${tested ? '✓ = hits the target.' : '? = test the car to find out.'}</span>
      ${isBonus ? '' : `<button type="button" class="view-toggle" id="card-view" aria-pressed="${numbers}">${numbers ? '⭐ Show stars' : '🔢 Show numbers'}</button>`}
    </div>`;
}

function renderDesigner() {
  // While building step by step, the sliders start at the bottom until they are touched.
  if (!picked('seats')) design.seats = 1;
  if (!picked('battery')) design.battery = BATTERY.min;
  design = fixDesign(design);
  const car = buildVehicle(design);
  const body = car.body;
  const picks = BODY_STEPS.concat(POWER_STEPS).map((k) => (picked(k) ? 1 : 0)).join('');

  // Pictures that only depend on the body, seats and looks are redrawn only when those change
  // (so dragging the battery slider stays quick on slow Chromebooks).
  const looksKey = [design.body, design.shape, design.seats, design.color, design.accent, design.wheels, picks].join('|');
  const looksChanged = looksKey !== renderDesigner.looksKey;
  renderDesigner.looksKey = looksKey;

  // body tab: each step appears once the one before it is picked
  $('#step-type').hidden = !picked('size');
  $('#step-shape').hidden = !picked('type');
  $('#step-seats').hidden = !picked('shape');
  $('#next-power').hidden = !picked('seats');
  $$('[data-size]').forEach((b) => b.setAttribute('aria-pressed', picked('size') && b.dataset.size === body.size));
  const types = BODIES.filter((b) => b.size === body.size);
  if (looksChanged) $('#type-opts').innerHTML = types.map((b) => {
    const c = buildVehicle({ ...design, body: b.id });
    return `<button class="seg-btn type-btn" data-body="${b.id}" aria-pressed="${picked('type') && b.id === body.id}">
      ${thumbSvg({ ...design, body: b.id })}
      <b>${b.name}</b><span class="mini">${money(c.cost.body)} · drag ${c.dragNum}</span></button>`;
  }).join('');
  $('#drag-out').innerHTML = picked('shape') ? `<span class="drag-label">Drag ${car.dragNum}/10</span><span class="dragbar">${Array.from({ length: 10 }, (_, i) => `<i class="${i < car.dragNum ? 'on' : ''}"></i>`).join('')}</span>` : '';
  if (looksChanged) $('#shape-opts').innerHTML = SHAPES.map((sh) => `
    <button class="seg-btn type-btn" data-shape="${sh.id}" aria-pressed="${picked('shape') && sh.id === design.shape}">
      ${thumbSvg({ ...design, shape: sh.id })}
      <b>${sh.name}</b><span class="mini">Drag ${sh.drag > 0 ? '+' : '−'}${Math.abs(sh.drag)} · ${sh.cost ? `+${money(sh.cost)}` : '+$0'}</span>
    </button>`).join('');

  const [sMin, sMax] = seatRange(body);
  const seats = $('#seats');
  seats.min = sMin;
  seats.max = sMax;
  seats.value = design.seats;
  seats.classList.toggle('needs-touch', !picked('seats'));
  $('#seats-out').textContent = picked('seats') ? `${design.seats}` : '';
  const rows = seatRows(body, design.seats);
  const inRows = rows.reduce((a, b) => a + b, 0);
  const roomLeft = body.rows.slice(0, rows.length).reduce((a, b) => a + b, 0);
  const nextRow = rows.length < body.rows.length && design.seats === roomLeft
    ? ' One more seat = a new row (fewer suitcases, smaller battery).' : '';
  $('#seats-note').innerHTML = picked('seats')
    ? `<b>${rows.length} row${rows.length > 1 ? 's' : ''}</b> (${rows.join(' + ')} = ${inRows}) · 🧳 <b>${car.suitcases}</b> suitcases · 🔋 up to <b>${car.maxBattery} kWh</b>.${nextRow}`
    : '👆 Slide to choose how many seats.';

  // power tab: the same, one step at a time
  $('#step-drive').hidden = !picked('motor');
  $('#step-battery').hidden = !picked('drive');
  $('#power-stat').hidden = !picked('battery');
  $('#next-looks').hidden = !picked('battery');
  $$('[data-motor]').forEach((b) => b.setAttribute('aria-pressed', picked('motor') && b.dataset.motor === design.motor));
  $$('[data-drive]').forEach((b) => b.setAttribute('aria-pressed', picked('drive') && b.dataset.drive === design.drive));
  const bat = $('#battery');
  bat.max = car.maxBattery;
  bat.value = design.battery;
  bat.classList.toggle('needs-touch', !picked('battery'));
  $('#battery-out').textContent = picked('battery') ? `${design.battery} kWh` : '';
  $('#battery-note').innerHTML = picked('battery')
    ? `Gives up to <b>${Math.round(car.packKw)} kW</b> of power · ${kg(car.mass.battery)} · ${money(batteryCost(design.battery))}.
    This ${body.name.toLowerCase()} with ${design.seats} seats fits up to <b>${car.maxBattery} kWh</b>
    (up to ${car.size.roomyKwh} kWh fits easily).`
    : '👆 Slide to choose how big the battery is.';

  // looks tab
  $('#color').value = design.color;
  $('#accent').value = design.accent;
  $$('.swatch').forEach((sw) => {
    const which = sw.parentElement.dataset.for;
    sw.setAttribute('aria-pressed', sw.dataset.colour.toLowerCase() === design[which].toLowerCase());
  });

  // pictures: step-by-step instructions until there is a body to draw
  const shown = picked('size') && picked('type') && picked('shape');
  $('#build-guide').hidden = shown;
  $('.plan-views').hidden = !shown;
  $('.car-key').hidden = !shown;
  if (!shown) {
    const steps = [['size', '1', 'Pick a <b>size</b>'], ['type', '2', 'Pick a <b>type</b>'], ['shape', '3', 'Pick a <b>shape</b>']];
    const now = steps.find(([k]) => !picked(k))[0];
    $('#build-guide').innerHTML = `<h2>🚧 Let's build a car!</h2>
      <ol>${steps.map(([k, n, text]) => `<li class="${picked(k) ? 'done' : k === now ? 'now' : ''}">
        <span class="num">${picked(k) ? '✓' : n}</span> ${text}</li>`).join('')}</ol>
      <p class="mini">Use the buttons on the left. Your car will show up here.</p>`;
  }
  if (looksChanged) {
    $('#wheel-opts').innerHTML = WHEEL_STYLES.map((w) => `
      <button class="wheel-btn" data-wheels="${w.id}" aria-pressed="${w.id === design.wheels}">
        <svg viewBox="0 0 80 80" aria-hidden="true">${wheelThumb(w.id, design.accent)}</svg><span class="mini">${w.name}</span></button>`).join('');
    if (shown) {
      $('#car-side').innerHTML = carSvg(design);
      $('#car-top').innerHTML = carTopSvg(design, { seats: picked('seats') });
    }
  }
  if (shown) {
    $('#car-bottom').innerHTML = carBottomSvg(design, {
      motors: !picked('motor') ? 0 : picked('drive') ? car.nMotors : 1,
      battery: picked('battery'),
    });
  }

  // right side: the targets, then weight and price once the car is built
  renderTargetCard(car);
  const usable = Math.min(car.motorKw, car.packKw);
  const pwrMax = Math.max(car.motorKw, car.packKw, 1);
  $('#stats').innerHTML = buildDone() ? `
    <div class="stat"><div class="stat-top"><span>⚖️ Weight</span><b>${kg(car.totalMass)}</b></div>${stackBar(car.mass, 3200, PART_COLORS)}</div>
    <div class="stat"><div class="stat-top"><span>💲 Price</span><b>${money(car.totalCost)}</b></div>${stackBar(car.cost, 100000, PART_COLORS)}</div>
    <div class="legend">${['body', 'seats', 'motors', 'battery', 'driver', ...(car.cost.fit ? ['fit'] : [])].map((k) => `<span style="--c:${PART_COLORS[k]}">${PART_NAMES[k]}</span>`).join('')}</div>`
    : '<p class="mini stats-wait">⚖️ Weight and 💲 price show up when your car is built.</p>';
  $('#power-stat').innerHTML = `<div class="stat-top"><span>⚡ Power the car can use</span><b>${Math.round(usable)} kW</b></div>
    <div class="pbar"><span>Motors</span><div><i style="width:${(car.motorKw / pwrMax) * 100}%;background:#3b82f6"></i></div><em>${car.motorKw} kW</em></div>
    <div class="pbar"><span>Battery</span><div><i style="width:${(car.packKw / pwrMax) * 100}%;background:#22c55e"></i></div><em>${Math.round(car.packKw)} kW</em></div>`;

  // warnings: shown in a pop-up from the readiness button (not under the car any more)
  const warn = [];
  if (powerDone() && car.packKw < car.motorKw) {
    warn.push({ key: 'power', text: `🔋 Your battery can only give <b>${Math.round(car.packKw)} kW</b>, but your motors want <b>${car.motorKw} kW</b>. A bigger battery gives more power.` });
  }
  if (buildDone()) {
    const over = Math.max(0, car.kwh - car.size.roomyKwh);
    const battExtra = TIGHT_FIT.kwhCost * over * over;
    if (battExtra > 0) {
      warn.push({ key: 'fit-battery', text: `📦 A ${car.kwh} kWh battery is too big to fit easily in a ${car.size.name.toLowerCase()} car (up to ${car.size.roomyKwh} kWh fits easily). Squeezing it in needs special parts and cooling: <b>+${money(battExtra)}</b>.` });
    }
    const motorExtra = car.cost.fit - battExtra;
    if (motorExtra > 0) {
      const what = car.nMotors > 1 ? 'Large motors are' : 'A large motor is';
      warn.push({ key: 'fit-motor', text: `⚙️ ${what} hard to fit in a ${car.size.name.toLowerCase()} car. Stronger mounts and cooling: <b>+${money(motorExtra)}</b>.` });
    }
  }
  currentWarnings = warn;
  renderReadiness();

  updateGuide();
  persist();
}

function changeDesign(changes) {
  design = fixDesign({ ...design, ...changes });
  renderDesigner();
}

// ---------- step 4: results ----------

function verdictText(chk) {
  const ch = challenge();
  if (chk.total === 0) return 'You didn\'t set any targets. Go back to Plan and pick some stars!';
  if (chk.met === chk.total) {
    if (!ch) return `🎉 Our car hits all ${chk.total} targets!`;
    const last10 = ch.bonus && BONUS.indexOf(ch) === BONUS.length - 1;
    return `🎉 Challenge complete! ${ch.who} ${ch.plural ? 'love' : 'loves'} it!${last10 ? ' 🏆 You beat every bonus challenge!' : ''}`;
  }
  return `Our car hits ${chk.met} of ${chk.total} targets. Change it and test again!`;
}

/** The button after a finished mission: on to the next challenge, our own car, or the next bonus. */
function renderNextMission(allHit) {
  const btn = $('#next-mission');
  const ids = missionIds();
  const next = ids[ids.indexOf(save.mission) + 1];
  if (!allHit || !next) { btn.hidden = true; return; }
  btn.dataset.mission = next;
  const nc = findChallenge(next);
  btn.textContent = next === 'own' ? '⭐ Next: our own car →'
    : nc.bonus && BONUS.indexOf(nc) === 0 ? '🏆 Bonus levels unlocked! →'
      : `${nc.icon} Next: ${missionShort(next)} →`;
  btn.hidden = false;
}

// ---------- saved cars: one per mission ----------
/** Everything about a car, looks included: two cars with the same key are the same car. */
const carKey = (d) => JSON.stringify(fixDesign(d));
/** The car saved for this mission: the first car that beat it, or a newer winner the group saved. */
const savedCar = () => save.finals[save.mission] ?? null;

function storeCar() {
  save.finals[save.mission] = { design: { ...last.design }, summary: last.summary };
  persist();
}

/**
 * The save spot on Results. Only a car that beats the mission can be saved.
 * Same car as the saved one: "✓ Saved". A different winning car: a button to save it instead.
 */
function renderSaveSpot(allHit) {
  const saved = savedCar();
  const same = !!saved && carKey(saved.design) === carKey(last.design);
  $('#saved-label').hidden = !same;
  $('#save-btn').hidden = !allHit || same;
}

/** A mission is done once a car beats it (for our own car: at least one target set, all hit). */
function markDone(id) {
  if (save.done[id]) return;
  save.done[id] = true;
  persist();
  renderMissions();
  if (mainDone() && id === 'own') flash('🏆 10 bonus challenges unlocked!');
}

/** Target column text: the number to beat (star targets too), or the bodies allowed. */
/** Target column: stars and the number (bonus targets are exact numbers, so just the number). */
function targetCell(x) {
  if (!x.active) return '<span class="q">no target</span>';
  if (x.metric.id === 'body') return `<b>${bodyList(x.target)}</b>`;
  const num = `<small>${goalShort(x.metric, x.target)}</small>`;
  return typeof x.target === 'number' ? `${starsHtml(x.target)}${num}` : num;
}
/** Result column: stars and the number (or the body). */
const valueCell = (x) => (x.metric.id === 'body' ? `<b>${x.metric.fmt(x.value)}</b>` : `${starsHtml(x.stars)}<small>${x.metric.fmt(x.value)}</small>`);

function renderResults() {
  if (!last) return;
  const { results: r, summary: s } = last;
  $('#results-car').innerHTML = carSvg(last.design);
  const ch = challenge();
  $('#results-who').innerHTML = whoText()
    ? `${ch ? `${ch.icon} <b>${missionShort(ch.id)}</b> · ` : ''}Our car is for: <b>${esc(whoText())}</b>` : '';
  const chk = checkTargets(s, activeTargets());
  const allHit = chk.total > 0 && chk.met === chk.total;
  // the first car to beat a mission is saved automatically
  const autoSave = allHit && !savedCar();
  if (autoSave) storeCar();
  if (allHit) markDone(save.mission);
  renderSaveSpot(allHit);
  if (autoSave) flash('🎉 It beat the challenge! Car saved ✓');
  renderNextMission(allHit);
  $('#results-table').innerHTML = `<table class="res">
    <thead><tr><th></th><th></th><th>${ch ? `${esc(ch.who)}'s target` : 'Our target'}</th><th>Our car</th><th></th></tr></thead>
    <tbody>${chk.list.map((x) => `<tr class="${!x.active ? 'off' : x.ok ? 'ok' : 'no'}">
      <td class="ri">${x.metric.icon}</td>
      <td class="rl" title="${x.metric.what}">${x.metric.label}</td>
      <td class="rt">${targetCell(x)}</td>
      <td class="rv">${valueCell(x)}</td>
      <td class="rc">${!x.active ? '' : x.ok ? '✅' : '❌'}</td></tr>`).join('')}</tbody>
  </table>`;
  $('#results-verdict').innerHTML = `<p class="verdict ${allHit ? 'ok' : 'no'}">${verdictText(chk)}</p>
    ${s.keptUp ? '' : '<p class="bad">🐢 Your car could not keep up with traffic!</p>'}`;
  $('#hints').innerHTML = makeHints(r, activeTargets()).map((h) => `<li>${h}</li>`).join('');
  // Nothing missed (or no targets): there's nothing to explain, so the hints are just cool facts.
  const missedAny = chk.met < chk.total || !s.keptUp;
  $('#hints-title').textContent = missedAny ? '💡 Why?' : '💡 Did you know?';
  updateGuide();
}

// ---------- compare two cars ----------
const cmpCache = new Map();
/** Test results for any design (cached: the same car always gets the same results). */
function summaryFor(d) {
  const key = carKey(d);
  if (!cmpCache.has(key)) cmpCache.set(key, summarize(runAllTests(fixDesign(d))));
  return cmpCache.get(key);
}
/** Every car we can compare: the car we are building, our saved cars, and the example cars. */
function compareCars() {
  const cars = [];
  if (buildDone()) cars.push({ id: 'now', group: '🧪 Our car', label: '🧪 Our car now', design: { ...design } });
  for (const id of missionIds()) {
    const f = save.finals[id];
    if (f) cars.push({ id: `saved-${id}`, group: '💾 Our saved cars', label: `💾 ${missionLabel(id)}`, design: f.design });
  }
  for (const info of RECORD_INFO) {
    cars.push({ id: `rec-${info.id}`, group: '🚗 Example cars', label: `${info.icon} ${info.name}`, design: RECORDS[info.id].design, summary: RECORDS[info.id].summary });
  }
  return cars;
}
let cmpPick = { a: null, b: null };
function openCompare() {
  const cars = compareCars();
  const has = (id) => cars.some((c) => c.id === id);
  // keep earlier choices; else our car vs. this challenge's saved car (or the first example car)
  let a = has(cmpPick.a) ? cmpPick.a : cars[0].id;
  const savedHere = `saved-${save.mission}`;
  let b = has(cmpPick.b) ? cmpPick.b : (has(savedHere) && savedHere !== a ? savedHere : cars.find((c) => c.id.startsWith('rec-') && c.id !== a).id);
  if (a === b) b = cars.find((c) => c.id !== a).id;
  cmpPick = { a, b };
  const options = (sel) => [...new Set(cars.map((c) => c.group))].map((g) => `<optgroup label="${g}">${cars.filter((c) => c.group === g)
    .map((c) => `<option value="${c.id}"${c.id === sel ? ' selected' : ''}>${esc(c.label)}</option>`).join('')}</optgroup>`).join('');
  $('#cmp-a').innerHTML = options(a);
  $('#cmp-b').innerHTML = options(b);
  renderCompare(cars);
  $('#compare-dialog').showModal();
}
function renderCompare(cars = compareCars()) {
  const [A, B] = [cmpPick.a, cmpPick.b].map((id) => {
    const c = cars.find((x) => x.id === id);
    return { ...c, s: c.summary ?? summaryFor(c.design) };
  });
  const better = (m, x, y) => (x === y || (!Number.isFinite(x) && !Number.isFinite(y)) ? false : m.low ? x < y : x > y);
  const cell = (m, car, other, side) => {
    const v = car.s[m.id];
    return `<div class="cmp-cell ${side}${better(m, v, other.s[m.id]) ? ' better' : ''}">${starsHtml(starsFor(m, v))}<small>${m.fmt(v)}</small></div>`;
  };
  $('#cmp-body').innerHTML = `
    <svg class="cmp-pic" viewBox="10 45 590 195" role="img" aria-label="${esc(A.label)}">${carSvg(A.design)}</svg><span></span>
    <svg class="cmp-pic" viewBox="10 45 590 195" role="img" aria-label="${esc(B.label)}">${carSvg(B.design)}</svg>
    <p class="mini cmp-parts">${partsText(A.design)}</p><span></span><p class="mini cmp-parts">${partsText(B.design)}</p>
    ${METRICS.map((m) => `${cell(m, A, B, 'a')}<div class="cmp-label" title="${m.what}">${m.icon} ${m.label}</div>${cell(m, B, A, 'b')}`).join('')}`;
}

/** Save button: replace the saved car with this one (only if it beats the mission). */
function saveCar() {
  if (!last) return;
  const chk = checkTargets(last.summary, activeTargets());
  if (!(chk.total > 0 && chk.met === chk.total)) return;
  storeCar();
  renderResults();
  flash('Saved! ✓');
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
      ${chk.list.map((x) => `<tr><td>${x.metric.icon} ${x.metric.label}</td>
        <td>${x.metric.id === 'body' ? x.metric.fmt(x.value) : `${starsHtml(x.stars)} ${x.metric.fmt(x.value)}`}</td>
        <td>${!x.active ? 'no target' : x.metric.id === 'body' ? bodyList(x.target)
          : typeof x.target === 'object' ? goalShort(x.metric, x.target)
            : `${starsHtml(x.target)} ${levelText(x.metric, x.target).split(' · ')[0]}`}</td>
        <td>${!x.active ? '' : x.ok ? '✅ Yes' : '❌ No'}</td></tr>`).join('')}
      </table>
      <p><b>${verdictText(chk).replace(' Change it and test again!', '')}</b>${final ? '' : ' <i>(the last car we tested: not saved, it has not beaten this one yet)</i>'}</p>`;
  }
  const doneB = BONUS.filter((b) => save.done[b.id]).length;
  const doneList = CHALLENGES.map((c, i) => `${save.done[c.id] ? '✅' : '⬜'} Challenge ${i + 1}`).join(' &nbsp; ')
    + ` &nbsp; ${save.done.own ? '✅' : '⬜'} Our own car${doneB ? ` &nbsp; 🏆 Bonus ${doneB}/${BONUS.length}` : ''}`;
  $('#print-sheet').innerHTML = `
    <h1>Our Electric Car Design${ch ? ` · ${missionLabel(ch.id)}` : ''}</h1>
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
/**
 * Before testing: is the car built, and does any target already show ✗?
 * Then ask first (a pop-up), so groups don't test a car that clearly can't win.
 */
function tryTest() {
  if (running) return;
  renderDesigner(); // make sure warnings and targets are up to date
  const missing = [...BODY_STEPS, ...POWER_STEPS].filter((k) => !picked(k));
  if (missing.length) {
    openCheck({
      title: '🚧 Your car isn\'t finished yet',
      body: `<p>You still need to pick ${missing.map((k) => `<b>${STEP_NAMES[k]}</b>`).join(', ')}.</p>`,
      back: 'OK, I\'ll finish it',
      onBack: () => { showView('view-design'); setTab(BODY_STEPS.includes(missing[0]) ? 'body' : 'power'); },
    });
    return;
  }
  if (readiness() === 'warn') { openWarnings({ fromTest: true }); return; }
  runTests();
}

/** A small "are you sure?" pop-up. */
function openCheck({ title, body, back, go, onBack, onGo }) {
  const dlg = $('#check-dialog');
  $('#check-title').textContent = title;
  $('#check-body').innerHTML = body;
  $('#check-back').textContent = back;
  $('#check-go').hidden = !go;
  $('#check-go').textContent = go ?? '';
  $('#check-back').onclick = () => { dlg.close(); onBack?.(); };
  $('#check-go').onclick = () => { dlg.close(); onGo?.(); };
  dlg.showModal();
}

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
    if (b.dataset.go === 'test') tryTest();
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
    const b = e.target.closest('[data-mission], [data-levels]');
    if (!b || b.disabled || running) return;
    if (b.dataset.levels) { renderLevels(); $('#levels-dialog').showModal(); } else setMission(b.dataset.mission);
  });
  $('#level-grid').addEventListener('click', (e) => {
    const b = e.target.closest('[data-mission]');
    if (!b || b.disabled) return;
    $('#levels-dialog').close();
    setMission(b.dataset.mission);
  });
  $('#levels-close').addEventListener('click', () => $('#levels-dialog').close());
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
      pick('size');
      const cur = findBody(design.body);
      if (cur.size === ds.size) renderDesigner();
      else {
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
      pick('type');
      save.typeFor = { ...save.typeFor, [findBody(ds.body).size]: ds.body };
      changeDesign({ body: ds.body });
    } else if (ds.shape) { pick('shape'); changeDesign({ shape: ds.shape }); }
    else if (ds.motor) { pick('motor'); changeDesign({ motor: ds.motor }); }
    else if (ds.drive) { pick('drive'); changeDesign({ drive: ds.drive }); }
    else if (ds.wheels) changeDesign({ wheels: ds.wheels });
    else if (ds.colour) changeDesign({ [b.parentElement.dataset.for]: ds.colour });
  });
  // touching a slider (even without moving it) counts as picking it
  for (const [id, key] of [['#seats', 'seats'], ['#battery', 'battery']]) {
    const el = $(id);
    const touch = () => { if (!picked(key)) { pick(key); changeDesign({ [key]: +el.value }); } };
    el.addEventListener('pointerdown', touch);
    el.addEventListener('keydown', touch);
    el.addEventListener('input', () => { pick(key); changeDesign({ [key]: +el.value }); });
  }
  $('#color').addEventListener('input', (e) => changeDesign({ color: e.target.value }));
  $('#accent').addEventListener('input', (e) => changeDesign({ accent: e.target.value }));

  $('#run-btn').addEventListener('click', tryTest);
  $('#ready-btn').addEventListener('click', () => {
    const state = readiness();
    if (state === 'warn') openWarnings();
    else if (state === 'ready') flash('All good! Click “Test our car!” 🏁');
    else tryTest(); // explains what is still missing
  });
  // stars <-> numbers on the target card (remembered)
  $('#target-card').addEventListener('click', (e) => {
    if (!e.target.closest('#card-view')) return;
    save.cardView = save.cardView === 'numbers' ? 'stars' : 'numbers';
    persist();
    renderTargetCard(buildVehicle(design));
  });
  $('#retest-btn').addEventListener('click', tryTest);
  $('#back-btn').addEventListener('click', () => showView('view-design'));
  $('#targets-btn').addEventListener('click', () => showView('view-plan'));
  $('#save-btn').addEventListener('click', saveCar);

  $('#group-name').addEventListener('input', (e) => { save.groupName = e.target.value; persist(); });
  $('#print-btn').addEventListener('click', () => { buildPrintSheet(); window.print(); });
  window.addEventListener('beforeprint', buildPrintSheet);
  $('#help-btn').addEventListener('click', () => $('#help-dialog').showModal());
  $('#help-close').addEventListener('click', () => $('#help-dialog').close());
  $('#examples-btn').addEventListener('click', openExamples);
  $('#compare-btn').addEventListener('click', openCompare);
  $('#compare-close').addEventListener('click', () => $('#compare-dialog').close());
  $('#cmp-a').addEventListener('change', (e) => { cmpPick.a = e.target.value; renderCompare(); });
  $('#cmp-b').addEventListener('change', (e) => { cmpPick.b = e.target.value; renderCompare(); });
  $('#examples-close').addEventListener('click', () => $('#examples-dialog').close());
  $('#ex-prev').addEventListener('click', () => stepExample(-1));
  $('#ex-next').addEventListener('click', () => stepExample(1));
  $('#ex-dots').addEventListener('click', (e) => {
    const b = e.target.closest('[data-ex]');
    if (b) { exIndex = +b.dataset.ex; renderExample(); }
  });
  $('#examples-dialog').addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') { e.preventDefault(); stepExample(-1); }
    if (e.key === 'ArrowRight') { e.preventDefault(); stepExample(1); }
  });
  $('#reset-btn').addEventListener('click', () => {
    if (!confirm('Start over? This deletes your plan and saved car on this computer.')) return;
    clearSave();
    location.reload();
  });
}

// ---------- start ----------
function init() {
  if (save.finals[save.mission]) save.picks = null; // this challenge's saved car is already built
  $('#group-name').value = save.groupName;
  buildTargets();
  buildControls();
  bindEvents();
  setTab(tab);
  track = new TestTrack($('#view-track'));
  renderMissions();
  renderPlan();
  renderDesigner(); // so the test buttons know if the car is built
  showView('view-plan');
}

init();

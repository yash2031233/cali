import { EXERCISES as EX, TRACKS, DAYS, TESTS } from './data.js';
import { supports as coachSupports, tipText } from './formcheck.js';

/* ---------- helpers ---------- */
const KEY = 'cali.v1';
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = (n) => String(n).padStart(2, '0');
const dstr = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseD = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = parseD(s); d.setDate(d.getDate() + n); return dstr(d); };
const fmtSecs = (s) => (s >= 60 ? `${Math.floor(s / 60)}:${pad(s % 60)}` : `${s}s`);
const fmtClock = (ms) => { const s = Math.max(0, Math.floor(ms / 1000)); return `${Math.floor(s / 60)}:${pad(s % 60)}`; };
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const other = (d) => (d === 'pull' ? 'push' : 'pull');

/* ---------- state ---------- */
function defaults() {
  return {
    v: 1,
    levels: Object.fromEntries(Object.keys(TRACKS).map((k) => [k, 0])),
    workouts: [],
    tests: [{ date: dstr(), pushups: 30, pullups: 4, dips: 1 }],
    settings: { bot: 'Cortexasistbot', restMain: 120, restAcc: 60, restWarm: 20, sound: true, wake: true, coach: true, voice: true },
    active: null,
    nextDay: null,
  };
}
let loadFailed = false;
function load() {
  const raw = localStorage.getItem(KEY);
  try {
    const s = JSON.parse(raw);
    if (s && s.v === 1) {
      const d = defaults();
      return { ...d, ...s, levels: { ...d.levels, ...s.levels }, settings: { ...d.settings, ...s.settings } };
    }
  } catch (e) { /* fall through */ }
  // Never throw away data we couldn't read: keep a copy and refuse to overwrite it.
  if (raw) { loadFailed = true; try { localStorage.setItem(`${KEY}.unreadable.${Date.now()}`, raw); } catch (e) { /* ignore */ } }
  return defaults();
}
let S = load();
const save = () => { if (loadFailed) { toast('Saved data could not be read. Nothing was overwritten.'); return; } try { localStorage.setItem(KEY, JSON.stringify(S)); localStorage.setItem(`${KEY}.bak`, localStorage.getItem(KEY)); } catch (e) { toast('Could not save: storage full?'); } mirror(); };
const VAPID_PUBLIC = 'BADX0_VQLnVx-_zIAhJdIvol-fJHThSbiUw2P_IoODUfP-GwerSNx1zgpAqYeaxtIf35hNscZSiwoRCVbtzfk3Q';
const SECRETS_URL = 'https://github.com/yash2031233/cali/settings/secrets/actions/new';

/* ---------- IndexedDB mirror (the service worker reads it to write notifications) ---------- */
function idb() {
  return new Promise((res, rej) => { const r = indexedDB.open('cali', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
}
async function kvSet(k, v) { try { const db = await idb(); db.transaction('kv', 'readwrite').objectStore('kv').put(v, k); } catch (e) { /* private mode */ } }
function mirror() {
  const last = S.workouts[S.workouts.length - 1];
  const mainOf = (d) => { const it = buildPlan(d).find((x) => x.kind === 'main'); return it ? EX[it.ex].name : ''; };
  kvSet('snap', { dates: [...new Set(S.workouts.map((w) => w.date))], lastDay: last?.day || null, lastDate: last?.date || null, override: S.nextDay, main: { pull: mainOf('pull'), push: mainOf('push') } });
}

const ui = { checkin: null, feel: {}, lastView: '', line: '', lineKey: '', push: null, tab: 'today', calMonth: null, calSel: null, summary: null, modal: null, progEx: 'pullup', val: 0, valKey: '', holdStart: null, restAlerted: false };

/* ---------- derived data ---------- */
function streaks() {
  const set = new Set(S.workouts.map((w) => w.date));
  const today = dstr();
  let cur = 0;
  let d = set.has(today) ? today : addDays(today, -1);
  while (set.has(d)) { cur++; d = addDays(d, -1); }
  let best = 0, run = 0, prev = null;
  [...set].sort().forEach((x) => { run = prev && addDays(prev, 1) === x ? run + 1 : 1; best = Math.max(best, run); prev = x; });
  return { cur, best, doneToday: set.has(today), total: S.workouts.length, set };
}
function nextDayKey() {
  if (S.nextDay) return S.nextDay;
  const last = S.workouts[S.workouts.length - 1];
  return last ? other(last.day) : 'pull';
}
function buildPlan(day) {
  return DAYS[day].blocks.map((b) => {
    if (b.track) {
      const lv = Math.min(S.levels[b.track], TRACKS[b.track].levels.length - 1);
      const L = TRACKS[b.track].levels[lv];
      return { kind: b.kind, ex: L.ex, sets: L.sets, target: L.target, track: b.track, level: lv };
    }
    return { ...b };
  });
}
function restFor(item) {
  const st = S.settings;
  return item.kind === 'warm' ? st.restWarm : item.kind === 'main' ? st.restMain : st.restAcc;
}
function lastSets(ex) {
  for (let i = S.workouts.length - 1; i >= 0; i--) {
    const e = S.workouts[i].entries.find((x) => x.ex === ex && x.sets.length);
    if (e) return e.sets;
  }
  return null;
}
function bestOf(ex, workouts = S.workouts) {
  let b = 0;
  workouts.forEach((w) => w.entries.forEach((e) => { if (e.ex === ex) e.sets.forEach((v) => { b = Math.max(b, v); }); }));
  return b;
}
const unit = (ex) => (EX[ex].type === 'hold' ? 's' : '');
const targetText = (it) => {
  const e = EX[it.ex];
  if (e.type === 'hold') return `${it.sets} × ${fmtSecs(it.target)}`;
  return `${it.sets} × ${it.target}${e.perSide ? '/side' : ''}${e.type === 'neg' ? ' (5s down)' : ''}`;
};
const setsText = (ex, sets) => sets.map((v) => (EX[ex].type === 'hold' ? fmtSecs(v) : v)).join(' · ');

/* ---------- 3D figure (lazy) ---------- */
let figPromise = null, live = null;
const stageEl = document.createElement('div');
stageEl.className = 'stage';
function getFig() {
  if (!figPromise) figPromise = import('./figure.js').catch((e) => { console.warn('figure failed', e); return null; });
  return figPromise;
}
function attachStage() {
  const slot = $('#modal .stage-slot') || $('#stageSlot');
  if (!slot) { if (live) live.pause(); return; }
  const anim = EX[slot.dataset.ex]?.anim;
  slot.appendChild(stageEl);
  getFig().then((m) => {
    if (!m) { stageEl.innerHTML = '<div class="nofig">3D preview not available on this device</div>'; return; }
    try {
      if (!live) live = m.mount(stageEl);
      live.setAnim(anim);
      live.resume();
    } catch (e) { console.warn(e); stageEl.innerHTML = '<div class="nofig">3D preview not available on this device</div>'; }
  });
}
function fillThumbs() {
  const imgs = [...document.querySelectorAll('img[data-thumb]:not([src])')];
  if (!imgs.length) return;
  getFig().then((m) => {
    if (!m) return;
    let i = 0;
    const step = () => {
      const img = imgs[i++];
      if (!img) return;
      try { if (img.isConnected) img.src = m.thumb(img.dataset.thumb); } catch (e) { console.warn(e); }
      setTimeout(step, 0);
    };
    step();
  });
}

/* ---------- audio, vibration, wake lock ---------- */
let actx = null;
function unlockAudio() {
  try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); actx.resume(); } catch (e) { /* no audio */ }
}
function beep(n = 3, freq = 880) {
  if (!S.settings.sound || !actx) return;
  const t0 = actx.currentTime;
  for (let i = 0; i < n; i++) {
    const o = actx.createOscillator(), g = actx.createGain();
    o.frequency.value = freq; o.type = 'sine';
    g.gain.setValueAtTime(0.0001, t0 + i * 0.28);
    g.gain.exponentialRampToValueAtTime(0.35, t0 + i * 0.28 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + i * 0.28 + 0.2);
    o.connect(g).connect(actx.destination);
    o.start(t0 + i * 0.28); o.stop(t0 + i * 0.28 + 0.22);
  }
}
const buzz = (p = [250, 120, 250]) => { try { navigator.vibrate && navigator.vibrate(p); } catch (e) { /* ignore */ } };
let wakeLock = null;
async function keepAwake(on) {
  try {
    if (on && S.settings.wake && 'wakeLock' in navigator) { if (!wakeLock) { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => { wakeLock = null; }); } }
    else if (!on && wakeLock) { await wakeLock.release(); wakeLock = null; }
  } catch (e) { /* not allowed */ }
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && S.active) keepAwake(true); });

function toast(msg) {
  const t = document.createElement('div');
  t.className = 'toast'; t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.classList.add('show'), 10);
  setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 300); }, 2600);
}

/* ---------- icons ---------- */
const svg = (d, cls = 'i', fill = false) => `<svg class="${cls}" viewBox="0 0 24 24" fill="${fill ? 'currentColor' : 'none'}" stroke="${fill ? 'none' : 'currentColor'}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const IC = {
  home: svg('<path d="M3.5 11 12 4l8.5 7"/><path d="M5.5 9.5V20h4.5v-6h4v6h4.5V9.5"/>'),
  cal: svg('<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 9.8h17M8 3v4M16 3v4"/>'),
  chart: svg('<path d="M4 4v16h16"/><path d="m7.5 14.5 3.5-4 3 2.5 4.5-6"/>'),
  sliders: svg('<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>'),
  x: svg('<path d="M6 6l12 12M18 6 6 18"/>'),
  chevL: svg('<path d="m14.5 6-6 6 6 6"/>'),
  chevR: svg('<path d="m9.5 6 6 6-6 6"/>'),
  check: svg('<path d="m5 12.5 4.5 4.5L19 7.5"/>'),
  flame: svg('<path d="M12 21c-3.9 0-7-2.8-7-6.6 0-3.1 2-5.1 3.6-6.9.4 1.8 1.5 3 2.6 3.4C11 7.6 12.4 5 14.6 3c.3 3 1.6 4.7 2.9 6.4 1.1 1.4 1.5 2.9 1.5 4.6 0 3.8-3.1 7-7 7z"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  minus: svg('<path d="M5 12h14"/>'),
  play: svg('<path d="M8 5.5v13l10.5-6.5z"/>', 'i', true),
  stop: svg('<rect x="6.5" y="6.5" width="11" height="11" rx="1.5"/>', 'i', true),
  swap: svg('<path d="M7 7.5h12l-3.5-3.5M17 16.5H5l3.5 3.5"/>'),
  send: svg('<path d="M21 3 10 14"/><path d="m21 3-7 18-4-7-7-4z"/>'),
  camera: svg('<path d="M3.5 8.5h3l2-2.5h7l2 2.5h3V19h-17z"/><circle cx="12" cy="13" r="3.5"/>'),
  arrowUp: svg('<path d="M12 19V5M6 11l6-6 6 6"/>'),
};

/* ---------- views ---------- */
const DOW_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const longDate = (d = new Date()) => `${DOW_LONG[d.getDay()]}, ${MONTHS[d.getMonth()]} ${d.getDate()}`;

function todayLine(st, day, mainIt) {
  if (!self.caliPick) return '';
  const doneDay = st.doneToday ? (S.workouts[S.workouts.length - 1]?.day || day) : day;
  const state = { streak: st.cur, best: st.best, total: st.total, doneToday: st.doneToday, missed: 0, day: DAYS[doneDay].name, next: DAYS[st.doneToday ? day : other(day)].name, main: mainIt ? EX[mainIt.ex].name : '' };
  const now = new Date();
  const cat = self.caliCategory(state, now.getHours() + now.getMinutes() / 60);
  const key = `${dstr()}:${cat}:${st.cur}`;
  if (ui.lineKey !== key) { ui.line = self.caliPick(cat, state, []).body; ui.lineKey = key; }
  return ui.line;
}
function viewToday() {
  const st = streaks();
  const day = nextDayKey();
  const plan = buildPlan(day);
  const today = dstr();
  const week = [...Array(7)].map((_, i) => addDays(today, i - 6));
  const todays = S.workouts.filter((w) => w.date === today);
  const mainIt = plan.find((x) => x.kind === 'main') || plan[0];
  const weekDone = week.filter((d) => st.set.has(d)).length;
  const C = 2 * Math.PI * 42;
  return `
  <section class="hero rise" style="--d:0">
    <div id="stageSlot" class="stage-slot hero-stage" data-ex="${mainIt.ex}"></div>
    <div class="hero-shade"></div>
    <div class="hero-top"><span class="over">${longDate()}</span><span class="over">${weekDone}/7 this week</span></div>
    <div class="hero-bottom">
      <div>
        <div class="over" style="color:#8aa6f5">${st.doneToday ? 'Completed today' : `Today · ${esc(EX[mainIt.ex].name)}`}</div>
        <h1 class="display">${st.doneToday ? 'Done.' : esc(DAYS[day].name)}</h1>
        ${st.doneToday ? `<div class="small muted">Next up: ${DAYS[day].name}, tomorrow at 4</div>` : ''}
      </div>
      <div class="sring" style="--c:${C}">
        <svg viewBox="0 0 96 96"><circle class="t" cx="48" cy="48" r="42"/><circle class="p" cx="48" cy="48" r="42" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - weekDone / 7)}"/></svg>
        <div class="c"><b data-count="${st.cur}">${st.cur}</b><span>Day streak</span></div>
      </div>
    </div>
  </section>
  ${ui.line !== null ? `<div class="orders rise" style="--d:1"><div class="over">Orders</div><p class="line" data-type>${esc(todayLine(st, day, mainIt))}</p></div>` : ''}
  <div class="stats rise" style="--d:2">
    <div><b data-count="${st.best}">${st.best}</b><span>Best streak</span></div>
    <div><b data-count="${st.total}">${st.total}</b><span>Workouts</span></div>
    <div><b data-count="${Object.values(S.levels).reduce((a, b) => a + b, 0)}">${Object.values(S.levels).reduce((a, b) => a + b, 0)}</b><span>Levels earned</span></div>
  </div>
  <div class="week rise" style="--d:3">
    ${week.map((d, i) => `<div class="wd ${st.set.has(d) ? 'on' : ''} ${d === today ? 'today' : ''}" style="--d:${i}"><span>${'SMTWTFS'[parseD(d).getDay()]}</span><i>${st.set.has(d) ? IC.check : ''}</i></div>`).join('')}
  </div>
  ${!S.active && !S.retroSkip && unrated().length ? `<button class="notice blue rise" style="--d:4" data-a="retro"><span class="dot">${IC.arrowUp}</span><span class="grow"><b>Rate your ${unrated().length} earlier session${unrated().length > 1 ? 's' : ''}</b><br><span class="small muted">So they count toward leveling up</span></span><span class="chev">${IC.chevR}</span></button>` : ''}
  ${S.active ? `<button class="notice blue rise" style="--d:4" data-a="resume"><span class="dot">${IC.play}</span><span class="grow"><b>Workout in progress</b><br><span class="small muted">${DAYS[S.active.day].name} · started ${fmtClock(Date.now() - S.active.start)} ago</span></span><span class="chev">${IC.chevR}</span></button>` : ''}
  ${st.doneToday ? todays.map((w) => `<div class="notice rise" style="--d:4"><span class="dot">${IC.check}</span><span class="grow"><b>${DAYS[w.day].name} complete</b><br><span class="small muted">${Math.round((w.end - w.start) / 60000)} min · ${w.entries.reduce((a, e) => a + e.sets.length, 0)} sets</span></span></div>`).join('') : ''}
  <section class="sec">
    <div class="sec-head rise" style="--d:4">
      <h3>${st.doneToday ? `Next · ${DAYS[day].name}` : 'Today’s session'}</h3>
      <button class="link" data-a="switchDay">${IC.swap}${DAYS[other(day)].name}</button>
    </div>
    <ul class="exlist">${plan.map((it, i) => exRow(it, i)).join('')}</ul>
    <p class="small muted" style="margin:12px 0 0">${plan.length} exercises · about 45 minutes</p>
    ${S.active ? '' : `<button class="btn ${st.doneToday ? 'btn-secondary' : 'btn-primary shine'} mt2" data-a="start">${st.doneToday ? 'Train again' : 'Start workout'}</button>`}
  </section>`;
}
function exRow(it, i) {
  const e = EX[it.ex];
  const last = lastSets(it.ex);
  const tag = it.kind === 'warm' ? 'Warm-up' : it.kind === 'weak' ? 'Weak point' : it.track ? `Lv ${it.level + 1}` : '';
  return `<li data-a="exinfo" data-ex="${it.ex}" style="--d:${i + 5}">
    <span class="idx">${i + 1}</span>
    <img class="thumb" data-thumb="${e.anim}" alt="">
    <div class="exmeta"><b>${esc(e.name)}</b><span>${targetText(it)}${last ? ` · last ${setsText(it.ex, last)}` : ''}</span></div>
    ${tag ? `<span class="badge ${it.track ? 'blue' : ''}">${tag}</span>` : ''}
  </li>`;
}

function viewWorkout() {
  const A = S.active;
  const items = A.items;
  const pct = Math.round((A.idx / items.length) * 100);
  const top = `<header class="wk-top">
      <button class="icon-btn" data-a="endWorkout" aria-label="End workout">${IC.x}</button>
      <div class="wk-title">${DAYS[A.day].name}<small class="num" id="elapsed">${fmtClock(Date.now() - A.start)}</small></div>
      <div class="wk-count num">${Math.min(A.idx + 1, items.length)}/${items.length}</div>
    </header>
    <div class="pbar"><i style="width:${pct}%"></i></div>`;
  if (A.idx >= items.length) {
    const sets = A.logs.reduce((a, l) => a + l.length, 0);
    return `<div class="wk">${top}<div class="wk-done"><div class="ring-ic pop">${IC.check}</div><h2>Session complete</h2>
      <p class="muted">${sets} sets logged. Finish to save it to your streak.</p>
      <button class="btn btn-primary mt2" data-a="finish">Finish workout</button>
      <button class="btn btn-secondary mt" data-a="prevEx">Back to last exercise</button></div></div>`;
  }
  const it = items[A.idx];
  const e = EX[it.ex];
  const logs = A.logs[A.idx];
  const setNo = logs.length + 1;
  const extra = logs.length >= it.sets;
  const key = `${A.idx}:${logs.length}`;
  if (ui.valKey !== key) {
    const last = lastSets(it.ex);
    ui.val = logs.length ? logs[logs.length - 1] : (last && last[Math.min(logs.length, last.length - 1)]) || it.target;
    ui.valKey = key; ui.holdStart = null;
  }
  const last = lastSets(it.ex);
  const kindLbl = { warm: 'Warm-up', main: 'Main', acc: 'Accessory', weak: 'Weak point' }[it.kind];
  const isHold = e.type === 'hold';
  const goal = isHold ? fmtSecs(it.target) : `${it.target} ${e.perSide ? 'reps per side' : e.type === 'neg' ? 'slow reps' : 'reps'}`;
  const n = Math.max(it.sets, logs.length);
  return `<div class="wk">${top}
    <div id="stageSlot" class="stage-slot" data-ex="${it.ex}"></div>
    <div class="wk-body">
      <div class="over">${kindLbl}${it.track ? ` · ${esc(TRACKS[it.track].short)} level ${it.level + 1}` : ''}</div>
      <h2 class="exname">${esc(e.name)}</h2>
      <div class="goal">${extra ? 'Goal reached · extra set' : `Set <b class="num">${setNo}</b> of ${it.sets}`} · goal <b>${goal}</b></div>
      ${last ? `<div class="small faint" style="margin-top:2px">Previous ${setsText(it.ex, last)}</div>` : ''}
      <div class="sets">${[...Array(n)].map((_, i) => logs[i] !== undefined
        ? `<button class="set ${logs[i] >= it.target ? 'hit' : 'miss'} ${ui.just === `${A.idx}:${i}` ? 'just' : ''}" data-a="delSet" data-i="${i}">${isHold ? fmtSecs(logs[i]) : logs[i]}</button>`
        : `<span class="set ${i === logs.length ? 'next' : ''}">${i + 1}</span>`).join('')}</div>
      ${isHold ? `<button class="holdbtn ${ui.holdStart ? 'running' : ''}" data-a="holdToggle">${ui.holdStart ? IC.stop : IC.play}<span class="t" id="holdVal">${ui.holdStart ? fmtSecs(Math.floor((Date.now() - ui.holdStart) / 1000)) : 'Start timer'}</span></button>` : ''}
      <div class="stepper">
        <button data-a="minus" aria-label="Less">${IC.minus}</button>
        <div class="val"><span id="valNum">${ui.val}</span><small>${isHold ? 'seconds' : e.perSide ? 'reps per side' : 'reps'}</small></div>
        <button data-a="plus" aria-label="More">${IC.plus}</button>
      </div>
      ${S.settings.coach && coachSupports(it.ex) ? `<button class="btn btn-blue mt" data-a="coach">${IC.camera}${extra ? 'Extra set with camera' : 'Start set with camera'}</button>
      <button class="btn btn-secondary mt" data-a="logSet">${extra ? 'Log extra set' : 'Log set'} manually</button>` : `<button class="btn btn-primary mt" data-a="logSet">${extra ? 'Log extra set' : 'Log set'}</button>`}
      ${ui.lastForm && ui.lastForm.idx === A.idx ? `<div class="formnote">${IC.camera}<span>Last set: ${ui.lastForm.hold ? `${ui.lastForm.r.holdSec}s in good form` : `${ui.lastForm.r.clean}/${ui.lastForm.r.attempts} clean reps`}${ui.lastForm.r.topIssue ? ` · ${esc(tipText(ui.lastForm.r.topIssue))}` : ''}</span></div>` : ''}
      <div class="wk-nav">
        <button data-a="prevEx" ${A.idx === 0 ? 'disabled' : ''}>${IC.chevL}Previous</button>
        <button data-a="nextEx">${extra ? 'Next' : 'Skip'}${IC.chevR}</button>
      </div>
      <section class="sec"><div class="sec-head"><h3>Technique</h3></div>
      <ol class="cues">${e.cues.map((c) => `<li><span>${esc(c)}</span></li>`).join('')}</ol></section>
    </div></div>`;
}

/* ---------- post-workout check-in ---------- */
const FEEL = [
  null,
  { k: 'Too hard', d: 'Form broke down' },
  { k: 'Hard', d: 'Grinding the last reps' },
  { k: 'Good', d: 'Tough but clean' },
  { k: 'Easy', d: 'Had reps left' },
];
const NEED = 3; // readiness points to level up: Good = 1, Easy = 2 (so 2–3 sessions)
const hitAll = (e) => e.sets.filter((v) => v >= e.target).length >= e.planned;
function readiness(track, level) {
  let pts = 0;
  for (let i = S.workouts.length - 1; i >= 0; i--) {
    const e = S.workouts[i].entries.find((x) => x.track === track && x.level === level && x.feel);
    if (!e) continue;
    if (!hitAll(e) || e.feel < 3) break;
    pts += e.feel === 4 ? 2 : 1;
  }
  return pts;
}
const checkItems = (w) => w.entries.map((e, i) => ({ e, i })).filter(({ e }) => e.track && e.kind !== 'weak' && e.level === S.levels[e.track]);
function viewCheckin() {
  const w = S.workouts.find((x) => x.id === ui.checkin);
  if (!w) { ui.checkin = null; S.pendingCheckin = null; save(); return viewToday(); }
  const items = checkItems(w);
  const ready = items.every(({ i }) => ui.feel[i]);
  return `<div class="checkin">
    <header class="page-head rise"><div class="over">Workout saved · check-in</div><h1>How did it feel?</h1></header>
    <p class="muted rise" style="--d:1;margin:8px 0 18px">Be honest. You level up after <b>2–3 strong sessions</b> in a row, not one lucky day.</p>
    ${items.map(({ e, i }, n) => {
      const ex = EX[e.ex];
      const hit = hitAll(e);
      return `<section class="ck rise" style="--d:${n + 2}">
        <div class="ck-head"><img class="thumb" data-thumb="${ex.anim}" alt=""><div class="exmeta"><b>${esc(ex.name)}</b><span>Lv ${e.level + 1} · goal ${targetText({ ex: e.ex, sets: e.planned, target: e.target })}</span></div></div>
        <div class="ck-did ${hit ? 'hit' : ''}">${hit ? IC.check : ''}You did ${setsText(e.ex, e.sets)}${hit ? '' : ' · goal not hit yet'}</div>
        <div class="feel">${[1, 2, 3, 4].map((f) => `<button class="${ui.feel[i] === f ? 'on' : ''}" data-a="feel" data-i="${i}" data-f="${f}"><b>${FEEL[f].k}</b><small>${FEEL[f].d}</small></button>`).join('')}</div>
      </section>`;
    }).join('')}
    <button class="btn btn-primary mt2" data-a="saveCheckin" ${ready ? '' : 'disabled'}>${ready ? 'Save check-in' : `Answer ${items.filter(({ i }) => !ui.feel[i]).length} more`}</button>
  </div>`;
}
/* ---------- rating sessions logged before check-ins existed ---------- */
const unrated = () => S.workouts.filter((w) => w.id !== S.pendingCheckin && w.checkin !== 'done' && checkItems(w).length && checkItems(w).every(({ e }) => !e.feel));
function viewRetro() {
  const ws = unrated();
  if (!ws.length) { ui.retro = false; return viewToday(); }
  const keys = ws.flatMap((w) => checkItems(w).map(({ i }) => `${w.id}:${i}`));
  const left = keys.filter((k) => !ui.feel[k]).length;
  let n = 1;
  return `<div class="checkin">
    <header class="page-head rise"><div class="over">${ws.length} earlier session${ws.length > 1 ? 's' : ''}</div><h1>Rate past sessions</h1></header>
    <p class="muted rise" style="--d:1;margin:8px 0 6px">These were logged before check-ins existed. Rate them the best you remember so they count toward your next level. Levels you already have stay.</p>
    ${ws.map((w) => `<div class="over rise" style="--d:${n++};margin-top:22px">${longDate(parseD(w.date))} · ${DAYS[w.day].name}</div>
      ${checkItems(w).map(({ e, i }) => {
        const ex = EX[e.ex], hit = hitAll(e), k = `${w.id}:${i}`;
        return `<section class="ck rise" style="--d:${n++}">
          <div class="ck-head"><img class="thumb" data-thumb="${ex.anim}" alt=""><div class="exmeta"><b>${esc(ex.name)}</b><span>Lv ${e.level + 1} · goal ${targetText({ ex: e.ex, sets: e.planned, target: e.target })}</span></div></div>
          <div class="ck-did ${hit ? 'hit' : ''}">${hit ? IC.check : ''}You did ${setsText(e.ex, e.sets)}${hit ? '' : ' · goal not hit'}</div>
          <div class="feel">${[1, 2, 3, 4].map((f) => `<button class="${ui.feel[k] === f ? 'on' : ''}" data-a="feel" data-i="${k}" data-f="${f}"><b>${FEEL[f].k}</b><small>${FEEL[f].d}</small></button>`).join('')}</div>
        </section>`;
      }).join('')}`).join('')}
    <button class="btn btn-primary mt2" data-a="saveRetro" ${left ? 'disabled' : ''}>${left ? `Answer ${left} more` : 'Save ratings'}</button>
    <button class="btn btn-secondary mt" data-a="skipRetro">Skip, don’t count them</button>
  </div>`;
}
function applyRetro() {
  const ws = unrated();
  const touched = new Set();
  ws.forEach((w) => {
    checkItems(w).forEach(({ e, i }) => { e.feel = ui.feel[`${w.id}:${i}`]; touched.add(e.track); });
    w.checkin = 'done';
  });
  const levelUps = [];
  touched.forEach((t) => {
    if (readiness(t, S.levels[t]) >= NEED && S.levels[t] < TRACKS[t].levels.length - 1) { S.levels[t]++; levelUps.push({ track: t, to: S.levels[t] }); }
  });
  const last = ws[ws.length - 1];
  if (last && levelUps.length) last.levelUps = [...(last.levelUps || []), ...levelUps];
  save();
  ui.retro = false; ui.feel = {};
  render(); window.scrollTo(0, 0);
  if (levelUps.length) { setTimeout(() => burst(true), 250); toast(`Level up: ${levelUps.map((l) => TRACKS[l.track].short || TRACKS[l.track].name).join(', ')}`); }
  else toast('Ratings saved. They now count toward your next level.');
}

function applyCheckin() {
  const w = S.workouts.find((x) => x.id === ui.checkin);
  if (!w) return;
  const levelUps = [], checks = [];
  checkItems(w).forEach(({ e, i }) => {
    e.feel = ui.feel[i];
    const pts = readiness(e.track, e.level);
    const max = TRACKS[e.track].levels.length - 1;
    const up = pts >= NEED && S.levels[e.track] < max;
    if (up) { S.levels[e.track]++; levelUps.push({ track: e.track, to: S.levels[e.track] }); }
    checks.push({ track: e.track, ex: e.ex, feel: e.feel, hit: hitAll(e), pts: Math.min(pts, NEED), up });
  });
  w.levelUps = levelUps; w.checks = checks; w.checkin = 'done';
  S.pendingCheckin = null;
  save();
  ui.checkin = null; ui.feel = {}; ui.summary = w.id;
  beep(2, 1046); buzz([120, 80, 120, 80, 300]);
  render();
  setTimeout(() => burst(levelUps.length > 0), 250);
  window.scrollTo(0, 0);
}

function viewSummary() {
  const w = S.workouts.find((x) => x.id === ui.summary);
  if (!w) { ui.summary = null; return viewToday(); }
  const st = streaks();
  const sets = w.entries.reduce((a, e) => a + e.sets.length, 0);
  const reps = w.entries.filter((e) => EX[e.ex].type !== 'hold').reduce((a, e) => a + e.sets.reduce((x, y) => x + y, 0), 0);
  const holds = w.entries.filter((e) => EX[e.ex].type === 'hold').reduce((a, e) => a + e.sets.reduce((x, y) => x + y, 0), 0);
  const mins = Math.max(1, Math.round((w.end - w.start) / 60000));
  const lines = [`✅ Workout done: ${DAYS[w.day].name} (${mins} min). ${sets} sets, ${reps} reps${holds ? `, ${holds}s of holds` : ''}. Streak: ${st.cur} day${st.cur === 1 ? '' : 's'} 🔥`];
  w.levelUps.forEach((l) => lines.push(`⬆️ Level up: ${TRACKS[l.track].name} → Lv ${l.to + 1}`));
  w.prs.forEach((p) => lines.push(`🏆 PR: ${EX[p.ex].name} ${EX[p.ex].type === 'hold' ? fmtSecs(p.value) : p.value}`));
  ui.cortexMsg = lines.join('\n');
  const bot = (S.settings.bot || '').replace(/^@/, '').trim();
  const fmtV = (ex, v) => (EX[ex].type === 'hold' ? fmtSecs(v) : v);
  return `<div class="summary">
    <div class="done-ring ${w.levelUps.length ? 'blue' : ''}"><svg viewBox="0 0 96 96"><circle cx="48" cy="48" r="44" pathLength="1"/>${w.levelUps.length ? '<path pathLength="1" d="M48 66V30M34 44l14-14 14 14"/>' : '<path pathLength="1" d="M31 49.5l11 11 23-24"/>'}</svg></div>
    <h1>Workout complete</h1>
    <p class="muted">${st.cur}-day streak. Next session tomorrow at 4.</p>
    <div class="stats four">
      <div><b data-count="${mins}">${mins}</b><span>Minutes</span></div>
      <div><b data-count="${sets}">${sets}</b><span>Sets</span></div>
      <div><b data-count="${reps}">${reps}</b><span>Reps</span></div>
      <div><b data-count="${holds}">${holds}</b><span>Hold sec</span></div>
    </div>
    ${(w.checks || []).filter((c) => !c.up).length ? `<div class="list rise" style="--d:3">${w.checks.filter((c) => !c.up).map((c) => `<div class="row"><span class="k"><i style="background:var(--faint)"></i>${esc(EX[c.ex].name)} · ${FEEL[c.feel].k}</span><span class="v"><span class="pips">${[...Array(NEED)].map((_, j) => `<i class="${j < c.pts ? 'on' : ''}"></i>`).join('')}</span>${c.pts ? `${c.pts}/${NEED} to level up` : c.hit ? 'Not ready yet' : 'Hit the goal first'}</span></div>`).join('')}</div>` : ''}
    ${w.levelUps.length || w.prs.length ? `<div class="list rise" style="--d:3">
      ${w.levelUps.map((l) => `<div class="row"><span class="k"><i></i>${esc(TRACKS[l.track].name)} level ${l.to + 1}</span><span class="v">${esc(EX[TRACKS[l.track].levels[l.to].ex].short || EX[TRACKS[l.track].levels[l.to].ex].name)} ${targetText(TRACKS[l.track].levels[l.to])}</span></div>`).join('')}
      ${w.prs.map((p) => `<div class="row"><span class="k"><i style="background:var(--text)"></i>Record · ${esc(EX[p.ex].name)}</span><span class="v">${fmtV(p.ex, p.value)} <span class="faint">was ${fmtV(p.ex, p.prev)}</span></span></div>`).join('')}
    </div>` : ''}
    ${bot ? `<a class="btn btn-blue mt2" href="https://t.me/${encodeURIComponent(bot)}?text=${encodeURIComponent(ui.cortexMsg)}" target="_blank" rel="noopener" data-a="copyCortex">${IC.send}Send to Cortex</a>` : ''}
    <button class="btn btn-secondary mt" data-a="closeSummary">Done</button>
  </div>`;
}

function viewCalendar() {
  const st = streaks();
  const now = new Date();
  if (!ui.calMonth) ui.calMonth = [now.getFullYear(), now.getMonth()];
  const [y, m] = ui.calMonth;
  const offset = (new Date(y, m, 1).getDay() + 6) % 7;
  const daysIn = new Date(y, m + 1, 0).getDate();
  const today = dstr();
  const byDate = {};
  S.workouts.forEach((w) => { (byDate[w.date] = byDate[w.date] || []).push(w); });
  const monthCount = Object.keys(byDate).filter((d) => d.startsWith(`${y}-${pad(m + 1)}`)).length;
  const firstDay = S.workouts[0]?.date || today;
  let cells = '';
  for (let i = 0; i < offset; i++) cells += '<div class="cell blank"></div>';
  for (let d = 1; d <= daysIn; d++) {
    const ds = `${y}-${pad(m + 1)}-${pad(d)}`;
    const on = !!byDate[ds];
    const missed = !on && ds < today && ds >= firstDay;
    cells += `<button class="cell ${on ? 'on' : ''} ${ds === today ? 'today' : ''} ${ds > today ? 'future' : ''} ${missed ? 'missed' : ''} ${ui.calSel === ds ? 'sel' : ''}" data-a="calDay" data-d="${ds}" style="--d:${d}">${d}</button>`;
  }
  const sel = ui.calSel && byDate[ui.calSel];
  const recent = S.workouts.slice(-15).reverse();
  return `<header class="page-head"><div class="over">Consistency</div><h1>Calendar</h1></header>
  <div class="stats four">
    <div><b>${st.cur}</b><span>Streak</span></div>
    <div><b>${st.best}</b><span>Best</span></div>
    <div><b>${monthCount}</b><span>This month</span></div>
    <div><b>${st.total}</b><span>Total</span></div>
  </div>
  <section class="sec">
    <div class="cal-head"><button class="icon-btn" data-a="calPrev" aria-label="Previous month">${IC.chevL}</button><b>${MONTHS[m]} ${y}</b><button class="icon-btn" data-a="calNext" aria-label="Next month">${IC.chevR}</button></div>
    <div class="cal-grid dow">${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((x) => `<div>${x}</div>`).join('')}</div>
    <div class="cal-grid">${cells}</div>
    <div class="legend"><span><i style="background:var(--text)"></i>Trained</span><span><i style="border:1.5px solid var(--blue)"></i>Today</span><span><i style="background:var(--faint);border-radius:50%;width:5px;height:5px"></i>Missed</span></div>
  </section>
  ${ui.calSel ? `<section class="sec"><div class="sec-head"><h3>${longDate(parseD(ui.calSel))}</h3></div><div class="hist">${sel ? sel.map(histItem).join('') : '<p class="muted small" style="padding:14px 0;margin:0">No workout on this day.</p>'}</div></section>` : ''}
  <section class="sec"><div class="sec-head"><h3>History</h3></div>
  ${recent.length ? `<div class="hist">${recent.map(histItem).join('')}</div>` : '<p class="muted small">Completed workouts will appear here.</p>'}</section>`;
}
function histItem(w) {
  const mins = Math.round((w.end - w.start) / 60000);
  return `<div class="hist-item"><div class="top"><b>${DAYS[w.day].name}</b><span class="small muted">${parseD(w.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} · ${mins} min</span></div>
    ${w.entries.filter((e) => e.kind !== 'warm').map((e) => `<div class="r"><span>${esc(EX[e.ex].name)}</span><span>${setsText(e.ex, e.sets)}</span></div>`).join('')}
    ${w.levelUps?.length || w.prs?.length ? `<div class="small" style="margin-top:6px;color:#7d9cf5">${[w.levelUps?.length ? `${w.levelUps.length} level up` : '', w.prs?.length ? `${w.prs.length} record${w.prs.length > 1 ? 's' : ''}` : ''].filter(Boolean).join(' · ')}</div>` : ''}</div>`;
}

function lineChart(series, opts = {}) {
  const all = series.flatMap((s) => s.pts);
  if (!all.length) return '<p class="muted small">No data yet.</p>';
  const W = 340, H = opts.h || 160, L = 26, R = 30, T = 16, B = 22;
  const xs = all.map((p) => parseD(p[0]).getTime());
  let x0 = Math.min(...xs), x1 = Math.max(...xs);
  if (x0 === x1) { x0 -= 3 * 864e5; x1 += 3 * 864e5; }
  const ymax = Math.max(1, ...all.map((p) => p[1])) * 1.18;
  const X = (d) => L + ((parseD(d).getTime() - x0) / (x1 - x0)) * (W - L - R);
  const Y = (v) => T + (1 - v / ymax) * (H - T - B);
  const grid = [0, 0.5, 1].map((f) => { const v = Math.round(ymax * f); return `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" class="gl"/><text x="${L - 6}" y="${Y(v) + 3.5}" text-anchor="end" class="ax">${v}</text>`; }).join('');
  const fmt = (t) => { const d = new Date(t); return `${MONTHS[d.getMonth()].slice(0, 3)} ${d.getDate()}`; };
  const lines = series.map((s) => {
    if (!s.pts.length) return '';
    const pts = s.pts.map((p) => `${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`).join(' ');
    const lp = s.pts[s.pts.length - 1];
    return `<polyline points="${pts}" fill="none" stroke="${s.color}" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/>
      ${s.pts.map((p) => `<circle cx="${X(p[0])}" cy="${Y(p[1])}" r="3" fill="#000" stroke="${s.color}" stroke-width="1.6"/>`).join('')}
      <text x="${X(lp[0]) + 7}" y="${Y(lp[1]) + 3.5}" class="vl" fill="${s.color}">${lp[1]}</text>`;
  }).join('');
  return `<svg viewBox="0 0 ${W} ${H}" class="chart">${grid}<text x="${L}" y="${H - 5}" class="ax">${fmt(x0)}</text><text x="${W - R}" y="${H - 5}" text-anchor="end" class="ax">${fmt(x1)}</text>${lines}</svg>`;
}

// Real branching skill tree, drawn in SVG: root -> one branch per track -> chain of levels.
function skillTree(group) {
  const tracks = Object.entries(TRACKS).filter(([, t]) => t.group === group);
  const W = 340, n = tracks.length, colW = W / n;
  const rootY = 26, headY = 92, y0 = 142, gap = 82, r = 15;
  const maxL = Math.max(...tracks.map(([, t]) => t.levels.length));
  const H = y0 + (maxL - 1) * gap + 46;
  let edges = '', nodes = '', text = '';
  const rx = W / 2;
  tracks.forEach(([k, t], i) => {
    const x = colW * (i + 0.5);
    const lv = S.levels[k];
    edges += `<path class="e done drawn" pathLength="1" style="--d:0" d="M${rx} ${rootY + 17} C ${rx} ${rootY + 48}, ${x} ${headY - 52}, ${x} ${headY - 13}"/>`;
    text += `<text class="th" x="${x}" y="${headY}">${esc(t.short.toUpperCase())}</text>`;
    edges += `<line class="e ${lv > 0 ? 'done' : 'cur'} drawn" pathLength="1" style="--d:1" x1="${x}" y1="${headY + 9}" x2="${x}" y2="${y0 - r - 3}"/>`;
    t.levels.forEach((L, j) => {
      const y = y0 + j * gap;
      const state = j < lv ? 'done' : j === lv ? 'cur' : 'lock';
      if (j > 0) edges += `<line class="e ${j < lv ? 'done drawn' : j === lv ? 'cur drawn' : 'lock'}" ${j <= lv ? 'pathLength="1"' : ''} style="--d:${j + 1}" x1="${x}" y1="${y - gap + r + 34}" x2="${x}" y2="${y - r - 3}"/>`;
      const inner = state === 'done'
        ? `<path class="ck" d="M${x - 5} ${y + 0.5} l3.5 3.5 l6.5 -7"/>`
        : `<text class="lv" x="${x}" y="${y + 0.5}">${j + 1}</text>`;
      nodes += `<g class="n ${state}" style="--d:${j + 1}" data-a="node" data-track="${k}" data-lv="${j}">
        <rect x="${x - colW / 2 + 4}" y="${y - r - 4}" width="${colW - 8}" height="${gap - 8}" fill="transparent"/>
        ${state === 'cur' ? `<circle class="halo" cx="${x}" cy="${y}" r="${r + 4}"/>` : ''}
        <circle class="b" cx="${x}" cy="${y}" r="${r}"/>${inner}
        ${j === 0 || t.levels[j - 1].ex !== L.ex
          ? `<text class="nm" x="${x}" y="${y + r + 16}">${esc(EX[L.ex].short || EX[L.ex].name)}</text><text class="tg" x="${x}" y="${y + r + 29}">${targetText(L).replace(' (5s down)', '')}</text>`
          : `<text class="tg big" x="${x}" y="${y + r + 18}">${targetText(L).replace(' (5s down)', '')}</text>`}</g>`;
    });
  });
  const root = `<g class="root" style="--d:0"><circle cx="${rx}" cy="${rootY}" r="17"/><text x="${rx}" y="${rootY + 0.5}">${group.toUpperCase()}</text></g>`;
  return `<svg viewBox="0 0 ${W} ${H}" class="tree">${edges}${root}${nodes}${text}</svg>`;
}

function viewProgress() {
  const tests = [...S.tests].sort((a, b) => (a.date < b.date ? -1 : 1));
  const lastTest = tests[tests.length - 1];
  const daysSince = lastTest ? Math.round((parseD(dstr()) - parseD(lastTest.date)) / 864e5) : 99;
  const due = 28 - daysSince;
  const first = tests[0];
  const usedEx = Object.keys(EX).filter((k) => S.workouts.some((w) => w.entries.some((e) => e.ex === k && e.sets.length)));
  if (!usedEx.includes(ui.progEx) && usedEx.length) ui.progEx = usedEx[0];
  const exPts = S.workouts.map((w) => { const e = w.entries.find((x) => x.ex === ui.progEx); return e && e.sets.length ? [w.date, Math.max(...e.sets)] : null; }).filter(Boolean);
  const g = ui.treeGroup || 'Pull';
  const total = Object.values(TRACKS).reduce((a, t) => a + t.levels.length, 0);
  const done = Object.entries(TRACKS).reduce((a, [k]) => a + S.levels[k], 0);
  return `<header class="page-head"><div class="over">Strength</div><h1>Progress</h1></header>
  <section>
    <div class="sec-head"><h3>Skill tree</h3><span class="small muted num">${done} of ${total} completed</span></div>
    <div class="seg">${['Pull', 'Push', 'Core'].map((x) => `<button class="${x === g ? 'on' : ''}" data-a="treeGroup" data-g="${x}">${x}</button>`).join('')}</div>
    <div class="tree-wrap">${skillTree(g)}</div>
    <p class="small muted center" style="margin:4px 0 0">Hit every set and rate it Good or Easy for 2–3 sessions in a row to level up. Tap a skill for details.</p>
  </section>
  <section class="sec">
    <div class="sec-head"><h3>Max-rep tests</h3><span class="small ${due <= 0 ? '' : 'muted'}" style="${due <= 0 ? 'color:#7d9cf5;font-weight:600' : ''}">${due <= 0 ? 'Test due' : `Next in ${due} days`}</span></div>
    <div class="panel pad">
      ${lineChart(TESTS.map((t) => ({ color: t.color, pts: tests.filter((x) => x[t.key] != null).map((x) => [x.date, x[t.key]]) })))}
      <div class="legend">${TESTS.map((t) => `<span><i style="background:${t.color}"></i>${t.name}${lastTest && lastTest[t.key] != null ? ` <b class="num">${lastTest[t.key]}${t.unit === 's' ? 's' : ''}</b>` : ''}${first && lastTest && first !== lastTest && first[t.key] != null && lastTest[t.key] != null ? ` <span class="delta">${lastTest[t.key] - first[t.key] >= 0 ? '+' : ''}${lastTest[t.key] - first[t.key]}</span>` : ''}</span>`).join('')}</div>
    </div>
    <button class="btn btn-secondary mt" data-a="testOpen">Log a max test</button>
  </section>
  <section class="sec">
    <div class="sec-head"><h3>Exercise history</h3></div>
    ${usedEx.length ? `<select class="full" data-change="progEx">${usedEx.map((k) => `<option value="${k}" ${k === ui.progEx ? 'selected' : ''}>${esc(EX[k].name)}</option>`).join('')}</select>
    <div class="panel pad mt">${lineChart([{ color: '#4c7dff', pts: exPts }])}
    <div class="small muted" style="margin-top:8px">Best set per workout · record <b style="color:var(--text)" class="num">${bestOf(ui.progEx)}${unit(ui.progEx)}</b></div></div>` : '<p class="muted small">Finish a workout to see charts here.</p>'}
  </section>`;
}

function notifSection() {
  const P = ui.push || {};
  const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
  let status, body = '';
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
    status = ios && !standalone ? 'Add the app to your Home Screen first, then open it from there.' : 'This browser can’t receive push notifications.';
  } else if (Notification.permission === 'denied') {
    status = 'Notifications are blocked. Allow them in your phone settings for this app.';
  } else if (P.sub) {
    status = 'On for this phone.';
    body = `<ol class="steps">
      <li>Tap <b>Copy setup code</b>.</li>
      <li>Open GitHub secrets, name it <b>PUSH_SUB</b>, paste the code, save.</li>
      <li>Done. You’ll get hit at 3:45, 4:45 and 8:15 PM.</li></ol>
      <button class="btn btn-primary" data-a="copySub">Copy setup code</button>
      <a class="btn btn-secondary mt" href="${SECRETS_URL}" target="_blank" rel="noopener">Open GitHub secrets</a>
      <button class="btn btn-secondary mt" data-a="testPush">Send a test notification</button>`;
  } else {
    status = 'Off. Turn on to get daily tough-love reminders.';
    body = `<button class="btn btn-blue" data-a="enablePush">Turn on notifications</button>`;
  }
  return `<div class="group"><div class="row"><span>Status<small>${status}</small></span><span class="pill-dot ${P.sub ? 'on' : ''}"></span></div></div><div class="mt">${body}</div>`;
}
async function refreshPush() {
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    const sub = reg && await reg.pushManager?.getSubscription();
    ui.push = { sub: sub ? JSON.stringify(sub) : null };
  } catch (e) { ui.push = { sub: null }; }
}
function viewSettings() {
  const s = S.settings;
  const sw = (k) => `<label class="switch"><input type="checkbox" data-set="${k}" ${s[k] ? 'checked' : ''}><i></i></label>`;
  const numRow = (k, label) => `<div class="row"><span>${label}</span><input type="number" inputmode="numeric" data-set="${k}" value="${s[k]}"></div>`;
  return `<header class="page-head"><div class="over">Preferences</div><h1>Settings</h1></header>
  <section><div class="sec-head"><h3>Cortex</h3></div>
    <div class="group"><div class="row"><span>Telegram bot<small>Receives your workout summary</small></span><input data-set="bot" value="${esc(s.bot)}" autocapitalize="off" autocorrect="off" spellcheck="false"></div></div>
  </section>
  <section class="sec"><div class="sec-head"><h3>Notifications</h3></div>${notifSection()}</section>
  <section class="sec"><div class="sec-head"><h3>Camera coach</h3></div>
    <div class="group">
      <div class="row"><span>Camera coach<small>Tracks your joints, counts reps, checks form. Runs on this phone, nothing is uploaded.</small></span>${sw('coach')}</div>
      <div class="row"><span>Voice<small>Says rep counts and form tips out loud</small></span>${sw('voice')}</div></div>
    <p class="small muted" style="margin:10px 0 0">Prop your phone 2–3 m away, side on, so your whole body is in frame.</p>
  </section>
  <section class="sec"><div class="sec-head"><h3>Rest timer · seconds</h3></div>
    <div class="group">${numRow('restMain', 'Main lifts')}${numRow('restAcc', 'Accessories')}${numRow('restWarm', 'Warm-up')}
      <div class="row"><span>Sound when rest ends</span>${sw('sound')}</div>
      <div class="row"><span>Keep screen on</span>${sw('wake')}</div></div>
  </section>
  <section class="sec"><div class="sec-head"><h3>Skill levels</h3></div>
    <div class="group">${Object.entries(TRACKS).map(([k, t]) => `<div class="row"><span>${esc(t.name)}</span><select data-level="${k}">${t.levels.map((L, i) => `<option value="${i}" ${S.levels[k] === i ? 'selected' : ''}>Lv ${i + 1} · ${esc(EX[L.ex].short || EX[L.ex].name)} ${targetText(L)}</option>`).join('')}</select></div>`).join('')}</div>
  </section>
  <section class="sec"><div class="sec-head"><h3>Data</h3></div>
    <p class="small muted" style="margin:0 0 12px">Everything is stored only on this phone. Export a backup now and then.</p>
    <button class="btn btn-secondary" data-a="export">Export backup</button>
    <button class="btn btn-secondary mt" data-a="importClick">Import backup</button>
    <input type="file" id="importFile" accept="application/json,.json" hidden>
    <button class="btn btn-danger mt" data-a="reset">Erase all data</button>
  </section>
  <p class="small faint center mt2">Calisthenics · version 1.1</p>`;
}

function viewModal() {
  if (!ui.modal) return '';
  const close = `<button class="icon-btn close" data-a="closeModal" aria-label="Close">${IC.x}</button>`;
  const cues = (e) => `<section class="sec"><div class="sec-head"><h3>Technique</h3></div><ol class="cues">${e.cues.map((c) => `<li><span>${esc(c)}</span></li>`).join('')}</ol></section>`;
  if (ui.modal.type === 'ex') {
    const e = EX[ui.modal.ex];
    const best = bestOf(ui.modal.ex);
    const last = lastSets(ui.modal.ex);
    return `<div class="sheet-bg" data-a="closeModal"></div><div class="sheet">${close}
      <div class="stage-slot" data-ex="${ui.modal.ex}"></div>
      <h2>${esc(e.name)}</h2>
      <div class="small muted">${last ? `Previous ${setsText(ui.modal.ex, last)} · ` : ''}${best ? `Record ${e.type === 'hold' ? fmtSecs(best) : best}` : 'Not logged yet'} · drag the figure to rotate</div>
      ${cues(e)}</div>`;
  }
  if (ui.modal.type === 'node') {
    const t = TRACKS[ui.modal.track];
    const j = ui.modal.lv;
    const L = t.levels[j];
    const e = EX[L.ex];
    const lv = S.levels[ui.modal.track];
    const state = j < lv ? 'done' : j === lv ? 'cur' : 'lock';
    const status = state === 'done' ? 'Completed' : state === 'cur' ? `Current · hit ${e.type === 'hold' ? fmtSecs(L.target) : L.target} on all ${L.sets} sets to unlock level ${j + 2 <= t.levels.length ? j + 2 : 'max'}` : `Locked · complete level ${j} first`;
    return `<div class="sheet-bg" data-a="closeModal"></div><div class="sheet">${close}
      <div class="stage-slot" data-ex="${L.ex}"></div>
      <div class="over" style="margin-top:16px">${esc(t.name)} · level ${j + 1}</div>
      <h2 style="margin-top:4px">${esc(e.name)}</h2>
      <div class="muted">${targetText(L)}</div>
      <div class="status ${state}"><i></i>${status}</div>
      ${cues(e)}</div>`;
  }
  if (ui.modal.type === 'test') {
    return `<div class="sheet-bg" data-a="closeModal"></div><div class="sheet">${close}
      <h2>Max-rep test</h2>
      <p class="small muted" style="margin:4px 0 16px">Warm up, then one all-out set of each with 3 minutes rest. Leave blank to skip.</p>
      <div style="border-top:1px solid var(--line)">${TESTS.map((t) => `<label class="field"><span>${t.name} <span class="faint small">${t.unit === 's' ? 'seconds' : 'reps'}</span></span><input type="number" inputmode="numeric" id="t_${t.key}" placeholder="—"></label>`).join('')}</div>
      <button class="btn btn-primary mt2" data-a="testSave">Save results</button></div>`;
  }
  return '';
}

const NAV = [['today', IC.home, 'Today'], ['calendar', IC.cal, 'Calendar'], ['progress', IC.chart, 'Progress'], ['settings', IC.sliders, 'Settings']];
function countUp(el) {
  const to = Number(el.dataset.count);
  if (!to) return;
  const t0 = performance.now(), dur = 700 + Math.min(600, to * 20);
  const step = (now) => { const u = Math.min(1, (now - t0) / dur); el.textContent = Math.round(to * (1 - Math.pow(1 - u, 3))); if (u < 1) requestAnimationFrame(step); };
  el.textContent = '0';
  requestAnimationFrame(step);
}
function typeIn(el) {
  const text = el.textContent;
  el.textContent = '';
  const caret = document.createElement('span'); caret.className = 'caret';
  const span = document.createElement('span');
  el.append(span, caret);
  let i = 0;
  const tick = () => { span.textContent = text.slice(0, ++i); if (i < text.length) setTimeout(tick, 16 + Math.random() * 22); else setTimeout(() => caret.remove(), 1600); };
  setTimeout(tick, 350);
}
function render() {
  const app = $('#app');
  let html, viewKey;
  let showNav = true;
  if (S.active && ui.tab === 'workout') { html = viewWorkout(); showNav = false; viewKey = `workout:${S.active.idx}`; }
  else if (ui.retro) { html = viewRetro(); showNav = false; viewKey = 'retro'; }
  else if (ui.checkin) { html = viewCheckin(); showNav = false; viewKey = 'checkin'; }
  else if (ui.summary) { html = viewSummary(); showNav = false; viewKey = 'summary'; }
  else {
    const t = ui.tab === 'workout' ? 'today' : ui.tab;
    html = { today: viewToday, calendar: viewCalendar, progress: viewProgress, settings: viewSettings }[t]();
    viewKey = t === 'progress' ? `progress:${ui.treeGroup || 'Pull'}` : t;
  }
  const animate = viewKey !== ui.lastView;
  ui.lastView = viewKey;
  app.innerHTML = `<main class="${showNav ? '' : 'full'} ${animate ? 'anim' : ''}">${html}</main>`;
  let nav = $('#nav');
  if (!nav) {
    nav = document.createElement('nav');
    nav.id = 'nav'; nav.className = 'tabs';
    nav.innerHTML = `<span class="ind"></span>${NAV.map(([k, ic, l]) => `<button data-a="tab" data-t="${k}">${ic}${l}</button>`).join('')}`;
    document.body.appendChild(nav);
  }
  nav.hidden = !showNav;
  const idx = Math.max(0, NAV.findIndex(([k]) => k === ui.tab));
  nav.style.setProperty('--i', idx);
  nav.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.t === ui.tab));
  $('#modal').innerHTML = viewModal();
  renderRest();
  attachStage();
  fillThumbs();
  if (animate) {
    app.querySelectorAll('[data-count]').forEach(countUp);
    app.querySelectorAll('[data-type]').forEach(typeIn);
  }
  ui.just = null;
}

// Celebration burst (white + blue particles)
function burst(big = false) {
  const cv = document.createElement('canvas');
  cv.className = 'burst';
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  cv.width = innerWidth * dpr; cv.height = innerHeight * dpr;
  document.body.appendChild(cv);
  const g = cv.getContext('2d'); g.scale(dpr, dpr);
  const cols = ['#ffffff', '#ffffff', '#3563e9', '#8aa6f5', '#9a9aa0'];
  const P = [...Array(big ? 160 : 90)].map(() => {
    const a = Math.random() * Math.PI * 2, v = 4 + Math.random() * (big ? 11 : 8);
    return { x: innerWidth / 2, y: innerHeight * 0.22, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 4, s: 2 + Math.random() * 4, r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4, c: cols[(Math.random() * cols.length) | 0], life: 1 };
  });
  const t0 = performance.now();
  const step = (now) => {
    const t = (now - t0) / 1000;
    g.clearRect(0, 0, innerWidth, innerHeight);
    P.forEach((p) => {
      p.vy += 0.28; p.vx *= 0.985; p.x += p.vx; p.y += p.vy; p.r += p.vr;
      g.save(); g.globalAlpha = Math.max(0, 1 - t / 2.2); g.translate(p.x, p.y); g.rotate(p.r); g.fillStyle = p.c; g.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); g.restore();
    });
    if (t < 2.3) requestAnimationFrame(step); else cv.remove();
  };
  requestAnimationFrame(step);
}

/* ---------- rest overlay ---------- */
function renderRest() {
  let el = $('#rest');
  const A = S.active;
  const on = A && A.restEnd && ui.tab === 'workout' && A.restEnd > Date.now();
  if (!on) { if (el) el.remove(); return; }
  const C = 2 * Math.PI * 110;
  if (!el) {
    el = document.createElement('div');
    el.id = 'rest';
    el.innerHTML = `<div class="rest-inner">
      <div class="over">Rest</div>
      <div class="ring-wrap"><svg viewBox="0 0 236 236" class="ring"><circle cx="118" cy="118" r="110" class="track"/><circle cx="118" cy="118" r="110" class="prog" stroke-dasharray="${C}"/></svg><div class="rest-time"></div></div>
      <div class="muted rest-next"></div>
      <div class="rest-btns"><button class="btn btn-secondary" data-a="restAdd">+15 s</button><button class="btn btn-primary" data-a="restSkip">Skip rest</button></div>
    </div>`;
    document.body.appendChild(el);
  }
  const left = A.restEnd - Date.now();
  const total = A.restTotal || 60;
  const frac = Math.max(0, Math.min(1, left / (total * 1000)));
  const nextIt = A.items[A.idx];
  el.querySelector('.prog').setAttribute('stroke-dashoffset', C * (1 - frac));
  el.querySelector('.rest-time').textContent = fmtClock(left + 999);
  el.querySelector('.rest-time').classList.toggle('final', left <= 3500);
  el.querySelector('.rest-next').textContent = nextIt ? `Next: ${EX[nextIt.ex].name}, set ${A.logs[A.idx].length + 1}` : 'Last set done';
}

/* ---------- actions ---------- */
function startWorkout() {
  unlockAudio();
  const day = nextDayKey();
  const items = buildPlan(day);
  S.active = { day, start: Date.now(), items, idx: 0, logs: items.map(() => []), restEnd: null };
  save();
  ui.tab = 'workout'; ui.valKey = '';
  keepAwake(true);
  render();
  window.scrollTo(0, 0);
}
function finishWorkout() {
  const A = S.active;
  if (!A) return;
  const any = A.logs.some((l) => l.length);
  if (!any) { S.active = null; save(); keepAwake(false); ui.tab = 'today'; render(); return; }
  const prevWorkouts = [...S.workouts];
  const entries = A.items.map((it, i) => ({ ex: it.ex, kind: it.kind, track: it.track || null, level: it.level ?? null, target: it.target, planned: it.sets, sets: A.logs[i], ...(A.forms?.[i]?.length ? { form: A.forms[i] } : {}) })).filter((e) => e.sets.length);
  const levelUps = [];
  const prs = [];
  const seen = new Set();
  entries.forEach((e) => {
    if (e.kind === 'warm' || seen.has(e.ex)) return;
    seen.add(e.ex);
    const prev = bestOf(e.ex, prevWorkouts);
    const now = Math.max(...entries.filter((x) => x.ex === e.ex).flatMap((x) => x.sets));
    if (prev > 0 && now > prev) prs.push({ ex: e.ex, value: now, prev });
  });
  const w = { id: `w${A.start}`, date: dstr(new Date(A.start)), day: A.day, start: A.start, end: Date.now(), entries, levelUps, prs };
  S.workouts.push(w);
  S.workouts.sort((a, b) => a.start - b.start);
  S.active = null; S.nextDay = null;
  save();
  keepAwake(false);
  ui.tab = 'today';
  if (checkItems(w).length) { S.pendingCheckin = w.id; save(); ui.checkin = w.id; ui.feel = {}; render(); window.scrollTo(0, 0); return; }
  ui.summary = w.id;
  beep(2, 1046); buzz([120, 80, 120, 80, 300]);
  render();
  setTimeout(() => burst(false), 250);
  window.scrollTo(0, 0);
}
function logSet() {
  const A = S.active;
  const it = A.items[A.idx];
  const v = Math.max(0, Math.round(Number(ui.val) || 0));
  if (ui.holdStart) ui.holdStart = null;
  A.logs[A.idx].push(v);
  ui.just = `${A.idx}:${A.logs[A.idx].length - 1}`;
  const doneNow = A.logs[A.idx].length === it.sets;
  const rest = restFor(it);
  if (doneNow) { A.idx++; ui.valKey = ''; }
  const finishedAll = A.idx >= A.items.length;
  if (!finishedAll) { A.restEnd = Date.now() + rest * 1000; A.restTotal = rest; ui.restAlerted = false; }
  else A.restEnd = null;
  save();
  buzz(40);
  render();
  if (doneNow) window.scrollTo(0, 0);
}

function bump() { const el = $('#valNum'); if (!el) return; el.textContent = ui.val; el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }
const actions = {
  tab: async (t) => { ui.tab = t.dataset.t; ui.calSel = null; if (ui.tab === 'settings') await refreshPush(); render(); window.scrollTo(0, 0); },
  start: startWorkout,
  resume: () => { unlockAudio(); ui.tab = 'workout'; keepAwake(true); render(); },
  switchDay: () => { S.nextDay = other(nextDayKey()); save(); render(); },
  exinfo: (t) => { ui.modal = { type: 'ex', ex: t.dataset.ex }; render(); },
  enablePush: async () => {
    try {
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') { toast('Notifications not allowed'); render(); return; }
      const reg = await navigator.serviceWorker.ready;
      const key = Uint8Array.from(atob(VAPID_PUBLIC.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
      ui.push = { sub: JSON.stringify(sub) };
      mirror(); toast('Notifications on'); render();
    } catch (e) { console.warn(e); toast('Could not turn on notifications'); }
  },
  copySub: async () => {
    try { await navigator.clipboard.writeText(ui.push.sub); toast('Setup code copied'); }
    catch (e) { prompt('Copy this setup code:', ui.push.sub); }
  },
  testPush: async () => {
    mirror();
    const reg = await navigator.serviceWorker.ready;
    (reg.active || navigator.serviceWorker.controller)?.postMessage('test-notify');
    toast('Test sent');
  },
  node: (t) => { ui.modal = { type: 'node', track: t.dataset.track, lv: Number(t.dataset.lv) }; render(); },
  treeGroup: (t) => { ui.treeGroup = t.dataset.g; render(); },
  closeModal: () => { ui.modal = null; render(); },
  minus: () => { const st = EX[S.active.items[S.active.idx].ex].type === 'hold' ? 5 : 1; ui.val = Math.max(0, Number(ui.val) - st); bump(); },
  plus: () => { const st = EX[S.active.items[S.active.idx].ex].type === 'hold' ? 5 : 1; ui.val = Number(ui.val) + st; bump(); },
  holdToggle: () => {
    unlockAudio();
    if (ui.holdStart) { ui.val = Math.floor((Date.now() - ui.holdStart) / 1000); ui.holdStart = null; }
    else { ui.holdStart = Date.now(); ui.holdBeeped = false; }
    render();
  },
  logSet,
  delSet: (t) => {
    const i = Number(t.dataset.i);
    if (!confirm('Delete this set?')) return;
    S.active.logs[S.active.idx].splice(i, 1); ui.valKey = ''; save(); render();
  },
  prevEx: () => { const A = S.active; A.idx = Math.max(0, A.idx - 1); A.restEnd = null; ui.valKey = ''; save(); render(); window.scrollTo(0, 0); },
  nextEx: () => { const A = S.active; A.idx = Math.min(A.items.length, A.idx + 1); A.restEnd = null; ui.valKey = ''; save(); render(); window.scrollTo(0, 0); },
  finish: finishWorkout,
  endWorkout: () => {
    const any = S.active.logs.some((l) => l.length);
    if (confirm(any ? 'End the workout now? Your logged sets will be saved.' : 'Cancel this workout? Nothing has been logged yet.')) finishWorkout();
  },
  restSkip: () => { S.active.restEnd = null; save(); render(); },
  restAdd: () => { S.active.restEnd += 15000; S.active.restTotal += 15; save(); renderRest(); },
  feel: (t) => { ui.feel[t.dataset.i] = Number(t.dataset.f); const y = window.scrollY; ui.lastView = ui.retro ? 'retro' : 'checkin'; render(); window.scrollTo(0, y); },
  saveCheckin: applyCheckin,
  coach: async () => {
    const A = S.active, it = A.items[A.idx], e = EX[it.ex];
    unlockAudio();
    if (live) live.pause();
    let mod;
    try { mod = await import('./coach.js'); } catch (err) { toast('Camera coach could not load'); return; }
    mod.open({
      ex: it.ex, name: e.name, target: it.target, hold: e.type === 'hold', perSide: !!e.perSide, voice: S.settings.voice,
      onCancel: () => render(),
      onDone: (v, r) => {
        A.forms = A.forms || {};
        (A.forms[A.idx] = A.forms[A.idx] || []).push({ clean: r.clean, attempts: r.attempts, hold: r.holdSec, issue: r.topIssue });
        ui.lastForm = { idx: A.idx, r, hold: e.type === 'hold' };
        ui.val = v;
        logSet();
      },
    });
  },
  retro: () => { ui.retro = true; ui.feel = {}; render(); window.scrollTo(0, 0); },
  saveRetro: applyRetro,
  skipRetro: () => { if (!confirm('Skip rating these sessions? They stay in your history but won’t count toward level-ups.')) return; S.retroSkip = true; save(); ui.retro = false; render(); },
  closeSummary: () => { ui.summary = null; render(); },
  copyCortex: () => { try { navigator.clipboard && navigator.clipboard.writeText(ui.cortexMsg || ''); } catch (e) { /* ignore */ } },
  calPrev: () => { let [y, m] = ui.calMonth; m--; if (m < 0) { m = 11; y--; } ui.calMonth = [y, m]; render(); },
  calNext: () => { let [y, m] = ui.calMonth; m++; if (m > 11) { m = 0; y++; } ui.calMonth = [y, m]; render(); },
  calDay: (t) => { ui.calSel = ui.calSel === t.dataset.d ? null : t.dataset.d; render(); },
  testOpen: () => { ui.modal = { type: 'test' }; render(); },
  testSave: () => {
    const rec = { date: dstr() };
    let any = false;
    TESTS.forEach((t) => { const v = $(`#t_${t.key}`).value; if (v !== '') { rec[t.key] = Math.max(0, Math.round(Number(v))); any = true; } });
    if (!any) { toast('Enter at least one result'); return; }
    S.tests = S.tests.filter((x) => x.date !== rec.date).concat({ ...(S.tests.find((x) => x.date === rec.date) || {}), ...rec });
    save(); ui.modal = null; toast('Test saved 💪'); render();
  },
  export: () => {
    const blob = new Blob([JSON.stringify(S, null, 1)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `calisthenics-backup-${dstr()}.json`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  },
  importClick: () => $('#importFile').click(),
  reset: () => {
    if (!confirm('Erase ALL workouts, tests and levels on this phone? This cannot be undone.')) return;
    if (!confirm('Really erase everything?')) return;
    S = defaults(); loadFailed = false; save(); ui.summary = null; ui.checkin = null; render(); toast('All data erased');
  },
};

document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-a]');
  if (!t) return;
  const fn = actions[t.dataset.a];
  if (fn) fn(t, e);
});
document.addEventListener('change', async (e) => {
  const t = e.target;
  if (t.dataset.set) {
    const k = t.dataset.set;
    S.settings[k] = t.type === 'checkbox' ? t.checked : t.type === 'number' ? Math.max(0, Number(t.value) || 0) : t.value.trim();
    save(); toast('Saved');
  } else if (t.dataset.level) {
    S.levels[t.dataset.level] = Number(t.value); save(); toast('Level updated');
  } else if (t.dataset.change === 'progEx') {
    ui.progEx = t.value; render();
  } else if (t.id === 'importFile' && t.files[0]) {
    try {
      const obj = JSON.parse(await t.files[0].text());
      if (obj.v !== 1 || !Array.isArray(obj.workouts)) throw new Error('bad');
      if (!confirm(`Replace your data with this backup (${obj.workouts.length} workouts)?`)) return;
      const d = defaults();
      S = { ...d, ...obj, levels: { ...d.levels, ...obj.levels }, settings: { ...d.settings, ...obj.settings } };
      loadFailed = false;
      save(); render(); toast('Backup imported');
    } catch (err) { toast('That file is not a valid backup'); }
  }
});

/* ---------- ticking (elapsed, rest countdown, hold timer) ---------- */
setInterval(() => {
  const A = S.active;
  if (!A || ui.tab !== 'workout') return;
  const el = $('#elapsed');
  if (el) el.textContent = fmtClock(Date.now() - A.start);
  if (A.restEnd) {
    if (A.restEnd <= Date.now()) {
      A.restEnd = null; save();
      if (!ui.restAlerted) { ui.restAlerted = true; beep(3); buzz(); }
      renderRest();
    } else renderRest();
  }
  if (ui.holdStart) {
    const secs = Math.floor((Date.now() - ui.holdStart) / 1000);
    const hv = $('#holdVal');
    if (hv) hv.textContent = fmtSecs(secs);
    ui.val = secs;
    const vn = $('#valNum'); if (vn) vn.textContent = secs;
    const it = A.items[A.idx];
    if (it && secs >= it.target && !ui.holdBeeped) { ui.holdBeeped = true; beep(1, 1046); buzz(150); }
  }
}, 250);

/* ---------- boot ---------- */
if (S.active) ui.tab = 'workout';
else if (S.pendingCheckin) ui.checkin = S.pendingCheckin;
if (loadFailed) setTimeout(() => toast('Saved data could not be read. A copy was kept.'), 500);
render();
mirror();
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}

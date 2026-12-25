import { DAY, MUSCLES, EXERCISES, PLANS, midnight, addDays, dayKey, monday, volume, seed, hint, period, running, streak } from './data.js';

const KEY = 'gymhabit-demo';
const $ = (q) => document.querySelector(q);
const screen = $('#screen'), nav = $('nav'), restBar = $('#rest'), sheet = $('#sheet'), toast = $('#toast');
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const icon = (name) => `<svg class="icon" aria-hidden="true"><use href="icons.svg#${name}"/></svg>`;
const number = (v) => v.toLocaleString('pl-PL', { useGrouping: 'always', maximumFractionDigits: 1 });
const two = (v) => String(v).padStart(2, '0');
const longDate = (t) => new Date(t).toLocaleDateString('pl-PL', { weekday: 'long' }) + ', ' + shortDate(t);
const shortDate = (t) => { const d = new Date(t); return `${two(d.getDate())}/${two(d.getMonth() + 1)}/${d.getFullYear()}`; };
const clock = (s) => `${Math.floor(s / 60)}:${two(s % 60)}`;
const hours = (min) => (min >= 60 ? `${Math.floor(min / 60)} h ` : '') + `${min % 60} min`;
const plural = (n, one, few, many) => (n === 1 ? one : n % 10 > 1 && n % 10 < 5 && (n % 100 < 12 || n % 100 > 14) ? few : many);

let data;
try { data = JSON.parse(localStorage.getItem(KEY)); } catch { /* zapis zablokowany albo uszkodzony */ }
if (data?.version !== 1) data = seed(Date.now());
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* tryb prywatny: dane do zamknięcia karty */ } };

let view = 'plan', kind = 'month', camera = null;

/* ---------- Ekrany ---------- */

const head = (title, right = '') => `<header><img src="../img/znak.svg" alt="" width="30" height="30"><h1>${title}</h1>${right || '<span></span>'}</header>`;
const planTabs = () => `<div class="tabs">${[['plan', 'Treningi'], ['podsumowanie', 'Podsumowanie']].map(([v, l]) => `<button data-view="${v}" aria-pressed="${view === v}">${l}</button>`).join('')}</div>`;

function planScreen() {
  const cards = Object.entries(PLANS).map(([name, items]) => {
    const muscles = [...new Set(items.map(([e]) => EXERCISES[e][0]))];
    const last = data.history.findLast((w) => w.plan === name);
    const sets = last?.exercises.reduce((a, e) => a + e.sets.filter((s) => s.done).length, 0);
    const active = data.workout?.plan === name;
    return `<article class="card">
      <div class="row"><h2>${name}</h2><span class="dim">Ćwiczenia: ${items.length}</span></div>
      <ul class="muscles">${muscles.map((m) => `<li><i>${icon(MUSCLES[m][1])}</i>${MUSCLES[m][0]}</li>`).join('')}</ul>
      ${last ? `<p class="dim">Ostatnio: ${longDate(last.day)}</p>
      <dl class="three"><div><dd>${hours(last.minutes)}</dd><dt>czas</dt></div><div><dd>${sets}</dd><dt>serie</dt></div><div><dd>${number(volume(last.exercises))}</dd><dt>kilogramy</dt></div></dl>` : ''}
      <button class="${active ? 'main' : 'soft'}" data-start="${name}">${icon('play_arrow')}${active ? 'Wróć do treningu' : 'Zacznij'}</button>
    </article>`;
  });
  return head('Plan', `<button class="round" data-reset aria-label="Przywróć dane przykładowe">${icon('restart_alt')}</button>`) + planTabs() + cards.join('');
}

function workoutScreen() {
  const w = data.workout, ex = w.exercises[w.at], [muscle, , step] = EXERCISES[ex.name];
  const tip = hint(data.history, ex.name), now = ex.sets.findIndex((s) => !s.done);
  const next = w.exercises[w.at + 1];
  const rows = ex.sets.map((s, i) => {
    const on = i === now;
    const cell = (f, label) => on
      ? `<input inputmode="decimal" data-field="${f}" value="${String(s[f] ?? '').replace('.', ',')}" placeholder="–" aria-label="${label}, seria ${i + 1}">`
      : `<span>${s.done || f !== 'left' ? (s[f] === null ? '–' : number(s[f])) : '–'}</span>`;
    return `<div class="set ${on ? 'on' : ''} ${s.done ? 'done' : ''}"><b>${i + 1}</b>${cell('kg', 'Kilogramy')}${cell('reps', 'Powtórzenia')}${cell('left', 'Zapas')}
      <button class="tick" data-tick="${i}" aria-pressed="${s.done}" aria-label="Seria ${i + 1} zrobiona" ${!s.done && !on ? 'disabled' : ''}>${icon('check')}</button></div>`;
  }).join('');
  return `<header><button class="round" data-view="plan" aria-label="Wróć">${icon('arrow_back')}</button><h1>${w.plan}</h1><button class="link" data-finish>Zakończ</button></header>
    <div class="strip">${w.exercises.map((e, i) => `<button data-at="${i}" aria-pressed="${i === w.at}" aria-label="${e.name}"><i>${icon(MUSCLES[EXERCISES[e.name][0]][1])}</i>${e.sets.filter((s) => s.done).length}/${e.sets.length}</button>`).join('')}</div>
    <div class="row title"><h2>${ex.name}</h2><button class="soft small" data-busy>${icon('swap_horiz')}Zajęte</button></div>
    <p class="meta">${icon(MUSCLES[muscle][1])}${MUSCLES[muscle][0]}${icon('timer')}przerwa ${ex.rest} s</p>
    ${tip.last ? `<p class="hint">Ostatnio ${number(tip.last.kg)} kg × ${tip.last.reps}, zapas ${tip.last.left}. ${tip.kg > tip.last.kg ? `Dziś weź ${number(tip.kg)} kg.` : 'Zostań przy tym ciężarze.'}</p>` : `<p class="hint">Pierwszy raz. Zacznij od ${number(tip.kg)} kg.</p>`}
    <div class="sets"><div class="set names"><b>Seria</b><span>kg</span><span>powt.</span><span>zapas</span><span></span></div>${rows}</div>
    ${now >= 0 ? `<div class="stepper"><button class="round fill" data-step="${-step}" aria-label="Mniej o ${number(step)} kg">−</button><span>${number(step)} kg</span><button class="round fill" data-step="${step}" aria-label="Więcej o ${number(step)} kg">+</button></div>` : ''}
    ${next ? `<button class="main" data-at="${w.at + 1}">${icon('arrow_forward')}Dalej: ${next.name}</button>` : `<button class="main" data-finish>${icon('check')}Zakończ trening</button>`}`;
}

function doneScreen() {
  const w = data.history.at(-1), kg = volume(w.exercises), before = data.history.slice(0, -1).findLast((x) => x.plan === w.plan);
  const diff = before ? kg - volume(before.exercises) : 0;
  return `${head('Zrobione')}<section class="total"><strong data-count="${kg}">${number(kg)}</strong> kg</section>
    <p class="dim big">${diff >= 0 ? `O ${number(diff)} kg więcej` : `O ${number(-diff)} kg mniej`} niż poprzednio (${w.plan}).</p>
    <article class="card">${w.exercises.filter((e) => e.sets.some((s) => s.done)).map((e) => `<div class="row line"><span>${e.name}</span><b>${e.sets.filter((s) => s.done).map((s) => s.reps).join(', ')} × ${number(Math.max(...e.sets.filter((s) => s.done).map((s) => s.kg)))} kg</b></div>`).join('')}</article>
    <button class="main" data-view="podsumowanie">${icon('bar_chart')}Zobacz podsumowanie</button>`;
}

const NAMES = { week: ['Tydz.', 'kg w tygodniu', 'Ten tydzień', 'Tydzień temu'], month: ['Mies.', 'kg w miesiącu', 'Ten miesiąc', 'Miesiąc temu'], year: ['Rok', 'kg w roku', 'Ten rok', 'Rok temu'] };

function summaryScreen() {
  const now = Date.now(), today = midnight(now), range = period(kind, now), prev = period(kind, now, 1);
  const inside = data.history.filter((w) => w.day >= range[0] && w.day < range[1]);
  const mine = running(data.history, range, today), other = running(data.history, prev);
  const diff = mine.at(-1) - other[Math.min(mine.length, other.length) - 1];
  const days = Math.max(other.length, Math.round((range[1] - range[0]) / DAY) + 1), top = Math.max(1, ...mine, ...other);
  const path = (v) => v.map((y, i) => `${i ? 'L' : 'M'}${((i / (days - 1)) * 300).toFixed(1)} ${(104 - (y / top) * 96).toFixed(1)}`).join('');
  const [endX, endY] = [((mine.length - 1) / (days - 1)) * 300, 104 - (mine.at(-1) / top) * 96];
  const sets = inside.reduce((a, w) => a + w.exercises.reduce((b, e) => b + e.sets.filter((s) => s.done).length, 0), 0);
  const trained = new Set(data.history.map((w) => w.day)), [first, after] = period('month', now);
  let squares = '<i></i>'.repeat((new Date(first).getDay() + 6) % 7);
  for (let d = first; d < after; d = addDays(d, 1)) squares += `<b class="${trained.has(d) ? 'on' : ''} ${d === today ? 'today' : ''}">${new Date(d).getDate()}</b>`;
  const title = new Date(now).toLocaleDateString('pl-PL', { month: 'long', year: 'numeric' });
  return head('Plan') + planTabs() + `
    <div class="row switch"><h2>${kind === 'month' ? title[0].toUpperCase() + title.slice(1) : NAMES[kind][2]}</h2><div>${Object.keys(NAMES).map((k) => `<button data-kind="${k}" aria-pressed="${k === kind}">${NAMES[k][0]}</button>`).join('')}</div></div>
    <section class="total"><strong data-count="${mine.at(-1)}">${number(mine.at(-1))}</strong> ${NAMES[kind][1]}</section>
    <article class="card"><h2 class="diff">${diff < 0 ? '−' : '+'}${number(Math.abs(diff))} kg</h2><p class="dim">${diff < 0 ? 'mniej' : 'więcej'} niż ${NAMES[kind][3].toLowerCase()} o tej porze</p>
      <svg class="chart" viewBox="-6 0 312 112" role="img" aria-label="Suma kilogramów: ${NAMES[kind][2].toLowerCase()} na tle poprzedniego okresu"><path d="${path(other)}" stroke="#7d8588"/><path d="${path(mine)}L${endX} 104L0 104Z" fill="#5ad1dc33"/><path d="${path(mine)}" stroke="#5ad1dc" stroke-width="3"/><circle cx="${endX}" cy="${endY}" r="5.5" fill="#5ad1dc"/></svg>
      <dl class="legend"><div><dt><i></i>${NAMES[kind][2]}</dt><dd>${number(mine.at(-1))} kg</dd></div><div><dt><i class="old"></i>${NAMES[kind][3]}</dt><dd>${number(other.at(-1))} kg</dd></div></dl></article>
    <dl class="three icons"><div>${icon('fitness_center')}<dd>${inside.length}</dd><dt>${plural(inside.length, 'trening', 'treningi', 'treningów')}</dt></div><div>${icon('repeat')}<dd>${sets}</dd><dt>${plural(sets, 'seria', 'serie', 'serii')}</dt></div><div>${icon('timer')}<dd>${hours(inside.reduce((a, w) => a + w.minutes, 0))}</dd><dt>czas</dt></div></dl>
    <div class="month">${['Pn', 'Wt', 'Śr', 'Cz', 'Pt', 'So', 'Nd'].map((d) => `<span>${d}</span>`).join('')}${squares}</div>`;
}

function habitsScreen() {
  const now = Date.now(), key = dayKey(now), done = data.habits.filter((h) => h.days[key]).length;
  const start = addDays(monday(now), -15 * 7), today = midnight(now);
  let squares = '';
  for (let r = 0; r < 7; r++) for (let c = 0; c < 16; c++) {
    const day = addDays(start, c * 7 + r), k = dayKey(day);
    squares += day > today ? '<i></i>' : `<b class="l${data.habits.filter((h) => h.days[k]).length} ${k === key ? 'today' : ''}"></b>`;
  }
  return `${head('Nawyki')}<div class="progress" role="progressbar" aria-label="Nawyki na dziś" aria-valuemin="0" aria-valuemax="4" aria-valuenow="${done}"><i style="width:${(done / data.habits.length) * 100}%"></i></div>
    ${data.habits.map((h, i) => { const n = streak(h.days, now), on = !!h.days[key]; return `<button class="card habit" data-habit="${i}" aria-pressed="${on}"><i>${icon(h.icon)}</i><span>${h.name}<small>${icon('local_fire_department')}${n} ${n === 1 ? 'dzień' : 'dni'} z rzędu</small></span>${icon(on ? 'check_circle' : 'radio_button_unchecked')}</button>`; }).join('')}
    <article class="card"><h2>Ostatnie 16 tygodni</h2><p class="dim">Wszystkie nawyki razem</p><div class="weeks" role="img" aria-label="Kalendarz nawyków z ostatnich 16 tygodni">${squares}</div>
    <p class="scale dim">Mniej ${[0, 1, 2, 3, 4].map((l) => `<b class="l${l}"></b>`).join('')} Więcej</p></article>`;
}

/* ---------- Technika: pokaz z rysowaną sylwetką ---------- */

const REPS = 5, REP_MS = 1900;
const MOVES = {
  'Przysiad': { bad: 3, tip: 'Zejdź niżej: biodra na wysokość kolan', good: 'Plecy prosto' },
  'Wyciskanie nad głowę': { bad: 2, tip: 'Wyprostuj łokcie u góry', good: 'Tułów stabilny' },
  'Uginanie ze sztangą': { bad: 4, tip: 'Opuść ciężar do końca', good: 'Łokcie przy tułowiu' },
};
let move = 'Przysiad';

function cameraScreen() {
  const m = MOVES[move], result = camera?.done;
  return `${head('Technika')}<div class="tabs three-tabs">${Object.keys(MOVES).map((n) => `<button data-move="${n}" aria-pressed="${n === move}">${n.split(' ')[0]}</button>`).join('')}</div>
    <div class="camera"><canvas aria-label="Rysowana sylwetka: ${move}" role="img"></canvas><output>0</output><p hidden></p></div>
    ${result ? `<article class="card"><h2>${REPS} powtórzeń</h2><p class="ok">${icon('check_circle')}${m.good}</p><p class="bad">${icon('close')}Powtórzenie ${m.bad}: ${m.tip[0].toLowerCase() + m.tip.slice(1)}</p></article>` : '<p class="dim">To rysowany pokaz, kamera jest wyłączona. W aplikacji na iPhonie zobaczysz siebie.</p>'}
    <button class="main" data-camera>${icon(camera && !result ? 'close' : 'play_arrow')}${camera && !result ? 'Zatrzymaj' : result ? 'Jeszcze raz' : 'Start'}</button>`;
}

function bend(a, b, l1, l2, side) {
  const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.min(Math.hypot(dx, dy) || 1, (l1 + l2) * 0.999);
  const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d), off = Math.sqrt(Math.max(0, l1 * l1 - along * along)) * side;
  return [a[0] + (dx * along - dy * off) / d, a[1] + (dy * along + dx * off) / d];
}

/** Stawy widziane z boku, w metrach od stóp. [k] to wysiłek od 0 do 1. */
function body(name, k) {
  const squat = name === 'Przysiad' ? k : 0;
  const ankle = [0, 0.08], hip = [-0.34 * squat, 0.94 - 0.44 * squat], lean = 0.75 * squat;
  const shoulder = [hip[0] + Math.sin(lean) * 0.54, hip[1] + Math.cos(lean) * 0.54];
  const elbowAngle = 0.15 + k * 2.35;
  let hand, elbow;
  if (name === 'Przysiad') { hand = [shoulder[0] + 0.13, shoulder[1] + 0.02]; elbow = [shoulder[0] + 0.1, shoulder[1] - 0.27]; }
  else if (name === 'Uginanie ze sztangą') { elbow = [shoulder[0] + 0.02, shoulder[1] - 0.3]; hand = [elbow[0] + Math.sin(elbowAngle) * 0.29, elbow[1] - Math.cos(elbowAngle) * 0.29]; }
  else { hand = [shoulder[0] + 0.16 - 0.12 * k, shoulder[1] + 0.04 + 0.53 * k]; elbow = bend(shoulder, hand, 0.29, 0.28, -1); }
  return { ankle, knee: bend(hip, ankle, 0.44, 0.44, 1), hip, shoulder, elbow, hand, head: [shoulder[0] + 0.05 + lean * 0.06, shoulder[1] + 0.25], toe: [0.2, 0.04] };
}

function drawBody(time) {
  const canvas = $('.camera canvas');
  if (!canvas) return;
  const w = canvas.clientWidth, h = canvas.clientHeight, ratio = Math.min(devicePixelRatio, 2);
  if (canvas.width !== Math.round(w * ratio)) { canvas.width = w * ratio; canvas.height = h * ratio; }
  const g = canvas.getContext('2d');
  g.setTransform(ratio, 0, 0, ratio, 0, 0);
  g.clearRect(0, 0, w, h);
  const running = camera && !camera.done, t = running ? time - camera.start : 0;
  const rep = Math.floor(t / REP_MS), phase = (t % REP_MS) / REP_MS, wrong = rep + 1 === MOVES[move].bad;
  const curl = move === 'Uginanie ze sztangą';
  // W złym powtórzeniu ruch jest niepełny: płytki przysiad albo niedoprostowane ręce.
  const wave = (0.5 - 0.5 * Math.cos(phase * Math.PI * 2));
  const at = (p) => { const v = 0.5 - 0.5 * Math.cos(p * Math.PI * 2); return wrong && running ? (curl ? 0.3 + v * 0.7 : v * 0.62) : v; };
  const scale = h / 2.35, X = (p) => w / 2 + p[0] * scale + 10, YY = (p) => h - 22 - p[1] * scale;
  const line = (points, color, size) => { g.beginPath(); points.forEach((p, i) => (i ? g.lineTo(X(p), YY(p)) : g.moveTo(X(p), YY(p)))); g.strokeStyle = color; g.lineWidth = size; g.lineCap = g.lineJoin = 'round'; g.stroke(); };
  const b = body(move, running ? at(phase) : 0), flag = running && wrong && (curl ? phase > 0.8 || phase < 0.2 : wave > 0.55);
  line([[-1.2, 0], [1.2, 0]], '#2b5f66', 3);
  const color = flag ? '#f87171' : '#5ad1dc';
  line([b.toe, b.ankle, b.knee, b.hip, b.shoulder, b.elbow, b.hand], color, 7);
  if (running) line(Array.from({ length: 24 }, (_, i) => body(move, at((phase * i) / 23)).hand), '#facc15', 3.5);
  g.fillStyle = '#f2f5f6';
  for (const p of [b.ankle, b.knee, b.hip, b.shoulder, b.elbow]) { g.beginPath(); g.arc(X(p), YY(p), 6.5, 0, 7); g.fill(); }
  g.beginPath(); g.arc(X(b.head), YY(b.head), scale * 0.105, 0, 7); g.fillStyle = color; g.fill();
  g.beginPath(); g.arc(X(b.hand), YY(b.hand), scale * 0.13, 0, 7); g.fillStyle = '#282c31'; g.fill(); g.lineWidth = 4; g.strokeStyle = '#f2f5f6'; g.stroke();
  $('.camera output').textContent = camera?.done ? REPS : Math.min(REPS, rep);
  const cue = $('.camera p');
  cue.hidden = !flag;
  if (flag && cue.textContent !== MOVES[move].tip) cue.textContent = MOVES[move].tip;
  if (running) {
    if (t >= REPS * REP_MS) { camera.done = true; render(); } else requestAnimationFrame(drawBody);
  }
}

/* ---------- Rysowanie i przerwa ---------- */

const SCREENS = { plan: planScreen, trening: () => (data.workout ? workoutScreen() : planScreen()), zrobione: doneScreen, podsumowanie: summaryScreen, technika: cameraScreen, nawyki: habitsScreen };

function render(count = false) {
  screen.innerHTML = SCREENS[view]();
  const tab = { technika: 'technika', nawyki: 'nawyki' }[view] ?? 'plan';
  nav.innerHTML = [['plan', 'Plan', 'fitness_center'], ['technika', 'Technika', 'accessibility_new'], ['nawyki', 'Nawyki', 'task_alt']]
    .map(([v, l, i]) => `<button data-view="${v}" ${v === tab ? 'aria-current="page"' : ''}>${icon(i)}${l}</button>`).join('');
  nav.hidden = view === 'trening' && !!data.workout;
  // Pasek ćwiczeń rysuje się od nowa, więc trzeba wrócić do wybranego.
  const strip = $('.strip'), chosen = strip?.querySelector('[aria-pressed=true]');
  if (chosen) strip.scrollLeft = chosen.offsetLeft - strip.offsetLeft - (strip.clientWidth - chosen.offsetWidth) / 2;
  if (view === 'technika') drawBody(performance.now());
  tickRest();
  const big = count && !still && $('[data-count]');
  if (big) {
    const end = +big.dataset.count, start = performance.now();
    const step = (t) => { const k = Math.min(1, Math.max(0, (t - start) / 800)); big.textContent = number(Math.round(end * (1 - (1 - k) ** 3))); if (k < 1 && big.isConnected) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }
}

function go(next) {
  view = next;
  camera = null;
  render(true);
  scrollTo(0, 0);
}

function tickRest() {
  const r = data.rest;
  restBar.hidden = !(r && data.workout && view === 'trening');
  if (restBar.hidden) return;
  const left = Math.ceil((r.end - Date.now()) / 1000);
  if (left <= 0) {
    data.rest = null; save(); restBar.hidden = true; say('Koniec przerwy. Następna seria.');
    return;
  }
  if (!restBar.firstChild) restBar.innerHTML = `${icon('timer')}<b></b><span>przerwy</span><button class="link" data-skip>Koniec przerwy</button><i></i>`;
  restBar.querySelector('b').textContent = clock(left);
  restBar.querySelector('i').style.width = `${(left / r.total) * 100}%`;
}
setInterval(tickRest, 250);

let hide;
function say(text) { toast.textContent = text; toast.className = 'on'; clearTimeout(hide); hide = setTimeout(() => (toast.className = ''), 2600); }

function openSheet(title, note, body) {
  sheet.innerHTML = `<div class="row"><h2>${title}</h2><button class="round" data-close aria-label="Zamknij">${icon('close')}</button></div><p class="dim">${note}</p>${body}`;
  if (!sheet.open) sheet.showModal();
}

/* ---------- Trening ---------- */

const newExercise = ([name, sets, reps, rest]) => { const { kg } = hint(data.history, name); return { name, rest, sets: Array.from({ length: sets }, () => ({ kg, reps, left: null, done: false })) }; };
const startWorkout = (plan) => { if (data.workout?.plan !== plan) { data.workout = { plan, started: Date.now(), at: 0, exercises: PLANS[plan].map(newExercise) }; data.rest = null; } save(); go('trening'); };
const current = () => data.workout.exercises[data.workout.at];

function busy() {
  const ex = current(), [muscle] = EXERCISES[ex.name], used = data.workout.exercises.map((e) => e.name);
  const others = Object.keys(EXERCISES).filter((n) => EXERCISES[n][0] === muscle && !used.includes(n));
  openSheet('Zajęte? Zrób to samo inaczej', `Ta sama partia: ${MUSCLES[muscle][0].toLowerCase()}.`,
    others.map((n) => `<button class="choice" data-swap="${n}"><i>${icon(MUSCLES[muscle][1])}</i><span>${n}<small>${number(hint(data.history, n).kg)} kg na start</small></span></button>`).join(''));
}

function finish() {
  const w = data.workout, exercises = w.exercises.map((e) => ({ name: e.name, sets: e.sets.filter((s) => s.done) })).filter((e) => e.sets.length);
  if (!exercises.length) return say('Odhacz najpierw choć jedną serię.');
  data.history.push({ plan: w.plan, day: midnight(Date.now()), minutes: Math.max(1, Math.round((Date.now() - w.started) / 6e4)), exercises });
  data.workout = data.rest = null;
  save();
  go('zrobione');
}

document.addEventListener('click', (event) => {
  if (event.target === sheet) return sheet.close();
  const b = event.target.closest('button');
  if (!b) return;
  const d = b.dataset;
  if (d.view) go(d.view);
  else if (d.start) startWorkout(d.start);
  else if (d.kind) { kind = d.kind; render(true); }
  else if (d.at) { data.workout.at = +d.at; save(); render(); scrollTo(0, 0); }
  else if (d.tick) {
    const ex = current(), i = +d.tick, set = ex.sets[i];
    // Odznaczenie serii zabiera też późniejsze, żeby kolejność się zgadzała.
    if (set.done) { ex.sets.slice(i).forEach((s) => (s.done = false)); data.rest = null; }
    else { set.done = true; const next = ex.sets[i + 1]; if (next) next.kg = set.kg; data.rest = { end: Date.now() + ex.rest * 1000, total: ex.rest }; }
    save(); render();
  }
  else if (d.step) { const set = current().sets.find((s) => !s.done); set.kg = Math.max(0, set.kg + +d.step); save(); render(); $(`[data-step="${d.step}"]`)?.focus(); }
  else if ('busy' in d) busy();
  else if (d.swap) { const w = data.workout, old = current(); w.exercises[w.at] = newExercise([d.swap, old.sets.length, old.sets[0].reps, old.rest]); data.rest = null; save(); sheet.close(); render(); say(`Zamienione na: ${d.swap}`); }
  else if ('finish' in d) finish();
  else if ('skip' in d) { data.rest = null; save(); tickRest(); }
  else if (d.habit) { const h = data.habits[+d.habit], k = dayKey(Date.now()); if (h.days[k]) delete h.days[k]; else h.days[k] = 1; save(); render(); $(`[data-habit="${d.habit}"]`).focus(); }
  else if (d.move) { move = d.move; camera = null; render(); }
  else if ('camera' in d) { camera = camera && !camera.done ? null : { start: performance.now() }; render(); }
  else if ('reset' in d) openSheet('Przywrócić dane przykładowe?', 'Znikną serie i nawyki, które tu odhaczysz.', `<button class="main" data-reset-yes>${icon('restart_alt')}Przywróć dane</button>`);
  else if ('resetYes' in d) { data = seed(Date.now()); save(); sheet.close(); go('plan'); say('Dane przywrócone.'); }
  else if ('close' in d) sheet.close();
});

document.addEventListener('change', (event) => {
  const f = event.target.dataset.field;
  if (!f) return;
  const set = current().sets.find((s) => !s.done), text = event.target.value.trim().replace(',', '.'), v = Number(text);
  const limit = { kg: 500, reps: 100, left: 10 }[f];
  if (f === 'left' && text === '') set.left = null;
  else if (text !== '' && v >= 0 && v <= limit) set[f] = f === 'kg' ? v : Math.round(v);
  else say(`Wpisz liczbę od 0 do ${limit}.`);
  event.target.value = String(set[f] ?? '').replace('.', ',');
  save();
});

/* ---------- Skróty ze strony: demo/#trening ---------- */

function route() {
  const to = location.hash.slice(1);
  if (!to) return false;
  if (sheet.open) sheet.close();
  if (to === 'trening' || to === 'zajete') { startWorkout(data.workout?.plan ?? 'Góra'); if (to === 'zajete') busy(); }
  else if (to === 'technika') { go('technika'); camera = { start: performance.now() }; render(); }
  else if (Object.hasOwn(SCREENS, to) && to !== 'zrobione') go(to);
  else return false;
  return true;
}
addEventListener('hashchange', route);
if (!route()) render();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

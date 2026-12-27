import { today, step } from './hint.js';

// Po wydaniu wpisać adresy sklepów. Główne przyciski same zmienią się na „Pobierz za darmo”.
const APP_STORE = 'https://apps.apple.com/pl/app/gymhabit/id6851131083', GOOGLE_PLAY = '';

const $ = (q) => document.querySelector(q), $$ = (q) => [...document.querySelectorAll(q)];
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const number = (n) => n.toLocaleString('pl-PL', { useGrouping: 'always' });
const text = (el, value) => { if (el.textContent !== value) el.textContent = value; };

if (APP_STORE) { $('#app-store').href = APP_STORE; $$('[data-main]').forEach((a) => { a.href = APP_STORE; a.textContent = 'Pobierz za darmo'; }); }
if (GOOGLE_PLAY) $('#google-play').href = GOOGLE_PLAY;

/* Podpowiedź ciężaru: ta sama liczba w tekście i na sztandze. */
let last = 60, load = () => {};
function hint() {
  const reserve = +$('[name=zapas]:checked').value, kg = today(last, reserve), more = kg - last;
  text($('#last'), `${number(last)} kg`);
  text($('#today'), `${number(kg)} kg`);
  text($('#why'), more ? `Dziś spróbuj ${number(more)} kg więcej.` : 'Dziś zostań przy tym ciężarze.');
  load(kg);
}
$$('[data-step]').forEach((b) => b.addEventListener('click', () => { last = Math.min(200, Math.max(20, last + b.dataset.step * step(last))); hint(); }));
$('.try').addEventListener('change', hint);

const rest = $('#rest'), sum = $('#sum'), reps = $('#reps'), verdict = $('#verdict');
import('./scene.js?3')
  .then(({ startScene }) => startScene($('#scene'), $$('.scene'), {
    still,
    onRest: (s) => text(rest, `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`),
    onSum: (t) => text(sum, number(Math.round(41687 * t))),
    onRep: ({ done, short }) => { text(reps, String(done)); text(verdict, short ? 'za płytko' : 'powt.'); verdict.classList.toggle('warn', short); },
  }))
  .then((scene) => { load = scene.load; hint(); document.body.classList.add('ready'); })
  .catch((error) => { console.error(error); document.body.classList.add('no-3d'); });

/* Przyciski, które pokazują coś w przykładowej aplikacji. */
const app = $('#app'), stage = $('.phone-stage');
document.addEventListener('click', (event) => {
  const button = event.target.closest('[data-go]');
  if (!button) return;
  event.preventDefault();
  const frame = app.contentWindow, to = new URL('demo/#' + button.dataset.go, location.href);
  // Zwykła zmiana # w ramce przewija też tę stronę, więc adres podmieniam po cichu.
  if (frame.location.pathname === to.pathname) { frame.history.replaceState(null, '', to); frame.dispatchEvent(new Event('hashchange')); }
  else frame.location.replace(to);
  if (innerWidth <= 900 || !button.closest('#demo')) stage.scrollIntoView({ behavior: still ? 'auto' : 'smooth' });
});

$('#share').addEventListener('click', async ({ currentTarget: button }) => {
  const url = 'https://imicadio.github.io/gymhabit-landing/';
  try {
    if (navigator.share) return await navigator.share({ title: 'GymHabit', text: 'Darmowy dziennik treningowy, który podpowiada, ile dziś założyć.', url });
    await navigator.clipboard.writeText(url);
    button.textContent = 'Adres skopiowany';
  } catch (error) { if (error.name !== 'AbortError') button.textContent = url; }
});

if (!still) {
  // Nazwy ćwiczeń jadą w przeciwne strony, a telefon prostuje się, zanim da się go dotknąć.
  const rows = $$('.rows ul'), phone = $('.phone'), box = $('.rows');
  const move = () => {
    const t = box.getBoundingClientRect().top / innerHeight;
    if (t < 1.2 && t > -1) rows.forEach((row, i) => {
      const spare = row.scrollWidth - innerWidth, k = Math.min(1, Math.max(0, 1 - (t + 0.6) / 1.6));
      row.style.transform = `translateX(${-spare * (i % 2 ? 1 - k : k)}px)`;
    });
    const away = Math.min(1, Math.max(0, (stage.getBoundingClientRect().top / innerHeight - 0.45) / 0.55));
    phone.style.transform = away ? `rotateY(${away * -62}deg) rotateX(${away * 24}deg) translateZ(${away * -260}px)` : 'none';
  };
  addEventListener('scroll', move, { passive: true });
  addEventListener('resize', move);
  move();
}

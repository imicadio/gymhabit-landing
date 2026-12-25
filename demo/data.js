// Zmyślone dane przykładowe i liczenie, bez dostępu do ekranu.
export const DAY = 864e5;
export const MUSCLES = {
  legs: ['Nogi', 'directions_run'], back: ['Plecy', 'rowing'], chest: ['Klatka', 'airline_seat_flat'],
  shoulders: ['Barki', 'accessibility_new'], biceps: ['Biceps', 'fitness_center'], triceps: ['Triceps', 'front_hand'], abs: ['Brzuch', 'self_improvement'],
};
// nazwa: [partia, ciężar startowy, skok ciężaru]
export const EXERCISES = {
  'Przysiad': ['legs', 60, 5], 'Wykrok': ['legs', 24, 2], 'Prasa nożna': ['legs', 110, 10], 'Goblet z kettlebell': ['legs', 24, 4],
  'Martwy ciąg': ['back', 80, 5], 'Wiosłowanie sztangą': ['back', 45, 2.5], 'Wiosłowanie hantlem': ['back', 22, 2], 'Ściąganie drążka': ['back', 50, 5],
  'Wyciskanie sztangi leżąc': ['chest', 50, 2.5], 'Wyciskanie hantli': ['chest', 36, 4], 'Rozpiętki na maszynie': ['chest', 30, 5],
  'Wyciskanie nad głowę': ['shoulders', 30, 2.5], 'Wznosy bokiem': ['shoulders', 12, 2], 'Arnoldki': ['shoulders', 20, 2],
  'Uginanie ze sztangą': ['biceps', 25, 2.5], 'Uginanie z hantlami': ['biceps', 20, 2],
  'Prostowanie na wyciągu': ['triceps', 25, 2.5], 'Francuskie wyciskanie': ['triceps', 20, 2.5],
};
export const PLANS = {
  'Góra': [['Wyciskanie sztangi leżąc', 4, 8, 90], ['Wiosłowanie sztangą', 4, 10, 90], ['Wyciskanie nad głowę', 3, 10, 90], ['Uginanie z hantlami', 3, 12, 60], ['Prostowanie na wyciągu', 3, 12, 60]],
  'Dół': [['Przysiad', 4, 8, 120], ['Martwy ciąg', 3, 6, 120], ['Wykrok', 3, 10, 90]],
  'Całe ciało': [['Goblet z kettlebell', 3, 12, 90], ['Wyciskanie hantli', 3, 10, 90], ['Wiosłowanie hantlem', 3, 10, 60], ['Wznosy bokiem', 3, 15, 60]],
};
export const HABITS = [['Woda 2 l', 'water_drop', 0.86], ['Sen 8 h', 'bedtime', 0.62], ['Rozciąganie', 'self_improvement', 0.55], ['Czytanie', 'menu_book', 0.7]];

export const noise = (i) => { const x = Math.sin(i * 91.7 + 13.3) * 43758.5453; return x - Math.floor(x); };
export const midnight = (time) => new Date(time).setHours(0, 0, 0, 0);
/** Dzień kalendarza oddalony o [n], także gdy po drodze zmienia się czas. */
export const addDays = (day, n) => { const d = new Date(day); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n).getTime(); };
export const dayKey = (time) => { const d = new Date(time); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
/** Poniedziałek tygodnia, w którym jest [time]. */
export const monday = (time) => addDays(midnight(time), -((new Date(time).getDay() + 6) % 7));
export const volume = (exercises) => exercises.reduce((sum, e) => sum + e.sets.reduce((a, s) => a + (s.done ? s.kg * s.reps : 0), 0), 0);

export function seed(now) {
  const today = midnight(now), names = Object.keys(PLANS), history = [];
  let n = 0;
  for (let ago = 120; ago > 0; ago--) {
    const day = addDays(today, -ago), week = new Date(day).getDay();
    if (![1, 3, 5].includes(week) || noise(ago) > 0.88) continue;
    const plan = names[n++ % names.length], growth = 1 - ago / 900;
    const exercises = PLANS[plan].map(([name, sets, reps], i) => {
      const [, base, step] = EXERCISES[name];
      const kg = Math.max(step, Math.round((base * growth) / step) * step);
      return { name, sets: Array.from({ length: sets }, (_, k) => ({ kg, reps: reps - (k > 1 && noise(ago + i) > 0.6 ? 1 : 0), left: Math.min(3, Math.floor(noise(ago + i * 3) * 4)), done: true })) };
    });
    history.push({ plan, day, minutes: 48 + Math.floor(noise(ago + 5) * 28), exercises });
  }
  const habits = HABITS.map(([name, icon, chance], h) => {
    const days = {};
    for (let ago = 0; ago < 118; ago++) if (ago === 0 ? h < 2 : ago < 4 + h * 3 || noise(ago * 7 + h * 131) < chance) days[dayKey(addDays(today, -ago))] = 1;
    return { name, icon, days };
  });
  return { version: 1, history, habits, workout: null, rest: null };
}

/** Najlepsza ostatnia seria ćwiczenia i podpowiedź na dziś. */
export function hint(history, name) {
  const last = history.findLast((w) => w.exercises.some((e) => e.name === name && e.sets.some((s) => s.done)));
  const [, base, step] = EXERCISES[name];
  if (!last) return { kg: base, last: null };
  const set = last.exercises.find((e) => e.name === name).sets.filter((s) => s.done).at(-1);
  return { kg: set.left >= 2 ? set.kg + step : set.kg, last: set };
}

/** Okres zawierający [now] przesunięty o [back] okresów wstecz. */
export function period(kind, now, back = 0) {
  const d = new Date(now);
  if (kind === 'week') { const start = addDays(monday(now), -7 * back); return [start, addDays(start, 7)]; }
  if (kind === 'month') return [new Date(d.getFullYear(), d.getMonth() - back, 1).getTime(), new Date(d.getFullYear(), d.getMonth() - back + 1, 1).getTime()];
  return [new Date(d.getFullYear() - back, 0, 1).getTime(), new Date(d.getFullYear() - back + 1, 0, 1).getTime()];
}

/** Suma narastająca kilogramów dzień po dniu, do [until]. */
export function running(history, [start, end], until = Infinity) {
  const out = [0];
  let sum = 0;
  for (let day = start; day < end && day <= until; day = addDays(day, 1)) {
    for (const w of history) if (w.day === day) sum += volume(w.exercises);
    out.push(sum);
  }
  return out;
}

export function streak(days, now) {
  let day = midnight(now), count = 0;
  if (!days[dayKey(day)]) day = addDays(day, -1);
  while (days[dayKey(day)]) { count++; day = addDays(day, -1); }
  return count;
}

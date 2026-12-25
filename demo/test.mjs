// node demo/test.mjs
import assert from 'node:assert';
import { seed, hint, period, running, streak, monday, dayKey, addDays, volume } from './data.js';
const now = new Date(2026, 9, 28, 12).getTime(); // tydzień po zmianie czasu
const data = seed(now);
assert(data.history.length > 30);
assert(data.history.every((w) => new Date(w.day).getHours() === 0));
assert.equal(new Date(monday(now)).getDay(), 1);
const month = period('month', now);
assert.equal(running(data.history, month).length, 32);
assert.equal(running(data.history, month).at(-1), data.history.filter((w) => w.day >= month[0] && w.day < month[1]).reduce((a, w) => a + volume(w.exercises), 0));
assert.equal(new Date(period('month', now, 1)[0]).getMonth(), 8);
const today = new Date(now).setHours(0, 0, 0, 0);
assert.equal(streak({ [dayKey(addDays(today, -1))]: 1, [dayKey(addDays(today, -2))]: 1 }, now), 2);
const past = (left) => [{ exercises: [{ name: 'Przysiad', sets: [{ kg: 60, reps: 8, left, done: true }] }] }];
assert.equal(hint(past(3), 'Przysiad').kg, 65);
assert.equal(hint(past(0), 'Przysiad').kg, 60);
assert.equal(hint([], 'Przysiad').last, null);
console.log('ok');

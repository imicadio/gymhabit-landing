// node v2/test.mjs
import assert from 'node:assert';
import { today, platesFor } from './hint.js';
assert.equal(today(60, 0), 60);
assert.equal(today(60, 1), 60);
assert.equal(today(60, 2), 62.5);
assert.equal(today(60, 4), 65);
const pool = [25, 25, 25, 25, 20, 15, 10, 5, 2.5, 1.25];
for (let kg = 20; kg <= 220; kg += 2.5) {
  const plates = platesFor(kg), left = [...pool];
  assert.equal(20 + 2 * plates.reduce((a, b) => a + b, 0), kg);
  for (const p of plates) { const i = left.indexOf(p); assert(i >= 0, `brak talerza ${p} przy ${kg} kg`); left.splice(i, 1); }
}

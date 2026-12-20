import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const fixture = JSON.parse(await readFile(new URL('../../packages/test-fixtures/loot-odds-v0.json', import.meta.url), 'utf8'));
function odds(difficulty, depth) {
  const score = 4 * (difficulty + 0.5 * depth) / 6;
  const low = Math.floor(score), high = Math.min(4, low + 1), t = score - low;
  return fixture.rowsPercent[low].map((value, i) => value * (1 - t) + fixture.rowsPercent[high][i] * t);
}
test('loot table rows sum to 100 and match specified endpoints', () => {
  for (const row of fixture.rowsPercent) assert.equal(row.reduce((a, b) => a + b, 0), 100);
  assert.deepEqual(odds(0, 0), [70, 25, 5, 0, 0]);
  assert.deepEqual(odds(4, 4), [5, 15, 35, 38, 7]);
});
test('all 25 difficulty/depth combinations preserve probability and monotone Rare+ odds', () => {
  const rarePlus = values => values.slice(2).reduce((a, b) => a + b, 0);
  for (let d = 0; d <= 4; d++) for (let s = 0; s <= 4; s++) {
    const result = odds(d, s);
    assert.ok(result.every(value => value >= 0 && value <= 100));
    assert.ok(Math.abs(result.reduce((a, b) => a + b, 0) - 100) < 1e-9);
    if (d < 4) assert.ok(rarePlus(odds(d + 1, s)) >= rarePlus(result));
    if (s < 4) assert.ok(rarePlus(odds(d, s + 1)) >= rarePlus(result));
  }
});

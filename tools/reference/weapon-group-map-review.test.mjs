// Test-only mathematical oracle; not a production adapter or gameplay authorization.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import Ajv from 'ajv';

function groupToIndex(group) {
  if (group === null) return null;
  if (typeof group !== 'number' || !Number.isSafeInteger(group) || group < 1 || group > 4) throw RangeError('invalid group');
  return group - 1;
}
function indexToGroup(index) {
  if (index === null) return null;
  if (typeof index !== 'number' || !Number.isSafeInteger(index) || index < 0 || index > 3) throw RangeError('invalid index');
  return index + 1;
}

test('finite group/index mapping round-trips including no selection', () => {
  assert.equal(groupToIndex(null), null); assert.equal(indexToGroup(null), null);
  for (const [group, index] of [[1, 0], [2, 1], [3, 2], [4, 3]]) {
    assert.equal(groupToIndex(group), index); assert.equal(indexToGroup(index), group);
  }
});

test('strict invalid values never coerce or wrap into a selection', () => {
  for (const value of [undefined, '1', true, false, 0, -0, -1, 5, 1.5, NaN, Infinity, -Infinity]) assert.throws(() => groupToIndex(value), RangeError);
  for (const value of [undefined, '0', true, -1, 4, 1.5, NaN, Infinity, -Infinity]) assert.throws(() => indexToGroup(value), RangeError);
});

test('negative control detects naive one-based array indexing', () => {
  const incorrectIndex = (group) => group;
  assert.notEqual(incorrectIndex(1), groupToIndex(1));
  assert.equal(incorrectIndex(4), 4, 'out of bounds for four-entry array');
});

test('draft wire shape accepts exactly the candidate external boundaries', async () => {
  const schema = JSON.parse(await readFile(new URL('../../packages/contracts/protocol-input.v1.schema.json', import.meta.url), 'utf8'));
  const validate = new Ajv({ strict: true }).compile(schema);
  const packet = { protocolVersion: 1, kind: 'input', payload: { streamId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', shipGeneration: 1, sequence: 1, estimatedTick: 0, translation: [0, 0, 0], rotation: [0, 0, 0], held: [], edges: [], targetEntityId: null, weaponGroup: null, allocation: null } };
  for (const value of [null, 1, 2, 3, 4]) { packet.payload.weaponGroup = value; assert.equal(validate(packet), true, JSON.stringify(validate.errors)); }
  for (const value of [0, 5, 1.5, '1']) { packet.payload.weaponGroup = value; assert.equal(validate(packet), false); }
});

test('draft default key fixture names all four visible groups', async () => {
  const fixture = JSON.parse(await readFile(new URL('../../packages/test-fixtures/input-bindings-v0.json', import.meta.url), 'utf8'));
  for (const group of [1, 2, 3, 4]) {
    const matches = fixture.bindings.filter((entry) => entry.action === `combat.selectGroup${group}`);
    assert.equal(matches.length, 1); assert.deepEqual(matches[0].inputs, [`Digit${group}`]);
  }
});

// Independent review against a literal finite mapping, not full protocol or gameplay tests.
import test from 'node:test';
import assert from 'node:assert/strict';
import { weaponGroupToIndex, indexToWeaponGroup } from '../../packages/contracts/weapon-group.mjs';

test('actual adapter matches literal accepted mapping in both directions', () => {
  const expected = [[null, null], [1, 0], [2, 1], [3, 2], [4, 3]];
  for (const [group, index] of expected) {
    assert.equal(weaponGroupToIndex(group), index);
    assert.equal(indexToWeaponGroup(index), group);
  }
});

test('actual adapter rejects non-domain and non-number input without invoking coercion', () => {
  const untrusted = { valueOf() { throw Error('coercion attempted'); } };
  const invalid = [undefined, '1', true, false, NaN, Infinity, -Infinity, 1n, Symbol('group'), untrusted, new Number(1), {}, [], 1.5, Number.MAX_SAFE_INTEGER + 1];
  for (const value of invalid) {
    assert.throws(() => weaponGroupToIndex(value), RangeError);
    assert.throws(() => indexToWeaponGroup(value), RangeError);
  }
  for (let value = -8; value <= 8; value++) {
    if (value < 1 || value > 4) assert.throws(() => weaponGroupToIndex(value), RangeError);
    if (value < 0 || value > 3) assert.throws(() => indexToWeaponGroup(value), RangeError);
  }
});

test('negative zero is not a wire group but is equivalent to internal index zero', () => {
  assert.throws(() => weaponGroupToIndex(-0), RangeError);
  assert.equal(indexToWeaponGroup(-0), 1);
});

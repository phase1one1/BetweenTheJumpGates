// Test-only equality oracle; not a production registry, authorization or persistence layer.
import test from 'node:test';
import assert from 'node:assert/strict';

const fields = ['campaignId', 'systemId', 'phaseId', 'instanceId'];
function validateKey(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) throw TypeError('invalid room key');
  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) throw TypeError('invalid room key');
  const keys = Reflect.ownKeys(value);
  if (keys.length !== fields.length || keys.some((key) => typeof key !== 'string' || !fields.includes(key))) throw TypeError('invalid room key');
  for (const field of fields) {
    const descriptor = Object.getOwnPropertyDescriptor(value, field);
    if (!descriptor || !Object.hasOwn(descriptor, 'value') || typeof descriptor.value !== 'string' || descriptor.value.length === 0) throw TypeError('invalid room key');
  }
}
function sameRoomKey(a, b) {
  validateKey(a); validateKey(b);
  return fields.every((field) => a[field] === b[field]);
}
const key = () => ({ campaignId: 'campaign-a', systemId: 'system.fixture.test', phaseId: 'phase-a', instanceId: 'shared-a' });

test('each of the four identity components is necessary for equality', () => {
  const a = key(); assert.equal(sameRoomKey(a, { ...a }), true);
  for (const field of fields) assert.equal(sameRoomKey(a, { ...a, [field]: `${a[field]}-different` }), false, field);
  assert.equal(sameRoomKey(a, { ...a, campaignId: 'CAMPAIGN-A' }), false);
});

test('component comparison cannot collide through ambiguous delimiter concatenation', () => {
  const a = { campaignId: 'a:b', systemId: 'c', phaseId: 'd', instanceId: 'e' };
  const b = { campaignId: 'a', systemId: 'b:c', phaseId: 'd', instanceId: 'e' };
  const bad = (v) => fields.map((field) => v[field]).join(':');
  assert.equal(bad(a), bad(b)); assert.equal(sameRoomKey(a, b), false);
});

test('malformed keys throw without normalizing or invoking accessors', () => {
  const getter = { ...key() }; let invoked = false;
  Object.defineProperty(getter, 'phaseId', { enumerable: true, get() { invoked = true; throw Error('getter'); } });
  const extraSymbol = { ...key(), [Symbol('secret')]: 'x' };
  for (const invalid of [null, undefined, [], {}, { ...key(), instanceId: '' }, { ...key(), phaseId: 1 }, { ...key(), extra: true }, extraSymbol, getter]) {
    assert.throws(() => sameRoomKey(key(), invalid), TypeError);
  }
  assert.equal(invoked, false);
});

test('null-prototype data keys compare without conferring authorization', () => {
  const plain = key(), nullPrototype = Object.assign(Object.create(null), plain);
  assert.equal(sameRoomKey(plain, nullPrototype), true);
  // The helper has no actor, token, database row or ownership fence to authorize.
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import Ajv from 'ajv';

const load = async (name) => JSON.parse(await readFile(new URL(name, import.meta.url), 'utf8'));
const ajv = new Ajv({ allErrors: true, strict: true });
const handshake = ajv.compile(await load('./protocol-handshake.v1.schema.json'));
const input = ajv.compile(await load('./protocol-input.v1.schema.json'));
const clone = (value) => structuredClone(value);
const offer = () => ({ protocolVersion: 1, kind: 'handshake', payload: { clientBuild: 'fixture.1', simVersion: 'g1.fixture.v1', simHash: 'a'.repeat(64), contentHash: 'b'.repeat(64) } });
const packet = () => ({ protocolVersion: 1, kind: 'input', payload: {
  streamId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', shipGeneration: 1, sequence: 1, estimatedTick: 0,
  translation: [0, 0, -1], rotation: [0, 0, 0], held: ['combat.primaryFire'],
  edges: [{ actionId: 'edge-1', action: 'combat.primaryFire' }], targetEntityId: null, weaponGroup: 1,
  allocation: { engines: 0.4, defenses: 0.3, weapons: 0.3 }
} });

test('draft compatibility and input shape examples validate', () => {
  assert.equal(handshake(offer()), true, JSON.stringify(handshake.errors));
  assert.equal(input(packet()), true, JSON.stringify(input.errors));
});

test('accepted G1 wire group representation includes null and 1 through 4', () => {
  for (const group of [null, 1, 2, 3, 4]) {
    const v = packet(); v.payload.weaponGroup = group;
    assert.equal(input(v), true, `wire group ${group}`);
  }
});

test('compatibility offer rejects bad version, hash, unknown fields and trailing newline', () => {
  const cases = [
    (v) => { v.protocolVersion = 2; },
    (v) => { v.payload.simHash = 'A'.repeat(64); },
    (v) => { v.payload.contentHash = 'b'.repeat(63); },
    (v) => { v.payload.clientBuild = 'fixture\n'; },
    (v) => { v.payload.secret = 'not-allowed'; }
  ];
  for (const mutate of cases) { const v = offer(); mutate(v); assert.equal(handshake(v), false); }
});

test('input shape rejects out-of-range, malformed and extra values', () => {
  const cases = [
    (v) => { v.payload.sequence = 0; },
    (v) => { v.payload.sequence = Number.MAX_SAFE_INTEGER + 1; },
    (v) => { v.payload.estimatedTick = -1; },
    (v) => { v.payload.translation = [0, 0, 1.01]; },
    (v) => { v.payload.translation = [0, Number.NaN, 0]; },
    (v) => { v.payload.rotation = [0, Number.POSITIVE_INFINITY, 0]; },
    (v) => { v.payload.rotation = [0, 0]; },
    (v) => { v.payload.weaponGroup = 0; },
    (v) => { v.payload.weaponGroup = 5; },
    (v) => { v.payload.weaponGroup = 1.5; },
    (v) => { v.payload.streamId += '\n'; },
    (v) => { v.payload.held = ['a', 'a']; },
    (v) => { v.payload.edges = Array.from({ length: 9 }, (_, i) => ({ actionId: `a${i}`, action: 'flight.jump' })); },
    (v) => { v.payload.allocation.engines = -0.1; },
    (v) => { v.payload.position = [0, 0, 0]; }
  ];
  for (const mutate of cases) { const v = packet(); mutate(v); assert.equal(input(v), false, JSON.stringify(v)); }
});

test('valid shape is not semantic or authorization validation', () => {
  const v = clone(packet());
  v.payload.allocation = { engines: 1, defenses: 1, weapons: 1 };
  v.payload.edges.push({ actionId: 'edge-1', action: 'flight.jump' });
  v.payload.held.push('unregistered.action');
  assert.equal(input(v), true, 'sum, cross-edge action ID and registry are outside schema');
});

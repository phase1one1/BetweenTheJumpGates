// Review evidence for draft schemas; this is not production comparison or authorization.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import Ajv2020 from 'ajv/dist/2020.js';

const read = async (path) => JSON.parse(await readFile(new URL(path, import.meta.url), 'utf8'));
const ajv = new Ajv2020({ strict: true });
ajv.addSchema(await read('../../packages/content-schema/content-id.v1.schema.json'));
const valid = ajv.compile(await read('../../packages/contracts/room-identity.v0.schema.json'));
const fields = ['campaignId', 'systemId', 'phaseId', 'instanceId'];
const equal = (a, b) => fields.every((field) => a[field] === b[field]);
const room = () => ({ recordType: 'roomIdentity', schemaVersion: 0, roomKey: {
  campaignId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', systemId: 'system.fixture.test',
  phaseId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', instanceId: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'
}, roomId: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd', roomGeneration: 1 });

test('each valid changed component changes logical identity', () => {
  const a = room(); assert.equal(valid(a), true);
  const replacements = ['eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', 'system.fixture.other',
    'ffffffff-ffff-4fff-8fff-ffffffffffff', '99999999-9999-4999-8999-999999999999'];
  fields.forEach((field, i) => {
    const b = room(); b.roomKey[field] = replacements[i];
    assert.equal(valid(b), true, field); assert.equal(equal(a.roomKey, b.roomKey), false, field);
  });
});

test('logical equality does not prove executor fencing', () => {
  const a = room(), b = room(); b.roomGeneration = 2;
  assert.equal(valid(a), true); assert.equal(valid(b), true);
  assert.equal(equal(a.roomKey, b.roomKey), true);
  assert.notEqual(a.roomGeneration, b.roomGeneration);
});

test('comparison must follow domain validation', () => {
  const a = room(), b = room();
  a.roomKey.systemId = b.roomKey.systemId = 'not-an-id';
  assert.equal(equal(a.roomKey, b.roomKey), true);
  assert.equal(valid(a), false); assert.equal(valid(b), false);
  const uppercase = room(); uppercase.roomKey.campaignId = uppercase.roomKey.campaignId.toUpperCase();
  assert.equal(valid(uppercase), false);
  assert.equal(equal(room().roomKey, uppercase.roomKey), false);
});

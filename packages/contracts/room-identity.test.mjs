import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import Ajv2020 from 'ajv/dist/2020.js';

const read = async (name) => JSON.parse(await readFile(new URL(name, import.meta.url), 'utf8'));
const ajv = new Ajv2020({ allErrors: true, strict: true });
ajv.addSchema(await read('../content-schema/content-id.v1.schema.json'));
const validate = ajv.compile(await read('./room-identity.v0.schema.json'));
const u = {
  campaign: '11111111-1111-4111-8111-111111111111',
  room: '22222222-2222-4222-8222-222222222222',
  phase: '33333333-3333-4333-8333-333333333333',
  instance: '44444444-4444-4444-8444-444444444444',
  character: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  ship: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
};
const room = () => ({ recordType: 'roomIdentity', schemaVersion: 0, roomKey: { campaignId: u.campaign, systemId: 'system.fixture.test', phaseId: u.phase, instanceId: u.instance }, roomId: u.room, roomGeneration: 1 });
const ship = () => ({ recordType: 'activeShipBinding', schemaVersion: 0, campaignId: u.campaign, roomId: u.room, roomGeneration: 1, characterId: u.character, shipId: u.ship, shipGeneration: 1 });

test('synthetic draft room and active-ship binding shapes pass', () => {
  for (const value of [room(), ship()]) assert.equal(validate(value), true, JSON.stringify(validate.errors));
});

test('invalid room key, UUID shape, and unexpected or missing fields fail', () => {
  const cases = [
    (v) => { v.roomKey.systemId = 'system.1'; },
    (v) => { v.roomKey.phaseId = 'not-a-uuid'; },
    (v) => { v.roomKey.campaignId += '\n'; },
    (v) => { v.roomId = 'AAAAAAAA-AAAA-4AAA-8AAA-AAAAAAAAAAAA'; },
    (v) => { delete v.roomKey.instanceId; },
    (v) => { v.roomKey.secret = 'no'; },
    (v) => { v.recordType = 'ship'; },
    (v) => { v.schemaVersion = 1; }
  ];
  for (const mutate of cases) { const value = room(); mutate(value); assert.equal(validate(value), false, JSON.stringify(value)); }
});

test('generations are positive safe integers for each independent identity domain', () => {
  for (const field of ['roomGeneration', 'shipGeneration']) {
    for (const invalid of [0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1, Number.NaN, Number.POSITIVE_INFINITY, '1']) {
      const value = ship(); value[field] = invalid; assert.equal(validate(value), false, `${field}=${String(invalid)}`);
    }
    const maximum = ship(); maximum[field] = Number.MAX_SAFE_INTEGER; assert.equal(validate(maximum), true, JSON.stringify(validate.errors));
  }
});

test('valid-looking values are not authentication or an ownership fence', () => {
  const forged = ship(); forged.characterId = u.ship; forged.shipId = u.character;
  assert.equal(validate(forged), true, 'shape validation cannot authorize IDs or prove ownership');
  const unissuedUuidShape = room(); unissuedUuidShape.roomId = '00000000-0000-0000-0000-000000000000';
  assert.equal(validate(unissuedUuidShape), true, 'version/variant/issuance is deliberately outside the candidate shape schema');
});

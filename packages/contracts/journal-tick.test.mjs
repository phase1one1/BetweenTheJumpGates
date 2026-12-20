import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import Ajv2020 from 'ajv/dist/2020.js';

const schema = JSON.parse(await readFile(new URL('./journal-tick.v0.schema.json', import.meta.url), 'utf8'));
const validate = new Ajv2020({ allErrors: true, strict: true }).compile(schema);
const ids = {
  campaign: '11111111-1111-4111-8111-111111111111', room: '22222222-2222-4222-8222-222222222222',
  ship: '33333333-3333-4333-8333-333333333333', stream: '44444444-4444-4444-8444-444444444444',
  shot: '55555555-5555-4555-8555-555555555555', projectile: '66666666-6666-4666-8666-666666666666',
  target: '77777777-7777-4777-8777-777777777777', damage: '88888888-8888-4888-8888-888888888888',
  operation: '99999999-9999-4999-8999-999999999999'
};
const batch = () => ({
  recordVersion: 0, campaignId: ids.campaign, roomId: ids.room, roomGeneration: 1, tick: 1,
  simVersion: 'g1.fixture.v1', simHash: 'a'.repeat(64), contentVersion: 'fixture.v1', contentHash: 'b'.repeat(64),
  shipFences: [{ shipId: ids.ship, shipGeneration: 1, ownerRoomId: ids.room, ownerRoomGeneration: 1 }],
  orderedInputs: [{ streamId: ids.stream, sequence: 1, shipId: ids.ship, shipGeneration: 1, inputHash: 'c'.repeat(64), intraTickOrder: 0 }],
  orderedEvents: [
    { kind: 'shot', eventId: ids.shot, actionId: 'shot-1', shipId: ids.ship, shipGeneration: 1, projectileId: ids.projectile, ammoDebited: 1, intraTickOrder: 1 },
    { kind: 'damage', eventId: ids.damage, projectileId: ids.projectile, targetId: ids.target, targetGeneration: 1, timeOfImpact: 0.4, hullDamage: 10, intraTickOrder: 2 }
  ],
  appliedExternalEvents: [{ operationId: ids.operation, campaignSequence: 1, eventOrdinal: 0, targetRoomId: ids.room, targetRoomGeneration: 1, appliedTick: 1, intraTickOrder: 3 }]
});

test('synthetic G1 tick shape validates without implying durable commit', () => {
  assert.equal(validate(batch()), true, JSON.stringify(validate.errors));
});

test('rejects malformed identity, tick, hashes, bounds, nonfinite values and unregistered fields', () => {
  const cases = [
    (v) => { v.tick = 0; },
    (v) => { v.tick = Number.MAX_SAFE_INTEGER + 1; },
    (v) => { v.roomGeneration = 0; },
    (v) => { v.roomId += '\n'; },
    (v) => { v.simHash = 'A'.repeat(64); },
    (v) => { v.orderedInputs[0].sequence = 0; },
    (v) => { v.shipFences[0].shipGeneration = -1; },
    (v) => { v.orderedEvents[0].ammoDebited = 0; },
    (v) => { v.orderedEvents[1].timeOfImpact = 1.01; },
    (v) => { v.orderedEvents[1].hullDamage = Number.NaN; },
    (v) => { v.appliedExternalEvents[0].campaignSequence = 0; },
    (v) => { v.orderedEvents[0].clientDeclaredHit = true; },
    (v) => { v.orderedEvents[0].kind = 'unregistered'; }
  ];
  for (const mutate of cases) { const value = batch(); mutate(value); assert.equal(validate(value), false); }
});

test('rejected action shape cannot include projectile or ammo debit', () => {
  const value = batch();
  value.orderedEvents = [{ kind: 'shotRejected', eventId: ids.shot, actionId: 'shot-1', shipId: ids.ship, shipGeneration: 1, reasonCode: 'NO_AMMO', intraTickOrder: 0 }];
  assert.equal(validate(value), true, JSON.stringify(validate.errors));
  value.orderedEvents[0].ammoDebited = 1;
  assert.equal(validate(value), false);
});

test('valid shape does not prove ordering, authenticity or current ownership', () => {
  const value = batch();
  value.shipFences[0].ownerRoomId = ids.target;
  value.appliedExternalEvents[0].appliedTick = 99;
  value.orderedEvents[1].intraTickOrder = 0;
  assert.equal(validate(value), true, 'cross-field authority and ordering are deliberately outside shape schema');
});

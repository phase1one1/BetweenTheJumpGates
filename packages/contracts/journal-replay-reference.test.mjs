// Test-only bounded projection model. It is not production replay, game simulation, or persistence.
import test from 'node:test';
import assert from 'node:assert/strict';

const checkpoint = () => ({ tick: 0, sim: 'sim.1', content: 'content.1', shipGeneration: 1, ammo: 2, lastSeq: {}, actionIds: [], firedActionIds: [], eventIds: [], externalIds: [] });
const shotTick = () => ({ tick: 1, sim: 'sim.1', content: 'content.1', shipGeneration: 1,
  inputs: [{ stream: 's1', sequence: 1, payload: { axes: [0, 0, -1], edgeId: 'action-1' } }],
  events: [{ id: 'event-1', kind: 'shot', actionId: 'action-1', ammoDebit: 1 }], external: [] });

function replayModel(start, batches, authoritativeShipGeneration) {
  // This small oracle fails closed; real ownership restoration needs an approved DB protocol.
  const state = structuredClone(start);
  if (state.shipGeneration !== authoritativeShipGeneration) throw Error('stale ownership');
  for (const batch of batches) {
    if (batch.tick !== state.tick + 1) throw Error('tick gap or duplicate');
    if (batch.sim !== state.sim || batch.content !== state.content) throw Error('version mismatch');
    if (batch.shipGeneration !== state.shipGeneration) throw Error('stale generation');
    for (const entry of batch.inputs) {
      if (!entry.payload || !Array.isArray(entry.payload.axes) || entry.payload.axes.length !== 3) throw Error('missing replay payload');
      if (entry.sequence !== (state.lastSeq[entry.stream] ?? 0) + 1) throw Error('sequence gap or duplicate');
      if (entry.payload.edgeId && state.actionIds.includes(entry.payload.edgeId)) throw Error('duplicate action');
      state.lastSeq[entry.stream] = entry.sequence;
      if (entry.payload.edgeId) state.actionIds.push(entry.payload.edgeId);
    }
    for (const event of batch.events) {
      if (state.eventIds.includes(event.id)) throw Error('duplicate event');
      if (event.kind !== 'shot' || !state.actionIds.includes(event.actionId) || state.firedActionIds.includes(event.actionId) || event.ammoDebit !== 1 || state.ammo < 1) throw Error('invalid event');
      state.ammo -= event.ammoDebit;
      state.firedActionIds.push(event.actionId);
      state.eventIds.push(event.id);
    }
    for (const event of batch.external) {
      if (event.appliedTick !== batch.tick || state.externalIds.includes(event.id)) throw Error('invalid external mapping');
      state.externalIds.push(event.id); // This does not mutate authoritative campaign balances.
    }
    state.tick = batch.tick;
  }
  return state;
}

test('reference projection replays committed input once from checkpoint', () => {
  const result = replayModel(checkpoint(), [shotTick()], 1);
  assert.equal(result.tick, 1); assert.equal(result.ammo, 1); assert.equal(result.lastSeq.s1, 1);
});

test('uncommitted tick is absent; duplicate tick and missing payload fail closed', () => {
  assert.equal(replayModel(checkpoint(), [], 1).ammo, 2);
  assert.throws(() => replayModel(checkpoint(), [shotTick(), shotTick()], 1), /tick gap or duplicate/);
  const missing = shotTick(); delete missing.inputs[0].payload;
  assert.throws(() => replayModel(checkpoint(), [missing], 1), /missing replay payload/);
});

test('stale authority, gap, and incompatible versions cannot replay', () => {
  assert.throws(() => replayModel(checkpoint(), [shotTick()], 2), /stale ownership/);
  const gap = shotTick(); gap.tick = 2;
  assert.throws(() => replayModel(checkpoint(), [gap], 1), /tick gap/);
  const changed = shotTick(); changed.content = 'content.2';
  assert.throws(() => replayModel(checkpoint(), [changed], 1), /version mismatch/);
});

test('a new stream cannot turn a committed action into a second shot', () => {
  const after = replayModel(checkpoint(), [shotTick()], 1);
  const duplicate = { tick: 2, sim: 'sim.1', content: 'content.1', shipGeneration: 1,
    inputs: [{ stream: 's2', sequence: 1, payload: { axes: [0, 0, 0], edgeId: 'action-1' } }], events: [], external: [] };
  assert.throws(() => replayModel(after, [duplicate], 1), /duplicate action/);
  const duplicateEvent = { ...duplicate, inputs: [], events: [{ id: 'event-2', kind: 'shot', actionId: 'action-1', ammoDebit: 1 }] };
  assert.throws(() => replayModel(after, [duplicateEvent], 1), /invalid event/);
});

test('external mapping retains its recorded tick and cannot apply twice', () => {
  const first = shotTick(); first.external = [{ id: 'op-1', appliedTick: 1 }];
  const after = replayModel(checkpoint(), [first], 1);
  const repeat = { tick: 2, sim: 'sim.1', content: 'content.1', shipGeneration: 1, inputs: [], events: [], external: [{ id: 'op-1', appliedTick: 2 }] };
  assert.throws(() => replayModel(after, [repeat], 1), /invalid external mapping/);
  first.external[0].appliedTick = 2;
  assert.throws(() => replayModel(checkpoint(), [first], 1), /invalid external mapping/);
});

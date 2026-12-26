import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { planMissionRewind } from './mission-rewind-plan.mjs';

const fixture = name => JSON.parse(readFileSync(new URL('../../packages/sim/fixtures/saves/' + name, import.meta.url)));
const lateEpisode = 'ch4-apotheosis';
const twilight = 'ch2-twilight';

function finishedStory() {
  const save = fixture('v7-2026-12-06-sanctuary-arrival-charge.json');
  const graph = save.missionGraph;
  const progress = [...graph.resolved, twilight, 'side-body', 'ch3-shadow-dancing', lateEpisode, 'side-proxima'];
  graph.year = 2262;
  graph.resolved = progress;
  graph.completed = [...progress];
  graph.runs[0].stage = 'success';
  graph.flags['ch2.sanctuaryTender'] = 'safe';
  graph.flags['ch4.colony'] = 'warned';
  graph.flags['side.body'] = true;
  return save;
}

test('rewind preserves the saved pilots, berths, receipts and earlier story while reopening 2.3', () => {
  const original = finishedStory();
  const snapshot = structuredClone(original);
  const { next, report } = planMissionRewind(original, '2.3');

  assert.deepEqual(original, snapshot);
  assert.equal(report.changed, true);
  assert.equal(report.missionId, twilight);
  assert.equal(report.giver, 'Mara Venn');
  assert.equal(report.year, 2259);
  assert.equal(report.eligibleSeats, 1);
  assert.equal(report.hereToAccept, 0, 'Pilot located away from the berth');
  assert.equal(report.readyToAccept, 1, 'Pilot can accept at the berth');
  assert.equal(report.acceptanceVerified, true);
  assert.equal(next.seats, original.seats);
  assert.equal(next.worlds, original.worlds);
  assert.equal(next.missionGraph.runs, original.missionGraph.runs);
  assert.deepEqual(next.missionGraph.resolved, ['ch2-coming-of-shadows', 'side-body']);
  assert.deepEqual(next.missionGraph.completed, next.missionGraph.resolved);
  assert.deepEqual(next.missionGraph.flags, { 'side.body': true });
  assert.deepEqual(next.missionGraph.campaignDispatches, []);
  assert.deepEqual(next.missionGraph.tracked, {});

  const retry = planMissionRewind(next, twilight);
  assert.equal(retry.report.changed, false);
  assert.equal(retry.next, next);
});

test('rewind within a year keeps the preceding campaign episode and the pilot’s full hold', () => {
  const save = finishedStory();
  const earlier = 'ch4-into-the-fire';
  save.missionGraph.year = 2261;
  save.missionGraph.resolved.push(earlier);
  save.missionGraph.flags['ch4.coriana'] = 'held';
  const rewind = planMissionRewind(save, '4.3');
  assert.ok(rewind.next.missionGraph.resolved.includes(earlier));
  assert.equal(rewind.next.missionGraph.flags['ch4.coriana'], 'held');
  assert.ok(!rewind.next.missionGraph.resolved.includes('side-proxima'));
  assert.ok(rewind.next.missionGraph.resolved.includes(lateEpisode));
  assert.equal(rewind.report.acceptanceVerified, true);

  const [seat] = Object.values(save.seats);
  seat.account.crates = 70;
  const full = planMissionRewind(save, twilight);
  assert.equal(full.report.readyToAccept, 0);
  assert.equal(full.report.acceptanceVerified, false);
  assert.match(full.report.blockers[0], /Cargo hold full/);
  assert.equal(Object.values(full.next.seats)[0].account.crates, 70);
});

test('rewinding to 5.1 keeps 2262, so it opens in a save with 5.0 and in one that never had it; 5.0 goes back to 2261', () => {
  for (const before of [[], ['ch5-cheap-seats']]) {
    const save = finishedStory();
    save.missionGraph.resolved.push('ch4-long-night', 'ch4-into-the-fire', 'ch4-darkness-light', 'ch4-endgame', ...before, 'ch5-tragedy');
    const { next, report } = planMissionRewind(save, '5.1');
    assert.equal(next.missionGraph.year, 2262);
    assert.ok(!next.missionGraph.resolved.includes('ch5-tragedy'));
    assert.equal(report.acceptanceVerified, true);
    assert.equal(planMissionRewind(save, '5.0').next.missionGraph.year, 2261);
  }
});

test('refuses an active operation, an unsupported episode and skipped prerequisites', () => {
  const active = fixture('v7-2026-12-06-sanctuary-arrival-charge.json');
  assert.throws(() => planMissionRewind(active, twilight), /active operation/);
  const save = finishedStory();
  assert.throws(() => planMissionRewind(save, 'side-body'), /live main campaign episode/);
  assert.throws(() => planMissionRewind(save, 'ch5-objects-at-rest'), /live main campaign episode/);
  assert.throws(() => planMissionRewind(save, '5.1'), /earlier episode must be resolved/);
  save.missionGraph.year = 2258;
  assert.throws(() => planMissionRewind(save, '2.3'), /target year is ahead/);
});

test('rewinding Chrysalis puts Morden’s consumed invitation back', () => {
  const save = finishedStory();
  save.missionGraph.resolved.push('ch1-firing-line', 'ch1-mind-war', 'ch1-chrysalis');
  Object.assign(save.missionGraph.flags, { 'ch1.mordenPending': false, 'ch1.mordenAnswer': 'want' });
  const { next, report } = planMissionRewind(save, '1.3');

  assert.equal(next.missionGraph.flags['ch1.mordenPending'], true);
  assert.ok(!Object.hasOwn(next.missionGraph.flags, 'ch1.mordenAnswer'));
  assert.deepEqual(report.restoredFlags, ['ch1.mordenPending']);
  assert.equal(report.acceptanceVerified, true);
});

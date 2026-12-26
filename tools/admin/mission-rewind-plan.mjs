import assert from 'node:assert/strict';
import { openMemoryPilotCampaign, saveFormatVersion } from '../../apps/server/sortie-save.mjs';
import { attachMissionRewardAdapter } from '../../apps/server/mission-reward-adapter.mjs';
import { missionDefinitions } from '../../content/missions/index.mjs';
import { authorizedLocation } from '../../packages/sim/location-access.mjs';
import { offerOf } from '../../packages/sim/mission-offers.mjs';
import { initializeMissionSystem, missionOrder, missionSystemView } from '../../packages/sim/mission-system.mjs';
import { createRegion, locate } from '../../packages/sim/regional.mjs';

const byId = new Map(missionDefinitions.map(definition => [definition.id, definition]));
const episodeNumber = definition => definition.title.match(/^(\d+\.\d+) · /)?.[1];
const campaign = missionDefinitions.filter(definition => definition.kind === 'campaign' && episodeNumber(definition));
const liveEpisodes = campaign.filter(definition => !definition.retired);

// The load migrations can restore replaced milestones from these older progress IDs.
const retiredMilestones = new Map([
  ['campaign-giants', 'ch4-into-the-fire'],
  ['campaign-witness', 'ch4-endgame'],
  ['campaign-peace', 'ch5-movements'],
]);

// Old progress can outlive its terminal run. These dispatches have known story milestones. Older saves were told of the war at the end of 1.3.
const dispatchMilestones = [
  ['centauri-narn-border', 'ch1-chrysalis'],
  ['centauri-narn-war', 'ch1-chrysalis'],
  ['centauri-narn-war', 'ch2-coming-of-shadows'],
  ['narn-occupation', 'ch2-twilight'],
  ['narn-liberation', 'ch3-shadow-dancing'],
];

const writtenFlags = definition => (definition?.resources?.writes ?? [])
  .filter(key => key.startsWith('flag:')).map(key => key.slice(5));

function stageAtOffer(pilot, from, world, berth) {
  if (from !== world) {
    from.pilots.delete(pilot.id);
    world.pilots.set(pilot.id, pilot);
  }
  Object.assign(pilot, { docked: true, portId: berth.id, x: berth.x, y: berth.y, z: berth.z, speed: 0 });
}

function verifyOffer(payload, definition) {
  const save = openMemoryPilotCampaign('mission-rewind-check', structuredClone(payload), () => {});
  try {
    const region = createRegion();
    save.restore(region);
    attachMissionRewardAdapter(region);
    initializeMissionSystem(region, missionDefinitions);
    save.migrateRegion(region, missionDefinitions);
    assert.equal(region.missionGraph.year, payload.missionGraph.year, 'Loading the save changed the target timeline.');
    assert.ok(!region.missionGraph.resolved.includes(definition.id), 'Loading the save marked the target resolved again.');

    const issuer = offerOf(definition);
    const destination = region.get(issuer.systemId);
    const berth = destination?.sites.find(site => site.id === issuer.portId && !site.destroyed);
    assert.ok(berth && !destination.dockingClosed, 'The target mission giver’s berth is closed or missing.');
    const seats = Object.entries(payload.seats ?? {});
    const blockers = [];
    const ready = [];
    let eligibleSeats = 0;
    let hereToAccept = 0;
    for (const [index, [seatKey, seat]] of seats.entries()) {
      const id = 'rewind-check-' + index;
      assert.ok(save.join(region, id, seatKey, seat.name, seat.loadoutId), 'Could not restore a saved pilot for the offer check.');
      const from = locate(region, id);
      const pilot = from?.pilots.get(id);
      assert.ok(pilot, 'Could not locate the restored pilot.');
      const view = missionSystemView(region, pilot, missionDefinitions);
      const offer = view.offers.find(row => row.id === definition.id);
      assert.ok(offer, 'The target episode is missing from the mission offers.');
      if (!offer.eligible) {
        blockers.push(offer.blockedReason);
        continue;
      }
      const otherEpisode = view.offers.find(row => row.id !== definition.id && row.eligible
        && liveEpisodes.some(entry => entry.id === row.id));
      assert.ok(!otherEpisode, 'More than one campaign episode is available. Review the campaign progress before rewinding.');
      eligibleSeats++;
      if (!authorizedLocation(pilot.account, destination.permit)) {
        blockers.push('A pilot lacks access to the mission giver’s system.');
        continue;
      }
      if (offer.actions.some(action => action.action === 'accept' && action.enabled)) hereToAccept++;
      stageAtOffer(pilot, from, destination, berth);
      const atBerth = missionSystemView(region, pilot, missionDefinitions).offers.find(row => row.id === definition.id);
      const action = atBerth.actions.find(row => row.action === 'accept');
      assert.ok(action, 'The target episode has no accept action.');
      if (action.enabled) ready.push({ pilot, offer: atBerth });
      else blockers.push(action.reason);
    }
    assert.ok(eligibleSeats > 0, seats.length ? 'The target episode is ineligible for every saved pilot.' : 'The world has no saved pilots to verify.');

    if (ready.length) {
      const [{ pilot, offer }] = ready;
      const order = { action: 'accept', missionId: definition.id, offerRevision: offer.offerRevision };
      if (offer.opening) order.opening = offer.opening.choice.id;
      assert.ok(missionOrder(region, pilot, order, missionDefinitions),
        region.missionGraph.notice || 'The game declined the target episode in the in-memory acceptance check.');
      const accepted = region.missionGraph.runs.at(-1);
      assert.equal(accepted.definitionId, definition.id);
      assert.equal(accepted.history[0]?.node, definition.start, 'The episode started at an unexpected node.');
    }
    return { portName: berth.name, seatsChecked: seats.length, eligibleSeats, hereToAccept, readyToAccept: ready.length,
      blockers, acceptanceVerified: ready.length > 0, firstScene: definition.nodes[definition.start].title };
  } finally {
    save.close();
  }
}

// Plan a story-only change. The caller owns the offline lock, backup, and write transaction.
export function planMissionRewind(payload, selector) {
  const matches = liveEpisodes.filter(definition => definition.id === selector || episodeNumber(definition) === selector);
  assert.equal(matches.length, 1, 'Choose the number or definition ID of a live main campaign episode.');
  const [target] = matches;
  const { by: giver, systemId, portId, zone } = offerOf(target);
  assert.equal(payload?.version, saveFormatVersion, 'The save format does not match this checkout.');
  const graph = payload.missionGraph;
  assert.ok(graph && Array.isArray(graph.runs) && Array.isArray(graph.resolved) && Array.isArray(graph.completed),
    'The save has no initialized mission graph.');
  assert.ok(!graph.runs.some(run => run.stage === 'active'), 'Finish or abandon the active operation before rewinding.');
  const { minYear, maxYear } = target.requirements;
  assert.ok(Number.isInteger(minYear) && Number.isInteger(graph.year) && graph.year >= minYear, 'The target year is ahead of the saved story.');
  // An episode open over two years keeps the later one: 5.1 follows 5.0, which turns the year, and a save without 5.0 opens it only in 2262.
  const year = Math.min(graph.year, maxYear ?? minYear);
  for (const id of target.requirements.resolved ?? []) {
    assert.ok(graph.resolved.includes(id), 'The earlier episode must be resolved first (' + id + ').');
  }
  for (const id of target.requirements.completed ?? []) {
    assert.ok(graph.completed.includes(id), 'The earlier episode must be completed first (' + id + ').');
  }

  const candidateIds = new Set(campaign.slice(campaign.indexOf(target)).map(definition => definition.id));
  for (const definition of missionDefinitions) {
    if (definition.kind === 'arc' && definition.chapter > target.chapter) candidateIds.add(definition.id);
  }
  for (const [retiredId, replacement] of retiredMilestones) {
    if (candidateIds.has(replacement)) candidateIds.add(retiredId);
  }
  const progress = new Set([...graph.resolved, ...graph.completed]);
  const removedProgress = [...progress].filter(id => candidateIds.has(id));
  assert.ok(graph.year === year || removedProgress.length, 'The save has no recorded progress to rewind to this episode.');
  const report = { changed: removedProgress.length > 0, missionId: target.id, title: target.title,
    previousYear: graph.year, year, giver, systemId, portId, ...(zone && { zone }),
    removedProgress, clearedFlags: [], restoredFlags: [], removedDispatches: [] };
  if (!report.changed) return { next: payload, report: { ...report, ...verifyOffer(payload, target) } };

  const removed = new Set(removedProgress);
  const retainedFlags = new Set();
  const possibleFlags = new Set();
  for (const id of progress) {
    const flags = removed.has(id) ? possibleFlags : retainedFlags;
    for (const flag of writtenFlags(byId.get(id))) flags.add(flag);
  }
  const rewoundRunIds = new Set();
  const removedDispatches = new Set();
  const retainedDispatches = new Set();
  for (const run of graph.runs) {
    if (!progress.has(run.definitionId)) continue;
    const rewind = removed.has(run.definitionId);
    const flags = rewind ? possibleFlags : retainedFlags;
    const dispatches = rewind ? removedDispatches : retainedDispatches;
    for (const flag of writtenFlags(run.definitionSnapshot)) flags.add(flag);
    for (const dispatch of run.dispatches ?? []) dispatches.add(dispatch.id);
    if (rewind) rewoundRunIds.add(run.id);
  }
  // The pre-rebuild 2.3 outcome is carried into the replacement mission's cruiser flag when a v7 save loads.
  if (removed.has('ch2-twilight')) possibleFlags.add('ch2.sanctuaryTender');
  for (const [dispatchId, missionId] of dispatchMilestones) {
    if (removed.has(missionId)) removedDispatches.add(dispatchId);
  }

  const flags = { ...graph.flags };
  report.clearedFlags = [...possibleFlags].filter(key => Object.hasOwn(flags, key) && !retainedFlags.has(key));
  for (const key of report.clearedFlags) delete flags[key];
  // In 1.3, answering Morden consumes the invitation earned in 1.2. A false value certifies
  // that the invitation was earned and consumed, even after the older run was pruned.
  if (removed.has('ch1-chrysalis') && retainedFlags.has('ch1.mordenPending') && flags['ch1.mordenPending'] === false) {
    flags['ch1.mordenPending'] = true;
    report.restoredFlags.push('ch1.mordenPending');
  }
  const tracked = Object.fromEntries(Object.entries(graph.tracked ?? {}).filter(([, id]) => !rewoundRunIds.has(id)));
  const nextGraph = { ...graph, flags, tracked, year, notice: '', revision: graph.revision + 1,
    worldRevision: graph.worldRevision + 1,
    resolved: graph.resolved.filter(id => !removed.has(id)), completed: graph.completed.filter(id => !removed.has(id)) };
  assert.ok(Number.isSafeInteger(nextGraph.revision) && Number.isSafeInteger(nextGraph.worldRevision),
    'The save has invalid mission revision counters.');
  if (graph.campaignDispatches) {
    nextGraph.campaignDispatches = graph.campaignDispatches.filter(dispatch => {
      if (!removedDispatches.has(dispatch.id) || retainedDispatches.has(dispatch.id)) return true;
      report.removedDispatches.push(dispatch.id);
      return false;
    });
  }
  const next = { ...payload, missionGraph: nextGraph };
  return { next, report: { ...report, ...verifyOffer(next, target) } };
}

// Staging host for objective-hud-edge.mjs (Linux Node in WSL). Stages 2.1, as runs begun before 2026-12-24 have it, at its convoy node through the real orders
// (accept, take the letter), puts the pilot in Epsilon, and lets the real sim run. Commands only move the pilot or stage a result the sim
// sweeps already prove: disable (the scout, as a fight would leave it) and clock (set the seconds left on the node's time limit).
import stored from '../../packages/sim/fixtures/geometry-stored-definition.json' with {type: 'json'};
import {serveStaging} from './lib/host.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {missionOrder,initializeMissionSystem} from '../../packages/sim/mission-system.mjs';
import {accountConsequences} from '../../packages/sim/consequences.mjs';
import {findMissionEntities} from '../../packages/sim/mission-scenarios.mjs';

const id = 'ch2-geometry';
const run = (h) => h.region.missionGraph?.runs?.find((entry) => entry.id && entry.stage === 'active');
await serveStaging({
  commands: {
    stage(cmd, h) {
      const pilot = h.pilotOf(), region = h.region, state = initializeMissionSystem(region, missionDefinitions);
      (accountConsequences(pilot.account).access.epsilon ??= []).push('red');
      state.year = 2259; state.resolved = missionDefinitions.filter((row) => row.id !== id).map((row) => row.id);
      h.place(pilot, 'epsilon', [0, 0, 0], {portId: 'station'});
      const order = (extra) => { const current = state.runs.at(-1); if (!missionOrder(region, pilot, {runId: current?.id, runRevision: current?.revision, ...extra}, missionDefinitions)) throw Error(String(region.missionGraph.notice)); };
      order({action: 'accept', missionId: id, offerRevision: state.worldRevision});
      const current = state.runs.at(-1); Object.assign(current, {definitionSnapshot: structuredClone(stored), definitionVersion: stored.version}); current.node = 'letter'; current.history = ['request', 'edda', 'letter'].map((node, at) => ({node, at}));
      order({action: 'choose', choiceId: 'takeLetter'});
      h.place(pilot, 'epsilon', cmd.position ?? [-150, 100, -250], {yaw: cmd.yaw ?? 0.35});
      return current.node;
    },
    disable(cmd, h) {
      const current = run(h);
      for (const ship of findMissionEntities(h.region, current, 'scout')) Object.assign(ship, {disabled: true, hull: Math.max(1, ship.maxHull * .08), shield: 0, boardingState: 'disabled'});
      return 'disabled';
    },
    clock(cmd, h) {
      const current = run(h), node = current.definitionSnapshot.nodes[current.node];
      current.clockStart = current.elapsed - (node.timeout - cmd.left);
      return current.clockStart;
    },
  },
  view: (h) => { const p = h.pilotOf(); return p && {x: Math.round(p.x), z: Math.round(p.z), docked: p.docked}; },
});

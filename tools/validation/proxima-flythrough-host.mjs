// Real 4.2 host. Seed campaign eligibility and the initial berth only.
import {serveStaging} from './lib/host.mjs';
import {equipPilot} from './ch45-flythrough-stage.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {prepare} from '../../packages/sim/mission-autoplay-support.mjs';
import {findMissionEntities} from '../../packages/sim/mission-scenarios.mjs';

const definition = missionDefinitions.find(mission => mission.id === 'side-proxima');

function view(host) {
  const pilot = host.pilotOf();
  const graph = host.region?.missionGraph;
  const run = graph?.runs.findLast(item => item.definitionId === definition.id);
  if (!pilot) return null;
  const groups = {};
  for (const [name, record] of Object.entries(run?.groups ?? {})) {
    groups[name] = {
      outcomes: record.outcomes,
      ships: findMissionEntities(host.region, run, name).map(ship => ({
        id: ship.id, name: ship.name, x: ship.x, y: ship.y, z: ship.z,
        vx: ship.vx, vy: ship.vy, vz: ship.vz, hull: ship.hull, maxHull: ship.maxHull,
        hostile: !!ship.missionHostile, destroyed: !!ship.destroyed, disabled: !!ship.disabled,
        departing: !!ship.missionVortex, departed: !!ship.missionDeparted, target: ship.npcTarget
      }))
    };
  }
  return {
    node: run?.node, stage: run?.stage, runId: run?.id, revision: run?.revision,
    notice: run?.notice || graph?.notice, groups, history: run?.history,
    events: Object.keys(run?.eventTimes ?? {}),
    flags: Object.fromEntries(Object.entries(graph?.flags ?? {}).filter(([name]) =>
      /proxima|marrow/i.test(name))),
    pilot: {system: host.worldOf(pilot)?.systemId, port: pilot.portId, loadout: pilot.loadoutId, hull: pilot.hull}
  };
}

await serveStaging({view, commands: {
  seed({loadout}, host) {
    const pilot = host.pilotOf();
    equipPilot(pilot, loadout);
    prepare(host.region, definition, pilot);
    const {systemId, portId} = definition.contact;
    host.place(pilot, systemId, [0, 0, 0], {portId});
    return 'Earlier campaign and the Babylon 5 berth are ready.';
  },
  report() { return 'report'; }
}});

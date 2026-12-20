// Staging host for crew-tier-edge.mjs (runs under Linux Node in WSL, started by startStagingHost).
// Args: <port> <staticRoot> <address> <controlDir>.
// Commands: ship {tier, hullId} (place the joined pilot in riftwatch and spawn one mission ship of that crew tier 700 m dead ahead through the
// real mission spawn effect; an earlier test ship is removed first).
import {serveStaging} from './lib/host.mjs';
import {applyMissionEffect} from '../../packages/sim/mission-scenarios.mjs';

let serial = 0;
await serveStaging({
  commands: {
    ship(cmd, h) {
      const pilot = h.pilotOf();
      h.place(pilot, 'riftwatch', [0, 0, 3000]);
      const world = h.worldOf(pilot);
      world.traffic = []; // only the test ship, so the nearest-target key picks it
      world.ambientTraffic = []; world.targets = [];
      const run = {id: 'tier-' + ++serial, groups: {}, receipts: [], members: []};
      applyMissionEffect(h.region, {flags: {}, year: 2260, completed: []}, run, {type: 'spawn', group: 'g', systemId: 'riftwatch', position: [0, 0, 3700],
        ships: [{hullId: cmd.hullId ?? 'salt-jackal', name: cmd.name ?? 'Test raider', role: 'attacker', tier: cmd.tier}], hostile: false}, 'r' + serial);
      return 'spawned ' + cmd.tier;
    },
  },
  view: (h) => { const p = h.pilotOf(); return p && {z: Math.round(p.z), hull: Math.round(p.hull)}; },
});

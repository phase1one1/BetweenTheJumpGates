// Staging host for vorlon-ships-edge.mjs (runs under the pinned Linux Node in WSL, started by startStagingHost).
// Real sim paths only: the purchase goes through serviceOrder at the real Vorlon Homeworld port, and the set-piece ships
// through the real mission spawn effect (applyMissionEffect) with the `invulnerable` flag.
import {serveStaging} from './lib/host.mjs';
import {serviceOrder} from '../../packages/sim/port-services.mjs';
import {applyMissionEffect} from '../../packages/sim/mission-scenarios.mjs';

let order = 1e6;
await serveStaging({
  commands: {
    buy(cmd, h) {
      const p = h.pilotOf(), world = h.region.get('vorlon_homeworld');
      if (!world) return 'no vorlon_homeworld in this region';
      p.account.patrons = {compact: 'vorlon'}; p.account.credits = 10000;
      h.place(p, 'vorlon_homeworld', [0, 0, 0], {portId: 'vorlon_homeworld-port'}); p.docked = true;
      serviceOrder(p, {id: ++order, action: 'buyFleetHull', hullId: 'vorlon-fighter'}, world);
      const bought = p.account.parkedShips?.find((s) => s.loadoutId === 'vorlon-fighter-envoy');
      if (bought) serviceOrder(p, {id: ++order, action: 'switchHull', shipId: bought.id}, world);
      return p.account.receipt;
    },
    show(cmd, h) {
      const p = h.pilotOf();
      h.place(p, 'riftwatch', [0, 0, 3000], {yaw: 0});
      p.docked = false;
      const run = {id: 'vorlon-showcase', groups: {}, receipts: [], members: []};
      const spawn = (group, position, ships) => applyMissionEffect(h.region, {flags: {}, year: 2261}, run,
        {type: 'spawn', group, systemId: 'riftwatch', position, ships, chance: 1}, group);
      spawn('transport', [60, 10, 3260], [{hullId: 'vorlon-transport', role: 'canon', invulnerable: true}]);
      spawn('escort', [-40, 25, 3160], [{hullId: 'vorlon-fighter', role: 'escort', count: 2, invulnerable: true}]);
      spawn('killer', [0, 400, 3000 + 9000], [{hullId: 'vorlon-planet-killer', role: 'canon', invulnerable: true}]);
      return 'shown';
    },
  },
  view: (h) => {
    const p = h.pilotOf(); if (!p) return null;
    const world = h.worldOf(p);
    return {hullId: p.hullId, systemId: world?.systemId, credits: p.account.credits, compact: p.account.patrons?.compact,
      vorlon: (world?.traffic ?? []).filter((s) => String(s.hullId).startsWith('vorlon')).map((s) => ({hullId: s.hullId, invulnerable: !!s.invulnerable}))};
  },
});

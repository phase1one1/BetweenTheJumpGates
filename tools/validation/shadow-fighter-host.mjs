// Staging host for shadow-fighter-edge.mjs (runs under the pinned Linux Node in WSL, started by startStagingHost).
// Real sim paths only: the pilot is docked at the real Z'ha'dum port with the Shadow compact, and the purchase and boarding go
// through serviceOrder, as the client's shipyard buttons do.
import {serveStaging} from './lib/host.mjs';
import {serviceOrder} from '../../packages/sim/port-services.mjs';

let order = 1e6;
await serveStaging({
  commands: {
    dock(cmd, h) {
      const p = h.pilotOf();
      p.account.patrons = {compact: 'shadow'}; p.account.credits = 10000;
      h.place(p, 'zhadum', [0, 0, 0], {portId: 'zhadum-port'}); p.docked = true;
      return 'docked';
    },
    buy(cmd, h) {
      const p = h.pilotOf(), world = h.region.get('zhadum');
      serviceOrder(p, {id: ++order, action: 'buyFleetHull', hullId: 'shadow-fighter'}, world);
      const bought = p.account.parkedShips?.find((s) => s.loadoutId === 'shadow-fighter-envoy');
      if (bought) serviceOrder(p, {id: ++order, action: 'switchHull', shipId: bought.id}, world);
      return p.account.receipt;
    },
    show() { return 'shown'; },
    launch(cmd, h) {
      const p = h.pilotOf();
      h.place(p, 'zhadum', [0, 0, 3000], {yaw: 0}); p.docked = false;
      return 'launched';
    },
  },
  view: (h) => {
    const p = h.pilotOf(); if (!p) return null;
    const world = h.worldOf(p);
    return {hullId: p.hullId, loadoutId: p.loadoutId, systemId: world?.systemId, docked: p.docked, credits: p.account.credits,
      compact: p.account.patrons?.compact, parked: (p.account.parkedShips ?? []).length};
  },
});

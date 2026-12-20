// Staging host for weapon-rules-edge.mjs (runs under Linux Node in WSL, started by startStagingHost).
// Args: <port> <staticRoot> <address> <controlDir>.
// Commands: fit {fit:'ranger-mixed'|'collimator'} (refit the joined pilot through a real addPilot record, place it in
// riftwatch facing a durable unarmoured target 800 m ahead), refill (capacitor and rounds back to full), drain {to}.
import {serveStaging} from './lib/host.mjs';
import {addPilot, createWorld} from '../../packages/sim/flight.mjs';
import {createDrone} from '../../packages/sim/flight-combat.mjs';
import {describeLoadout, replacementFit} from '../../packages/sim/flight-content.mjs';
import {rangerFitId} from '../../packages/sim/white-star.mjs';

const fits = {
  'ranger-mixed': () => replacementFit(describeLoadout(rangerFitId), 'railgun', 'dorsal-turret').id,
  collimator: () => 'meridian-courier~precisionEmitter~compactScreen',
};
let target;
await serveStaging({
  commands: {
    fit(cmd, h) {
      const pilot = h.pilotOf(), world = h.worldOf(pilot), id = fits[cmd.fit]();
      const scratch = createWorld(); addPilot(scratch, 't', 't', id);
      const fresh = scratch.pilots.get('t');
      const keep = new Set(['account', 'id', 'name', 'x', 'y', 'z', 'yaw', 'pitch', 'roll', 'vx', 'vy', 'vz', 'speed', 'docked', 'launchLane', 'seq', 'input', 'inputAge', 'interactPending']);
      for (const [key, value] of Object.entries(fresh)) if (!keep.has(key)) pilot[key] = value;
      pilot.secondaryChoice = {};
      h.place(pilot, 'riftwatch', [0, 0, 3000]);
      world.targets = world.targets.filter((t) => t.id !== 'rules-target');
      target = createDrone('rules-target', 'Rules target', 0, 0, 3800, 1e6, 14);
      Object.assign(target, {shield: 0, maxShield: 0, armor: 0, maxArmor: 0});
      world.targets.push(target);
      return id;
    },
    refill(cmd, h) { const p = h.pilotOf(); p.capacitor = 100; if (target) target.hull = target.maxHull; return 'full'; },
    drain(cmd, h) { h.pilotOf().capacitor = cmd.to ?? 0; return 'drained'; },
    where() { return 'where'; },
  },
  view: (h) => {
    const p = h.pilotOf();
    return p && {capacitor: Math.round(p.capacitor * 10) / 10, choice: p.secondaryChoice, loadoutId: p.loadoutId, targetDamage: target ? Math.round((target.maxHull - target.hull) * 10) / 10 : null};
  },
});

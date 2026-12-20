// Staging host for the weapons HUD screenshots (runs under Linux Node in WSL, started by startStagingHost).
// Args: <port> <staticRoot> <address> <controlDir>.
// Commands: fit {hull,steps:[[outfit,mount],...]} (refit the joined pilot through real replacementFit steps and a real addPilot record, place it in
// riftwatch facing a durable target), choose {type} (sets the active secondary type like the . key), refill.
import {serveStaging} from './lib/host.mjs';
import {addPilot, createWorld} from '../../packages/sim/flight.mjs';
import {createDrone} from '../../packages/sim/flight-combat.mjs';
import {describeLoadout, replacementFit} from '../../packages/sim/flight-content.mjs';

let target;
await serveStaging({
  commands: {
    fit(cmd, h) {
      const pilot = h.pilotOf(), world = h.worldOf(pilot);
      let fit = describeLoadout(cmd.hull);
      for (const [outfit, mount] of cmd.steps) fit = replacementFit(fit, outfit, mount);
      const id = fit.id;
      const scratch = createWorld(); addPilot(scratch, 't', 't', id);
      const fresh = scratch.pilots.get('t');
      const keep = new Set(['account', 'id', 'name', 'x', 'y', 'z', 'yaw', 'pitch', 'roll', 'vx', 'vy', 'vz', 'speed', 'docked', 'launchLane', 'seq', 'input', 'inputAge', 'interactPending']);
      for (const [key, value] of Object.entries(fresh)) if (!keep.has(key)) pilot[key] = value;
      pilot.secondaryChoice = {};
      pilot.uniqueTraits = {};
      h.place(pilot, 'riftwatch', [0, 0, 3000]);
      world.targets = world.targets.filter((t) => t.id !== 'fx-target');
      world.shots.length = 0;
      target = createDrone('fx-target', 'Fx target', 0, 0, 3000 + (cmd.distance ?? 900), 1e6, 14);
      Object.assign(target, {shield: 1e6, maxShield: 1e6, armor: 0, maxArmor: 0});
      world.targets.push(target);
      return id;
    },
    choose(cmd, h) { const p = h.pilotOf(); p.secondaryChoice = {[p.loadoutId]: cmd.type}; return 'chosen'; },
    refill(cmd, h) { const p = h.pilotOf(); p.capacitor = 100; p.ammo = p.maxAmmo; p.shield = p.maxShield; if (target) { target.hull = target.maxHull; target.shield = target.maxShield; } return 'full'; },
    where() { return 'where'; },
  },
  view: (h) => { const p = h.pilotOf(); return p && {loadoutId: p.loadoutId, mountAmmo: p.mountAmmo, traits: p.traitStatus}; },
});

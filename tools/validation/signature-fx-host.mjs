// Staging host for signature-fx-edge.mjs (runs under Linux Node in WSL, started by startStagingHost).
// Args: <port> <staticRoot> <address> <controlDir>.
// Commands: fit {hull,mount,outfit,secondaryId} (refit the joined pilot through a real addPilot record with one weapon Unique in a mount, place it
// in riftwatch facing a durable target 900 m ahead), missile (a lane missile launched at the pilot from 1.1 km ahead, for point defence),
// refill (capacitor, rounds and target health back to full).
import {serveStaging} from './lib/host.mjs';
import {addPilot, createWorld} from '../../packages/sim/flight.mjs';
import {createDrone, launchLaneMissile} from '../../packages/sim/flight-combat.mjs';
import {describeLoadout, replacementFit} from '../../packages/sim/flight-content.mjs';

let target;
await serveStaging({
  commands: {
    fit(cmd, h) {
      const pilot = h.pilotOf(), world = h.worldOf(pilot);
      const fit = replacementFit(describeLoadout(cmd.hull), cmd.outfit, cmd.mount), id = fit.id;
      const scratch = createWorld(); addPilot(scratch, 't', 't', id);
      const fresh = scratch.pilots.get('t');
      const keep = new Set(['account', 'id', 'name', 'x', 'y', 'z', 'yaw', 'pitch', 'roll', 'vx', 'vy', 'vz', 'speed', 'docked', 'launchLane', 'seq', 'input', 'inputAge', 'interactPending']);
      for (const [key, value] of Object.entries(fresh)) if (!keep.has(key)) pilot[key] = value;
      pilot.secondaryChoice = cmd.secondaryId ? {[id]: cmd.secondaryId} : {};
      pilot.uniqueTraits = {};
      h.place(pilot, 'riftwatch', [0, 0, 3000]);
      world.targets = world.targets.filter((t) => t.id !== 'fx-target');
      world.shots.length = 0;
      target = createDrone('fx-target', 'Fx target', 0, 0, 3000 + (cmd.distance ?? 900), 1e6, 14);
      Object.assign(target, {shield: 1e6, maxShield: 1e6, armor: 0, maxArmor: 0});
      world.targets.push(target);
      return id;
    },
    missile(cmd, h) {
      const pilot = h.pilotOf(), world = h.worldOf(pilot);
      return launchLaneMissile(world, {id: 'fx-raider', x: pilot.x, y: pilot.y, z: pilot.z + 1100}, pilot) ? 'launched' : 'refused';
    },
    refill(cmd, h) { const p = h.pilotOf(); p.capacitor = 100; p.ammo = p.maxAmmo; p.shield = p.maxShield; if (target) { target.hull = target.maxHull; target.shield = target.maxShield; } return 'full'; },
    where() { return 'where'; },
  },
  view: (h) => {
    const p = h.pilotOf();
    return p && {capacitor: Math.round(p.capacitor * 10) / 10, loadoutId: p.loadoutId, ammo: p.ammo, shield: Math.round(p.shield), traits: p.traitStatus};
  },
});

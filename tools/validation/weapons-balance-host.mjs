// Staging host for weapons-balance-edge.mjs (runs under Linux Node in WSL, started by startStagingHost).
// Args: <port> <staticRoot> <address> <controlDir>.
// Commands: stage {outfit, distance}: the joined pilot docks, buys the outfit through the real port service (and Cordon rounds for the
//   minigun), launches at the Epsilon test spot facing +z, and one stationary, very tough drone appears `distance` metres ahead.
//   where: reports the drone's shield and the pilot's capacitor and ammunition (the view below is returned with every answer).
// Only the starting state is staged; every shot, hit, cooldown and drain comes from the real flight simulation.
import {serveStaging} from './lib/host.mjs';
import {createDrone} from '../../packages/sim/flight-combat.mjs';
import {serviceOrder} from '../../packages/sim/port-services.mjs';
const BIG = 1e6;
await serveStaging({
  commands: {
    stage(cmd, h) {
      const pilot = h.pilotOf();
      const port = h.region.get('epsilon').sites.find((site) => site.kind === 'port');
      h.place(pilot, 'epsilon', [port.x, port.y, port.z], {portId: port.id});
      const world = h.worldOf(pilot);
      pilot.account.credits = 5000;
      const next = () => (pilot.account.lastOrder ?? 0) + 1;
      const bought = serviceOrder(pilot, {id: next(), action: 'buyOutfit', outfitId: cmd.outfit}, world);
      if (cmd.outfit === 'defenseMinigun') serviceOrder(pilot, {id: next(), action: 'rearm', quantity: 240}, world);
      h.place(pilot, 'epsilon', [4500, 0, 4500]);
      Object.assign(pilot, {capacitor: 100,shield: pilot.maxShield});
      const drone = createDrone('target', 'Target', 4500, 0, 4500 + cmd.distance, 200, 40);
      Object.assign(drone, {shield: BIG, maxShield: BIG, hull: BIG, maxHull: BIG, armor: 0, maxArmor: 0, responseDelay: 1e9, vx: 0, vy: 0, vz: 0});
      world.targets = [drone];
      return JSON.stringify({bought: bought ?? 'no result', outfit: cmd.outfit, distance: cmd.distance, loadout: pilot.loadoutId, credits: pilot.account.credits, port: pilot.portId});
    },
    where() { return 'where'; },
  },
  view: (h) => {
    const pilot = h.pilotOf(), world = pilot && h.worldOf(pilot), drone = world?.targets.find((t) => t.id === 'target');
    return pilot && {shieldLoss: drone ? Math.round((BIG - drone.shield) * 100) / 100 : null, capacitor: Math.round(pilot.capacitor * 10) / 10,
      ammo: pilot.ammo, x: Math.round(pilot.x), z: Math.round(pilot.z), docked: pilot.docked, systemTick: world.tick,
      pd: (pilot.pointDefenseStatus ?? []).map((s) => ({weapon: s.weaponId, state: s.state, target: s.targetId}))};
  },
});

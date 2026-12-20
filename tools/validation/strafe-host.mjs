// Staging host for strafe-edge.mjs (runs under Linux Node in WSL, started by startStagingHost).
// Args: <port> <staticRoot> <address> <controlDir>.
// Commands: stage (place the joined pilot in riftwatch with one hostile Starfury on its tail, as a raider that has the pilot as aggressor).
// The view reports the fighter's range, strafing phase and pass count so the browser check can take its picture mid-run.
import {serveStaging} from './lib/host.mjs';
import {fleetFits} from '../../packages/sim/faction-fleet.mjs';

const hostile = (world) => world.traffic.find((ship) => ship.id === 'strafer');
await serveStaging({
  commands: {
    probe() { return 'ok'; },
    stage(cmd, h) {
      const pilot = h.pilotOf();
      h.place(pilot, 'riftwatch', [0, 0, 3000]);
      const world = h.worldOf(pilot), fit = fleetFits.starfury;
      world.traffic = world.traffic.filter((ship) => ship.id !== 'strafer');
      world.traffic.push({id: 'strafer', name: 'Raider Starfury', kind: 'raider', hullId: 'starfury', faction: 'outlaw', legalRole: 'pirate',
        x: 700, y: 40, z: 3700, yaw: 0, pitch: 0, roll: 0, vx: 0, vy: 0, vz: 0, speed: 0,
        hull: fit.hull, maxHull: fit.hull, armor: fit.armor, maxArmor: fit.armor, shield: fit.shield, maxShield: fit.shield,
        aggressor: pilot.id, alertSeconds: 3600, responseDelay: 1, boardable: false, status: 'Strafing run'});
      return 'staged';
    },
  },
  view: (h) => {
    const p = h.pilotOf(), s = p && hostile(h.worldOf(p));
    return s && {range: Math.round(Math.hypot(s.x - p.x, s.y - p.y, s.z - p.z)), phase: s.strafe?.phase, passes: s.strafe?.passes, hull: Math.round(p.hull)};
  },
});

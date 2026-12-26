// Staging host for capital-parts-edge.mjs (runs under Linux Node in WSL, started by startStagingHost).
// Args: <port> <staticRoot> <address> <controlDir>.
// Commands: ship {hullId, yaw} (one hostile capital ship through the real spawn effect, holding fire, shields down, 700 m ahead of the pilot);
// shoot {part, rounds} (real rounds of the pilot's own, launched at that part from close by).
import {serveStaging} from './lib/host.mjs';
import {applyMissionEffect} from '../../packages/sim/mission-scenarios.mjs';
import {launchInheriting} from '../../packages/sim/flight-combat.mjs';
import {hullParts, partSpot, spotPoint} from '../../packages/sim/capital-parts.mjs';
import {weapons} from '../../packages/sim/flight-content.mjs';

let serial = 0;
const shipOf = (h) => h.worldOf(h.pilotOf()).traffic.find((t) => t.missionEntity);
await serveStaging({
  commands: {
    ship(cmd, h) {
      const pilot = h.pilotOf();
      h.place(pilot, 'riftwatch', [0, 0, 3000]);
      const world = h.worldOf(pilot);
      world.traffic = []; world.ambientTraffic = []; world.targets = [];
      const run = {id: 'parts-' + ++serial, groups: {}, receipts: [], members: []};
      applyMissionEffect(h.region, {flags: {}, year: 2260, completed: []}, run, {type: 'spawn', group: 'g', systemId: 'riftwatch', position: [35, 0, 3700],
        ships: [{hullId: cmd.hullId, name: cmd.name, role: 'attacker'}], hostile: true, hold: true, anchored: true}, 'r' + serial);
      Object.assign(shipOf(h), {shield: 0, yaw: cmd.yaw, missionHoldFire: true});
      return 'spawned';
    },
    shoot(cmd, h) {
      const pilot = h.pilotOf(), world = h.worldOf(pilot), ship = shipOf(h), gun = weapons[cmd.weapon ?? 'rapier'];
      const spot = partSpot(ship, cmd.part, pilot), at = spotPoint(ship, spot);
      if (!hullParts(ship.hullId) || !spot) return 'no such part';
      const d = Math.hypot(at.x - pilot.x, at.y - pilot.y, at.z - pilot.z), k = 1 - 150 / d;
      const from = {x: pilot.x + (at.x - pilot.x) * k, y: pilot.y + (at.y - pilot.y) * k, z: pilot.z + (at.z - pilot.z) * k};
      const axis = {x: (at.x - pilot.x) / d, y: (at.y - pilot.y) / d, z: (at.z - pilot.z) / d};
      for (let i = 0; i < (cmd.rounds ?? 1); i++) Object.assign(launchInheriting(world, from, axis, cmd.weapon ?? 'rapier', pilot.id, gun.speed, gun.range, {vx: 0, vy: 0, vz: 0}),
        {ownerGeneration: pilot.account.shipGeneration || 0});
      return 'fired';
    },
  },
  view: (h) => { const p = h.pilotOf(), t = p && shipOf(h); return t && {wear: t.partWear, hull: t.hull, armor: t.armor, input: p.input.targetPart}; },
});

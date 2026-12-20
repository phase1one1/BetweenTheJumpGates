// Staging host for npc-groups-edge.mjs (runs under Linux Node in WSL, started by startStagingHost).
// Args: <port> <staticRoot> <address> <controlDir>.
// Commands: vorchan {z} (place the joined pilot in riftwatch and spawn one hostile Vorchan through the real mission spawn effect, z metres ahead),
// pd (spawn a still Artemis 900 m ahead and launch a player missile locked on it from 1700 m out; the point defence does the rest).
import {serveStaging} from './lib/host.mjs';
import {applyMissionEffect} from '../../packages/sim/mission-scenarios.mjs';

let serial = 0;
function spawn(h, hullId, z, hostile) {
  const pilot = h.pilotOf();
  h.place(pilot, 'riftwatch', [0, 0, 3000]);
  const world = h.worldOf(pilot);
  world.traffic = []; world.ambientTraffic = []; world.targets = []; world.shots.length = 0;
  const run = {id: 'grp-' + ++serial, groups: {}, receipts: [], members: []};
  applyMissionEffect(h.region, {flags: {}, year: 2260, completed: []}, run, {type: 'spawn', group: 'g', systemId: 'riftwatch', position: [0, 0, 3000 + z],
    ships: [{hullId, name: 'Test ' + hullId, role: 'attacker', tier: 'standard'}], hostile}, 'r' + serial);
  // Face the new ship (sim forward is (sin yaw, cos yaw)).
  const ship = [...world.traffic, ...world.raiders, ...world.targets].find((s) => s.hullId === hullId);
  if (ship) h.place(pilot, 'riftwatch', [0, 0, 3000], {yaw: Math.atan2(ship.x - pilot.x, ship.z - pilot.z)});
  return world;
}
await serveStaging({
  commands: {
    where() { return 'where'; },
    vorchan(cmd, h) {
      const world = spawn(h, 'vorchan', cmd.z ?? 1800, true), pilot = h.pilotOf();
      // As a provoked raider: set on the pilot and alert; the ordinary NPC pilot AI does the rest (same as tools/balance/lib/duel.mjs).
      for (const s of [...world.traffic, ...world.raiders, ...world.targets]) if (s.hullId === 'vorchan') { s.aggressor = pilot.id; s.alertSeconds = 3600; }
      return 'spawned vorchan';
    },
    pd(cmd, h) {
      const world = spawn(h, 'artemis', 900, false);
      const pilot = h.pilotOf();
      const ship = [...world.traffic, ...world.raiders, ...world.targets].find((s) => s.hullId === 'artemis');
      world.shots.push({id: ++world.serial, ownerId: pilot.id, weaponId: 'dagkarMissile', primitive: 'guided_projectile', kind: 'missile',
        x: ship.x, y: ship.y + 40, z: ship.z - 800, yaw: 0, pitch: 0, direction: {x: 0, y: 0, z: 1}, speed: 500, launchSpeed: 500, range: 3000, traveled: 0,
        life: 0, lockId: ship.id, impact: false, birthTick: world.tick});
      return 'missile launched at ' + ship.id;
    },
  },
  view: (h) => {
    const p = h.pilotOf(); if (!p) return null;
    const w = h.worldOf(p), v = [...w.traffic, ...w.raiders, ...w.targets].find((s) => s.hullId === 'vorchan');
    return {z: Math.round(p.z), hull: Math.round(p.hull), shield: Math.round(p.shield), vorchan: v && {dx: Math.round(v.x - p.x), dz: Math.round(v.z - p.z), shots: w.shots.length}};
  },
});

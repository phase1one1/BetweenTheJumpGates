// Staging host for ward-card-edge.mjs (Linux Node in WSL, started by startStagingHost). Args: <port> <staticRoot> <address> <controlDir>.
//   ward {state}  one friendly mission ward 700 m ahead of the pilot with the given wardState (the field the real sim writes each tick)
import {serveStaging} from './lib/host.mjs';

let ward = null, pos = null;
setInterval(() => { if (ward) { ward.x = pos.x; ward.y = pos.y; ward.z = pos.z; ward.vx = ward.vy = ward.vz = 0; ward.speed = 0; } }, 30).unref?.();
await serveStaging({
  commands: {
    // ship {hullId, yaw, pitch, roll, captainTier, championKey}: restyle the staged contact (an ordinary traffic ship, no ward state)
    ship(cmd, h) {
      const pilot = h.pilotOf();
      h.place(pilot, 'riftwatch', [0, 0, 3000], {yaw: 0});
      const world = h.worldOf(pilot);
      if (!ward) { world.traffic = []; world.ambientTraffic = []; world.raiders = []; }
      if (!ward) {
        pos = {x: pilot.x, y: pilot.y, z: pilot.z + 700};
        ward = {id: 'ward-card-1', name: 'Test contact', kind: 'freighter', missionEntity: true, ...pos, vx: 0, vy: 0, vz: 0, speed: 0, roll: 0,
          hull: 6000, maxHull: 6000, armor: 30, maxArmor: 30, shield: 40, maxShield: 40, from: {...pos}, to: {...pos}, progress: 0, responseDelay: 0,
          motivation: 'Staged', status: 'Holding', boardable: false, legalRole: 'civilian', faction: 'civilian', stock: 2, cargoStock: 2, creditStock: 0};
        world.traffic.push(ward);
      }
      Object.assign(ward, {hullId: cmd.hullId ?? 'starfury', yaw: cmd.yaw ?? 0, pitch: cmd.pitch ?? 0, roll: cmd.roll ?? 0, missionWardState: undefined, captainTier: cmd.captainTier, championKey: cmd.championKey});
      return {ok: true};
    },
    ward(cmd, h) {
      const pilot = h.pilotOf();
      h.place(pilot, 'riftwatch', [0, 0, 3000], {yaw: 0});
      const world = h.worldOf(pilot);
      if (!ward) {
        pos = {x: pilot.x, y: pilot.y, z: pilot.z + 700};
        ward = {id: 'ward-card-1', name: 'Relief transport', kind: 'freighter', hullId: 'cargo', ...pos, yaw: Math.PI, pitch: 0, roll: 0, vx: 0, vy: 0, vz: 0, speed: 0,
          hull: 6000, maxHull: 6000, armor: 30, maxArmor: 30, shield: 40, maxShield: 40, from: {...pos}, to: {...pos}, progress: 0, responseDelay: 0,
          motivation: 'Escort', status: 'Mission convoy under way', boardable: false, legalRole: 'civilian', faction: 'civilian', stock: 2, cargoStock: 2, creditStock: 0,
          missionEntity: true, missionRole: 'protect'};
        world.traffic = []; world.ambientTraffic = []; world.raiders = [];
        world.traffic.push(ward);
      }
      ward.missionWardState = cmd.state;
      return {state: ward.missionWardState};
    },
  },
  view: (h) => { const p = h.pilotOf(); return p && {z: Math.round(p.z)}; },
});

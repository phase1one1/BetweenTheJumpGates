// Staging host for planet-site-edge.mjs (runs under Linux Node in WSL, started by startStagingHost).
// Command "stage": {system, siteId, pos:[east,up,north], look:[east,up,north]} places the pilot in that system at a point in the
// landing site's ground frame, facing the look point. Real sim only; it sets the pilot's starting state, nothing else.
import {setDistrict} from '../../packages/sim/ground-districts.mjs';
import {buildingSpawns, raiseBuilding} from '../../packages/sim/ground-building.mjs';
import {fleetFits} from '../../packages/sim/faction-fleet.mjs';
import {serveStaging} from './lib/host.mjs';
import {kiloGroundFrame} from '../../packages/sim/kilo-site.mjs';

await serveStaging({
  commands: {
    // {flag, value}: sets a campaign flag, for the looks in content/systems/ground-looks.json.
    flag(cmd, h) { (h.region.missionGraph.flags ??= {})[cmd.flag] = cmd.value; return 'set'; },
    // {portId, works: {districtId: state}}: what the campaign has recorded for a site's districts (packages/sim/ground-districts.mjs).
    districts(cmd, h) { for (const [id, state] of Object.entries(cmd.works)) setDistrict(h.region.missionGraph, cmd.portId, id, state); return 'set'; },
    // {system, portId, cargo: {goodId: count}, credits}: docks the pilot with these goods aboard.
    dock(cmd, h) {
      const p = h.pilotOf(), site = h.region.get(cmd.system).sites.find((s) => s.id === cmd.portId);
      h.place(p, cmd.system, [site.x, site.y, site.z], {portId: cmd.portId});
      Object.assign(p.account, {commodityCargo: {...cmd.cargo}, credits: cmd.credits ?? 5000}); return 'docked';
    },
    // {portId, rows}: puts mission buildings on the site to look at (packages/sim/ground-building.mjs).
    buildings(cmd, h) {
      for (const [n, spawn] of buildingSpawns('look', cmd.portId, cmd.rows).entries()) {
        const [spec] = spawn.ships, fit = fleetFits[spec.hullId], ship = {id: 'look-' + spec.hullId + n, kind: 'freighter', hullId: spec.hullId, name: spec.name, faction: 'civilian', hull: fit.hull, maxHull: fit.hull, armor: 0, maxArmor: 0, shield: 0, maxShield: 0, missionEntity: true, missionRun: 'look', missionGroup: 'look'};
        raiseBuilding(ship, spawn.position, spec); h.region.get(spawn.systemId).traffic.push(ship);
      }
      return 'built';
    },
    stage(cmd, h) {
      const world = h.region.get(cmd.system), site = world.sites.find((s) => s.id === cmd.siteId);
      if (!site) return 'no such site';
      const f = kiloGroundFrame(site), sy = Math.sin(f.yaw), cy = Math.cos(f.yaw), sp = Math.sin(f.pitch), cp = Math.cos(f.pitch);
      const east = [cy, 0, -sy], up = [-sy * sp, cp, -cy * sp], north = [sy * cp, sp, cy * cp];
      const point = ([x, y, z]) => [f.x, f.y, f.z].map((a, i) => a + x * east[i] + y * up[i] + z * north[i]);
      const [px, py, pz] = point(cmd.pos), [ax, ay, az] = point(cmd.look);
      const dx = ax - px, dy = ay - py, dz = az - pz;
      const yaw = Math.atan2(dx, dz), pitch = Math.atan2(dy, Math.hypot(dx, dz));
      const right = [Math.cos(yaw), 0, -Math.sin(yaw)], sky = [-Math.sin(yaw) * Math.sin(pitch), Math.cos(pitch), -Math.cos(yaw) * Math.sin(pitch)];
      const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
      const p = h.pilotOf();
      h.place(p, cmd.system, [px, py, pz], {yaw});
      Object.assign(p, {pitch, roll: Math.atan2(dot(up, right), dot(up, sky))});
      return 'staged';
    },
  },
  view: (h) => { const p = h.pilotOf(); return p && {x: Math.round(p.x), y: Math.round(p.y), z: Math.round(p.z)}; },
});

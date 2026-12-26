// Staging host for hull-lights-edge.mjs (Linux Node in WSL). Commands:
//   one {hull,dist,back,fighter:[x,y,z]}  one still ship ahead (back:true looks back at its unlit flank), a Starfury beside it
//   gate {hull}                           the ship held half way through the jumpgate mouth, seen from the side
//   hyper                                 the pilot staged at the gate on a course, so it enters hyperspace
import {serveStaging} from './lib/host.mjs';
import {fleetFits} from '../../packages/sim/faction-fleet.mjs';
import {plotCourse} from '../../packages/sim/regional.mjs';
import {placeAtSlot} from '../../packages/sim/gate-test-support.mjs';
import {gateDir, gatePoint} from '../../packages/sim/gate-frame.mjs';
import {gateClipZ} from '../../packages/sim/jump-timing.mjs';

const SYSTEM = 'kar_desh_belt', HEIGHT = 2000;
const keep = []; let serial = 0;
setInterval(() => { for (const k of keep) Object.assign(k.ship, k.pose, {vx: 0, vy: 0, vz: 0, speed: 0}); }, 30).unref?.();
function spawn(world, hullId, x, y, z, yaw, extra = {}) {
  const fit = fleetFits[hullId] ?? {hull: 120, armor: 30, shield: 40, name: hullId};
  const ship = {id: 'lights-' + (++serial), name: fit.name ?? hullId, kind: 'escort', hullId, x, y, z, yaw, pitch: 0, roll: 0, vx: 0, vy: 0, vz: 0, speed: 0,
    hull: fit.hull * 50, maxHull: fit.hull * 50, armor: fit.armor, maxArmor: fit.armor, shield: fit.shield, maxShield: fit.shield,
    from: {x, y, z}, to: {x, y, z}, progress: 0, arrivalStatus: 'Holding', responseDelay: 0, alertSeconds: 3600, motivation: 'Light check', status: 'Holding', boardable: false,
    legalRole: 'civilian', faction: 'civilian', stock: 2, cargoStock: 2, creditStock: 0, ...extra};
  world.traffic.push(ship); keep.push({ship, pose: {x, y, z, yaw, pitch: 0, ...extra}});
  return ship;
}
function clear(world) { world.traffic = []; world.ambientTraffic = []; world.raiders = []; keep.length = 0; }

await serveStaging({
  commands: {
    one(cmd, h) {
      const pilot = h.pilotOf(), at = [0, HEIGHT, 0], dir = cmd.back ? -1 : 1;
      h.place(pilot, SYSTEM, at, {yaw: cmd.back ? Math.PI : 0});
      pilot.hull = pilot.maxHull = 1e7; pilot.shield = pilot.maxShield = 1e7;
      const world = h.worldOf(pilot); clear(world);
      spawn(world, cmd.hull, 0, HEIGHT, dir * cmd.dist, cmd.yaw ?? 1.15);
      if (cmd.fighter) spawn(world, 'starfury', dir * cmd.fighter[0], HEIGHT + cmd.fighter[1], dir * cmd.fighter[2], cmd.yaw ?? 1.15);
      return world.traffic.length;
    },
    gate(cmd, h) {
      const pilot = h.pilotOf(), world = h.region.get('epsilon'), gate = world.sites.find((s) => s.kind === 'gate');
      const mouth = gatePoint(gate, 0, 0, gateClipZ), forward = gateDir(gate, 0, 0, 1), side = gateDir(gate, 1, 0, 0), dist = cmd.dist ?? 420;
      h.place(pilot, 'epsilon', [mouth.x + side.x * dist, mouth.y + 60, mouth.z + side.z * dist], {yaw: Math.atan2(-side.x, -side.z)});
      pilot.pitch = -Math.atan2(60, dist);
      clear(world);
      spawn(world, cmd.hull ?? 'hyperion', mouth.x, mouth.y, mouth.z, Math.atan2(forward.x, forward.z), {id: 'evacuation-transport', missionGateIncoming: {phase: 'emerge', elapsed: 1}});
      return 'held';
    },
    hyper(cmd, h) {
      const pilot = h.pilotOf(); clear(h.worldOf(pilot));
      h.place(pilot, 'epsilon', [0, 0, 0]);
      const world = h.worldOf(pilot);
      if (!plotCourse(world, pilot.id, {destination: 'minbar'})) return 'no course';
      placeAtSlot(world, pilot); pilot.gateStage.staged = true;
      return 'entering';
    },
    report() { return 'ok'; },
  },
  view: (h) => { const p = h.pilotOf(); return p && {x: Math.round(p.x), y: Math.round(p.y), z: Math.round(p.z), hyper: !!p.hyper}; },
});

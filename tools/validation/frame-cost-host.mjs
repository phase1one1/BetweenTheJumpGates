// Staging host for render-bench-edge.mjs (runs under the pinned Linux Node in WSL, started by startStagingHost).
// Args: <port> <staticRoot> <address> <controlDir>. Commands stage a heavy fight in the real sim and place the joined pilot:
//   fight   {n}     ~26 ships of mixed classes at 0.3-15 km, frozen in place (positions re-pinned every 30 ms), hostile ones fire at the padded pilot
//   wing    {}      six more fighters appear 600-900 m ahead (spawn hitch)
//   clear   {}      remove every staged ship
//   view    {dist}  move the pilot back along the line so the far ring is further/nearer (unused by default)
import {serveStaging} from './lib/host.mjs';
import {fleetFits} from '../../packages/sim/faction-fleet.mjs';
import {destroyShip} from '../../packages/sim/ship-destruction.mjs';

import {writeFileSync} from 'node:fs';
import {plotCourse} from '../../packages/sim/regional.mjs';
import {placeAtSlot} from '../../packages/sim/gate-test-support.mjs';
const crash = (e) => { try { writeFileSync(process.argv[5] + '/crash.txt', String(e?.stack ?? e)); } catch { /* ignore */ } };
process.on('uncaughtException', (e) => { crash(e); });
process.on('unhandledRejection', (e) => { crash(e); });
const keep = [];
let serial = 0;
const SYSTEM = 'riftwatch', ORIGIN = [0, 0, 3000];
const pin = setInterval(() => { for (const k of keep) { const s = k.ship; s.x = k.x; s.y = k.y; s.z = k.z; s.vx = s.vy = s.vz = 0; s.speed = 0; s.yaw = k.yaw; s.pitch = k.pitch; } }, 30);
pin.unref?.();

// [hullId, role, distance m]; roles: raider (hostile, fires), escort (friendly armed), freighter (unarmed traffic)
const plan = [
  ['starfury', 'raider', 300], ['nial', 'raider', 450], ['frazi', 'raider', 600], ['sentri', 'raider', 700], ['frazi', 'raider', 900], ['nial', 'raider', 1100],
  ['starfury', 'escort', 500], ['starfury', 'escort', 800], ['sentri', 'raider', 1400],
  ['hyperion', 'escort', 1500], ['artemis', 'escort', 2200], ['vorchan', 'raider', 2600], ['sharlin', 'escort', 3500], ['thentus', 'raider', 3000],
  ['maximus', 'escort', 4200], ['dagkar', 'raider', 5000], ['tinashi', 'escort', 6000], ['cargo', 'freighter', 2500], ['cargo', 'freighter', 7000],
  ['lantern', 'freighter', 1800], ['swift', 'freighter', 3200], ['gantry', 'freighter', 8000], ['frazi', 'raider', 9500], ['nial', 'raider', 11000],
  ['starfury', 'escort', 13000], ['octurion', 'raider', 15000],
];

function spawn(world, pilot, hullId, role, dist, slot, azimuthDeg, elevDeg) {
  const fit = fleetFits[hullId] ?? {hull: 120, armor: 30, shield: 40, name: hullId};
  const az = azimuthDeg * Math.PI / 180, el = elevDeg * Math.PI / 180;
  const x = pilot.x + Math.sin(az) * Math.cos(el) * dist, y = pilot.y + Math.sin(el) * dist, z = pilot.z + Math.cos(az) * Math.cos(el) * dist;
  const yaw = Math.atan2(pilot.x - x, pilot.z - z), pitch = Math.atan2(pilot.y - y, Math.hypot(pilot.x - x, pilot.z - z));
  const id = 'bench-' + (++serial);
  const ship = {id, name: fit.name ?? hullId, kind: role, hullId, x, y, z, yaw, pitch, roll: 0, vx: 0, vy: 0, vz: 0, speed: 0,
    hull: fit.hull * 50, maxHull: fit.hull * 50, armor: fit.armor, maxArmor: fit.armor, shield: fit.shield, maxShield: fit.shield,
    from: {x, y, z}, to: {x, y, z}, progress: 0, arrivalStatus: 'Holding', responseDelay: 0, alertSeconds: 3600, motivation: 'Render benchmark', status: 'Holding', boardable: false,
    legalRole: role === 'raider' ? 'pirate' : 'civilian', faction: role === 'raider' ? 'outlaw' : 'civilian', stock: 2, cargoStock: 2, creditStock: 0,
    ...(role === 'raider' && {aggressor: pilot.id})};
  world.traffic.push(ship);
  keep.push({ship, x, y, z, yaw, pitch});
  return ship;
}

await serveStaging({
  commands: {
    go(cmd,h){const p=h.pilotOf();keep.length=0;p.hull=p.maxHull=1e7;p.shield=p.maxShield=1e7;h.place(p,cmd.system,cmd.at,{yaw:cmd.yaw??0});return 'at '+cmd.system;},
    enter(cmd,h){const p=h.pilotOf(),w=h.worldOf(p);if(!plotCourse(w,p.id,{destination:cmd.destination}))return 'no course';placeAtSlot(w,p);p.gateStage.staged=true;return 'entering';},
    where(cmd,h){const p=h.pilotOf();return p&&{sys:h.worldOf(p)?.systemId,jump:p.jump?.phase,hyper:!!p.hyper,s:p.hyper?.s};},
    fleet(cmd,h){
      const pilot=h.pilotOf();
      h.place(pilot,SYSTEM,ORIGIN,{yaw:0});
      const w=h.worldOf(pilot);
      w.traffic=[]; w.ambientTraffic=[]; w.raiders=[]; keep.length=0;
      const mix=['white-star','sharlin','gquan','sun-hawk','nial','frazi','shadow-vessel','vorlon-transport','shadow-fighter','vorlon-fighter'];
      const pool=mix.flatMap((id,i)=>Array([5,3,2,4,3,2,8,8,6,6][i]).fill(id));
      const start=performance.now();
      for(let i=0;i<cmd.n;i++){
        const hull=i<2?['shadow-planet-killer','vorlon-planet-killer'][i]:pool[((i-2)*17)%47];
        const dist=i<2?7600:((i*23)%49<19?670+i*83%1120:2600+i*173%2800);
        const s=spawn(w,pilot,hull,'escort',dist,i,i<2?i*62-31:(i*97%147)-73,(i*13%39)-18);
        const k=keep.at(-1); k.pitch=s.pitch=0;k.yaw=s.yaw=(i%2?1:-1)*1.25;
        const {x,z}=k;
        Object.defineProperties(k,{x:{get:()=>x+(i%2?1:-1)*180*Math.sin((performance.now()-start)/3000)},z:{get:()=>z+40*Math.sin((performance.now()-start)/3000)}});
      }
      return w.traffic.length;
    },
    // {hullId, n, fraction}: the first n staged ships of a hull lose hull; {kill: true} destroys them through the real path.
    batter(cmd, h) {
      const world = h.worldOf(h.pilotOf()), hit = world.traffic.filter((s) => s.hullId === cmd.hullId && !s.destroyed).slice(0, cmd.n);
      for (const s of hit) { if (cmd.kill) destroyShip(world, s, null); else Object.assign(s, {hull: s.maxHull * cmd.fraction, armor: 0, shield: 0}); }
      return hit.length;
    },
    fight(cmd, h) {
      const pilot = h.pilotOf();
      h.place(pilot, SYSTEM, ORIGIN, {yaw: 0});
      pilot.hull = pilot.maxHull = 1e7; pilot.shield = pilot.maxShield = 1e7;
      const world = h.worldOf(pilot);
      world.traffic = []; world.ambientTraffic = []; world.raiders = [];
      keep.length = 0;
      plan.filter((p) => p[2] >= (cmd.min ?? 0)).slice(0, cmd.n ?? plan.length).forEach(([hull, role, dist], i) => {
        // spread across the forward hemisphere: azimuth cycles -55..55, elevation -12..12
        spawn(world, pilot, hull, role, dist * (cmd.scale ?? 1), i, (((i * 37) % 111) - 55) * (cmd.spread ?? 1), (((i * 53) % 25) - 12) * (cmd.spread ?? 1));
      });
      return {ships: world.traffic.length};
    },
    // one {hull, dist, yaw, role}: clear everything and stage a single still ship straight ahead (for ship-lod-shots-edge.mjs)
    one(cmd, h) {
      const pilot = h.pilotOf(), world = h.worldOf(pilot);
      pilot.hull = pilot.maxHull = 1e7; pilot.shield = pilot.maxShield = 1e7; h.place(pilot, SYSTEM, [ORIGIN[0], ORIGIN[1] + (cmd.y ?? 0), ORIGIN[2]], {yaw: 0});
      world.traffic = []; world.ambientTraffic = []; world.raiders = []; keep.length = 0;
      const s = spawn(world, pilot, cmd.hull, cmd.role ?? 'escort', cmd.dist, 0, cmd.az ?? 0, cmd.el ?? 0);
      pilot.pitch = (cmd.el ?? 0) * Math.PI / 180; pilot.yaw = (cmd.az ?? 0) * Math.PI / 180; // look straight at it (a ship low over the planet would be hidden by the globe)
      const k = keep[0]; k.yaw = s.yaw = cmd.yaw ?? 1.15; k.pitch = s.pitch = 0;
      return {ships: world.traffic.length};
    },
    wing(cmd, h) {
      const pilot = h.pilotOf(), world = h.worldOf(pilot);
      ['starfury', 'nial', 'frazi', 'sentri', 'starfury', 'frazi'].forEach((hull, i) => spawn(world, pilot, hull, 'raider', 600 + i * 60, i, -25 + i * 10, -6 + i * 3));
      return {ships: world.traffic.length};
    },
    clear(cmd, h) {
      const world = h.worldOf(h.pilotOf());
      const ids = new Set(keep.map((k) => k.ship.id)); keep.length = 0;
      world.traffic = world.traffic.filter((s) => !ids.has(s.id));
      return {ships: world.traffic.length};
    },
    // Place the pilot nose-down the line for camera comparisons: view {yaw, up}
    count(cmd, h) { const w = h.worldOf(h.pilotOf()); return {traffic: w.traffic.length, kept: keep.length, hostile: w.traffic.filter((s) => s.aggressor).length, shots: w.shots?.length ?? 0}; },
  },
  view: (h) => { const p = h.pilotOf(); return p && {x: Math.round(p.x), y: Math.round(p.y), z: Math.round(p.z), hull: Math.round(p.hull)}; },
});

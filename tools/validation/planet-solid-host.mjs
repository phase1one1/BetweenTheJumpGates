// Staging host for planet-solid-edge.mjs (runs under the pinned Linux Node in WSL, started by startStagingHost).
// Commands: "hunt" parks the pilot high over the planet and sends an NPC hunter from the far side (it must fly round the globe);
// "behind" parks the pilot at the limb facing a target ship behind the planet; "fire" holds the primary trigger for a few seconds.
// Real sim only: they set starting states, the pilot's own fire input and the NPC's aggressor; nothing about the result is faked.
import {serveStaging} from './lib/host.mjs';
import {setInput} from '../../packages/sim/flight.mjs';
import {planetBody} from '../../packages/sim/planet-flight.mjs';
import {fleetFits} from '../../packages/sim/faction-fleet.mjs';
import {commissionCaptain} from '../../packages/sim/npc-captains.mjs';

const c = planetBody;
const onShell = (deg, alt) => { const r = c.radius + alt, t = deg * Math.PI / 180; return [c.x + r * Math.cos(t), c.y, c.z + r * Math.sin(t)]; };
const face = (from, to) => { const d = [to[0] - from[0], to[1] - from[1], to[2] - from[2]]; return {yaw: Math.atan2(d[0], d[2]), pitch: Math.atan2(d[1], Math.hypot(d[0], d[2]))}; };
let npc = null;
function addNpc(world, hullId, at, extra) {
  const fit = fleetFits[hullId];
  npc = {id: 'review-' + hullId, name: hullId, kind: 'raider', hullId, x: at[0], y: at[1], z: at[2], vx: 0, vy: 0, vz: 0,
    hull: fit.hull, maxHull: fit.hull, armor: fit.armor, maxArmor: fit.armor, shield: fit.shield, maxShield: fit.shield, responseDelay: 0, ...extra};
  commissionCaptain(npc, 'pirate', undefined, 'standard', 'epsilon');
  world.traffic = world.traffic.filter((s) => !s.id.startsWith('review-'));
  world.traffic.push(npc);
}
const clean = (world) => { world.targets = []; world.traffic = []; world.ambientTraffic = []; world.shots = []; };
await serveStaging({
  view: (h) => {
    const p = h.pilotOf();
    if (!p) return null;
    const dist = (s) => Math.round(Math.hypot(s.x - c.x, s.y - c.y, s.z - c.z) - c.radius);
    return {pilotAlt: dist(p), npc: npc && {alt: dist(npc), range: Math.round(Math.hypot(npc.x - p.x, npc.y - p.y, npc.z - p.z)), hull: Math.round(npc.hull + npc.armor + npc.shield), speed: Math.round(npc.speed ?? 0)}};
  },
  commands: {
    where() { return 'where'; },
    hunt(cmd, h) {
      const p = h.pilotOf(), world = h.region.get('epsilon');
      clean(world);
      const from = onShell(0, 4000), centre = [c.x, c.y, c.z];
      h.place(p, 'epsilon', from, {yaw: 0, speed: 0});
      Object.assign(p, {yaw: -62 * Math.PI / 180, pitch: 0}, {shield: 1e6, armor: 1e6, hull: 1e6, maxHull: 1e6});
      addNpc(world, 'omega', onShell(70, 500), {aggressor: p.id, alertSeconds: 3600});
      return 'hunting';
    },
    behind(cmd, h) {
      const p = h.pilotOf(), world = h.region.get('epsilon');
      clean(world);
      const from = onShell(0, 150), target = onShell(35, 78);
      h.place(p, 'epsilon', from, {yaw: 0, speed: 0});
      Object.assign(p, face(from, target), {shield: 1e6, armor: 1e6, hull: 1e6, maxHull: 1e6});
      addNpc(world, 'omega', target, {});
      return 'behind';
    },
    fire(cmd, h) {
      const p = h.pilotOf(), world = h.worldOf(p);
      let seq = 3e7; p.seq = Math.max(p.seq ?? 0, seq);
      const target = onShell(35, 78), pin = setInterval(() => { Object.assign(p, face([p.x, p.y, p.z], target), {vx: 0, vy: 0, vz: 0}); const on = Date.now() % 1000 < 700; setInput(world, p.id, {seq: ++seq, fire: on, kinetic: on}); }, 33);
      setTimeout(() => { clearInterval(pin); setInput(world, p.id, {seq: ++seq, fire: false, kinetic: false}); }, cmd.seconds * 1000);
      return 'firing';
    },
  },
});

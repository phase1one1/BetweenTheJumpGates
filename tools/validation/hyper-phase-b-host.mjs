// Staging host for hyper-phase-b-edge.mjs (runs under Linux Node in WSL): nav beacons and loot sites on a real lane.
// prep: forces the ambush and site kinds (test hooks) and fits the launcher and beacons. enter: plots a real course. sites/flyto: lane
// positions relative to a site or beacon (real member state). site: places the pilot inside an open site world, relative to a ship there.
import {serveStaging} from './lib/host.mjs';
import {plotCourse} from '../../packages/sim/regional.mjs';
import {placeAtSlot} from '../../packages/sim/gate-test-support.mjs';
import {forceAmbush} from '../../packages/sim/hyperspace-ambush.mjs';
import {forceSites, sitesOf, siteStateOf} from '../../packages/sim/hyperspace-sites.mjs';
import {metresPerMilli} from '../../packages/sim/hyperspace-lane.mjs';
import {describeLoadout, replacementPreview} from '../../packages/sim/flight-content.mjs';
const me = (h) => h.pilotOf() ?? Object.values(h.region.hyper?.combat ?? {}).flatMap((f) => [...f.world.pilots.values()]).find((p) => p.account);
const instanceOf = (h) => { const p = me(h); return p?.hyper && h.region.hyper.instances[p.hyper.instance]; };
function laneTo(h, point, {dx = 0, dy = 0, dz = 0}) {
  const pilot = me(h), m = pilot.hyper, instance = instanceOf(h), z = point.z + dz, milli = z / metresPerMilli;
  m.s = Math.floor(milli); m.carry = milli - m.s; m.longitudinalOffsetM = 0;
  m.u = m.ship.x = point.x + dx; m.v = m.ship.y = point.y + dy; m.ship.z = z;
  m.node = instance.nodes.findLastIndex((n) => n <= m.s);
  Object.assign(m.ship, {vx: 0, vy: 0, vz: 0, speed: 0});
}
const fightOf = (h) => Object.values(h.region.hyper.combat ?? {})[0];
await serveStaging({
  commands: {
    prep(cmd, h) {
      forceAmbush(cmd.ambush ?? 'none'); forceSites(cmd.sites ?? null);
      const pilot = me(h);
      if (cmd.launcher) { const fit = replacementPreview(describeLoadout(pilot.loadoutId), 'navBeaconLauncher').fit; if (!fit) return 'no fit'; pilot.loadoutId = fit.id; }
      if (cmd.credits) pilot.account.credits = cmd.credits;
      if (cmd.beacons) (pilot.account.ammoReserve ??= {}).navBeacon = cmd.beacons;
      Object.assign(pilot, {hull: 50000, maxHull: 50000, shield: 50000, maxShield: 50000, armor: 50000, maxArmor: 50000});
      return 'prepared';
    },
    enter(cmd, h) {
      const pilot = me(h), world = h.worldOf(pilot);
      if (!plotCourse(world, pilot.id, {destination: cmd.destination ?? 'gorash'})) return 'no course';
      placeAtSlot(world, pilot); pilot.gateStage.staged = true;
      return 'entering';
    },
    sites(cmd, h) { const i = instanceOf(h); return i ? sitesOf(i).map((s) => ({id: s.id, kind: s.kind, x: s.x, y: s.y, z: s.z, state: siteStateOf(i, s.id), tier: s.tier, guarded: s.guarded})) : 'not in lane'; },
    flyto(cmd, h) {
      const i = instanceOf(h); if (!i) return 'not in lane';
      const site = sitesOf(i).filter((s) => siteStateOf(i, s.id) === 'new' && (cmd.guarded === undefined || !!s.guarded === cmd.guarded) && (cmd.kind === undefined || s.kind === cmd.kind))[cmd.index ?? 0]; if (!site) return 'no site';
      laneTo(h, site, cmd); return site.id + ' ' + site.kind;
    },
    lat(cmd, h) { const m = me(h)?.hyper; if (!m?.ship) return 'not in lane'; m.u = m.ship.x = cmd.x; m.v = m.ship.y = cmd.y ?? 0; Object.assign(m.ship, {vx: 0, vy: 0}); return 'lat'; },
    nearbeacon(cmd, h) { const i = instanceOf(h), b = i?.beacons?.[0]; if (!b) return 'no beacon'; laneTo(h, b, cmd); return b.id; },
    seek(cmd, h) { const m = me(h)?.hyper; if (!m) return 'not in lane'; m.s = Math.round(cmd.milli); m.carry = 0; m.node = cmd.node ?? m.node; return 'sought'; },
    // Inside a site or ambush world: stand `dist` metres from the ship whose id starts with `id` (or the first target), looking at it.
    site(cmd, h) {
      const f = fightOf(h); if (!f) return 'no fight';
      const pilot = me(h), all = [...f.world.traffic, ...f.world.raiders];
      const t = cmd.id ? all.find((s) => s.id.includes(cmd.id)) : all[0]; if (!t) return 'no ship';
      Object.assign(pilot, {x: t.x + (cmd.dx ?? 0), y: t.y + (cmd.dy ?? 0), z: t.z - (cmd.dist ?? 200), vx: 0, vy: 0, vz: 0, speed: 0, yaw: cmd.yaw ?? 0, pitch: 0});
      return t.id;
    },
    ships(cmd, h) { const f = fightOf(h); return f && [...f.world.traffic, ...f.world.raiders].map((s) => ({id: s.id, hull: s.hullId, x: Math.round(s.x), y: Math.round(s.y), z: Math.round(s.z), disabled: !!s.disabled})); },
    // Read-only: where the gate autopilot is (course, staging slot, distance to it, jump phase, last message).
    stage(cmd, h) { const p = me(h), s = p?.gateStage; return p && {sys: h.worldOf(p)?.systemId, pos: [p.x, p.y, p.z].map(Math.round), speed: Math.round(p.speed), docked: !!p.docked, course: p.course, stage: s && {slot: s.slot, staged: s.staged, armed: s.armed, toSlotM: Math.round(Math.hypot(s.target.x - p.x, s.target.y - p.y, s.target.z - p.z))}, jump: p.jump?.phase ?? null, message: p.jumpMessage, input: p.input && {turn: p.input.turn, look: p.input.look, thrust: p.input.thrust, brake: p.input.brake}}; },
    away(cmd, h) { const pilot = me(h); pilot.x += cmd.m ?? 4500; return 'away'; },
  },
  view: (h) => { const p = me(h); const f = p && fightOf(h); return p && {hyper: !!p.hyper, fight: !!f, kind: f?.kind, s: p.hyper?.s, node: p.hyper?.node, u: p.hyper?.u, v: p.hyper?.v, wz: Math.round(p.z), sys: h.worldOf(p)?.systemId, beacons: instanceOf(h)?.beacons?.length}; },
});

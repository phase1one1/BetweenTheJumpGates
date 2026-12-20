// Staging host for hyper-board-edge.mjs (runs under Linux Node in WSL): the one lane world model (plan 3(2), 3(4)). Sites, wrecks and guards
// are real ships of the instance's lane world from the leg's start. enter: plots a real course. lane: the live sites and their ships.
// arm: staging shortcut, makes the nearest live site a guarded one. hunt: a server-side bot fights the site's guards and closes on the prize.
// roll: forces the boarding roll. Nothing here injects client data: the page reads the real snapshot.
import {serveStaging} from './lib/host.mjs';
import {plotCourse} from '../../packages/sim/regional.mjs';
import {placeAtSlot} from '../../packages/sim/gate-test-support.mjs';
import {forceAmbush} from '../../packages/sim/hyperspace-ambush.mjs';
import {forceSites, markSite, sitesOf, siteStateOf} from '../../packages/sim/hyperspace-sites.mjs';
import {laneWorldOf} from '../../packages/sim/hyperspace-lane-world.mjs';
import {spawnSite} from '../../packages/sim/hyperspace-site-ships.mjs';
import {setInput} from '../../packages/sim/flight.mjs';
// lib/bot.mjs startServerBot skips a pilot with a jump record, and a pilot on the lane still has one at home: same loop, no skip.
function startServerBot(h, decide, hz = 30) {
  let seq = 1e7, last = Date.now();
  const timer = setInterval(() => {
    const now = Date.now(), dt = Math.min(.1, Math.max(.01, (now - last) / 1000)); last = now;
    if (!h.region) return;
    const pilot = h.pilotOf(), world = pilot && h.worldOf(pilot);
    if (!pilot || !world || pilot.docked) return;
    seq = Math.max(seq, pilot.seq ?? 0); // the page's bot may have sent a higher seq
    const cmd = decide(pilot, world, dt);
    if (cmd) setInput(world, pilot.id, {seq: ++seq, ...cmd});
  }, Math.round(1000 / hz));
  return {stop: () => clearInterval(timer)};
}
import {createBot} from '../../packages/sim/combat-bot.mjs';
import {boardingDistance, BOARDING_RADIUS, BOARDING_SPEED} from '../../packages/sim/boarding.mjs';
import {metresPerMilli} from '../../packages/sim/hyperspace-lane.mjs';
import {describeLoadout, replacementPreview} from '../../packages/sim/flight-content.mjs';
const me = (h) => h.pilotOf();
const instanceOf = (h) => { const p = me(h); return p?.hyper && h.region.hyper.instances[p.hyper.instance]; };
function laneTo(h, point, {dx = 0, dy = 0, dz = 0}) {
  const pilot = me(h), m = pilot.hyper, instance = instanceOf(h), z = point.z + dz, milli = z / metresPerMilli;
  m.s = Math.floor(milli); m.carry = milli - m.s; m.longitudinalOffsetM = 0;
  m.u = m.ship.x = point.x + dx; m.v = m.ship.y = point.y + dy; m.ship.z = z;
  m.node = instance.nodes.findLastIndex((n) => n <= m.s);
  Object.assign(m.ship, {vx: 0, vy: 0, vz: 0, speed: 0});
}
const fightOf = () => null;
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
    // The live sites with distance from the pilot, and the ships of the lane world with their sleep state.
    lane(cmd, h) {
      const i = instanceOf(h), w = i && laneWorldOf(i), m = me(h)?.hyper, pp = me(h); if (!w || !m) return {gone: 'no lane world', hull: pp?.hull, rec: pp?.trainingRecoverySeconds, msg: pp?.jumpMessage};
      const at = {x: m.u, y: m.v, z: m.ship.z}, d = (s) => Math.round(Math.hypot(s.x - at.x, s.y - at.y, s.z - at.z));
      return {jump: !!pp.jump, inp: pp.input && [pp.input.seq, pp.input.thrust, pp.input.brake, +pp.input.turn?.toFixed(2), !!pp.input.fire].join(','), tin: pp.tickInput && [pp.tickInput.thrust, pp.tickInput.brake].join(','), off: Math.round(Math.hypot(m.u, m.v)), spd: Math.round(m.ship.speed ?? 0), z: Math.round(m.ship.z), hull: m.ship.hull, shield: m.ship.shield, rec: pp.trainingRecoverySeconds, sites: sitesOf(i).filter((s) => siteStateOf(i, s.id) === 'live').map((s) => ({id: s.id, kind: s.kind, band: s.band, guarded: s.guarded, distance: d(s)})),
        ships: [...w.traffic, ...w.raiders].filter((s) => s.siteId).map((s) => ({id: s.id, asleep: !!s.guardAsleep, disabled: !!s.disabled, destroyed: !!s.destroyed, distance: d(s), state: s.boardingState}))};
    },
    // Staging shortcut: respawn the nearest live loot site with guards, so the walk-in always meets some.
    arm(cmd, h) {
      const i = instanceOf(h), w = i && laneWorldOf(i), m = me(h)?.hyper; if (!w || !m) return 'no lane world';
      const site = sitesOf(i).filter((s) => siteStateOf(i, s.id) === 'live' && s.kind === 'loot' && (!cmd.minOffset || s.offsetM > cmd.minOffset)).sort((a, b) => Math.hypot(a.x - m.u, a.z - m.ship.z) - Math.hypot(b.x - m.u, b.z - m.ship.z))[0]; if (!site) return 'no site';
      w.traffic = w.traffic.filter((s) => s.siteId !== site.id); w.raiders = w.raiders.filter((s) => s.siteId !== site.id);
      // Only this site stays live, so the green marker leads to it.
      for (const other of sitesOf(i)) if (other.id !== site.id && siteStateOf(i, other.id) === 'live') { markSite(i, other.id, 'done'); w.traffic = w.traffic.filter((s) => s.siteId !== other.id); w.raiders = w.raiders.filter((s) => s.siteId !== other.id); }
      markSite(i, site.id, 'new'); site.guarded = true;
      spawnSite(w, i, site, i.route[0], w.prizePortId, 1); w.randomPrize = () => 0;
      return site.id;
    },
    // A server bot flies the joined pilot: fights the awake guards of the nearest live site, then closes on its wreck (or a disabled guard) and brakes.
    hunt(cmd, h) {
      const i = instanceOf(h), w = i && laneWorldOf(i); if (!w) return 'no lane world';
      const bot = createBot({tracking: false}), view = Object.create(me(h)); let site = null; const log = {ready: false};
      h.huntLog = log;
      h.hunter = startServerBot(h, (pilot, world, dt) => {
        const m = pilot.hyper; if (!m?.ship) return null;
        Object.assign(view, m.ship, {jump: null, input: pilot.tickInput ?? pilot.input});
        site ??= sitesOf(i).filter((s) => siteStateOf(i, s.id) === 'live' && s.kind === 'loot').sort((a, b) => Math.hypot(a.x - m.u, a.z - m.ship.z) - Math.hypot(b.x - m.u, b.z - m.ship.z))[0]?.id;
        const mine = [...w.traffic, ...w.raiders].filter((s) => s.siteId === site);
        const wreck = mine.find((s) => s.siteWreck), live = mine.filter((s) => !s.siteWreck && !s.destroyed && !s.disabled && s.hull > 0 && !s.guardAsleep);
        log.t0 ??= live.length ? Date.now() : null; const fought = log.t0 && Date.now() - log.t0 > 90000;
        if (live.length && !fought) { const c = bot.step(view, {hostiles: live, goal: wreck, hold: 200, dt}); return {turn: c.turn, look: c.look, thrust: c.thrust, brake: c.brake, fire: c.fire}; }
        const prize = wreck && !wreck.destroyed ? wreck : mine.find((s) => s.disabled && s.boardable); if (!prize) return {brake: true};
        const x = prize.x - view.x, y = prize.y - view.y, z = prize.z - view.z, yv = Math.atan2(x, z) - view.yaw, yaw = Math.atan2(Math.sin(yv), Math.cos(yv)), pitch = Math.atan2(y, Math.hypot(x, z)) - view.pitch;
        const remaining = Math.max(0, boardingDistance(view, prize) - BOARDING_RADIUS * .6), safe = Math.sqrt(2 * Math.max(20, view.ratedAcceleration ?? 40) * remaining) * .6;
        let thrust = 1, brake = false; if (remaining <= 0 || view.speed > safe) { thrust = 0; brake = true; } else if (Math.hypot(yaw, pitch) > .2) { thrust = 0; brake = view.speed > 15; }
        if (boardingDistance(view, prize) <= BOARDING_RADIUS && view.speed <= BOARDING_SPEED) { log.ready = true; log.prize = prize.id; }
        return {turn: Math.min(1, Math.max(-1, yaw * 2.6)), look: Math.min(1, Math.max(-1, pitch * 3)), thrust, brake};
      });
      return 'hunting';
    },
    huntlog(cmd, h) { return h.huntLog ?? null; },
    unhunt(cmd, h) { h.hunter?.stop(); return 'stopped'; },
    roll(cmd, h) { const i = instanceOf(h), w = i && laneWorldOf(i); if (!w) return 'no lane world'; w.randomPrize = () => 0; return 'rolled'; },
    // Read-only: where the gate autopilot is (course, staging slot, distance to it, jump phase, last message).
    stage(cmd, h) { const p = me(h), s = p?.gateStage; return p && {sys: h.worldOf(p)?.systemId, pos: [p.x, p.y, p.z].map(Math.round), speed: Math.round(p.speed), docked: !!p.docked, course: p.course, stage: s && {slot: s.slot, staged: s.staged, armed: s.armed, toSlotM: Math.round(Math.hypot(s.target.x - p.x, s.target.y - p.y, s.target.z - p.z))}, jump: p.jump?.phase ?? null, message: p.jumpMessage, input: p.input && {turn: p.input.turn, look: p.input.look, thrust: p.input.thrust, brake: p.input.brake}}; },
    away(cmd, h) { const pilot = me(h); pilot.x += cmd.m ?? 4500; return 'away'; },
  },
  view: (h) => { const p = me(h); const f = p && fightOf(h); return p && {hyper: !!p.hyper, fight: !!f, kind: f?.kind, s: p.hyper?.s, node: p.hyper?.node, u: p.hyper?.u, v: p.hyper?.v, wz: Math.round(p.z), sys: h.worldOf(p)?.systemId, beacons: instanceOf(h)?.beacons?.length}; },
});

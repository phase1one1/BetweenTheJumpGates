// Staging host for fleets-formations-edge.mjs (runs under the pinned Linux Node in WSL, started by startStagingHost).
// Args: <port> <staticRoot> <address> <controlDir>. Commands stage a real situation in the real sim and place the joined pilot to look at it:
//   cruise  a five-ship wave frozen mid-cruise at Sol (formation spacing), pilot behind and above it
//   patrol  the Narn homeworld's standing patrol, capital in view
//   clash   2259 Centauri-Narn clash at the Narn homeworld, forced to start now; pilot at the edge of it, hull padded so the review survives
//   quiet   an empty reference system for the frame-rate comparison
//   count   how many NPC ships the pilot's system holds
import {serveStaging} from './lib/host.mjs';
import {fleetFits,member} from '../../packages/sim/faction-fleet.mjs';
import {shipBudgetFor} from '../../packages/sim/traffic-profile.mjs';
import {isCapitalHull} from '../../packages/sim/fleet-ops.mjs';
import {chooseShape} from '../../packages/sim/formations.mjs';
import {trafficSeed} from '../../packages/sim/npc-pilots.mjs';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const freezers = [];
const unfreeze = () => { while (freezers.length) clearInterval(freezers.pop()); };
const face = (from, to) => ({yaw: Math.atan2(to.x - from.x, to.z - from.z), pitch: Math.atan2(to.y - from.y, Math.hypot(to.x - from.x, to.z - from.z))});

function lookAt(h, pilot, systemId, from, to) {
  const {yaw, pitch} = face(from, to);
  h.place(pilot, systemId, [from.x, from.y, from.z], {yaw});
  pilot.pitch = pitch;
  pilot.hull = pilot.maxHull = 1e6; pilot.shield = pilot.maxShield = 1e6; // a reviewer only watches
}

await serveStaging({
  commands: {
    async cruise(cmd, h) {
      unfreeze();
      const pilot = h.pilotOf(), world = h.region.get('sol');
      const wave = world.fleetWaves.find((w) => !w.standing);
      const hulls = cmd.hulls ?? ['hyperion', 'artemis', 'artemis', 'starfury', 'starfury'];
      // The wave id seeds its shape: pick one that flies the wanted formation.
      const want = cmd.shape ?? 'wedge';
      for (let k = 0; chooseShape(hulls, trafficSeed(wave.id)) !== want && k < 200; k++) wave.id = 'fleet-review-' + k;
      wave.members = hulls.map((hullId, i) => ({...member('review-' + i, hullId, fleetFits[hullId].name), kind: fleetFits[hullId].weapon ? 'escort' : 'freighter'}));
      wave.gatePhase = null; wave.originSystemId = null; wave.contractId = 'patrol'; // station plan: the flyby is over the station, not the planet
      const seconds = 56;
      wave.seconds = seconds;
      freezers.push(setInterval(() => { wave.seconds = seconds; }, 10));
      await sleep(1500);
      const lead = wave.members[0], fx = Math.sin(lead.yaw), fz = Math.cos(lead.yaw);
      const mid = wave.members.reduce((c, m) => ({x: c.x + m.x / wave.members.length, y: c.y + m.y / wave.members.length, z: c.z + m.z / wave.members.length}), {x: 0, y: 0, z: 0});
      // From above and slightly astern, so every ship in the shape is in view.
      const from = {x: mid.x - fx * (cmd.back ?? 300), y: mid.y + (cmd.up ?? 1000), z: mid.z - fz * (cmd.back ?? 300)};
      lookAt(h, pilot, 'sol', from, mid);
      return {shape: wave.shape, hulls, positions: wave.members.map((m) => [Math.round(m.x), Math.round(m.y), Math.round(m.z)])};
    },
    async patrol(cmd, h) {
      unfreeze();
      const pilot = h.pilotOf(), world = h.region.get('narn');
      const wave = world.fleetWaves.find((w) => w.standing && !w.occupation);
      await sleep(800);
      const clock = wave.clock, lead = wave.members.find((m) => isCapitalHull(wave.faction, m.hullId)) ?? wave.members[0];
      freezers.push(setInterval(() => { wave.clock = clock; }, 10));
      await sleep(800);
      const fx = Math.sin(lead.yaw), fz = Math.cos(lead.yaw);
      // Close to the capital, off its quarter, so it fills the frame with its escorts around it.
      const from = {x: lead.x - fx * (cmd.back ?? 330) + fz * (cmd.side ?? 260), y: lead.y + (cmd.up ?? 110), z: lead.z - fz * (cmd.back ?? 330) - fx * (cmd.side ?? 260)};
      lookAt(h, pilot, 'narn', from, {x: lead.x, y: lead.y, z: lead.z});
      return {hulls: wave.members.map((m) => m.hullId), shape: wave.shape};
    },
    async clash(cmd, h) {
      unfreeze();
      const pilot = h.pilotOf(), world = h.region.get('narn');
      if (h.region.missionGraph) h.region.missionGraph.year = 2259;
      // A live clash needs room under the ship budget: clear ambient traffic and raiders so the staged battle fits.
      world.traffic = (world.traffic ?? []).filter((s) => s.missionEntity); world.ambientTraffic = []; world.raiders = [];
      world.fleetWaves = world.fleetWaves.filter((w) => !w.standing || w.clashId !== undefined); // standing patrols fill the Narn budget; the review stages the battle without them
      await sleep(1500);
      const park ={x: world.gate.x * .2, y: 0, z: 1200};
      h.place(pilot, 'narn', [park.x, park.y, park.z], {yaw: 0});
      pilot.hull = pilot.maxHull = 1e6; pilot.shield = pilot.maxShield = 1e6;
      for (let t = 0; t < 20000 && (world.watchSeconds ?? 0) < 13; t += 250) await sleep(250);
      world.clash.timer = 0;
      for (let t = 0; t < 30000 && !world.fleetWaves.some((w) => w.clashId !== undefined); t += 250) await sleep(250);
      const waves = world.fleetWaves.filter((w) => w.clashId !== undefined);
      if (!waves.length) throw new Error('no clash started: ' + JSON.stringify({phase: world.clash.phase, level: world.warLevel, year: world.campaignYear, timer: world.clash.timer, watch: world.watchSeconds, rows: (world.belligerents ?? []).map((r) => r.id), culture: world.profile?.culture, waves: world.fleetWaves.map((w) => (w.standing ? 'S' : 'T') + w.members.filter((m) => !m.destroyed).length + (w.members.some((m) => m.queued) ? 'q' : '')).join(','), budget: shipBudgetFor('narn', world.warLevel), ships: world.traffic?.length, ambient: world.ambientTraffic?.length}));
      const c = world.clash.center, from = {x: c.x + cmd.dx, y: c.y + 220, z: c.z + cmd.dz};
      lookAt(h, pilot, 'narn', from, c);
      return {year: world.campaignYear, level: world.warLevel, sides: waves.map((w) => w.faction + ':' + w.members.map((m) => m.hullId).join('+'))};
    },
    // Re-aim the camera at the live battle: beside the line between the two fleets, a little above it.
    async aim(cmd, h) {
      const pilot = h.pilotOf(), world = h.region.get('narn');
      const waves = world.fleetWaves.filter((w) => w.clashId !== undefined);
      const alive = waves.flatMap((w) => w.members.filter((m) => !m.destroyed));
      if (!alive.length) return 'over';
      const mean = (list) => list.reduce((c, m) => ({x: c.x + m.x / list.length, y: c.y + m.y / list.length, z: c.z + m.z / list.length}), {x: 0, y: 0, z: 0});
      const heavy = alive.filter((m) => /vorchan|octurion|dagkar|tigara|thentus|gquan|bin.?tak|sho.?kos|ka.?toc/i.test(m.hullId)), focus = heavy.length ? heavy : alive;
      const mid = cmd.focus ? mean(focus) : mean(alive), sides = waves.map((w) => mean(w.members.filter((m) => !m.destroyed))).filter((s) => Number.isFinite(s.x));
      const axis = sides.length > 1 ? Math.atan2(sides[1].x - sides[0].x, sides[1].z - sides[0].z) : 0;
      const side = cmd.side ?? 1, off = cmd.offset ?? 800;
      const from = {x: mid.x + Math.cos(axis) * off * side, y: mid.y + (cmd.up ?? 200), z: mid.z - Math.sin(axis) * off * side};
      lookAt(h, pilot, 'narn', from, mid);
      return {alive: alive.length, stance: waves.map((w) => w.faction + ':' + w.members.filter((m) => !m.destroyed).length)};
    },
    async quiet(cmd, h) {
      unfreeze();
      const pilot = h.pilotOf();
      h.place(pilot, cmd.system ?? 'sigma_957', [0, 0, 600], {yaw: 0});
      pilot.hull = pilot.maxHull = 1e6;
      return 'quiet';
    },
    async count(cmd, h) {
      const world = h.worldOf(h.pilotOf());
      const ships = [...(world.traffic ?? []), ...(world.ambientTraffic ?? []), ...world.fleetWaves.flatMap((w) => w.members.filter((m) => !m.destroyed))];
      return {system: world.systemId, ships: ships.length, budget: shipBudgetFor(world.systemId, world.warLevel ?? 0), clash: world.clash?.phase, log: world.clash?.log};
    },
  },
  view: (h) => { const p = h.pilotOf(); return p && {x: Math.round(p.x), y: Math.round(p.y), z: Math.round(p.z)}; },
});

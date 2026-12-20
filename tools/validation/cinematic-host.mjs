// Staging host for sanctuary-edge.mjs (Linux Node in WSL). Accepts the real ch2-twilight mission through missionOrder, walks it to the Babylon 5
// landing scene, takes the fork, launches the pilot, and lets a combat bot fly the pilot. The battle, the station batteries and the cruiser's
// jump are the real sim paths; `status` only reads. Commands: start {bounty}, status, bot {on}, relaunch, vantage.
import {serveStaging} from './lib/host.mjs';
import {startServerBot} from './lib/bot.mjs';
import {findMissionEntities} from '../../packages/sim/mission-scenarios.mjs';
import {missionOrder, advanceMissionSystem, missionSystemView} from '../../packages/sim/mission-system.mjs';
import {createBot, steerToward} from '../../packages/sim/combat-bot.mjs';
import {planetDetour} from '../../packages/sim/planet-flight.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';

const run = h => h.region.missionGraph.runs.find(row => /ch2-twilight/.test(row.definitionSnapshot?.id ?? row.missionId ?? ''));
const alive = (h, r, group) => (r ? findMissionEntities(h.region, r, group) : []).filter(s => !s.destroyed && s.hull > 0 && !s.disabled);
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
let bot = null, fighting = true;
const combat = createBot({tracking: false});
const decide = (h) => (pilot, world, dt) => {
  if (!fighting) return {};
  const r = run(h); if (!r || r.node !== 'sanctuaryBattle') return {};
  const cruiser = findMissionEntities(h.region, r, 'narn-cruiser')[0];
  const foes = ['centauri-scouts', 'centauri-wave', 'centauri-wave-b', 'centauri-reserve'].flatMap(g => alive(h, r, g));
  if (cruiser) foes.sort((a, b) => dist(a, cruiser) - dist(b, cruiser));
  if (foes.length && dist(pilot, foes[0]) < 9000) return combat.step(pilot, {hostiles: foes, dt});
  if (!cruiser) return {};
  const aim = planetDetour(pilot, cruiser) ?? cruiser, a = steerToward(pilot, aim), d = dist(pilot, cruiser);
  return {turn: a.turn, look: a.look, thrust: d > 800 && a.angle < .5 ? 1 : 0, brake: d < 600 || a.angle > 1};
};
await serveStaging({
  commands: {
    start(cmd, h) {
      const g = h.region.missionGraph, pilot = h.pilotOf();
      g.year = 2259; g.resolved = ['ch1-firing-line', 'ch1-mind-war', 'ch1-chrysalis', 'ch2-geometry', 'ch2-coming-of-shadows']; g.worldRevision++; g.revision++;
      pilot.account.credits = Math.max(pilot.account.credits ?? 0, 5000);
      h.region.missionOnline ??= new Set(); if (pilot.legalId) h.region.missionOnline.add(pilot.legalId);
      const station = h.region.get('epsilon').sites.find(s => s.id === 'station');
      h.place(pilot, 'epsilon', [station.x, station.y, station.z], {portId: 'station'});
      if (!missionOrder(h.region, pilot, {action: 'accept', missionId: 'ch2-twilight', offerRevision: g.worldRevision}, missionDefinitions)) return {ok: false, notice: g.notice ?? null};
      const r = run(h);
      for (let i = 0; i < 400 && r.node !== 'sanctuaryDock'; i++) {
        const node = r.definitionSnapshot.nodes[r.node], o = node.objective;
        if (o.type === 'choice') {
          if (node.at) { const s = h.region.get(node.at.systemId).sites.find(x => x.id === node.at.portId); h.place(pilot, node.at.systemId, [s.x, s.y, s.z], {portId: node.at.portId}); }
          const option = missionSystemView(h.region, pilot, missionDefinitions).active.actions.find(a => a.action === 'choose' && a.enabled);
          missionOrder(h.region, pilot, {action: 'choose', runId: r.id, runRevision: r.revision, choiceId: option.choiceId}, missionDefinitions);
        } else {
          const s = o.portId && h.region.get(o.systemId).sites.find(x => x.id === o.portId);
          if (s) h.place(pilot, o.systemId, [s.x, s.y, s.z], {portId: o.portId}); else h.place(pilot, o.systemId, o.position);
          advanceMissionSystem(h.region, .05, missionDefinitions);
        }
      }
      if (r.node !== 'sanctuaryDock') return {ok: false, node: r.node};
      if (!missionOrder(h.region, pilot, {action: 'choose', runId: r.id, runRevision: r.revision, choiceId: cmd.bounty ? 'bounty' : 'refuse'}, missionDefinitions)) return {ok: false, node: r.node, fork: true};
      h.place(pilot, 'epsilon', [0, 0, -60], {yaw: 0});
      bot ??= startServerBot(h, decide(h));
      return {ok: true, node: r.node};
    },
    // After an ambient raider kills the pilot (insurance recovery docks the ship), put it back beside the cruiser: a start state, never a result.
    relaunch(cmd, h) {
      const r = run(h), cruiser = r && findMissionEntities(h.region, r, 'narn-cruiser')[0]; if (!cruiser) return false;
      h.place(h.pilotOf(), 'epsilon', [cruiser.x + 120, cruiser.y + 40, cruiser.z - 500], {yaw: 0}); return true;
    },
    // Review frames of the defence grid: stop the bot and park the pilot side-on to the line from Babylon 5 to the warship, so the chase
    // camera sees both ends of the beams. A camera placement for the evidence frames only; `relaunch` and `bot` put the pilot back in the fight.
    vantage(cmd, h) {
      const r = run(h), warship = r && findMissionEntities(h.region, r, 'centauri-warship')[0]; if (!warship) return false;
      const station = h.region.get('epsilon').sites.find(s => s.id === 'station');
      const mid = {x: (station.x + warship.x) / 2, y: (station.y + warship.y) / 2, z: (station.z - 300 + warship.z) / 2};
      fighting = false;
      h.place(h.pilotOf(), 'epsilon', [mid.x + 2100, mid.y + 300, mid.z], {yaw: -Math.PI / 2});
      return true;
    },
    bot(cmd) { fighting = cmd.on !== false; return {fighting}; },
    status(cmd, h) {
      const r = run(h), p = h.pilotOf(); if (!r) return null;
      const world = h.region.get('epsilon');
      // The frames are about the set piece: ambient raiders (Epsilon's own pirates) kept killing the bot pilot, so the host sweeps them out once a second.
      for (let i = world.traffic.length - 1; i >= 0; i--) if (world.traffic[i].kind === 'raider' && !world.traffic[i].missionEntity) world.traffic.splice(i, 1);
      if (world.raiders) for (let i = world.raiders.length - 1; i >= 0; i--) if (!world.raiders[i].missionEntity) world.raiders.splice(i, 1);
      const cruiser = findMissionEntities(h.region, r, 'narn-cruiser')[0], warship = findMissionEntities(h.region, r, 'centauri-warship')[0];
      return {node: r.node, t: Math.round(r.flightElapsed ?? 0), cruiser: cruiser && {x: Math.round(cruiser.x), y: Math.round(cruiser.y), z: Math.round(cruiser.z), pool: Math.round(cruiser.hull + cruiser.armor + cruiser.shield), hold: !!cruiser.missionHold},
        warship: warship && {id: warship.id, x: Math.round(warship.x), y: Math.round(warship.y), z: Math.round(warship.z), pool: Math.round(warship.hull + warship.armor + warship.shield), hull: Math.round(warship.hull), destroyed: !!warship.destroyed || warship.hull <= 0},
        scouts: alive(h, r, 'centauri-scouts').length, scoutShots: world.shots.filter(s => String(s.ownerId).includes(':centauri-scouts:')).length, disabledWarship: !!warship?.disabled && !warship.destroyed, wave: alive(h, r, 'centauri-wave').length + alive(h, r, 'centauri-wave-b').length, reserve: alive(h, r, 'centauri-reserve').length,
        wing: alive(h, r, 'alpha-wing').length, stationShots: world.shots.filter(s => String(s.ownerId).startsWith('station:')).length, bombard: !!r.bombard, stationFire: !!r.stationFire,
        pilot: p && {x: Math.round(p.x), y: Math.round(p.y), z: Math.round(p.z), hull: Math.round(p.hull)}};
    },
  },
  view: h => { const p = h.pilotOf(); return p && {docked: p.docked, portId: p.portId}; },
});

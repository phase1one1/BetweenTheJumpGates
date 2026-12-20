// Staging host for sanctuary-edge.mjs (Linux Node in WSL). Accepts the real ch2-twilight mission through missionOrder, walks it to the Babylon 5
// landing scene, then leaves the fork and departure to the browser. The bot flies the resulting real mission; status only reads.
import {serveStaging} from './lib/host.mjs';
import {startServerBot} from './lib/bot.mjs';
import {findMissionEntities, gatePrerequisiteMet} from '../../packages/sim/mission-scenarios.mjs';
import {missionOrder, advanceMissionSystem, missionSystemView} from '../../packages/sim/mission-system.mjs';
import {createBot, steerToward} from '../../packages/sim/combat-bot.mjs';
import {planetDetour} from '../../packages/sim/planet-flight.mjs';
import {gateLocal} from '../../packages/sim/gate-frame.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {missionNavigationObjective} from '../../apps/client/mission-navigation.mjs';
import {shipBoxes} from '../../packages/sim/ship-boxes.mjs';
import {hullBound} from '../../packages/sim/compound-sweep.mjs';

const run = h => h.region.missionGraph.runs.find(row => /ch2-twilight/.test(row.definitionSnapshot?.id ?? row.missionId ?? ''));
const alive = (h, r, group) => (r ? findMissionEntities(h.region, r, group) : []).filter(s => !s.destroyed && s.hull > 0 && !s.disabled);
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const point = ([x, y, z]) => ({x, y, z});
const gatePoint = (gate, position) => position ? gateLocal(gate, point(position)) : null;
const fighters = ['centauri-wave', 'centauri-wave-b'];
const enemies = ['centauri-scouts', ...fighters, 'centauri-reserve'];
const escorts = ['alpha-lead', 'alpha-wing'];
const shipState = (world, ship) => ship && {
  id: ship.id, gateLocal: gateLocal(world.gate, ship), speed: ship.speed, status: ship.status,
  hull: ship.hull, armor: ship.armor, shield: ship.shield, pool: ship.hull + ship.armor + ship.shield,
  held: !!(ship.missionHold || ship.missionHoldFire), anchored: !!ship.missionAnchored,
  target: ship.npcTarget ?? null, disabled: !!ship.disabled, destroyed: !!ship.destroyed && ship.hull <= 0,
};
const damageFrom = (victims, ids) => victims.reduce((sum, ship) =>
  sum + ids.reduce((total, id) => total + (ship.damageBy?.[id] ?? 0), 0), 0);
let bot = null;
const combat = createBot({tracking: false});
const decide = (h) => (pilot, world, dt) => {
  const r = run(h); if (!r || r.node !== 'sanctuaryBattle') return {};
  const marker = missionNavigationObjective(missionSystemView(h.region, pilot, missionDefinitions, {run:r,raw:true}).active);
  const cruiser = marker?.entityId && [...world.traffic,...world.targets].find(ship => ship.id === marker.entityId);
  const exchange = r.eventTimes?.['sanctuaryBattle:warship-entry'] !== undefined && r.eventTimes?.['sanctuaryBattle:wave'] === undefined;
  const foes = exchange ? [] : enemies.flatMap(g => alive(h, r, g)).filter(ship=>!ship.missionHold);
  if (cruiser) foes.sort((a, b) => dist(a, cruiser) - dist(b, cruiser));
  if (foes.length && dist(pilot, foes[0]) < 9000) return combat.step(pilot, {hostiles: foes, dt});
  const warship = findMissionEntities(h.region,r,'centauri-warship')[0];
  if (warship && !warship.destroyed && warship.hull > 0 && r.eventTimes?.['sanctuaryBattle:station-fires'] !== undefined)
    return combat.step(pilot,{hostiles:[warship],standoff:900,dt});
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
      bot ??= startServerBot(h, decide(h));
      return {ok: true, node: r.node, docked: pilot.docked, portId: pilot.portId};
    },
    status(cmd, h) {
      const r = run(h), p = h.pilotOf(); if (!r) return null;
      const world = h.region.get('epsilon');
      const cruiser = findMissionEntities(h.region, r, 'narn-cruiser')[0], warship = findMissionEntities(h.region, r, 'centauri-warship')[0];
      const marker = missionNavigationObjective(missionSystemView(h.region, p, missionDefinitions, {run:r, raw:true}).active);
      const groupShips = groups => groups.flatMap(group => findMissionEntities(h.region, r, group));
      const groupIds = groups => groups.flatMap(group => r.groups[group]?.ids ?? []);
      const wave = groupShips(fighters).filter(ship => !ship.destroyed && ship.hull > 0);
      const waveIds = groupIds(fighters), escortIds = groupIds(escorts);
      const cruiserWeapons = cruiser ? [...new Set(world.shots.filter(shot => shot.ownerId === cruiser.id).map(shot => shot.weaponId))] : [];
      const warshipShots = warship ? world.shots.filter(shot => shot.ownerId === warship.id) : [];
      const waveShots = world.shots.filter(shot => waveIds.includes(shot.ownerId));
      const escortShots = world.shots.filter(shot => escortIds.includes(shot.ownerId));
      return {
        node: r.node, t: r.flightElapsed ?? 0, tick: world.tick, events: r.eventTimes, marker,
        posts: {warship: gatePoint(world.gate, r.groups['centauri-warship']?.config?.post),
          cruiser: gatePoint(world.gate, cruiser?.missionRoute?.gateHoldPosition)},
        cruiser: cruiser && {...shipState(world, cruiser), weapons: cruiserWeapons, gateRun: cruiser.missionGateRun?.elapsed ?? null,
          gateDone: !!cruiser.missionGateDone, departed: !!cruiser.missionDeparted},
        warship: warship && {...shipState(world, warship), incoming: warship.missionGateIncoming?.phase ?? null,
          inTransit: !!warship.inTransit, shots: warshipShots.length},
        wave: {count: wave.length, held: wave.filter(ship => ship.missionHold || ship.missionHoldFire).length, shots: waveShots.length},
        escorts: {shots: escortShots.length, engaging: groupShips(escorts).filter(ship => waveIds.includes(ship.npcTarget)).length},
        damage: {cruiserToWarship: cruiser && warship ? damageFrom([warship], [cruiser.id]) : 0,
          warshipToCruiser: cruiser && warship ? damageFrom([cruiser], [warship.id]) : 0,
          escortsToFighters: damageFrom(groupShips(enemies), escortIds), escortsToWave: damageFrom(groupShips(fighters), escortIds)},
        blockadeDestroyed: gatePrerequisiteMet(r, 'centauri-warship'), stationFire: !!r.stationFire,
        clearance: cruiser && p ? dist(p, cruiser) - hullBound(shipBoxes(p)) - hullBound(shipBoxes(cruiser)) : null,
        pilot: p && {gateLocal: gateLocal(world.gate, p), hull: Math.round(p.hull), collision: p.lastCollision ?? null},
      };
    },
  },
  view: h => { const p = h.pilotOf(); return p && {docked: p.docked, portId: p.portId}; },
});

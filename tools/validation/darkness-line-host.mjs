// Staged 4.3 approach. Only the berth, campaign prerequisites and ship are seeded.
import {serveStaging} from './lib/host.mjs';
import {startServerBot} from './lib/bot.mjs';
import {stageNode} from './ch45-flythrough-stage.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {missionSystemView} from '../../packages/sim/mission-system.mjs';
import {findMissionEntities} from '../../packages/sim/mission-scenarios.mjs';
import {steerToward} from '../../packages/sim/combat-bot.mjs';

let run, goal, mover, failed, marked = false;
const samples = [], peaks = {}, volleys = {};
const speed = ship => Math.round(Math.hypot(ship.vx, ship.vy, ship.vz));
const position = ship => [ship.x, ship.y, ship.z].map(Math.round);
const seconds = () => Math.round(run.elapsed*100)/100;
const pilotRow = pilot => ({position:position(pilot), speed:speed(pilot), hull:pilot.hull,
  docked:pilot.docked, port:pilot.portId, fit:pilot.loadoutId, distance:Math.round(steerToward(pilot,goal).distance)});

function observe(h, pilot, world) {
  const entering = run.node === 'line';
  const rows = [];
  if (entering) {
    marked ||= !!run.designations?.length || run.eventTimes?.['line:marked'] != null;
    const groups = new Map();
    for (const group of ['fleet','flagship','hybrids','wing','wing2']) {
      if (!run.groups?.[group]) continue;
      for (const ship of findMissionEntities(h.region,run,group)) {
        groups.set(ship.id,group);
        const moving = speed(ship);
        rows.push({group,id:ship.id,position:position(ship),speed:moving,target:ship.npcTarget,
          held:!!ship.missionHoldFire,shield:ship.shield,hull:ship.hull});
        if (!marked && !ship.destroyed && !ship.disabled && moving > (peaks[ship.id]?.speed ?? 0)) {
          peaks[ship.id] = {group,speed:moving,at:seconds()};
        }
      }
    }
    function record(source, target, kind) {
      const from = groups.get(source), to = groups.get(target);
      if (marked || !from || !to || volleys[source]) return;
      const friendly = name => name === 'fleet' || name === 'flagship';
      if (friendly(from) !== friendly(to)) volleys[source] = {from,to,target,kind,at:seconds()};
    }
    for (const hit of world.impacts ?? []) record(hit.ownerId,hit.targetId,'impact');
    for (const shot of world.shots) record(shot.ownerId,shot.victimId ?? shot.npcTrafficVictim ?? shot.lockId,'shot');
  }
  const last = samples.at(-1);
  if (samples.length < 150 && (last?.node !== run.node || seconds() >= last.at + 1)) {
    samples.push({node:run.node,at:seconds(),pilot:pilotRow(pilot),ships:rows,marked});
  }
}

await serveStaging({
  view(h) {
    if (!run || !goal) return null;
    return {node:run.node,stage:run.stage,elapsed:seconds(),events:Object.keys(run.eventTimes ?? {}),
      pilot:pilotRow(h.pilotOf()),goal,marked,peaks,volleys,failed};
  },
  commands:{
    seed(cmd,h) {
      ({run} = stageNode(h,{missionId:'ch4-darkness-light',nodeId:'line'}));
      const pilot = h.pilotOf(), site = h.region.get('sol').sites.find(item => item.id === 'sol-port');
      h.place(pilot,'sol',[site.x,site.y,site.z],{portId:site.id});
      const [x,y,z] = missionSystemView(h.region,pilot,missionDefinitions,{run,raw:true}).active.position;
      goal = {x,y,z};
      return 'ready';
    },
    fly(cmd,h) {
      mover = startServerBot(h,(pilot,world) => {
        try {
          observe(h,pilot,world);
          const {turn,look,angle,distance} = steerToward(pilot,goal);
          const approach = run.node === 'leg' || (run.node === 'line' && distance > 650);
          return {turn,look,flightAssist:true,thrust:approach && angle < .6 ? 1 : 0,
            brake:!approach || angle > .7,pdTarget:'',fire:false};
        } catch (error) { failed = error.message; mover.stop(); return null; }
      });
      return 'flying';
    },
    report() { return 'report'; },
    stop() { mover?.stop(); return samples; }
  }
});

// Bench only. Read the bars a player sees, and the ships on their side of
// those bars. Fleet ships are not escort waypoints or a chase leash.
import {battleRow} from './fleet-battle.mjs';
import {wardFraction} from './mission-cripple.mjs';
import {noseAngle,recentDefenseHit,DEFENSE_PRIORITY} from './pilot-attention.mjs';
import {DESIGNATION_RANGE} from './target-designation.mjs';
import {missionPilotKey} from './mission-entities.mjs';

export {standingDown} from './mission-stance.mjs';

export function pilotOrders(run,node,leaves){
  const marks=new Set(node.designation?.groups);
  const guard=new Set([node.ward?.group,...leaves.map(item=>item.protectGroup)].filter(Boolean));
  const fleet=new Set(node.battle?.allies);
  const defense=leaves.find(item=>item.type==='defend'&&item.grid);
  const station=defense?.grid.portId,aimPoint=station&&'station:'+station;
  let defending=false;
  const guarded=new Set(),allies=new Set();
  let strain=0,pressure=0;
  return {
    mark:ship=>marks.has(ship.missionGroup),
    range:node.designation?.range??DESIGNATION_RANGE,
    locking(pilot,ship){
      const lock=run.designationLocks?.[missionPilotKey(pilot)];
      return !!(ship&&lock?.id===ship.id&&lock.seconds>0&&!(ship.designatedSeconds>0));
    },
    guarded,allies,
    gridHit:impact=>defending&&(impact.targetId===station||impact.targetId===aimPoint),
    glance(world){
      defending=!!defense&&world.systemId===defense.systemId&&!Number.isFinite(run.eventTimes?.[run.node+':'+defense.grid.until]);
      strain=wardFraction(run)??0;
      const bar=node.battle&&battleRow(run);
      pressure=bar?Math.min(1,(1-bar.allies)/(1-(bar.allyFailBelow??0)||1)):0;
      guarded.clear();allies.clear();
      if(!guard.size&&!fleet.size)return;
      for(const ship of world.traffic){
        if(ship.missionRun!==run.id||ship.destroyed||ship.hull<=0||ship.inTransit)continue;
        if(guard.has(ship.missionGroup))guarded.add(ship.id);
        if(fleet.has(ship.missionGroup))allies.add(ship.id);
      }
    },
    // A real hit takes precedence over guessing intent from a ship's nose.
    // A ship can be both in the fleet and the one we were told to defend.
    priority(ship,record,t,world){
      // A direct hit threatens the loss condition. Outweigh an incidental
      // attacker plus target inertia, retaining normal escape and aim checks.
      if(defending&&recentDefenseHit(t,record?.hitGridAt)&&ship.missionRun===run.id&&defense.groups.includes(ship.missionGroup))return DEFENSE_PRIORITY;
      let threat=0;
      if(recentDefenseHit(t,record?.hitGuardAt)&&guarded.has(record.guardId))threat=DEFENSE_PRIORITY+strain;
      if(recentDefenseHit(t,record?.hitAllyAt)&&allies.has(record.allyId))threat=Math.max(threat,DEFENSE_PRIORITY-1+pressure);
      if(!threat&&(strain||pressure))for(const ally of world.traffic){
        if(!guarded.has(ally.id)&&!allies.has(ally.id))continue;
        if(Math.hypot(ship.x-ally.x,ship.y-ally.y,ship.z-ally.z)<3000&&noseAngle(ship,ally)<Math.PI/12)
          threat=Math.max(threat,guarded.has(ally.id)?strain:0,allies.has(ally.id)?pressure*.5:0);
      }
      return threat;
    }
  };
}

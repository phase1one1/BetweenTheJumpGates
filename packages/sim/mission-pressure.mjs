// Bench only. A wave is the members first observed in one mission group on
// the same flight tick (including delayed wings appended to a single group).
// Rows span first to last observation. The total spans the whole flown node,
// including the approach and quiet tail. Times are seconds since flight start.
import {onDefenseLine,defenseResult} from './mission-defense.mjs';
import {missionPilotKey} from './mission-entities.mjs';
import {withPilotObserver} from './pilot-observer.mjs';
import {battleRow} from './fleet-battle.mjs';
import {wardFraction} from './mission-cripple.mjs';
import {standingDown} from './pilot-orders.mjs';

const newRow=start=>({
  start,end:start,targetedSeconds:0,firstTargetAt:null,firstFireAt:null,lastFireAt:null,longestFireGap:0,
  directed:0,contacts:0,pending:0,ceasefireViolations:0,damageReceived:0,qualifyingDamage:0
});
const rounded=value=>typeof value==='number'?+value.toFixed(3):value;
function finish(row){
  const longestFireGap=Math.max(row.longestFireGap,row.end-(row.lastFireAt??row.start));
  const misses=row.directed-row.contacts-row.pending;
  return Object.fromEntries(Object.entries({...row,longestFireGap,misses}).map(([k,v])=>[k,rounded(v)]));
}

// Count recorded physical exits only, excluding cleanup. A retirement order
// or a ship disappearing from the contact list is not evidence of arrival.
export function observedStatus(run,nodeId){
  const item=run.definitionSnapshot.nodes[nodeId].objective,exits=[];
  for(const [group,record] of Object.entries(run.groups??{})){
    for(const [id,row] of Object.entries(record.outcomes??{})){
      if(row.exit&&row.exit.kind!=='cleanup')exits.push({group,id,...row.exit});
    }
  }
  return {exits,...(item.grid&&{grid:defenseResult({...run,node:nodeId},item).grid})};
}

export function measurePressure(pilot,run,fly){
  const nodeId=run.node,node=run.definitionSnapshot.nodes[nodeId],item=node.objective,defend=item.type==='defend';
  const total=newRow(0),groups=new Map(),members=new Map(),pending=new Map(),targeted=new Set();
  let t=0,inZoneSeconds=0,otherDamage=0;
  let lowestAllies=1,peakStrain=0;
  const marked=new Set(),resolved=new Set();
  function rowsFor(ship){
    if(!ship||ship.missionRun!==run.id||!ship.missionGroup)return null;
    if(!members.has(ship.id)){
      const name=ship.missionGroup;
      if(!groups.has(name))groups.set(name,{row:newRow(t),waves:[]});
      const {row,waves}=groups.get(name);
      if(waves.at(-1)?.start!==t)waves.push({...newRow(t),ships:0});
      const wave=waves.at(-1);
      wave.ships++;
      members.set(ship.id,[total,row,wave]);
    }
    return members.get(ship.id);
  }
  const observer={
    // trainingResponse has selected the pilot and passed the hold/retreat
    // checks. Range and line of sight can still rule out a discharge.
    targeted(ship){
      for(const row of rowsFor(ship)??[])targeted.add(row);
    },
    launch(world,ship,shot,instantContact=false){
      const rows=rowsFor(ship);
      if(!rows)return;
      for(const row of rows){
        row.end=t;
        row.directed++;
        row.firstFireAt??=t;
        row.longestFireGap=Math.max(row.longestFireGap,t-(row.lastFireAt??row.start));
        row.lastFireAt=t;
        if(ship.missionCeased&&!ship.missionPresses)row.ceasefireViolations++;
        if(instantContact)row.contacts++;
        if(shot)row.pending++;
      }
      if(shot)pending.set(shot,{world,rows});
    },
    contact(shot){
      // One sustained beam is one discharge, however many ticks it touches.
      for(const row of pending.get(shot)?.rows??[]){row.contacts++;row.pending--;}
      pending.delete(shot);
    },
    damage(ship,id,amount){
      const rows=members.get(id)??rowsFor(ship);
      if(!rows){otherDamage+=amount;return;}
      for(const row of rows)row.damageReceived+=amount;
    },
    qualifying(ship,amount){
      // Raw damage accepted by the actual defense checks, before the group
      // cap. This pilot's contribution, never the whole wing's HUD percent.
      for(const row of rowsFor(ship)??[])row.qualifyingDamage+=amount;
    },
    tick(world,dt){
      if(run.node===nodeId){
        if(node.battle)lowestAllies=Math.min(lowestAllies,battleRow(run)?.allies??1);
        if(node.ward)peakStrain=Math.max(peakStrain,wardFraction(run)??0);
      }
      for(const ship of world?.traffic??[]){
        if(ship.missionHostile&&!ship.destroyed&&!ship.disabled&&ship.hull>0&&!ship.missionRetiring&&!ship.missionDeparted){
          const rows=rowsFor(ship);
          if(!rows)continue;
          if(ship.designatedSeconds>0&&ship.designatedBy===missionPilotKey(pilot)){
            marked.add(ship.id);
            if(ship.shrouded)resolved.add(ship.id);
          }
          const range=Math.hypot(ship.x-pilot.x,ship.y-pilot.y,ship.z-pilot.z);
          for(const row of rows){
            row.end=t+dt;
            if(!standingDown(ship)&&Number.isFinite(range))row.closestMeters=Math.min(row.closestMeters??Infinity,range);
          }
        }
      }
      for(const row of targeted){
        row.firstTargetAt??=t;
        row.targetedSeconds+=dt;
        row.end=t+dt;
      }
      targeted.clear();
      // Interception, expiry and hitting scenery end a shot without a
      // contact. A discharge still flying at the end is never called a miss.
      if(pending.size){
        const live=new Set(world?.shots);
        for(const [shot,{world:source,rows}] of pending){
          if(source===world?live.has(shot):source.shots.includes(shot))continue;
          for(const row of rows)row.pending--;
          pending.delete(shot);
        }
      }
      if(defend&&world?.systemId===item.systemId&&onDefenseLine(pilot,item))inZoneSeconds+=dt;
      t+=dt;
      total.end=t;
    }
  };
  const flight=withPilotObserver(pilot,observer,()=>fly(observer));
  const pressure={pilotId:pilot.id,objective:item.type,...finish(total),...observedStatus(run,nodeId),otherDamage:rounded(otherDamage),
    ...(node.designation&&{marked:marked.size,unmasked:resolved.size}),
    ...(node.ward&&{peakStrain:rounded(peakStrain)}),...(node.battle&&{lowestAllies:rounded(lowestAllies)}),
    ...(defend&&{inZoneSeconds:rounded(inZoneSeconds),minDamage:item.minDamage}),
    groups:Object.fromEntries([...groups].map(([key,{row,waves}])=>[key,{...finish(row),waves:waves.map(finish)}]))};
  return {...flight,pressure};
}

// Extra mission event triggers and clocks (2.3 sanctuary set piece). General, no per-mission code.
//   trigger {kind:'range',group,of,distance}  a living ship of `group` is within `distance` of a living ship of group `of`, or of the gate when of is 'gate'
//   trigger {kind:'hull',group,fraction}      the weakest living ship of `group` has at most `fraction` of its hull, armour and shield left
//   trigger {kind:'gateArrival',group}       a living ship has begun its scripted arrival charge or already come through the gate
//   trigger {kind:'gateArrival',group,phase:'emerged'}  a living ship has completed its physical emergence
//   trigger {kind:'elapsed',since:'flight'}   `after` counts seconds a pilot of the run spends flying in the node's system (not docked);
//                                             it has not started while everybody is docked, so an event with `after:0` fires as the ship launches, when the line can be heard. Any other kind takes it too:
//                                             a call with a delay on a `proximity` trigger then never waits out its delay at the berth
//   trigger {kind:'elapsed',since:'hold'}     `after` counts seconds the wing has held the step's marked place: a talk that stops when the pilot leaves
//   event.following:'<event id>'              `after` counts seconds from when that event of the same node fired
import {findMissionEntities} from './mission-scenarios.mjs';
import {partOut} from './capital-parts.mjs';
import {carrierCovered} from './mission-cover.mjs';
import {leafObjectives} from './mission-detection.mjs';
import {scanLeaves} from './mission-scan.mjs';
import {sustainedAllyFire} from './npc-engagement.mjs';
//   trigger {kind:'down',group,losses?}       every ship of `group` has been destroyed or disabled (a mix of the two counts; `destroyed` and `disabled` need all of one kind); with `losses`, at least that many
//   trigger {kind:'designated',group}         a live ship of `group` has an active mark from a pilot in this run
//   trigger {kind:'pressure',group,attackers,distance,atMost|atLeast}  attackers currently targeting a live member of group in range
//   trigger {kind:'partOut',group,part}      a working ship of `group` has that part shot out (capital-parts.mjs)
//   trigger {kind:'scanHeld',group,seconds}  a scan of `group` has been held that long in all; where no scan of the node reads that group, any scan of
//                                             the node counts and `group` is only the contact the event belongs to
//   trigger {kind:'friendlyFire',group,fraction} pilots have kept firing on one ship of `group` and taken that share of her strength (npc-engagement.mjs)
//   trigger {kind:'posted',group,seconds}    a working ship of `group` has held the post it was sent to (`post`, `maneuver`) that long: a gun that has set up, a craft that has clamped on
//   trigger {kind:'covered',group}           the pilot with the cargo of this step's smuggle run is hidden by a ship of `group` (mission-cover.mjs); the hail trigger of that name asks any pilot
//   trigger {kind:'stopPassed',group}        a working ship of `group` has left the stop on its route (`route.stop`, ward-report.mjs) behind and is on the last leg
//   trigger {kind:'gateDeparture',group}     a living ship of `group` has begun its run into the gate (ward-gate.mjs): the moment to watch it leave
export const EXTRA_TRIGGERS=Object.freeze(['range','hull','down','gateArrival','designated','formationReady','fleetClear','pressure','partOut','scanHeld','posted','covered','friendlyFire','stopPassed','gateDeparture']);
const coverItem=(node,group)=>leafObjectives(node?.objective).find(item=>item.type==='smuggle'&&item.cover?.group===group);
const alive=ship=>!ship.destroyed&&ship.hull>0&&!ship.missionDeparted;
const pool=ship=>ship.hull+(ship.armor??0)+(ship.shield??0),full=ship=>(ship.maxHull??ship.hull)+(ship.maxArmor??ship.armor??0)+(ship.maxShield??ship.shield??0);
export function eventClock(run,event){
  if(event.following){
    const at=run.eventTimes?.[run.node+':'+event.following];
    if(at===undefined)return;
    // Use the server presentation window. A local skip cannot advance the wing's clock.
    const duration=event.afterBeat?run.definitionSnapshot?.nodes?.[run.node]?.events?.find(e=>e.id===event.following)?.beat?.seconds:0;
    return Number.isFinite(duration)?run.elapsed-at-duration:undefined;
  }
  return event.trigger.since==='flight'?(run.flightElapsed||undefined):event.trigger.since==='hold'?(run.holdSeconds??0):run.elapsed;
}
export function noteEventFired(run,event){
  const times=run.eventTimes??={};
  for(const key of Object.keys(times))if(!key.startsWith(run.node+':'))delete times[key];
  times[run.node+':'+event.id]=run.elapsed;
}
// event.stage:{group,distance,patience}: an event whose trigger is otherwise met still waits until a flying pilot of the run is within `distance` of a
// living ship of `group`, so the showcase happens where the pilot can watch it. `patience` seconds after the trigger first held it fires anyway
// (an idle pilot never stalls the mission). Without a `distance` the pilot only has to be in flight in the group's system. The first-ready time is kept in run.eventTimes under '<node>:<id>~ready' (cleared with the node).
// `since:'flight'`: the patience runs only while somebody can watch. As long as every pilot of the run in that system is docked or without a ship, the
// event waits, and its patience starts again when one of them flies. With nobody of the run in that system it runs on as usual.
export function stageReady(region,run,event,online,systemOf){
  const stage=event.stage,times=run.eventTimes??={},key=run.node+':'+event.id+'~ready';
  const systemId=run.groups[stage.group]?.systemId,here=online.filter(pilot=>systemOf(pilot)===systemId);
  const flying=here.filter(pilot=>!pilot.docked&&!pilot.jump&&!pilot.disabled&&!pilot.trainingRecoverySeconds);
  if(stage.since==='flight'&&here.length&&!flying.length){times[key]=run.elapsed;return false;}
  times[key]??=run.elapsed;
  if(run.elapsed-times[key]>=stage.patience)return true;
  const ships=findMissionEntities(region,run,stage.group).filter(alive);
  if(!ships.length)return true;
  return flying.some(pilot=>stage.distance===undefined||ships.some(ship=>Math.hypot(pilot.x-ship.x,pilot.y-ship.y,pilot.z-ship.z)<=stage.distance));
}
const onField=ship=>ship&&alive(ship)&&!ship.disabled&&!ship.despawned&&!ship.inTransit&&!ship.missionGateIncoming&&
  !ship.missionGateArrive&&!ship.missionGateRun&&!ship.missionGateDone&&!ship.missionVortex;

function pressureMet(region,run,trigger,ward){
  const world=region.get(ward.systemId);
  if(!world||!ward.ids.length||!trigger.attackers?.length)return false;
  // Don't turn pending reinforcements or an unresolved reference into a zero count.
  const attackers=new Map();
  for(const group of trigger.attackers){
    const record=run.groups[group];
    if(!record?.ids.length||record.systemId!==ward.systemId||record.pendingLaunch?.length||
        run.waves?.some(w=>w.node===run.node&&w.group===group))return false;
    for(const id of record.ids)attackers.set(id,record);
  }
  // One pass through local traffic, including only ships from the named groups.
  const wards=new Map(ward.ids.map(id=>[id,null])),ships=[];
  for(const ship of world.traffic){
    if(wards.has(ship.id)&&onField(ship))wards.set(ship.id,ship);
    if(attackers.delete(ship.id)&&onField(ship)&&!ship.crippled&&!ship.missionPost&&!ship.missionHold&&
        !ship.missionHoldFire&&!ship.missionCeased&&!ship.missionEscortStaging&&!ship.missionRetiring&&
        !ship.missionWithdrawing&&!ship.missionDepart)ships.push(ship);
  }
  if(!ward.ids.some(id=>wards.get(id)))return false;
  // A removed ship needs a recorded outcome. A stale live row is not evidence of a kill.
  for(const [id,record] of attackers){
    const row=record.outcomes?.[id];
    if(!row?.destroyed&&!row?.disabled&&!row?.departed&&!row?.despawned&&!(row?.hull<=0))return false;
  }
  let count=0;
  for(const ship of ships){
    const target=wards.get(ship.npcTarget);
    if(target&&Math.hypot(ship.x-target.x,ship.y-target.y,ship.z-target.z)<=trigger.distance)count++;
  }
  return trigger.atLeast!==undefined?count>=trigger.atLeast:count<=trigger.atMost;
}

export function extraTriggerMet(region,run,trigger){
  const record=run.groups[trigger.group];if(!record)return false;
  if(trigger.kind==='pressure')return pressureMet(region,run,trigger,record);
  if(trigger.kind==='covered'){const item=coverItem(run.definitionSnapshot?.nodes?.[run.node],trigger.group);return !!item&&carrierCovered(region,run,item);}
  if(trigger.kind==='scanHeld'){
    const node=run.definitionSnapshot?.nodes?.[run.node],own=node?.objective?scanLeaves(node).filter(row=>row.item.group===trigger.group):[];
    const scans=own.length?own.map(row=>run.scans?.[row.path]):Object.values(run.scans??{});
    return scans.some(scan=>(scan?.elapsed??0)>=trigger.seconds);
  }
  if(trigger.kind==='down'){
    const outcomes=Object.values(record.outcomes??{}),down=ship=>ship.destroyed||ship.hull<=0||ship.disabled;
    if(trigger.losses)return outcomes.filter(ship=>!ship.departed&&down(ship)).length>=trigger.losses;
    return record.ids.length>0&&outcomes.length===record.ids.length&&outcomes.every(down);
  }
  const members=findMissionEntities(region,run,trigger.group);
  if(trigger.kind==='fleetClear'||trigger.kind==='formationReady'){
    // A delayed wing belongs to this formation even before it has entity IDs.
    if(run.waves?.some(w=>w.node===run.node&&w.group===trigger.group))return false;
    // Missing rows are not proof of departure. Retired ships need a recorded outcome.
    const current=new Map(members.map(s=>[s.id,s]));
    let ready=0;
    for(const id of record.ids){
      const ship=current.get(id),state=ship??record.outcomes?.[id];
      if(state?.destroyed||state?.departed||state?.missionDeparted||state?.hull<=0)continue;
      if(!ship||trigger.kind==='fleetClear'||ship.disabled||ship.inTransit||ship.missionGateIncoming||
          ship.missionGateArrive||ship.missionGateRun||ship.missionVortex||ship.missionPost||
          ship.missionRetiring||ship.missionDepart||ship.missionWithdrawing)return false;
      ready++;
    }
    return record.ids.length>0&&(trigger.kind==='fleetClear'||ready>0);
  }
  const ships=members.filter(alive);
  if(!ships.length)return false;
  if(trigger.kind==='friendlyFire')return ships.some(ship=>sustainedAllyFire(region.get(record.systemId),ship,trigger.fraction));
  if(trigger.kind==='posted')return ships.some(ship=>!ship.disabled&&ship.missionAnchored&&ship.missionPosted>=trigger.seconds);
  if(trigger.kind==='stopPassed')return ships.some(ship=>!ship.disabled&&ship.missionStop?.done===true);
  if(trigger.kind==='gateDeparture')return ships.some(ship=>!!ship.missionGateRun||ship.missionGateDone===true);
  if(trigger.kind==='partOut')return ships.some(ship=>partOut(ship,trigger.part));
  if(trigger.kind==='designated')return ships.some(ship=>!ship.disabled&&ship.designatedSeconds>0&&run.designations?.some(entry=>entry.id===ship.id));
  if(trigger.kind==='gateArrival')return ['gate','auto'].includes(record.config?.arrival)&&ships.some(ship=>trigger.phase==='emerged'
    ? !ship.missionGateIncoming&&!ship.inTransit : ship.missionGateIncoming?.phase!=='waiting');
  if(trigger.kind==='hull')return Math.min(...ships.map(ship=>pool(ship)/Math.max(1,full(ship))))<=trigger.fraction;
  const world=region.get(record.systemId);
  const others=trigger.of==='gate'?(world?.gate?[world.gate]:[]):findMissionEntities(region,run,trigger.of).filter(alive);
  return ships.some(ship=>others.some(other=>Math.hypot(ship.x-other.x,ship.y-other.y,ship.z-other.z)<=trigger.distance));
}

import {alertFaction,recentPilotAttack} from './flight-traffic.mjs';
import {scanSeconds,detectionRange,leafObjectives} from './mission-detection.mjs';
import {coverOf} from './mission-cover.mjs';
import {sweepOf,SWEEP_SCAN_RATE} from './mission-sweep.mjs';
import {findMissionEntities,missionPilotKey,missionPilots,missionTransaction} from './mission-scenarios.mjs';
import {announceMissionHail} from './mission-hail-post.mjs';
import {simNow} from './sim-random.mjs';

const INSPECTOR_COMBAT_SECONDS=28;
const flying=(world,pilot)=>!!pilot&&world?.pilots.get(pilot.id)===pilot&&!pilot.docked&&!pilot.jump&&!pilot.hyper&&!pilot.destroyed&&!pilot.disabled&&!pilot.trainingRecoverySeconds;
const scannerLive=ship=>!ship.destroyed&&!ship.disabled&&!ship.missionDeparted&&!ship.missionRetiring&&!ship.inTransit&&ship.hull>0;

// The closest operational detector and real carrier for a patrol objective.
export function inspectPatrolCargo(region,run,objective){
  for(const item of leafObjectives(objective)){
    if(item.type!=='smuggle'||!item.detectorGroup)continue;
    const lot=run.cargo[item.cargo];
    const carrier=missionPilots(region,run).find(pilot=>missionPilotKey(pilot)===lot?.carrier);
    const held=carrier?.account.missionCargo;
    if(!held||held.runId!==run.id||held.id!==item.cargo||held.registered||held.detected)continue;
    const world=region.get(run.groups[item.detectorGroup]?.systemId);
    if(!flying(world,carrier))continue;
    let scanner,meters=Infinity;
    for(const ship of findMissionEntities(region,run,item.detectorGroup)){
      if(!scannerLive(ship))continue;
      const d=Math.hypot(carrier.x-ship.x,carrier.y-ship.y,carrier.z-ship.z);
      if(d<meters){scanner=ship;meters=d;}
    }
    if(!scanner)continue;
    const range=detectionRange(region,item,world.systemId);
    // Under cover of a big ship (mission-cover.mjs) the carrier is not seen, however close the scanner is.
    const cover=coverOf(region,run,item.cover,carrier,world);
    return {item,carrier,held,world,systemId:world.systemId,scanner,distance:meters,range,cover,inside:meters<=range&&!cover?.covered};
  }
  return null;
}

const responseId=(run,item)=>run.node+':inspection-response:'+item.detectorGroup;
const responseSent=(run,item)=>run.hailReceipts?.includes(run.id+':'+responseId(run,item));

function attackedDetector(region,run,objective,online){
  for(const item of leafObjectives(objective)){
    if(!item.inspectionResponse||responseSent(run,item))continue;
    const world=region.get(run.groups[item.detectorGroup]?.systemId);
    if(!world)continue;
    let earliest;
    for(const scanner of findMissionEntities(region,run,item.detectorGroup)){
      if(scanner.missionDeparted||scanner.missionRetiring||scanner.inTransit)continue;
      const hit=recentPilotAttack(world,scanner);
      const pilot=hit&&world.pilots.get(hit.pilotId);
      if(pilot&&online.includes(pilot)&&missionPilotKey(pilot)===hit.legalId&&flying(world,pilot)&&(!earliest||hit.tick<earliest.tick))
        earliest={item,world,scanner,pilot,tick:hit.tick};
    }
    if(earliest)return earliest;
  }
  return null;
}

function orderResponse(region,run,{item,world,scanner,pilot},online,{provoked=false}={}){
  const response=item.inspectionResponse;
  const target=missionPilotKey(pilot),sent=responseSent(run,item);
  if(!response||(sent&&scanner.missionInspectionTarget===target))return null;
  const id=responseId(run,item);
  if(scannerLive(scanner)){
    Object.assign(scanner,{missionInspectionTarget:target,missionHostile:true,missionRole:'target',aggressor:pilot.id,
      npcTarget:null,alertSeconds:INSPECTOR_COMBAT_SECONDS,responseDelay:0,missionHold:false,missionHoldFire:false,status:'Engaging the marked vessel'});
    if(scanner.missionPursuit)scanner.missionPursuit.active=false;
    if(provoked){delete scanner.startedFightWith;scanner.provokedBy=pilot.id;}
    else{delete scanner.provokedBy;scanner.startedFightWith=pilot.id;}
  }
  if(!sent){
    (run.hailReceipts??=[]).push(run.id+':'+id);
    announceMissionHail(run,id,response.speaker,response.text,world.systemId,online.filter(member=>flying(world,member)),simNow(region),undefined,{urgent:true});
  }
  return {world,pilot,faction:scanner.fleetFaction??scanner.faction,origin:{x:scanner.x,y:scanner.y,z:scanner.z}};
}

export function stepPatrolInspection(region,run,objective,dt,online,commit,blocked=false){
  const inspection=blocked?null:inspectPatrolCargo(region,run,objective);
  // The scan resets as soon as the carrier leaves the ring.
  if(inspection?.inside)run.scanProgress=(run.scanProgress??0)+dt*(sweepOf(run,inspection.item.cover)?SWEEP_SCAN_RATE:1);// out in the open in a search pass (mission-sweep.mjs)
  else if(run.scanProgress)run.scanProgress=0;
  const scanned=inspection&&run.scanProgress>=scanSeconds(inspection.item);
  const attacked=blocked?null:attackedDetector(region,run,objective,online);
  if(!scanned&&!attacked)return true;
  const alerts=[];
  try{missionTransaction(region,()=>{
    if(attacked)alerts.push(orderResponse(region,run,attacked,online,{provoked:true}));
    if(!scanned)return;
    const {carrier,held,systemId,scanner,item}=inspection;
    const message='The '+scanner.name+' completed its scan. Your cargo was identified.';
    held.detected=true;held.detectionNote=message;
    run.scanProgress=0;
    // A detector that only listens is not the law (mission-step-rules.mjs): it says its line and that is all.
    if(item.listening)return announceMissionHail(run,'scan-complete',item.listening.speaker,item.listening.text,systemId,[carrier]);
    const heat=carrier.account.localHeat??={};heat[systemId]=(heat[systemId]??0)+1;
    carrier.account.lawNotice=message;
    if(item.inspectionResponse){
      // Identification also marks the carrier if a different pilot fired first.
      alerts.push(orderResponse(region,run,{...inspection,pilot:carrier},online));
    }else announceMissionHail(run,'scan-complete',scanner.name,'Scan complete. Your cargo has been identified.',systemId,[carrier]);
  },commit);}catch(error){
    if(error?.storageFatal||region.storageFatal)throw error;
    region.missionGraph.notice='Customs observation could not be saved. Retrying safely.';
    return false;
  }
  // The temporary local faction order is emitted only after the saved change succeeds.
  for(const alert of alerts)if(alert)alertFaction(alert.world,alert.faction,alert.pilot,alert.origin);
  return true;
}

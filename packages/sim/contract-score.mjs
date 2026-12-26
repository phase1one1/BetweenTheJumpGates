import {ESCORT_RANGE,findMissionEntities,missionPilotKey} from './mission-scenarios.mjs';
import {worldsOf} from './hyperspace.mjs';
import {pilotSystemId} from './regional.mjs';
import {systemNames} from './galaxy-sortie.mjs';

// Co-op contract scoring (owner 2026-11-28; spec "Contract rewards in co-op"). Every pilot earns a score on the run (run.scores[key]):
//   damage to the marked ships (1 per point), +100 to the pilot whose hit disabled or destroyed one, +200 to the pilot who completes a
//   deliver / pickup / dock / scan step, and 1 per second spent within ESCORT_RANGE of a ward that is under way.
// The top scorer rolls the contract's gear; everyone present in the result system (or within the last 60 s) gets the credits.
// Runs started before this feature have no run.scoreRules and settle as before (save compatibility).
export const SCORE_RULES_VERSION=1;
export const PRESENCE_GRACE_SECONDS=60;
export const POINTS={finisher:100,completion:200};
// Every objective type declares how it is scored. 'none' is a deliberate answer (no pilot work to measure); a test fails when a type
// that generated contracts use is missing here or is 'none'.
export const SCORE_RULES={destroy:'damage',disable:'damage',down:'damage',board:'damage',defend:'damage',recover:'completion',escort:'escort-time',deliver:'completion',smuggle:'completion',supply:'completion',dock:'completion',scan:'completion',travel:'completion',wait:'none',choice:'none'};

export const leavesOf=item=>item.objectives?item.objectives.flatMap(leavesOf):[item];
export const definitionLeaves=definition=>Object.values(definition.nodes??{}).flatMap(node=>node.objective?leavesOf(node.objective):[]);
const markedGroups=definition=>new Set(definitionLeaves(definition).filter(item=>SCORE_RULES[item.type]==='damage'&&item.group).map(item=>item.group));
const allPilots=region=>worldsOf(region).flatMap(world=>[...world.pilots.values()]);
const livePilots=region=>allPilots(region).filter(pilot=>!region.missionOnline||region.missionOnline.has(missionPilotKey(pilot)));
const alive=ship=>!ship.destroyed&&ship.hull>0;

export const scoreOf=(run,key)=>Math.round(run.scores?.[key]??0);
export function addScore(run,key,points){
  if(!key||!(points>0))return;
  const scores=run.scores??={};scores[key]=(scores[key]??0)+points;
}
export {creditHit} from './hit-credit.mjs';

// Move the damage the marked ships recorded into the run's scores. Called every mission tick, so a ship that is later retired loses nothing.
export function collectHits(region,run,definition){
  if(run.scoreRules!==SCORE_RULES_VERSION)return;
  const groups=markedGroups(definition);if(!groups.size)return;
  const owners=new Map(allPilots(region).map(pilot=>[String(pilot.id),missionPilotKey(pilot)]));
  for(const group of groups)for(const ship of findMissionEntities(region,run,group)){
    if(ship.damageBy){
      for(const [id,points] of Object.entries(ship.damageBy))addScore(run,owners.get(id),points);
      ship.damageBy=undefined;
    }
    if(ship.finisherId!==undefined&&!ship.finisherScored){ship.finisherScored=true;addScore(run,owners.get(String(ship.finisherId)),POINTS.finisher);}
  }
}

// Remember where each connected pilot is, so a pilot who was destroyed or jumped out in the last 60 s still counts as present. A step that lets
// pilots leave (a dock objective with `orLeave`) keeps everyone it began with: going is allowed there, so it costs no pay.
const freeToLeave=run=>{const objective=run.definitionSnapshot?.nodes?.[run.node]?.objective;return objective?leavesOf(objective).find(item=>item.orLeave)?.systemId:undefined;};
export function trackPresence(region,run,clock){
  if(run.scoreRules!==SCORE_RULES_VERSION)return;
  const seen=run.seen??={},open=freeToLeave(run);
  for(const pilot of livePilots(region)){
    const systemId=pilotSystemId(region,pilot);if(!systemId)continue;
    const row=seen[missionPilotKey(pilot)]??={};row[systemId]=clock;
    for(const [id,at] of Object.entries(row))if(clock-at>PRESENCE_GRACE_SECONDS&&id!==open)delete row[id];
  }
}

const flying=(region,pilot)=>!pilot.docked&&!pilot.jump&&!pilot.disabled&&!pilot.trainingRecoverySeconds;
const dist=(a,b)=>Math.hypot(a.x-b[0],a.y-b[1],a.z-b[2]);
// The pilot who completed the objective. Null when none can be named.
function completerOf(region,run,item,helpers){
  const pilots=livePilots(region).filter(pilot=>!pilot.disabled);
  switch(item.type){
    case 'recover':return run.cargo?.[item.cargo.id]?.carrier??null;
    case 'deliver':case 'smuggle':return run.cargo?.[item.cargo]?.carrier??null;
    case 'supply':{const pilot=helpers.supplyCarrier?.(item);return pilot?missionPilotKey(pilot):null;}
    case 'dock':return item.orLeave?null:missionPilotKey(pilots.find(pilot=>pilot.docked&&pilot.portId===item.portId&&pilotSystemId(region,pilot)===item.systemId)??{})||null;
    case 'travel':return missionPilotKey(pilots.find(pilot=>flying(region,pilot)&&pilotSystemId(region,pilot)===item.systemId&&dist(pilot,item.position)<=item.radius)??{})||null;
    case 'scan':{
      const ship=item.group?findMissionEntities(region,run,item.group)[0]:null,position=item.position??(ship&&[ship.x,ship.y,ship.z]);
      const systemId=item.systemId??run.groups?.[item.group]?.systemId;
      const candidates=position?pilots.filter(pilot=>flying(region,pilot)&&pilotSystemId(region,pilot)===systemId&&dist(pilot,position)<=item.radius).sort((a,b)=>dist(a,position)-dist(b,position)):[];
      return candidates[0]?missionPilotKey(candidates[0]):null;
    }
    default:return null;
  }
}
const underway=ship=>Math.hypot(ship.vx??0,ship.vy??0,ship.vz??0)>1||(ship.speed??0)>1;
// One mission tick of scoring on the current node: escort seconds, and completion points the moment a step is done.
// helpers: {done(item)->bool, supplyCarrier(item)->pilot}.
export function scoreTick(region,run,node,dt,helpers){
  if(run.scoreRules!==SCORE_RULES_VERSION||!node?.objective)return;
  const scored=run.scored??={};
  leavesOf(node.objective).forEach((item,index)=>{
    const rule=SCORE_RULES[item.type];
    if(rule==='escort-time'){
      const record=run.groups?.[item.group];if(!record)return;
      const wards=findMissionEntities(region,run,item.group).filter(ship=>alive(ship)&&!ship.disabled&&underway(ship)&&Math.hypot(ship.x-item.destination[0],ship.y-item.destination[1],ship.z-item.destination[2])>item.radius);
      if(!wards.length)return;
      for(const pilot of livePilots(region))if(flying(region,pilot)&&pilotSystemId(region,pilot)===record.systemId&&wards.some(ship=>Math.hypot(pilot.x-ship.x,pilot.y-ship.y,pilot.z-ship.z)<=ESCORT_RANGE))addScore(run,missionPilotKey(pilot),dt);
    }else if(rule==='completion'){
      const id=run.node+':'+index;if(scored[id]||!helpers.done(item))return;
      scored[id]=true;addScore(run,completerOf(region,run,item,helpers),POINTS.completion);
    }
  });
}

// ---- settlement -------------------------------------------------------------------------------------------------------------------
// The system where the job ended: the final objective's system (a delivery or dock names its port's system) or its group's. A choice node
// has none unless explicitly authored; a dock finish after a choice is only the collection berth, not where the job was done.
export function resultSystemOf(run,node){
  const first=node?.objective?leavesOf(node.objective)[0]:null;
  return first?.systemId??run.groups?.[first?.group]?.systemId??null;
}
export function nameOfSeat(region,run,key){
  return run.members.find(member=>member.id===key)?.name??allPilots(region).find(pilot=>missionPilotKey(pilot)===key)?.name??key;
}
// keys: the seats admitted to the reward. Returns who is present, every seat's score and who gets the contract's gear.
export function settleCoop(region,run,{keys,finish,clock=0}){
  const node=run.definitionSnapshot?.nodes?.[run.node],systemId=resultSystemOf(run,node);
  let present=new Set(keys);
  if(systemId){
    present=new Set();
    for(const key of keys){const at=run.seen?.[key]?.[systemId];if(at!==undefined&&(clock-at<=PRESENCE_GRACE_SECONDS||systemId===freeToLeave(run)))present.add(key);}
    for(const pilot of livePilots(region))if(pilotSystemId(region,pilot)===systemId&&keys.includes(missionPilotKey(pilot)))present.add(missionPilotKey(pilot));
    if(!present.size)present=new Set(keys);// nobody was there (a timeout with the whole crew away): nobody is penalised
  }
  const rows={};for(const key of keys)rows[key]={name:nameOfSeat(region,run,key),score:scoreOf(run,key)};
  // Gear: the top scorer among those present; a tie goes to the pilot who accepted the contract, then to the earlier seat.
  const accepter=run.acceptedBy??run.carrier;
  const ranked=[...present].sort((a,b)=>rows[b].score-rows[a].score||(b===accepter)-(a===accepter)||keys.indexOf(a)-keys.indexOf(b));
  return {systemId,systemName:systemId?systemNames[systemId]??systemId:null,present,rows,itemTo:ranked[0]??null};
}
export const absentReason=coop=>"You weren't in "+coop.systemName+' when the job was done.';

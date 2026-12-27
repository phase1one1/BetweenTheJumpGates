// Shared by the mission autoplay tests: the scripted pilot's helpers (placing the ship, meeting a mission's personal gates, choosing a
// branch that can still reach success) and the list of definitions played (every authored mission plus one generated contract of each
// template). Not a test file.
import {locate} from './regional.mjs';
import {tick} from './flight.mjs';
import {worldsOf} from './hyperspace.mjs';
import {missionOrder,advanceMissionSystem} from './mission-system.mjs';
import {cargoPickupLocation,findMissionEntities} from './mission-scenarios.mjs';
import {applyHit} from './combat-strike.mjs';
import {fleetWeapons} from './faction-fleet.mjs';
import {createRegion} from './regional.mjs';
import {accountConsequences,applyAccessChanges,applyContactChanges} from './consequences.mjs';
import {psiRecord} from './psi-heat.mjs';
import {generateMissionContracts} from './mission-contracts.mjs';
import {attachMissionRewardAdapter} from '../../apps/server/mission-reward-adapter.mjs';
import {attachRewardLedger} from '../../apps/server/reward-ledger.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {TWISTS} from './contract-twists.mjs';
import {contactPrograms} from './contact-confidence.mjs';

// Contracts are generated per epoch; take the first epoch that yields each template so every template is exercised once.
// Plan 4b: every template, including the strike on the issuer's enemy and the favour, is played once (a Narn port at war in 2260 posts the strike).
function generatedContracts(){
  // An intercept is played once for each of its twists and once without one (contract-twists.mjs), and one operation is played.
  const seen=new Map();
  for(let epoch=0;epoch<6&&seen.size<9+Object.keys(TWISTS).length+Object.keys(contactPrograms).length;epoch++)
    for(const contract of generateMissionContracts('autoplay',2260,epoch)){
      const base=contract.contract.relationship?'relationship-'+contract.contract.relationship:contract.contract.variant+(contract.contract.scene&&contract.contract.twist?'-'+contract.contract.twist:'');
      if(!seen.has(base))seen.set(base,contract);
    }
  return [...seen.values()];
}
export const definitions=[...missionDefinitions,...generatedContracts()];
// Play only some missions (owner 2026-12-11): `node scripts/test.mjs missions --missions <id,id>` sets B5_MISSIONS. `definitions` stays the
// whole registry (prerequisites and offers need it); the per-mission loops iterate `playedDefinitions`, and whole-suite tallies skip.
const onlyIds=(process.env.B5_MISSIONS??'').split(',').map(id=>id.trim()).filter(Boolean);
for(const id of onlyIds)if(!definitions.some(definition=>definition.id===id))throw Error('B5_MISSIONS names an unknown mission: '+id);
export const missionFilter=onlyIds.length?new Set(onlyIds):null;
export const playedDefinitions=missionFilter?definitions.filter(definition=>missionFilter.has(definition.id)):definitions;
export const wholeSuite=missionFilter?{skip:'filtered run: '+onlyIds.join(', ')}:{};

// ---- scripted pilot ----------------------------------------------------------------------------------------------------------
export function place(region,pilot,systemId,{portId,position}={}){
  const from=locate(region,pilot.id),to=region.get(systemId);
  if(from!==to){from.pilots.delete(pilot.id);to.pilots.set(pilot.id,pilot);}
  delete pilot.jump;
  if(portId){
    const site=to.sites.find(entry=>entry.id===portId);
    Object.assign(pilot,{docked:true,portId,x:site.x,y:site.y,z:site.z,speed:0});
  }else Object.assign(pilot,{docked:false,portId:null,x:position[0],y:position[1],z:position[2],speed:0});
}
// Stages an escorted ship's arrival: at its destination, with any stop or waypoint on the way behind it. The flight itself is covered by the flown missions.
export function landWard(ship,destination){
  [ship.x,ship.y,ship.z]=destination;
  if(ship.missionRoute?.stop)ship.missionStop={arrived:true,left:0,done:true};
}
// A step whose pilot is the bait (mission-lure.mjs): the pilot keeps moving in sight of a hunter until the step is over, at the marked place if there is one.
export function holdAttention(region,pilot,run,lure){
  const node=run.node,systemId=run.groups[lure.groups[0]].systemId,there=run.definitionSnapshot.nodes[node].objective.position;
  for(let second=0;second<900&&run.stage==='active'&&run.node===node;second++){
    const hunters=lure.groups.flatMap(group=>findMissionEntities(region,run,group)).filter(ship=>!ship.destroyed&&!ship.disabled&&ship.hull>0),[hunter]=hunters;
    if(there)for(const ship of hunters)[ship.x,ship.y,ship.z]=there;// they have followed the pilot to the marked place
    if(hunter)place(region,pilot,systemId,{position:[hunter.x+600,hunter.y,hunter.z]});
    pilot.speed=200;
    advanceMissionSystem(region,1,definitions);
  }
}
// Structural walks stage the result through the real hit entry point. Flown
// combat and the no-fire control are exercised independently in Chapter 3.
export function satisfyDefense(region,pilot,run,item){
  place(region,pilot,item.systemId,{position:item.position});
  const world=region.get(item.systemId);
  // Let delayed launches occur before the shortcut skips to the end of the hold.
  const startNode=run.node;
  const stage=run.definitionSnapshot.nodes[startNode];
  // An ultimatum can make the first contact untouchable until both sides
  // are cleared to fight. Never mark that contact dead during the exchange.
  if(stage.clockFrom&&stage.clockFrom!=='arrival'){
    for(let i=0;i<stage.timeout&&run.clockStart===undefined;i++){
      advanceMissionSystem(region,1,definitions);
      if(run.node!==startNode||run.stage!=='active')return;
    }
  }
  for(let i=0;item.until&&item.group&&i<item.seconds&&!run.groups[item.group];i++){
    advanceMissionSystem(region,1,definitions);
    if(run.node!==startNode||run.stage!=='active')return;
  }
  const targets=(item.groups??[item.group]).flatMap(group=>findMissionEntities(region,run,group));
  for(const ship of targets){
    if(ship.destroyed)continue;
    applyHit(ship,{...fleetWeapons.sharlinNeutron,damage:100000},0,null,{world,attackerId:pilot.id});
    ship.destroyed=true;
  }
  if(item.groups){
    const node=run.node;
    while(run.node===node&&run.elapsed-(run.clockStart??0)<item.seconds)advanceMissionSystem(region,1,definitions);
    return;
  }
  run.elapsed=Math.max(run.elapsed,item.seconds);
}
export function prepare(region,definition,pilot){
  advanceMissionSystem(region,0,definitions);// builds the real mission graph
  const graph=region.missionGraph,needs=definition.requirements??{};
  graph.year=Math.max(graph.year,needs.minYear??2258);
  if(definition.apart)graph.apart=definition.id;// what prepareApartFlight sets (apart-flight.mjs)
  for(const id of needs.completed??[])if(!graph.completed.includes(id))graph.completed.push(id);
  for(const id of [...(needs.resolved??[]),...(needs.completed??[])])if(!graph.resolved.includes(id))graph.resolved.push(id);
  // Personal gates: a pilot who meets each one exactly (zone access, contact trust, Psi Corps heat).
  if(needs.contractWork)(pilot.account.contractsDone??={})[needs.contractWork.issuer]=needs.contractWork.min;
  if(needs.contractLevel)pilot.account.contractLevel=Math.max(pilot.account.contractLevel??0,needs.contractLevel);
  if(definition.contract?.relationship){
    const contactId=definition.contract.relationship;
    applyContactChanges(pilot.account,[{contactId}]);
    accountConsequences(pilot.account).contacts[contactId].confidence=24;
  }
  if(needs.access)applyAccessChanges(pilot.account,[{kind:'access',...needs.access,grant:true}]);
  if(needs.contactTrust)applyContactChanges(pilot.account,[{contactId:needs.contactTrust.id,trust:needs.contactTrust.min}]);
  if(needs.psiHeat){const record=psiRecord(pilot.account);record.heat=needs.psiHeat.min;record.yearSeen=graph.year;}
  // Pull and compact gates (the compact scenes): a pilot who meets them exactly.
  if(needs.compact&&needs.compact!=='none')(pilot.account.patrons??={}).compact=needs.compact;
  if(needs.when)meet(needs.when,graph,pilot.account);
  return graph;
}
// Meets a requirements.when predicate the simplest way: every term of an `all`, the first of an `any`; a `not` is left as it is.
function meet(test,graph,account){
  if(test.all){for(const child of test.all)meet(child,graph,account);return;}
  if(test.any){meet(test.any[0],graph,account);return;}
  const pull=account.pull??={order:0,ambition:0};
  if(test.pull)pull[test.pull.side]=Math.max(pull[test.pull.side]??0,test.pull.min);
  if(test.pullLeads){const other=test.pullLeads==='order'?'ambition':'order';pull[test.pullLeads]=Math.max(pull[test.pullLeads]??0,(pull[other]??0)+1);}
  if(test.compact)test.compact==='none'?delete (account.patrons??={}).compact:(account.patrons??={}).compact=test.compact;
  if(typeof test.word==='string')((account.word??={held:{}}).held??={})[test.word]={at:graph.year};
  // A gossip case, answered right at the first try (or wrong once, for `missed`).
  if(test.case)((account.word??={held:{}}).cases??={})[test.case.id]={tries:test.case.is==='missed'?1:0,hints:[],at:graph.year,...(['right','solved'].includes(test.case.is)&&{solved:'right'})};
  if(test.yearAtLeast)graph.year=Math.max(graph.year,test.yearAtLeast);
  if(typeof test.flag==='string')graph.flags[test.flag]=test.equals;
  if(typeof test.resolved==='string'&&!graph.resolved.includes(test.resolved))graph.resolved.push(test.resolved);
  if(typeof test.completed==='string'&&!graph.completed.includes(test.completed))graph.completed.push(test.completed);
}
// First available choice from which the node graph can still reach success.
export function reaches(definition,nodeId,seen=new Set()){
  if(nodeId==='success')return true;
  if(nodeId==='failure'||seen.has(nodeId)||!definition.nodes[nodeId])return false;
  seen.add(nodeId);
  const node=definition.nodes[nodeId];
  const next=[node.onSuccess,node.onDisabled,...(node.branches??[]).map(b=>b.next),...(node.choices??[]).map(c=>c.next)].filter(Boolean);
  return next.some(id=>reaches(definition,id,seen));
}
export const current=graph=>graph.runs.find(run=>run.stage==='active');
export const order=(region,pilot,fields,run)=>missionOrder(region,pilot,{runId:run.id,runRevision:run.revision,...fields},definitions);
export function tickWorlds(region,dt){
  for(const world of worldsOf(region))if(world.pilots.size)tick(world,dt);
}
export function dockAtPickup(region,pilot,run){
  const step=run.definitionSnapshot?.nodes?.[run.node],at=step?.requirePresence?step.at:cargoPickupLocation(run);place(region,pilot,at.systemId,{portId:at.portId});
}
export function newRegion(){
  // The same server-side reward plumbing the room attaches: shared rewards and sealed equipment need both.
  const region=createRegion();attachMissionRewardAdapter(region);attachRewardLedger(region);return region;
}

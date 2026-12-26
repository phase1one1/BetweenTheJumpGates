// Matrices C and D: one mission or generated contract flown from accept to its end, instrumented. Adapted from packages/sim/mission-combat-flight.mjs
// (playFlown) so the harness does not depend on edits to it: every combat node (escort, destroy, disable) is flown the way a player flies it. The
// pilot starts DOCKED at the real port, undocks, and steers only by the objective marker (the navigation target the HUD shows); it engages
// hostiles that come within ENGAGE_RANGE and otherwise keeps flying to the marker. Jump gates are crossed by placing the pilot 300 m inside
// the next gate. Non-combat objectives are satisfied by position only (as in autoplay). Everything that hurts is the real combat model.
import {tickRegion,locate} from '../../../packages/sim/regional.mjs';
import {setInput} from '../../../packages/sim/flight.mjs';
import {addFittedPilot} from '../../../packages/sim/benchmark-loadouts.mjs';
import {missionOrder,advanceMissionSystem,missionSystemView} from '../../../packages/sim/mission-system.mjs';
import {missionNavigationObjective} from '../../../apps/client/mission-navigation.mjs';
import {findMissionEntities,missionPilotKey} from '../../../packages/sim/mission-scenarios.mjs';
import {leafObjectives} from '../../../packages/sim/mission-detection.mjs';
import {sceneOf} from '../../../packages/sim/mission-offers.mjs';
import {botAlive} from '../../../packages/sim/combat-bot.mjs';
import {combatRanks} from '../../../packages/sim/pilot-record.mjs';
import {rng} from '../../../packages/sim/aim-assist-eval.mjs';
import {definitions as sweepDefinitions,place,prepare,reaches,order,dockAtPickup,newRegion} from '../../../packages/sim/mission-autoplay-support.mjs';
import {createExperienceTracker} from '../../../packages/sim/mission-experience.mjs';
import {playFlown} from '../../../packages/sim/mission-combat-flight.mjs';
import {openEndPosition} from '../../../packages/sim/cover-pilot.mjs';
import {watchRegion} from './hook.mjs';
import {createController,isModelKind} from './controller.mjs';
import {createProbe} from './probe.mjs';

const COMBAT=new Set(['escort','destroy','disable']);
const DT=1/30,ENGAGE_RANGE=2500,SAMPLE_TICKS=6;
export const combatLeaves=node=>leafObjectives(node.objective).filter(item=>COMBAT.has(item.type));
const health=ship=>ship.hull+ship.armor+ship.shield,full=ship=>ship.maxHull+ship.maxArmor+ship.maxShield;

function arrival(region,systemId){
  const gate=region.get(systemId).gate,inward=[-gate.x,-gate.y,-gate.z],length=Math.hypot(...inward)||1;
  return {x:gate.x+inward[0]/length*300,y:gate.y+inward[1]/length*300,z:gate.z+inward[2]/length*300,speed:120};
}
// Hostile ships of this node (and anything hostile bound to a ward or hunting the pilot in this system), invulnerable ships never fought.
function plan(region,run,node,systemId){
  const hostiles=[],wards=[];
  for(const leaf of combatLeaves(node)){
    const ships=findMissionEntities(region,run,leaf.group);
    if(leaf.type==='escort')wards.push(...ships);else hostiles.push(...ships.filter(ship=>leaf.type==='destroy'||!ship.disabled));
  }
  for(const [group,record] of Object.entries(run.groups))if(record.config?.hostile&&(!systemId||record.systemId===systemId))for(const ship of findMissionEntities(region,run,group))if(!hostiles.includes(ship)&&!ship.disabled)hostiles.push(ship);
  return {hostiles:hostiles.filter(ship=>!ship.invulnerable),wards};
}
function fightAhead(definition,nodeId,seen=new Set()){
  if(!definition.nodes[nodeId]||seen.has(nodeId))return 0;
  seen.add(nodeId);
  const node=definition.nodes[nodeId];
  if(combatLeaves(node).length)return 1;
  return [node.onSuccess,...(node.branches??[]).map(b=>b.next),...(node.choices??[]).map(c=>c.next)].filter(Boolean).some(next=>fightAhead(definition,next,seen))?1:0;
}
function navigationPoint(region,pilot,run,definitions){
  const view=missionSystemView(region,pilot,definitions,{run:run(),raw:true}).active,target=view&&missionNavigationObjective(view);
  if(!target)return null;
  const world=region.get(target.systemId);if(!world)return null;
  const ship=target.entityId&&world.traffic.find(entry=>entry.id===target.entityId&&!entry.destroyed&&entry.hull>0);
  if(ship)return {systemId:target.systemId,x:ship.x,y:ship.y+80,z:ship.z-300};
  const site=target.siteId&&world.sites.find(entry=>entry.id===target.siteId);
  if(site)return {systemId:target.systemId,x:site.x,y:site.y,z:site.z};
  const at=view.position;
  return at?{systemId:target.systemId,x:at[0],y:at[1],z:at[2]}:null;
}

function flyNode(ctx,previous){
  const {region,pilot,run,definitions,controller,probe,tracker,flights}=ctx;
  const node=run().definitionSnapshot.nodes[run().node],nodeId=run().node,world=()=>locate(region,pilot.id);
  const first=combatLeaves(node)[0],systemId=first.systemId??run().groups[first.group]?.systemId;
  let seq=pilot.seq??0;
  if(previous?.docked){
    place(region,pilot,previous.systemId,{portId:previous.portId});
    for(const interact of [true,false]){setInput(world(),pilot.id,{seq:++seq,interact});tickRegion(region,DT);}
  }else if(pilot.docked||locate(region,pilot.id)?.systemId!==systemId){const start=arrival(region,systemId);place(region,pilot,systemId,{position:[start.x,start.y,start.z]});pilot.speed=start.speed;}
  const softGroups=new Set(combatLeaves(node).filter(item=>item.type==='disable').map(item=>item.group)),soft=ship=>softGroups.has(ship.missionGroup);
  const limit=(node.timeout??240)+20,report={nodeId,seconds:0,won:false};
  let goal=null,doneRest=false,wardHull0=null;
  for(let t=0,n=0;t<limit;t+=DT,n++){
    if(run().stage!=='active'||run().node!==nodeId)break;
    if(n%SAMPLE_TICKS===0){
      tracker.sample(region,SAMPLE_TICKS*DT);
      goal=navigationPoint(region,pilot,run,definitions);
      if(goal&&goal.systemId!==locate(region,pilot.id)?.systemId){const gate=arrival(region,goal.systemId);place(region,pilot,goal.systemId,{position:[gate.x,gate.y,gate.z]});pilot.speed=gate.speed;report.jumps=(report.jumps??0)+1;}
    }
    const {hostiles}=plan(region,run(),node,systemId),here=hostiles.filter(ship=>botAlive(ship)&&locate(region,pilot.id)===region.get(run().groups[ship.missionGroup]?.systemId));
    const near=here.filter(ship=>Math.hypot(ship.x-pilot.x,ship.y-pilot.y,ship.z-pilot.z)<ENGAGE_RANGE);
    if(!doneRest&&!here.length&&!hostiles.some(botAlive)){doneRest=true;for(const leaf of leafObjectives(node.objective))if(!COMBAT.has(leaf.type))satisfyPlain(region,pilot,run(),leaf);}
    setInput(world(),pilot.id,{seq:++seq,...controller.step(pilot,{near,goal,soft,t,dt:DT})});
    advanceMissionSystem(region,DT,definitions);
    tickRegion(region,DT);
    probe.sample(region,ctx.clock+t,DT);
    report.seconds=t;
    if(pilot.hull<=0||pilot.trainingRecoverySeconds>0){report.lost='the pilot was destroyed';break;}
  }
  ctx.clock+=report.seconds;
  report.stage=run().stage;
  report.won=!report.lost&&run().stage!=='failure'&&(run().stage==='success'||run().node!==nodeId&&run().node!==node.onFailure);
  report.timedOut=!report.lost&&run().stage==='active'&&run().node===nodeId;
  report.nodeTimeout=node.timeout??null;
  flights.push(report);
  return report;
}

/**
 * Plays one mission/contract from accept to its end. opts: {loadout, rank=0, kind='human'|'bot', seed=1, definitions}. Returns a flat run record:
 * {won, cause, seconds, hullLeft, shieldLeft, totalLeft, flights, exp, ...probe summary}. `cause` is null on a win, else 'pilot destroyed',
 * 'ward destroyed', 'timeout', 'objective failed', 'stuck' or an error text.
 */
export function playMission(definition,{loadout,rank=0,level,kind='human',seed=1,definitions=sweepDefinitions,secondary=false,calibration=null}={}){
  // The player model kinds (average, novice, skilled) always run through the real playFlown: escort nodes by flyPath (undock, steer by the marker),
  // other combat nodes by the sim's staged fight, both flown by pilot-model.mjs. A mission with an escort node also runs through playFlown for the
  // older kinds (so it always measures the current escort bot); the instrumentation is attached from outside (hook.mjs). Only a mission with no
  // escort flown by the older 'human' or 'bot' kinds uses this file's own marker-steered player (flyNode below), kept for comparison.
  if(isModelKind(kind)||Object.values(definition.nodes).some(node=>combatLeaves(node).some(leaf=>leaf.type==='escort')))return playViaSim(definition,{loadout,rank,level,kind,seed,definitions,calibration});
  const seeded=rng(seed*7919+29),realRandom=Math.random;
  Math.random=seeded;
  try{
    const region=newRegion(),{contact}=definition,world=region.get(contact.systemId);
    addFittedPilot(world,'ace','Ace',loadout);
    const pilot=world.pilots.get('ace');pilot.legalId='seat:ace';pilot.account.credits=100000;
    if(rank>0)(pilot.account.combatRecord??={}).kills=combatRanks[rank].kills;
    if(level!==undefined)pilot.account.contractLevel=level;
    prepare(region,definition,pilot);
    const graph=()=>region.missionGraph,run=()=>graph().runs.at(-1);
    const tracker=createExperienceTracker({definitions}),probe=createProbe(pilot),flights=[];
    const ctx={region,pilot,run,definitions,controller:createController({kind,loadout,random:seeded,secondary}),probe,tracker,flights,clock:0};
    place(region,pilot,contact.systemId,{portId:contact.portId});
    const base={loadout,rank,seed,missionId:definition.id,version:definition.version};
    if(!missionOrder(region,pilot,{action:'accept',missionId:definition.id,offerRevision:graph().worldRevision},definitions))return {...base,won:false,cause:'accept refused: '+graph().notice,flights};
    const berthAt=(systemId,portId)=>{const s=region.get(systemId).sites.find(entry=>entry.id===portId);return s&&{systemId,portId,x:s.x,y:s.y,z:s.z,radius:0,docked:true};};
    let previous=berthAt(contact.systemId,contact.portId),error=null,lastReport=null;
    for(let step=0;step<8000&&run().stage==='active';step++){
      const node=run().definitionSnapshot.nodes[run().node];
      if(node.objective.type==='choice'){
        const scene=sceneOf(run().definitionSnapshot,run().node);
        if(scene?.kind==='landing')previous=berthAt(scene.systemId,scene.portId)??previous;
        const options=node.choices.filter(choice=>reaches(run().definitionSnapshot,choice.next)).sort((a,b)=>fightAhead(run().definitionSnapshot,b.next)-fightAhead(run().definitionSnapshot,a.next));
        let taken=null;
        for(const choice of options.length?options:node.choices){
          for(let attempt=0;attempt<2&&!taken;attempt++){
            if(order(region,pilot,{action:'choose',choiceId:choice.id},run()))taken=choice;else if(attempt===0)dockAtPickup(region,pilot,run());
          }
          if(taken)break;
        }
        if(!taken){error='no choice at '+run().node;break;}
        continue;
      }
      if(combatLeaves(node).length){
        lastReport=flyNode(ctx,previous);
        previous=null;// after a flown node the pilot is wherever it ended
        if(lastReport.lost){error=lastReport.lost;break;}
        if(lastReport.timedOut){error='timeout';break;}
        continue;
      }
      const outcome=satisfyPlain(region,pilot,run(),node.objective);
      if(outcome)previous=outcome;
      advanceMissionSystem(region,node.objective.type==='wait'||node.objective.type==='scan'?1:.5,definitions);
    }
    const stage=run().stage;
    tracker.close(run().id,run());
    const summary=probe.summary(),won=stage==='success'&&!error;
    let cause=null;
    if(!won){
      if(error==='the pilot was destroyed')cause='pilot destroyed';
      else if(error==='timeout')cause='timeout';
      else if(stage==='failure')cause=summary.wardsDestroyed>0?'ward destroyed':lastReport&&lastReport.nodeTimeout&&lastReport.seconds>=lastReport.nodeTimeout-3?'timeout':'objective failed';
      else cause=error??'stuck';
    }
    const dead=pilot.hull<=0||pilot.trainingRecoverySeconds>0,max=pilot.maxHull+pilot.maxArmor+pilot.maxShield;
    const exp=tracker.report()[0]??{nodes:[],warnings:[]};
    const nodes=exp.nodes;
    return {...base,...summary,won,cause,stage,
      seconds:flights.reduce((a,f)=>a+f.seconds,0),flights:flights.map(f=>({nodeId:f.nodeId,seconds:f.seconds,won:f.won,jumps:f.jumps??0})),
      hullLeft:dead?0:Math.max(0,pilot.hull)/pilot.maxHull,shieldLeft:dead?0:pilot.shield/Math.max(1,pilot.maxShield),totalLeft:dead?0:(pilot.hull+pilot.armor+pilot.shield)/max,
      shipHealth:max,
      exp:{stalledSeconds:nodes.reduce((a,n)=>a+(n.stalledSeconds??0),0),worstStall:Math.max(0,...nodes.map(n=>n.worstStall??0)),deadAir:Math.max(0,...nodes.map(n=>n.deadAirSeconds??0)),
        firstContactNode:nodes.map(n=>n.firstContactSeconds).filter(v=>v!==null)[0]??null,unmarked:nodes.some(n=>n.unmarked),warnings:exp.warnings}};
  }finally{Math.random=realRandom;}
}

/**
 * The real packages/sim playFlown with `path` (escort nodes flown by flyPath: undock, steer by the marker, bot fires; other nodes of the same
 * mission by `fly`, with the human model when kind is 'human'). Instrumented from outside: the probe samples every world tick (hook.mjs) and the
 * experience tracker is the one flyPath already feeds. The older kinds fire no secondary; the player-model kinds do (pilot-model.mjs).
 */
export function playViaSim(definition,{loadout,rank=0,level,kind='human',seed=1,definitions=sweepDefinitions,calibration=null}={}){
  const tracker=createExperienceTracker({definitions});
  let probe=null,ticks=0;
  const result=watchRegion((region,world)=>{
    const pilot=world.pilots.get('ace');
    if(!pilot)return;
    probe??=createProbe(pilot);
    probe.sample(region,(ticks++)/30,1/30);
  },()=>playFlown(definition,{loadout,rank,level,definitions,human:kind==='human'?{seed,aimer:'two'}:undefined,pilot:isModelKind(kind)?{skill:kind,seed,calibration}:undefined,path:{tracker,rank:0}}));
  const {pilot,run,flights,error}=result,r=run?.(),stage=r?.stage??null;
  if(r)tracker.close(r.id,r);
  const summary=probe?probe.summary():createProbe(pilot??{id:'x'}).summary();
  const won=stage==='success'&&!error;
  let cause=null;
  if(!won){
    if(/pilot was destroyed/.test(error??''))cause='pilot destroyed';
    else if(/still active/.test(error??''))cause='timeout';
    else if(stage==='failure')cause=summary.wardsDestroyed>0?'ward destroyed':'objective failed';
    else cause=error??'stuck';
  }
  const dead=!pilot||pilot.hull<=0||pilot.trainingRecoverySeconds>0,max=pilot?pilot.maxHull+pilot.maxArmor+pilot.maxShield:1;
  const exp=tracker.report()[0]??{nodes:[],warnings:[]},nodes=exp.nodes;
  return {loadout,rank,level,seed,missionId:definition.id,version:definition.version,...summary,won,cause,stage,viaSim:true,
    friendlyHitsSim:result.friendlyHits??null,holdFireSeconds:result.holdFireSeconds??null,
    seconds:flights.reduce((a,f)=>a+f.seconds,0),flights:flights.map(f=>({nodeId:f.nodeId,seconds:f.seconds,won:f.won,jumps:f.jumps??0})),
    hullLeft:dead?0:Math.max(0,pilot.hull)/pilot.maxHull,shieldLeft:dead?0:pilot.shield/Math.max(1,pilot.maxShield),totalLeft:dead?0:(pilot.hull+pilot.armor+pilot.shield)/max,shipHealth:max,
    exp:{stalledSeconds:nodes.reduce((a,n)=>a+(n.stalledSeconds??0),0),worstStall:Math.max(0,...nodes.map(n=>n.worstStall??0)),deadAir:Math.max(0,...nodes.map(n=>n.deadAirSeconds??0)),
      firstContactNode:nodes.map(n=>n.firstContactSeconds).filter(v=>v!==null)[0]??null,unmarked:nodes.some(n=>n.unmarked),warnings:exp.warnings}};
}

function satisfyPlain(region,pilot,run,objective){
  switch(objective.type){
    case 'all':{let last=null;for(const child of objective.objectives)last=satisfyPlain(region,pilot,run,child)??last;return last;}
    case 'any':return satisfyPlain(region,pilot,run,objective.objectives[0]);
    case 'travel':place(region,pilot,objective.systemId,{position:objective.position});
      return {systemId:objective.systemId,x:objective.position[0],y:objective.position[1],z:objective.position[2],radius:objective.radius};
    case 'dock':case 'deliver':case 'smuggle':{
      if(objective.type!=='dock'){const lot=run.cargo[objective.cargo];if(!(lot&&lot.carrier===missionPilotKey(pilot)))return null;}
      if(!objective.portId){const [x,y,z]=openEndPosition(region,run,objective,pilot);place(region,pilot,objective.systemId,{position:[x,y,z]});return {systemId:objective.systemId,x,y,z,radius:objective.radius};}
      place(region,pilot,objective.systemId,{portId:objective.portId});
      const site=region.get(objective.systemId).sites.find(entry=>entry.id===objective.portId);
      return {systemId:objective.systemId,portId:objective.portId,x:site.x,y:site.y,z:site.z,radius:0,docked:true};
    }
    case 'supply':{
      const account=pilot.account;
      if(objective.commodityId==='ore')account.ore=Math.max(account.ore??0,objective.quantity);
      else if(objective.commodityId==='pressure-seals')account.crates=Math.max(account.crates??0,objective.quantity);
      else(account.commodityCargo??={})[objective.commodityId]=Math.max(account.commodityCargo[objective.commodityId]??0,objective.quantity);
      place(region,pilot,objective.systemId,{portId:objective.portId});return null;
    }
    case 'scan':{
      const ship=objective.group&&findMissionEntities(region,run,objective.group)[0];
      const at=objective.position??(ship&&[ship.x,ship.y,ship.z]);
      if(at){place(region,pilot,objective.systemId,{position:at});if(!run.interacting)order(region,pilot,{action:'interact'},run);}
      return null;
    }
    default:return null;
  }
}
export {health,full};

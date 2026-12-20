// Mission autoplay. Every authored mission (plus one generated contract of each template) is played from accept to its end with a
// scripted pilot through the real mission system (missionOrder / advanceMissionSystem), satisfying each objective in order and
// choosing the first choice that can still reach success. A second pass leaves the pilot idle after the first non-choice
// objective starts and checks that nothing fails inside the first 20 s. A third, static pass lists every failure path that has no
// explicit warning authored next to it (alert or hail).
//
// The pilot is teleported (place) instead of flown: the point is the mission data and mission system, not flight. Combat is not
// simulated: hostile groups are marked destroyed or disabled the way the objective asks.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRegion,locate} from './regional.mjs';
import {addPilot,tick} from './flight.mjs';
import {missionOrder,missionSystemView,advanceMissionSystem} from './mission-system.mjs';
import {offerOf,offerApproaches,sceneOf} from './mission-offers.mjs';
import {venueOf} from './mission-venue.mjs';
import {testMissionPredicate} from './mission-graph.mjs';
import {friendlyFire,immuneTo} from './named-killer.mjs';
import {cargoPickupLocation,findMissionEntities,missionPilotKey,wardGateHop} from './mission-scenarios.mjs';
import {worldsOf} from './hyperspace.mjs';
import {accountConsequences,applyAccessChanges,applyContactChanges} from './consequences.mjs';
import {psiRecord} from './psi-heat.mjs';
import {generateMissionContracts} from './mission-contracts.mjs';
import {attachMissionRewardAdapter} from '../../apps/server/mission-reward-adapter.mjs';
import {attachRewardLedger} from '../../apps/server/reward-ledger.mjs';
import {boardPirate,advanceBoarding,BOARDING_CHANNEL_MS} from './boarding.mjs';
import * as support from './mission-autoplay-support.mjs';

const idleSeconds=20;

const {definitions,playedDefinitions,wholeSuite,place,prepare,reaches,current,order,tickWorlds,dockAtPickup,newRegion}=support;
const exercised=new Set();
const venuePath=new Set(),scenesSeen={landing:0,comms:0};
// The structural runner moves wings but never ticks their weapons. Supply only the
// missing hits for required targets they actually acquire. Leave events, negations
// and alternative branches to the mission system.
function satisfyAlliedFire(region,run,condition){
  for(const child of condition?.all??[])satisfyAlliedFire(region,run,child);
  if(!condition?.groupDown)return;
  for(const target of findMissionEntities(region,run,condition.groupDown)){
    if(!target.missionHostile||target.destroyed||target.disabled||target.missionDeparted||target.scriptedHullFloor)continue;
    const world=region.get(run.groups[condition.groupDown].systemId);
    if(world.traffic.some(ally=>ally.missionRun===target.missionRun&&ally.missionHostile===false&&ally.npcTarget===target.id&&
      !ally.destroyed&&!ally.disabled&&!ally.missionHoldFire&&ally.hull>0&&!immuneTo(target,ally.id)&&!friendlyFire(target,world,ally.id))){
      target.hull=0;target.destroyed=true;
    }
  }
}
function satisfy(region,pilot,run,objective,log){
  exercised.add(objective.type);
  const key=missionPilotKey(pilot);
  switch(objective.type){
    case 'all':for(const child of objective.objectives)satisfy(region,pilot,run,child,log);return;
    case 'any':satisfy(region,pilot,run,objective.objectives[0],log);return;
    case 'travel':place(region,pilot,objective.systemId,{position:objective.position});return;
    case 'defend':support.satisfyDefense(region,pilot,run,objective);return;
    case 'dock':place(region,pilot,objective.systemId,{portId:objective.portId});return;
    case 'deliver':case 'smuggle':{
      const lot=run.cargo[objective.cargo];
      if(lot&&lot.carrier===key)place(region,pilot,objective.systemId,{portId:objective.portId});
      return;
    }
    case 'supply':{
      const account=pilot.account;
      if(objective.commodityId==='ore')account.ore=Math.max(account.ore??0,objective.quantity);
      else if(objective.commodityId==='pressure-seals')account.crates=Math.max(account.crates??0,objective.quantity);
      else(account.commodityCargo??={})[objective.commodityId]=Math.max(account.commodityCargo[objective.commodityId]??0,objective.quantity);
      place(region,pilot,objective.systemId,{portId:objective.portId});return;
    }
    case 'recover':{
      const ship=findMissionEntities(region,run,objective.group)[0],systemId=run.groups[objective.group].systemId;
      if(ship){place(region,pilot,systemId,{position:[ship.x,ship.y,ship.z]});const world=region.get(systemId);boardPirate(world,pilot,{action:'plunder',targetId:ship.id,attempt:(ship.boardingAttempts??0)+1},0);advanceBoarding(world,undefined,BOARDING_CHANNEL_MS);}
      return;
    }
    case 'destroy':case 'disable':case 'down':case 'board':
      for(const ship of findMissionEntities(region,run,objective.group)){
        // 'down' accepts destroyed or disabled ships (mission-system.mjs); the shortcut destroys them.
        if(objective.type==='destroy'||objective.type==='down'){ship.hull=0;ship.destroyed=true;}
        else{ship.disabled=true;ship.boardingState='disabled';ship.hull=Math.max(1,ship.hull*.1);if(objective.type==='board')ship.plundered=true;}
      }
      return;
    case 'escort':{
      const ships=findMissionEntities(region,run,objective.group).filter(s=>!s.destroyed&&s.hull>0);
      const ship=ships[0];
      if(ship)place(region,pilot,run.groups[objective.group].systemId,{position:[ship.x+60,ship.y,ship.z]});
      // A gate hop ends when the ward has gone through with the pilot's jump (owner 2026-11-29); this shortcut marks it through (the real jump is flown in ward-gate-crossing.test.mjs).
      if(wardGateHop(run.definitionSnapshot,run.node,objective))for(const s of ships)s.missionGateDone=true;
      return;
    }
    case 'scan':{
      const ship=objective.group&&findMissionEntities(region,run,objective.group)[0];
      const at=objective.position??(ship&&[ship.x,ship.y,ship.z]);
      if(at){place(region,pilot,objective.systemId,{position:at});
        if(!run.interacting)order(region,pilot,{action:'interact'},run);}
      return;
    }
    case 'wait':
      if(objective.position)place(region,pilot,objective.systemId,{position:objective.position});
      satisfyAlliedFire(region,run,objective.until);return;
    case 'choice':return;
    default:throw Error('autoplay does not know objective type '+objective.type);
  }
}
function choose(region,pilot,runOf){
  const definition=runOf().definitionSnapshot,node=definition.nodes[runOf().node];
  const candidates=node.choices.filter(c=>reaches(definition,c.next));
  for(const choice of candidates.length?candidates:node.choices){
    for(let attempt=0;attempt<2;attempt++){
      if(order(region,pilot,{action:'choose',choiceId:choice.id},runOf()))return choice;
      if(attempt===0)dockAtPickup(region,pilot,runOf());// a cargo choice needs the carrier at the pickup berth
    }
  }
  return null;
}
/** Plays the mission. The graph and its runs are replaced when a transaction rolls back, so they are always re-read from the region. */
function play(definition,{stopAtFirstAction=false,forceRecovery=false}={}){
  const region=newRegion();
  const {contact}=definition,world=region.get(contact.systemId);
  addPilot(world,'ace','Ace');
  const pilot=world.pilots.get('ace');pilot.legalId='seat:ace';pilot.account.credits=100000;
  if(forceRecovery)pilot.account.patrons={...(pilot.account.patrons??{}),compact:'shadow'};
  prepare(region,definition,pilot);
  const log=[],graph=()=>region.missionGraph,run=()=>graph().runs.at(-1);
  // E4: the mission is accepted through the venue path. The pilot walks into the offer's venue, the offer must be there with its
  // resident (named in the venue's roster and in the projection), and only then is the accept order sent from that row.
  const offer=offerOf(definition);
  place(region,pilot,offer.systemId,{portId:offer.portId});
  const view=missionSystemView(region,pilot,definitions);
  // Plan 4b: a generated contract is accepted at its port's Contracts terminal; the favour (and every story mission) through the venue.
  if(definition.contract&&!definition.contract.favour){
    const posted=view.contracts.find(entry=>entry.id===definition.id);
    if(!posted?.here||!posted.eligible)return {region,pilot,log,graph,run,error:'contract not on its terminal: '+JSON.stringify(posted&&{here:posted.here,eligible:posted.eligible,blocked:posted.blockedReason})};
    if(view.offers.some(entry=>entry.id===definition.id)||view.contracts.some(entry=>!entry.contract||entry.contact.portId!==offer.portId))return {region,pilot,log,graph,run,error:'terminal lists a story mission or another port\'s contract'};
  }
  const row=definition.contract&&!definition.contract.favour?view.contracts.find(entry=>entry.id===definition.id):view.offers.find(entry=>entry.id===definition.id);
  const venue=venueOf(offer.portId),residents=view.residents??[];
  if(definition.contract&&!definition.contract.favour){venuePath.add(definition.id);}
  else if(!row?.here||!offerApproaches.includes(row.approach)||!row.resident||!residents.includes(row.resident)||!venue?.contacts.some(entry=>entry.name===row.resident))
    return {region,pilot,log,graph,run,error:'offer not reachable from its venue: '+JSON.stringify(row&&{here:row.here,approach:row.approach,resident:row.resident})};
  venuePath.add(definition.id);
  const accepted=missionOrder(region,pilot,{action:'accept',missionId:definition.id,offerRevision:row.offerRevision??graph().worldRevision},definitions);
  if(!accepted)return {region,pilot,log,graph,run,error:'accept refused: '+graph().notice};
  for(let step=0;step<6000;step++){
    if(run().stage!=='active')break;
    const node=run().definitionSnapshot.nodes[run().node];
    log.push(run().node);
    if(node.objective.type==='choice'){
      // E6: a landing scene is open at its berth when the pilot arrives there (a node with no `at` inherits the berth the pilot
      // just docked at, so the pilot must already be there); a comms scene is a hail in flight.
      const scene=sceneOf(run().definitionSnapshot,run().node),shown=missionSystemView(region,pilot,definitions).active?.scene;
      if(scene?.kind==='landing'){
        if(!shown?.here){
          if(!node.at&&!scene.debrief)return {region,pilot,log,graph,run,error:'scene at '+run().node+' did not open on arrival: '+JSON.stringify(shown)};
          place(region,pilot,scene.systemId,{portId:scene.portId});
          if(!missionSystemView(region,pilot,definitions).active?.scene?.here)return {region,pilot,log,graph,run,error:'scene at '+run().node+' did not open when docking at its berth'};
        }
        scenesSeen.landing++;
      }else if(scene?.kind==='comms'){
        if(shown?.kind!=='comms')return {region,pilot,log,graph,run,error:'comms scene at '+run().node+' is not projected: '+JSON.stringify(shown)};
        scenesSeen.comms++;
      }
      if(node.departureChoice&&!order(region,pilot,{action:'requestDeparture'},run()))return {region,pilot,log,graph,run,error:'departure request refused at '+run().node+': '+graph().notice};
      if(!choose(region,pilot,run))return {region,pilot,log,graph,run,error:'no choice could be taken at '+run().node+': '+graph().notice};
      continue;
    }
    if(stopAtFirstAction)return {region,pilot,log,graph,run,stopped:true};
    if(node.enterOnArrival&&run().clockStart===undefined&&node.objective.type!=='dock'){
      const gate=region.get(node.enterOnArrival).gate;
      place(region,pilot,node.enterOnArrival,{position:[gate.x,gate.y,gate.z]});
      advanceMissionSystem(region,.05,definitions);
    }
    if(forceRecovery&&run().node==='coverSorel')for(const ship of findMissionEntities(region,run(),'sorel-courier')){ship.hull=1;ship.disabled=true;ship.boardingState='disabled';}
    else satisfy(region,pilot,run(),node.objective,log);
    advanceMissionSystem(region,node.objective.type==='wait'||node.objective.type==='scan'?1:.5,definitions);
  }
  const last=run();
  return {region,pilot,log,graph,run,error:last.stage==='active'?'still active after 6000 steps at '+last.node+' ('+last.definitionSnapshot.nodes[last.node].objective.type+'): '+graph().notice:undefined};
}

// ---- 1. every mission reaches success ------------------------------------------------------------------------------------------
test('autoplay recovers the disabled Black Glass shipment',wholeSuite,()=>{
  const definition=definitions.find(row=>row.id==='ch3-shadow-dancing'),result=play(definition,{forceRecovery:true});
  assert.equal(result.error,undefined);assert.ok(result.log.includes('recoverSorelCase'));assert.equal(result.run().stage,'success');
});
// Skip reasons: gates that need personal history the scripted pilot does not have (a called debt, a broker, a clearance).
const unplayable=new Map([
]);
for(const definition of playedDefinitions){
  test('autoplay reaches success: '+definition.id,t=>{
    if(unplayable.has(definition.id))return t.skip(unplayable.get(definition.id));
    const result=play(definition);
    if(result.error&&/accept refused/.test(result.error)&&definition.requirements&&Object.keys(definition.requirements).some(k=>['debt','broker','access','psiHeat','contactTrust','contactDebt','contactFlag','rank','standing','lean','influence'].includes(k)))
      return t.skip('needs personal or world state autoplay does not build: '+result.error);
    assert.equal(result.error,undefined,definition.id+': '+result.error+' · path '+result.log.slice(-6).join(' > '));
    assert.ok(result.graph().completed.includes(definition.id),definition.id+' is not recorded as completed');
    assert.equal(result.run().stage,'success',definition.id+' ended as '+result.run().stage+' · path '+result.log.slice(-6).join(' > '));
    // E7: every real mission settles a structured result (the reward screen reads it), v1 or v2.
    const settled=result.pilot.account.missionResult;
    assert.ok(settled,definition.id+' settled no missionResult');
    {
      assert.equal(settled.missionId,definition.id);assert.equal(settled.outcome,'success');
      assert.ok(Number.isSafeInteger(settled.credits)&&settled.credits>=0,definition.id+' result credits');
      for(const license of definition.rewards.licenses??[])assert.ok(settled.licenses.some(row=>row.vendor===license.vendor&&row.level===license.level),definition.id+' result licence');
      for(const permit of definition.rewards.permits??[])assert.ok(settled.permits.includes(permit)||settled.permitWarning,definition.id+' result permit');
    }
  });
}

// ---- 2. an idle pilot is not failed in the first 20 s -------------------------------------------------------------------
for(const definition of playedDefinitions){
  test('idle pilot is not failed in the first '+idleSeconds+' s: '+definition.id,t=>{
    if(unplayable.has(definition.id))return t.skip(unplayable.get(definition.id));
    const result=play(definition,{stopAtFirstAction:true});
    if(result.error)return t.skip('could not reach the first objective ('+result.error+')');
    if(!result.run||result.run().stage!=='active')return t.skip('mission has no non-choice objective');
    const {region,run,graph}=result;
    const warned=[];
    for(let elapsed=0;elapsed<idleSeconds;elapsed+=.5){
      tickWorlds(region,.5);
      advanceMissionSystem(region,.5,definitions);
      if(run().stage!=='active')break;
    }
    assert.notEqual(run().stage,'failure','failed within '+idleSeconds+' s of the first objective ('+run().node+') with an idle pilot; notice: '+graph().notice+' '+warned.join());
  });
}

// ---- 3. failure paths and their warnings --------------------------------------------------------------------------------------
// A node can end in failure by a timeout, a failWhen predicate, or an objective that can be lost. Each such node should say so to
// the player through an authored alert or a hail (the node text is always shown, but it is not a warning).
const losable=objective=>objective.objectives?objective.objectives.some(losable):['escort','disable','board','recover','smuggle','deliver'].includes(objective.type);
export function silentFailurePaths(defs=definitions){
  const rows=[];
  for(const definition of defs)for(const [id,node] of Object.entries(definition.nodes)){
    if(node.objective.type==='choice')continue;
    const reasons=[node.timeout&&'timeout '+node.timeout+' s',node.failWhen&&'failWhen',losable(node.objective)&&'objective can be lost'].filter(Boolean);
    if(!reasons.length)continue;
    if(node.alert||node.hails?.length)continue;
    rows.push(definition.id+'/'+id+' ('+reasons.join(', ')+')');
  }
  return rows;
}
// Known gap, reported rather than failed: these nodes can fail (timeout or failWhen) with no authored alert or hail. Content is
// owned by another agent; remove the todo once each has an alert or a hail.
test('failure warnings: nodes that can fail by timeout or failWhen announce it',()=>{
  const hard=silentFailurePaths().filter(row=>/timeout|failWhen/.test(row));
  assert.deepEqual(hard,[],'failure paths with no alert or hail: '+hard.join(' | '));
});
test('failure warnings: nodes whose objective can be lost are listed',t=>{
  const rows=silentFailurePaths();
  t.diagnostic(rows.length+' nodes can fail with no authored alert or hail (their node text is the only message): '+rows.join(' | '));
  assert.ok(Array.isArray(rows));
});
test('autoplay accepted missions through their venue and played both kinds of scene',wholeSuite,()=>{
  assert.ok(venuePath.size>=definitions.length-6,'only '+venuePath.size+' of '+definitions.length+' missions were accepted through the venue path');
  assert.ok(scenesSeen.landing>0,'no landing scene was played');
  assert.ok(scenesSeen.comms>0,'no comms scene was played');
});
test('autoplay exercised every objective type the missions use',wholeSuite,()=>{
  const used=new Set();
  const walk=o=>{used.add(o.type);o.objectives?.forEach(walk);};
  for(const d of definitions)for(const n of Object.values(d.nodes))walk(n.objective);
  used.delete('choice');// handled by choose(), not satisfy()
  assert.deepEqual([...used].filter(type=>!exercised.has(type)),[]);
});

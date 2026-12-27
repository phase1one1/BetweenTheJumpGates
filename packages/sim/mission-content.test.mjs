import assert from 'node:assert/strict';
import {test} from 'node:test';
import {legacyMissionDefinitions as missionDefinitions} from './fixtures/mission-catalog-pre-canon.mjs';
import {createRegion,locate,requestJump,tickRegion} from './regional.mjs';
import {placeAtSlot} from './gate-test-support.mjs';
import {addPilot} from './flight.mjs';
import {initializeMissionSystem,missionOrder,advanceMissionSystem,missionSystemView} from './mission-system.mjs';
import {validateMissionDefinitions} from './mission-graph.mjs';
import {findMissionEntities,wardGateHop} from './mission-scenarios.mjs';
import {landWard} from './mission-autoplay-support.mjs';
import {rangerQualified} from './white-star.mjs';
import {attachRewardLedger} from '../../apps/server/reward-ledger.mjs';
import {licenseLevel,eligibleSale} from './faction-duty.mjs';
import {shipSales} from './flight-content.mjs';
import {portById} from './port-services.mjs';
import {shipShopOrder} from './ship-shop.mjs';
import {rewardFamilyPool} from './loot-sources.mjs';
import {fleetWeapons} from './faction-fleet.mjs';

const definition=id=>missionDefinitions.find(item=>item.id===id);
function context(id,members=2){
  const target=definition(id),region=createRegion(),world=region.get(target.contact.systemId);
  attachRewardLedger(region,Buffer.alloc(32,71));
  for(let index=0;index<members;index++){
    const key='story-pilot-'+index;addPilot(world,key,'Story Pilot '+index);
    const pilot=world.pilots.get(key);pilot.legalId='story-seat-'+index;
    Object.assign(pilot,{docked:true,portId:target.contact.portId,x:0,y:0,z:0,speed:0});
    pilot.account.credits=1000;
  }
  const pilots=[...world.pilots.values()];
  const state=initializeMissionSystem(region,missionDefinitions);
  state.year=target.requirements.minYear??2258;
  state.resolved=missionDefinitions.filter(item=>item.id!==id).map(item=>item.id);
  state.completed=[...(target.requirements.completed??[])];
  assert.ok(missionOrder(region,pilots[0],{action:'accept',missionId:id},missionDefinitions),state.notice);
  const run=state.runs.at(-1);
  for(const pilot of pilots.slice(1))assert.ok(missionOrder(region,pilot,{action:'join',runId:run.id},missionDefinitions));
  return {region,state,run,pilots,target};
}
function move(c,pilot,systemId,position=[0,0,0],portId=null){
  for(const world of c.region.values())world.pilots.delete(pilot.id);
  c.region.get(systemId).pilots.set(pilot.id,pilot);
  Object.assign(pilot,{x:position[0],y:position[1],z:position[2],docked:!!portId,portId,speed:0});
}
function choose(c,id,pilot=c.pilots[0]){
  assert.ok(missionOrder(c.region,pilot,{action:'choose',runId:c.run.id,choiceId:id},missionDefinitions),c.state.notice);
}
function step(c,seconds=.05){advanceMissionSystem(c.region,seconds,missionDefinitions);}
// Controlled server-state fixtures exercise authoring and shared runtime transitions. They are
// deliberately not described as a complete manual flight playthrough or combat-balance evidence.
function achieve(c,objective){
  if(objective.type==='all'||objective.type==='any'){for(const child of objective.objectives)achieve(c,child);return;}
  if(objective.type==='travel')move(c,c.pilots[0],objective.systemId,objective.position);
  if(objective.type==='supply'){const a=c.pilots[0].account;if(objective.commodityId==='ore')a.ore=objective.quantity;else if(objective.commodityId==='pressure-seals')a.crates=objective.quantity;else (a.commodityCargo??={})[objective.commodityId]=objective.quantity;move(c,c.pilots[0],objective.systemId,[0,0,0],objective.portId);}
  if(objective.type==='scan'){const target=objective.group?findMissionEntities(c.region,c.run,objective.group)[0]:null;const pos=target?[target.x,target.y,target.z]:objective.position;move(c,c.pilots[0],objective.systemId,pos);assert.ok(missionOrder(c.region,c.pilots[0],{action:'interact',runId:c.run.id},missionDefinitions));step(c,objective.duration+.1);}
  if(['dock','deliver','smuggle'].includes(objective.type))move(c,c.pilots[0],objective.systemId,[0,0,0],objective.portId);
  if(objective.type==='escort'){
    move(c,c.pilots[0],objective.systemId,objective.destination);
    for(const ship of findMissionEntities(c.region,c.run,objective.group)){
      landWard(ship,objective.destination);ship.disabled=false;
      // A gate hop ends when the ward has gone through its vortex with the pilot's jump (ward-gate.mjs); this controlled fixture marks it through.
      // The real tick, with a real jump, is covered by ward-gate-crossing.test.mjs.
      if(ship.missionRoute?.gateDeparture||wardGateHop(c.run.definitionSnapshot,c.run.node,objective))ship.missionGateDone=true;
    }
  }
  if(objective.type==='disable')for(const ship of findMissionEntities(c.region,c.run,objective.group)){
    ship.disabled=true;ship.hull=Math.max(1,ship.maxHull*.08);ship.shield=0;
  }
  if(objective.type==='destroy')for(const ship of findMissionEntities(c.region,c.run,objective.group)){
    ship.hull=0;ship.destroyed=true;
  }
  if(objective.type==='wait')c.run.elapsed=objective.seconds;
}
function advanceTo(c,target,plan={}){
  for(let attempts=0;attempts<100&&c.run.stage==='active'&&c.run.node!==target;attempts++){
    const node=c.run.definitionSnapshot.nodes[c.run.node];
    if(node.objective.type==='choice'){
      const actions=missionSystemView(c.region,c.pilots[0],missionDefinitions).active.actions;
      const preferred=plan[c.run.node];
      const action=actions.find(item=>item.action==='choose'&&item.enabled&&(!preferred||item.choiceId===preferred));
      assert.ok(action,'No usable story choice at '+c.target.id+'/'+c.run.node);choose(c,action.choiceId);
    }else{achieve(c,node.objective);step(c);}
  }
  if(target)assert.equal(c.run.node,target,c.target.id+' could not reach '+target);
}

test('all 29 authored definitions validate with only the deliberate boundary observation',()=>{
  const expected=['campaign-berth','campaign-passenger','campaign-orders','campaign-refugees','campaign-sanctuary','campaign-nightwatch','campaign-patients','campaign-giants','campaign-witness','campaign-peace','techno-mage-promise','techno-mage-audience','techno-mage-exodus','techno-mage-kindness','telepath-terms','telepath-door','telepath-volunteer','telepath-home','culture-elder','culture-body','culture-house','culture-remembrance','civilian-foundry','civilian-freight','civilian-ore-order','civilian-tungsten-order','credential-haven','credential-vorlon','credential-shadow'];
  assert.deepEqual(validateMissionDefinitions(missionDefinitions).map(item=>item.id),expected);
  assert.equal(missionDefinitions.filter(item=>item.kind==='campaign').length,10);
  assert.equal(missionDefinitions.filter(item=>item.kind==='arc').length,14);
  assert.equal(missionDefinitions.filter(item=>item.kind==='contract').length,5);
  const scans=[];
  for(const item of missionDefinitions)for(const node of Object.values(item.nodes)){
    if(node.objective.type==='scan')scans.push(item.id);
    assert.ok(!node.branches?.length||node.objective.type!=='choice','Automatic branches never fire on uncompleted choice objectives');
    if(node.objective.type==='choice')assert.ok(node.choices.some(choice=>!choice.when),'Every decision has a neutral fallback');
  }
  assert.deepEqual(scans,['credential-vorlon']);
});

test('every declared choice, automatic branch and failure edge reaches a terminal in a complete graph walk',()=>{
  let choices=0,failures=0,branches=0,nodes=0;
  for(const item of missionDefinitions){
    const seen=new Set();
    function walk(id,path=new Set()){
      if(['success','failure'].includes(id))return;
      assert.ok(!path.has(id),'Authored story unexpectedly loops: '+item.id+'/'+id);
      seen.add(id);const node=item.nodes[id],nextPath=new Set([...path,id]);
      for(const choice of node.choices??[]){assert.ok(choice.consequence);walk(choice.next,nextPath);}
      for(const branch of node.branches??[])walk(branch.next,nextPath);
      if(node.onSuccess)walk(node.onSuccess,nextPath);
      if(node.onFailure)walk(node.onFailure,nextPath);
    }
    walk(item.start);assert.equal(seen.size,Object.keys(item.nodes).length);
    for(const node of Object.values(item.nodes)){
      choices+=node.choices?.length??0;branches+=node.branches?.length??0;failures+=node.onFailure?1:0;nodes++;
    }
  }
  assert.ok(choices>=110);assert.ok(failures>=30);assert.ok(branches>=3);assert.ok(nodes>=125);
});

test('Santiago news follows the actual clerk handoff while docked, without an empty-space travel checkpoint',()=>{
  const c=context('campaign-orders',1),p=c.pilots[0];
  assert.equal(c.run.node,'collect');assert.equal(p.account.missionCargo,undefined);
  assert.equal(c.target.nodes.crosscheck,undefined);
  move(c,p,'new_harbor',[0,0,540],'harbor');step(c);
  assert.equal(c.run.node,'news');assert.equal(p.docked,true);assert.equal(p.portId,'harbor');
  assert.equal(p.account.missionCargo.id,'orders-record');
  const view=missionSystemView(c.region,p,missionDefinitions).active;
  assert.equal(view.objectiveType,'choice');assert.equal(view.position,undefined);
  assert.ok(view.actions.some(action=>action.choiceId==='independent'&&action.enabled));
  assert.match(view.text,/clerk hands over/);
});

test('first combat waits for the crew launch decision and reports actual member locations',()=>{
 const c=context('campaign-refugees'),[lead,wing]=c.pilots;
 const credits=lead.account.credits;assert.equal(c.target.version,2);
 achieve(c,c.target.nodes.rendezvous.objective);step(c);
 assert.equal(c.run.node,'departure');assert.equal(c.run.groups['relief-raiders'],undefined);
 step(c,8);assert.equal(c.run.node,'departure');assert.equal(lead.account.credits,credits);
 wing.jump={phase:'queued',destination:'narn'};
 const view=missionSystemView(c.region,lead,missionDefinitions).active;
 assert.deepEqual(view.members.map(m=>({systemId:m.systemId,inTransit:m.inTransit})),[{systemId:'narn',inTransit:false},{systemId:'epsilon',inTransit:true}]);
 c.region.get('epsilon').pilots.delete(wing.id);
 const offline=missionSystemView(c.region,lead,missionDefinitions).active.members[1];
 assert.equal(offline.online,false);assert.equal(offline.systemId,undefined);assert.equal(offline.inTransit,undefined);
 assert.equal(missionSystemView(c.region,lead,missionDefinitions).active.actions.find(a=>a.choiceId==='launch').enabled,true);
 choose(c,'launch');assert.equal(c.run.node,'escort');
 assert.equal(findMissionEntities(c.region,c.run,'relief-raiders').length,2);
 assert.equal(findMissionEntities(c.region,c.run,'narn-relief').length,1);
 assert.equal(lead.account.credits,credits);
});

test('all 29 story defaults complete with two enrolled pilots, real cargo consumption and shared receipts',()=>{
  for(const item of missionDefinitions){
    const c=context(item.id);advanceTo(c);
    assert.equal(c.run.stage,'success',item.id+' default failed: '+c.state.notice);
    for(const pilot of c.pilots){
      assert.equal(pilot.account.missionCargo,undefined,item.id+' left cargo behind');
      assert.ok(pilot.account.missionReceipts.some(receipt=>receipt.runId===c.run.id));
    }
    const balances=c.pilots.map(pilot=>pilot.account.credits);step(c,2);
    assert.deepEqual(c.pilots.map(pilot=>pilot.account.credits),balances,'Reward paid twice for '+item.id);
  }
});

test('Iona crosses systems in the same physical ferry, preserving its damage and identity',()=>{
  const c=context('campaign-passenger');choose(c,'counsel');choose(c,'observer');
  const first=findMissionEntities(c.region,c.run,'iona-departure')[0];
  const id=first.id;first.hull=Math.max(1,first.maxHull-7);
  const hp=first.hull;
  achieve(c,c.run.definitionSnapshot.nodes.depart.objective);step(c);
  assert.equal(c.run.node,'crossing');assert.equal(c.run.groups['iona-departure'].systemId,'epsilon');
  const arrived=findMissionEntities(c.region,c.run,'iona-departure')[0];
  assert.equal(arrived.id,id);assert.equal(arrived.hull,hp);
  assert.ok(!c.region.get('new_harbor').traffic.some(ship=>ship.id===id));
  assert.equal(c.region.get('epsilon').traffic.filter(ship=>ship.id===id).length,1);
});

test('destroying the cutter after promising disable fails instead of manufacturing an intact archive',()=>{
  const c=context('campaign-nightwatch');choose(c,'protect');advanceTo(c,'disableCutter');
  const cutter=findMissionEntities(c.region,c.run,'nightwatch-cutter')[0];
  cutter.destroyed=true;cutter.hull=0;step(c);
  assert.equal(c.run.node,'exposed');choose(c,'record');
  assert.equal(c.run.stage,'failure');assert.equal(c.state.flags['nightwatch-evidence'],false);
});

test('sanitized testimony reaches the refused-signature outcome rather than the honest hearing',()=>{
  const c=context('campaign-witness');choose(c,'sanitize');advanceTo(c,'unsigned');choose(c,'accept');
  assert.equal(c.run.stage,'success');assert.equal(c.state.flags['hearing-honest'],false);assert.equal(c.state.year,2262);
});

test('local hearing preserves testimony choices, archive supplement and finale eligibility',()=>{
  for(const [choice,value,fee] of [['full','full',410],['protect','protected',410],['sanitize','sanitized',450]]){
    const c=context('campaign-witness');c.state.flags['nightwatch-evidence']=true;
    c.state.resolved=c.state.resolved.filter(id=>id!=='campaign-peace');
    assert.equal(c.target.version,2);assert.equal(c.target.contact.systemId,'epsilon');
    choose(c,choice);assert.equal(c.pilots[0].account.missionCargo,undefined);
    advanceTo(c,choice==='sanitize'?'unsigned':'corroborated');
    choose(c,choice==='sanitize'?'accept':'close');
    assert.equal(c.state.flags['rusk-testimony'],value);assert.equal(c.state.flags['hearing-honest'],choice!=='sanitize');
    assert.equal(c.pilots[0].account.credits,1000+fee);assert.equal(c.pilots[1].account.credits,1000+fee);
    assert.equal(c.state.year,2262);assert.ok(c.state.resolved.includes('campaign-witness'));
    assert.ok(missionSystemView(c.region,c.pilots[0],missionDefinitions).offers.some(o=>o.id==='campaign-peace'&&o.eligible));
  }
});

test('ward transfer requires delivery and interception and immediately fails if the ward is lost',()=>{
  const waiting=context('campaign-patients');advanceTo(waiting,'triage');
  const waitingWard=findMissionEntities(waiting.region,waiting.run,'ward-carrier')[0];waitingWard.hull=0;waitingWard.destroyed=true;step(waiting);
  assert.equal(waiting.run.node,'lost','ward loss during the launch decision must not wait for a choice');
  for(const [choice,fee] of [['guarded',320],['urgent',380]]){
    const c=context('campaign-patients');c.region.get('copper_exchange').missionPrices={'medical-supplies':0.97};advanceTo(c,'triage');choose(c,choice);
    const node=c.run.definitionSnapshot.nodes[choice];
    const enemy=findMissionEntities(c.region,c.run,node.objective.objectives[1].group)[0];
    enemy.hull=0;enemy.destroyed=true;step(c);
    assert.equal(c.run.node,choice,'interception alone must not deliver the cargo');
    move(c,c.pilots[0],'copper_exchange',[0,0,0],'copper_exchange-port');step(c);
    assert.equal(c.run.node,'aftermath');choose(c,'settle');
    assert.equal(c.pilots[0].account.credits,1000+fee);assert.equal(c.state.flags['patients-survived'],true);
    assert.equal(c.region.get('copper_exchange').missionPrices['medical-supplies'],0.85);
    const lost=context('campaign-patients');advanceTo(lost,'triage');choose(lost,choice);
    const ward=findMissionEntities(lost.region,lost.run,'ward-carrier')[0];ward.hull=0;ward.destroyed=true;step(lost);
    assert.equal(lost.run.node,'lost');choose(lost,'answer');
    assert.equal(lost.run.stage,'failure');assert.equal(lost.state.flags['patients-survived'],false);
    assert.equal(lost.region.get('copper_exchange').missionPrices?.['medical-supplies'],undefined);
  }
  const prior=context('campaign-patients');prior.region.get('copper_exchange').missionPrices={'medical-supplies':0.97};
  advanceTo(prior,'triage');choose(prior,'guarded');
  const ward=findMissionEntities(prior.region,prior.run,'ward-carrier')[0];ward.hull=0;ward.destroyed=true;step(prior);choose(prior,'answer');
  assert.equal(prior.region.get('copper_exchange').missionPrices['medical-supplies'],0.97,'failure preserves an existing price');
});

test('finale pursuers approach from outside weapon range and can still damage the witness carrier',t=>{
  const c=context('campaign-peace');advanceTo(c,'disable');
  const courier=findMissionEntities(c.region,c.run,'false-flag-courier')[0];
  Object.assign(courier,{disabled:true,hull:1,shield:0});
  // Recorded pilot positions from the failed two-pilot protect transition; this is a controlled simulation, not a replay.
  move(c,c.pilots[0],'copper_exchange',[2983,-20,1702]);
  move(c,c.pilots[1],'copper_exchange',[2609,-49,2175]);step(c);
  assert.equal(c.run.node,'protect');
  const ward=findMissionEntities(c.region,c.run,'peace-witnesses')[0];
  const attackers=findMissionEntities(c.region,c.run,'witness-silencers');
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
  assert.equal(attackers.length,2);
  for(const attacker of attackers){
    assert.ok(distance(attacker,ward)>fleetWeapons.sentriParticle.range,'a pursuer spawned inside weapon range');
    assert.ok(c.pilots.some(pilot=>distance(attacker,pilot)<2500),'a pursuer cannot activate near the recorded pilots');
  }
  const health=ward.hull+ward.armor+ward.shield;let firstDamage=null,defeat=null;
  for(let tick=1;tick<=3600&&c.run.node==='protect';tick++){
    tickRegion(c.region,1/30);step(c,1/30);
    if(firstDamage===null&&ward.hull+ward.armor+ward.shield<health)firstDamage=tick/30;
    if(ward.destroyed||ward.hull<=0)defeat=tick/30;
  }
  assert.notEqual(firstDamage,null,'pursuers never damaged the carrier in the controlled simulation');
  t.diagnostic('Controlled idle-pilot simulation: first carrier damage '+firstDamage+' s; '+(defeat===null?'no carrier defeat observed':'carrier defeat '+defeat+' s')+'.');
});

// (The 'finale pursuit' flight check followed the tuned protect node of the live campaign-peace mission, retired into 5.2 Movements of Fire and Shadow on 2026-12-03; chapter5.test.mjs covers 5.2.)
test('upfront tenancy costs the choosing pilot, rejects insufficient funds and leaves a free fallback',()=>{
  const c=context('techno-mage-exodus'),[lead,wing]=c.pilots;
  lead.account.credits=0;
  assert.equal(missionOrder(c.region,lead,{action:'choose',runId:c.run.id,choiceId:'tenancy'},missionDefinitions),false);
  assert.equal(c.run.node,'home');assert.equal(lead.account.credits,0);assert.equal(wing.account.credits,1000);
  choose(c,'tenancy',wing);assert.equal(wing.account.credits,955);assert.equal(lead.account.credits,0);
  assert.ok(definition('techno-mage-exodus').nodes.home.choices.some(choice=>choice.id==='bond'&&!choice.effects.some(effect=>effect.type==='credits'&&effect.amount<0)));
});

test('later-year transitions are recorded on both success and authored failure exits',()=>{
  for(const [id,expected] of [['campaign-orders',2259],['campaign-sanctuary',2260],['campaign-patients',2261],['campaign-witness',2262]]){
    const c=context(id);advanceTo(c);assert.equal(c.state.year,expected);
    if(id==='campaign-witness')continue; // The local hearing has no cargo-loss route.
    const failed=context(id);
    // Each of these era transitions has a real cargo-loss path from its first delivery.
    advanceTo(failed,id==='campaign-orders'?'declared':id==='campaign-sanctuary'?'declared':'guarded');
    delete failed.pilots[0].account.missionCargo;step(failed);advanceTo(failed);
    assert.equal(failed.run.stage,'failure');assert.equal(failed.state.year,expected,id+' failure stalled the chronology');
    assert.ok(failed.state.resolved.includes(id));assert.ok(!failed.state.completed.includes(id));
  }
});

test('abandoning authored year transitions advances the next offer without inventing outcomes',()=>{
  for(const [id,next,year] of [['campaign-orders','campaign-refugees',2259],['campaign-sanctuary','campaign-nightwatch',2260],['campaign-patients','campaign-giants',2261],['campaign-witness','campaign-peace',2262]]){
    const c=context(id);c.state.resolved=c.state.resolved.filter(value=>value!==next);
    const before=structuredClone(c.state.flags);
    for(const pilot of c.pilots)assert.ok(missionOrder(c.region,pilot,{action:'abandon',runId:c.run.id},missionDefinitions));
    assert.equal(c.run.stage,'failure');assert.equal(c.state.year,year);assert.ok(c.state.resolved.includes(id));
    assert.ok(!c.state.completed.includes(id));assert.deepEqual(c.state.flags,before);
    assert.ok(missionSystemView(c.region,c.pilots[0],missionDefinitions).offers.some(offer=>offer.id===next&&offer.eligible));
  }
});

test('Iona absence cannot unlock later advocacy and profitable final silence has no commission stock grant',()=>{
  const c=context('campaign-patients');c.state.flags['iona-alive']=false;c.state.flags['iona-trust']=true;
  advanceTo(c,'triage');
  const action=missionSystemView(c.region,c.pilots[0],missionDefinitions).active.actions.find(item=>item.choiceId==='iona');
  assert.equal(action.enabled,false);
  const finale=definition('campaign-peace');
  assert.deepEqual(finale.nodes.settle.choices.map(choice=>choice.id),['open','private','sell']);
  for(const choice of finale.nodes.settle.choices)assert.ok(!choice.effects.some(effect=>effect.type==='stock'&&effect.hullId==='white-star'));
});

const priorSuccessFlags={
  'dockworkers-trust':true,'rusk-record':'independent','rusk-evidence-survived':true,
  'iona-alive':true,'iona-trust':true,'clinic-open':true,'narn-relief-survived':true,
  'nightwatch-evidence':true,'mage-promise':'honest','mage-audience':'consent',
  'mage-family-safe':true,'telepath-volunteers':'independent','volunteer-transport-safe':true,
  'narn-niece-trust':true
};
function failObjective(c,node){
  const item=node.objective;
  if(node.failWhen?.groupDestroyed&&item.type==='choice')for(const ship of findMissionEntities(c.region,c.run,node.failWhen.groupDestroyed)){ship.hull=0;ship.destroyed=true;}
  else if(item.type==='all'&&item.objectives.some(child=>['deliver','smuggle'].includes(child.type)))delete c.pilots[0].account.missionCargo;
  else if(['deliver','smuggle'].includes(item.type))delete c.pilots[0].account.missionCargo;
  else if(['escort','disable'].includes(item.type))for(const ship of findMissionEntities(c.region,c.run,item.group)){
    ship.hull=0;ship.destroyed=true;
  }
  else if(node.timeout){c.run.elapsed=node.timeout;if(node.clockFrom)c.run.clockStart=0;}// a clock that waits for lift-off is staged as already running
  else throw Error('No meaningful failure injection for '+c.target.id+'/'+c.run.node);
}
function replayVariant(id,plan,flags){
  const c=context(id);Object.assign(c.state.flags,flags);
  // The prior-success fixture includes the successful protection outcome, not just its initial intent flag.
  if(id==='techno-mage-exodus'&&flags===priorSuccessFlags)c.state.completed.push('techno-mage-audience');
  let cursor=0;
  for(let attempts=0;attempts<150&&c.run.stage==='active';attempts++){
    const node=c.run.definitionSnapshot.nodes[c.run.node];
    if(node.objective.type==='choice'){
      const available=missionSystemView(c.region,c.pilots[0],missionDefinitions).active.actions.filter(item=>item.action==='choose'&&item.enabled);
      if(cursor===plan.length)return {frontier:[...available.map(item=>({kind:'choice',node:c.run.node,id:item.choiceId})),...(node.onFailure?[{kind:'objective',node:c.run.node,outcome:'failure'}]:[])]};
      const token=plan[cursor++];assert.equal(token.node,c.run.node);
      if(token.kind==='objective'){assert.equal(token.outcome,'failure');failObjective(c,node);step(c);}
      else {assert.equal(token.kind,'choice');choose(c,token.id);}
    }else{
      let outcome='success';
      if(node.onFailure){
        if(cursor===plan.length)return {frontier:['success','failure'].map(value=>({kind:'objective',node:c.run.node,outcome:value}))};
        const token=plan[cursor++];assert.equal(token.node,c.run.node);assert.equal(token.kind,'objective');outcome=token.outcome;
      }
      if(outcome==='failure')failObjective(c,node);else achieve(c,node.objective);step(c);
    }
  }
  assert.notEqual(c.run.stage,'active',id+' has a stuck authored path');
  assert.equal(cursor,plan.length);assert.ok(c.state.resolved.includes(id));
  if(c.run.stage==='failure')assert.ok(!c.state.completed.includes(id));
  for(const pilot of c.pilots){
    assert.equal(pilot.account.missionCargo,undefined,id+' left mission cargo on a terminal path');
    assert.ok(pilot.account.credits>=0,id+' produced negative funds');
    assert.ok(c.run.rewardCredits>=0,id+' produced a negative terminal reward');
    assert.ok(pilot.account.missionReceipts.some(receipt=>receipt.runId===c.run.id));
  }
  if(id==='campaign-peace'){
    const ending=c.run.history.find(item=>['open','private','sell'].includes(item.choice));
    const earns=c.run.stage==='success'&&['open','private'].includes(ending?.choice);
    assert.equal(rangerQualified(c.pilots[0].account),earns,'White Star commission qualified an unearned ending');
    if(ending)assert.equal(c.state.flags['peace-outcome'],ending.choice==='open'?'accountable':ending.choice==='private'?'protected':'bought');
  }
  return {terminal:c.run.stage};
}

test('every authored choice and failure edge executes in neutral and prior-success relationship variants',t=>{
  const choices=new Set(),failureEdges=new Set();let terminals=0;
  for(const item of missionDefinitions)for(const flags of [{},priorSuccessFlags]){
    const queue=[[]];
    while(queue.length){
      const plan=queue.pop(),result=replayVariant(item.id,plan,flags);
      if(result.frontier)for(const token of result.frontier){
        if(token.kind==='choice')choices.add(item.id+'/'+token.node+'/'+token.id);
        if(token.kind==='objective'&&token.outcome==='failure')failureEdges.add(item.id+'/'+token.node);
        queue.push([...plan,token]);
      }else terminals++;
    }
  }
  const expectedChoices=missionDefinitions.reduce((sum,item)=>sum+Object.values(item.nodes).reduce((n,node)=>n+(node.choices?.length??0),0),0);
  const expectedFailures=missionDefinitions.reduce((sum,item)=>sum+Object.values(item.nodes).filter(node=>node.onFailure).length,0);
  assert.equal(choices.size,expectedChoices);assert.equal(failureEdges.size,expectedFailures);assert.ok(terminals>150);
  t.diagnostic(terminals+' terminal variants; '+choices.size+' unique choices; '+failureEdges.size+' authored failure edges executed.');
});

test('the evacuation guarantee distinguishes one surviving ship from two',()=>{
  for(const [promise,expected] of [['both','loss'],['some','reception']]){
    const c=context('campaign-giants');advanceTo(c,promise,{window:promise});
    const ships=findMissionEntities(c.region,c.run,'zagros-evacuees');assert.equal(ships.length,2);
    ships[0].destroyed=true;ships[0].hull=0;
    const destination=c.run.definitionSnapshot.nodes[promise].objective.destination;
    [ships[1].x,ships[1].y,ships[1].z]=destination;move(c,c.pilots[0],'zagros',destination);step(c);
    assert.equal(c.run.node,expected);
  }
});

test('a new world can resolve every main episode sequentially on all-success and all-cargo-or-convoy-failure routes',()=>{
  const main=missionDefinitions.filter(item=>item.kind==='campaign');
  for(const outcome of ['success','failure']){
    let savedYear=2258,prior=[];
    for(const item of main){
      const c=context(item.id);c.state.year=savedYear;c.state.resolved=[...prior];
      assert.ok(savedYear>=item.requirements.minYear&&savedYear<=(item.requirements.maxYear??2262),item.id+' inaccessible after '+outcome);
      if(outcome==='success')advanceTo(c);
      else{
        // Resolve through actual objective loss where available, not a fabricated successful handoff.
        for(let tries=0;tries<100&&c.run.stage==='active';tries++){
          const node=c.run.definitionSnapshot.nodes[c.run.node];
          if(node.objective.type==='choice'){
            const actions=missionSystemView(c.region,c.pilots[0],missionDefinitions).active.actions;
            choose(c,actions.find(action=>action.action==='choose'&&action.enabled).choiceId);
          }else if(node.onFailure){failObjective(c,node);step(c);}
          else{achieve(c,node.objective);step(c);}
        }
      }
      assert.notEqual(c.run.stage,'active');savedYear=c.state.year;prior.push(item.id);
    }
    assert.equal(savedYear,2262);
  }
});

function jumpActual(c,destination){
  const pilot=c.pilots[0],source=locate(c.region,pilot.id);
  // Gate staging: start on the staging slot so the jump leaves at once (the flight to the slot is covered in gate-pilot-transit.test.mjs).
  placeAtSlot(source,pilot);
  requestJump(source,pilot.id,{destination});assert.equal(pilot.gateStage?.destination,destination);
  for(let tick=0;tick<1200&&(pilot.jump||pilot.gateStage);tick++){tickRegion(c.region,1/30);step(c,1/30);}
  assert.equal(locate(c.region,pilot.id).systemId,destination);assert.ok(!pilot.jump&&!pilot.gateStage,'Gate transit did not finish');
}

test('covert routes survive actual gate arrival, detect a direct-lane approach and permit a wider route',()=>{
  const rows=[
    ['campaign-orders','quiet',{news:'independent'},['epsilon']],
    ['campaign-sanctuary','quiet',{terms:'quiet'},['new_harbor']],
    ['telepath-door','quiet',{scope:'private'},['new_harbor','wayfarer']],
    ['telepath-home','quiet',{charter:'anonymous'},['copper_exchange']]
  ];
  for(const [id,nodeId,plan,path]of rows)for(const approach of ['direct','wide']){
    const c=context(id);advanceTo(c,nodeId,plan);
    for(const stop of path)jumpActual(c,stop);
    assert.equal(c.run.node,nodeId,id+' detected before an avoidable approach existed');
    assert.ok(!c.pilots[0].account.missionCargo.detected);
    const objective=c.run.definitionSnapshot.nodes[nodeId].objective;
    const guard=findMissionEntities(c.region,c.run,objective.detectorGroup)[0],world=locate(c.region,c.pilots[0].id);
    assert.ok(guard&&!guard.missionHostile);assert.equal(objective.detectionRadius,420);
    // Sample the actual lane geometry after the real jump. This tests proximity and inspection,
    // while deliberately avoiding a claim that a human flew either course through a browser.
    // Scanners hunt (2026-11-28): a wide route has to be wide and fast (150 m per half second is a pilot at 300 m/s).
    // The lane runs from the arrival gate to the berth, whichever way the gate is turned; a wide route runs 3 km to one side of it.
    const berth=world.sites.find(site=>site.id===objective.portId),from=[c.pilots[0].x,c.pilots[0].y,c.pilots[0].z];
    const toBerth=[berth.x-from[0],berth.y-from[1],berth.z-from[2]],length=Math.hypot(...toBerth),lane=toBerth.map(v=>v/length);
    const side=[-lane[2],0,lane[0]],sideLength=Math.hypot(...side),offset=approach==='direct'?0:3000;
    const laneAt=distance=>[from[0]+lane[0]*distance+side[0]/sideLength*offset,80+lane[1]*distance,from[2]+lane[2]*distance+side[2]/sideLength*offset];
    for(let distance=0;distance<length-650&&c.run.node===nodeId;distance+=approach==='direct'?50:150){
      move(c,c.pilots[0],world.systemId,laneAt(distance));step(c,.5);
    }
    if(approach==='direct'){
      assert.notEqual(c.run.node,nodeId,id+' direct lane never reached its named detector');
      assert.equal(c.pilots[0].account.missionCargo.detected,true);
      const heat=c.pilots[0].account.localHeat?.[world.systemId];assert.equal(heat,1);
      step(c);assert.equal(c.pilots[0].account.localHeat[world.systemId],heat);
    }else{
      assert.equal(c.run.node,nodeId);assert.ok(!c.pilots[0].account.missionCargo.detected);
      move(c,c.pilots[0],world.systemId,[berth.x-lane[0]*650,80,berth.z-lane[2]*650],objective.portId);step(c);
      assert.notEqual(c.run.node,nodeId);assert.equal(c.pilots[0].account.missionCargo,undefined);
    }
  }
});

test('a fresh world offers the first campaign story at both zero and high combat records, and no other episode',()=>{
  for(const kills of [0,100000]){
    const region=createRegion();
    const world=region.get('epsilon');addPilot(world,'fresh','New captain');
    const pilot=world.pilots.get('fresh');Object.assign(pilot,{docked:true,portId:'station'});
    pilot.account.combatRecord={kills};
    const state=initializeMissionSystem(region,missionDefinitions),view=missionSystemView(region,pilot,missionDefinitions);
    assert.equal(state.year,2258);
    const offers=view.offers.filter(item=>item.kind==='campaign');assert.deepEqual(offers.map(item=>item.id),['campaign-berth']);assert.equal(offers[0].eligible,true);
    assert.ok(!pilot.account.missionReceipts?.length,'A new world fabricated a paid quest receipt');
    assert.deepEqual(view.offers.filter(item=>item.kind==='arc').map(item=>item.id).sort(),['civilian-foundry','culture-elder','techno-mage-promise','telepath-terms'].sort(),'A new captain sees future-era arcs too early');
  }
});


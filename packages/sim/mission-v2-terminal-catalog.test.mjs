import assert from 'node:assert/strict';
import {test} from 'node:test';
import {missionDefinitions as authored} from '../../content/missions/index.mjs';
import {generateMissionContracts} from './mission-contracts.mjs';
import {createRegion} from './regional.mjs';
import {addPilot} from './flight.mjs';
import {initializeMissionSystem,missionOrder,advanceMissionSystem,missionSystemView} from './mission-system.mjs';
import {findMissionEntities,wardGateHop} from './mission-scenarios.mjs';
import {attachMissionRewardAdapter} from '../../apps/server/mission-reward-adapter.mjs';
import {collectSharedRewards} from './mission-shared-rewards.mjs';
import {accountConsequences,applyAccessChanges,applyContactChanges} from './consequences.mjs';
import {psiRecord} from './psi-heat.mjs';
import {testMissionPredicate} from './mission-graph.mjs';
import {boardPirate,advanceBoarding} from './boarding.mjs';
import {landWard,satisfyDefense} from './mission-autoplay-support.mjs';
import {whereIs} from './venue-word-where.mjs';
import {caseUses} from './venue-word-core.mjs';
import {venueWord} from '../../content/systems/venue-word.mjs';
const generated=[],privateWork=[];
for(let epoch=0;epoch<2;epoch++)for(const def of generateMissionContracts('v2-walk',2260,epoch)){
 const rows=def.contract.relationship?privateWork:generated;if(!rows.some(row=>row.contract.variant===def.contract.variant&&row.contract.twist===def.contract.twist))rows.push(def);// every twist of an intercept as well
}
const missionDefinitions=[...authored,...generated];
// Independently transcribed from the accepted collection-policy table; `space`
// includes the contract's later field-outcome simplification.
const sites={
 'ch1-firing-line':{'log':'epsilon/station'},'ch1-mind-war':{'ashore':'wayfarer/wayfarer-port'},'ch1-chrysalis':{'record':'epsilon/station'},'side-foundry':{'price':'epsilon/surface'},'side-elder':{'rite':'epsilon/station'},
 'ch2-geometry':{'navlog':'epsilon/station'},'ch2-coming-of-shadows':{'thanks':'epsilon/station'},'ch2-twilight':{'fall':'epsilon/station'},
 'side-missing':{'sera':'wayfarer/wayfarer-port','answer':'farpoint_relay/farpoint_relay-port'},'side-body':{'settle':'epsilon/station','claimed':'epsilon/station'},'side-kindness':{'gift':'farpoint_relay/farpoint_relay-port','giftShot':'farpoint_relay/farpoint_relay-port'},
 // 2026-12-04: a compact is one pilot's own scene at the broker's berth, so it settles at once (no empty claims for other seats).
 'compact-vorlon':{'offer':'space'},'compact-vorlon-break':{'reckoning':'space'},'compact-vorlon-quill':{'offer':'space'},'compact-vorlon-quill-break':{'reckoning':'space'},'compact-shadow':{'offer':'space'},'compact-shadow-break':{'reckoning':'space'},
 'ch3-severed-dreams':{'deported':'epsilon/station'},'ch3-ship-of-tears':{'manifest':'epsilon/station',},'ch3-shadow-dancing':{'sorelDebrief':'epsilon/station','sorelRecoveryDebrief':'epsilon/station','civilianDebrief':'epsilon/station','vafter':'silent_spire/silent_spire-port','nafter':'silent_spire/silent_spire-port',},'side-pier':{'vote':'new_harbor/harbor',},'side-quiet-road':{'told':'farpoint_relay/farpoint_relay-port'},
 // The chapter 3 Ranger side arc (2026-12-11): both Quiet Cargo endings land at Minbar; The Long Watch ends with Delenn on Babylon 5.
 'ranger-quiet-cargo':{'arrived':'minbar/minbar-port','lateArrival':'minbar/minbar-port'},'ranger-long-watch':{'jump':'epsilon/station'},
 // Chapters 4 and 5 (2026-12-03): they replace the retired Giants, Witness, Peace, telepath-home and remembrance rows; same finishes as coop-policy.mjs.
 'ch4-apotheosis':{'count':'epsilon/station'},'ch4-long-night':{'councilEnd':'narn/narn-surface','lineEnd':'copper_exchange/copper_exchange-port'},'ch4-into-the-fire':{'quiet':'copper_exchange/copper_exchange-port'},
 'sleeping-in-light':{'dark':'space'},// flown apart from the campaign; it ends where the pilot is
 'side-proxima':{'welcome':'proxima/proxima-port'},'side-endgame':{'testimony':'epsilon/station'},
 'ch5-cheap-seats':{'mess':'epsilon/station'},'ch5-tragedy':{'caught':'epsilon/station','ashore':'wayfarer/wayfarer-port','ward':'wayfarer/wayfarer-port','handover':'epsilon/station'},'ch5-movements':{'registry':'selari_crossing/selari_crossing-port','settled':'selari_crossing/selari_crossing-port'},
 'ch5-objects-at-rest':{'frameLast':'epsilon/station'},'side-remembrance':{'night':'epsilon/station'},
 'ch5-no-answer':{'report':'epsilon/station','family':'centauri_prime/centauri_prime-port'},'side-tuesday':{'crates':'epsilon/station'},'side-yedor-roof':{'closeList':'minbar/minbar-port','closeQuick':'minbar/minbar-port'},'side-kiln-street':{'closeWait':'epsilon/station','closeFire':'epsilon/station'},'side-raider-yard':{'chair':'wayfarer/wayfarer-port'},'side-mars-air':{'board':'sol/sol-port'},'side-cradles':{'plates':'crestfall_estate/crestfall_estate-port'},
 'culture-house':{'acknowledge':'copper_exchange/copper_exchange-port'},// 2026-12-04: the acknowledge card is a debrief at the giver's berth, so it settles there
 'corps-stand-down':{'terms':'copper_exchange/copper_exchange-port'},
 'convoy-clinic-stock':{'receipt':'copper_exchange/copper_exchange-port'},'convoy-zagros':{'delivered':'copper_exchange/copper_exchange-port'},'convoy-valens-ledger':{'answer':'copper_exchange/copper_exchange-port'},
 'debt-offer-shadow':{'terms':'space'},'debt-offer-vorlon':{'terms':'space'},'the-debt-comes-due':{'call':'space'},'a-necessary-silence':{'call':'space'},'the-corps-remembers':{'call':'space'}
};
const definition=id=>missionDefinitions.find(item=>item.id===id);
// Word of mouth: every pilot holds all the word there is (the third answers are locked behind it), unless a test says otherwise.
function context(id,year,compact,noWord){
 const target=definition(id),region=createRegion(),world=region.get(target.contact.systemId);attachMissionRewardAdapter(region);region.missionOnline=new Set();
 for(let i=0;i<3;i++){const id='pilot-'+i;addPilot(world,id,'Pilot '+i);const p=world.pilots.get(id);p.legalId='seat-'+i;Object.assign(p,{docked:true,portId:target.contact.portId,x:0,y:0,z:0,speed:0});p.account.credits=1000;region.missionOnline.add(p.legalId);}
 const pilots=[...world.pilots.values()],state=initializeMissionSystem(region,missionDefinitions);
 // P7: a call mission is offered only to a pilot whose debt has come due, so the fixture gives every pilot one.
 if(target.requirements.debt)for(const p of pilots)accountConsequences(p.account).debts=[{id:'fixture',patron:target.requirements.debt.patron,kind:target.requirements.debt.patron==='psi'?'bribe':'favor',boon:'x',issuedYear:2258,brokerId:'gorash_supply_broker',due:{afterRuns:1},runsLeft:0,status:'called',callMission:id,runId:'fixture',renegotiated:0}];
 // P8: offers gated on access, contact trust or Psi Corps heat get a pilot who meets the gate exactly (every choice stays enabled).
 for(const p of pilots){
  if(!noWord)p.account.word={held:Object.fromEntries(venueWord.map(piece=>[piece.id,{at:2258}])),
    cases:Object.fromEntries(caseUses(target.requirements.when).map(({id})=>[id,{tries:0,hints:[],solved:'right',at:2258}]))};// a mission that a case opens
  if(compact)(p.account.patrons??={}).compact=compact;
  if(target.requirements.contractLevel)p.account.contractLevel=target.requirements.contractLevel;
  if(target.requirements.contractWork)(p.account.contractsDone??={})[target.requirements.contractWork.issuer]=target.requirements.contractWork.min;
  if(target.requirements.access)applyAccessChanges(p.account,[{kind:'access',...target.requirements.access,grant:true}]);
  if(target.requirements.contactTrust)applyContactChanges(p.account,[{contactId:target.requirements.contactTrust.id,trust:target.requirements.contactTrust.min}]);
  if(target.requirements.psiHeat){const record=psiRecord(p.account);record.heat=target.requirements.psiHeat.min;record.yearSeen=year??target.requirements.minYear??2258;}
  // P5 compact scenes: a broker's gate (pull 12 or the lead from 2260), or the compact a break scene needs.
  if(target.kind==='compact'){p.account.pull={order:20,ambition:20};if(target.requirements.compact&&target.requirements.compact!=='none')(p.account.patrons??={}).compact=target.requirements.compact;}
 }
 state.year=year??target.requirements.minYear??2258;state.resolved=missionDefinitions.filter(row=>row.id!==id&&row.id!==target.requirements.when?.not?.resolved).map(row=>row.id);/* a job that closes once another mission is resolved */state.completed=[...(target.requirements.completed??[])];
 if(target.offer?.by==='Neris Quill')state.flags['canon.koshDead']=true;// she brokers the Vorlon compact only after Kosh's death
 assert.ok(missionOrder(region,pilots[0],{action:'accept',missionId:id,offerRevision:state.worldRevision},missionDefinitions),state.notice);const run=state.runs.at(-1);
 assert.ok(missionOrder(region,pilots[1],{action:'helpAndTrack',runId:run.id,runRevision:run.revision},missionDefinitions),state.notice);return {region,state,run,pilots,target};}
function move(c,pilot,systemId,position=[0,0,0],portId=null){
  for(const world of c.region.values())world.pilots.delete(pilot.id);
  c.region.get(systemId).pilots.set(pilot.id,pilot);
  Object.assign(pilot,{x:position[0],y:position[1],z:position[2],docked:!!portId,portId,speed:0});
}
function choose(c,id,pilot=c.pilots[0]){
  const node=c.run.definitionSnapshot.nodes[c.run.node];
  if(node.departureChoice||node.requirePresence){
    move(c,pilot,node.at.systemId,[0,0,0],node.at.portId);
    if(node.departureChoice)assert.ok(missionOrder(c.region,pilot,{action:'requestDeparture',runId:c.run.id,runRevision:c.run.revision},missionDefinitions),c.region.missionGraph.notice);
  }
  assert.ok(missionOrder(c.region,pilot,{action:'choose',runId:c.run.id,runRevision:c.run.revision,choiceId:id},missionDefinitions),c.state.notice);
}
function step(c,seconds=.05){advanceMissionSystem(c.region,seconds,missionDefinitions);}
// Controlled server-state fixtures exercise authoring and shared runtime transitions. They are
// deliberately not described as a complete manual flight playthrough or combat-balance evidence.
// `path` names the leaf as the client does ('0', or '0.<i>' inside `all`): a scan inside a compound objective is started with that id.
function achieve(c,objective,path='0'){
  if(objective.type==='all'){objective.objectives.forEach((child,i)=>achieve(c,child,path+'.'+i));return;}
  if(objective.type==='any'){for(const child of objective.objectives)achieve(c,child);return;}
  if(objective.type==='travel')move(c,c.pilots[0],objective.systemId,objective.position);
  if(objective.type==='defend')satisfyDefense(c.region,c.pilots[0],c.run,objective);
  if(objective.type==='supply'){const a=c.pilots[0].account;if(objective.commodityId==='ore')a.ore=objective.quantity;else if(objective.commodityId==='pressure-seals')a.crates=objective.quantity;else (a.commodityCargo??={})[objective.commodityId]=objective.quantity;move(c,c.pilots[0],objective.systemId,[0,0,0],objective.portId);}
  if(objective.type==='scan'){const target=objective.group?findMissionEntities(c.region,c.run,objective.group)[0]:null;const pos=target?[target.x,target.y,target.z]:objective.position;move(c,c.pilots[0],objective.systemId,pos);assert.ok(missionOrder(c.region,c.pilots[0],{action:'interact',runId:c.run.id,runRevision:c.run.revision,...(path==='0'?{}:{objectiveId:path})},missionDefinitions));step(c,objective.duration+.1);}
  if(['dock','deliver','smuggle'].includes(objective.type)){
    const lot=c.run.cargo?.[objective.cargo],carrier=lot&&c.pilots.find(p=>p.legalId===lot.carrier);
    const pilot=carrier??(objective.freshArrival&&c.pilots.find(p=>c.run.observedAway?.includes(p.legalId)))??c.pilots[0];
    if(objective.type==='dock'&&objective.freshArrival&&!c.run.observedAway?.includes(pilot.legalId)){
      move(c,pilot,objective.systemId,[0,0,500]);step(c);
    }
    move(c,pilot,objective.systemId,[0,0,0],objective.portId);
  }
  if(objective.type==='recover'){
    const [ship]=findMissionEntities(c.region,c.run,objective.group),world=c.region.get(c.run.groups[objective.group].systemId),wing=c.pilots[1];
    move(c,wing,world.systemId,[ship.x,ship.y,ship.z]);
    boardPirate(world,wing,{action:'plunder',targetId:ship.id},0);
    assert.equal(ship.boardingState,'boarding');
    advanceBoarding(world,undefined,4000);
    assert.equal(ship.boardingState,'recovered');
    assert.equal(wing.account.missionCargo?.id,objective.cargo.id);
    assert.equal(c.pilots[0].account.missionCargo,undefined);
    assert.deepEqual(c.run.recoveryReceipts,[{node:c.run.node,targetId:ship.id,carrier:wing.legalId,generation:wing.account.shipGeneration??0,cargo:objective.cargo.id}]);
  }
  if(objective.type==='escort'){
    move(c,c.pilots[0],objective.systemId,objective.destination);
    for(const ship of findMissionEntities(c.region,c.run,objective.group)){
      landWard(ship,objective.destination);ship.disabled=false;
      if(ship.missionRoute?.gateDeparture||wardGateHop(c.run.definitionSnapshot,c.run.node,objective))ship.missionGateDone=true;// stage the completed crossing; flight is covered separately
    }
  }
  if(objective.type==='disable')for(const ship of findMissionEntities(c.region,c.run,objective.group)){
    ship.disabled=true;ship.hull=Math.max(1,ship.maxHull*.08);ship.shield=0;
  }
  if(objective.type==='board')for(const ship of findMissionEntities(c.region,c.run,objective.group)){ship.disabled=true;ship.plundered=true;}
  if(objective.type==='destroy'||objective.type==='down')for(const ship of findMissionEntities(c.region,c.run,objective.group)){
    ship.hull=0;ship.destroyed=true;
  }
  if(objective.type==='wait'){
    if(objective.position)c.run.holdSeconds=objective.seconds;
    c.run.elapsed=objective.seconds;
    const counted=(objective.until?.any??[objective.until]).find(item=>item?.counter)?.counter;
    if(counted){step(c);c.run.counters[counted.id].value=counted.atLeast;}// a count the pilot has worked up (mission-counter.mjs)
    else if([objective.until,...(objective.until?.any??[])].some(item=>item?.eventFired||item?.heardOut)&&!objective.until.any?.some(item=>item.groupDamaged)){const node=c.run.node;for(let t=0;t<150&&c.run.node===node&&c.run.stage==='active';t+=.5)step(c,.5);}// it ends when its events have played
    else if(objective.until){
      const triggers=objective.until.any??[objective.until],damage=triggers.find(item=>item.groupDamaged);
      assert.ok(damage,c.run.node+': v2 staged wait has a damage outcome');
      const [ship]=findMissionEntities(c.region,c.run,damage.groupDamaged);
      assert.ok(ship,'v2 staged wait has its marked group');
      ship.hull=Math.max(1,ship.maxHull-1);
    }
  }
}
const priorSuccessFlags={
  'ch1.report':true,'ch1.ruskRecord':'copy','ch1.ionaRegistered':false,'ch1.mordenPending':true,'clinic-open':true,'ch2.reliefSurvived':true,
  'nightwatch-evidence':true,'mage-promise':'honest','mage-audience':'consent',
  'mage-family-safe':true,'telepath-volunteers':'independent','volunteer-transport-safe':true,
  'side.elder':'passage'
};
const failGroups=test=>!test?[]:[test.groupDestroyed,test.groupDisabled,test.groupDamaged,...(test.any??test.all??[]).flatMap(failGroups)].filter(Boolean);
// The event a node's failWhen waits for: its ships are hurt past the mark.
function turnFight(c,node){
  const {trigger}=node.events.find(event=>event.id===node.failWhen.eventFired);
  if(trigger.kind==='elapsed'){const at=c.run.node;for(let t=0;t<300&&c.run.node===at&&c.run.stage==='active';t+=.5)step(c,.5);return;}// lost by waiting
  assert.equal(trigger.kind,'hull');
  for(const ship of findMissionEntities(c.region,c.run,trigger.group))Object.assign(ship,{hull:ship.maxHull*trigger.fraction*.8,armor:0,shield:0});
}
// A wait with no time limit is lost only that way.
const onlyTurn=node=>node.objective.type==='wait'&&!node.timeout&&!!node.failWhen?.eventFired;
function failObjective(c,node){
  const item=node.objective;
  if(onlyTurn(node))turnFight(c,node);
  else if(node.failWhen?.cargoLost){const lot=c.run.cargo?.[node.failWhen.cargoLost];delete c.pilots.find(p=>p.legalId===lot?.carrier).account.missionCargo;}
  else if(node.failWhen?.groupDestroyed&&item.type==='choice')for(const ship of findMissionEntities(c.region,c.run,node.failWhen.groupDestroyed)){ship.hull=0;ship.destroyed=true;}
  else if(item.type==='all'&&item.objectives.some(child=>['deliver','smuggle'].includes(child.type)))delete c.pilots[0].account.missionCargo;
  else if(['deliver','smuggle'].includes(item.type)){const lot=c.run.cargo?.[item.cargo];const carrier=c.pilots.find(p=>p.legalId===lot?.carrier);if(carrier){
    if(c.target.id==='ch3-shadow-dancing'&&c.run.node==='sorel')move(c,carrier,'gorash',[0,0,500]);
    delete carrier.account.missionCargo;
  }}
  else if(['escort','disable','board','recover'].includes(item.type))for(const ship of findMissionEntities(c.region,c.run,item.group)){
    ship.hull=0;ship.destroyed=true;
  }
  else if(node.timeout){c.run.elapsed=node.timeout;if(node.clockFrom)c.run.clockStart=0;}// a clock that starts on arrival is staged as started
  // failWhen on a ship group (pier-wayfarer's cutter, credential-vorlon's relay): destroy the watched group.
  else if(failGroups(node.failWhen).length)for(const group of failGroups(node.failWhen)){
    const ships=findMissionEntities(c.region,c.run,group),record=c.run.groups[group];
    for(const ship of ships){ship.hull=0;ship.destroyed=true;}
    // Already gone to safety here (3.1's ward): stage the run in which it was lost on the way.
    if(!ships.length)for(const id of record.ids)record.outcomes[id]={destroyed:true};
  }
  else if(node.failWhen?.eventFired)turnFight(c,node);
  else throw Error('No meaningful failure injection for '+c.target.id+'/'+c.run.node);
}
function replay(id,plan,flags,year,stageFlags,compact){
 const c=context(id,year,compact);Object.assign(c.state.flags,flags);if(flags['ch1.ionaRegistered']===false&&id!=='ch1-mind-war')c.state.completed.push('ch1-mind-war');/* 1.2 succeeded with Iona unregistered */let cursor=0;
 for(let attempts=0;attempts<150&&c.run.stage==='active';attempts++){
  // Deliberately staged legacy/shared-state cases exercise a guard changing
  // between a zero-second scene selection and the later player choice.
  if(stageFlags?.[c.run.node])for(const [key,value] of Object.entries(stageFlags[c.run.node])){
   if(value===undefined)delete c.state.flags[key];else c.state.flags[key]=value;
  }
  const node=c.run.definitionSnapshot.nodes[c.run.node];
  if(node.objective.type==='choice'){
   const available=missionSystemView(c.region,c.pilots[0],missionDefinitions).active.actions.filter(item=>item.action==='choose'&&item.enabled);
   if(cursor===plan.length)return {frontier:[...available.map(item=>({kind:'choice',node:c.run.node,id:item.choiceId})),...(node.onFailure?[{kind:'objective',node:c.run.node,outcome:'failure'}]:[])]};
   const token=plan[cursor++];assert.equal(token.node,c.run.node);if(token.kind==='choice')choose(c,token.id);else{failObjective(c,node);step(c);}
  }else{
   let outcome='success';
   if(node.onFailure||node.onDisabled){
    const outcomes=['success',...(node.onFailure?['failure']:[]),...(node.onDisabled?['disabled']:[])];
    // Expiring an escort with its ward intact can open a different landing
    // scene from the usual destroyed-ward failure.
    // A turn in the middle of a fight: hurt raiders offer to give up (the event the node's failWhen waits for).
    if(node.failWhen?.eventFired&&!onlyTurn(node))outcomes.push('turn');
    if(node.objective.type==='escort'&&node.timeout&&node.failureBranches?.length)outcomes.push('timeout');
    if(node.failureBranches?.some(branch=>branch.when?.groupArrived))outcomes.push('unescorted');// the ward gets there while its escort is somewhere else
    if(cursor===plan.length)return {frontier:outcomes.map(value=>({kind:'objective',node:c.run.node,outcome:value}))};
    const token=plan[cursor++];assert.equal(token.node,c.run.node);outcome=token.outcome;
   }
   const nodeId=c.run.node;
   if(node.enterOnArrival&&c.run.clockStart===undefined){
    const gate=c.region.get(node.enterOnArrival).gate;
    move(c,c.pilots[0],node.enterOnArrival,[gate.x,gate.y,gate.z]);
    step(c);
   }
   if(id==='ch3-shadow-dancing'&&nodeId==='packageLost'){
    const carrier=c.pilots.find(p=>p.legalId===c.run.cargo['morden-package']?.carrier);
    assert.ok(carrier&&c.region.get('gorash').pilots.has(carrier.id)&&!carrier.docked,'the case was lost away from Babylon 5');
    assert.ok(c.run.observedAway.includes(carrier.legalId),'the case carrier must make the fresh arrival');
    step(c);assert.equal(c.run.node,'packageLost','a participant already docked cannot trigger the report');
   }
   if(outcome==='failure')failObjective(c,node);
   else if(outcome==='turn'){
    turnFight(c,node);
    step(c);
   }
   else if(outcome==='timeout'){
    c.run.elapsed=node.timeout;
    if(node.clockFrom)c.run.clockStart=0;
   }
   else if(outcome==='unescorted'){
    const {systemId,destination:[x,y,z],group}=node.objective;
    move(c,c.pilots[0],systemId,[x,y,z]);step(c);
    const [ward]=findMissionEntities(c.region,c.run,group);
    move(c,c.pilots[0],systemId,[ward.x,ward.y,ward.z]);step(c);assert.ok(ward.missionJoined,'it set out with its escort beside it');
    for(const pilot of c.pilots)move(c,pilot,systemId,[x,y+9000,z]);
    for(const ship of findMissionEntities(c.region,c.run,group))landWard(ship,node.objective.destination);
    step(c);step(c);assert.ok(ward.missionArrived);assert.equal(c.run.node,nodeId,'an arrived ward still waits for its escort');
    c.run.elapsed=node.timeout;
   }
   else if(outcome==='disabled'){
    const [ship]=findMissionEntities(c.region,c.run,node.objective.group);
    assert.ok(ship.boardable&&ship.hull>0);
    Object.assign(ship,{disabled:true,hull:1,boardingState:'disabled'});
   }else achieve(c,node.objective);
   step(c);
   if(id==='ch3-shadow-dancing'&&nodeId==='packageLost')assert.equal(c.run.node,'packageLostDebrief','the returning carrier reaches the dockside report');
   if(outcome==='disabled')assert.equal(c.run.node,node.onDisabled);
   if(outcome==='success'&&node.objective.type==='all'){
    const wait=node.objective.objectives.find(item=>item.type==='wait'&&item.until);
    if(wait){
      assert.ok(testMissionPredicate(wait.until,c.state,c.run),id+'/'+nodeId+' records the staged group outcome for its wait predicate');
      assert.notEqual(c.run.node,nodeId,id+'/'+nodeId+' exits after its authored group outcome');
    }
   }
  }
 }
 assert.notEqual(c.run.stage,'active',id+' did not resolve; node '+c.run.node+' notice '+c.state.notice+' cargo '+JSON.stringify(c.run.cargo)+' pilots '+JSON.stringify(c.pilots.map(p=>[p.id,p.legalId,p.portId,p.account.missionCargo])));assert.equal(cursor,plan.length);const history=c.run.history.filter(entry=>entry.node),last=history.at(-1).node;
 let expected=c.run.stage==='failure'?{kind:'atCompletion'}:c.target.completion.success[last];
 if(expected?.kind==='byPreviousNode'){const matched=[...history].reverse().find(entry=>expected.options[entry.node]);expected=expected.options[matched?.node];}
 assert.ok(expected,id+' has no completion policy for '+last);const claims=c.run.rewardV2.frozen.claims;
 if(c.run.stage==='success'){
  const actual=expected.kind==='atCompletion'?'space':expected.systemId+'/'+expected.portId;
  const family='contract-'+id.split('-')[1];let allowed=sites[id]?.[last];
  if(['contract-intercept','contract-strike','contract-favour','contract-convoy','contract-observation','contract-operation'].includes(family))allowed='space';
  if(family==='contract-recovery')allowed=c.target.contact.systemId+'/'+c.target.contact.portId;
  if(family==='contract-delivery'){const objective=c.target.nodes.carry.objective;allowed=objective.systemId+'/'+objective.portId;}
  if(family==='contract-supply'){const objective=c.target.nodes.supply.objective;allowed=objective.systemId+'/'+objective.portId;}
  assert.ok((Array.isArray(allowed)?allowed:[allowed]).includes(actual),id+'/'+last+' violates accepted destination, got '+actual);
 }
 assert.equal(Object.keys(claims).length,3,id+' audience');
 const recovered=last==='sorelRecoveryDebrief',took=c.run.history.some(entry=>entry.choice==='take'),fee=took?400:c.state.flags['ch3.mordenCase']==='refused'?50:0;// Morden pays a captain who took his favour, Garibaldi one who refused it
 if(recovered){
  assert.equal(c.run.stage,'success');
  assert.equal(c.run.cargo['sorel-recovered-case'].delivered,true);
  assert.equal(c.pilots[1].account.missionCargo,undefined);
  assert.ok(c.run.history.some(entry=>entry.choice==='send'));
 }
 for(let i=0;i<c.pilots.length;i++){
  const p=c.pilots[i],claim=claims[p.legalId];
  if(recovered){assert.equal(claim.credits,700+fee);assert.equal(claim.absent,undefined);}
  // Co-op presence (2026-11-28): a pilot away from the result system gets the result screen and its reason, nothing else.
  if(claim.absent){collectSharedRewards(c.region,c.run,p);assert.equal(claim.cashPaid,true,id+' absent claim settles');assert.equal(claim.credits,0);assert.match(p.account.missionResult.absent,/^You weren't in /);continue;}
  assert.equal(claim.worker,i<2||!['contract','compact'].includes(c.target.kind),id+' worker role (every connected pilot joins automatically, owner 2026-12-05)');
  if(!claim.finish.fallbackReason)assert.deepEqual(claim.finish,expected,id+' frozen finish at '+last);
  else{assert.equal(expected.kind,'dock');assert.equal(claim.finish.systemId,expected.fallback.systemId);assert.equal(claim.finish.portId,expected.fallback.portId);}
  if(claim.finish.kind==='dock')move(c,p,claim.finish.systemId,[0,0,0],claim.finish.portId);
  collectSharedRewards(c.region,c.run,p);assert.equal(claim.cashPaid,true,id+' claim cash');
  assert.ok(p.account.sharedMissionReceipts?.some(row=>row.runId===c.run.id),id+' shared receipt');
  assert.equal(Boolean(p.account.missionReceipts?.some(row=>row.runId===c.run.id)),i<2||!['contract','compact'].includes(c.target.kind),id+' worker receipt');
  if(recovered){
   collectSharedRewards(c.region,c.run,p);
   assert.equal(p.account.credits,1700+fee);
   assert.equal(p.account.sharedMissionReceipts.filter(row=>row.runId===c.run.id).length,1);
   assert.equal(p.account.missionReceipts?.filter(row=>row.runId===c.run.id).length??0,i<2||c.target.kind!=='contract'&&c.target.kind!=='compact'?1:0);
  }
 }
 if(c.run.stage==='success')for(const permit of c.target.rewards.permits??[]){
  const helper=c.pilots[1],claim=claims[helper.legalId];assert.ok(!claim.permitsDone.includes(permit),id+' silently consented helper');
  assert.ok(missionOrder(c.region,helper,{action:'consent',runId:c.run.id,runRevision:c.run.revision,permit},missionDefinitions),c.state.notice);
  assert.ok(claim.permitsDone.includes(permit),id+' consent did not grant');
 }
 return {terminal:c.run.stage,last,expected};
}
test('v2 authored and generated branches freeze their disclosed completion and individual claims',t=>{
 assert.ok(authored.length&&generated.length,'both catalogues were walked');
 assert.ok(!generated.some(row=>row.contract.variant==='recovery'),'the old public board still omits recovery');
 assert.equal(privateWork.find(row=>row.contract.variant==='recovery')?.contract.relationship,'mara_venn');
 let terminals=0;const choices=new Set(),failures=new Set(),culture=new Set();
 // todo: the chapter 4 and 5 definitions (combat set pieces, scans, escorts) need failure injection this harness does not have yet; it replays chapters 1-3, sides and arcs.
 // side-quiet-road is a flight under a moving ship until she turns, which a staged state can't stand in for: quiet-road.test.mjs flies every way through it.
 const replayed=missionDefinitions.filter(item=>!(item.chapter>=4)&&item.id!=='side-quiet-road');
 for(const item of replayed)for(const scenario of [
  {flags:{}},{flags:priorSuccessFlags},
  ...(['side-foundry','side-elder'].includes(item.id)?[{flags:{},year:2259}]:[]),
  ...(item.id==='ch3-shadow-dancing'?['vorlon','shadow'].map(compact=>({flags:{},compact})):[]),
  ...(item.id==='culture-house'?[{flags:{'ch1.raiderLog':'garibaldi','side.elder':'passage'}}]:[]),
 ].map(scenario=>item.id.startsWith('ranger-')?{compact:'vorlon',...scenario}:scenario)){// Marcus approaches only Vorlon-compact or order-leaning pilots
  const queue=[[]];while(queue.length){const plan=queue.pop(),result=replay(item.id,plan,scenario.flags,scenario.year,scenario.stageFlags,scenario.compact);if(result.frontier){for(const token of result.frontier){if(token.kind==='choice')choices.add(item.id+'/'+token.node+'/'+token.id);else if(token.outcome==='failure')failures.add(item.id+'/'+token.node);queue.push([...plan,token]);}}else{terminals++;if(item.id==='culture-house'&&result.last==='acknowledge')culture.add(result.expected.systemId+':'+result.expected.portId);}}
 }
 const authoredChoices=replayed.reduce((sum,item)=>sum+Object.values(item.nodes).reduce((n,node)=>n+(node.choices?.length??0),0),0);
 const authoredFailures=replayed.reduce((sum,item)=>sum+Object.values(item.nodes).filter(node=>node.onFailure).length,0);
 const missing=replayed.flatMap(item=>Object.entries(item.nodes).flatMap(([nodeId,node])=>(node.choices??[]).map(choice=>item.id+'/'+nodeId+'/'+choice.id))).filter(key=>!choices.has(key));
 assert.equal(missing.length,0,'Unexercised authored choices: '+missing.join(', '));assert.ok(choices.size>=authoredChoices);assert.ok(failures.size>=authoredFailures);assert.deepEqual([...culture].sort(),['copper_exchange:copper_exchange-port'],'culture-house settles at its debrief berth, the giver (2026-12-04)');
 t.diagnostic(terminals+' controlled terminal variants, '+choices.size+' unique choices, '+failures.size+' failure edges, across '+authored.length+' authored and '+generated.length+' generated definitions. The fixture stages movement and combat outcomes.');
});

// Word of mouth (docs/plans/word-of-mouth.md): the third answers are locked until the pilot has the word; they open on the same run when it arrives.
const wordAnswers=[['ch1-firing-line','report','casting','casting-fault','spur'],['ch1-firing-line','log','receipt','sealed-crates','harbor'],['ch1-chrysalis','question','lastPilot','missing-pilot','wayfarer-port'],['ch1-chrysalis','record','shift','customs-shift-number','wayfarer-port']];
function walkTo(c,target){
 const trace=[c.run.node];
 for(let i=0;i<80&&c.run.node!==target&&c.run.stage==='active';i++){
  const node=c.run.definitionSnapshot.nodes[c.run.node];
  if(node.objective.type==='choice')choose(c,(node.choices.find(item=>!item.when)??node.choices[0]).id);else achieve(c,node.objective);
  step(c);trace.push(c.run.node);
 }
 c.trace=trace;return c.run.node===target;
}
const enabledChoices=(c,pilot)=>missionSystemView(c.region,pilot,missionDefinitions).active.actions.filter(item=>item.action==='choose'&&item.enabled).map(item=>item.choiceId);
test('a pilot without the word cannot take a word-locked answer; with it, the same run opens it after leaving the scene and coming back',()=>{
 for(const [id,nodeId,choiceId,piece,heardAt] of wordAnswers){
  const c=context(id,2258,undefined,true),catalogPiece=venueWord.find(row=>row.id===piece);
  assert.ok(catalogPiece,piece+' exists');
  c.state.flags['ch1.mordenPending']=true;
  if(!walkTo(c,nodeId)){assert.ok(false,id+': could not reach '+nodeId+', stuck at '+c.trace.join('>')+' '+c.run.node+' '+c.run.stage+' '+c.state.notice);}
  const node=c.run.definitionSnapshot.nodes[nodeId],pilot=c.pilots[0],runId=c.run.id;
  const gated=node.choices.find(item=>item.id===choiceId);
  assert.ok(gated.when&&gated.requirement,id+'/'+choiceId+' is word-locked with a requirement text');
  move(c,pilot,node.at.systemId,[0,0,0],node.at.portId);
  if(node.departureChoice)assert.ok(missionOrder(c.region,pilot,{action:'requestDeparture',runId,runRevision:c.run.revision},missionDefinitions));
  assert.ok(!enabledChoices(c,pilot).includes(choiceId),id+'/'+choiceId+' is closed without the word');
  assert.throws(()=>missionOrder(c.region,pilot,{action:'choose',runId,runRevision:c.run.revision,choiceId},missionDefinitions)||(()=>{throw Error('refused');})());
  const row=missionSystemView(c.region,pilot,missionDefinitions).active.actions.find(item=>item.choiceId===choiceId);
  assert.match(row.reason??'',/\S/,'a locked answer says what it needs');
  // leave, hear it at the contact's own berth, come back
  const where=whereIs(catalogPiece.from);
  move(c,pilot,where.systemId,[0,0,0],where.portId);
  assert.equal(missionOrder(c.region,pilot,{action:'wordHear',piece},missionDefinitions),true,piece+' can be heard from '+catalogPiece.from);
  move(c,pilot,node.at.systemId,[0,0,0],node.at.portId);
  assert.equal(c.run.id,runId);assert.equal(c.run.node,nodeId);
  if(node.departureChoice)assert.ok(missionOrder(c.region,pilot,{action:'requestDeparture',runId,runRevision:c.run.revision},missionDefinitions));
  assert.ok(enabledChoices(c,pilot).includes(choiceId),id+'/'+choiceId+' opens with the word');
  choose(c,choiceId,pilot);
  const live=c.region.missionGraph.runs.find(entry=>entry.id===runId);
  assert.ok(live.history.some(entry=>entry.choice===choiceId),id+'/'+choiceId+' taken on the same run: '+JSON.stringify(live.history.slice(-3))+live.node);
  void heardAt;
 }
});

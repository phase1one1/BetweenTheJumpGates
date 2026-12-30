// A patron ends a compact for what a pilot did in a mission (effect `withdrawCompact`): on a real Vorlon fighter with permit guns, and through the
// real mission system for an answered choice, for a ship flown close to, for two pilots, in flight and after a failure.
import test from 'node:test';
import assert from 'node:assert/strict';
import {validateMissionDefinitions,testMissionPredicate} from './mission-graph.mjs';
import {initializeMissionSystem,missionOrder,advanceMissionSystem} from './mission-system.mjs';
import {createRegion} from './regional.mjs';
import {addPilot,createWorld} from './flight.mjs';
import {resolvePilotLoadout} from './flight-content.mjs';
import {serviceOrder} from './port-services.mjs';
import {eliteInstanceForBase} from './elite-instances.mjs';
import {authorizedLocation} from './location-access.mjs';
import {attachMissionRewardAdapter} from '../../apps/server/mission-reward-adapter.mjs';
import {breakCompact,finishCompactWithdrawal,withdrawCompact} from './compact-break.mjs';
import {compactSummary} from './compact-summary.mjs';
import {personalWithPull} from './pull.mjs';
import {testBrief} from './test-brief.mjs';
import {at,definition,rig,ships,spawn} from './fleet-battle-fixture.mjs';

const plain=value=>JSON.parse(JSON.stringify(value));
const guns=pilot=>{const fit=resolvePilotLoadout(pilot);return Object.fromEntries([...fit.weaponGroups.primary,...fit.weaponGroups.secondary].map(weapon=>[weapon.mountId,weapon.id]));};
const permitGear=pilot=>[...pilot.account.items??[],...pilot.account.bondedStorage?.items??[]].filter(item=>item.permit==='vorlon');
function vorlonFighter(bases={lance:'vorlonLanceHead','petal-port':'vorlonSparkHead','petal-starboard':'vorlonSparkHead'}){
  const world=createWorld('epsilon');world.testMode=true;world.targets=[];
  addPilot(world,'c','Captain','vorlon-fighter-envoy');
  const pilot=world.pilots.get('c');Object.assign(pilot,{docked:true,portId:'station'});
  const account=pilot.account;account.credits=5000;account.patrons={compact:'vorlon'};
  const factory=guns(pilot);
  let id=0;
  const order=(action,fields={})=>serviceOrder(pilot,{id:++id,action,...fields,expectedShipId:account.activeShipId,expectedShipGeneration:account.activeShipGeneration,expectedRevision:account.activeRetrofit?.revision??0},world);
  for(const [mountId,base] of Object.entries(bases)){
    const item=eliteInstanceForBase(base,'gift-'+mountId);
    assert.equal(item.permit,'vorlon',base+' needs the compact');
    (account.items??=[]).push(item);
    order('fitItem',{itemId:item.id,mountId});
    assert.equal(account.hardwareMounts?.[mountId]?.itemId,item.id,mountId+': '+account.receipt);
  }
  return {world,pilot,factory};
}

for(const [name,end] of [['withdrawn by the patron',pilot=>withdrawCompact(pilot,'vorlon')],['broken by the pilot',breakCompact]])
  test('a Vorlon fighter flown on permit guns alone still has its own guns when the compact is '+name,()=>{
    const {pilot,factory}=vorlonFighter(),before=guns(pilot);
    assert.deepEqual(Object.keys(before).sort(),Object.keys(factory).sort());
    for(const mount of Object.keys(factory))assert.notEqual(before[mount],factory[mount],mount+' carries the permit gun');
    const ended=end(pilot);
    assert.deepEqual(ended.stuck,[]);assert.equal(ended.removed.length,3);
    assert.deepEqual(guns(pilot),factory,'each mount has the hull’s own gun again');
    assert.deepEqual(permitGear(pilot),[]);
    assert.equal(pilot.account.items.filter(item=>item.factoryIssue).length,0,'no second copy of a factory gun stays in the locker');
    assert.equal(authorizedLocation(pilot.account,'vorlon'),false);
    const saved={...pilot,account:plain(pilot.account)};
    assert.deepEqual(guns(saved),factory,'and so it is after a reload');
  });

test('a withdrawal works after an earlier break, is not a break of the pilot’s own, and touches no other compact',()=>{
  const {pilot}=vorlonFighter(),patrons=pilot.account.patrons;
  Object.assign(patrons,{broken:true,brokenFrom:'shadow'});
  assert.equal(withdrawCompact(pilot,'shadow'),null);assert.equal(patrons.compact,'vorlon');
  assert.equal(withdrawCompact(pilot,'vorlon').compact,'vorlon');
  assert.deepEqual([patrons.compact,patrons.brokenFrom,patrons.withdrawn],[undefined,'shadow',['vorlon']]);
  assert.equal(withdrawCompact(pilot,'vorlon'),null,'there is nothing left to end');
  assert.deepEqual(compactSummary(pilot.account).withdrawn,['vorlon']);
  const clean={...pilot.account,patrons:{withdrawn:['vorlon']}},holds=when=>testMissionPredicate(when,{},{personal:personalWithPull(clean)});
  assert.equal(holds({compactBroken:'vorlon'}),true,'the Vorlons do not offer theirs again');
  assert.equal(holds({compactBroken:'shadow'}),false);
  assert.equal(holds({compactBroken:'any'}),false,'he broke none himself');
  assert.equal(holds({compact:'none'}),true);
});

test('in flight the withdrawal waits for the next berth, over a reload, and a compact given up by then is not counted',()=>{
  const {pilot}=vorlonFighter();pilot.docked=false;
  const armed=guns(pilot);
  assert.equal(withdrawCompact(pilot,'vorlon'),'pending');
  assert.equal(pilot.account.patrons.compact,'vorlon');assert.deepEqual(guns(pilot),armed,'nothing is taken off a flying ship');
  pilot.account=plain(pilot.account);pilot.docked=true;
  assert.equal(finishCompactWithdrawal(pilot),true);
  assert.equal(pilot.account.patrons.compact,undefined);assert.deepEqual(permitGear(pilot),[]);
  assert.match(pilot.account.lawNotice,/Vorlons have ended your compact/);
  assert.equal(finishCompactWithdrawal(pilot),false);
  pilot.account.patrons={ending:'vorlon'};
  assert.equal(finishCompactWithdrawal(pilot),false);
  assert.deepEqual(pilot.account.patrons,{});
});

const issuer={name:'Dispatcher',role:'Dispatcher',systemId:'epsilon',portId:'station'};
const answer=(id,next,effects)=>({id,label:id,consequence:'Someone remembers.',next,...(effects&&{effects})});
const ends={type:'withdrawCompact',patron:'vorlon'};
const v1={id:'told',version:1,brief:testBrief,kind:'arc',title:'Told',contact:issuer,premise:'Premise.',stakes:'Stakes.',requirements:{},start:'n0',rewards:{credits:40,failureCredits:5},
  nodes:{n0:{title:'Fork',text:'Choose.',objective:{type:'choice'},choices:[answer('warn','n1',[ends]),answer('quiet','n1')]},
    n1:{title:'After',text:'Choose.',objective:{type:'choice'},choices:[answer('win','success'),answer('lose','failure')]}}};
const v2={...v1,version:2,policyVersion:2,concurrencyKey:'told',resources:{reads:['site:epsilon:station'],writes:[]},completion:{success:{n1:{kind:'atCompletion'}},failure:{kind:'atCompletion'}}};
for(const [name,def] of [['personal',v1],['shared',v2]])for(const outcome of ['win','lose'])
  test('a '+name+' mission: the answer ends the compact of the pilot who gave it, at the end, when they '+outcome,()=>{
    validateMissionDefinitions([def]);
    const region=createRegion(),world=region.get('epsilon');attachMissionRewardAdapter(region);region.missionOnline=new Set();
    const [pilot,wing]=['p','w'].map(id=>{addPilot(world,id,'Pilot '+id);const p=world.pilots.get(id);p.legalId='seat-'+id;Object.assign(p,{docked:true,portId:'station'});p.account.patrons={compact:'vorlon'};region.missionOnline.add(p.legalId);return p;});
    const state=initializeMissionSystem(region,[def]);
    const order=(who,fields)=>assert.equal(missionOrder(region,who,fields,[def]),true,state.notice);
    order(pilot,{action:'accept',missionId:def.id,offerRevision:state.worldRevision});
    const run=state.runs.at(-1);
    if(!run.members.some(member=>member.id===wing.legalId))run.members.push({id:wing.legalId,name:'Wing'});
    order(pilot,{action:'choose',runId:run.id,runRevision:run.revision,choiceId:'warn'});
    assert.equal(pilot.account.patrons.compact,'vorlon','it stands until the mission is over');
    assert.deepEqual([pilot,wing].map(who=>(run.members.find(member=>member.id===who.legalId)?.consequences??[]).filter(row=>row.kind==='compactEnds').length),[1,0]);
    order(pilot,{action:'choose',runId:run.id,runRevision:run.revision,choiceId:outcome});
    for(let i=0;i<4;i++)advanceMissionSystem(region,1,[def]);
    assert.deepEqual([pilot.account.patrons.compact,pilot.account.patrons.withdrawn],[undefined,['vorlon']]);
    assert.equal(wing.account.patrons.compact,'vorlon','his wingmate’s compact stands');
    assert.match(JSON.stringify(pilot.account.missionResults??pilot.account),/have ended your compact/);
    pilot.account.patrons.compact='vorlon';
    for(let i=0;i<4;i++)advanceMissionSystem(region,1,[def]);
    assert.equal(pilot.account.patrons.compact,'vorlon','settled once');
  });

test('flown close to a ship: the compact of the nearest pilot ends, no other, and a step tried again counts once',()=>{
  const step=(rigged,seconds)=>{for(let i=0;i<30*seconds;i++)rigged.driver.step(rigged.all.map(pilot=>[pilot,{}]));};
  const def={...definition(),start:'warn',nodes:{warn:{title:'Warn',text:'Warn them.',objective:{type:'wait',seconds:6},onSuccess:'failure',onFailure:'failure',
    enter:[spawn('barge',at(0,0,900),[{hullId:'cargo',name:'Ore barge'}],{hostile:false})],
    events:[{id:'told',after:0,trigger:{kind:'proximity',group:'barge',distance:400},effects:[ends]}]}}};
  validateMissionDefinitions([def]);
  const rigged=rig(9,def,{pilots:2}),{region,run,all}=rigged,[near,far]=all;
  for(const pilot of all)pilot.account.patrons={compact:'vorlon'};
  step(rigged,1);
  assert.ok(run.members.every(member=>!member.consequences?.length));
  const [barge]=ships(region,run,'barge');
  Object.assign(far,{x:barge.x+300,y:barge.y,z:barge.z});Object.assign(near,{x:barge.x-150,y:barge.y,z:barge.z});
  step(rigged,1);
  assert.deepEqual(run.members.map(member=>(member.consequences??[]).length),[1,0]);
  step(rigged,6);
  assert.equal(run.stage,'failure');
  assert.equal(near.account.patrons.ending,'vorlon','he is in flight: at his next berth');
  assert.equal(far.account.patrons.ending,undefined);
});

test('withdrawCompact: a wrong patron and a generated contract are refused',()=>{
  const bad=structuredClone(v1);bad.nodes.n0.choices[0].effects[0].patron='minbari';
  assert.throws(()=>validateMissionDefinitions([bad]),/vorlon or the shadow/);
  assert.throws(()=>validateMissionDefinitions([{...v1,kind:'contract'}]),/may not write withdrawCompact/);
});

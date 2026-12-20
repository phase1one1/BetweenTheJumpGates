// Code review 2026-12-01, batch C: mission engine stability (MIS-1, 4, 5, 6, 7, 8 and SIM-1). Real content, real entry points.
import test from 'node:test';
import assert from 'node:assert/strict';
import {addPilot} from './flight.mjs';
import {tickRegion} from './regional.mjs';
import {missionOrder,advanceMissionSystem} from './mission-system.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {findMissionEntities,neededGroupNames,neededGroupText,missionTransaction} from './mission-scenarios.mjs';
import {generateMissionContracts} from './mission-contracts.mjs';
import {announceMissionHail,missionHailsFor} from './mission-hails.mjs';
import {testMissionPredicate} from './mission-graph.mjs';
import {place,newRegion,prepare} from './mission-autoplay-support.mjs';

const DT=1/30;
const all=[...missionDefinitions,...generateMissionContracts('stability',2260,0,{flags:{}})];
const twilight=missionDefinitions.find(entry=>entry.id==='ch2-twilight');

function accept(definition,{docked=true}={}){
  const region=newRegion(),home=region.get(definition.contact.systemId);
  addPilot(home,'ace','Ace');const ace=home.pilots.get('ace');ace.legalId='seat:ace';ace.account.credits=100000;
  prepare(region,definition,ace);
  place(region,ace,definition.contact.systemId,{portId:definition.contact.portId});
  assert.ok(missionOrder(region,ace,{action:'accept',missionId:definition.id,offerRevision:region.missionGraph.worldRevision},all),region.missionGraph.notice);
  const run=()=>region.missionGraph.runs.at(-1);
  const step=(seconds=DT,dt=DT)=>{for(let t=0;t<seconds-1e-9;t+=dt){advanceMissionSystem(region,dt,all);tickRegion(region,dt);}};
  return {region,ace,run,step};
}

test('MIS-7: the needed-group set agrees with the old text search for every group of every reachable node',()=>{
  for(const definition of missionDefinitions.filter(entry=>entry.nodes))for(const from of Object.keys(definition.nodes)){
    const names=neededGroupNames(definition,from),text=neededGroupText(definition,from);
    for(const group of Object.values(definition.nodes).flatMap(node=>(node.enter??[]).filter(effect=>effect.type==='spawn').map(effect=>effect.group)))
      assert.equal(names.has(group),text.includes(JSON.stringify(group)),definition.id+' '+from+' '+group);
  }
});

test('MIS-7: a released ship that reaches the gate is despawned, not recorded as destroyed',()=>{
  const c=accept(twilight);
  const loader=Object.keys(twilight.nodes).find(id=>twilight.nodes[id].choices?.some(entry=>entry.id==='load'));
  c.run().node=loader;c.run().history.push({node:loader,at:0});
  assert.ok(missionOrder(c.region,c.ace,{action:'choose',runId:c.run().id,runRevision:c.run().revision,choiceId:'load'},all),c.region.missionGraph.notice);
  c.run().node='surrender';c.run().history.push({node:'surrender',at:0});
  place(c.region,c.ace,'narn',{position:[0,0,-3000]});
  assert.ok(missionOrder(c.region,c.ace,{action:'choose',runId:c.run().id,runRevision:c.run().revision,choiceId:'declare'},all),c.region.missionGraph.notice);
  c.step(5);
  const ship=findMissionEntities(c.region,c.run(),'duty-post')[0];assert.ok(ship);
  c.run().node='clinic';c.run().history.push({node:'clinic',at:1});
  for(let n=0;n<30*400&&!ship.despawned;n++)c.step();
  assert.equal(ship.despawned,true,'it reached the gate');
  c.step(DT*2);
  const outcome=c.run().groups['duty-post'].outcomes[ship.id];
  assert.equal(outcome.despawned,true);assert.equal(!!outcome.destroyed,false,'a despawn is not a kill');
  assert.equal(testMissionPredicate({groupDestroyed:'duty-post'},c.region.missionGraph,c.run()),false);
  c.step(15);
  assert.equal(findMissionEntities(c.region,c.run(),'duty-post').length,0,'pruned from the world');
});

test('MIS-4: the last member leaving ends the run, and a run already stuck with no members is abandoned',()=>{
  const c=accept(twilight);
  assert.equal(c.run().stage,'active');
  assert.ok(missionOrder(c.region,c.ace,{action:'leave',runId:c.run().id,runRevision:c.run().revision},all),c.region.missionGraph.notice);
  assert.equal(c.run().members.length,0);assert.equal(c.run().stage,'failure');
  const old=accept(twilight);
  old.run().members=[];// a version 7 save that stalled this way
  old.step(DT*2);
  assert.equal(old.run().stage,'failure');
});

test('MIS-1: a payout that always throws no longer freezes the other runs, and retries only after the backoff',()=>{
  const c=accept(twilight);
  const live=c.run(),stuck=structuredClone(live);
  stuck.id='stuck-run';stuck.stage='success';stuck.finishedAt=0;stuck.rewardCredits=10;stuck.members=[{id:'seat:ace',name:'Ace',paid:false,bonusCredits:-1e9}];stuck.groups={};stuck.policyVersion=1;delete stuck.rewardV2;
  c.region.missionGraph.runs.unshift(stuck);
  const elapsed=()=>c.region.missionGraph.runs.find(run=>run.id===live.id).elapsed;
  c.step(DT);const before=elapsed();
  c.step(1);
  assert.ok(elapsed()>before,'the active run still advances');
  const retryAt=()=>c.region.missionGraph.runs.find(run=>run.id==='stuck-run').rewardRetryAt;
  assert.ok(retryAt()>c.region.missionGraph.clock,'a retry time is recorded');
  const first=retryAt();c.step(1);
  assert.equal(retryAt(),first,'not retried inside the backoff');
  c.step(11);
  assert.ok(retryAt()>first,'retried after the backoff, and failed again');
});

test('MIS-5: a rolled-back transaction restores the pilot combat fields assignFit writes',()=>{
  const c=accept(twilight);
  const before={shield:c.ace.shield,maxShield:c.ace.maxShield,hull:c.ace.hull,ammo:c.ace.ammo,mountAmmo:structuredClone(c.ace.mountAmmo)};
  assert.throws(()=>missionTransaction(c.region,()=>{
    Object.assign(c.ace,{shield:1,maxShield:2,hull:3,ammo:99,mountAmmo:{x:1},loadoutId:'other'});
    throw Error('rollback');
  }),/rollback/);
  assert.deepEqual({shield:c.ace.shield,maxShield:c.ace.maxShield,hull:c.ace.hull,ammo:c.ace.ammo,mountAmmo:c.ace.mountAmmo},before);
  assert.notEqual(c.ace.loadoutId,'other');
});

test('MIS-6: the ten-minute compact-road hail does not evict other live hails',()=>{
  const c=accept(twilight),now=1000000,run=c.run();
  announceMissionHail(run,'first','A','one',c.ace.systemId??'epsilon',[c.ace],now);
  announceMissionHail(run,'road','Broker','road',c.ace.systemId??'epsilon',[c.ace],now+1,10*60*1000);
  assert.deepEqual(run.hailEvents.map(event=>event.id.split(':').at(-1)),['first','road']);
  assert.equal(run.hailEvents[1].expiresAt,now+1+10*60*1000);
  assert.ok(missionHailsFor(c.region,c.ace,now+30000).length<=1);
});

test('MIS-8: nobody at the pickup berth for the grace fails the node instead of stalling forever',()=>{
  const pump=all.find(entry=>entry.kind==='contract'&&entry.nodes.carry?.enter?.some(effect=>effect.type==='cargo'));
  assert.ok(pump,'a pickup contract exists');
  const c=accept(pump);
  const run=c.run(),snapshot=run.definitionSnapshot;
  snapshot.nodes.prep={title:'Wait',text:'Wait.',objective:{type:'travel',systemId:pump.contact.systemId,position:[0,0,0],radius:1e9},onSuccess:'carry',onFailure:'failure'};
  run.node='prep';run.elapsed=0;run.history.push({node:'prep',at:0});
  c.ace.docked=false;c.ace.portId=null;Object.assign(c.ace,{x:0,y:0,z:5000});
  c.step(5);
  assert.equal(run.stage,'active');assert.equal(run.node,'prep','blocked while nobody is at the berth');
  // Half-second ticks, and the pilot is kept whole: the world has other ships, and a disabled pilot would make the travel objective wait.
  for(let n=0;n<1300&&c.run().stage==='active';n++){Object.assign(c.ace,{hull:c.ace.maxHull,armor:c.ace.maxArmor,shield:c.ace.maxShield,disabled:false});c.step(.5,.5);}
  assert.equal(c.run().stage,'failure');
});

test('SIM-1: a failing system tick is reported and the other systems still tick',()=>{
  const region=newRegion(),worlds=[...region.values()];
  assert.ok(worlds.length>2);
  const seen=[];region.onError=(error,info)=>seen.push([error.message,info.systemId]);
  const bad=worlds[0],good=worlds.at(-1);
  Object.defineProperty(bad,"shadowWar",{set(){throw Error("boom");},get(){return false;}});
  const tickBefore=good.tick;
  tickRegion(region,DT);
  assert.equal(seen.length,1);assert.equal(seen[0][1],bad.systemId);
  assert.notEqual(good.tick,tickBefore,'a later system still ticked');
});

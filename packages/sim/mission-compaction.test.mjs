// MIS-2: ended, settled runs shrink to summaries. Real content (broker compacts, generated supply contracts, a story mission), real entry
// points (missionOrder, advanceMissionSystem, missionSystemView, missionTransaction).
import test from 'node:test';
import assert from 'node:assert/strict';
import {missionDefinitions as authored} from '../../content/missions/index.mjs';
import {generateMissionContracts} from './mission-contracts.mjs';
import {createRegion} from './regional.mjs';
import {addPilot} from './flight.mjs';
import {initializeMissionSystem,missionOrder,advanceMissionSystem,missionSystemView} from './mission-system.mjs';
import {missionTransaction} from './mission-scenarios.mjs';
import {compactEndedRuns,COMPACT_GRACE_SECONDS,KEEP_COMPACTED} from './mission-compaction.mjs';
import {place} from './mission-autoplay-support.mjs';
import {attachMissionRewardAdapter} from '../../apps/server/mission-reward-adapter.mjs';
import {attachRewardLedger} from '../../apps/server/reward-ledger.mjs';
import {applyAccessChanges} from './consequences.mjs';

const chapterTwo=['ch2-geometry','ch2-coming-of-shadows','ch2-twilight'];
const supplies=[];
for(let epoch=0;epoch<12&&supplies.length<8;epoch++)for(const def of generateMissionContracts('compaction',2260,epoch))if(def.id.startsWith('contract-supply-')&&!supplies.some(s=>s.id===def.id))supplies.push(def);
const defs=[...authored,...supplies];
const size=region=>JSON.stringify(region.missionGraph).length;
const storySize=c=>JSON.stringify(c.region.missionGraph.runs.find(run=>run.id===c.story.id)).length;

function world(){
  const region=createRegion();attachMissionRewardAdapter(region);attachRewardLedger(region,Buffer.alloc(32,9));region.missionOnline=new Set();
  const epsilon=region.get('epsilon');addPilot(epsilon,'p0','Pilot 0');
  const pilot=epsilon.pilots.get('p0');pilot.legalId='seat-0';Object.assign(pilot,{docked:true,portId:'station',x:0,y:0,z:-110,speed:0});pilot.account.credits=1000;
  region.missionOnline.add('seat-0');applyAccessChanges(pilot.account,[{kind:'access',stationId:'epsilon',zone:'blue',grant:true},{kind:'access',stationId:'epsilon',zone:'red',grant:true}]);
  const state=initializeMissionSystem(region,defs);state.year=2260;state.resolved=[...chapterTwo];state.completed=[...chapterTwo];state.flags['canon.vorlonsRevealed']=true;
  pilot.account.pull={order:12,ambition:12};
  const home=region.get(supplies[0].contact.systemId);addPilot(home,'p1','Pilot 1');const hauler=home.pilots.get('p1');
  hauler.legalId='seat-1';region.missionOnline.add('seat-1');hauler.account.credits=100;
  return {region,state,pilot,hauler};
}
const view=(c,pilot)=>missionSystemView(c.region,pilot,defs);
function notYet(c){
  assert.ok(missionOrder(c.region,c.pilot,{action:'accept',missionId:'compact-vorlon',offerRevision:c.state.worldRevision},defs),c.state.notice);
  const run=c.state.runs.at(-1);
  assert.ok(missionOrder(c.region,c.pilot,{action:'choose',runId:run.id,runRevision:run.revision,choiceId:'notYet'},defs),c.state.notice);
}
function deliver(c,def){
  const item=def.nodes.supply.objective;
  place(c.region,c.hauler,def.contact.systemId,{portId:def.contact.portId});
  assert.ok(missionOrder(c.region,c.hauler,{action:'accept',missionId:def.id,offerRevision:c.state.worldRevision},defs),c.state.notice);
  const run=c.state.runs.at(-1);
  if(item.commodityId==='ore')c.hauler.account.ore=item.quantity+1;else(c.hauler.account.commodityCargo??={})[item.commodityId]=item.quantity+1;
  advanceMissionSystem(c.region,.1,defs);
  assert.equal(run.stage,'success',def.id+' '+c.state.notice);
  return run;
}
function played(){
  const c=world();
  for(let i=0;i<5;i++)notYet(c);
  // The hauler works alone: an online wingmate far from the berth would hold an unpaid claim (which correctly blocks compaction).
  c.region.missionOnline.delete('seat-0');
  const runs=supplies.slice(0,3).map(def=>deliver(c,def));
  c.region.missionOnline.add('seat-0');
  // A story mission with a fork, ended (abandoned) after its choice: its resolved record must survive.
  assert.ok(missionOrder(c.region,c.pilot,{action:'accept',missionId:'ch3-severed-dreams',offerRevision:c.state.worldRevision},defs),c.state.notice);
  const story=c.state.runs.at(-1);
  const fork=story.definitionSnapshot.nodes[story.node].choices[0];
  assert.ok(missionOrder(c.region,c.pilot,{action:'choose',runId:story.id,runRevision:story.revision,choiceId:fork.id},defs),c.state.notice);
  return {...c,runs,story};
}
function endStory(c){
  const run=c.story;
  // Everyone connected auto-joined the story, so ending it takes every member's agreement.
  for(const who of [c.pilot,c.hauler])if(run.stage==='active')assert.ok(missionOrder(c.region,who,{action:'abandon',runId:run.id,runRevision:run.revision},defs),c.state.notice);
}

test('settled contracts and compact scenes shrink to summaries; the views, claims and resolved story stay the same',()=>{
  const c=played();endStory(c);
  const before={p0:view(c,c.pilot),p1:view(c,c.hauler)},bytes=size(c.region)-storySize(c);
  assert.ok(c.state.runs.length>=9,'five conversations, three contracts and a story');
  assert.equal(compactEndedRuns(c.region,c.state),0,'nothing is compacted inside the grace window');
  advanceMissionSystem(c.region,COMPACT_GRACE_SECONDS+31,defs);
  const compacted=c.state.runs.filter(run=>run.compacted);  assert.equal(compacted.filter(run=>run.definitionSnapshot.kind==='contract').length,3,'the three paid contracts');
  assert.equal(compacted.filter(run=>run.definitionSnapshot.kind==='compact').length,1,'only the latest Not yet is kept');
  assert.ok(!c.state.runs.find(run=>run.id===c.story.id)?.compacted,'story runs keep their full record for the replay library');
  const after={p0:view(c,c.pilot),p1:view(c,c.hauler)};
  for(const key of ['p0','p1']){
    assert.deepEqual(after[key].history,before[key].history,key+' Journal history');
    assert.deepEqual(after[key].claims,before[key].claims,key+' claims');
    assert.deepEqual(after[key].compactLast,before[key].compactLast,key+' venue closing line');
  }
  assert.ok(before.p1.claims.length>=3&&before.p1.claims.every(claim=>claim.credits.paid),'the real claims are shown');
  assert.equal(before.p0.history.length,4,'three contracts and the story; compact scenes never list');
  assert.ok(after.p0.history.at(-1).choices.length>=1,'the fork stays in the history');
  assert.ok(c.state.resolved.includes('ch3-severed-dreams'));
  assert.match(missionSystemView(c.region,c.pilot,defs).leads.map(l=>l.id).join(),/^(?!.*ch3-severed-dreams)/,'a resolved story is not offered again');
  const attempt=missionOrder(c.region,c.pilot,{action:'accept',missionId:'ch3-severed-dreams',offerRevision:c.region.missionGraph.worldRevision},defs);
  assert.equal(attempt,false);assert.match(c.region.missionGraph.notice,/already been resolved/);
  c.state=c.region.missionGraph;
  // The story run keeps its full record, so how long that mission is says nothing about compaction.
  const left=size(c.region)-storySize(c);assert.ok(left<bytes*0.6,'the rest of the serialized graph shrinks: '+bytes+' -> '+left);
  // Idempotent: a second pass changes nothing.
  const frozen=JSON.stringify(c.region.missionGraph);
  assert.equal(compactEndedRuns(c.region,c.state),0);assert.equal(JSON.stringify(c.region.missionGraph),frozen);
  // The graph survives a save round trip and the views are still the same.
  c.region.missionGraph=structuredClone(c.region.missionGraph);
  assert.deepEqual(view(c,c.hauler).claims,before.p1.claims);
});

test('a run with an unpaid claim, a pending item, or a ship still in the world is never compacted',()=>{
  const c=played();endStory(c);
  const unpaid=c.runs[0],claim=unpaid.rewardV2.frozen.claims['seat-1'];
  claim.cashPaid=false;
  const pending=c.runs[1];pending.rewardV2.frozen.claims['seat-1'].itemStatus='pending';
  const ship=c.runs[2];region_ship(c,ship);
  advanceMissionSystem(c.region,COMPACT_GRACE_SECONDS+31,defs);
  for(const run of c.runs)assert.ok(!c.state.runs.find(entry=>entry.id===run.id).compacted,run.id+' still waits');
  assert.ok(c.state.runs.find(entry=>entry.id===unpaid.id).rewardV2.slots['seat-1'].nonce,'full record kept');
  // Settle them and they compact.
  claim.cashPaid=true;pending.rewardV2.frozen.claims['seat-1'].itemStatus='none';c.region.get(ship.pickup.systemId).traffic=[];
  advanceMissionSystem(c.region,31,defs);
  for(const run of c.runs)assert.ok(c.state.runs.find(entry=>entry.id===run.id).compacted,run.id+' compacts once settled');
});
function region_ship(c,run){
  const world=c.region.get(run.pickup.systemId);
  (world.traffic??=[]).push({id:'left-over',missionEntity:true,missionRun:run.id,hull:10,x:0,y:0,z:0});
}

test('missionTransaction shares compacted runs and still rolls back',()=>{
  const c=played();endStory(c);
  advanceMissionSystem(c.region,COMPACT_GRACE_SECONDS+31,defs);
  const summary=c.state.runs.find(run=>run.compacted);
  const live=c.state.runs.find(run=>!run.compacted);
  assert.throws(()=>missionTransaction(c.region,()=>{live.title='changed';c.region.missionGraph.notice='x';throw Error('boom');}),/boom/);
  assert.notEqual(c.region.missionGraph.runs.find(run=>run.id===live.id).title,'changed');
  assert.equal(c.region.missionGraph.runs.find(run=>run.id===summary.id),summary,'the summary is shared, not cloned');
});

test('older compacted contracts beyond the cap are dropped, tracked ones are kept',()=>{
  const c=world();
  const blank=index=>({id:'old-'+index,definitionId:'x',title:'t',stage:'success',compacted:true,definitionSnapshot:{kind:'contract'},members:[],history:[]});
  for(let i=0;i<KEEP_COMPACTED+30;i++)c.state.runs.push(blank(i));
  c.state.tracked['seat-0']='old-0';
  compactEndedRuns(c.region,c.state);
  const ids=c.state.runs.map(run=>run.id);
  assert.equal(ids.filter(id=>id.startsWith('old-')).length,KEEP_COMPACTED,'the cap, tracked run included');
  assert.ok(ids.includes('old-0')&&ids.includes('old-'+(KEEP_COMPACTED+29))&&!ids.includes('old-1'));
});

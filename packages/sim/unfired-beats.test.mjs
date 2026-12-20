// Unfired outcome beats (experience tracker): a flown run that succeeds while an authored outcome beat never happened is reported.
// Real content (2.3 ch2-twilight, sanctuaryBattle) through the real entry points; direct state edits are marked where used.
import test from 'node:test';
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {validateMissionDefinitions} from './mission-graph.mjs';
import {createRegion} from './regional.mjs';
import {addPilot} from './flight.mjs';
import {initializeMissionSystem,missionOrder,advanceMissionSystem,missionSystemView} from './mission-system.mjs';
import {applyMissionEffect,findMissionEntities} from './mission-scenarios.mjs';
import {createFlightDriver} from './mission-flight-driver.mjs';
import {seedSimRandom} from './sim-random.mjs';
import {createExperienceTracker,OUTCOME_TRIGGERS} from './mission-experience.mjs';
import {attachMissionRewardAdapter} from '../../apps/server/mission-reward-adapter.mjs';
import {attachRewardLedger} from '../../apps/server/reward-ledger.mjs';

// Accepts 2.3 and walks the pre-battle nodes with the mission's own orders (the pilot is placed at each marker: the same shortcut the sweeps use).
function rig(definitions=missionDefinitions){
  const region=createRegion();seedSimRandom(region,1);attachMissionRewardAdapter(region);attachRewardLedger(region,Buffer.alloc(32,9));region.missionOnline=new Set();
  const home=region.get('epsilon');addPilot(home,'p0','Pilot');const p=home.pilots.get('p0');p.legalId='seat-0';Object.assign(p,{docked:true,portId:'station'});region.missionOnline.add(p.legalId);
  const state=initializeMissionSystem(region,definitions);state.year=2259;state.resolved=['ch1-firing-line','ch1-mind-war','ch1-chrysalis','ch2-geometry','ch2-coming-of-shadows'];
  assert.ok(missionOrder(region,p,{action:'accept',missionId:'ch2-twilight',offerRevision:state.worldRevision},definitions));
  const run=state.runs.at(-1);
  while(run.node!=='sanctuaryDock'){
    const node=run.definitionSnapshot.nodes[run.node],o=node.objective;
    if(o.type==='choice'){
      if(node.at){for(const w of region.values())w.pilots.delete(p.id);region.get(node.at.systemId).pilots.set(p.id,p);Object.assign(p,{docked:true,portId:node.at.portId});}
      const option=missionSystemView(region,p,definitions).active.actions.find(a=>a.action==='choose'&&a.enabled);
      assert.ok(missionOrder(region,p,{action:'choose',runId:run.id,runRevision:run.revision,choiceId:option.choiceId},definitions));
    }else{
      for(const w of region.values())w.pilots.delete(p.id);const w=region.get(o.systemId);w.pilots.set(p.id,p);
      const s=o.portId&&w.sites.find(x=>x.id===o.portId);Object.assign(p,s?{docked:true,portId:o.portId,x:s.x,y:s.y,z:s.z}:{docked:false,x:o.position[0],y:o.position[1],z:o.position[2]});
      advanceMissionSystem(region,.05,definitions);
    }
  }
  assert.ok(missionOrder(region,p,{action:'choose',runId:run.id,runRevision:run.revision,choiceId:'refuse'},definitions));
  assert.equal(run.node,'sanctuaryBattle');
  Object.assign(p,{docked:false,x:0,y:0,z:-60,yaw:0,pitch:0,vx:0,vy:0,vz:0,speed:0});
  return {region,state,run,p,driver:createFlightDriver(region,definitions,[p],{dt:1/30})};
}
const play=(region,run,id)=>run.definitionSnapshot.nodes.sanctuaryBattle.events.find(item=>item.id===id).effects.forEach((effect,i)=>applyMissionEffect(region,region.missionGraph,run,effect,run.id+':test:'+id+':'+i));

// Flies the battle node idle (the tracker samples every tick), spawns the warship by its own event, ends it as `fate` says, then lets
// the cruiser reach the gate. Direct state edits: the warship's fate, and the cruiser placed at the escort destination (the fight is not the subject).
function runBattle(fate,{definitions=missionDefinitions,cruiserHull=null,dropReceipt=null}={}){
  const {region,run,p,driver}=rig(definitions);
  const tracker=createExperienceTracker({definitions});
  const step=seconds=>{for(let i=0;i<30*seconds&&run.node==='sanctuaryBattle';i++){driver.step([[p,{}]]);tracker.sample(region,1/30);}};
  step(2);play(region,run,'warship-entry');step(2);
  const warship=findMissionEntities(region,run,'centauri-warship')[0];assert.ok(warship,'the warship spawned');
  if(fate==='destroyed')Object.assign(warship,{destroyed:true,hull:0});else Object.assign(warship,{disabled:true,hull:Math.max(1,warship.hull)});
  step(3);
  const cruiser=findMissionEntities(region,run,'narn-cruiser')[0],dest=run.definitionSnapshot.nodes.sanctuaryBattle.objective.destination;
  if(cruiserHull!==null)cruiser.hull=Math.round(cruiser.maxHull*cruiserHull);// direct edit: a pilot who kept the cruiser healthy
  Object.assign(cruiser,{x:dest[0],y:dest[1],z:dest[2],missionArrived:true,missionGateDone:true});Object.assign(p,{x:dest[0]-200,y:dest[1],z:dest[2]-200});
  step(20);
  assert.notEqual(run.node,'sanctuaryBattle','the cruiser reached the gate and the node ended');
  if(dropReceipt)run.receipts=run.receipts.filter(receipt=>!receipt.endsWith(':event:'+dropReceipt));// direct edit: the engine "forgot" the beat
  tracker.close(run.id,run);
  return tracker.report().find(row=>row.runId===run.id);
}

test('OUTCOME_TRIGGERS names the group-outcome triggers',()=>{
  for(const kind of ['destroyed','disabled','departed','damaged','hull','range'])assert.ok(OUTCOME_TRIGGERS.includes(kind));
  assert.ok(!OUTCOME_TRIGGERS.includes('elapsed')&&!OUTCOME_TRIGGERS.includes('proximity'));
});

test('legacy 2.3: a named-killer warship left disabled, not destroyed, fails through rule 2',()=>{
  const cloned=structuredClone(missionDefinitions.find(item=>item.id==='ch2-twilight'));
  const spawn=cloned.nodes.sanctuaryBattle.events.find(event=>event.id==='warship-entry').effects[0];
  spawn.ships[0].killableBy='station';
  const definitions=missionDefinitions.map(item=>item.id===cloned.id?cloned:item);
  const report=runBattle('disabled',{definitions});
  assert.equal(report.nodes.find(node=>node.nodeId==='sanctuaryBattle').outcome,'success');
  const beat=report.unfiredBeats.find(row=>row.node==='sanctuaryBattle'&&row.id==='warship-down');
  assert.ok(beat,'warship-down is reported');assert.equal(beat.severity,'failure');assert.equal(beat.rule,2);
  assert.ok(report.failures.includes('group centauri-warship ended disabled, never destroyed; sanctuaryBattle/warship-down waits on it'),report.failures.join(' | '));
});

test('2.3: a disabled battlecruiser fires warship-disabled and its survival does not fail the escort',()=>{
  const report=runBattle('disabled');
  assert.ok(!report.unfiredBeats.some(row=>row.id==='warship-disabled'));
  assert.deepEqual(report.failures,[]);
});

test('expectation: expect:success on warship-down fails the disabled warship, and on hull-half fails a healthy cruiser through rule 3',()=>{
  const cloned=structuredClone(missionDefinitions.find(item=>item.id==='ch2-twilight'));
  for(const id of ['warship-down','hull-half'])cloned.nodes.sanctuaryBattle.events.find(event=>event.id===id).expect='success';
  const definitions=missionDefinitions.map(item=>item.id==='ch2-twilight'?cloned:item);
  assert.equal(runBattle('disabled',{definitions}).unfiredBeats.find(row=>row.id==='warship-down').severity,'failure');
  const healthy=runBattle('destroyed',{definitions,cruiserHull:.9});
  const beat=healthy.unfiredBeats.find(row=>row.id==='hull-half');
  assert.equal(beat.rule,3);assert.ok(healthy.failures.includes('beat sanctuaryBattle/hull-half expected on success never fired'));
  assert.ok(!healthy.unfiredBeats.some(row=>row.id==='hull-quarter'&&row.severity==='failure'));
});

test('2.3: a warship destroyed fires warship-down and nothing is reported for it',()=>{
  const report=runBattle('destroyed');
  assert.equal(report.nodes.find(node=>node.nodeId==='sanctuaryBattle').outcome,'success');
  assert.ok(!report.unfiredBeats.some(row=>row.id==='warship-down'),JSON.stringify(report.unfiredBeats.filter(row=>row.id==='warship-down')));
  assert.deepEqual(report.failures,[]);
});

test('a healthy cruiser never triggers the hull beats: they are warnings, not failures',()=>{
  const report=runBattle('destroyed',{cruiserHull:.9});
  assert.deepEqual(report.failures,[]);
  for(const id of ['hull-half','hull-quarter']){
    const beat=report.unfiredBeats.find(row=>row.id===id);
    assert.ok(beat&&beat.severity==='warning',id+' is an unfired warning');
  }
});

test('engine consistency: a beat whose condition held but whose receipt is missing fails through rule 1',()=>{
  const report=runBattle('destroyed',{dropReceipt:'warship-down'});
  assert.ok(report.failures.includes('outcome beat sanctuaryBattle/warship-down condition held but never fired'),report.failures.join(' | '));
});

test('a beat whose group never spawned is exempt',()=>{
  const report=runBattle('destroyed');
  assert.ok(!report.unfiredBeats.some(row=>row.group==='centauri-reserve'));
  assert.equal(createExperienceTracker().close('nope',undefined),false);
});

test('content validation allows expect:success on events and hails and nothing else',()=>{
  const make=value=>{const copy=structuredClone(missionDefinitions.find(item=>item.id==='ch2-twilight'));copy.nodes.sanctuaryBattle.events.find(event=>event.id==='warship-down').expect=value;return missionDefinitions.map(item=>item.id==='ch2-twilight'?copy:item);};
  assert.doesNotThrow(()=>validateMissionDefinitions(make('success')));
  assert.throws(()=>validateMissionDefinitions(make('maybe')));
});

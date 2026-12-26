import {test} from 'node:test';
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {createRegion} from './regional.mjs';
import {addPilot,setInput,tick,withinSiteRange} from './flight.mjs';
import {initializeMissionSystem,missionOrder,advanceMissionSystem,missionSystemView} from './mission-system.mjs';
import {findMissionEntities} from './mission-scenarios.mjs';
import {place} from './mission-autoplay-support.mjs';
import {replayLibrary,prepareCampaignReplay,projectCampaignReplay,applyCampaignReplay} from './campaign-replay.mjs';
import {evaluateMindWar} from './mind-war-evaluation.mjs';
import {recordNpcDestruction} from './pilot-record.mjs';
import {finalizeSharedRewards,collectSharedRewards} from './mission-shared-rewards.mjs';

// Retired stories (ch5-objects-at-rest, absorbed into ch5-fall) are never offered, so the engine refuses to accept them again and an archived run of one cannot be replayed: they are not replay fixtures.
const definitions=missionDefinitions.filter(d=>d.kind==='campaign'&&Number.isInteger(d.chapter)&&!d.retired);
function setup(definition=definitions[0]){
  const region=createRegion(),world=region.get('epsilon');addPilot(world,'live','Captain');
  const pilot=world.pilots.get('live');pilot.legalId='pilot-key';pilot.docked=true;pilot.portId='station';
  const state=initializeMissionSystem(region,missionDefinitions);
  const original={id:'original',definitionId:definition.id,definitionVersion:definition.version,definitionSnapshot:structuredClone(definition),title:definition.title,stage:'success',members:[{id:'pilot-key',paid:true}],history:[]};
  state.runs.push(original);return {region,pilot,state,original};
}
test('real replay region excludes kill and mission training XP without changing live account',()=>{
  const c=setup(),replay=prepareCampaignReplay(c.region,c.pilot,c.original.id,missionDefinitions);
  assert.ok(replay.ok);const world=[...replay.region.values()].find(w=>w.pilots.has(replay.pilot.id));assert.ok(world);
  recordNpcDestruction(world,replay.pilot.account,{kind:'raider',captainTier:'standard',hull:0},100,replay.pilot.id);
  assert.equal(replay.pilot.account.training?.xp??0,0);
  replay.run.stage='success';finalizeSharedRewards(replay.region,replay.run,{kind:'atCompletion'});
  collectSharedRewards(replay.region,replay.run,replay.pilot);
  assert.equal(replay.pilot.account.training?.xp??0,0);assert.equal(c.pilot.account.training?.xp??0,0);
});
test('every live chapter definition prepares from version 7 member evidence',()=>{
  assert.deepEqual([...new Set(definitions.map(definition=>definition.chapter))].sort(),[1,2,3,4,5]);
  for(const definition of definitions){
    const {region,pilot,original}=setup(definition);
    // Save round trip with an older pinned definition is never replaced or modified.
    original.definitionVersion=1;original.definitionSnapshot.version=1;
    const before=JSON.stringify(original),replay=prepareCampaignReplay(region,pilot,original.id,missionDefinitions,{sessionId:'private'});
    assert.ok(replay.ok,definition.id+': '+replay.reason);assert.equal(replay.run.definitionVersion,definition.version);
    assert.equal(replay.pilot.id,'private');assert.equal(JSON.stringify(original),before);
    assert.deepEqual(replay.checkpoint.berth,{systemId:'epsilon',portId:'station'});
  }
});
test('a mission can be replayed when later missions stand before it in the save, without their story facts',()=>{
  for(const definition of definitions){
    const {region,pilot,state,original}=setup(definition);
    // A pilot who flies a mission again leaves the later missions of the first time above it in the list.
    const flown=missionDefinitions.map((other,i)=>({...structuredClone(original),id:'flown-'+i,definitionId:other.id,definitionSnapshot:structuredClone(other),history:Object.keys(other.nodes).map(node=>({node}))}));
    state.runs.unshift(...flown);
    const replay=prepareCampaignReplay(region,pilot,original.id,missionDefinitions);assert.ok(replay.ok,definition.id+': '+replay.reason);
    if(definition.id==='ch4-apotheosis')assert.equal(replay.region.missionGraph.flags['canon.ancientsDeparted'],undefined);
    if(definition.id==='ch4-endgame')assert.equal(replay.region.missionGraph.flags['canon.ancientsDeparted'],true,'what came before it still counts');
  }
});
test('terminal chapter outcomes are listed independently of reward-worker eligibility',()=>{
  const {region,pilot,state,original}=setup();
  original.rewardV2={slots:{'pilot-key':{},other:{}},frozen:{claims:{'pilot-key':{worker:true},other:{worker:true}}}};
  original.members.push({id:'other'});
  assert.match(replayLibrary(region,pilot,missionDefinitions)[0].reason,/practice/);
  assert.ok(prepareCampaignReplay(region,pilot,original.id,missionDefinitions).ok);
  original.rewardV2.frozen.claims['pilot-key'].worker=false;
  const shared=replayLibrary(region,pilot,missionDefinitions)[0];assert.equal(shared.replayable,true);assert.equal(shared.canApply,false);
  assert.ok(prepareCampaignReplay(region,pilot,original.id,missionDefinitions).ok);
  original.rewardV2.frozen.claims['pilot-key'].worker=true;original.stage='failure';
  const failed=replayLibrary(region,pilot,missionDefinitions)[0];assert.equal(failed.official.status,'failure');assert.equal(failed.replayable,true);assert.equal(failed.canApply,false);
  assert.ok(prepareCampaignReplay(region,pilot,original.id,missionDefinitions).ok);
  state.runs.push({...original,id:'side',stage:'success',definitionId:'side-foundry'});
  assert.equal(replayLibrary(region,pilot,missionDefinitions).length,1);
});

test('version 7 chapter records show shared 2.1 and fail-forward 3.2 outcomes without leaking unresolved chapters',()=>{
  const geometry=definitions.find(d=>d.id==='ch2-geometry'),tears=definitions.find(d=>d.id==='ch3-ship-of-tears');
  const {region,pilot,state,original}=setup(geometry);state.runs.length=0;
  const shared={...structuredClone(original),id:'v7-geometry',definitionId:geometry.id,definitionVersion:geometry.version,definitionSnapshot:structuredClone(geometry),stage:'success',members:[{id:'pilot-key'},{id:'wing'}],rewardV2:{slots:{'pilot-key':{},wing:{}},frozen:{claims:{'pilot-key':{worker:false},wing:{worker:true}}}}};
  const failForward={...structuredClone(original),id:'v7-tears',definitionId:tears.id,definitionVersion:tears.version,definitionSnapshot:structuredClone(tears),stage:'failure',members:[{id:'pilot-key'}]};
  state.runs.push(shared,failForward);state.resolved=[geometry.id,tears.id];state.completed=[];
  region.missionGraph=JSON.parse(JSON.stringify(state));
  const restored=region.missionGraph,restoredPilot=pilot;
  const rows=replayLibrary(region,restoredPilot,missionDefinitions);
  assert.deepEqual(rows.map(row=>row.missionId),[geometry.id,tears.id]);
  assert.deepEqual(rows.map(row=>row.official.status),['success','failure']);
  assert.ok(rows.every(row=>row.replayable&&row.canApply===false));
  for(const row of rows)assert.ok(prepareCampaignReplay(region,restoredPilot,row.runId,missionDefinitions).ok,row.missionId);
  restored.resolved.push('ch1-mind-war');
  const unavailable=replayLibrary(region,restoredPilot,missionDefinitions).find(row=>row.missionId==='ch1-mind-war');
  assert.equal(unavailable.official,null);assert.equal(unavailable.replayable,false);assert.match(unavailable.reason,/outcome is unavailable/);
  restored.completed.push('ch1-firing-line');
  const indexedSuccess=replayLibrary(region,restoredPilot,missionDefinitions).find(row=>row.missionId==='ch1-firing-line');
  assert.equal(indexedSuccess.official.status,'success');assert.deepEqual(indexedSuccess.official.choices,[]);
  assert.equal(replayLibrary(region,restoredPilot,missionDefinitions).some(row=>row.missionId==='ch3-shadow-dancing'),false);
  restored.runs.push({...shared,id:'later-shared',members:[{id:'wing'}]});
  const earlier=replayLibrary(region,restoredPilot,missionDefinitions).find(row=>row.missionId===geometry.id);
  assert.equal(earlier.runId,'v7-geometry');
  assert.equal(earlier.replayable,true);
  assert.equal(earlier.canApply,false);
});

test('numbered campaign rows follow catalog episode order even when progress indexes are reversed',()=>{
  const {region,pilot,state,original}=setup();state.runs.length=0;
  state.resolved=definitions.map(definition=>definition.id).reverse();
  const rows=replayLibrary(region,pilot,missionDefinitions);
  assert.deepEqual(rows.map(row=>row.missionId),definitions.map(definition=>definition.id));
});
test('replacement retains rewards, year and berth, records revised choices once, and rolls back a failed commit',()=>{
  const target=definitions.find(d=>d.id==='ch3-shadow-dancing'),{region,pilot,state,original}=setup(target);
  original.history=[{node:'quill'}];state.year=2261;state.flags['ch3.patronRoute']='formation';pilot.account.credits=1234;
  const replay=prepareCampaignReplay(region,pilot,original.id,missionDefinitions);assert.ok(replay.ok,replay.reason);
  replay.run.stage='success';replay.run.history=[{node:'line'},{choice:'broke'},{node:'breakout',optional:{id:'scan',label:'Scan',status:'complete'}}];
  replay.region.missionGraph.flags['ch3.patronRoute']='broke';
  const preview=projectCampaignReplay(region,pilot,replay,missionDefinitions);assert.equal(preview.canApply,true);assert.equal(preview.choices[0].label,'Break formation to help Third Mercy');
  assert.throws(()=>applyCampaignReplay(region,pilot,replay,missionDefinitions,()=>{throw Error('storage');}),/storage/);
  assert.equal(region.missionGraph.flags['ch3.patronRoute'],'formation');
  const before=JSON.stringify(pilot.account),applied=applyCampaignReplay(region,pilot,replay,missionDefinitions);
  assert.equal(applied.applied,true);assert.equal(region.missionGraph.flags['ch3.patronRoute'],'broke');
  assert.equal(region.missionGraph.replayOutcomes.original.optional[0].status,'complete');
  const updated=replayLibrary(region,pilot,missionDefinitions)[0],official=updated.official;
  assert.equal(updated.revised,true);
  assert.deepEqual(official,{status:'success',choices:preview.choices,optional:[{label:'Scan',status:'complete'}],epilogue:''});
  assert.equal(JSON.stringify(official).includes('replayId'),false);
  region.missionGraph=JSON.parse(JSON.stringify(region.missionGraph));
  assert.deepEqual(replayLibrary(region,pilot,missionDefinitions)[0].official,official);
  assert.equal(applyCampaignReplay(region,pilot,replay,missionDefinitions).applied,false);
  region.missionGraph.runs.push({id:'later',definitionId:'ch4-apotheosis',stage:'active'});
  assert.equal(applyCampaignReplay(region,pilot,replay,missionDefinitions).reason,'Already applied.');
  assert.equal(region.missionGraph.year,2261);assert.equal(JSON.stringify(pilot.account),before);assert.equal(pilot.portId,'station');
});
test('later acceptance during replay prevents replacement and failure never applies',()=>{
  const {region,pilot,state,original}=setup(),replay=prepareCampaignReplay(region,pilot,original.id,missionDefinitions);
  assert.ok(replay.ok,replay.reason);assert.equal(projectCampaignReplay(region,pilot,replay,missionDefinitions).canApply,false);
  replay.run.stage='success';state.runs.push({id:'later',definitionId:definitions[1].id,stage:'active',members:[]});
  assert.match(applyCampaignReplay(region,pilot,replay,missionDefinitions).reason,/later chapter/);
});
test('Severed Dreams replay compares both earned plates and keeps the revised plate through a save round trip',()=>{
  const definition=definitions.find(d=>d.id==='ch3-severed-dreams');
  const {region,pilot,original}=setup(definition);
  original.history=[{node:'deported'},{choice:'home'}];
  const replay=prepareCampaignReplay(region,pilot,original.id,missionDefinitions);
  assert.ok(replay.ok,replay.reason);
  assert.equal(projectCampaignReplay(region,pilot,replay,missionDefinitions).art,undefined);
  replay.run.stage='failure';
  replay.run.history=[{node:'wardLost'},{choice:'names'}];
  const preview=projectCampaignReplay(region,pilot,replay,missionDefinitions);
  assert.equal(preview.missionId,definition.id);
  assert.equal(preview.prior.art,'home');
  assert.equal(preview.art,'failure:ward-lost');
  assert.equal(applyCampaignReplay(region,pilot,replay,missionDefinitions).applied,true);
  region.missionGraph=JSON.parse(JSON.stringify(region.missionGraph));
  assert.equal(replayLibrary(region,pilot,missionDefinitions)[0].official.art,'failure:ward-lost');
  delete region.missionGraph.replayOutcomes[original.id].art;
  assert.equal(replayLibrary(region,pilot,missionDefinitions)[0].official.art,undefined);
});
test('terminal failure revises owned facts, preserves inherited and independent flags, and remains replayable',()=>{
  const {region,pilot,state,original}=setup();
  state.runs.unshift({id:'earlier',definitionId:'earlier',definitionSnapshot:{kind:'side',nodes:{start:{enter:[{type:'flag',key:'ch1.report',value:'inherited'}]}}},history:[{node:'start'}]});
  Object.assign(state.flags,{'ch1.report':'old','ch1.raiderLog':'old','ch1.mordenPending':false});
  const receipt=JSON.stringify(original),replay=prepareCampaignReplay(region,pilot,original.id,missionDefinitions);
  assert.ok(replay.ok);replay.run.stage='failure';replay.run.epilogue='Lost the convoy.';
  const result=applyCampaignReplay(region,pilot,replay,missionDefinitions);assert.equal(result.applied,true);
  assert.equal(state.flags['ch1.report'],'inherited');assert.equal(Object.hasOwn(state.flags,'ch1.raiderLog'),false);
  assert.equal(state.flags['ch1.mordenPending'],false);assert.equal(JSON.stringify(original),receipt);
  const official=replayLibrary(region,pilot,missionDefinitions)[0].official;
  assert.equal(official.status,'failure');assert.equal(official.epilogue,'Lost the convoy.');
  assert.ok(prepareCampaignReplay(region,pilot,original.id,missionDefinitions).ok);
  const later={...structuredClone(original),id:'later',definitionId:definitions[1].id,definitionSnapshot:structuredClone(definitions[1])};state.runs.push(later);
  const next=prepareCampaignReplay(region,pilot,'later',missionDefinitions);assert.ok(next.ok);
  assert.equal(next.region.missionGraph.flags['ch1.report'],'inherited');assert.equal(Object.hasOwn(next.region.missionGraph.flags,'ch1.raiderLog'),false);
});
test('older replay outcomes default to success',()=>{
  const {region,pilot,state}=setup();state.replayOutcomes={original:{choices:[],optional:[],epilogue:'Prior'}};
  assert.equal(replayLibrary(region,pilot,missionDefinitions)[0].official.status,'success');
});
test('failed settlement rolls back deleted facts and shared failure stays practice only',()=>{
  const {region,pilot,state,original}=setup();state.flags['ch1.raiderLog']='old';
  const replay=prepareCampaignReplay(region,pilot,original.id,missionDefinitions);replay.run.stage='failure';
  assert.throws(()=>applyCampaignReplay(region,pilot,replay,missionDefinitions,()=>{throw Error('write failed');}),/write failed/);
  assert.equal(region.missionGraph.flags['ch1.raiderLog'],'old');assert.equal(region.missionGraph.replayOutcomes,undefined);
  region.missionGraph.runs.find(r=>r.id===original.id).members.push({id:'other'});
  const result=applyCampaignReplay(region,pilot,replay,missionDefinitions);
  assert.equal(result.applied,false);assert.match(result.reason,/practice/);assert.equal(region.missionGraph.flags['ch1.raiderLog'],'old');
});
test('unnumbered campaign continuation locks the prior chapter without appearing in the library',()=>{
  const {region,pilot,state,original}=setup(definitions.at(-1));
  const replay=prepareCampaignReplay(region,pilot,original.id,missionDefinitions);assert.ok(replay.ok,replay.reason);replay.run.stage='success';
  // No authored mission is an unnumbered campaign continuation any more (the Narn arcs became kind 'arc'), so the fixture is one built from a real definition.
  const continuation={...structuredClone(missionDefinitions.find(d=>d.id==='ch4-darkness-light')),id:'unnumbered-continuation',chapter:undefined};assert.equal(continuation.kind,'campaign');
  state.runs.push({id:'continuation',definitionId:continuation.id,definitionSnapshot:continuation,stage:'active',members:[]});
  assert.equal(replayLibrary(region,pilot,missionDefinitions).length,1);
  assert.match(applyCampaignReplay(region,pilot,replay,missionDefinitions).reason,/later chapter/);
});
test('different completed chapters remain listed, but only the latest can apply its flags',()=>{
  const first=definitions[0],latest=definitions[1],{region,pilot,state,original}=setup(first);
  const later={...structuredClone(original),id:'latest',definitionId:latest.id,definitionSnapshot:structuredClone(latest),title:latest.title};
  state.runs.push(later);
  const rows=replayLibrary(region,pilot,missionDefinitions);
  assert.deepEqual(rows.map(row=>row.runId),['original','latest']);
  assert.equal(rows[0].canApply,false);assert.equal(rows[1].canApply,true);
  const older=prepareCampaignReplay(region,pilot,'original',missionDefinitions);assert.ok(older.ok,older.reason);
  older.run.stage='success';older.region.missionGraph.flags['ch1.report']='locked-branch';
  const rejected=applyCampaignReplay(region,pilot,older,missionDefinitions);assert.equal(rejected.applied,false);assert.match(rejected.reason,/later chapter/);
  assert.equal(state.flags['ch1.report'],undefined);
  const current=prepareCampaignReplay(region,pilot,'latest',missionDefinitions);assert.ok(current.ok,current.reason);
  current.run.stage='success';current.region.missionGraph.flags['ch1.ionaFate']='latest-branch';
  assert.equal(applyCampaignReplay(region,pilot,current,missionDefinitions).applied,true);
  assert.equal(state.flags['ch1.ionaFate'],'latest-branch');
});
test('a real successful solo run survives the v7 graph round trip and can be replayed',()=>{
  const c=evaluateMindWar({coop:false});assert.equal(c.run().stage,'success');
  c.region.missionGraph=JSON.parse(JSON.stringify(c.region.missionGraph));
  const rows=replayLibrary(c.region,c.pilot,missionDefinitions),row=rows.find(entry=>entry.missionId==='ch1-mind-war');assert.ok(row);assert.equal(new Set(rows.map(entry=>entry.missionId)).size,rows.length);
  assert.ok(row.official.choices.length);assert.equal(row.revised,undefined);
  const replay=prepareCampaignReplay(c.region,c.pilot,row.runId,missionDefinitions);
  assert.ok(replay.ok,replay.reason);assert.equal(replay.run.stage,'active');
});
test('Journal tags numbered campaign leads and active runs without tagging ordinary missions',()=>{
  const {region,pilot,state}=setup();state.runs.length=0;
  const initial=missionSystemView(region,pilot,missionDefinitions);
  assert.equal(initial.leads.find(row=>row.id==='ch1-firing-line')?.chapter,1);
  assert.equal(initial.offers.find(row=>row.id==='ch1-firing-line')?.chapter,1);
  assert.ok(initial.offers.some(row=>row.kind!=='campaign'&&row.chapter===undefined));
  // Tested through the ordinary accept path with the same reward adapter as replays.
  region.missionRewardAdapter={seed:()=> 'journal',nonce:()=> 'journal',draw:()=>null};
  assert.ok(missionOrder(region,pilot,{action:'accept',missionId:'ch1-firing-line',offerRevision:state.worldRevision},missionDefinitions));
  const active=missionSystemView(region,pilot,missionDefinitions);
  assert.equal(active.activeRuns.find(row=>row.missionId==='ch1-firing-line')?.chapter,1);
  assert.ok(active.leads.every(row=>row.id!=='ch1-firing-line'));
});
test('fresh replay clears a full hold and stale controls, and launches from the issuer berth',()=>{
  const target=definitions.find(d=>d.id==='ch1-mind-war'),{region,pilot,original}=setup(target);
  Object.assign(pilot,{x:100000,y:100000,z:100000,interactPending:true,throttle:1,seq:500,jump:{phase:'depart'}});
  Object.assign(pilot.account,{crates:100,ore:100,commodityCargo:{ore:100},missionCargo:{quantity:2},tradeEscrow:{crates:2},encounterTransit:{quantity:1}});
  const replay=prepareCampaignReplay(region,pilot,original.id,missionDefinitions);assert.ok(replay.ok,replay.reason);
  const world=replay.region.get('new_harbor'),site=world.sites.find(s=>s.id==='harbor');
  assert.ok(withinSiteRange(replay.pilot,site));assert.equal(replay.pilot.seq,-1);assert.equal(replay.pilot.account.crates,0);assert.equal(replay.pilot.account.missionCargo,null);
  assert.equal(replay.pilot.account.encounterTransit,undefined);assert.equal(pilot.account.encounterTransit.quantity,1);
  assert.ok(setInput(world,replay.pilot.id,{seq:0,interact:true}));tick(world,.05);assert.equal(replay.pilot.docked,false);
  assert.ok(withinSiteRange(replay.pilot,site)===false);assert.equal(pilot.account.crates,100);
});
test('latest personal success is listed once and official flag overrides feed later replay',()=>{
  const first=definitions[0],later=definitions[1],{region,pilot,state,original}=setup(first);
  original.history=[{node:'report'},{choice:'report'}];
  const newest={...structuredClone(original),id:'newest'};state.runs.push(newest);
  assert.deepEqual(replayLibrary(region,pilot,missionDefinitions).map(r=>r.runId),['newest']);
  const replay=prepareCampaignReplay(region,pilot,'newest',missionDefinitions);assert.ok(replay.ok,replay.reason);
  replay.run.stage='success';replay.run.history=[{node:'report'},{choice:'company'},{node:'log'},{choice:'londo'}];
  Object.assign(replay.region.missionGraph.flags,{'ch1.report':'company','ch1.raiderLog':'londo'});
  const preview=projectCampaignReplay(region,pilot,replay,missionDefinitions);assert.deepEqual(Object.keys(preview.flags),['ch1.report','ch1.raiderLog']);
  assert.ok(applyCampaignReplay(region,pilot,replay,missionDefinitions).applied);
  const other={...structuredClone(newest),id:'later',definitionId:later.id,definitionSnapshot:structuredClone(later)};state.runs.push(other);
  const laterReplay=prepareCampaignReplay(region,pilot,'later',missionDefinitions);assert.ok(laterReplay.ok,laterReplay.reason);
  assert.equal(laterReplay.region.missionGraph.flags['ch1.report'],'company');assert.equal(laterReplay.region.missionGraph.flags['ch1.raiderLog'],'londo');
});
test('a concurrent replay cannot overwrite a changed official baseline',()=>{
  const {region,pilot,original}=setup(),a=prepareCampaignReplay(region,pilot,original.id,missionDefinitions),b=prepareCampaignReplay(region,pilot,original.id,missionDefinitions);
  assert.ok(a.ok&&b.ok);a.run.stage='success';b.run.stage='success';
  assert.ok(applyCampaignReplay(region,pilot,a,missionDefinitions).applied);
  assert.match(applyCampaignReplay(region,pilot,b,missionDefinitions).reason,/changed since/);
});
test('a rejected stale action rolls back the graph without stranding replay projection or settlement',()=>{
  const {region,pilot,original}=setup(),replay=prepareCampaignReplay(region,pilot,original.id,missionDefinitions);
  assert.ok(replay.ok);const old=replay.run,id=replay.checkpoint.sessionRunId;
  assert.equal(missionOrder(replay.region,replay.pilot,{action:'choose',runId:id,runRevision:-1,choiceId:'carry'},missionDefinitions),false);
  const current=replay.region.missionGraph.runs.find(run=>run.id===id);assert.notEqual(current,old);
  assert.equal(projectCampaignReplay(region,pilot,replay,missionDefinitions).ok,true);
  assert.ok(missionOrder(replay.region,replay.pilot,{action:'choose',runId:id,runRevision:current.revision,choiceId:'carry'},missionDefinitions));
  current.stage='success';assert.equal(applyCampaignReplay(region,pilot,replay,missionDefinitions).applied,true);
});
test('replacing Mind War never changes the separately consumed Morden lead',()=>{
  const {region,pilot,state,original}=setup(definitions.find(d=>d.id==='ch1-mind-war'));
  state.flags['ch1.mordenPending']=false;
  const replay=prepareCampaignReplay(region,pilot,original.id,missionDefinitions);assert.ok(replay.ok);
  replay.run.stage='success';replay.region.missionGraph.flags['ch1.mordenPending']=true;
  assert.ok(applyCampaignReplay(region,pilot,replay,missionDefinitions).applied);
  assert.equal(state.flags['ch1.mordenPending'],false);
});
test('a real Mind War replay follows the other branch and replaces only its narrative outcome',()=>{
  const c=evaluateMindWar({coop:false,choice:'register'}),account=JSON.stringify(c.pilot.account),year=c.graph().year;
  const replay=prepareCampaignReplay(c.region,c.pilot,c.run().id,missionDefinitions);assert.ok(replay.ok,replay.reason);
  const {region,pilot,run}=replay,choices={ask:'fly',corps:'later',ramp:'unregistered',ashore:'homeward'};
  for(let steps=0;steps<30&&run.stage==='active';steps++){
    const node=run.definitionSnapshot.nodes[run.node],objective=node.objective;
    if(objective.type==='choice'){
      if(node.at)place(region,pilot,node.at.systemId,{portId:node.at.portId});
      assert.ok(missionOrder(region,pilot,{action:'choose',runId:run.id,runRevision:run.revision,choiceId:choices[run.node]},missionDefinitions),region.missionGraph.notice);
    }else{
      if(objective.type==='escort'){
        const ship=findMissionEntities(region,run,objective.group)[0];assert.ok(ship);
        place(region,pilot,objective.systemId,{position:[ship.x+60,ship.y,ship.z]});ship.missionGateDone=true;
      }else if(objective.type==='travel')place(region,pilot,objective.systemId,{position:objective.position});
      else if(objective.type==='dock')place(region,pilot,objective.systemId,{portId:objective.portId});
      else assert.fail('Unexpected objective '+objective.type);
      advanceMissionSystem(region,.5,missionDefinitions);
    }
  }
  assert.equal(run.stage,'success');assert.equal(region.missionGraph.flags['ch1.ionaFate'],'free');
  assert.ok(applyCampaignReplay(c.region,c.pilot,replay,missionDefinitions).applied);
  assert.equal(c.region.missionGraph.flags['ch1.ionaRegistered'],false);assert.equal(c.region.missionGraph.flags['ch1.ionaFate'],'free');
  assert.equal(JSON.stringify(c.pilot.account),account);assert.equal(c.region.missionGraph.year,year);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {addPilot} from './flight.mjs';
import {missionOrder,advanceMissionSystem} from './mission-system.mjs';
import {campaignDispatches,captureCampaignDispatchState,narnOccupied,recordCampaignDispatchTransitions} from './campaign-dispatches.mjs';
import {landingNews} from './landing-news.mjs';
import {buildMissionResult} from './mission-result.mjs';
import {place,prepare,newRegion} from './mission-autoplay-support.mjs';
import {prepareCampaignReplay} from './campaign-replay.mjs';

const byId=id=>missionDefinitions.find(d=>d.id===id);
function start(id,year){
  const region=newRegion(),def=byId(id),world=region.get(def.contact.systemId);addPilot(world,'pilot','Pilot');
  const pilot=world.pilots.get('pilot');pilot.legalId='seat:pilot';prepare(region,def,pilot);region.missionGraph.year=year;
  place(region,pilot,def.contact.systemId,{portId:def.contact.portId});
  assert.ok(missionOrder(region,pilot,{action:'accept',missionId:id,offerRevision:region.missionGraph.worldRevision},missionDefinitions),region.missionGraph.notice);
  return {region,pilot,run:region.missionGraph.runs.at(-1),def};
}
const choose=(c,id)=>assert.ok(missionOrder(c.region,c.pilot,{action:'choose',runId:c.run.id,runRevision:c.run.revision,choiceId:id},missionDefinitions),c.region.missionGraph.notice);
const news=(region,systemId,routes=[])=>landingNews(region,region.get(systemId),{systemName:systemId,routes});

test('Chrysalis terminal outcomes record the open war dispatch alongside their own epilogues',()=>{
  for(const [node,choice,outcome,phrase] of [['record','whole','success','sealed and complete'],['record','copy','success','private copy'],['seized','reportSeizure','failure','no record of how the crates came aboard']]){
    const c=start('ch1-chrysalis',2258);
    assert.ok(!news(c.region,'epsilon').some(row=>row.headline==='Centauri and Narn at war'));
    // Stage actual terminal choices, without claiming the preceding mission was flown.
    c.run.node=node;choose(c,choice);
    assert.equal(c.run.stage,outcome);assert.equal(c.region.missionGraph.year,2259);
    assert.deepEqual(campaignDispatches(c.region).map(row=>row.id),['centauri-narn-war']);
    const result=buildMissionResult({run:c.run,definition:c.def});
    assert.deepEqual(result.dispatches,campaignDispatches(c.region));assert.ok(result.epilogue.includes(phrase));
    const [report]=result.dispatches;
    assert.ok(news(c.region,'epsilon').some(row=>row.headline===report.headline));
    c.region.missionGraph.flags['canon.narnSurrender']=true;
    assert.ok(!news(c.region,'epsilon').some(row=>row.headline===report.headline));
  }
});

test('open-war dispatch is one-way, repeatable per run and not backfilled to old saves',()=>{
  const state={year:2258,flags:{},campaignDispatches:[]},first={},replay={};
  let before=captureCampaignDispatchState(state);state.year=2259;recordCampaignDispatchTransitions(state,first,before);
  before=captureCampaignDispatchState(state);state.flags['canon.narnSurrender']=true;recordCampaignDispatchTransitions(state,{},before);
  assert.deepEqual(state.campaignDispatches.map(row=>row.id),['centauri-narn-war','narn-occupation']);
  before=captureCampaignDispatchState(state);state.flags['canon.narnSurrender']=false;recordCampaignDispatchTransitions(state,{},before);
  assert.equal(state.campaignDispatches.length,2,'clearing a flag cannot invent another open-war transition');
  state.year=2258;before=captureCampaignDispatchState(state);state.year=2259;recordCampaignDispatchTransitions(state,replay,before);
  assert.deepEqual(replay.dispatches,first.dispatches);assert.equal(state.campaignDispatches.length,2);
  assert.deepEqual(campaignDispatches({missionGraph:{year:2259,flags:{}}}),[]);
});

test('real Twilight surrender records the live dispatch mid-run and carries it into the result',()=>{
  const c=start('ch2-twilight',2259);assert.equal(narnOccupied(c.region.missionGraph),false);
  choose(c,'load');place(c.region,c.pilot,'narn',{position:c.run.definitionSnapshot.nodes.narnApproach.objective.position});
  advanceMissionSystem(c.region,.05,missionDefinitions);
  assert.equal(c.run.node,'surrender');assert.equal(narnOccupied(c.region.missionGraph),true);
  const entries=campaignDispatches(c.region);assert.deepEqual(entries.map(row=>row.id),['narn-occupation']);
  assert.deepEqual(c.run.dispatches,entries);assert.deepEqual(buildMissionResult({run:c.run,definition:c.def}).dispatches,entries);
  assert.ok(news(c.region,'narn').some(row=>row.headline===entries[0].headline));
  assert.ok(news(c.region,'gthar_approach',[{destination:'narn',name:'Narn',hops:1}]).some(row=>row.headline===entries[0].headline));
});

test('Shadow Dancing year transition records liberation and v7 saves show current news without invented history',()=>{
  const c=start('ch3-shadow-dancing',2260);assert.equal(narnOccupied(c.region.missionGraph),true);
  // Stage the real final choice to isolate the resolution-year effect; no earlier mission objectives are claimed as played.
  c.run.node='civiliansEscaped';place(c.region,c.pilot,'gorash',{position:[0,0,0]});
  advanceMissionSystem(c.region,.05,missionDefinitions);
  place(c.region,c.pilot,'epsilon',{portId:'station'});advanceMissionSystem(c.region,.05,missionDefinitions);
  assert.equal(c.run.node,'civilianDebrief');choose(c,'tend');assert.equal(c.region.missionGraph.year,2261);
  assert.deepEqual(campaignDispatches(c.region).map(row=>row.id),['narn-liberation']);
  assert.deepEqual(c.run.dispatches,campaignDispatches(c.region));
  assert.deepEqual(buildMissionResult({run:c.run,definition:c.def}).dispatches,c.run.dispatches);
  const old=newRegion();old.missionGraph={year:2261,flags:{},resolved:[]};
  assert.deepEqual(campaignDispatches(old),[]);assert.ok(news(old,'narn').some(row=>row.headline==='Narn occupation ends'));
  old.missionGraph.year=2260;assert.ok(news(old,'narn').some(row=>row.headline==='Narn under occupation'));
  assert.ok(!news(old,'epsilon').some(row=>row.headline==='Narn under occupation'));
  old.missionGraph.year=2259;assert.ok(!news(old,'narn').some(row=>row.headline==='Narn under occupation'));
});

test('the recovered case debrief publishes liberation once',()=>{
  const c=start('ch3-shadow-dancing',2260);
  // Earlier recovery and delivery are staged; use the shipped debrief and its real choice.
  c.run.node='sorelRecoveryDebrief';place(c.region,c.pilot,'epsilon',{portId:'station'});
  choose(c,'send');
  assert.equal(c.run.stage,'success');assert.equal(c.region.missionGraph.year,2261);
  assert.deepEqual(campaignDispatches(c.region).map(row=>row.id),['narn-liberation']);
  assert.deepEqual(buildMissionResult({run:c.run,definition:c.def}).dispatches.map(row=>row.id),['narn-liberation']);
  advanceMissionSystem(c.region,.05,missionDefinitions);
  assert.equal(campaignDispatches(c.region).length,1);
});

test('same-system crew get the dispatch result and an absent crew member is not interrupted',()=>{
  const c=start('ch1-chrysalis',2258),home=c.region.get('epsilon');
  for(const id of ['wing','absent']){addPilot(home,id,id);const p=home.pilots.get(id);p.legalId='seat:'+id;
    assert.ok(missionOrder(c.region,p,{action:'helpAndTrack',runId:c.run.id,runRevision:c.run.revision},missionDefinitions),c.region.missionGraph.notice);}
  const wing=home.pilots.get('wing'),absent=home.pilots.get('absent');place(c.region,wing,'epsilon',{portId:'station'});place(c.region,absent,'wayfarer',{portId:'wayfarer-port'});
  c.run.node='record';choose(c,'whole');
  assert.deepEqual(c.pilot.account.missionResult.dispatches.map(row=>row.id),['centauri-narn-war']);
  assert.deepEqual(wing.account.missionResult.dispatches.map(row=>row.id),['centauri-narn-war']);
  assert.equal(absent.account.missionResult,undefined);
});

test('a private replay records its transition without altering live dispatch history',()=>{
  const c=start('ch1-chrysalis',2258);c.run.node='record';choose(c,'whole');
  place(c.region,c.pilot,'epsilon',{portId:'station'});
  const history=structuredClone(c.region.missionGraph.campaignDispatches);
  const replay=prepareCampaignReplay(c.region,c.pilot,c.run.id,missionDefinitions);assert.ok(replay.ok,replay.reason);
  replay.run.node='record';assert.ok(missionOrder(replay.region,replay.pilot,{action:'choose',runId:replay.run.id,runRevision:replay.run.revision,choiceId:'copy'},missionDefinitions),replay.region.missionGraph.notice);
  assert.deepEqual(replay.run.dispatches.map(row=>row.id),['centauri-narn-war']);
  assert.deepEqual(c.region.missionGraph.campaignDispatches,history);
});

test('an old in-progress Twilight run gets its debrief without backfilling history',()=>{
  const c=start('ch2-twilight',2259);c.region.missionGraph.flags['canon.narnSurrender']=true;
  delete c.run.dispatches;delete c.region.missionGraph.campaignDispatches;
  // Stage a real terminal choice from a saved run that already passed surrender.
  c.run.node='fall';choose(c,'keep');
  assert.equal(c.run.stage,'success');assert.deepEqual(c.run.dispatches.map(row=>row.id),['narn-occupation']);
  assert.deepEqual(campaignDispatches(c.region),[]);
});

test('replays retain their own dispatch and a flag reversal is not a liberation',()=>{
  const state={year:2259,flags:{},campaignDispatches:[]},first={},replay={};
  let before=captureCampaignDispatchState(state);state.flags['canon.narnSurrender']=true;recordCampaignDispatchTransitions(state,first,before);
  before=captureCampaignDispatchState(state);state.flags['canon.narnSurrender']=false;recordCampaignDispatchTransitions(state,{},before);
  assert.deepEqual(state.campaignDispatches.map(row=>row.id),['narn-occupation']);
  before=captureCampaignDispatchState(state);state.flags['canon.narnSurrender']=true;recordCampaignDispatchTransitions(state,replay,before);
  assert.deepEqual(replay.dispatches,first.dispatches);assert.equal(state.campaignDispatches.length,1);
  before=captureCampaignDispatchState(state);state.year=2261;recordCampaignDispatchTransitions(state,replay,before);
  assert.deepEqual(state.campaignDispatches.map(row=>row.id),['narn-occupation','narn-liberation']);
});

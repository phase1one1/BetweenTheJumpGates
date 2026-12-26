// The order of chapter 4 and the day Narn is freed, for a new campaign and for saves made before 4.1 was required.
import test from 'node:test';
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {addPilot} from './flight.mjs';
import {initializeMissionSystem,missionOrder,missionSystemView,advanceMissionSystem} from './mission-system.mjs';
import {campaignDispatches,captureCampaignDispatchState,narnOccupied,recordCampaignDispatchTransitions} from './campaign-dispatches.mjs';
import {landingNews} from './landing-news.mjs';
import {place,newRegion} from './mission-autoplay-support.mjs';

const byId=id=>missionDefinitions.find(d=>d.id===id);
const chapters123=missionDefinitions.filter(d=>d.kind==='campaign'&&d.chapter<4).map(d=>d.id);
function save({resolved=chapters123,flags={},year=2261}={}){
  const region=newRegion(),world=region.get('epsilon');addPilot(world,'pilot','Pilot');
  const pilot=world.pilots.get('pilot');pilot.legalId='seat:pilot';region.missionOnline?.add(pilot.legalId);
  const state=initializeMissionSystem(region,missionDefinitions);Object.assign(state,{year,resolved:[...resolved],completed:[...resolved]});Object.assign(state.flags,flags);
  place(region,pilot,'epsilon',{portId:'station'});
  return {region,pilot,state};
}
const eligible=(c,id)=>{const {systemId,portId}=byId(id).contact;place(c.region,c.pilot,systemId,{portId});
  return missionSystemView(c.region,c.pilot,missionDefinitions).offers.find(row=>row.id===id)?.eligible===true;};
const open=c=>['ch4-apotheosis','ch4-long-night','ch4-into-the-fire','side-proxima'].filter(id=>eligible(c,id));
const headline=c=>landingNews(c.region,c.region.get('narn'),{systemName:'Narn',routes:[]}).map(row=>row.headline);

test('titles number the campaign in the order it is flown',()=>{
  assert.deepEqual(['ch4-apotheosis','ch4-into-the-fire','side-proxima','ch4-darkness-light','ch4-endgame'].map(id=>byId(id).title.split(' · ')[0]),['4.1','4.2','4.3','4.4','4.5']);
  assert.ok(byId('ch4-into-the-fire').requirements.resolved.includes('ch4-apotheosis'));assert.equal(byId('ch4-long-night').kind,'arc');
});

test('3.3 just done: 4.1 is next, Narn is still occupied, and 4.1 opens The Long Night beside 4.2',()=>{
  const c=save();assert.deepEqual(open(c),['ch4-apotheosis']);assert.equal(narnOccupied(c.state),true);
  c.state.resolved.push('ch4-apotheosis');assert.deepEqual(open(c),['ch4-long-night','ch4-into-the-fire']);
  assert.equal(narnOccupied(c.state),true,'4.1 does not free Narn');
});

test('a save with Into the Fire on offer but no 4.1 is offered 4.1 first',()=>{
  const c=save();assert.ok(eligible(c,'ch4-apotheosis')&&!eligible(c,'ch4-into-the-fire'));
});

test('a save flying Into the Fire without 4.1 keeps the run it stored',()=>{
  const c=save({resolved:[...chapters123,'ch4-apotheosis']}),{systemId,portId}=byId('ch4-into-the-fire').contact;place(c.region,c.pilot,systemId,{portId});
  assert.ok(missionOrder(c.region,c.pilot,{action:'accept',missionId:'ch4-into-the-fire',offerRevision:c.state.worldRevision},missionDefinitions),c.state.notice);
  const run=c.state.runs.at(-1);
  // As the older save stored it: 4.1 was never flown, and the definition did not ask for it.
  c.state.resolved=[...chapters123];c.state.completed=[...chapters123];
  run.definitionSnapshot.requirements.resolved=run.definitionSnapshot.requirements.resolved.filter(id=>id!=='ch4-apotheosis');
  for(let i=0;i<20;i++)advanceMissionSystem(c.region,.5,missionDefinitions);
  assert.equal(run.stage,'active');assert.ok(missionSystemView(c.region,c.pilot,missionDefinitions).active?.actions.length,'the run can still be answered');
});

test('a save past Into the Fire loses nothing: Narn stays free, 4.1 and The Long Night are closed and 4.3 is open',()=>{
  const c=save({resolved:[...chapters123,'ch4-into-the-fire'],flags:{'canon.ancientsDeparted':true}});
  assert.deepEqual(open(c),['side-proxima']);assert.equal(narnOccupied(c.state),false);assert.ok(!headline(c).includes('Narn under occupation'));
  const later=save({year:2262,resolved:chapters123});assert.equal(narnOccupied(later.state),false,'nothing waits past the year');
});

test('Narn is freed when The Long Night ends, won or lost, or when Into the Fire ends without it',()=>{
  const ends=[['ch4-long-night','rising'],['ch4-long-night','seized'],['ch4-into-the-fire','quiet'],['ch4-into-the-fire','relieved']];
  for(const [id,name] of ends){
    const node=byId(id).nodes[name],effects=[...(node.enter??[]),...(node.choices??[]).flatMap(row=>row.effects??[]),...(node.onSuccessEffects??[]),...(node.events??[]).flatMap(row=>row.effects??[])];
    assert.ok(effects.some(e=>e.type==='flag'&&e.key==='canon.narnFreed'&&e.value===true),id+'/'+name);
  }
  const c=save(),run={};let before=captureCampaignDispatchState(c.state);
  c.state.flags['canon.narnFreed']=true;recordCampaignDispatchTransitions(c.state,run,before);
  assert.deepEqual(run.dispatches.map(row=>row.id),['narn-liberation']);assert.equal(narnOccupied(c.state),false);
  before=captureCampaignDispatchState(c.state);c.state.flags['canon.ancientsDeparted']=true;const second={};recordCampaignDispatchTransitions(c.state,second,before);
  assert.equal(second.dispatches,undefined,'told once');
});

test('a save that read the liberation at the end of 3.3 does not show it while Narn is still occupied',()=>{
  const c=save();c.state.campaignDispatches=[{id:'narn-liberation',title:'Narn is free',text:'The Centauri have withdrawn.',year:2261}];
  assert.deepEqual(campaignDispatches(c.region),[]);
  c.state.flags['canon.narnFreed']=true;assert.equal(campaignDispatches(c.region).length,1);
});

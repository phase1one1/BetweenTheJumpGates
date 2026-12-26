// Mission design plan P2: E4 social-area offers, E5 leads, E6 arrival scenes. Fixture definitions test the rules; the real-content
// reachability sweeps live in port-action-sweep.test.mjs and mission-autoplay.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import {validateMissionDefinitions} from './mission-graph.mjs';
import {initializeMissionSystem,missionOrder,missionSystemView,advanceMissionSystem} from './mission-system.mjs';
import {createRegion} from './regional.mjs';
import {addPilot} from './flight.mjs';
import {attachMissionRewardAdapter} from '../../apps/server/mission-reward-adapter.mjs';
import {testBrief} from './test-brief.mjs';
import {offerOf,sceneBerths,sceneOf} from './mission-offers.mjs';
import {venueResidents,offerResident,venueOf,leadText} from './mission-venue.mjs';
import {socialVenues} from '../../content/systems/social-venues.mjs';

const issuer={name:'Dispatcher',role:'Dispatcher',systemId:'epsilon',portId:'station'};
const option=(id,next,rest={})=>({id,label:id,consequence:'Someone remembers.',next,...rest});
const dock=(portId,onSuccess)=>({title:'Dock '+portId,text:'Dock.',objective:{type:'dock',systemId:'epsilon',portId},onSuccess});
function definition({id='scn',kind='arc',nodes,start='n0',extra={},requirements={}}){
  return {id,version:1,brief:testBrief,kind,title:'Title '+id,contact:issuer,premise:'Premise.',stakes:'Stakes.',requirements,start,rewards:{credits:40,failureCredits:5},nodes,...extra};
}
// n0 (start, offered at the station) -> dock at Kilo -> n1 -> travel -> n2 (comms) -> n3 (explicit berth) -> n6 | d2 | d3.
// d2 docks at the station and d3 at Kilo; both lead to n4, which therefore has no single berth.
const scenes=()=>definition({nodes:{
  n0:{title:'Start',text:'Start.',objective:{type:'choice'},choices:[option('go','d1')]},
  d1:dock('surface','n1'),
  n1:{title:'At Kilo',text:'At Kilo.',objective:{type:'choice'},choices:[option('go','t1')]},
  t1:{title:'Fly',text:'Fly.',objective:{type:'travel',systemId:'epsilon',position:[0,0,0],radius:50},onSuccess:'n2'},
  n2:{title:'Hail',text:'Hail.',objective:{type:'choice'},choices:[option('go','n3'),option('again','t2')]},
  t2:{title:'Fly on',text:'Fly on.',objective:{type:'travel',systemId:'epsilon',position:[0,0,0],radius:50},onSuccess:'success'},
  n3:{title:'Berth',text:'Berth.',at:{systemId:'epsilon',portId:'station'},objective:{type:'choice'},choices:[option('stay','n6'),option('home','d2'),option('kilo','d3')]},
  n6:{title:'Chain',text:'Chain.',objective:{type:'choice'},choices:[option('end','success')]},
  d2:dock('station','n4'),d3:dock('surface','n4'),
  n4:{title:'Split',text:'Split.',objective:{type:'choice'},choices:[option('end','success')]}}});

function setup(defs,{port='station'}={}){
  const region=createRegion(),w=region.get('epsilon');attachMissionRewardAdapter(region);region.missionOnline=new Set();
  addPilot(w,'p','Pilot');const pilot=w.pilots.get('p');pilot.legalId='seat-p';Object.assign(pilot,{docked:true,portId:port});region.missionOnline.add('seat-p');
  initializeMissionSystem(region,defs);
  // A rolled-back transaction replaces the graph, so it is always read from the region.
  return {region,pilot,get state(){return region.missionGraph;},view:()=>missionSystemView(region,pilot,defs),run:()=>region.missionGraph.runs.at(-1)};
}
const accept=(env,defs,id)=>assert.equal(missionOrder(env.region,env.pilot,{action:'accept',missionId:id,offerRevision:env.state.worldRevision},defs),true,env.state.notice);
const choose=(env,defs,choiceId)=>assert.equal(missionOrder(env.region,env.pilot,{action:'choose',runId:env.run().id,runRevision:env.run().revision,choiceId},defs),true,env.state.notice);

test('a definition with no offer derives one from its contact; a declared offer wins', () => {
  const plain=scenes();
  assert.deepEqual(offerOf(plain),{systemId:'epsilon',portId:'station',by:'Dispatcher',approach:'person'});
  const declared={systemId:'epsilon',portId:'surface',by:'Nessa Boyd',approach:'bar',zone:'Mess'};
  assert.deepEqual(offerOf({...plain,offer:declared}),declared);
});

test('the validator checks offer and node at shapes', () => {
  const ok=definition({nodes:scenes().nodes,extra:{offer:{systemId:'epsilon',portId:'surface',by:'Nessa Boyd',approach:'bar'}}});
  assert.doesNotThrow(()=>validateMissionDefinitions([ok]));
  const bad=(patch,message)=>assert.throws(()=>validateMissionDefinitions([definition({nodes:scenes().nodes,extra:{offer:{systemId:'epsilon',portId:'surface',by:'Nessa Boyd',approach:'bar',...patch}}})]),message);
  bad({approach:'shout'},/approach/);bad({portId:'nowhere'},/offer berth/);bad({by:''},/named giver/);bad({stray:1},/unsupported/);bad({approach:'broker'},/requirements\.pull or requirements\.compact/);
  assert.doesNotThrow(()=>validateMissionDefinitions([definition({nodes:scenes().nodes,requirements:{pull:{side:'order',min:3}},extra:{offer:{systemId:'epsilon',portId:'station',by:'Broker',approach:'broker'}}})]));
  const at=patch=>{const d=scenes();d.nodes.n3={...d.nodes.n3,at:patch};return d;};
  assert.throws(()=>validateMissionDefinitions([at({systemId:'epsilon',portId:'nowhere'})]),/scene berth/);
  assert.throws(()=>validateMissionDefinitions([at({systemId:'epsilon'})]),/scene berth/);
  const notChoice=scenes();notChoice.nodes.t1={...notChoice.nodes.t1,at:{systemId:'epsilon',portId:'station'}};
  assert.throws(()=>validateMissionDefinitions([notChoice]),/only a choice node/);
});

test('arrival scenes: own at wins, dock and deliver inherit their port, others are comms', () => {
  const d=scenes(),berths=sceneBerths(d);
  assert.deepEqual(berths.get('n0'),{systemId:'epsilon',portId:'station'},'the start scene is at the offer berth');
  assert.deepEqual(berths.get('n1'),{systemId:'epsilon',portId:'surface'},'follows a dock objective');
  assert.equal(berths.get('n2'),null,'follows a travel objective: a comms scene');
  assert.deepEqual(berths.get('n3'),{systemId:'epsilon',portId:'station'},'its own at');
  assert.deepEqual(berths.get('n6'),{systemId:'epsilon',portId:'station'},'follows a landing scene');
  assert.deepEqual(berths.get('n4'),{systemId:'epsilon',portId:'station',debrief:true},'two docks at different berths lead in, but its one answer ends the mission: a debrief at the offer berth');
  assert.deepEqual(sceneOf(d,'n1'),{kind:'landing',systemId:'epsilon',portId:'surface'});
  assert.deepEqual(sceneOf(d,'n2'),{kind:'comms'});
  assert.equal(sceneOf(d,'d1'),undefined,'only choice nodes are scenes');
  // A deliver objective inherits like a dock.
  const deliver=definition({nodes:{a:{title:'Carry',text:'Carry.',objective:{type:'deliver',cargo:'box',systemId:'epsilon',portId:'surface'},onSuccess:'b'},b:{title:'Talk',text:'Talk.',objective:{type:'choice'},choices:[option('end','success')]}},start:'a'});
  assert.deepEqual(sceneBerths(deliver).get('b'),{systemId:'epsilon',portId:'surface'});
  // The start node's berth is the offer's, not the contact's.
  const offered=definition({nodes:{b:{title:'Talk',text:'Talk.',objective:{type:'choice'},choices:[option('end','success')]}},start:'b',extra:{offer:{systemId:'epsilon',portId:'surface',by:'Nessa Boyd',approach:'bar'}}});
  assert.deepEqual(sceneBerths(offered).get('b'),{systemId:'epsilon',portId:'surface'});
});

test('a comms scene whose answers all end the mission or lead to scenes at the offer berth is a debrief at that berth',()=>{
  const d=definition({nodes:{
    f:{title:'Fly',text:'Fly.',objective:{type:'travel',systemId:'epsilon',position:[0,0,0],radius:50},onSuccess:'win',onFailure:'lost'},
    win:{title:'Win',text:'Win.',objective:{type:'choice'},choices:[option('end','success')]},
    lost:{title:'Lost',text:'Lost.',objective:{type:'choice'},choices:[option('end','failure')]},
    after:{title:'After',text:'After.',objective:{type:'choice'},choices:[option('go','win')]},
    fork:{title:'Fork',text:'Fork.',objective:{type:'choice'},choices:[option('a','f'),option('b','win')]}},start:'f'});
  assert.deepEqual(sceneOf(d,'win'),{kind:'landing',systemId:'epsilon',portId:'station',debrief:true});
  assert.equal(sceneOf(d,'lost').debrief,true);
  assert.equal(sceneOf(d,'after').debrief,true,'an answer that leads to a debrief keeps the scene a debrief');
  assert.deepEqual(sceneOf(d,'fork'),{kind:'comms'},'one answer that flies on keeps it a flight scene');
});

test('the projection opens a landing scene on docking and not before', () => {
  const defs=[scenes()],env=setup(defs);
  accept(env,defs,'scn');
  let active=env.view().active;
  assert.deepEqual(active.scene,{kind:'landing',systemId:'epsilon',portId:'station',node:'n0',here:true,opening:true});
  choose(env,defs,'go');                                   // now a dock objective at Kilo
  assert.equal(env.view().active.scene,undefined);
  Object.assign(env.pilot,{docked:true,portId:'surface'});
  advanceMissionSystem(env.region,.5,defs);                // docking flows straight into the next scene
  active=env.view().active;
  assert.equal(env.run().node,'n1');
  assert.deepEqual(active.scene,{kind:'landing',systemId:'epsilon',portId:'surface',node:active.scene.node,here:true});
  Object.assign(env.pilot,{docked:true,portId:'station'});
  active=env.view().active;
  assert.equal(active.scene.here,false);
  assert.equal(active.siteId,'surface','guidance points at the scene berth');
  Object.assign(env.pilot,{docked:false,portId:null});
  assert.equal(env.view().active.scene.here,false);
  Object.assign(env.pilot,{docked:true,portId:'surface'});
  choose(env,defs,'go');                                   // travel
  Object.assign(env.pilot,{docked:false,portId:null,x:0,y:0,z:0});
  advanceMissionSystem(env.region,.5,defs);
  assert.equal(env.run().node,'n2');
  assert.deepEqual(env.view().active.scene,{kind:'comms',node:'n2'},'a flight scene is a comms scene');
});

test('an offer is given at its own berth, by a venue resident, in the way it declares', () => {
  const offered=definition({id:'far',nodes:{n0:{title:'T',text:'T.',objective:{type:'choice'},choices:[option('end','success')]}},
    extra:{offer:{systemId:'epsilon',portId:'surface',by:'Nessa Boyd',approach:'bar'}}});
  const defs=[offered];
  const away=setup(defs),row=()=>away.view().offers.find(o=>o.id==='far');
  assert.equal(row().here,false);assert.equal(row().approach,'bar');assert.equal(row().by,'Nessa Boyd');
  assert.match(row().blockedReason,/Dock at Epsilon III/);
  assert.equal(missionOrder(away.region,away.pilot,{action:'accept',missionId:'far',offerRevision:away.state.worldRevision},defs),false,'the contact berth no longer counts');
  Object.assign(away.pilot,{docked:true,portId:'surface'});
  assert.equal(row().here,true);assert.equal(row().resident,'Nessa Boyd');assert.equal(row().eligible,true);
  assert.deepEqual(away.view().residents,['Nessa Boyd'],'Kilo’s mess: only the regular, the radio technician, when no one there has an offer');
  accept(away,defs,'far');
  assert.equal(away.run().pickup.portId,'surface','cargo pickups default to the offer berth');
  // Derived offers: the contact is not a resident, so the assigned one speaks for the issuer.
  const derived=definition({id:'derived',kind:'campaign',nodes:offered.nodes});
  const env=setup([derived]),line=env.view().offers.find(o=>o.id==='derived');
  assert.equal(line.approach,'person');assert.equal(line.by,'Dispatcher');assert.equal(line.resident,'Sera Imani');
});

test('a broker offer is gated by pull and shown only to a pilot who qualifies', () => {
  const broker=definition({id:'brk',nodes:{n0:{title:'T',text:'T.',objective:{type:'choice'},choices:[option('end','success')]}},requirements:{pull:{side:'order',min:3}},
    extra:{offer:{systemId:'epsilon',portId:'station',by:'Daro Sek',approach:'broker'}}});
  const env=setup([broker]),row=()=>env.view().offers.find(o=>o.id==='brk');
  assert.equal(row().eligible,false);
  assert.equal(missionOrder(env.region,env.pilot,{action:'accept',missionId:'brk',offerRevision:env.state.worldRevision},[broker]),false);
  env.pilot.account.pull={order:3,ambition:0};
  assert.equal(row().eligible,true);assert.equal(row().resident,'Daro Sek');
  accept(env,[broker],'brk');
});

test('residents: canon speakers are present by year and until their milestone', () => {
  const venue={contacts:[{name:'Local'},{name:'Garibaldi',canon:'garibaldi'},{name:'G’Kar',canon:'gkar'},{name:'Lennier',canon:'lennier'}]};
  const names=(year,flags={})=>venueResidents(venue,{year,flags}).map(c=>c.name);
  assert.deepEqual(names(2258),['Local','Garibaldi','G’Kar','Lennier']);
  assert.deepEqual(names(2259,{'canon.narnSurrender':true}),['Local','Garibaldi','Lennier'],'G’Kar leaves with the surrender');
  // Registry years (canon-speakers.json): Garibaldi, G’Kar and Lennier run to 2262 (G’Kar leaves earlier only with the surrender flag; chapter 5 gives him lines in 2262).
  assert.deepEqual(names(2261),['Local','Garibaldi','G’Kar','Lennier']);
  assert.deepEqual(names(2262),['Local','Garibaldi','G’Kar','Lennier']);
  assert.deepEqual(names(2263),['Local'],'registered years end');
  // The real Zócalo: Garibaldi is a resident in 2258-2262 (the registry years), and everyone else stays.
  const zocalo=venueOf('station');
  assert.ok(zocalo&&zocalo===socialVenues.station);
  assert.ok(venueResidents(zocalo,{year:2259}).some(c=>c.name==='Michael Garibaldi'));
  assert.ok(venueResidents(zocalo,{year:2262}).some(c=>c.name==='Michael Garibaldi'));
  assert.ok(!venueResidents(zocalo,{year:2263}).some(c=>c.name==='Michael Garibaldi'));
  assert.ok(venueResidents(zocalo,{year:2261}).some(c=>c.name==='Sera Imani'));
  // A canon giver named in `by` resolves to the canon resident while present, and falls back to an ordinary one afterwards.
  const garibaldi=definition({id:'gar',nodes:scenes().nodes,extra:{offer:{systemId:'epsilon',portId:'station',by:'Michael Garibaldi',approach:'person'}}});
  assert.equal(offerResident(zocalo,garibaldi,{year:2259}).name,'Michael Garibaldi');
  assert.notEqual(offerResident(zocalo,garibaldi,{year:2263}).name,'Michael Garibaldi');
  assert.ok(offerResident(zocalo,garibaldi,{year:2263}));
});

test('the Journal lead names the place, never the mission, for the next story mission only', () => {
  const nodes={n0:{title:'T',text:'T.',objective:{type:'choice'},choices:[option('end','success')]}};
  const at=portId=>({systemId:'epsilon',portId,by:'Someone',approach:'person'});
  const defs=[
    definition({id:'story',kind:'campaign',nodes,extra:{offer:at('station')}}),
    definition({id:'ch2',nodes,extra:{chapter:2,offer:at('surface')}}),
    definition({id:'ch3',nodes,extra:{chapter:3,offer:at('station')}}),
    definition({id:'side',nodes,kind:'contract'}),
  ];
  const env=setup(defs);
  const leads=()=>env.view().leads;
  assert.deepEqual(leads().map(l=>l.id).sort(),['ch2','story'],'campaign missions and the lowest chapter; no chapter 3, no contract');
  assert.equal(leads().find(l=>l.id==='story').text,'Someone in the Zócalo at Babylon 5 wants a word.');
  assert.match(leads().find(l=>l.id==='ch2').text,/Kilo Crew Mess at Epsilon III/);
  for(const lead of leads())for(const d of defs)assert.ok(!lead.text.includes(d.title),'a lead never names a mission');
  assert.equal(leadText(defs[0]),leads().find(l=>l.id==='story').text);
  accept(env,defs,'story');
  assert.deepEqual(leads().map(l=>l.id),['ch2'],'an accepted mission is no longer a lead');
  // Finishing chapter 2 moves the lead on to chapter 3.
  env.state.resolved.push('ch2');
  assert.deepEqual(leads().map(l=>l.id),['ch3']);
  // A broker lead reads differently and only shows once the gate is met.
  const brokerDef=definition({id:'bk',nodes,extra:{chapter:3,offer:{systemId:'epsilon',portId:'station',by:'Broker',approach:'broker'}},requirements:{pull:{side:'ambition',min:2}}});
  const brokerEnv=setup([brokerDef]);
  assert.deepEqual(brokerEnv.view().leads,[]);
  brokerEnv.pilot.account.pull={order:0,ambition:2};
  assert.match(brokerEnv.view().leads[0].text,/asking after you in the Zócalo/);
});

test('every real definition has a venue and a resident for its offer', () => {
  return import('../../content/missions/index.mjs').then(({missionDefinitions})=>{
    for(const d of missionDefinitions){
      const offer=offerOf(d),venue=venueOf(offer.portId);
      assert.ok(venue,d.id+' has no venue at '+offer.portId);
      for(const year of [2258,2260,2262])assert.ok(offerResident(venue,d,{year,flags:{}}),d.id+' has no resident in '+year);
    }
  });
});

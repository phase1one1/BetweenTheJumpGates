// Chapter 4-5 engine features: timed `elapsed` events, `departed` triggers, `failWhen.groupDeparted`, hostile `departs`,
// the Coriana system, the Brown Sector zone and passenger cargo lots. All through the real entry points and real content.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createRegion,joinRegion,locate,plotCourse,tickRegion} from './regional.mjs';
import {addPilot,systemNames,neighbors} from './flight.mjs';
import {inHyper,routeLengthMilli} from './hyperspace.mjs';
import {placeAtSlot} from './gate-test-support.mjs';
import {initializeMissionSystem,missionOrder,advanceMissionSystem} from './mission-system.mjs';
import {validateMissionDefinitions} from './mission-graph.mjs';
import {testBrief} from './test-brief.mjs';
import {accessRegistry} from './consequences.mjs';
import commodities from '../../content/systems/commodities.json' with {type:'json'};
import {galaxyPorts} from './galaxy-sortie.mjs';

function context(definitions){
  const region=createRegion(),world=region.get('epsilon');
  addPilot(world,'lead','Lead');
  const lead=world.pilots.get('lead');
  Object.assign(lead,{docked:true,portId:'station',x:0,y:0,z:0,speed:0,legalId:'seat:lead'});
  initializeMissionSystem(region,definitions);
  return {region,world,lead,definitions};
}
const mission=(objective,enter=[],node={})=>({id:'trial',version:1,brief:testBrief,kind:'campaign',title:'A real trial',contact:{name:'Captain',role:'Dispatcher',systemId:'epsilon',portId:'station'},premise:'A crew needs help.',stakes:'The actual crew can be lost.',requirements:{},start:'work',rewards:{credits:80},nodes:{work:{title:'Help the crew',text:'Carry out the actual task.',objective,enter,onSuccess:'success',onFailure:'failure',timeout:400,...node}}});
const runner=(group,route,extra={})=>({type:'spawn',group,systemId:'epsilon',position:[2000,0,2000],ships:[{hullId:'cargo',name:'Courier',role:'freighter'}],hostile:false,route,...extra});
const departsRoute={destination:[2600,0,2000],speed:60,independent:true,departs:true};
function accept(c){assert.ok(missionOrder(c.region,c.lead,{action:'accept',missionId:c.definitions[0].id},c.definitions));const run=c.region.missionGraph.runs.at(-1);Object.assign(c.lead,{docked:false,portId:null,x:-9000,y:0,z:9000});return run;}
const step=(c,dt=1)=>advanceMissionSystem(c.region,dt,c.definitions);
const flagEvent=(id,after,trigger,key)=>({id,after,trigger,effects:[{type:'flag',key,value:true}]});

test('elapsed events fire once, after their time, with no group, and survive a reload',()=>{
  const config=mission({type:'wait',seconds:30});
  config.nodes.work.events=[flagEvent('late',5,{kind:'elapsed'},'trial.late'),flagEvent('early',0,{kind:'elapsed'},'trial.early')];
  assert.doesNotThrow(()=>validateMissionDefinitions([config]));
  const c=context([config]),run=accept(c);
  step(c,1);assert.equal(c.region.missionGraph.flags['trial.early'],true,'after 0 fires on the first tick');
  step(c,2);assert.equal(c.region.missionGraph.flags['trial.late'],undefined,'not before its time');
  step(c,4);assert.equal(c.region.missionGraph.flags['trial.late'],true);
  const receipts=run.receipts.filter(receipt=>/:event:(late|early)$/.test(receipt)).length;assert.equal(receipts,2);
  c.region.missionGraph=structuredClone(c.region.missionGraph);const reloaded=c.region.missionGraph.runs.at(-1);
  c.region.missionGraph.flags['trial.late']=false;
  step(c,1);step(c,1);
  assert.equal(c.region.missionGraph.flags['trial.late'],false,'a reloaded run never fires an event twice');
  assert.equal(reloaded.receipts.filter(receipt=>/:event:(late|early)$/.test(receipt)).length,2);
  const grouped=structuredClone(config);grouped.nodes.work.events[0].trigger={kind:'elapsed',group:'x'};
  assert.throws(()=>validateMissionDefinitions([grouped]),/elapsed trigger/);
});

test('an elapsed event may carry a hail and a spawn anywhere in the system it names',()=>{
  const config=mission({type:'wait',seconds:30});
  config.nodes.work.events=[{id:'call',after:2,trigger:{kind:'elapsed'},effects:[],hail:{speaker:'Control',text:'You are cleared to proceed.',systemId:'epsilon'}}];
  assert.doesNotThrow(()=>validateMissionDefinitions([config]));
  const spawned=mission({type:'wait',seconds:30});
  spawned.nodes.work.events=[{id:'wave',after:2,trigger:{kind:'elapsed'},effects:[{type:'spawn',group:'wave',systemId:'epsilon',position:[2000,0,2000],ships:[{hullId:'cargo',name:'Courier',role:'freighter'}],hostile:false}]}];
  assert.doesNotThrow(()=>validateMissionDefinitions([spawned]));
  const c=context([spawned]),run=accept(c);
  step(c,1);assert.ok(!run.groups.wave);step(c,2);step(c,1);
  assert.equal(run.groups.wave?.ids.length,1,'the timed event spawned its group');
});

test('a departed trigger fires once when a group leaves along a departs route; the run is not stranded',()=>{
  const config=mission({type:'wait',seconds:90},[runner('courier',departsRoute)]);
  config.nodes.work.events=[flagEvent('gone',0,{kind:'departed',group:'courier'},'trial.gone')];
  assert.doesNotThrow(()=>validateMissionDefinitions([config]));
  const c=context([config]),run=accept(c);
  for(let i=0;i<5;i++)step(c,1);
  assert.equal(c.region.missionGraph.flags['trial.gone'],undefined,'still flying');
  for(let i=0;i<60&&c.region.missionGraph.flags['trial.gone']===undefined;i++)step(c,1);
  assert.equal(c.region.missionGraph.flags['trial.gone'],true);
  const outcome=run.groups.courier.outcomes[run.groups.courier.ids[0]];
  assert.equal(outcome.departed,true);assert.ok(!outcome.destroyed,'left, not killed');
  c.region.missionGraph.flags['trial.gone']=false;
  c.region.missionGraph=structuredClone(c.region.missionGraph);
  for(let i=0;i<120&&c.region.missionGraph.runs.at(-1).stage==='active';i++)step(c,1);
  assert.equal(c.region.missionGraph.flags['trial.gone'],false,'never fires twice');
  assert.equal(c.region.missionGraph.runs.at(-1).stage,'success','all ships gone, the run still ends normally');
});

test('a hostile ship on a departs route leaves, and counts as departed but not destroyed',()=>{
  const route={destination:[2000,0,4500],speed:60,independent:true,departs:true};
  const config=mission({type:'wait',seconds:300},[runner('raider',route,{hostile:true,ships:[{hullId:'sentri',name:'Raider',role:'attacker',tier:'green'}]})]);
  config.nodes.work.events=[flagEvent('gone',0,{kind:'departed',group:'raider'},'trial.raiderGone')];
  assert.doesNotThrow(()=>validateMissionDefinitions([config]));
  const c=context([config]),run=accept(c);
  for(let i=0;i<200&&c.region.missionGraph.flags['trial.raiderGone']===undefined;i++)step(c,1);
  assert.equal(c.region.missionGraph.flags['trial.raiderGone'],true);
  const outcome=run.groups.raider.outcomes[run.groups.raider.ids[0]];
  assert.equal(outcome.departed,true);assert.equal(outcome.destroyed,false);
});

test('failWhen groupDeparted fails the node when the group leaves; a ship that is killed first does not count as departed',()=>{
  const config=mission({type:'wait',seconds:300},[runner('ward',departsRoute)],{failWhen:{groupDeparted:'ward'}});
  assert.doesNotThrow(()=>validateMissionDefinitions([config]));
  const c=context([config]);accept(c);
  for(let i=0;i<120&&c.region.missionGraph.runs.at(-1).stage==='active';i++)step(c,1);
  assert.equal(c.region.missionGraph.runs.at(-1).stage,'failure');
  const killed=context([config]),run=accept(killed);
  const ship=killed.world.traffic.find(entry=>entry.missionRun===run.id);Object.assign(ship,{hull:0,destroyed:true});
  for(let i=0;i<20;i++)step(killed,1);
  assert.equal(killed.region.missionGraph.runs.at(-1).stage,'active','a kill is not a departure');
  const bad=structuredClone(config);bad.nodes.work.failWhen={groupDeparted:'nobody'};
  assert.throws(()=>validateMissionDefinitions([bad]),/failure predicate group unavailable/);
});

test('Coriana is a real system: field landing only, linked to Meridian Spur and Zagros, reachable by plotted course and a real transit',()=>{
  const region=createRegion(),world=region.get('coriana');
  assert.ok(world,'the region builds a Coriana world');
  assert.equal(systemNames.coriana,'Coriana');
  assert.deepEqual([...neighbors.coriana].sort(),['meridian_spur','zagros']);
  assert.ok(neighbors.zagros.includes('coriana')&&neighbors.meridian_spur.includes('coriana'));
  const planet=world.sites.find(site=>site.kind==='port');
  assert.equal(planet.surface,true);assert.match(planet.name,/Coriana VI/);
  assert.ok(!galaxyPorts.some(port=>port.systemId==='coriana'),'no station port');
  assert.equal(world.sites.filter(site=>site.kind==='port').length,1,'only the planet landing field');
  joinRegion(region,'ship','ship');
  const source=region.get('epsilon'),ship=source.pilots.get('ship');
  assert.equal(plotCourse(source,'ship',{destination:'coriana'}),true);
  assert.deepEqual(ship.course.path,['epsilon','new_harbor','meridian_spur','coriana']);
  assert.ok(routeLengthMilli(ship.course.path)>0);
  placeAtSlot(source,ship);ship.gateStage.staged=true;
  let ticks=0;for(;ticks<30*400&&locate(region,'ship')?.systemId!=='coriana';ticks++)tickRegion(region,1/30);
  assert.equal(locate(region,'ship')?.systemId,'coriana','the pilot arrives at Coriana through the real gate and lane data');
  assert.ok(!inHyper(ship));
});

test('the Brown Sector zone exists at Babylon 5 and needs no earlier zone',()=>{
  const station=accessRegistry.stations.find(entry=>entry.stationId==='epsilon');
  const brown=station.zones.find(zone=>zone.id==='brown');
  assert.ok(brown);assert.deepEqual(brown.requires,[]);assert.ok(!brown.default&&!brown.clearance);
  assert.ok(brown.services.includes('missions'));
});

test('passenger cargo lots (vir, varo-family) are plain mission cargo: valid, deliverable, and not trade goods',()=>{
  for(const [id,name] of [['vir','Vir Cotto (passenger)'],['varo-family','The Senn household (passengers)']]){
    assert.ok(!commodities.goods[id],id+' is not a market commodity');
    const config=mission({type:'deliver',cargo:id,systemId:'new_harbor',portId:'harbor'},[{type:'cargo',id,name,quantity:1}]);
    assert.doesNotThrow(()=>validateMissionDefinitions([config]));
    const c=context([config]);missionOrder(c.region,c.lead,{action:'accept',missionId:'trial'},c.definitions);
    const run=c.region.missionGraph.runs.at(-1);
    assert.equal(run.cargo[id].name,name);assert.equal(c.lead.account.missionCargo.id,id);
  }
});

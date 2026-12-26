import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createRegion,locate,tickRegion} from './regional.mjs';
import {addPilot,confirmRecovery} from './flight.mjs';
import {recoverFromNpcDefeat} from './flight-combat.mjs';
import {recoveryReadySeconds} from './pilot-defeat.mjs';
import {initializeMissionSystem,missionOrder,advanceMissionSystem,missionSystemView} from './mission-system.mjs';
import {validateMissionDefinitions} from './mission-graph.mjs';
import {occupiedHold} from './cargo.mjs';
import {customsArrival} from './customs-checkpoint.mjs';
import {commodityRows,commodityOrder} from './commodity-market.mjs';
import {stocked} from './ship-shop.mjs';
import {generateMissionContracts} from './mission-contracts.mjs';

function context(definitions){
  const region=createRegion(),world=region.get('epsilon');
  addPilot(world,'lead','Lead');addPilot(world,'wing','Wing');
  const lead=world.pilots.get('lead'),wing=world.pilots.get('wing');
  for(const pilot of [lead,wing])Object.assign(pilot,{docked:true,portId:'station',x:0,y:0,z:0,speed:0,legalId:'seat:'+pilot.id});
  initializeMissionSystem(region,definitions);
  return {region,world,lead,wing,definitions};
}
const mission=(objective,enter=[])=>({id:'trial',version:1,brief:testBrief,kind:'campaign',title:'A real trial',contact:{name:'Captain',role:'Dispatcher',systemId:'epsilon',portId:'station'},premise:'A crew needs help.',stakes:'The actual crew can be lost.',requirements:{},start:'work',rewards:{credits:80},nodes:{work:{title:'Help the crew',text:'Carry out the actual task.',objective,enter,onSuccess:'success',onFailure:'failure',timeout:120}}});
const spawn=(group='foes',extra={})=>({type:'spawn',group,systemId:'epsilon',position:[2000,0,2000],ships:[{hullId:'starfury',name:'Marked fighter',role:'attacker'}],hostile:true,...extra});
function accept(c){assert.ok(missionOrder(c.region,c.lead,{action:'accept',missionId:c.definitions[0].id},c.definitions));return c.region.missionGraph.runs.at(-1);}
function step(c,dt=.1,commit){advanceMissionSystem(c.region,dt,c.definitions,commit);}
test('validator rejects unsupported fields, dangling edges, unsafe sites, unknown effects and nonterminating branches',()=>{
 const base=mission({type:'wait',seconds:1});
 for(const edit of [
  m=>m.nodes.work.objective={type:'dance'},
  m=>m.nodes.work.objective.seconds=NaN,
  m=>m.nodes.work.objective.freeWin=true,
  m=>m.nodes.work.onSuccess='missing',
  m=>m.nodes.work.enter=[{type:'freeShip',hullId:'omega'}],
  m=>m.nodes.work.enter=[{type:'outpost',systemId:'epsilon',siteId:'station',destroyed:true}],
  m=>{m.nodes.work.onSuccess='work';delete m.nodes.work.onFailure;}
 ]){const invalid=structuredClone(base);edit(invalid);assert.throws(()=>validateMissionDefinitions([invalid]),/Mission configuration/);}
});
test('destroy counts only the run fleet and remembered destruction after traffic removal',()=>{
 const c=context([mission({type:'destroy',group:'foes'},[spawn()])]),run=accept(c);
 const marked=c.world.traffic.find(ship=>ship.missionRun===run.id);
 c.world.targets[0].hp=0;step(c);assert.equal(run.stage,'active');
 marked.hull=0;marked.destroyed=true;step(c);
 assert.equal(run.stage,'success');assert.equal(c.lead.account.credits,200);
 step(c);assert.equal(c.lead.account.credits,200);
});
test('disable failure is driven by destruction, not intent or unrelated damage',()=>{
 const c=context([mission({type:'disable',group:'foes'},[spawn()])]),run=accept(c);
 const marked=c.world.traffic.find(ship=>ship.missionRun===run.id);marked.hull=0;marked.destroyed=true;
 step(c);assert.equal(run.stage,'failure');assert.equal(c.lead.account.credits,120);
});
test('convoy physically travels, waits for the wing and needs a nearby arrival witness',()=>{
 const config=spawn('convoy',{hostile:false,ships:[{hullId:'cargo',name:'Relief',role:'convoy'}],route:{destination:[2200,0,2000],speed:40}});
 const c=context([mission({type:'escort',group:'convoy',systemId:'epsilon',destination:[2200,0,2000],radius:100,minSurvivors:1},[config])]),run=accept(c);
 const ship=c.world.traffic.find(entry=>entry.missionRun===run.id),before=ship.x;
 step(c,2);assert.equal(ship.x,before);assert.equal(run.stage,'active');
 Object.assign(c.lead,{docked:false,x:2000,y:0,z:2000});
 for(let i=0;i<100&&run.stage==='active';i++)step(c,.1);
 assert.equal(run.stage,'success');assert.ok(ship.x>before);
});
test('real NPC weapons damage the convoy and a lost convoy branches to failure',()=>{
 const escort=spawn('convoy',{hostile:false,ships:[{hullId:'cargo',name:'Relief',role:'convoy'}],route:{destination:[4000,0,2000],speed:20}});
 const attack=spawn('raiders',{position:[2150,0,2100],ships:[{hullId:'starfury',name:'Attacker',role:'attacker',count:2}],attackGroup:'convoy'});
 const c=context([mission({type:'escort',group:'convoy',systemId:'epsilon',destination:[4000,0,2000],radius:100,minSurvivors:1},[escort,attack])]),run=accept(c);
 Object.assign(c.lead,{docked:false,x:2300,y:0,z:2000});
 const ship=c.world.traffic.find(entry=>entry.missionGroup==='convoy'),initial=ship.hull+ship.armor+ship.shield;
 for(let i=0;i<900&&run.stage==='active';i++){tickRegion(c.region,1/30);step(c,1/30);}
 assert.ok(ship.hull+ship.armor+ship.shield<initial);
 ship.hull=0;ship.destroyed=true;step(c);
 assert.equal(run.stage,'failure');
});
test('cargo consumes actual hold units and real docking consumes it only once',()=>{
 const c=context([mission({type:'deliver',cargo:'case',systemId:'epsilon',portId:'station'},[{type:'cargo',id:'case',name:'A sealed case',quantity:1}])]);
 const used=occupiedHold(c.lead.account),run=accept(c);assert.equal(occupiedHold(c.lead.account),used+1);
 Object.assign(c.lead,{docked:false,portId:null});step(c);assert.equal(run.stage,'active');
 Object.assign(c.lead,{docked:true,portId:'station'});step(c);
 assert.equal(run.stage,'success');assert.equal(c.lead.account.missionCargo,undefined);
 const paid=c.lead.account.credits;step(c);assert.equal(c.lead.account.credits,paid);
});

test('a paid tow can finish a plain dock report but cannot deliver a lost generation shipment',()=>{
 for(const delivery of [false,true]){
  const objective=delivery?{type:'deliver',cargo:'case',systemId:'epsilon',portId:'station'}:{type:'dock',systemId:'epsilon',portId:'station'};
  const c=context([mission(objective,delivery?[{type:'cargo',id:'case',name:'A sealed case',quantity:1}]:[])]),run=accept(c);
  Object.assign(c.lead,{docked:false,portId:null,x:0,y:0,z:200,hull:0});recoverFromNpcDefeat(c.world,c.lead);c.lead.trainingRecoverySeconds=recoveryReadySeconds;
  assert.ok(confirmRecovery(c.world,c.lead.id,c.lead.account.shipGeneration));assert.equal(c.lead.portId,'station');step(c);
  assert.equal(run.stage,delivery?'failure':'success');
 }
});

test('hostile mission weapons cannot damage a recovered pilot while berthed',()=>{
 const c=context([mission({type:'destroy',group:'foes'},[spawn('foes',{position:[0,0,180]})])]),run=accept(c),enemy=c.world.traffic.find(ship=>ship.missionRun===run.id);
 Object.assign(c.lead,{docked:false,portId:null,x:0,y:0,z:190,hull:0});recoverFromNpcDefeat(c.world,c.lead);c.lead.trainingRecoverySeconds=recoveryReadySeconds;assert.ok(confirmRecovery(c.world,c.lead.id,c.lead.account.shipGeneration));const health=[c.lead.shield,c.lead.armor,c.lead.hull];
 enemy.aggressor=c.lead.id;for(let n=0;n<150;n++)tickRegion(c.region,1/30);assert.equal(c.lead.docked,true);assert.deepEqual([c.lead.shield,c.lead.armor,c.lead.hull],health);
});
test('smuggling uses the actual checkpoint, registration and reader occupancy',()=>{
 function setup(){return context([mission({type:'smuggle',cargo:'case',systemId:'epsilon',portId:'station',mustAvoidDetection:true},[{type:'cargo',id:'case',name:'Restricted transmitter',quantity:1,contraband:true}])]);}
 const c=setup(),run=accept(c),reader=c.world.sites.find(site=>site.id==='customs-reader');
 Object.assign(c.lead,{docked:false,x:reader.x,y:reader.y,z:reader.z});customsArrival('new_harbor',c.world,c.lead);step(c);
 assert.equal(run.stage,'failure');assert.equal(c.lead.account.localHeat.epsilon,1);
 const safe=setup(),safeRun=accept(safe);safe.world.customsBusySeconds=15;
 const scan=safe.world.sites.find(site=>site.id==='customs-reader');Object.assign(safe.lead,{docked:false,x:scan.x,y:scan.y,z:scan.z});
 customsArrival('new_harbor',safe.world,safe.lead);assert.equal(safe.lead.account.missionCargo.detected,undefined);
 Object.assign(safe.lead,{docked:true,portId:'station'});step(safe);assert.equal(safeRun.stage,'success');
});
test('scan requires sustained explicit observation, resets on leaving its radius and is not an instant win',()=>{
 const c=context([mission({type:'scan',systemId:'epsilon',position:[2000,0,2000],radius:150,duration:3})]),run=accept(c);
 // The scan begins by itself once the pilot is inside the radius and slow enough (mission-scan.mjs): no key press.
 Object.assign(c.lead,{docked:false,x:2000,y:0,z:2000,speed:0});step(c,1);assert.equal(run.stage,'active');assert.ok(run.scanElapsed>0);
 c.lead.x+=1000;step(c,1);assert.equal(run.scanElapsed,0);assert.equal(run.scans['0'].reason,'range');c.lead.x-=1000;
 step(c,1);assert.ok(run.scanElapsed>0,'it starts again by itself');step(c,3);assert.equal(run.stage,'success');
});
test('joined pilots progress without first owner and reject stale concurrent choices',()=>{
 const definition=mission({type:'choice'});definition.nodes.work.choices=[{id:'help',label:'Help',consequence:'A promise is kept.',next:'success'}];
 const c=context([definition]),run=accept(c),revision=c.region.missionGraph.revision;
 assert.ok(missionOrder(c.region,c.wing,{action:'join',runId:run.id},c.definitions));
 assert.equal(missionOrder(c.region,c.wing,{action:'choose',choiceId:'help',runId:run.id,revision},c.definitions),false);
 c.world.pilots.delete(c.lead.id);
 assert.ok(missionOrder(c.region,c.wing,{action:'choose',choiceId:'help',runId:run.id,revision:c.region.missionGraph.revision},c.definitions));
 assert.equal(c.region.missionGraph.runs[0].stage,'success');assert.equal(c.wing.account.credits,200);
 c.world.pilots.set(c.lead.id,c.lead);step(c);assert.equal(c.lead.account.credits,200);step(c);assert.equal(c.lead.account.credits,200);
});
test('save failure restores node, all participant accounts and spawned effects',()=>{
 const c=context([mission({type:'wait',seconds:1},[spawn()])]),run=accept(c),cash=c.lead.account.credits;
 step(c,1,()=>{throw Error('disk unavailable');});
 assert.equal(c.region.missionGraph.runs[0].stage,'active');assert.equal(c.lead.account.credits,cash);
 step(c,1);assert.equal(c.region.missionGraph.runs[0].stage,'success');assert.equal(c.lead.account.credits,cash+80);
});
test('world prices modify the actual market policy (the stock effect was removed in E10)',()=>{
 const c=context([mission({type:'wait',seconds:1},[{type:'price',systemId:'epsilon',commodityId:'pressure-seals',multiplier:2}])]);
 const old=commodityRows('station').find(row=>row.id==='pressure-seals');accept(c);
 const next=commodityRows('station',{},c.world.missionPrices).find(row=>row.id===old.id);assert.equal(next.buy,old.buy*2);
 const cash=c.lead.account.credits;
 commodityOrder(c.lead,{action:'buyCommodity',commodityId:old.id,portId:'station',stock:next.stock,quantity:1},c.world);
 assert.equal(c.lead.account.credits,cash-next.buy);
});
test('pinned definition survives catalog version changes and fail-forward does not assert success',()=>{
 const first=mission({type:'wait',seconds:2}),c=context([first]),run=accept(c);
 c.definitions=[{...first,version:2,nodes:{work:{...first.nodes.work,objective:{type:'wait',seconds:100}}}}];
 step(c,2);assert.equal(run.stage,'success');
 const failed=context([mission({type:'disable',group:'foes'},[spawn()])]),lost=accept(failed);
 failed.world.traffic.find(ship=>ship.missionRun===lost.id).hull=0;step(failed);
 assert.ok(failed.region.missionGraph.resolved.includes('trial'));assert.ok(!failed.region.missionGraph.completed.includes('trial'));
});
test('seeded procedural configurations are deterministic, varied and validated',()=>{
 const a=generateMissionContracts('same'),b=generateMissionContracts('same'),c=generateMissionContracts('other');
 assert.deepEqual(a,b);assert.notDeepEqual(a,c);assert.equal(validateMissionDefinitions(a).length,a.length);assert.ok(a.length>=100);
});
test('shared abandonment needs currently online crew consent and no-member clocks pause',()=>{
 const c=context([mission({type:'wait',seconds:10})]),run=accept(c);
 missionOrder(c.region,c.wing,{action:'join',runId:run.id},c.definitions);
 missionOrder(c.region,c.lead,{action:'abandon',runId:run.id},c.definitions);assert.equal(run.stage,'active');
 missionOrder(c.region,c.wing,{action:'abandon',runId:run.id},c.definitions);assert.equal(run.stage,'failure');
 const paused=context([mission({type:'wait',seconds:10})]),waiting=accept(paused);
 paused.world.pilots.delete(paused.lead.id);step(paused,20);assert.equal(waiting.elapsed,0);assert.equal(waiting.paused,true);
});
test('upfront purchases validate funds and declared settlement fees reduce the reward transparently',()=>{
 const definition=mission({type:'choice'});definition.nodes.work.choices=[
  {id:'buy',label:'Buy help',consequence:'Pay 150 now.',next:'success',effects:[{type:'credits',amount:-150,timing:'immediate',scope:'actor'}]},
  {id:'fee',label:'Use the broker',consequence:'The broker deducts 15 from your 80 credit fee.',next:'success',effects:[{type:'credits',amount:-15}]}];
 const c=context([definition]),run=accept(c);
 assert.equal(missionOrder(c.region,c.lead,{action:'choose',choiceId:'buy',runId:run.id},c.definitions),false);assert.equal(c.lead.account.credits,120);
 assert.ok(missionOrder(c.region,c.lead,{action:'choose',choiceId:'fee',runId:run.id},c.definitions));assert.equal(c.lead.account.credits,185);
});
import {applyMissionEffect,findMissionEntities,missionPilotKey} from './mission-scenarios.mjs';
import {serviceOrder} from './port-services.mjs';
import {rangerQualified} from './white-star.mjs';

test('actual guarded outcomes and nested objectives do not follow a failed intention',()=>{
 const definition=mission({type:'any',objectives:[{type:'destroy',group:'foes'},{type:'disable',group:'foes'}]},[spawn()]);
 definition.nodes.work.branches=[{when:{groupDisabled:'foes'},next:'saved'}];definition.nodes.saved={title:'A living crew',text:'The actual hull survived.',objective:{type:'wait',seconds:0},onSuccess:'success'};
 const c=context([definition]),run=accept(c),ship=findMissionEntities(c.region,run,'foes')[0];
 ship.disabled=true;step(c);assert.equal(run.node,'saved');step(c);assert.equal(run.stage,'success');
});

test('transit preserves a real ferry identity and damaged condition without duplicate passengers',()=>{
 const c=context([mission({type:'wait',seconds:30},[spawn('ferry',{hostile:false,ships:[{hullId:'cargo',role:'convoy'}]})])]),run=accept(c),ship=findMissionEntities(c.region,run,'ferry')[0];
 ship.hull-=7;const hull=ship.hull;
 applyMissionEffect(c.region,c.region.missionGraph,run,{type:'transit',group:'ferry',systemId:'new_harbor',position:[400,80,1500],route:{destination:[800,80,1800],speed:40}},'test:transit');
 assert.equal(c.world.traffic.some(entry=>entry.id===ship.id),false);assert.equal(c.region.get('new_harbor').traffic.filter(entry=>entry.id===ship.id).length,1);
 assert.equal(findMissionEntities(c.region,run,'ferry')[0].hull,hull);
 applyMissionEffect(c.region,c.region.missionGraph,run,{type:'transit',group:'ferry',systemId:'new_harbor',position:[400,80,1500]},'test:transit');
 assert.equal(c.region.get('new_harbor').traffic.filter(entry=>entry.id===ship.id).length,1);
});

test('customs patrol detection uses actual range and saves once instead of pretending a blockade exists',()=>{
 const definition=mission({type:'smuggle',cargo:'parcel',systemId:'new_harbor',portId:'harbor',mustAvoidDetection:true,detectorGroup:'customs',detectionRadius:420},[
 {type:'cargo',id:'parcel',name:'Undeclared parcel',quantity:1,contraband:true},spawn('customs',{systemId:'new_harbor',hostile:false})]);
 const c=context([definition]),run=accept(c),patrol=findMissionEntities(c.region,run,'customs')[0];
 c.world.pilots.delete(c.lead.id);c.region.get('new_harbor').pilots.set(c.lead.id,c.lead);
 Object.assign(c.lead,{docked:false,x:patrol.x+500,y:patrol.y,z:patrol.z});step(c);assert.equal(run.stage,'active');
 c.lead.x=patrol.x;for(let i=0;i<19;i++)step(c);assert.equal(run.stage,'active','a scan takes two seconds to complete');step(c,.2);assert.equal(run.stage,'failure');assert.equal(c.lead.account.localHeat.new_harbor,1);step(c);assert.equal(c.lead.account.localHeat.new_harbor,1);
});

test('a new world starts the campaign in 2258 and the mission graph carries no conversion fields',()=>{
 const region=createRegion();
 const earlier={...mission({type:'wait',seconds:1}),id:'earlier',requirements:{minYear:2258,maxYear:2259}};
 const later={...mission({type:'wait',seconds:1}),id:'later',requirements:{minYear:2260,resolved:['earlier']}};
 const state=initializeMissionSystem(region,[earlier,later]);assert.equal(state.year,2258);assert.deepEqual(state.completed,[]);assert.deepEqual(state.resolved,[]);
 for(const field of ['archive','historical','migrated'])assert.equal(Object.hasOwn(state,field),false,field);
 assert.equal(region.get('epsilon').independentDispatch,false);assert.equal(region.get('markab').tradeRestricted,false);
 assert.equal(initializeMissionSystem(region,[earlier,later]),state);
});

test('new Ranger commission follows personal successful ethical choices and is claimed once at Minbar',()=>{
 for(const choice of ['who','bought']){
  const definition=mission({type:'choice'});definition.id='ch5-objects-at-rest';definition.nodes.work.choices=[{id:choice,label:'Choose',consequence:'The personal record remembers.',next:'success'}];
  const c=context([definition]),run=accept(c);
  missionOrder(c.region,c.lead,{action:'choose',choiceId:choice,runId:run.id},c.definitions);
  assert.equal(rangerQualified(c.lead.account),choice!=='bought');assert.equal(rangerQualified(c.wing.account),false);
  c.world.pilots.delete(c.lead.id);const minbar=c.region.get('minbar');minbar.pilots.set(c.lead.id,c.lead);Object.assign(c.lead,{docked:true,portId:'minbar-port'});
  serviceOrder(c.lead,{id:1,action:'claimRangerCommission'},minbar);serviceOrder(c.lead,{id:2,action:'claimRangerCommission'},minbar);
  assert.equal(c.lead.account.parkedShips?.length??0,choice==='bought'?0:1);
 }
});

test('validator rejects conditional deadlocks and toothless non-Epsilon smuggling',()=>{
 for(const config of [
  ()=>{const m=mission({type:'choice'});m.nodes.work.choices=[{id:'closed',label:'Closed',consequence:'Unavailable.',when:{flag:'unknown',equals:true},next:'success'}];return m;},
  ()=>{const m=mission({type:'wait',seconds:1});delete m.nodes.work.onSuccess;m.nodes.work.branches=[{when:{flag:'unknown',equals:true},next:'success'}];return m;},
  ()=>mission({type:'smuggle',cargo:'none',systemId:'new_harbor',portId:'harbor',mustAvoidDetection:true}),
  ()=>{const m=mission({type:'wait',seconds:1});m.requirements={minYear:NaN};return m;}
 ])assert.throws(()=>validateMissionDefinitions([config()]),/Mission configuration/);
});
import {requestJump} from './regional.mjs';
import {flyUntilClear,placeAtSlot} from './gate-test-support.mjs';

test('patrol-inspected contraband survives a real solo gate arrival and detour, but actual patrol approach detects it',()=>{
 const definition=mission({type:'smuggle',cargo:'record',systemId:'epsilon',portId:'station',mustAvoidDetection:true,detectorGroup:'patrol',detectionRadius:420},[
 {type:'cargo',id:'record',name:'Confidential record',quantity:1,contraband:true,inspection:'patrol'},spawn('patrol',{hostile:false,position:[250,80,1750]})]);
 definition.contact={...definition.contact,systemId:'new_harbor',portId:'harbor'};
 for(const caught of [false,true]){
  const c=context([definition]);c.world.pilots.delete(c.lead.id);const source=c.region.get('new_harbor');source.pilots.set(c.lead.id,c.lead);Object.assign(c.lead,{portId:'harbor'});
  const run=accept(c);Object.assign(c.lead,{docked:false,speed:0});placeAtSlot(source,c.lead);
  requestJump(source,c.lead.id,{destination:'epsilon'});assert.ok(c.lead.gateStage,c.lead.jumpMessage);
  assert.ok(flyUntilClear(c.region,c.lead,{after:()=>step(c,1/30)}),'gate transit completed');
  assert.equal(locate(c.region,c.lead.id).systemId,'epsilon');assert.equal(run.stage,'active',JSON.stringify({history:run.history,notice:c.region.missionGraph.notice,law:c.lead.account.lawNotice,cargo:run.cargo}));assert.equal(c.lead.account.missionCargo.detected,undefined);
  if(caught){const ship=findMissionEntities(c.region,run,'patrol')[0];Object.assign(c.lead,{x:ship.x,y:ship.y,z:ship.z});for(let i=0;i<31;i++)step(c);assert.equal(run.stage,'failure');assert.equal(c.lead.account.localHeat.epsilon,1);}
  else{Object.assign(c.lead,{docked:true,portId:'station'});step(c);assert.equal(run.stage,'success');assert.equal(c.lead.account.localHeat?.epsilon??0,0);}
 }
});

test('abandoning while the carrier is offline clears cargo on reconnect and waives deferred fees',()=>{
 const c=context([mission({type:'wait',seconds:120},[{type:'cargo',id:'old',name:'Physical packet',quantity:1},{type:'credits',amount:-60}])]),run=accept(c);
 missionOrder(c.region,c.wing,{action:'join',runId:run.id},c.definitions);c.world.pilots.delete(c.lead.id);
 missionOrder(c.region,c.wing,{action:'abandon',runId:run.id},c.definitions);assert.equal(run.stage,'failure');assert.equal(c.lead.account.missionCargo.id,'old');
 c.world.pilots.set(c.lead.id,c.lead);step(c);assert.equal(c.lead.account.missionCargo,undefined);assert.equal(c.lead.account.credits,120);assert.equal(c.lead.account.missionReceipts[0].credits,0);
});

test('disable objective settlement leaves the actual disabled ship available for boarding loot',()=>{
 const c=context([mission({type:'disable',group:'foes'},[spawn()])]),run=accept(c),ship=findMissionEntities(c.region,run,'foes')[0];ship.disabled=true;step(c);
 assert.equal(run.stage,'success');assert.equal(c.world.traffic.find(entry=>entry.id===ship.id),ship);assert.equal(ship.boardable,true);assert.ok(ship.creditStock>0);assert.equal(ship.missionRetiring,undefined);
});

test('year effects update real regional war and withdraw it after 4.3 Into the Fire',()=>{
 const c=context([mission({type:'wait',seconds:1},[{type:'year',value:2260}])]);accept(c);tickRegion(c.region,.1);assert.equal(c.region.get('epsilon').shadowWar,true);assert.equal(c.region.get('epsilon').independentDispatch,true);
 c.region.missionGraph.resolved.push('ch4-into-the-fire');tickRegion(c.region,.1);assert.equal(c.region.get('epsilon').shadowWar,false);
 applyMissionEffect(c.region,c.region.missionGraph,c.region.missionGraph.runs[0],{type:'year',value:2258},'no-rewind');assert.equal(c.region.missionGraph.year,2260);
});
import {legacyMissionDefinitions as missionDefinitions} from './fixtures/mission-catalog-pre-canon.mjs';
import {testBrief} from './test-brief.mjs';
import {globalResourceFootprint} from './mission-resources.mjs';

test('encounter and optional predicates declare their flag reads',()=>{
 const config=mission({type:'wait',seconds:10},[spawn('contact',{hostile:false})]);
 config.nodes.work.events=[{id:'arrival',after:1,when:{flag:'encounter-ready',equals:true},trigger:{kind:'proximity',group:'contact',distance:500},effects:[]}];
 config.nodes.work.optional={id:'extra',label:'Wait for confirmation',objective:{type:'wait',seconds:1,until:{flag:'signal-ready',equals:true}}};
 validateMissionDefinitions([config]);const footprint=globalResourceFootprint(config);assert.ok(footprint.reads.includes('flag:encounter-ready'));assert.ok(footprint.reads.includes('flag:signal-ready'));
});

test('composite moving scan belongs to the acting pilot and recovers after interruption',()=>{
 const scan={type:'scan',systemId:'epsilon',position:[2000,0,2000],radius:150,duration:3,maxSpeed:100};
 const c=context([mission({type:'all',objectives:[scan,{type:'wait',seconds:10}]})]);let run=accept(c);
 assert.ok(missionOrder(c.region,c.wing,{action:'join',runId:run.id},c.definitions));
 Object.assign(c.lead,{docked:false,x:2000,y:0,z:2000,speed:80});Object.assign(c.wing,{docked:false,x:4000,y:0,z:2000,speed:0});
 assert.equal(missionOrder(c.region,c.wing,{action:'interact',runId:run.id,objectiveId:'0.0'},c.definitions),false);
 run=c.region.missionGraph.runs.at(-1);
 assert.ok(missionOrder(c.region,c.lead,{action:'interact',runId:run.id,objectiveId:'0.0'},c.definitions));step(c,1);
 Object.assign(c.lead,{x:4000});Object.assign(c.wing,{x:2000});step(c,1);
 assert.equal(run.scans['0.0'].elapsed,0);assert.equal(run.scans['0.0'].interrupted,true);
 assert.ok(missionOrder(c.region,c.wing,{action:'interact',runId:run.id,objectiveId:'0.0'},c.definitions));step(c,3);
 assert.equal(run.scans['0.0'].actor,'seat:wing');assert.equal(run.scans['0.0'].elapsed,3);assert.equal(run.stage,'active');
 step(c,5);assert.equal(run.stage,'success');
});

test('encounter events fire once, respect timeout, and reject conditional group dependencies',()=>{
 const config=mission({type:'wait',seconds:20},[spawn('contact',{hostile:false})]);
 config.nodes.work.events=[{id:'arrival',after:2,trigger:{kind:'proximity',group:'contact',distance:500},effects:[spawn('reinforcements',{position:[2100,0,2000]})],hail:{speaker:'Contact',text:'Incoming ships.',systemId:'epsilon'}}];
 const c=context([config]);let run=accept(c);Object.assign(c.lead,{docked:false,x:2000,y:0,z:2000});step(c,1);assert.equal(run.groups.reinforcements,undefined);step(c,1);
 assert.equal(run.groups.reinforcements.ids.length,1);const receipts=run.receipts.length;c.region.missionGraph=structuredClone(c.region.missionGraph);run=c.region.missionGraph.runs.at(-1);step(c,1);assert.equal(run.receipts.length,receipts);assert.equal(run.hailEvents.length,1);
 const invalid=structuredClone(config);invalid.nodes.work.enter[0].chance=.5;assert.throws(()=>validateMissionDefinitions([invalid]),/not guaranteed/);
 const timed=structuredClone(config);timed.nodes.work.timeout=2;const d=context([timed]),timedRun=accept(d);Object.assign(d.lead,{docked:false,x:2000,y:0,z:2000});step(d,2);assert.equal(timedRun.stage,'failure');assert.equal(timedRun.groups.reinforcements,undefined);
});

test('optional objective freezes its completion or expiry separately from required success',()=>{
 for(const complete of [true,false]){
  const config=mission({type:'wait',seconds:5});config.nodes.work.optional={id:'extra',label:'Reach the contact',objective:{type:'travel',systemId:'epsilon',position:[2000,0,2000],radius:150},timeout:3};
  const c=context([config]),run=accept(c);Object.assign(c.lead,{docked:false,x:complete?2000:4000,y:0,z:2000});step(c,3);
  assert.equal(run.optionalProgress.status,complete?'complete':'failed');step(c,2);assert.equal(run.stage,'success');
  assert.equal(run.history[0].optional.status,complete?'complete':'failed');assert.deepEqual(c.lead.account.missionResult.optional,[{label:'Reach the contact',done:complete}]);
 }
});

test('optional scan completes at its deadline or stops when time expires',()=>{
 for(const duration of [3,4]){
  const config=mission({type:'wait',seconds:6});config.nodes.work.optional={id:'signal',label:'Record the signal',objective:{type:'scan',systemId:'epsilon',position:[2000,0,2000],radius:150,duration},timeout:3};
  const c=context([config]),run=accept(c);Object.assign(c.lead,{docked:false,x:2000,y:0,z:2000});
  let action=missionSystemView(c.region,c.lead,c.definitions).active.actions.find(row=>row.objectiveId==='optional');assert.equal(action.flightObserve,true);assert.equal(action.enabled,true);
  assert.ok(missionOrder(c.region,c.lead,{action:'interact',runId:run.id,objectiveId:'optional'},c.definitions));
  action=missionSystemView(c.region,c.lead,c.definitions).active.actions.find(row=>row.objectiveId==='optional');assert.equal(action.label,'Record the signal · recording');assert.equal(action.observing,true);assert.equal(action.reason,undefined);step(c,3);
  assert.equal(run.optionalProgress.status,duration===3?'complete':'failed');if(duration===4)assert.equal(run.scans.optional.interrupted,true);
  action=missionSystemView(c.region,c.lead,c.definitions).active.actions.find(row=>row.objectiveId==='optional');assert.equal(action.label,duration===3?'Record the signal · complete':'Record the signal · closed');assert.equal(action.reason,undefined);
  step(c,3);assert.equal(run.stage,'success');assert.equal(run.history[0].optional.status,duration===3?'complete':'failed');
 }
});

test('retry clears encounter ships and receipts before firing the event again',()=>{
 const config=mission({type:'wait',seconds:10},[spawn('contact',{hostile:false})]);
 Object.assign(config.nodes.work,{timeout:3,onFailure:'aftermath',events:[{id:'arrival',after:1,trigger:{kind:'proximity',group:'contact',distance:500},effects:[spawn('reinforcements')]}]});
 config.nodes.aftermath={title:'Aftermath',text:'Choose whether to end the operation.',objective:{type:'choice'},choices:[{id:'end',label:'End',consequence:'The operation ends.',next:'failure'}]};
 const c=context([config]),run=accept(c);Object.assign(c.lead,{docked:false,x:2000,y:0,z:2000});step(c,1);assert.ok(run.groups.reinforcements);step(c,2);assert.equal(run.node,'aftermath');
 assert.ok(missionOrder(c.region,c.lead,{action:'retryStep',runId:run.id},c.definitions));assert.equal(run.groups.reinforcements,undefined);step(c,1);
 assert.equal(run.groups.reinforcements.ids.length,1);assert.equal(c.world.traffic.filter(ship=>ship.missionRun===run.id&&ship.missionGroup==='reinforcements').length,1);
});

test('pre-actor saved observation resets and offers a fresh observation',()=>{
 const c=context([mission({type:'scan',systemId:'epsilon',position:[2000,0,2000],radius:150,duration:3})]),run=accept(c);
 Object.assign(c.lead,{docked:false,x:2000,y:0,z:2000});run.interacting=true;run.scanElapsed=2;delete run.scans;step(c,.1);
 assert.ok(run.scanElapsed<=.1,'the unowned progress is dropped');assert.equal(run.scans['0'].actor,missionPilotKey(c.lead),'and a fresh scan starts by itself');
 step(c,3);assert.equal(run.stage,'success');
});

// Public recovery remains off the board. Mara’s private order exercises the pinned legacy completion path.
test('procedural recovery actually disables its owned target, escorts a tender and files a final dock report',()=>{
 const definition=generateMissionContracts('procedural',2258,1).find(item=>item.contract.relationship==='mara_venn');
 assert.equal(definition?.contract.variant,'recovery');
 // Exercise the pre-v2 pinned-run recovery behavior independently of the v2 wire.
 delete definition.policyVersion;delete definition.concurrencyKey;delete definition.resources;delete definition.completion;definition.version--;
 const c=context([definition]);c.world.pilots.delete(c.lead.id);const start=c.region.get(definition.contact.systemId);start.pilots.set(c.lead.id,c.lead);Object.assign(c.lead,{docked:true,portId:definition.contact.portId});
 c.lead.account.consequences={contacts:{mara_venn:{confidence:24}}};
 const run=accept(c);
 const captured=findMissionEntities(c.region,run,'hijacker')[0];captured.disabled=true;step(c);assert.equal(run.node,'cover');assert.equal(run.stage,'active');
 // The port opens no berth while the accomplices are about, so the tender waits at the approach until they are beaten.
 const accomplices=findMissionEntities(c.region,run,'ambush');assert.ok(accomplices.length>0);
 for(let i=0;i<480&&run.node==='cover';i++){
  if(i===240)for(const ship of accomplices)ship.disabled=true;
  const tender=findMissionEntities(c.region,run,'witness-tender')[0];Object.assign(c.lead,{docked:false,x:tender.x,y:tender.y,z:tender.z});step(c,1);
  if(i<240)assert.equal(run.node,'cover','the tender is not safe while a raider still flies');
 }
 assert.equal(run.node,'file');assert.equal(run.stage,'active');Object.assign(c.lead,{docked:true,portId:definition.contact.portId});step(c);assert.equal(run.stage,'success');assert.equal(captured.disabled,true);assert.equal(captured.boardable,true);assert.equal(c.region.missionGraph.contractRefresh,true);assert.equal(c.region.missionGraph.contractEpoch,1);
});

test('continuous mission updates avoid save transactions and stay small with four pilots and eight real ships',t=>{
 const definition=mission({type:'destroy',group:'foes'},[spawn('foes',{ships:[{hullId:'starfury',role:'attacker',count:8}]})]),c=context([definition]);
 for(const id of ['third','fourth']){addPilot(c.world,id,id);Object.assign(c.world.pilots.get(id),{legalId:id,docked:false});}
 const run=accept(c);for(const pilot of [...c.world.pilots.values()].slice(1))missionOrder(c.region,pilot,{action:'join',runId:run.id},c.definitions);
 let commits=0;const start=performance.now();for(let i=0;i<1000;i++)step(c,.016,()=>commits++);const elapsed=performance.now()-start;
 assert.equal(commits,0);assert.equal(run.stage,'active');t.diagnostic('1000 mission-only updates with four pilots/eight ships: '+elapsed.toFixed(1)+' ms; zero durable transition checkpoints.');
});

const pickupMission=(manual=false)=>{
 const definition=mission({type:'dock',systemId:'new_harbor',portId:'harbor'});definition.nodes.work.onSuccess='load';
 const grant={type:'cargo',id:'physical-packet',name:'Physical pickup packet',quantity:1};
 definition.nodes.load={title:'Collect the record',text:'The dock clerk loads the present collector.',objective:manual?{type:'choice'}:{type:'deliver',cargo:'physical-packet',systemId:'epsilon',portId:'station'},...(manual?{choices:[{id:'take',label:'Collect',consequence:'One local hold unit.',next:'return',effects:[grant]}]}:{enter:[grant],onSuccess:'success',onFailure:'failure'})};
 if(manual)definition.nodes.return={title:'Return the packet',text:'The physical carrier must return.',objective:{type:'deliver',cargo:'physical-packet',systemId:'epsilon',portId:'station'},onSuccess:'success',onFailure:'failure'};
 return definition;
};
function putAtHarbor(c,pilot=c.wing){for(const world of c.region.values())world.pilots.delete(pilot.id);c.region.get('new_harbor').pilots.set(pilot.id,pilot);Object.assign(pilot,{docked:true,portId:'harbor',x:0,y:0,z:540});}

test('a remote original coordinator cannot receive a packet physically collected by a joined wingmate',()=>{
 const c=context([pickupMission()]),run=accept(c);missionOrder(c.region,c.wing,{action:'join',runId:run.id},c.definitions);putAtHarbor(c);step(c);
 assert.equal(run.pickup.systemId,'new_harbor');assert.equal(run.pickup.portId,'harbor');assert.equal(run.pickup.actor,'seat:wing');assert.equal(c.lead.account.missionCargo,undefined);assert.equal(c.wing.account.missionCargo.id,'physical-packet');assert.equal(run.cargo['physical-packet'].carrier,'seat:wing');
 step(c);assert.equal(run.stage,'active','The remote coordinator already docked at the destination cannot hand in somebody else’s cargo.');
 assert.throws(()=>applyMissionEffect(c.region,c.region.missionGraph,run,{type:'cargo',id:'physical-packet',name:'Physical pickup packet',quantity:1},'no-transfer'),/already has a carrier/);
 assert.equal(run.cargo['physical-packet'].carrier,'seat:wing');
 c.region.get('new_harbor').pilots.delete(c.wing.id);c.world.pilots.set(c.wing.id,c.wing);c.wing.portId='station';step(c);assert.equal(run.stage,'success');assert.equal(c.wing.account.missionCargo,undefined);
});

test('pickup requires local capacity, waits cheaply, and rolls back a failed saved handoff',()=>{
 const c=context([pickupMission()]),run=accept(c);missionOrder(c.region,c.wing,{action:'join',runId:run.id},c.definitions);putAtHarbor(c);c.wing.account.crates=c.wing.cargoCapacity;let commits=0;
 step(c,.1,()=>commits++);assert.equal(commits,0);assert.equal(run.node,'work');assert.equal(c.lead.account.missionCargo,undefined);assert.match(c.region.missionGraph.notice,/Cargo hold full.*Wing has 0 available/);
 c.wing.account.crates=0;step(c,.1,()=>{throw Error('checkpoint unavailable');});assert.equal(c.region.missionGraph.runs[0].node,'work');assert.equal(c.wing.account.missionCargo,undefined);assert.equal(c.lead.account.missionCargo,undefined);
 step(c);assert.equal(c.region.missionGraph.runs[0].node,'load');assert.equal(c.wing.account.missionCargo.id,'physical-packet');
});

test('old pinned runs infer only proven successful pickup berths and reject offline or undocked collectors',()=>{
 const c=context([pickupMission(true)]),run=accept(c);missionOrder(c.region,c.wing,{action:'join',runId:run.id},c.definitions);putAtHarbor(c);step(c);assert.equal(run.node,'load');
 delete run.pickup;for(const event of run.history)delete event.completed;
 c.region.get('new_harbor').pilots.delete(c.wing.id);
 assert.equal(missionOrder(c.region,c.lead,{action:'choose',runId:run.id,choiceId:'take'},c.definitions),false);assert.equal(c.lead.account.missionCargo,undefined);
 c.region.get('new_harbor').pilots.set(c.wing.id,c.wing);c.wing.docked=false;
 assert.equal(missionOrder(c.region,c.lead,{action:'choose',runId:run.id,choiceId:'take'},c.definitions),false);assert.equal(c.wing.account.missionCargo,undefined);
 c.wing.docked=true;assert.ok(missionOrder(c.region,c.lead,{action:'choose',runId:run.id,choiceId:'take'},c.definitions));assert.equal(c.wing.account.missionCargo.id,'physical-packet');assert.equal(c.lead.account.missionCargo,undefined);
});

test('parallel dock objectives preserve the actual pickup actor and berth',()=>{
 const definition=pickupMission();definition.nodes.work.objective={type:'all',objectives:[definition.nodes.work.objective,{type:'wait',seconds:0}]};const c=context([definition]),run=accept(c);missionOrder(c.region,c.wing,{action:'join',runId:run.id},c.definitions);putAtHarbor(c);step(c);
 assert.equal(run.pickup.actor,'seat:wing');assert.equal(c.wing.account.missionCargo.carrier,'seat:wing');assert.equal(c.lead.account.missionCargo,undefined);
});

test('delivery establishes the next physical pickup and releases the delivered hold space atomically',()=>{
 const definition=mission({type:'deliver',cargo:'outbound',systemId:'new_harbor',portId:'harbor'},[{type:'cargo',id:'outbound',name:'Outbound case',quantity:1}]);definition.nodes.work.onSuccess='return';definition.nodes.return={title:'Collect the return cargo',text:'The same dock clerk hands back two cases.',enter:[{type:'cargo',id:'return-cases',name:'Return cases',quantity:2}],objective:{type:'deliver',cargo:'return-cases',systemId:'epsilon',portId:'station'},onSuccess:'success',onFailure:'failure'};
 const c=context([definition]),run=accept(c);putAtHarbor(c,c.lead);step(c);
 assert.equal(run.node,'return');assert.equal(run.cargo.outbound.delivered,true);assert.equal(c.lead.account.missionCargo.id,'return-cases');assert.equal(c.lead.account.missionCargo.quantity,2);assert.equal(run.pickup.actor,'seat:lead');assert.equal(run.pickup.portId,'harbor');
});

test('optional speaker validates strictly and projects the pinned current node only',()=>{
 const base=mission({type:'wait',seconds:1});
 const speaker={name:'Michael Garibaldi',role:'Security chief',channel:'message'};
 base.nodes.work.speaker=speaker;
 assert.doesNotThrow(()=>validateMissionDefinitions([base]));
 for(const bad of [null,{}, {...speaker,extra:'private'}, {...speaker,name:''}, {...speaker,name:'   '}, {...speaker,role:''}, {...speaker,role:' '}, {name:'Name',role:'Role'}, {...speaker,name:' name'}, {...speaker,name:'A\nB'}, {...speaker,name:'x'.repeat(65)}, {...speaker,role:'x'.repeat(81)}, {...speaker,channel:'radio'}]){
  const copy=structuredClone(base);copy.nodes.work.speaker=bad;assert.throws(()=>validateMissionDefinitions([copy]),/Mission configuration/);
 }
 const c=context([base]),run=accept(c);base.nodes.work.speaker={name:'Changed catalog',role:'Other',channel:'local'};
 assert.deepEqual(missionSystemView(c.region,c.lead,c.definitions).active.speaker,speaker);
 delete run.definitionSnapshot.nodes.work.speaker;
 assert.equal(missionSystemView(c.region,c.lead,c.definitions).active.speaker,undefined);
 step(c,2);assert.equal(run.stage,'success');assert.equal(missionSystemView(c.region,c.lead,c.definitions).active,null);
});

test('an encounter event can set a flag when its group is destroyed',()=>{
 const config=mission({type:'wait',seconds:20},[spawn('contact',{hostile:false})]);
 config.nodes.work.events=[{id:'lost',after:0,trigger:{kind:'destroyed',group:'contact'},effects:[{type:'flag',key:'trial.contactLost',value:true}]}];
 const c=context([config]);accept(c);
 step(c,1);assert.equal(c.region.missionGraph.flags['trial.contactLost'],undefined);
 const run=c.region.missionGraph.runs.at(-1),ship=c.world.traffic.find(entry=>entry.missionRun===run.id&&entry.missionGroup==='contact');
 Object.assign(ship,{hull:0,destroyed:true});step(c,1);step(c,1);
 assert.equal(c.region.missionGraph.flags['trial.contactLost'],true);
 const bad=structuredClone(config);bad.nodes.work.events[0].effects=[{type:'flag',key:'',value:true}];assert.throws(()=>validateMissionDefinitions([bad]),/invalid flag/);
});

test('an independent ward on a departs route flies without a wing and leaves at its destination without counting as destroyed',()=>{
 const route={destination:[2600,0,2000],speed:60,independent:true,departs:true};
 const config=mission({type:'wait',seconds:200},[spawn('courier',{hostile:false,route,ships:[{hullId:'cargo',name:'Courier',role:'freighter'}]})]);
 const c=context([config]);const run=accept(c);Object.assign(c.lead,{docked:false,x:-9000,y:0,z:9000});
 const find=()=>c.world.traffic.find(entry=>entry.missionRun===run.id&&entry.missionGroup==='courier');
 const begin=find().x;step(c,5);assert.ok(find().x>begin,'moves with nobody near');
 for(let i=0;i<120&&find();i++)step(c,1);
 const ship=find();assert.ok(!ship||ship.despawned&&!run.groups.courier.outcomes?.[ship.id]?.destroyed,'leaves as escaped, not destroyed');
 assert.equal(run.groups.courier.outcomes?.[run.groups.courier.ids[0]]?.destroyed??false,false);
 for(const edit of [r=>delete r.independent,r=>r.gateDeparture=true]){const bad=structuredClone(config);edit(bad.nodes.work.enter[0].route);assert.throws(()=>validateMissionDefinitions([bad]),/invalid convoy route/);}
});

test('a hostile runner on a departs route flies its route without turning on a pilot, and a board objective fails when it gets away',()=>{
 const route={destination:[2000,0,4500],speed:60,independent:true,departs:true};
 const config=mission({type:'board',group:'runner'},[spawn('runner',{route,ships:[{hullId:'sentri',name:'Courier',role:'attacker',tier:'green'}]})]);
 assert.doesNotThrow(()=>validateMissionDefinitions([config]));
 const c=context([config]);const run=accept(c);Object.assign(c.lead,{docked:false,portId:null,x:2000,y:0,z:1800});
 const find=()=>c.world.traffic.find(entry=>entry.missionRun===run.id&&entry.missionGroup==='runner');
 const begin=find().z;step(c,5);
 assert.ok(find().z>begin+50,'runs along its route with a pilot 200 m away');
 assert.equal(find().aggressor??null,null,'never targets the pilot');assert.equal(find().npcTarget??null,null);
 for(let i=0;i<200&&run.stage==='active';i++)step(c,1);
 assert.equal(run.stage,'failure','the board objective fails once the runner leaves the world');
 assert.equal(run.groups.runner.outcomes?.[run.groups.runner.ids[0]]?.destroyed??false,false,'escaped, not destroyed');
});

test('a group may be spawned by exclusive branches but never twice on one path',()=>{
 const config=mission({type:'choice'});
 const branch=(id,route)=>({title:id,text:'A branch of the trial.',enter:[spawn('shared',{hostile:false,route})],objective:{type:'wait',seconds:5},onSuccess:'success'});
 config.nodes.work={title:'Work',text:'Pick a branch.',objective:{type:'choice'},choices:[{id:'a',label:'A',consequence:'Branch A.',next:'a'},{id:'b',label:'B',consequence:'Branch B.',next:'b'}]};
 config.nodes.a=branch('a',{destination:[2600,0,2000],speed:40});config.nodes.b=branch('b',{destination:[2600,0,2000],speed:40,independent:true,departs:true});
 assert.doesNotThrow(()=>validateMissionDefinitions([config]));
 const twice=structuredClone(config);twice.nodes.work.enter=[spawn('shared',{hostile:false})];
 assert.throws(()=>validateMissionDefinitions([twice]),/spawned twice on one path/);
});

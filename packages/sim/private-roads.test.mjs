// Private roads (mission-lanes.mjs): a mission effect puts a road on one pilot's chart. The jump check, the plotted course, the route
// finders and that pilot's chart all read it; nobody else's do, except wingmates who jump behind that pilot.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRegion,joinRegion,locate,plotCourse,regionalState,requestJump,setWingJumpReady,tickRegion,wingJumpOptions} from './regional.mjs';
import {neighbors} from './galaxy-sortie.mjs';
import {validateMissionDefinitions} from './mission-graph.mjs';
import {MAX_PRIVATE_ROADS,applyRoads,privateRoads,roadEffectProblem} from './mission-lanes.mjs';
import {distances} from './fleet-transport.mjs';
import {choiceCardFacts} from './mission-result.mjs';
import {gatePoint} from './gate-frame.mjs';
import {definition,rig} from './fleet-battle-fixture.mjs';
import {itinerary,roadLinks} from '../../apps/client/chart-routes.mjs';

const A='epsilon',B='luminous_reach',road={type:'road',from:A,to:B},step=1/30;
const exits=(region,id)=>regionalState(region,id).routes.map(route=>route.destination);

test('a road joins two public systems that no gate link joins, and an account keeps the newest few',()=>{
  assert.equal(roadEffectProblem(road),null);
  for(const bad of [{to:A},{to:'nowhere'},{to:neighbors[A][0]},{to:'zhadum'},{to:undefined}])assert.ok(roadEffectProblem({...road,...bad}),JSON.stringify(bad));
  const account={};applyRoads(account,[{kind:'road',from:A,to:B},{kind:'road',from:B,to:A},{kind:'permit',permit:'haven'}]);
  assert.deepEqual(account.roads,[[A,B]],'once, whichever way round');
  const far=Object.keys(neighbors).filter(id=>id!==A&&!neighbors[A].includes(id));
  applyRoads(account,far.map(to=>({kind:'road',from:A,to})));
  assert.equal(account.roads.length,MAX_PRIVATE_ROADS);assert.deepEqual(account.roads.at(-1),[A,far.at(-1)]);
  for(const junk of [undefined,'x',[7,null,['a'],[A,A],[A,'__proto__']]])assert.deepEqual(privateRoads({roads:junk}),[]);
});

test('only its owner sees it, can jump along it and has it counted, in both directions',()=>{
  const region=createRegion();joinRegion(region,'own','Owner');joinRegion(region,'other','Other');
  const world=region.get(A),own=world.pilots.get('own'),other=world.pilots.get('other');
  const jumps=()=>distances(region,own.account,A).get(B),before=jumps();
  own.account.roads=[[B,A]];
  assert.ok(before>1);assert.equal(jumps(),1);assert.equal(distances(region,own.account,B).get(A),1);assert.equal(distances(region,other.account,A).get(B),before);
  assert.ok(exits(region,'own').includes(B)&&!exits(region,'other').includes(B));
  assert.equal(plotCourse(world,'own',{destination:B}),true);tickRegion(region,step);
  assert.equal(regionalState(region,'own').course.route.length,2);
  // The chart: from the next system on, the road is a link of the pilot's own snapshot.
  const chart=roadLinks(regionalState(region,'own')),near=neighbors[A][0];
  assert.deepEqual(chart.map(({from,to})=>[from,to]),[[B,A]]);assert.deepEqual(roadLinks(regionalState(region,'other')).length,0);
  assert.deepEqual(itinerary(near,B,neighbors[near].map(destination=>({destination})),chart),[near,A,B]);
});

test('in a wing jump the wingmate follows the lead who has the road',()=>{
  const region=createRegion(),world=region.get(A),online=new Set(['lead','wing']);
  for(const [index,id] of ['lead','wing'].entries()){joinRegion(region,id,id);Object.assign(world.pilots.get(id),{...gatePoint(world.gate,index*60-30,0,-480),speed:0,vx:0,vy:0,vz:0});}
  setWingJumpReady(world,'wing',true);
  const lead=world.pilots.get('lead'),wing=world.pilots.get('wing');
  requestJump(world,'wing',{destination:B});assert.match(wing.jumpMessage,/No authorised gate route|staging/);
  requestJump(world,'wing',{cancel:true});setWingJumpReady(world,'wing',true);
  lead.account.roads=[[A,B]];
  assert.equal(wingJumpOptions(world,lead,online)[B],1);
  requestJump(world,'lead',{destination:B,group:true},{lead:true,online});
  for(let i=0;i<120/step&&!(locate(region,'lead')?.systemId===B&&locate(region,'wing')?.systemId===B);i++)tickRegion(region,step);
  assert.equal(locate(region,'lead')?.systemId,B);assert.equal(locate(region,'wing')?.systemId,B);
  assert.ok(!wing.account.roads&&!exits(region,'wing').includes(A),'the road stays the lead’s');
});

test('a mission gives the road to the pilot who acts, when it succeeds',()=>{
  const choice={id:'go',label:'Let them go',consequence:'They leave.',next:'success',effects:[road]};
  const def=definition({title:'Scene',text:'Observe.',enter:[road],objective:{type:'wait',seconds:1},onSuccess:'success'});
  assert.ok(validateMissionDefinitions([def]));
  assert.throws(()=>validateMissionDefinitions([definition({title:'Scene',text:'Observe.',enter:[{...road,to:neighbors[A][0]}],objective:{type:'wait',seconds:1},onSuccess:'success'})]),/road/);
  assert.match(choiceCardFacts(choice).grant,/private road on your star chart/i);
  const {region,run,all,driver}=rig(7,def,{pilots:2});
  assert.equal(all[0].account.roads,undefined,'not before the mission is over');
  for(let i=0;i<90&&run.stage==='active';i++)driver.step(all.map(p=>[p,{}]));
  driver.step(all.map(p=>[p,{}]));
  assert.equal(run.stage,'success');
  assert.deepEqual(all[0].account.roads,[[A,B]]);assert.equal(all[1].account.roads,undefined);
  assert.ok(all[0].account.missionResults.at(-1).effects.some(line=>/star chart/.test(line)));
  assert.ok(region);
});

import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createRegion,regionalState} from './regional.mjs';
import {addPilot} from './flight.mjs';
import {initializeMissionSystem,missionOrder,advanceMissionSystem} from './mission-system.mjs';
import {applyMissionEffect,findMissionEntities,retireMissionEntities} from './mission-scenarios.mjs';
import {validateMissionDefinitions} from './mission-graph.mjs';
import {VORTEX_HOLD_SECONDS,VORTEX_TAIL_SECONDS,beginJumpOut,beginVortexArrival,stepMissionVortex,vortexView,vortexTiming} from './jump-fx.mjs';
import {SHATTER_SECONDS} from './body-strike.mjs';
import {testBrief} from './test-brief.mjs';
import bodyStrikes from '../../content/systems/body-strikes.json' with {type:'json'};
import {validateAllContent,checkBodyStrikes,contentReferences} from './content-validation.mjs';

const mission=(objective,enter=[],extra={})=>({id:'trial',version:1,brief:testBrief,kind:'campaign',title:'A real trial',contact:{name:'Captain',role:'Dispatcher',systemId:'epsilon',portId:'station'},premise:'A crew needs help.',stakes:'The actual crew can be lost.',requirements:{},start:'work',rewards:{credits:80},nodes:{work:{title:'Help the crew',text:'Carry out the actual task.',objective,enter,onSuccess:'success',onFailure:'failure',timeout:300,...extra}}});
function context(definitions){
  const region=createRegion(),world=region.get('epsilon');
  addPilot(world,'lead','Lead');addPilot(world,'wing','Wing');
  for(const pilot of [world.pilots.get('lead'),world.pilots.get('wing')])Object.assign(pilot,{docked:true,portId:'station',x:0,y:0,z:0,speed:0,legalId:'seat:'+pilot.id});
  initializeMissionSystem(region,definitions);
  return {region,world,lead:world.pilots.get('lead'),wing:world.pilots.get('wing'),definitions};
}
function accept(c){assert.ok(missionOrder(c.region,c.lead,{action:'accept',missionId:c.definitions[0].id},c.definitions));return c.region.missionGraph.runs.at(-1);}
const step=(c,dt=.1)=>advanceMissionSystem(c.region,dt,c.definitions);
const moveTo=(c,pilot,systemId,position=[0,0,0])=>{for(const w of c.region.values())w.pilots.delete(pilot.id);c.region.get(systemId).pilots.set(pilot.id,pilot);Object.assign(pilot,{docked:false,portId:null,x:position[0],y:position[1],z:position[2],speed:0});};
const view=(c,pilot)=>regionalState(c.region,pilot.id);
const ward=(extra={})=>({type:'spawn',group:'ward',systemId:'epsilon',position:[3000,0,3000],ships:[{hullId:'starfury',name:'Courier',role:'ward'}],hostile:false,...extra});
const killer={type:'spawn',group:'pk',systemId:'kar_desh_belt',position:[2000,0,9000],ships:[{hullId:'vorlon-planet-killer',name:'Vorlon planet-killer',role:'set-piece',invulnerable:true}],hostile:false,arrival:'vortex'};
const strike=(extra={})=>({type:'bodyStrike',systemId:'kar_desh_belt',kind:'shatter',by:'pk',chargeSeconds:8,flag:'canon.karDeshDestroyed',...extra});

test('both planet-killers open hull-sized jump points and fly through them',()=>{
  for(const [hullId,minRadius,maxRadius] of [['vorlon-planet-killer',1900,2000],['shadow-planet-killer',1050,1150]]){
    const ship={hullId,x:12,y:20,z:30,yaw:0,pitch:0,aggressor:'pilot',npcTarget:'pilot',alertSeconds:5};
    beginVortexArrival(ship);
    const arrival=vortexView(ship);
    assert.ok(arrival.radius>minRadius && arrival.radius<maxRadius,hullId+' arrival radius '+arrival.radius);
    assert.ok(ship.z<arrival.z-arrival.radius);
    stepMissionVortex(ship,vortexTiming(arrival).hold);
    assert.ok(Math.abs(ship.z-30)<1e-6);
    assert.ok(ship.z>arrival.z+arrival.radius);
    beginJumpOut(ship);
    const {anchor,radius}=ship.missionVortex;
    assert.equal(radius,arrival.radius);
    assert.equal(ship.missionHoldFire,true);assert.equal(ship.aggressor,null);assert.equal(ship.npcTarget,null);assert.equal(ship.alertSeconds,0);
    const {open,hold}=vortexTiming(ship.missionVortex);
    stepMissionVortex(ship,open);assert.ok(Math.abs(ship.z-30)<1e-6);
    stepMissionVortex(ship,(hold-open)/4);assert.ok(ship.z>30);assert.ok(ship.z<anchor[2]);
    stepMissionVortex(ship,hold);assert.ok(ship.z>anchor[2]+radius*.99);assert.equal(ship.missionDeparted,true);
  }
});

test('a tilted jump resumes mid-crossing and preserves its authored position and heading',()=>{
  const ship={hullId:'sharlin',x:250,y:-480,z:92,yaw:1.4,pitch:-.2};
  const target=[ship.x,ship.y,ship.z];
  beginVortexArrival(ship);
  const anchor=ship.missionVortex.anchor;
  const along=s=>(s.x-anchor[0])*Math.sin(ship.yaw)*Math.cos(ship.pitch)+(s.y-anchor[1])*Math.sin(ship.pitch)+(s.z-anchor[2])*Math.cos(ship.yaw)*Math.cos(ship.pitch);
  assert.ok(along(ship)<-ship.missionVortex.radius);
  stepMissionVortex(ship,1.7);
  const resumed=JSON.parse(JSON.stringify(ship));
  stepMissionVortex(resumed,.7);
  assert.ok(along(ship)<0&&along(resumed)>0);
  assert.deepEqual(resumed.missionVortex.anchor,anchor);
  stepMissionVortex(resumed,.65);
  assert.ok(Math.hypot(resumed.x-target[0],resumed.y-target[1],resumed.z-target[2])<1e-6);
  assert.ok(!resumed.inTransit);
  const legacy={...ship,x:1,y:2,z:3,inTransit:undefined,missionVortex:{kind:'arrive',age:1.5,radius:100,anchor:[1,2,3]}};
  stepMissionVortex(legacy,2);
  assert.deepEqual([legacy.x,legacy.y,legacy.z],[1,2,3]);
});

test('a serialized Vorlon departure keeps its original aperture and anchor',()=>{
  const legacy={hullId:'vorlon-planet-killer',x:12,y:20,z:30,yaw:0,pitch:0,
    missionVortex:{kind:'depart',age:1.2,radius:3000,anchor:[12,20,2750]}};
  const ship=JSON.parse(JSON.stringify(legacy));
  beginJumpOut(ship);
  assert.deepEqual(ship.missionVortex,legacy.missionVortex);
  stepMissionVortex(ship,.4);
  assert.deepEqual(ship.missionVortex.anchor,legacy.missionVortex.anchor);
  assert.equal(vortexView(ship).radius,legacy.missionVortex.radius);
  assert.ok(ship.z>legacy.z && ship.z<legacy.missionVortex.anchor[2]);
  stepMissionVortex(ship,1.4);
  assert.equal(ship.z,legacy.missionVortex.anchor[2]+legacy.missionVortex.radius);
  assert.equal(ship.missionDeparted,true);
});

test('validator accepts the new fields and rejects bad ones',()=>{
  const route={destination:[3600,0,3000],speed:60,independent:true,jumpOut:true};
  validateMissionDefinitions([mission({type:'wait',seconds:5},[ward({arrival:'vortex',route}),killer,strike()])]);
  for(const edit of [
    m=>{m.nodes.work.enter[0].arrival='portal';},
    m=>{m.nodes.work.enter[0].route.independent=false;},
    m=>{m.nodes.work.enter[0].route.departs=true;},
    m=>{m.nodes.work.enter[0].route.gateDeparture=true;},
    m=>{m.nodes.work.enter[2].kind='implode';},
    m=>{m.nodes.work.enter[2].by='nobody';},
    m=>{m.nodes.work.enter[2].systemId='nowhere';},
    m=>{m.nodes.work.enter[2].kind='bombard';},
    m=>{m.nodes.work.enter[2].chargeSeconds=-1;},
  ]){const bad=mission({type:'wait',seconds:5},[ward({arrival:'vortex',route}),killer,strike()]);edit(bad);assert.throws(()=>validateMissionDefinitions([bad]),/Mission configuration/);}
});

test('a vortex opens behind the spawn and the hull moves forward through a fixed aperture',()=>{
  const c=context([mission({type:'wait',seconds:60},[ward({arrival:'vortex'})])]),run=accept(c);
  const ship=findMissionEntities(c.region,run,'ward')[0];
  assert.equal(ship.missionVortex.kind,'arrive');
  const row=()=>view(c,c.lead).traffic.find(entry=>entry.id===ship.id);
  assert.equal(row().vortex.kind,'arrive');
  const aperture=row().vortex.z;
  assert.ok(ship.z<aperture);
  assert.ok(row().vortex.radius>=30);
  const home=[ship.x,ship.y,ship.z];
  for(let i=0;i<10;i++)step(c);
  assert.deepEqual([ship.x,ship.y,ship.z],home,'held at the jump point while it opens');
  for(let i=0;i<17;i++)step(c);
  assert.ok(ship.z>aperture&&ship.vz>0);
  assert.equal(row().vortex.z,aperture);
  for(let i=0;i<(VORTEX_TAIL_SECONDS+1)*10+5;i++)step(c);
  assert.equal(ship.missionVortex,undefined);assert.equal(row()?.vortex,undefined);
});

test('jumpOut: an independent route ends in its own jump point and the departure is marked',()=>{
  const route={destination:[3500,0,3000],speed:80,independent:true,jumpOut:true};
  const c=context([mission({type:'wait',seconds:120},[ward({route})])]),run=accept(c);
  const ship=findMissionEntities(c.region,run,'ward')[0];
  let sawDepart=false,gone=-1;
  for(let i=0;i<4000&&gone<0;i++){
    step(c);
    if(ship.missionVortex?.kind==='depart'&&!ship.destroyed){sawDepart=true;assert.equal(view(c,c.lead).traffic.find(entry=>entry.id===ship.id).vortex.kind,'depart');}
    if(ship.destroyed)gone=i;
  }
  assert.ok(sawDepart,'the jump point opened');assert.ok(gone>=0,'the ship left');
  assert.equal(ship.missionDeparted,true);assert.equal(ship.despawned,true);
  assert.equal(view(c,c.lead).traffic.some(entry=>entry.id===ship.id),false);
});

test('bodyStrike with the real planet-killer hull: members in the system see it, others do not, the flag is set, once',()=>{
  const c=context([mission({type:'wait',seconds:120},[killer,strike()])]),run=accept(c);
  const pk=findMissionEntities(c.region,run,'pk')[0];
  assert.equal(pk.hullId,'vorlon-planet-killer');assert.equal(pk.invulnerable,true);assert.equal(pk.missionVortex.kind,'arrive');
  assert.ok(pk.missionVortex.radius>500,'a planet-killer opens a big jump point');
  assert.equal(c.region.missionGraph.flags['canon.karDeshDestroyed'],true);
  assert.equal(run.bodyStrikes.length,1);
  // run.members holds the lead only; the wing is in the same system but not on the run.
  assert.deepEqual(run.members.map(member=>member.id),['seat:lead']);
  moveTo(c,c.lead,'kar_desh_belt');moveTo(c,c.wing,'kar_desh_belt');
  step(c);
  const seen=view(c,c.lead);
  assert.equal(seen.bodyStrikes.length,1);assert.equal(seen.bodyStrikes[0].kind,'shatter');assert.equal(seen.bodyStrikes[0].charge,8);assert.ok(seen.bodyStrikes[0].from);
  assert.equal(seen.bodyShattered.name,'Ventari');assert.equal(seen.bodyStrikes[0].name,'Ventari','strike rows carry the planet name for the HUD alert');
  assert.equal(view(c,c.wing).bodyStrikes,undefined,'a bystander is not shown the strike');
  moveTo(c,c.lead,'epsilon');assert.equal(view(c,c.lead).bodyStrikes,undefined);assert.equal(view(c,c.lead).bodyShattered,undefined);
  moveTo(c,c.lead,'kar_desh_belt');
  // Idempotent: the same effect receipt and a second tick change nothing.
  applyMissionEffect(c.region,c.region.missionGraph,run,strike(),run.receipts.at(-1));
  for(let i=0;i<20;i++)step(c);
  assert.equal(run.bodyStrikes.length,1);
  // The strike row ends after charge + the shatter sequence; the flag keeps the debris.
  c.region.missionGraph.clock+=8+SHATTER_SECONDS+1;
  const after=view(c,c.lead);
  assert.equal(after.bodyStrikes,undefined);assert.ok(after.bodyShattered);
});

test('bombard has no flag and lasts the node; snapshot rows stay small',()=>{
  const c=context([mission({type:'wait',seconds:120},[killer,strike({kind:'bombard',flag:undefined,systemId:'kar_desh_belt'})])]),run=accept(c);
  assert.deepEqual(Object.keys(c.region.missionGraph.flags),[]);
  moveTo(c,c.lead,'kar_desh_belt');step(c);
  const seen=view(c,c.lead);
  assert.equal(seen.bodyStrikes[0].kind,'bombard');assert.equal(seen.bodyShattered,undefined);
  assert.ok(JSON.stringify([seen.bodyStrikes,seen.bodyShattered]).length<400);
  c.region.missionGraph.clock+=300;assert.ok(view(c,c.lead).bodyStrikes,'still on while the node runs');
});

test('bombard on a city: the direction reaches the client; only a bombardment takes one',()=>{
  const city=[.9,.4,0],on=(...extra)=>[mission({type:'wait',seconds:120},[killer,strike({kind:'bombard',flag:undefined,city,...Object.assign({},...extra)})])];
  const c=context(on());accept(c);moveTo(c,c.lead,'kar_desh_belt');step(c);
  assert.deepEqual(view(c,c.lead).bodyStrikes[0].city,city);
  for(const bad of [{city:[0,0,0]},{city:[1,2]},{city:'north'},{kind:'shatter'}])assert.throws(()=>validateMissionDefinitions(on(bad)),/Mission configuration/);
});

test('body-strikes content is valid and names the real Kar\'Desh system',()=>{
  assert.deepEqual(checkBodyStrikes(bodyStrikes,contentReferences()),[]);
  assert.ok(checkBodyStrikes([{systemId:'nowhere',flag:'x'}],contentReferences()).length>0);
  assert.equal(validateAllContent().filter(problem=>problem.file?.includes('body-strikes')).length,0);
});

test('jumpOut effect sends an existing hostile group out through its own jump point, silent, and marks the departure',()=>{
  const hostile={type:'spawn',group:'raiders',systemId:'epsilon',position:[900,0,900],arrival:'vortex',ships:[{hullId:'starfury',name:'Marked fighter',role:'attacker'}],hostile:true};
  const def=mission({type:'wait',seconds:1},[hostile],{choices:undefined});
  def.nodes.work.onSuccess='leave';
  def.nodes.leave={title:'Leave',text:'They go.',objective:{type:'wait',seconds:60},enter:[{type:'jumpOut',group:'raiders'}],onSuccess:'success',onFailure:'failure',timeout:90};
  const c=context([def]),run=accept(c);
  const ship=findMissionEntities(c.region,run,'raiders')[0];
  ship.aggressor='lead';ship.alertSeconds=50;
  for(let i=0;i<20&&run.node==='work';i++)step(c);
  assert.equal(run.node,'leave');
  assert.equal(ship.missionVortex.kind,'depart');assert.equal(ship.aggressor,null);
  const vortex=ship.missionVortex;
  retireMissionEntities(c.region,run);// terminal cleanup also must leave the authored departure alone
  assert.equal(ship.missionVortex,vortex);assert.equal(ship.missionHoldFire,true);assert.notEqual(ship.missionRetiring,true);
  for(let i=0;i<60&&!ship.missionDeparted;i++){step(c);assert.equal(ship.missionHoldFire,true);assert.equal(ship.missionVortex,vortex);}
  assert.equal(ship.missionDeparted,true);assert.equal(ship.despawned,true);
  assert.throws(()=>validateMissionDefinitions([mission({type:'wait',seconds:5},[{type:'jumpOut',group:'nobody'}])]),/Mission configuration/);
});

test('resource footprint accepts the new effects',async()=>{
  const {globalResourceFootprint}=await import('./mission-resources.mjs');
  const def=mission({type:'wait',seconds:5},[killer,strike(),{type:'jumpOut',group:'pk'}]);
  assert.ok(JSON.stringify(globalResourceFootprint(def)).includes('canon.karDeshDestroyed'));
});

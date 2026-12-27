import assert from 'node:assert/strict';
import {test} from 'node:test';
import {stepStandoff,standoffIs,standoffView,standoffProblem,standoffRows,standoffTest,changeStandoff} from './mission-standoff.mjs';
import {chargeBeamView} from './charge-beam.mjs';
import {settledFlag} from './mission-resources.mjs';

// Two ships on each side of a lane and one pilot. The rule on its own: the missions that use it are flown in mission-calls.test.mjs.
const spec={label:'Peace',build:20,settle:4,ease:30,rest:2,stand:200,radius:150,calls:[{group:'red',target:'blue',hail:{speaker:'Red',text:'I will shoot!'}},{group:'blue',target:'red'}]};
function stage(over={}){
  const ship=(id,group,x)=>({id,name:id,missionRun:'r',missionGroup:group,x,y:0,z:0,hull:100});
  const world={systemId:'epsilon',traffic:[ship('red-1','red',-1000),ship('blue-1','blue',1000)],pilots:new Map()};
  const pilot={id:'p',legalId:'seat:p',name:'P',x:0,y:0,z:5000,hull:100};world.pilots.set('p',pilot);
  const region=new Map([['epsilon',world]]);
  const run={id:'r',node:'n',stage:'active',history:[{node:'n'}],groups:{red:{ids:['red-1'],systemId:'epsilon'},blue:{ids:['blue-1'],systemId:'epsilon'}},definitionSnapshot:{nodes:{n:{standoff:{...spec,...over}},m:{}}}};
  let ended=false;
  return {region,world,pilot,run,end(){ended=true;},tick(seconds,dt=.5){for(let t=0;t<seconds-1e-9;t+=dt)stepStandoff(region,run,[pilot],dt,()=>ended);},
    cover(){const {position:[x,y,z]}=standoffView(region,run,pilot);Object.assign(pilot,{x,y,z});}};
}
test('nobody in the way: it breaks, once, after the authored time, and stays broken',()=>{
  const s=stage();s.tick(19);assert.equal(standoffIs(s.run,'broken'),false);
  s.tick(2);assert.equal(standoffIs(s.run,'broken'),true);
  s.cover();s.tick(30);assert.equal(standoffIs(s.run,'broken'),true,'standing there afterwards does not mend it');
});
test('a pilot in front stops the meter, calms that ship, and the next one calls',()=>{
  const s=stage();s.tick(6);const before=s.run.standoff.meter;assert.ok(before>0);
  s.cover();s.tick(2);assert.equal(s.run.standoff.meter,before);assert.equal(s.run.standoff.call,0);
  s.tick(3);assert.ok(s.run.standoff.meter<before,'the ship that backed down gives some of it back');
  s.tick(3);assert.equal(s.run.standoff.call,1);
  assert.equal(standoffView(s.region,s.run,s.pilot).line,'Get in front of blue-1');
  assert.equal(s.run.hailEvents.filter(row=>row.text==='I will shoot!').length,1);
});
test('leaving is normal: a docked, jumping, disabled or absent pilot covers nobody, and a lost ship stops calling',()=>{
  for(const away of [{docked:true},{jump:{}},{disabled:true},{hull:0}]){const s=stage();s.tick(1);s.cover();Object.assign(s.pilot,away);const meter=s.run.standoff.meter;s.tick(2);assert.ok(s.run.standoff.meter>meter,JSON.stringify(away));}
  const s=stage();s.tick(1);s.world.pilots.delete('p');s.tick(2);assert.ok(s.run.standoff.meter>5);
  s.world.traffic[0].destroyed=true;const meter=s.run.standoff.meter;s.tick(10);assert.equal(s.run.standoff.meter,meter,'nobody is left on one side: nothing to break');
});
test('one caller that never gives up is covered at its target, until the event that ends it',()=>{
  const s=stage({until:{},settle:undefined,guard:'target',calls:[{group:'red',target:'blue'}]});s.tick(2);
  const view=standoffView(s.region,s.run,s.pilot);assert.ok(Math.abs(view.position[0]-800)<1,'beside the target, on the caller’s side');
  s.cover();const meter=s.run.standoff.meter;s.tick(60);assert.equal(s.run.standoff.meter,meter);
  s.end();s.tick(1);Object.assign(s.pilot,{z:9000});s.tick(60);assert.equal(s.run.standoff.meter,meter);assert.equal(standoffView(s.region,s.run,s.pilot),null);
});
test('the state is finite, survives a save, and goes with the step',()=>{
  const s=stage();s.tick(5);s.run.standoff=JSON.parse(JSON.stringify(s.run.standoff));
  for(const value of Object.values(s.run.standoff))assert.ok(value!==null&&value!==undefined);
  s.tick(1);assert.ok(s.run.standoff.meter>25);
  s.run.history.push({node:'n'});s.tick(.5);assert.ok(s.run.standoff.meter<5,'a second try starts again');
  s.run.node='m';s.tick(.5);assert.equal(s.run.standoff,undefined);
});
test('the checklist shows the bar and the order, and the box says how long to stay',()=>{
  const s=stage();s.tick(2);s.cover();s.tick(1);
  const rows=[{objectiveType:'wait'}],scans=[];standoffRows(s.run,standoffView(s.region,s.run,s.pilot),rows,scans);
  assert.equal(rows.length,2);assert.equal(rows[1].grid.label,'Peace');assert.ok(rows[1].grid.percent<100);assert.equal(scans[0].state,'scanning');
});
test('a place to be between calls: the meter falls there, climbs away from it, and the first call waits',()=>{
  const s=stage({hold:{position:[0,0,0],radius:300,falls:3},rest:10});s.tick(5);
  assert.equal(s.run.standoff.call,-1);const high=s.run.standoff.meter;assert.ok(high>20);
  assert.deepEqual(standoffView(s.region,s.run,s.pilot).position,[0,0,0]);
  s.pilot.z=0;s.tick(3);assert.ok(s.run.standoff.meter<high);
  s.tick(4);assert.equal(s.run.standoff.call,0);
});
test('a shot of a mission pilot makes it jump, once a second; other people’s shots and wrecks do not',()=>{
  const s=stage({fireJump:40});s.tick(3);s.world.shots=[{id:1,ownerId:'red-1'}];s.pilot.z=0;s.tick(.5);s.cover();const meter=s.run.standoff.meter;
  s.world.shots.push({id:2,ownerId:'p'});s.tick(.5);assert.equal(s.run.standoff.meter,meter+40);
  s.world.shots.push({id:3,ownerId:'p'});s.tick(.5);assert.equal(s.run.standoff.meter,meter+40,'a burst counts once');
  s.tick(.5);s.world.shots.push({id:4,ownerId:'p'});s.tick(1);assert.ok(s.run.standoff.meter>=meter+50);
});
test('shots from before the step, and in its first seconds, cost nothing',()=>{
  const s=stage({fireJump:60});s.world.shots=[{id:900,ownerId:'p'}];s.tick(1);
  s.world.shots.push({id:901,ownerId:'p'});s.tick(1);assert.ok(s.run.standoff.meter<15,'a trigger still held from the fight');
  s.tick(2);assert.ok(s.run.standoff.meter<25);const meter=s.run.standoff.meter;
  s.world.shots.push({id:902,ownerId:'p'});s.tick(.5);assert.ok(s.run.standoff.meter>=meter+60,'after that a shot is a shot');
});
test('between calls the marker stays on the ship that was calmed last',()=>{
  const s=stage({rest:10});s.tick(1);s.cover();const {x}=s.pilot;s.tick(5);
  const view=standoffView(s.region,s.run,s.pilot);assert.equal(view.line,'Wait for the next call');assert.ok(Math.abs(view.position[0]-x)<1);
});
test('an effect moves the meter, and calmed callers are counted',()=>{
  const s=stage();s.tick(10);const meter=s.run.standoff.meter;
  changeStandoff(s.run,-20);assert.equal(s.run.standoff.meter,meter-20);changeStandoff(s.run,-100);assert.equal(s.run.standoff.meter,0);
  assert.equal(standoffIs(s.run,{calmed:1}),false);s.cover();s.tick(5);assert.equal(standoffIs(s.run,{calmed:1}),true);
  changeStandoff(s.run,100);assert.equal(standoffIs(s.run,'broken'),true);changeStandoff(s.run,-50);assert.equal(standoffIs(s.run,'broken'),true,'broken is broken');
  assert.equal(standoffTest({calmed:0}),false);assert.equal(standoffTest('held'),false);assert.equal(standoffTest({calmed:3}),true);
});
test('the calling ship’s guns glow at what it aims at, sink as it is calmed, and go out between calls',()=>{
  const s=stage({glow:5});Object.assign(s.run,{members:[{id:'seat:p'}]});s.region.missionGraph={runs:[s.run]};
  const row=()=>chargeBeamView(s.region,s.world,s.pilot)?.chargeBeams[0];
  s.tick(5);const bright=row();assert.deepEqual(bright.ids,['red-1']);assert.deepEqual(bright.aim,[[1000,0,0]]);assert.ok(bright.reach>0&&bright.reach<=500,'the pointer stops well short of the target: nothing has been fired');assert.ok(bright.ships[0][0]>-1000);
  s.cover();s.tick(2);assert.ok(row().age<bright.age);s.tick(2.5);assert.equal(row(),undefined);
});
test('bad fields are refused',()=>{
  const spawns=new Map([['red',{systemId:'epsilon',ships:[{}]}],['blue',{systemId:'epsilon',ships:[{}]}],['far',{systemId:'zagros',ships:[{}]}]]),bad=over=>standoffProblem({...spec,...over},spawns,()=>{});
  assert.equal(bad({}),null);
  for(const over of [{build:0},{label:''},{calls:[]},{calls:[{group:'red',target:'red'}]},{calls:[{group:'red',target:'far'}]},{guard:'both'},{radius:5},{extra:1},{fireJump:0},{glow:0},{hold:{position:[0,0,0],radius:10,falls:1}},{hold:{position:[0,0,0],radius:300,falls:1},rest:0}])assert.ok(bad(over),JSON.stringify(over));
});
test('a flag another run can only set to what it already is stands in nobody’s way',()=>{
  const definition={nodes:{a:{enter:[{type:'flag',key:'x',value:true}]},b:{choices:[{effects:[{type:'flag',key:'y',value:'one'}]},{effects:[{type:'flag',key:'y',value:'two'}]}]}}};
  assert.equal(settledFlag(definition,'x',{x:true}),true);assert.equal(settledFlag(definition,'x',{}),false);assert.equal(settledFlag(definition,'y',{y:'one'}),false);
});

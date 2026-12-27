import test from 'node:test';
import assert from 'node:assert/strict';
import {battleMark,operationSite,flightMarks} from './flight-marks.mjs';

const port={id:'dock',kind:'port',surface:true,name:'Dock',x:0,y:0,z:0,radius:100};
const gate={id:'gate',kind:'gate',name:'Gate',x:9000,y:0,z:0,radius:200};
const pilot={x:0,y:0,z:0};
const view=(state={},rest={})=>flightMarks({state:{sites:[port,gate],targets:[],traffic:[],pilots:[],routes:[{destination:'narn',name:'Narn'}],...state},
  systemId:'here',pilot,sites:[port,gate],...rest});
const cue={id:'battle-1',x:5000,y:0,z:0,members:[]};

test('with nothing to do, the bearing line points at the first charted site',()=>{
  const marks=view();
  assert.equal(marks.destination.id,'dock');
  assert.equal(marks.missionTarget,undefined);
  assert.equal(marks.toBattle,false);
});

test('the mission target owns the bearing until the pilot plots another waypoint',()=>{
  const state={targets:[{id:'raider',name:'Raider',x:1,y:2,z:3}]},focus={systemId:'here',entityId:'raider'};
  assert.equal(view(state,{focus}).destination.id,'raider');
  const plotted=view(state,{focus,plotted:gate});
  assert.equal(plotted.destination.id,'gate');
  assert.equal(plotted.missionTarget.objectiveLabel,'Raider');
});

test('an objective in another system is marked at the gate that leads there',()=>{
  const marks=view({}, {focus:{systemId:'narn'},hop:'narn'});
  assert.equal(marks.missionTarget.id,'gate');
  assert.equal(marks.missionTarget.objectiveLabel,'Gate to Narn');
});

test('while the planet stands in the way, the mission mark leads round its edge, and the pilot keeps to a waypoint of their own',()=>{
  const from={x:2167,y:0,z:2875},ship={id:'cruiser',name:'Narn cruiser',missionRole:'protect',x:-4531,y:-2826,z:10858},state={traffic:[ship]},focus={systemId:'epsilon',entityId:'cruiser'};
  const marks=flightMarks({state:{sites:[port,gate],targets:[],pilots:[],routes:[],...state},systemId:'epsilon',pilot:from,sites:[port,gate],focus});
  assert.equal(marks.missionTarget.objectiveLabel,'Round the planet · Narn cruiser');assert.equal(marks.destination.id,marks.missionTarget.id);
  const planet={x:-2312,y:-1709,z:6868},gap=point=>Math.hypot(point.x-planet.x,point.y-planet.y,point.z-planet.z);
  assert.ok(gap(marks.missionTarget)>3900,'clear of the surface');
  // Flown to the mark each time, the way ends at the ship and never touches the ground.
  let at={...from},least=Infinity;
  for(let i=0;i<400&&Math.hypot(at.x-ship.x,at.y-ship.y,at.z-ship.z)>200;i++){
    const {missionTarget:mark}=flightMarks({state:{sites:[],targets:[],pilots:[],routes:[],...state},systemId:'epsilon',pilot:at,sites:[],focus}),away=Math.hypot(mark.x-at.x,mark.y-at.y,mark.z-at.z),step=Math.min(100,away);
    at={x:at.x+(mark.x-at.x)/away*step,y:at.y+(mark.y-at.y)/away*step,z:at.z+(mark.z-at.z)/away*step};least=Math.min(least,gap(at));
  }
  assert.ok(Math.hypot(at.x-ship.x,at.y-ship.y,at.z-ship.z)<=200,'arrived');assert.ok(least>3878,'lowest '+Math.round(least-3800)+' m');
  const near=flightMarks({state:{sites:[],targets:[],pilots:[],routes:[],...state},systemId:'epsilon',pilot:{x:-7500,y:-2826,z:10858},sites:[],focus});
  assert.equal(near.missionTarget.id,'cruiser','with a clear way the ship has the mark');
  assert.equal(flightMarks({state:{sites:[],targets:[],pilots:[],routes:[],...state},systemId:'epsilon',pilot:from,sites:[],focus,plotted:gate}).destination.id,'gate');
});

test('an intercept owns the bearing; a followed battle gives way to a mission or a plotted waypoint',()=>{
  const focus={systemId:'here',siteId:'gate'},tracked={battleCue:{...cue,tracked:true}};
  const flying=flightMarks({state:{sites:[port],routes:[]},systemId:'here',pilot:{...pilot,interceptStage:{target:cue}},sites:[port],plotted:port});
  assert.equal(flying.toBattle,true);
  assert.equal(flying.destination.x,cue.x);
  assert.equal(view(tracked).toBattle,true);
  assert.equal(view(tracked,{focus}).toBattle,false);
  assert.equal(view(tracked,{plotted:gate}).toBattle,false);
  assert.equal(view({battleCue:cue}).toBattle,false,'a passing report never takes the bearing');
});

test('a battle marker has no time limit during an intercept or while the battle is followed',()=>{
  assert.equal(battleMark({battleCue:cue},'here',pilot).followed,false);
  assert.equal(battleMark({battleCue:{...cue,tracked:true}},'here',pilot).followed,true);
  const own=battleMark({},'here',{interceptStage:{target:{x:1,y:2,z:3}}});
  assert.equal(own.followed,true);
  assert.equal(own.cue.id,'intercept:here');
});

test('a step at a bare position in this system is a place of its own',()=>{
  const step={runId:'r1',systemId:'here',position:[1,2,3],title:'Mission',navigationLabel:'Rendezvous'};
  assert.deepEqual(operationSite(step,'here'),{id:'operation-r1',name:'Rendezvous',x:1,y:2,z:3,radius:100,kind:'mission'});
  assert.equal(operationSite(step,'elsewhere'),undefined);
  assert.equal(operationSite({...step,targetId:'ship'},'here'),undefined);
  assert.equal(operationSite(undefined,'here'),undefined);
});

test('fight here or leave by the gate: the enemy keeps its name, a ward that waits to jump says where to',()=>{
  const ship=missionRole=>view({traffic:[{id:'s1',name:'Unmarked ship',x:1,y:2,z:3,missionRole}]},{focus:{systemId:'here',entityId:'s1',jumpTo:'narn'},hop:'narn'}).missionTarget.objectiveLabel;
  assert.equal(ship('target'),'Unmarked ship');assert.equal(ship('protect'),'Gate to Narn');
});

test('inside the place to hold there is no mark to turn back to, and outside it the mark is there again',()=>{
  const step={runId:7,status:'active',position:[1000,0,0],objectives:[{objectiveType:'wait',position:[1000,0,0]}],scans:[{kind:'hold',radius:250,state:'scanning'}]};
  const place=operationSite({...step,systemId:'here',placeName:'In front of the warship'},'here'),focus={systemId:'here',siteId:place.id};
  const at=(x,active=step,rest={})=>flightMarks({state:{sites:[port,gate],targets:[],traffic:[],pilots:[],routes:[],missionSystem:{active}},systemId:'here',pilot:{x,y:0,z:0},sites:[port,gate,place],focus,...rest});
  const inside=at(1200);
  assert.equal(inside.reached,true);assert.equal(inside.missionTarget,undefined);assert.equal(inside.destination,undefined,'and no port in its stead');
  const outside=at(1300);
  assert.equal(outside.reached,false);assert.equal(outside.missionTarget.name,'In front of the warship');assert.equal(outside.destination.id,place.id);
  assert.equal(at(1200,step,{plotted:gate}).destination.id,'gate','his own waypoint stays');
  assert.equal(at(1200,{...step,objectives:[{objectiveType:'standoff',position:[1000,0,0]}]}).reached,false,'a standoff keeps its marker');
  assert.equal(at(1200,{...step,scans:[]}).reached,false);
  assert.equal(at(1200,{...step,objectives:[{objectiveType:'wait',position:[5000,0,0]}]}).reached,false,'the hold is somewhere else');
});

test('the gate out is marked beside the ship to fight, by the name the order uses',()=>{
  const marks=(missionRole,objectives)=>view({traffic:[{id:'s1',name:'Unmarked ship',x:1,y:2,z:3,missionRole}],missionSystem:{active:{status:'active',objectives}}},{focus:{systemId:'here',entityId:'s1',jumpTo:'narn'},hop:'narn'});
  assert.equal(marks('target',[]).gateMark.objectiveLabel,'Gate to Narn');assert.equal(marks('target',[]).gateMark.id,gate.id);
  assert.equal(marks('target',[{systemId:'narn',place:'Narn Homeworld'}]).gateMark.objectiveLabel,'Gate to Narn Homeworld');
  assert.equal(marks('protect',[]).gateMark,undefined,'the mark itself already names the gate');
  assert.equal(view({},{focus:{systemId:'narn'},hop:'narn'}).gateMark,undefined);
});

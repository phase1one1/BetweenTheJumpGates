// A front of debris that moves up a lane (node field `debrisFront`): what it takes, what it leaves a pilot, what it tells them, and how it is saved.
import test from 'node:test';
import assert from 'node:assert/strict';
import {validateMissionDefinitions} from './mission-graph.mjs';
import {missionSystemView} from './mission-system.mjs';
import {regionalState} from './regional.mjs';
import {FRONT_HULL_LEFT,FRONT_LINGER} from './scenery-rules.mjs';
import {at,definition,rig,ships,spawn} from './fleet-battle-fixture.mjs';

const step=(rigged,seconds,each)=>{for(let i=0;i<30*seconds;i++){each?.(i/30);rigged.driver.step(rigged.all.map(pilot=>[pilot,{}]));}};
const front=(extra={})=>({systemId:'sol',from:at(0,0,-2000),to:at(0,0,8000),speed:100,radius:900,label:'Debris',groups:['ward'],damage:.03,warnSeconds:12,...extra});
const node=extra=>({title:'Run',text:'Run.',objective:{type:'wait',seconds:200},onSuccess:'success',onFailure:'failure',...extra});
const mission=nodes=>({...definition(),start:Object.keys(nodes)[0],nodes});
const runDef=(extra={},rest={})=>mission({run:node({enter:[spawn('ward',at(0,0,0),[{hullId:'cargo',name:'Night Scale'}],{hostile:false}),spawn('aside',at(3000,0,0),[{hullId:'cargo',name:'Far Off'}],{hostile:false})],debrisFront:front(extra),...rest})});
const spot=(pilot,x,z)=>Object.assign(pilot,{x:at(x,0,z)[0],y:at(0,0,0)[1],z:at(0,0,z)[2],vx:0,vy:0,vz:0,speed:0});
const panel=rigged=>missionSystemView(rigged.region,rigged.p,[rigged.def]).active.objectives.find(row=>row.id.endsWith(':debris'));

test('debris front: the panel says how close it is, a ship in its way is lost, one beside the lane is not',()=>{
  const def=runDef();validateMissionDefinitions([def]);
  const rigged=rig(3,def),{region,run,p}=rigged,ward=()=>ships(region,run,'ward')[0],aside=()=>ships(region,run,'aside')[0];
  step(rigged,3,()=>spot(p,2500,0));
  const far=panel(rigged);assert.match(far.progress,/^Debris · .* from Night Scale$/);assert.equal(far.danger,undefined);
  const row=regionalState(region,p.id).debrisFront;
  step(rigged,3,()=>spot(p,2500,0));
  assert.ok(regionalState(region,p.id).debrisFront.gone>row.gone);
  assert.ok(Buffer.byteLength(JSON.stringify(row))<260);
  assert.ok(!ward().destroyed);
  step(rigged,18,()=>spot(p,2500,0));
  const lost=ward();assert.ok(!lost||lost.destroyed,'it caught the ship that stayed');
  assert.ok(aside()&&!aside().destroyed);
  assert.equal(panel(rigged),undefined,'nothing is ahead of it any more');
});
test('debris front: a pilot is warned first, is hurt, and lives',()=>{
  const def=runDef();validateMissionDefinitions([def]);
  const rigged=rig(4,def),{p}=rigged,seen=[];
  const whole=p.hull+p.shield+(p.armor||0);
  step(rigged,19,()=>{spot(p,100,0);seen.push(panel(rigged)?.text);});
  assert.ok(seen.some(text=>/reaches you in \d+ s/.test(text??'')));
  assert.equal(p.hull+p.shield+(p.armor||0)>=whole,true,'nothing before it arrives');
  step(rigged,4,()=>spot(p,100,0));
  assert.match(panel(rigged).text,/you are in it/);assert.equal(panel(rigged).danger,true);
  assert.ok(p.hull+p.shield+(p.armor||0)<whole);
  step(rigged,80,()=>spot(p,100,0));
  assert.ok(p.hull>=p.maxHull*FRONT_HULL_LEFT*.99&&!p.disabled,'a front by itself never kills');
});
test('debris front: it waits for its event, stands still with nobody there, goes on after a reload, and ends with the step',()=>{
  const def=mission({...runDef({following:'broke',after:2},{objective:{type:'wait',seconds:30},onSuccess:'home',events:[{id:'broke',after:3,trigger:{kind:'elapsed'},effects:[{type:'flag',key:'x.broke',value:true}]}]}).nodes,home:node()});
  validateMissionDefinitions([def]);
  const rigged=rig(6,def),{region,run,p}=rigged,gone=()=>run.debrisFront?.gone;
  step(rigged,4,()=>spot(p,2500,0));
  assert.equal(gone(),0);assert.equal(regionalState(region,p.id).debrisFront.gone,0,'the client has the row before it moves');
  step(rigged,4,()=>spot(p,2500,0));
  const before=gone();assert.ok(before>0);
  p.docked=true;step(rigged,3);
  assert.equal(gone(),before);
  p.docked=false;
  Object.assign(run,{debrisFront:JSON.parse(JSON.stringify(run.debrisFront))});
  assert.ok(Object.values(run.debrisFront).every(value=>value!==null));
  step(rigged,1,()=>spot(p,2500,0));
  assert.ok(gone()>before&&gone()<before+300,'it goes on from where it was');
  step(rigged,30,()=>spot(p,2500,0));
  assert.equal(run.node,'home');assert.equal(run.debrisFront,undefined);assert.equal(regionalState(region,p.id).debrisFront,undefined);
});
test('debris front: once the step is over the wall lies where it stopped, hurts less and less, and leaves the gate alone',()=>{
  const def=mission({...runDef({},{objective:{type:'wait',seconds:22},onSuccess:'home'}).nodes,home:node()});
  const rigged=rig(8,def),{region,run,p}=rigged,health=()=>p.hull+p.shield+(p.armor||0),heal=()=>Object.assign(p,{hull:p.maxHull,armor:p.maxArmor,shield:p.maxShield});
  while(run.node==='run')step(rigged,.2,()=>spot(p,2500,0));
  const cost=seconds=>{heal();const from=health();step(rigged,seconds,()=>spot(p,100,-600));return from-health();};
  const early=cost(4);assert.ok(early>0);assert.match(panel(rigged).text,/you are in it, get clear/);assert.equal(run.debrisFront,undefined,'nothing of it is saved');
  heal();const whole=health(),gate=region.get('sol').gate;step(rigged,4,()=>Object.assign(p,{x:gate.x,y:gate.y+300,z:gate.z,vx:0,vy:0,vz:0,speed:0}));assert.ok(health()>=whole,'the gate is clear');
  step(rigged,16,()=>spot(p,2500,0));const late=cost(4);assert.ok(late<early,late+' < '+early);
  step(rigged,FRONT_LINGER,()=>spot(p,2500,0));assert.equal(cost(3),0);assert.equal(panel(rigged),undefined);
});
test('debris front: wrong numbers, unknown groups and ships that cannot be lost are refused',()=>{
  const bad=(extra,text)=>assert.throws(()=>validateMissionDefinitions([runDef(extra)]),text);
  bad({speed:4000},/speed/);bad({damage:.5},/damage/);bad({groups:['nobody']},/groups|can only/);bad({following:'nothing'},/follows/);bad({label:''},/label/);bad({to:at(0,0,-1990)},/apart/);bad({systemId:'nowhere'},/unknown system/);
  const def=runDef();def.nodes.run.enter[0].ships[0].invulnerable=true;
  assert.throws(()=>validateMissionDefinitions([def]),/can only take/);
});

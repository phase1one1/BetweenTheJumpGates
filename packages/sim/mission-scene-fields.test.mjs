// General scene fields a mission node may set: `lanes`, `sky`, a scan that `keeps` its progress with the `scanHeld` trigger, the silent score
// and a ship lost from within (`scriptedStrike` kind `internal`).
import test from 'node:test';
import assert from 'node:assert/strict';
import {validateMissionDefinitions} from './mission-graph.mjs';
import {missionSystemView} from './mission-system.mjs';
import {missionBeatsFor} from './mission-beats.mjs';
import {regionalState,requestJump} from './regional.mjs';
import {scriptedStrikeView} from './scripted-strike.mjs';
import {missionLaneExits} from './mission-lanes.mjs';
import {missionSkies,missionSkyName} from './mission-skies.mjs';
import {systemBodies} from './system-bodies.mjs';
import {at,spawn,definition,rig,ships} from './fleet-battle-fixture.mjs';

const wait={type:'wait',seconds:600};
const liner=spawn('liner',at(1000,0,0),[{hullId:'earthforce-one',name:'Earthforce One',invulnerable:true}],{hostile:false,hold:true});
const crate=spawn('crate',at(0,0,-300),[{hullId:'sun-hawk',name:'Pod'}],{hostile:false,hold:true});
const node=extra=>definition({title:'Scene',text:'Observe.',objective:wait,onSuccess:'success',...extra});
const exits=(region,p)=>regionalState(region,p.id).routes.map(route=>route.destination);

test('a node opens its own lanes to the members of the run, and the next node closes them',()=>{
  const def=node({lanes:[['wayfarer','sol'],['sol','epsilon']]});
  assert.ok(validateMissionDefinitions([def]));
  for(const lanes of [[],[['sol','sol']],[['sol','nowhere']],[['sol','epsilon'],['epsilon','sol']],[['sol','proxima']],'sol'])
    assert.throws(()=>validateMissionDefinitions([node({lanes})]),undefined,JSON.stringify(lanes));
  const {region,run,p,all}=rig(47,def,{pilots:2});
  assert.deepEqual(missionLaneExits(region,p,'sol').sort(),['epsilon','wayfarer']);
  assert.ok(exits(region,p).includes('epsilon')&&exits(region,p).includes('proxima'));
  assert.ok(exits(region,all[1]).includes('epsilon'),'a wingmate in the run may use the lane');
  run.members=run.members.filter(member=>member.id===p.legalId);
  assert.ok(!exits(region,all[1]).includes('epsilon'),'a pilot outside the run may not');
  assert.ok(!missionLaneExits(region,p,'proxima').length);
  run.definitionSnapshot.nodes[run.node].lanes=undefined;
  assert.ok(!exits(region,p).includes('epsilon')&&exits(region,p).includes('proxima'),'the public road stays');
  assert.equal(typeof requestJump,'function');
});

test('a mission sky names real bodies, reaches the members and stays in its own system',()=>{
  for(const [name,sky] of Object.entries(missionSkies)){
    const ids=systemBodies(sky.systemId).map(body=>body.id);
    for(const id of Object.keys(sky.bodies))assert.ok(ids.includes(id),name+' dresses '+id);
  }
  assert.throws(()=>validateMissionDefinitions([node({sky:'toString'})]));
  const {region,p,def}=rig(47,node({sky:'io'}));
  const view=missionSystemView(region,p,[def]);
  assert.equal(missionSkyName(view,'sol'),'io');
  assert.equal(missionSkyName(view,'epsilon'),null);
  assert.equal(missionSkyName({active:{sky:'constructor'}},'sol'),null);
  assert.equal(missionSkyName(undefined,'sol'),null);
});

test('a scan that keeps its progress counts every second it was held, and events answer how long',()=>{
  const scan={type:'scan',group:'crate',radius:500,duration:10,maxSpeed:60,keeps:true};
  const marks=[3,8].map(seconds=>({id:'held'+seconds,after:0,trigger:{kind:'scanHeld',group:'crate',seconds},effects:[{type:'flag',key:'test.held'+seconds,value:true}]}));
  const def=node({enter:[crate],events:marks,objective:{type:'any',objectives:[scan,wait]}});
  assert.ok(validateMissionDefinitions([def]));
  const bad=seconds=>node({enter:[crate],objective:{type:'any',objectives:[scan,wait]},events:[{...marks[0],trigger:{kind:'scanHeld',group:'crate',seconds}}]});
  assert.throws(()=>validateMissionDefinitions([bad(11)]));assert.throws(()=>validateMissionDefinitions([bad(undefined)]));
  assert.throws(()=>validateMissionDefinitions([node({enter:[crate],events:[marks[0]]})]),undefined,'no scan on the node');
  const {region,state,run,driver,p}=rig(47,def),held=()=>Object.values(run.scans??{})[0]?.elapsed??0;
  const fly=(seconds,near)=>{for(let i=0;i<seconds*30;i++){const [pod]=ships(region,run,'crate');Object.assign(p,{x:pod.x+(near?200:3000),y:pod.y,z:pod.z,vx:0,vy:0,vz:0,speed:0});driver.step([[p,{}]]);}};
  fly(5,true);
  const banked=held();
  assert.ok(banked>3&&banked<6);assert.equal(state.flags['test.held3'],true);assert.ok(!state.flags['test.held8']);
  fly(3,false);
  assert.ok(held()>=banked&&held()<banked+.2,'leaving keeps what was read');
  fly(4.5,true);
  assert.equal(state.flags['test.held8'],true);
});

test('a ship lost from within breaks where she is, with nothing drawn toward her and finite numbers in the save',()=>{
  const effect={type:'scriptedStrike',group:'liner',kind:'internal',seconds:2};
  const event={id:'loss',after:1,trigger:{kind:'elapsed'},effects:[effect],beat:{focus:'liner',camera:'impact',seconds:8}};
  const def=node({enter:[liner],events:[event],music:'silent'});
  assert.ok(validateMissionDefinitions([def]));
  for(const bad of [{...effect,by:'liner'},{...effect,from:[0,0,0]},{type:'scriptedStrike',group:'liner',kind:'beam'}])
    assert.throws(()=>validateMissionDefinitions([node({enter:[liner,bad]})]));
  const {region,run,driver,p,sol}=rig(47,def),step=seconds=>{for(let i=0;i<seconds*30;i++)driver.step([[p,{}]]);};
  step(1.5);
  const [ship]=ships(region,run,'liner'),row=scriptedStrikeView(region,sol,p).scriptedStrikes[0];
  assert.equal(row.kind,'internal');assert.deepEqual(row.from,row.to);assert.deepEqual(row.to,[ship.x,ship.y,ship.z]);
  assert.ok(ship.hull>0&&!row.impact);
  assert.deepEqual(JSON.parse(JSON.stringify(run.scriptedStrikes)),run.scriptedStrikes);
  const hull=p.hull;
  step(2);
  assert.ok(ship.destroyed);
  step(4);
  assert.equal(p.hull,hull,'the scene harms nobody else');
  assert.ok(missionBeatsFor(region,p).some(beat=>beat.camera==='impact'));
});

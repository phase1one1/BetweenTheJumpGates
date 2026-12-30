import assert from 'node:assert/strict';
import test from 'node:test';
import {createRegion} from './regional.mjs';
import {addPilot} from './flight.mjs';
import {initializeMissionSystem,missionOrder} from './mission-system.mjs';
import {findMissionEntities} from './mission-scenarios.mjs';
import {validateMissionDefinitions} from './mission-graph.mjs';
import {createFlightDriver} from './mission-flight-driver.mjs';
import {trafficSnapshot} from './flight-traffic.mjs';
import {testBrief} from './test-brief.mjs';

// A great ship sent to a post in the Ventari belt: `turnIn`, spawn `roll`, and the belt's stones on its way.
const start=[1723,872,-3049],post=[-1852,2182,-1456],facing=[-.05,-.423,.905];
const mission=(order={},spawn={})=>({id:'giant-post',version:1,brief:testBrief,kind:'campaign',title:'Giant',contact:{name:'Captain',role:'Dispatcher',systemId:'epsilon',portId:'station'},premise:'A test.',stakes:'None.',requirements:{},start:'show',rewards:{credits:1},
  nodes:{show:{title:'Show',text:'Watch.',objective:{type:'wait',seconds:300},onSuccess:'success',onFailure:'failure',timeout:400,enter:[
    {type:'spawn',group:'giant',systemId:'kar_desh_belt',position:start,faces:post,roll:1.56,ships:[{hullId:'vorlon-planet-killer',name:'Giant',role:'set-piece',invulnerable:true}],hostile:false,...spawn},
    {type:'maneuver',group:'giant',destination:post,speed:95,within:1,facing,turnIn:900,blind:true,...order}]}}});
function fly(seconds,definition=mission()){
  const region=createRegion();region.missionOnline=new Set(['p']);
  const home=region.get('epsilon');addPilot(home,'p','P');const pilot=home.pilots.get('p');Object.assign(pilot,{legalId:'p',docked:true,portId:'station'});
  const state=initializeMissionSystem(region,[definition]);
  assert.ok(missionOrder(region,pilot,{action:'accept',missionId:definition.id,offerRevision:state.worldRevision},[definition]),state.notice);
  const run=state.runs[0],belt=region.get('kar_desh_belt');home.pilots.delete('p');belt.pilots.set('p',pilot);
  Object.assign(pilot,{docked:false,portId:null,x:6000,y:740,z:4800,vx:0,vy:0,vz:0,speed:0,hull:9e4,maxHull:9e4});
  const driver=createFlightDriver(region,[definition],[pilot]),track=[];
  while(driver.seconds<seconds){driver.step([]);const [ship]=findMissionEntities(region,run,'giant');if(ship)track.push({t:driver.seconds,x:ship.x,y:ship.y,z:ship.z,yaw:ship.yaw,pitch:ship.pitch,speed:ship.speed,rest:!!ship.missionAnchored});}
  return {track,belt,run,region};
}

test('with `turnIn` a great ship comes to rest on its post with its nose already where it should point, and turns evenly',()=>{
  const {track,belt}=fly(75),rest=track.findIndex(row=>row.rest);
  assert.ok(rest>0,'it arrives, whatever stones lie in its way');
  const end=track[rest];
  assert.ok(Math.hypot(end.x-post[0],end.y-post[1],end.z-post[2])<3);
  assert.ok(Math.abs(end.yaw-Math.atan2(facing[0],facing[2]))<.01&&Math.abs(end.pitch-Math.atan2(facing[1],Math.hypot(facing[0],facing[2])))<.01,'aimed on arrival: '+JSON.stringify(end));
  const turning=track.slice(1,rest).map((row,i)=>Math.abs(row.yaw-track[i].yaw)/(row.t-track[i].t)).filter(rate=>rate>.005);
  assert.ok(Math.max(...turning)<2.2*(turning.reduce((a,b)=>a+b,0)/turning.length),'no jerk in the turn');
  const row=trafficSnapshot(belt).find(item=>item.hullId==='vorlon-planet-killer');
  assert.equal(row.roll,1.56,'the client draws it banked');
});
test('the new fields are checked',()=>{
  assert.doesNotThrow(()=>validateMissionDefinitions([mission()]));
  assert.throws(()=>validateMissionDefinitions([mission({turnIn:50})]),/turnIn/);
  assert.throws(()=>validateMissionDefinitions([mission({facing:undefined})]),/turnIn/);
  assert.throws(()=>validateMissionDefinitions([mission({},{roll:9})]),/roll/);
});

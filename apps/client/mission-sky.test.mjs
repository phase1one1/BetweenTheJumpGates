import test from 'node:test';
import assert from 'node:assert/strict';
import {createMissionSky} from './mission-sky.js';
import {worldAxes,worldLooks} from './gas-giant.js';
import {missionSkies} from '../../packages/sim/mission-skies.mjs';
import {systemBodies} from '../../packages/sim/system-bodies.mjs';

const body=id=>({id,view:{mesh:{material:id+' own',position:{x:1,y:2,z:3},isDisposed:()=>false},atmosphereMesh:id==='earth'?{material:'air',isDisposed:()=>false}:null}});

test('every look a mission sky names can be drawn',()=>{
  for(const sky of Object.values(missionSkies))for(const look of Object.values(sky.bodies))assert.ok(worldLooks.includes(look),look);
});
test('a mission sky dresses the bodies once, gives each its own material back and frees what it made',()=>{
  const views=['earth','luna','mars'].map(body),made=[];
  const sky=createMissionSky({},{camera:{},key:{},bodyViews:()=>views,make:(scene,look)=>{const m={look,freed:0,dispose(){this.freed++;}};made.push(m);return m;},haze:()=>{const m={look:'haze',freed:0,dispose(){this.freed++;}};made.push(m);return m;}});
  sky.set('io','sol');sky.set('io','sol');
  assert.deepEqual(made.map(m=>m.look),['jupiter','haze','io','europa']);
  assert.equal(views[0].view.mesh.material,made[0]);assert.equal(views[0].view.atmosphereMesh.material,made[1]);
  sky.set(null,'sol');
  assert.deepEqual(views.map(v=>v.view.mesh.material),['earth own','luna own','mars own']);
  assert.equal(views[0].view.atmosphereMesh.material,'air');
  assert.ok(made.every(m=>m.freed===1));
  sky.set('io','sol');views[1].view.mesh.isDisposed=()=>true;sky.set(null,'epsilon');
  assert.equal(made.length,8);assert.ok(made.every(m=>m.freed===1),'a jump away frees them too');
});
test('the face of a world is turned to the place the scene stands',()=>{
  const at=systemBodies('sol')[0],{axis,face,side}=worldAxes(at);
  for(const v of [axis,face,side])assert.ok(Math.abs(v.length()-1)<1e-6);
  const near=Math.hypot(at.x,at.y,at.z),toward=-(face.x*at.x+face.y*at.y+face.z*at.z)/near;
  assert.ok(toward>.98);assert.ok(Math.abs(axis.x*face.x+axis.y*face.y+axis.z*face.z)<1e-6);assert.ok(axis.y>.8);
});

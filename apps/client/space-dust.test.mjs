import test from 'node:test';
import assert from 'node:assert/strict';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {FreeCamera} from '@babylonjs/core/Cameras/freeCamera.js';
import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {createSpaceDust} from './space-dust.js';
import {DUST_FAR,dustHidden,gritPresence,speedStrength,wrapOffset} from './space-dust-model.mjs';

const flying={quality:'high',reduced:false,ownShip:true,docked:false,jumping:false,recovering:0,hyper:false,cinematic:false};

test('dust is invisible when stopped, faint at cruise and full at full burn',()=>{
  assert.equal(speedStrength(0),0);assert.equal(speedStrength(30),0);
  assert.ok(speedStrength(130)>0 && speedStrength(130)<speedStrength(200));
  assert.equal(speedStrength(400),1);
  assert.equal(speedStrength(5000),0,'a rebase is not flight');assert.equal(speedStrength(NaN),0);
});

test('dust shows only in the pilot’s own High quality flight in real space',()=>{
  assert.equal(dustHidden(flying),false);
  for(const change of [{quality:'medium'},{quality:'low'},{reduced:true},{ownShip:false},{docked:true},{jumping:true},{recovering:3},{hyper:true},{cinematic:true}])
    assert.equal(dustHidden({...flying,...change}),true,JSON.stringify(change));
});

test('the wrap offset stays inside the box far from the origin, and grit needs a close surface',()=>{
  for(const x of [-1e6-.5,-1,0,1,987654.25]){const o=wrapOffset(x,DUST_FAR.box);assert.ok(o>=0 && o<DUST_FAR.box);}
  assert.equal(gritPresence(5),1);assert.equal(gritPresence(Infinity),0);
});

test('one mesh appears at speed, hides on stopping or docking and disposes its resources',()=>{
  const engine=new NullEngine(),scene=new Scene(engine),camera=new FreeCamera('c',Vector3.Zero(),scene);
  const before={meshes:scene.meshes.length,materials:scene.materials.length};
  const dust=createSpaceDust(scene);
  assert.equal(scene.meshes.length,before.meshes+1);
  const world={systemId:'riftwatch',sites:[],traffic:[],targets:[]};
  const view=speed=>({...flying,camera,world,sun:new Color3(1,1,1),pose:{x:0,y:0,z:0,vx:0,vy:0,vz:speed},rocks:()=>[],planets:()=>[]});
  const run=v=>{for(let i=0;i<60;i++)dust.frame(1/60,v);};
  run(view(0));assert.equal(dust.mesh.isEnabled(),false);
  run(view(300));assert.equal(dust.mesh.isEnabled(),true);assert.ok(dust.strength>.8);
  run({...view(300),docked:true});assert.equal(dust.mesh.isEnabled(),false);
  dust.frame(1/60,view(300));assert.ok(dust.strength<.2,'fades back in, no burst');
  dust.dispose();
  assert.equal(scene.meshes.length,before.meshes);assert.equal(scene.materials.length,before.materials);
  scene.dispose();engine.dispose();
});

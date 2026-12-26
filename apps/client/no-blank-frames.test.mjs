// What is on screen must not vanish for a frame when a shader changes: the sky at a refraction swap, hulls when a gate light goes out.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as B from '@babylonjs/core/Legacy/legacy.js';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {createFlightStarfield} from './flight-starfield.js';
import {switchLight} from './light-switch.js';

function space(t){
  const engine=new NullEngine(),scene=new B.Scene(engine);
  scene.activeCamera=new B.FreeCamera('eye',new B.Vector3(0,0,-30),scene);
  t.after(()=>{scene.dispose();engine.dispose();});
  return scene;
}
const frame={view:new B.Vector2(1,1),axes:new Float32Array(32),wakes:new Float32Array(32),bounds:new B.Vector4()};

test('the plain sky keeps its compiled program while the refracted one draws',t=>{
  const scene=space(t),stars=createFlightStarfield(B,scene);
  scene.render();
  const plain=stars.material,program=plain.getEffect();
  assert.ok(program,'owned by the material, not by the mesh');
  stars.setDriveRefraction(frame);
  assert.notEqual(stars.material,plain);
  scene.render();
  stars.setDriveRefraction(null);
  assert.equal(stars.material,plain);
  assert.equal(plain.getEffect(),program,'the same program, with nothing to compile');
  assert.ok(plain.isReady(stars));
});

test('a light switched off is not treated as a light destroyed',t=>{
  const scene=space(t),hull=B.MeshBuilder.CreateBox('hull',{size:4},scene);
  hull.material=new B.StandardMaterial('plate',scene);
  const plain=B.MeshBuilder.CreateBox('plume',{size:4},scene);
  plain.material=new B.ShaderMaterial('plume',scene,{vertexSource:'void main(){}',fragmentSource:'void main(){}'},{attributes:['position'],uniforms:[],defines:['#define FIXED 1']});
  const lamp=new B.PointLight('gate',B.Vector3.Zero(),scene),other=new B.PointLight('other',B.Vector3.Zero(),scene);
  scene.render();
  const defines=hull.subMeshes[0].materialDefines;
  switchLight(lamp,false);
  assert.ok(!hull.lightSources.includes(lamp) && hull.lightSources.includes(other));
  assert.ok(defines.isDirty,'the shader without it is still asked for');
  assert.equal(defines._areLightsDisposed,false,'and the hull may keep its old shader until then');
  switchLight(lamp,true);
  assert.ok(hull.lightSources.includes(lamp));
  scene.render();
  other.dispose();
  switchLight(lamp,false);
  assert.equal(defines._areLightsDisposed,true,'a light that is really gone still counts');
});

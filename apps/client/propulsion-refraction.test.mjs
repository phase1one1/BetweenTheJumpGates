import test from 'node:test';
import assert from 'node:assert/strict';
import {FreeCamera} from '@babylonjs/core/Cameras/freeCamera.js';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData.js';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {Scene} from '@babylonjs/core/scene.js';
import {createFlightStarfield} from './flight-starfield.js';
import {createDriveRefraction} from './propulsion-refraction.js';
import {createShipEffects} from './ship-effects.js';
import {DRIVE,FULL} from './propulsion-detail.mjs';

function flight(t){
  const engine=new NullEngine(),scene=new Scene(engine);
  const camera=new FreeCamera('flight',new Vector3(0,4,-36),scene);
  camera.minZ=4;
  t.after(()=>{scene.dispose();engine.dispose();});
  return {scene,camera};
}

test('real drive fields follow the nozzles, animate with thrust and survive a boosted plume reaching the chase eye',t=>{
  const {scene,camera}=flight(t);
  const root=new TransformNode('pilot',scene);
  let frame,quality='high';
  const refraction=createDriveRefraction({setDriveRefraction:value=>{frame=value;}});
  const drive=createShipEffects(scene,{refraction,quality:()=>quality})(root,'meridian');
  function draw(thrust,{boost=false,reduced=false,detail=FULL,powered=true,visible=true}={}){
    refraction.begin(quality,camera.position);
    drive(thrust,1,undefined,0,undefined,boost,detail,powered);
    refraction.end(camera,visible,reduced);
    return frame?.view.y??0;
  }
  assert.equal(draw(0),0);
  assert.equal(draw(1),2);
  assert.ok(frame.axes[0]<0 && frame.axes[4]>0,'refraction begins at the separate nozzles');
  assert.ok(frame.wakes[0]>frame.wakes[1] && frame.wakes[2]>0,'the radius narrows downstream');
  const phase=frame.wakes[3];
  assert.equal(draw(1,{boost:true}),2);
  assert.notEqual(frame.wakes[3],phase);
  assert.ok(frame.axes.slice(0,8).every(Number.isFinite));
  assert.equal(draw(1,{boost:true,reduced:true}),2);
  const frozen=frame.wakes[3];
  draw(1,{boost:true,reduced:true});
  assert.equal(frame.wakes[3],frozen);
  assert.equal(draw(1,{visible:false}),0);
  assert.equal(draw(1,{detail:DRIVE}),0);
  assert.equal(draw(1,{powered:false}),0);
  root.gateCut=[1,0,0,0];
  assert.equal(draw(1),0);
  root.gateCut=null;
  quality='medium';
  assert.equal(draw(1),0);
  quality='low';
  assert.equal(draw(1),0);
});

test('refraction is capped in a fleet and shares the existing sky pass with the cloak',t=>{
  const {scene,camera}=flight(t);
  const stars=createFlightStarfield({Mesh,VertexData,Color3},scene);
  stars.setDetail(true);
  const [belt]=stars.getChildMeshes(),plain=stars.material,planeBelt=belt.material;
  const skyTexture=planeBelt.getActiveTextures()[0],textureCount=scene.textures.length;
  const refraction=createDriveRefraction(stars);
  const mount=createShipEffects(scene,{refraction});
  const drives=Array.from({length:9},(_,i)=>{
    const root=new TransformNode('Meridian '+i,scene);
    root.position.set(i*3,0,i*4);
    return mount(root,'meridian');
  });
  const draw=()=>{
    refraction.begin('high',camera.position);
    for(const drive of drives)drive(1,1);
    refraction.end(camera,true);
  };
  stars.setCloakLens(0,0,.2,.2,1,2);
  const warpedStars=stars.material,warpedBelt=belt.material;
  assert.notEqual(warpedStars,plain);
  assert.notEqual(warpedBelt,planeBelt);
  draw();
  assert.equal(refraction.active,4);
  stars.setCloakLens(0,0,1,1,0,0);
  assert.equal(stars.material,warpedStars);
  assert.equal(belt.material,warpedBelt);
  assert.equal(warpedBelt.getActiveTextures()[0],skyTexture);
  assert.equal(scene.textures.length,textureCount);
  refraction.dispose();
  assert.equal(refraction.active,0);
  assert.equal(stars.material,plain);
  assert.equal(belt.material,planeBelt);
});

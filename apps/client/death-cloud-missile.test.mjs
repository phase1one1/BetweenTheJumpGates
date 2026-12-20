import test from 'node:test';
import assert from 'node:assert/strict';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {FreeCamera} from '@babylonjs/core/Cameras/freeCamera.js';
import {Matrix,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {Scene} from '@babylonjs/core/scene.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData.js';
import '@babylonjs/core/Meshes/thinInstanceMesh.js';
import {createDeathCloudMissiles,missileScale} from './death-cloud-missile.js';

test('missile size reads in a wide shot and shrinks smoothly for the interception',()=>{
  const wide=.075,close=.85;
  assert.ok(missileScale(0,wide)*wide>=30 && missileScale(0,wide)*wide<=45);
  assert.ok(missileScale(1,close)*close<missileScale(0,wide)*wide);
  assert.ok(missileScale(.5,wide)<missileScale(.3,wide));
  assert.ok(missileScale(.5,wide)>missileScale(.8,wide));
  assert.ok(Number.isFinite(missileScale(0,0)));
});

test('the faceted missile tapers to two points and follows the flight vector',t=>{
  const engine=new NullEngine(),scene=new Scene(engine);
  const view=createDeathCloudMissiles({Vector3,Mesh,VertexData},scene);
  const camera=new FreeCamera('flight view',Vector3.Zero(),scene);
  camera.setTarget(Vector3.Forward());
  t.after(()=>{view.dispose();scene.dispose();engine.dispose();});
  const projectile=view.make(),positions=projectile.getVerticesData('position');
  for(let i=0;i<positions.length;i+=3){
    if(Math.abs(positions[i+2])<.49)continue;
    assert.equal(positions[i],0);
    assert.equal(positions[i+1],0);
  }
  const from=new Vector3(-700,40,7500),travel=new Vector3(2500,-200,100);
  view.pose(projectile,from,travel,.3);
  projectile.computeWorldMatrix(true);
  assert.ok(Vector3.Distance(projectile.position,from.add(travel.scale(.3)))<1e-6);
  assert.ok(Vector3.Dot(projectile.getDirection(Vector3.Forward()).normalize(),travel.normalize())>.999);
  assert.equal(projectile.isPickable,false);
  assert.equal(projectile.hasVertexAlpha,false);
});

test('the launch swarm keeps its thin instance transforms when it receives the same alloy',t=>{
  const engine=new NullEngine(),scene=new Scene(engine);
  const view=createDeathCloudMissiles({Vector3,Mesh,VertexData},scene);
  t.after(()=>{view.dispose();scene.dispose();engine.dispose();});
  const projectile=view.make(),swarm=view.make();
  const travel=Matrix.Translation(90,30,150);
  const buffer=new Float32Array(travel.asArray());
  swarm.thinInstanceSetBuffer('matrix',buffer,16,false);
  view.styleSwarm(swarm);
  assert.equal(swarm.material,projectile.material);
  assert.equal(swarm.thinInstanceCount,1);
  assert.ok(swarm.thinInstanceGetWorldMatrices()[0].equals(travel));
  assert.ok(swarm.getBoundingInfo().boundingBox.extendSize.z>projectile.getBoundingInfo().boundingBox.extendSize.z);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {FreeCamera} from '@babylonjs/core/Cameras/freeCamera.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder.js';
import '@babylonjs/core/Meshes/instancedMesh.js';
import {leanMeshWalk} from './still-world.js';

// Ships are drawn as copies (instances) of a hidden original. Leaving the original out of the walk must change nothing on screen.
function drawn(lean) {
  const engine=new NullEngine(),scene=new Scene(engine),log=[];
  new FreeCamera('flight',Vector3.Zero(),scene);
  if(lean)leanMeshWalk(scene);
  const original=MeshBuilder.CreateBox('original',{},scene),a=original.createInstance('a'),b=original.createInstance('b');
  original.position.z=10;a.position.set(1,0,10);b.position.set(-1,0,10);
  const step=(...changes)=>{
    for(const [mesh,on] of changes)mesh.setEnabled(on);
    scene.render();
    const batch=original._getInstancesRenderList(0),active=scene.getActiveMeshes();
    log.push([active.data.slice(0,active.length).map(mesh=>mesh.name).sort(),!!batch.renderSelf[0],(batch.visibleInstances[0]??[]).map(mesh=>mesh.name).sort()]);
  };
  step();step([original,false]);step();step([a,false]);step([b,false]);step([b,true]);step([original,true]);step([b,false],[original,false]);step([a,true]);
  scene.dispose();engine.dispose();
  return log;
}
test('copies of a switched-off original are drawn the same with the short mesh list',()=>{
  const plain=drawn(false);
  assert.deepEqual(plain[1],[['a','b'],false,['a','b']]);
  assert.deepEqual(drawn(true),plain);
});

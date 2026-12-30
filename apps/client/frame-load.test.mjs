import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {FreeCamera} from '@babylonjs/core/Cameras/freeCamera.js';
import {Matrix,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData.js';
import {holdStill,leanMeshWalk} from './still-world.js';
import {createVortexLens,vortexLens} from './vortex-lens.mjs';

function stage(t){
  const engine=new NullEngine(),scene=new Scene(engine);
  const camera=new FreeCamera('flight',Vector3.Zero(),scene);
  t.after(()=>{scene.dispose();engine.dispose();});
  return {engine,scene,camera};
}

test('a held part goes with its root when the root is moved or turned',t=>{
  const {scene}=stage(t);
  const root=new TransformNode('gate',scene),part=MeshBuilder.CreateBox('frame',{},scene);
  part.parent=root;part.position.x=10;
  const still=holdStill(root,[part]);
  const at=()=>{still.sync();part.computeWorldMatrix();return part.getAbsolutePosition();};
  assert.ok(part.isWorldMatrixFrozen);
  assert.equal(at().x,10);
  root.position.set(100,5,0);
  assert.deepEqual([at().x,at().y],[110,5]);
  root.rotation.y=Math.PI/2;
  assert.ok(Math.abs(at().z+10)<1e-6 && Math.abs(at().x-100)<1e-6);
  assert.ok(part.isWorldMatrixFrozen);
});

test('switched-off and far-hidden meshes are left out of the frame walk and return when shown',t=>{
  const {scene,camera}=stage(t);
  leanMeshWalk(scene);
  const root=new TransformNode('template',scene),hull=MeshBuilder.CreateBox('hull',{},scene),far=MeshBuilder.CreateBox('far',{},scene),shown=MeshBuilder.CreateBox('shown',{},scene);
  hull.parent=root;for(const mesh of [hull,far,shown])mesh.position.z=10;
  root.setEnabled(false);far.layerMask=0;
  const walked=()=>{const list=scene.getActiveMeshCandidates();return list.data.slice(0,list.length).map(mesh=>mesh.name).sort();};
  assert.deepEqual(walked(),['shown']);
  scene.render();
  assert.deepEqual(scene.getActiveMeshes().data.slice(0,scene.getActiveMeshes().length).map(mesh=>mesh.name),['shown']);
  root.setEnabled(true);far.layerMask=0x0FFFFFFF;
  assert.deepEqual(walked(),['far','hull','shown']);
  shown.dispose();
  assert.deepEqual(walked(),['far','hull']);
  assert.equal(scene.getActiveMeshCandidates().data.length,2);
});

const mouth=(x,z,radius=100,open=1)=>({x,y:0,z,radius,open});
function view(camera){camera.computeWorldMatrix(true);camera.maxZ=100000;return [camera.getViewMatrix(true).m,camera.getProjectionMatrix(true).m,camera.minZ];}

test('the star lens takes the mouth that looks largest, grows as it opens and leaves ones behind the camera alone',t=>{
  const {scene,camera}=stage(t);scene.activeCamera=camera;
  const [v,p,near]=view(camera);
  const pick=mouths=>vortexLens(mouths,v,p,near,{});
  assert.equal(pick([mouth(0,-1000)]),null);
  assert.equal(pick([mouth(0,1000,100,0)]),null);
  assert.ok(pick([mouth(-300,4000),mouth(300,1000)]).x>0);
  const small=pick([mouth(0,1000,100,.2)]),full=pick([mouth(0,1000,100,1)]);
  assert.ok(full.strength>small.strength && full.strength<1);
});

test('a cloaked ship keeps the sky; the vortex lens takes it when free and clears it when the mouth closes',t=>{
  const {scene,camera}=stage(t);scene.activeCamera=camera;view(camera);
  const calls=[],lens=createVortexLens({setCloakLens:(...args)=>calls.push(args)});
  const frame=extra=>lens.frame({mouths:[mouth(0,1000)],camera,seconds:1,off:false,cloaked:false,...extra});
  frame({cloaked:true});
  assert.equal(calls.length,0);
  frame();
  assert.ok(calls.at(-1)[4]>0);
  frame({mouths:[]});
  assert.equal(calls.at(-1)[4],0);
  frame({mouths:[]});
  assert.equal(calls.length,2);
  frame();frame({off:true});
  assert.equal(calls.at(-1)[4],0);
});

test('the render loop reads the HUD contacts once a frame',()=>{
  const source=readFileSync(new URL('./scene.js',import.meta.url),'utf8');
  const loop=source.slice(source.indexOf('engine.runRenderLoop(() => {\n    diag'.replace('\n',source.includes('\r\n')?'\r\n':'\n')),source.indexOf('const sceneApi='));
  assert.ok(loop.length>1000);
  assert.equal(loop.match(/readRadarContacts/g).length,1);
});

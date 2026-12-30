// The wall of debris (debris-front-view.js) without a renderer: built before it moves, cheap, and gone when the mission is.
import test from 'node:test';
import assert from 'node:assert/strict';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {FreeCamera} from '@babylonjs/core/Cameras/freeCamera.js';
import {Matrix,Quaternion,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder.js';
import {DynamicTexture} from '@babylonjs/core/Materials/Textures/dynamicTexture.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
import {blankCanvases} from './blank-canvas-support.mjs';
import {createDebrisFrontView} from './debris-front-view.js';

const B={NullEngine,Scene,FreeCamera,Matrix,Quaternion,Vector3,Color3,TransformNode,Mesh,MeshBuilder,StandardMaterial,DynamicTexture};
const row=(extra={})=>({id:'run:home',from:[100,0,0],dir:[0,0,1],radius:900,speed:60,gone:0,long:5000,...extra});
test('the debris front is built while it stands still, moves without building anything, and leaves nothing behind',t=>{
  const engine=new B.NullEngine();blankCanvases(t,engine);
  const scene=new B.Scene(engine);scene.activeCamera=new B.FreeCamera('eye',new B.Vector3(0,0,-9000),scene);
  t.after(()=>engine.dispose());
  const count=()=>({meshes:scene.meshes.length,materials:scene.materials.length,nodes:scene.transformNodes.length,textures:scene.textures.length});
  const empty=count(),view=createDebrisFrontView(B,scene);
  assert.equal(view.active(),false);assert.deepEqual(count(),empty,'nothing before the first row');
  view.sync(row(),0);view.frame(0,false);
  const root=scene.transformNodes.find(node=>node.name==='debris front'),built=count();
  assert.equal(root.isEnabled(),false,'not seen before it starts');
  assert.ok(built.meshes-empty.meshes<=34,'rocks are instances of a few meshes');
  view.sync(row({gone:300}),10);view.frame(10,false);
  assert.equal(root.isEnabled(),true);assert.equal(root.position.z,300);
  view.frame(10.1,true);
  assert.ok(root.position.z>300&&root.position.z<310,'it glides between two snapshots');
  view.frame(60,true);assert.ok(root.position.z<330,'and stands when no snapshot comes');
  assert.deepEqual(count(),built);
  view.sync(null,61);view.frame(61,false);
  const stands=root.position.z;assert.equal(view.active(),true,'the wall does not vanish with the step');
  view.sync(null,80);view.frame(80,false);assert.equal(root.position.z,stands,'it stands where it was');
  assert.ok(scene.meshes.filter(mesh=>mesh.material?.name==='debris dust').every(mesh=>mesh.visibility===0),'its dust has settled');
  view.sync(null,200);assert.equal(view.active(),false);assert.deepEqual(count(),empty);
  view.sync(row({gone:9}),201,'here');view.sync(null,202,'there');assert.deepEqual(count(),empty,'another system has none of it');
  view.sync(row({id:'run:again'}),62);view.sync(row({id:'run:third'}),63);assert.deepEqual(count(),built,'another step replaces it');
  view.dispose();assert.deepEqual(count(),empty);
});
test('all of the wall lies behind its front, whichever way it goes, and it is as thick at its edge as in its middle',t=>{
  const engine=new B.NullEngine();blankCanvases(t,engine);
  const scene=new B.Scene(engine);scene.activeCamera=new B.FreeCamera('eye',new B.Vector3(0,0,-9000),scene);
  t.after(()=>engine.dispose());
  for(const dir of [[.6373,.2151,-.74],[-1,0,0],[0,1,0]]){
    const view=createDebrisFrontView(B,scene),from=[962,-1062,8390],radius=6500;
    view.sync(row({from,dir,radius,gone:2000}),0);view.frame(0,true);
    const spots=scene.meshes.filter(mesh=>mesh.hasThinInstances).flatMap(mesh=>{const world=mesh.computeWorldMatrix(true);return mesh.thinInstanceGetWorldMatrices().map(m=>B.Vector3.TransformCoordinates(m.getTranslation(),world));});
    const along=spots.map(p=>[p.x,p.y,p.z].reduce((sum,n,i)=>sum+(n-from[i])*dir[i],0)),beside=spots.map((p,i)=>Math.sqrt(Math.max(0,[p.x,p.y,p.z].reduce((sum,n,k)=>sum+(n-from[k])**2,0)-along[i]**2)));
    assert.ok(along.every(n=>n<=2001),'nothing ahead of the front');assert.ok(along.filter(n=>n>1200).length>spots.length*.3,'much of it close behind');
    for(const puff of scene.meshes.filter(mesh=>mesh.material?.name==='debris dust'))assert.ok([puff.position.x,puff.position.y,puff.position.z].reduce((sum,n,i)=>sum+(n-from[i])*dir[i],0)<2000,'the dust too');
    assert.ok(beside.every(n=>n<=radius+1));assert.ok(beside.filter(n=>n>radius*.7).length>spots.length*.4,'a pilot at the edge meets it too');
    view.dispose();
  }
});

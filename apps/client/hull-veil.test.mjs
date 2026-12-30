import assert from 'node:assert/strict';
import test from 'node:test';
import * as Babylon from '@babylonjs/core';
import {createHullVeil} from './hull-veil.js';

function stage(t){
  const engine=new Babylon.NullEngine(),scene=new Babylon.Scene(engine);t.after(()=>{scene.dispose();engine.dispose();});
  scene.activeCamera=new Babylon.FreeCamera('eye',Babylon.Vector3.Zero(),scene);
  const key=new Babylon.DirectionalLight('sun',new Babylon.Vector3(0,0,-1),scene),veil=createHullVeil(scene);
  const hull=instanced=>{
    const root=new Babylon.TransformNode('great',scene);root.metadata={hullId:'vorlon-planet-killer'};
    const box=Babylon.MeshBuilder.CreateBox('body',{size:900},scene),part=instanced?box.createInstance('copy'):box;
    if(instanced)box.setEnabled(false);
    part.parent=root;part.position.x=70;return root;
  };
  const frame=(root,more={})=>veil.frame(root,{eye:Babylon.Vector3.Zero(),key,seconds:1,...more});
  return {scene,veil,hull,frame};
}
test('the light lies on a hull only while there is light, on instances as on plain meshes, and goes with it',t=>{
  for(const instanced of [false,true]){
    const s=stage(t),root=s.hull(instanced);
    s.frame(root);assert.equal(s.veil.stats().shown,0);
    s.frame(root,{rim:.8});assert.equal(s.veil.stats().shown,1);
    const mesh=s.scene.meshes.find(item=>/^light over/.test(item.name));
    assert.equal(mesh.position.x,70);assert.equal(mesh.material.name,'light over a great hull');
    s.frame(root,{charge:.5,flow:.4});assert.equal(s.veil.stats().shown,1);
    s.frame(root);assert.equal(s.veil.stats().shown,0);
    root.dispose();s.frame(null);assert.equal(s.veil.stats().meshes,0);
    s.veil.dispose();assert.ok(!s.scene.materials.some(item=>/great hull/.test(item.name)));
  }
});

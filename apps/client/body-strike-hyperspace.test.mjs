import assert from 'node:assert/strict';
import test from 'node:test';
import * as Babylon from '@babylonjs/core';
import '@babylonjs/core/Meshes/thinInstanceMesh.js';
import {createBodyStrikeView} from './body-strike-view.js';

// Dynamic textures need a browser canvas, but their pixels are immaterial to
// the visibility transition exercised here.
class TestTexture {
  getContext(){return {createRadialGradient:()=>({addColorStop(){}}),fillRect(){},
    createImageData:(width,height)=>({data:new Uint8ClampedArray(width*height*4)}),putImageData(){}};}
  update(){}
  dispose(){}
}

test('planet strike debris clears throughout hyperspace and returns in realspace',()=>{
  const engine=new Babylon.NullEngine(),scene=new Babylon.Scene(engine);
  const planet=new Babylon.Mesh('planet',scene),atmosphere=new Babylon.Mesh('atmosphere',scene);
  const view=createBodyStrikeView({...Babylon,DynamicTexture:TestTexture},scene,{
    planet,atmosphere,body:{x:0,y:0,z:0,radius:3800},sunDirection:()=>new Babylon.Vector3(1,0,0)
  });
  const shattered={bodyShattered:{name:'Ventari'}};
  const debris=()=>scene.meshes.filter(mesh=>mesh.name.startsWith('Belt asteroid profile') && mesh.isEnabled());
  try {
    view.sync(shattered,0);assert.ok(debris().length>0);assert.equal(planet.isVisible,false);
    for(const space of [{hyper:{flown:true}},{hyper:{combat:{active:true}}},{combatSpace:true}]) {
      view.sync({...shattered,...space},1);
      view.frame(3);assert.equal(debris().length,0);
    }
    view.sync(shattered,4);assert.ok(debris().length>0);assert.equal(planet.isVisible,false);
    view.sync({},5);assert.equal(debris().length,0);assert.equal(planet.isVisible,true);
  } finally {view.dispose();scene.dispose();engine.dispose();}
});

// The shroud look on a hull whose class shares GPU instances (hull-templates.js): an instance ignores a material of its own, so the masked ship
// once looked exactly like the others.
import test from 'node:test';
import assert from 'node:assert/strict';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {createVorlonTransport} from './vorlon-ships.js';
import {createHullTemplates} from './hull-templates.js';
import {createShroudView} from './shroud-look.js';

test('a masked ship is drawn in the shroud material while its sister ship is not, and it is whole again once it is unmasked',t=>{
  const engine=new NullEngine(),scene=new Scene(engine);engine.getCaps().instancedArrays=true;t.after(()=>engine.dispose());
  engine.createCanvas=(width,height)=>({width,height,getContext:()=>({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){}})});
  // The dark ship's own builder needs the bundler, so a real hull that loads here stands in: what matters is the sharing.
  const templates=createHullTemplates(scene,(scene,id,name)=>createVorlonTransport(scene,name)),ships={masked:templates.fleetHull('dark-ship','masked'),plain:templates.fleetHull('dark-ship','plain')};
  const drawn=root=>root.getChildMeshes().filter(mesh=>mesh.isEnabled()&&mesh.isVisible&&mesh.getTotalVertices()>0),before=drawn(ships.masked).map(mesh=>mesh.material.name);
  assert.ok(drawn(ships.masked).some(mesh=>mesh.isAnInstance),'the ships of this class share instances');
  const view=createShroudView(scene,{modelFor:id=>ships[id]}),state=shrouded=>({traffic:[{id:'masked',...(shrouded&&{shrouded:1})},{id:'plain'}]});
  const looks=()=>[...new Set(drawn(ships.masked).map(mesh=>mesh.material.name))];
  for(const seconds of [1,1.1]){view.sync(state(true),seconds);assert.ok(drawn(ships.masked).length>0);assert.deepEqual(looks(),['shroud look']);}
  assert.deepEqual(drawn(ships.plain).map(mesh=>mesh.material.name),before,'only the masked one');
  const meshes=scene.meshes.length;
  view.sync(state(false),2);assert.deepEqual(drawn(ships.masked).map(mesh=>mesh.material.name),before);assert.ok(scene.meshes.length<meshes,'its own parts are gone');
  view.sync(state(true),3);assert.equal(scene.meshes.length,meshes,'masked again');
  ships.masked.dispose(false,false);view.sync({traffic:[]},4);view.dispose();
  assert.equal(scene.materials.some(material=>material.name==='shroud look'),false);
});

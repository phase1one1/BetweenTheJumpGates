import test from 'node:test';
import assert from 'node:assert/strict';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {CreateBox} from '@babylonjs/core/Meshes/Builders/boxBuilder.js';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
import {registerTransitHull,clipTransitHull} from './gate-crossing.js';
import {copyStaticMesh} from './hull-templates.js';
import {vortexPlane} from './transit-plane.mjs';

test('shared hulls preserve the cut while crossing opposite mouths and reset immediately on low or exit',t=>{
  const engine=new NullEngine(),scene=new Scene(engine);
  t.after(()=>engine.dispose());
  scene.metadata={transitLighting:true,gatePalette:'blue'};
  const source=CreateBox('plating',{},scene);
  source.material=new StandardMaterial('paint',scene);
  engine.getCaps().instancedArrays=true;
  const spawn=name=>{
    const root=new TransformNode(name,scene);
    const copy=copyStaticMesh(source,root,name);
    registerTransitHull(root);
    const read=()=>{
      const data=new Float32Array(4);copy.instancedBuffers.hullCut.toArray(data,0);return [...data];
    };
    return {root,read};
  };
  const a=spawn('inbound'),b=spawn('outbound');
  const gate={x:20,y:5,z:6,yaw:1.2};
  clipTransitHull(a.root,'arriving',gate);
  b.root.vortexCut=vortexPlane({...gate,kind:'depart'},-.7,.4);
  b.root.vortexPalette='orange';
  const verify=(read,cut,scale)=>assert.deepEqual(read(),cut.map(v=>Math.fround(v*scale)));
  verify(a.read,a.root.gateCut,2);
  verify(b.read,b.root.vortexCut,.5);
  scene.metadata.transitLighting=false;
  verify(a.read,a.root.gateCut,1);
  verify(b.read,b.root.vortexCut,1);
  scene.metadata.transitLighting=true;
  b.root.vortexCut=null;
  clipTransitHull(a.root,null,gate);
  assert.deepEqual(a.read(),[0,0,0,0]);
  assert.deepEqual(b.read(),[0,0,0,0]);
});

test('a non-instanced panel follows the gate palette on every bind',t=>{
  const engine=new NullEngine(),scene=new Scene(engine);
  t.after(()=>engine.dispose());
  scene.metadata={transitLighting:true,gatePalette:'orange'};
  const root=new TransformNode('ship',scene),mesh=CreateBox('skin',{},scene);
  mesh.material=new StandardMaterial('paint',scene);mesh.parent=root;
  registerTransitHull(root);
  clipTransitHull(root,'departing',{x:20,y:5,z:6,yaw:1.2});
  const plugin=mesh.material.pluginManager.getPlugin('Hyperspace crossing');
  for(const [palette,scale] of [['orange',.5],['blue',2]]){
    scene.metadata.gatePalette=palette;
    let uniform;
    plugin.hardBindForSubMesh(null,scene,engine,{getMesh:()=>mesh,effect:{setFloat4:(_, ...values)=>{uniform=values;}}});
    assert.deepEqual(uniform,root.gateCut.map(v=>v*scale));
  }
});

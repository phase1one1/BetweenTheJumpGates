import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
import {lightFragment} from '@babylonjs/core/Shaders/ShadersInclude/lightFragment.js';
import {createFlyoverShadow} from './flyover-shadow.js';
import {systemStar} from '../../packages/sim/system-bodies.mjs';

function setup(){
  const key={direction:Vector3.FromArray(systemStar('epsilon').direction).normalize().negate()};
  const pilot={position:new Vector3(30,50,-300)};
  const row={id:'a',hullId:'omega'};
  const root={position:pilot.position.subtract(key.direction.scale(200)),rotation:Vector3.Zero(),isEnabled:()=>true};
  const view=createFlyoverShadow();
  const frame=(p=pilot)=>view.frame(p,[row],new Map([[row.id,root]]),key,{stats:()=>({exposure:.45})});
  return {frame,state:view.state,root,row,pilot,key};
}
test('projected capital spine follows sunlight and only shades the local hull on a close pass',()=>{
  const {frame,state,root,pilot,key}=setup();
  frame();
  assert.ok(state.radius>0 && state.feather>0 && state.feather<state.radius);
  assert.ok(Math.abs(Vector3.Dot(state.axis,key.direction))<1e-4);
  assert.equal(state.exposure,.45);
  root.position.addInPlace(new Vector3(200,0,0));frame();assert.equal(state.radius,0);
  root.position.copyFrom(pilot.position).addInPlace(key.direction.scale(200));frame();assert.equal(state.radius,0);
});
test('hidden, clipped, destroyed and non-capital craft cannot give away their positions',()=>{
  const {frame,state,root,row}=setup();
  frame();assert.ok(state.radius>0);
  frame(null);assert.equal(state.radius,0);
  for(const [object,k,v] of [[root,'metadata',{farHidden:true}],[root,'gateCut',[1,0,1,1]],[root,'vortexCut',[0,0,1,1]],[row,'shrouded',true],[row,'destroyed',true],[row,'hullId','starfury']]){
    const old=object[k];object[k]=v;frame();assert.equal(state.radius,0,k);object[k]=old;
  }
});
test('only the pilot receives the effect, even when a second ship shares the same material',t=>{
  const engine=new NullEngine(),scene=new Scene(engine);
  t.after(()=>engine.dispose());
  const pilot=new TransformNode('pilot',scene),body=MeshBuilder.CreateBox('hull',{},scene);
  body.parent=pilot;body.material=new StandardMaterial('paint',scene);
  const distant=body.clone('friend',new TransformNode('wing',scene));
  createFlyoverShadow().attach(pilot);
  const plugin=body.material.pluginManager.getPlugin('Local flyover'),defs={};
  plugin.prepareDefines(defs,scene,body);assert.equal(defs.FLYOVER,true);
  plugin.prepareDefines(defs,scene,distant);assert.equal(defs.FLYOVER,false);
  const hook=Object.keys(plugin.getCustomCode('fragment')).find(k=>k.startsWith('!'));
  assert.ok(new RegExp(hook.slice(1)).test(lightFragment.shader.replaceAll('{X}','0')));
  assert.ok(!new RegExp(hook.slice(1)).test(lightFragment.shader.replaceAll('{X}','1')));
});

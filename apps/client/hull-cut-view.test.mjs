import test from 'node:test';
import assert from 'node:assert/strict';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {Matrix,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder.js';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
import {createHullCutView,cutColor,holeHeat,noseOf} from './hull-cut-view.js';

const B={Color3,Matrix,Vector3,Mesh,MeshBuilder,TransformNode,VertexData,StandardMaterial};
const row=(id,cutting)=>({id,hullId:'gallery-breacher',cutting});
function stage(t){
  const engine=new NullEngine(),scene=new Scene(engine),ships=new Map();t.after(()=>engine.dispose());
  const view=createHullCutView(B,scene,{shipModel:id=>ships.get(id),glowTexture:()=>null,material:name=>new StandardMaterial(name,scene)});
  const hull=MeshBuilder.CreateBox('hull',{width:200,height:20,depth:200},scene);hull.position.y=-10;hull.material=new StandardMaterial('plate',scene);hull.computeWorldMatrix(true);
  const ship=id=>{const root=new TransformNode(id,scene);root.position.set(ships.size*30,12,0);root.rotation.x=Math.PI/2;ships.set(id,root);return root;};
  return {scene,view,ships,ship,named:name=>scene.meshes.filter(mesh=>mesh.name===name)};
}
test('cut metal cools from white to a dull red that never quite goes out',()=>{
  assert.ok(cutColor(1).every(value=>value>.6));const [r,g,b]=cutColor(holeHeat(600));assert.ok(r>.5&&g<.2&&b<.1);
  for(let age=0;age<200;age+=5)assert.ok(holeHeat(age)>holeHeat(age+5)&&holeHeat(age+5)>.15);
  assert.ok(noseOf('gallery-breacher')>8,'the craft reaches ahead of its middle');
});
test('the flame burns while the craft cuts, and the hole stays on the plating after the craft is gone',t=>{
  const {view,ships,ship,named,scene}=stage(t);ship('c1');
  view.sync({systemId:'epsilon',traffic:[row('c1',.4)]},0);view.frame(0,false);
  assert.equal(named('hull cut flame').length,1);assert.equal(named('hull hole').length,0);
  const line=named('hull cut line')[0];line.computeWorldMatrix(true);const depth=line.getAbsolutePosition().y;assert.ok(depth>.4&&depth<1.2,'just proud of the plating: '+depth);
  view.sync({systemId:'epsilon',traffic:[row('c1',1)]},20);view.frame(20,false);
  assert.equal(named('hull cut flame').length,0,'through: the flame is out');assert.equal(named('hull hole').length,1);
  ships.delete('c1');view.sync({systemId:'epsilon',traffic:[]},30);view.frame(30,true);assert.equal(named('hull hole').length,1);
  view.sync({systemId:'narn',traffic:[]},31);assert.equal(named('hull hole').length,0,'another system');
  view.dispose();assert.deepEqual(scene.meshes.map(mesh=>mesh.name),['hull']);
});
test('a craft that is shot off leaves no flame and no hole, and the holes have a limit',t=>{
  const {view,ship,named}=stage(t);ship('c1');
  view.sync({systemId:'epsilon',traffic:[row('c1',.9)]},0);view.sync({systemId:'epsilon',traffic:[]},1);assert.equal(named('hull cut flame').length+named('hull hole').length,0);
  for(let i=0;i<14;i++){ship('x'+i);view.sync({systemId:'epsilon',traffic:[row('x'+i,1)]},i);}
  assert.equal(named('hull hole').length,8);
});

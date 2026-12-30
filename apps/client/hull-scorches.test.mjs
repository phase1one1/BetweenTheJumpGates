import assert from 'node:assert/strict';
import {test} from 'node:test';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder.js';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {createHullScorches,trianglesInMark} from './hull-scorches.js';
import {CreateDecal} from '@babylonjs/core/Meshes/Builders/decalBuilder.js';
import {createWhiteStar} from './white-star.js';

// Compare Babylon objects with assert.ok(a===b): a failing assert.equal copies the whole scene into its report (scripts/test.mjs, memory cap).

function setup(t){
  const engine=new NullEngine(),scene=new Scene(engine);
  t.after(()=>engine.dispose());
  engine.createCanvas=(width,height)=>({width,height,getContext:()=>({
    createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){}
  })});
  const root=new TransformNode('hull',scene);
  MeshBuilder.CreateBox('test plate',{size:20},scene).parent=root;
  return {scene,root,fx:createHullScorches(scene)};
}

test('the worst hole heats and vents progressively without duplicating geometry',t=>{
  const {scene,root,fx}=setup(t);
  const entity={id:'escort',hull:90,maxHull:100};
  const scars=[{id:1,point:[10,0,0],size:2},{id:2,point:[0,10,0],size:5}];
  fx.sync(root,scars,entity);fx.frame(0);
  const small=scene.getMeshByName('Hull scorch 1'),large=scene.getMeshByName('Hull scorch 2');
  const cold=large.material;
  entity.hull=50;fx.frame(1);
  const warm=large.material,initial=warm.emissiveColor.r;
  assert.ok(initial>0&&warm.emissiveTexture);
  assert.ok(!small.material.emissiveTexture);
  assert.ok(!scene.getMeshByName('Escaping coolant'));
  entity.hull=35;fx.frame(2);
  const plume=scene.getMeshByName('Escaping coolant'),length=plume.scaling.z;
  assert.ok(plume.position.y>10);
  entity.hull=12;fx.frame(2);
  assert.ok(plume.scaling.z>length&&warm.emissiveColor.r>initial);
  const materials=scene.materials.length;
  for(let i=3;i<50;i++){fx.sync(root,scars,entity,i);fx.frame(i);}
  assert.equal(scene.materials.length,materials);
  assert.equal(fx.stats().escort.decals,2);
  fx.frame(51,new Set([root]));assert.equal(plume.isEnabled(),false);
  fx.frame(52,null,'low');assert.ok(large.material===cold);
  fx.frame(53);assert.ok(large.material===warm);
  entity.hull=90;fx.frame(54);
  assert.ok(large.material===cold);assert.equal(plume.isEnabled(),false);
  root.dispose();assert.ok(!scene.materials.includes(warm));
});

test('new white-hot marks cool, swap the active breach and clear on repair',t=>{
  const {scene,root,fx}=setup(t),entity={id:'wing',hull:30,maxHull:100};
  const a={id:1,point:[10,0,0],size:2},b={id:2,point:[0,10,0],size:4};
  fx.sync(root,[a],entity);fx.frame(0);
  const original=scene.getMeshByName('Hull scorch 1'),hot=original.material;
  fx.sync(root,[a,b],entity,1);fx.frame(1);
  const recent=scene.getMeshByName('Hull scorch 2');
  assert.ok(original.material!==hot);
  assert.ok(recent.material.emissiveColor.r>hot.emissiveColor.r);
  fx.frame(8);assert.match(recent.material.name,/^Exposed compartment/);
  entity.hull=100;fx.sync(root,[],entity,9);fx.frame(9);
  assert.equal(fx.stats().wing.decals,0);
  assert.equal(scene.getMeshByName('Escaping coolant').isEnabled(),false);
});

test('scripted White Star breach follows displayed hull and shuts off after recovery',t=>{
  const {scene,fx}=setup(t),ship=createWhiteStar(scene);
  const entity={id:'ward',hull:100,maxHull:100,crippled:true,shownHull:.38};
  fx.sync(ship,[],entity);fx.frame(1);
  const material=scene.getMeshByName('Hull scorch 0').material;
  const mild=material.emissiveColor.r;
  entity.shownHull=.1;fx.frame(1);
  assert.ok(material.emissiveColor.r>mild);
  entity.crippled=false;fx.sync(ship,[],entity);fx.frame(2);
  assert.equal(fx.stats().ward.marks,0);
});

test('player beam scars project onto visible target panels and miss the gaps',t=>{
  const {scene,fx}=setup(t),target=new TransformNode('target',scene);
  target.position.set(20,0,40);
  const plate=MeshBuilder.CreateBox('wing plate',{size:4},scene);
  plate.parent=target;plate.position.x=4;plate.isPickable=false;
  fx.sync(target,[],{hull:100,maxHull:100});
  const unrelated=MeshBuilder.CreateBox('unrelated ship',{size:4},scene);
  unrelated.position.set(20,0,38);
  const near=()=>fx.projectBeam(target,[4,0,-6],new Vector3(24,0,0));
  const hit=near();
  assert.ok(hit?.surface===plate);
  assert.ok(Math.abs(hit.local[2]+2)<1e-4);
  assert.ok(hit.normal.z<-.9);
  assert.equal(fx.projectBeam(target,[0,0,-6],new Vector3(20,0,0)),undefined);
  plate.isVisible=false;
  assert.equal(near(),undefined);
});

test('the real White Star resolves an aft shot onto its model skin',t=>{
  const {scene,fx}=setup(t),target=createWhiteStar(scene);
  target.position.x=32;
  fx.sync(target,[],{hull:100,maxHull:100});
  const hit=fx.projectBeam(target,[0,0,-25],new Vector3(32,0,-80));
  assert.ok(hit?.surface.isDescendantOf(target));
  assert.ok(hit.local.every(Number.isFinite));
});

test('old marks that do not fit in one frame follow in the next ones, and stay cold',t=>{
  const {scene,root}=setup(t);
  let now=0;
  const fx=createHullScorches(scene,{paceMs:4,clock:()=>now+=5}); // every mark takes longer than a frame may give
  const entity={id:'hulk',hull:100,maxHull:100},points=[[10,0,0],[0,10,0],[0,0,10]];
  const scars=points.map((point,i)=>({id:i+1,point,size:2}));
  for(let frame=1;frame<=3;frame++){
    fx.sync(root,scars,entity,frame);
    fx.sync(root,scars,entity,frame);
    assert.equal(fx.stats().hulk.decals,frame);
    assert.ok(!scene.getMeshByName('Hull scorch '+frame).material.emissiveTexture,'an old mark does not glow');
    fx.frame(frame);
  }
  fx.sync(root,[...scars,{id:4,point:[-10,0,0],size:2}],entity,4);
  assert.ok(scene.getMeshByName('Hull scorch 4').material.emissiveTexture,'a fresh hit does');
});

test('a mark cut from the triangles in its box is the mark cut from the whole hull',t=>{
  const {scene,root}=setup(t),hull=MeshBuilder.CreateSphere('fine plate',{diameter:80,segments:48},scene);
  hull.parent=root;hull.scaling.set(1,.6,1.5);root.position.set(300,-40,900);root.rotation.set(.4,1.1,-.2);
  hull.computeWorldMatrix(true);
  const contact=Vector3.TransformCoordinates(new Vector3(40*Math.cos(.7),0,40*Math.sin(.7)),hull.getWorldMatrix());
  const normal=contact.subtract(root.position).normalize(),size=new Vector3(9,7,6),options={position:contact,normal,size,angle:.6,localMode:true};
  const whole=CreateDecal('whole',hull,options),all=hull.getIndices(),near=trianglesInMark(hull,options);
  assert.ok(near.length>0&&near.length<whole.getTotalVertices()*1.5&&near.length<all.length/10);
  hull.getIndices=()=>near;
  const part=CreateDecal('part',hull,options);
  delete hull.getIndices;
  assert.ok(whole.getTotalVertices()>0);
  assert.deepEqual([...part.getVerticesData('position')],[...whole.getVerticesData('position')]);
  assert.ok(hull.getIndices().length===all.length);
});

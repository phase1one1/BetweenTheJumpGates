import assert from 'node:assert/strict';
import {test} from 'node:test';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder.js';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {RawTexture} from '@babylonjs/core/Materials/Textures/rawTexture.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
import {ShaderMaterial} from '@babylonjs/core/Materials/shaderMaterial.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {createShortBreakupBudget,createShortShipBreakup,shortBreakupLife} from './short-ship-breakup.js';
import {createShipBreakup} from './ship-breakup.js';
import {createFlameMaterial} from './flame-material.js';
import {shipBlastProfile} from '../../packages/sim/ship-blast.mjs';

function fixture(t){
  const engine=new NullEngine(),scene=new Scene(engine),source=new TransformNode('Fitted ship',scene);
  t.after(()=>{scene.dispose();engine.dispose();});
  const material=new StandardMaterial('Painted alloy',scene);
  const texture=RawTexture.CreateRGBTexture(new Uint8Array([28,129,160]),1,1,scene,false);
  material.diffuseTexture=texture;
  material.diffuseColor.set(.29,.68,.81);material.emissiveColor.set(.08,.14,.18);
  source.position.set(6,8,10);source.rotation.set(.31,-.9,.15);source.scaling.set(.62,.8,1.25);
  source.metadata={hullId:'test hull'};
  const mount=new TransformNode('Rotated hardpoint',scene);mount.parent=source;mount.rotation.x=.4;
  const skin=MeshBuilder.CreateBox('Solid hull',{width:19,height:7,depth:26},scene);
  skin.parent=mount;skin.material=material;skin.position.set(1,-2,3);skin.rotation.z=.32;
  const root=new TransformNode('Explosion',scene);root.position.copyFrom(source.position);
  const hit={id:1,targetId:'test ship',hullId:'test hull',x:6,y:8,z:10,vx:5,vy:0,vz:0,blastClass:'light',radius:14,blastRadius:95};
  const budget=createShortBreakupBudget(),random=()=>.51;
  const make=(blastClass,options={})=>createShortShipBreakup(scene,root,{...hit,blastClass,...options},source,random,budget);
  return {scene,source,root,material,texture,skin,budget,make,hit};
}

const near=(a,b)=>assert.ok(Vector3.Distance(a,b)<1e-4,`${a.toString()} coincides with ${b.toString()}`);
const noLeases={sections:0,meshes:0,vertices:0};

test('one real textured mesh clips into coherent pieces at its scaled and rotated pose',t=>{
  const f=fixture(t),original=f.skin.computeWorldMatrix(true).clone();
  const effect=f.make('light'),meshes=f.root.getChildMeshes();
  assert.equal(meshes.length,3);
  assert.ok(meshes.every(mesh=>!mesh.isEnabled()&&!mesh.isPickable));
  effect.frame(0);
  for(const mesh of meshes){
    const point=new Vector3(2,3,4);
    near(Vector3.TransformCoordinates(point,original),Vector3.TransformCoordinates(point,mesh.computeWorldMatrix(true)));
    assert.equal(mesh.geometry,f.skin.geometry);
    assert.equal(mesh.material.diffuseTexture,f.texture);
    assert.notEqual(mesh.material,f.material);
  }
  assert.notEqual(meshes[0].material,meshes[1].material);
  const firstCut=meshes[0].material.clipPlane2,other=meshes[1].material.clipPlane;
  const hot=meshes[0].material.emissiveColor.r;
  near(firstCut.normal,other.normal.negate());
  assert.ok(Math.abs(firstCut.d+other.d)<1e-4);
  const before=meshes[0].computeWorldMatrix(true).getTranslation(),normal=firstCut.normal.clone();
  effect.frame(.7);
  assert.ok(meshes[0].material.emissiveColor.r<hot);
  assert.equal(f.material.emissiveColor.r,.08);
  assert.ok(Vector3.Distance(meshes[0].computeWorldMatrix(true).getTranslation(),before)>.25);
  assert.ok(Vector3.Distance(firstCut.normal,normal)>.1&&Math.abs(firstCut.d+other.d)>.1,'cuts move with their separate rotating pieces');
  assert.equal(f.material.diffuseColor.r,.29);
  assert.equal(f.material.clipPlane,undefined);
  effect.frame(shortBreakupLife('light'));
  assert.ok(meshes.every(mesh=>!mesh.isEnabled()));
  effect.dispose();
  assert.deepEqual(f.budget.stats(),noLeases);
  assert.ok(meshes.every(mesh=>mesh.isDisposed()));
  assert.equal(f.scene.materials.length,1);
  assert.ok(f.scene.textures.includes(f.texture));
});

test('light and heavy models use different piece counts and unsupported sources keep the ordinary effect',t=>{
  const f=fixture(t);
  const small=f.make('light',{radius:8});assert.equal(f.root.getChildMeshes().length,2);small.dispose();
  const heavy=f.make('heavy',{radius:45});assert.equal(f.root.getChildMeshes().length,4);heavy.dispose();
  assert.ok(shortBreakupLife('light')<shortBreakupLife('medium')&&shortBreakupLife('medium')<shortBreakupLife('heavy'));
  assert.equal(f.make('medium',{hullId:'replacement'}),null);
  f.skin.material=new ShaderMaterial('Custom skin',f.scene,{vertexSource:'',fragmentSource:''},{});
  assert.equal(f.make('medium'),null);
  assert.equal(f.root.getChildMeshes().length,0);
});

test('fleet kills bound temporary hull rendering and a partial build releases its nodes and material',t=>{
  const f=fixture(t),effects=Array.from({length:20},()=>f.make('heavy',{radius:45})).filter(Boolean);
  assert.ok(effects.length>0&&effects.length<20);
  assert.equal(f.budget.stats().sections,effects.length*4);
  effects.forEach(effect=>effect.dispose());
  assert.deepEqual(f.budget.stats(),noLeases);
  const next=f.make('heavy',{radius:45});assert.ok(next);next.dispose();
  const clone=f.skin.clone.bind(f.skin);
  let attempts=0;
  f.skin.clone=(...args)=>++attempts===2?null:clone(...args);
  assert.equal(f.make('heavy',{radius:45}),null);
  assert.equal(f.root.getChildren().length,0);
  assert.equal(f.scene.materials.length,1);
  assert.deepEqual(f.budget.stats(),noLeases);
});

test('Starfury lobes share one texture and bind their own event time, angle and fade',t=>{
  const f=fixture(t),hullId='starfury',hit={...f.hit,hullId,...shipBlastProfile({hullId})};
  const fire=createFlameMaterial(f.scene,f.texture);
  const materials={blastRing:f.material,flash:f.material,fire,warm:f.material};
  const counts=()=>[f.scene.materials.length,f.scene.textures.length,f.scene.meshes.length];
  const before=counts();
  const item=createShipBreakup(f.scene,hit,materials);
  const samples=[];
  fire.getEffect=()=>({setFloat4:(_name,...values)=>samples.push(values)});
  const lobes=item.root.getChildMeshes().filter(mesh=>mesh.material===fire);
  assert.ok(lobes.length>1);
  for(const age of [-1,.55,.75]){
    item.frame(age);
    for(const mesh of lobes.filter(m=>m.isEnabled())){
      fire.onBindObservable.notifyObservers(mesh);
      assert.deepEqual(samples.at(-1),[age,mesh.rotation.z,mesh.visibility,hit.id&3]);
    }
  }
  assert.ok(new Set(samples.map(row=>row[1])).size>1);
  assert.deepEqual(fire.getActiveTextures(),[f.texture]);
  item.dispose();
  assert.deepEqual(counts(),before);
});

test('the ship detonation captures a live hull once and keeps the flash without one',t=>{
  const f=fixture(t),materials={blastRing:f.material,flash:f.material,fire:f.material,warm:f.material};
  let finds=0;
  const item=createShipBreakup(f.scene,f.hit,materials,()=>{finds++;return f.source;});
  item.frame(-1);assert.equal(finds,0);
  const life=item.captureHull(f.budget);assert.ok(life>item.life);
  item.captureHull(f.budget);assert.equal(finds,1);
  f.source.dispose();item.frame(.3);
  assert.ok(item.root.getChildMeshes().some(mesh=>mesh.name.startsWith('Fragment')&&mesh.isEnabled()));
  item.frame(2.15);
  assert.ok(item.root.getChildMeshes().some(mesh=>mesh.name.startsWith('Fragment')&&mesh.isEnabled()&&mesh.material.alpha>.95));
  assert.equal(item.root.getChildMeshes().find(mesh=>mesh.name==='reactor flare').isEnabled(),false);
  item.dispose();assert.equal(f.budget.stats().sections,0);
  const late=createShipBreakup(f.scene,f.hit,materials,()=>f.source);
  late.captureHull(f.budget);late.frame(.15);
  assert.ok(late.root.getChildMeshes().some(mesh=>mesh.name==='reactor flare'&&mesh.isEnabled()));
  assert.deepEqual(f.budget.stats(),noLeases);
  late.dispose();
});

test('Octurion vents in stages with only one front, then releases transient geometry and materials',t=>{
  const f=fixture(t),hullId='octurion',hit={...f.hit,hullId,...shipBlastProfile({hullId})};
  // The NullEngine only needs a drawing surface for the two radial gradients.
  f.scene.getEngine().createCanvas=(width,height)=>({width,height,getContext:()=>({
    clearRect(){},fillRect(){},createRadialGradient:()=>({addColorStop(){}}),
  })});
  const counts=()=>[f.scene.meshes.length,f.scene.materials.length,f.scene.textures.length];
  const before=counts(),materials={blastRing:f.material,flash:f.material,fire:f.material,warm:f.material};
  const item=createShipBreakup(f.scene,hit,materials,()=>f.source);
  const active=name=>item.root.getChildMeshes().filter(m=>m.isEnabled()&&m.name===name);
  item.frame(-.6);
  assert.ok(active('hull blast').length>0);
  item.frame(.24);
  const initial=active('capital fireball lobe').length;
  assert.ok(initial>0);
  const sections=item.root.getChildren().filter(node=>node.name==='capital hull section');
  assert.ok(sections.length>1&&sections.length<=5);
  const alloys=f.scene.materials.filter(m=>m.name==='section Painted alloy');
  assert.equal(alloys.length,sections.length);
  const glow=alloys[0].emissiveColor.r;
  const built=counts();
  assert.equal(active('capital shock ring').length+active('blast pressure front').length,1);
  item.frame(1.9);
  assert.ok(active('capital fireball lobe').length>initial);
  assert.equal(active('capital shock ring').length,0);
  assert.ok(new Set(alloys.map(m=>m.emissiveColor.r)).size>1,'sections cool separately');
  item.frame(5.5);
  const coast=sections[0].position.clone();
  item.frame(6.5);
  assert.ok(Vector3.Distance(coast,sections[0].position)>1,'coasting relative to the drifting root');
  assert.equal(active('break edge fire').length,0);
  assert.equal(active('hull fire trail').length,0);
  assert.ok(alloys[0].emissiveColor.r<glow*.1);
  assert.equal(f.material.emissiveColor.r,.08);
  assert.deepEqual(counts(),built);
  item.dispose();
  assert.deepEqual(counts(),before);
});

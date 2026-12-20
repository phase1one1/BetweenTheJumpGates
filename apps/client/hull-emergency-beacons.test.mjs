import assert from 'node:assert/strict';
import {test} from 'node:test';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {createEmergencyBeacons} from './hull-emergency-beacons.js';
import {createHullScorches} from './hull-scorches.js';

function fixture({size=[16,8,24],scale=[1,1,1],rotation=[0,0,0],freight=false}={}){
 const engine=new NullEngine(),scene=new Scene(engine),root=new TransformNode('test hull',scene);
 engine.createCanvas=(width,height)=>({width,height,getContext:()=>({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){}})});
 root.scaling=Vector3.FromArray(scale);root.rotation=Vector3.FromArray(rotation);root.position.set(37,12,-18);
 const skin=MeshBuilder.CreateBox('actual hull skin',{width:size[0],height:size[1],depth:size[2]},scene);skin.parent=root;
 const beacons=createEmergencyBeacons(root,[skin],scene,{freight});return {engine,scene,root,skin,beacons};
}
function physicalSpan(mesh){
 const matrix=mesh.computeWorldMatrix(true),positions=mesh.getVerticesData('position');
 const min=new Vector3(Infinity,Infinity,Infinity),max=new Vector3(-Infinity,-Infinity,-Infinity);
 for(let i=0;i<positions.length;i+=3){const vertex=Vector3.TransformCoordinates(Vector3.FromArray(positions,i),matrix);min.minimizeInPlace(vertex);max.maximizeInPlace(vertex);}
 return max.subtract(min);
}
test('disabled beacons keep a small physical diameter across model scales and bank angles',()=>{
 for(const options of [
  {size:[16,8,24]},
  {size:[800,300,1200],scale:[.02,.03,.015],rotation:[.4,.8,-.3]},
  {size:[180,50,600],rotation:[-.5,.2,.9]},
 ]){
  const f=fixture(options);try{
   const {beacons}=f;assert.equal(beacons.signals.length,2);assert.ok(beacons.diameter>=.18&&beacons.diameter<=1.2);
   for(const lens of beacons.signals){
    const diameter=physicalSpan(lens);
    assert.ok(Math.max(diameter.x,diameter.y,diameter.z)<=beacons.diameter*1.05,'No oversized lens from root scale');
    assert.equal(lens.isEnabled(),false);assert.equal(lens.isPickable,false);
   }
   for(const bezel of beacons.housings)assert.ok(physicalSpan(bezel).length()<beacons.diameter*2.3);
  }finally{f.scene.dispose();f.engine.dispose();}
 }
});
test('freight hulls seat beacons on both physical cargo walls',()=>{
 const f=fixture({size:[64,40,100],scale:[1.2,.8,1.5],rotation:[.2,.8,.3],freight:true});try{
  assert.equal(f.beacons.signals.length,4);
  const xs=f.beacons.signals.map(m=>m.position.x);assert.ok(xs.some(x=>x<0)&&xs.some(x=>x>0));
  assert.equal(f.beacons.housings.length,4);
 }finally{f.scene.dispose();f.engine.dispose();}
});
test('beacon probes ignore removed cargo meshes and dispose their owned lenses',()=>{
 const f=fixture();try{
  const removed=MeshBuilder.CreateBox('unloaded pod',{width:30,height:20,depth:40},f.scene);removed.parent=f.root;removed.setEnabled(false);
  const actual=createEmergencyBeacons(f.root,[f.skin,removed],f.scene);
  assert.equal(actual.diameter,f.beacons.diameter);assert.equal(actual.signals.length,2);
  actual.dispose();assert.ok(actual.signals.every(mesh=>mesh.isDisposed()));
 }finally{f.scene.dispose();f.engine.dispose();}
});
test('disabled strobes retain amber double pulses, steady boarding green and repair shutdown',()=>{
 const f=fixture();try{
  f.beacons.dispose();const effects=createHullScorches(f.scene),entity={hullId:'kestrel',hull:4,maxHull:40,disabled:true,boardingState:'disabled'};
  effects.sync(f.root,[],entity);const lenses=()=>f.root.getChildMeshes().filter(m=>m.name==='Emergency hatch strobe');
  for(const [time,on]of[[.06,true],[.22,false],[.33,true],[.8,false]]){effects.frame(time);assert.equal(lenses().length,2);assert.ok(lenses().every(m=>m.isEnabled()===on));}
  entity.boardingState='boarding';effects.frame(.8);assert.ok(lenses().every(m=>m.isEnabled()&&m.material.emissiveColor.toHexString()==='#77FFC3'));
  entity.disabled=false;effects.frame(.8);assert.ok(lenses().every(m=>!m.isEnabled()));assert.ok(f.root.getChildMeshes().filter(m=>m.name==='Emergency hatch bezel').every(m=>!m.isEnabled()));
 }finally{f.scene.dispose();f.engine.dispose();}
});
test('a scripted cripple without a contact scar vents from actual plating and clears on recovery',()=>{
 const f=fixture({rotation:[.42,.91,.23]});try{
  f.beacons.dispose();
  const effects=createHullScorches(f.scene),ship={id:'ward',hullId:'white-star',hull:100,maxHull:100,crippled:true,shownHull:.15};
  const sync=()=>{effects.sync(f.root,[],ship);effects.frame(1);};
  const plumes=()=>f.root.getChildMeshes().filter(m=>m.name==='Escaping coolant'&&m.isEnabled());
  sync();sync();assert.equal(effects.stats().ward.decals,1);assert.equal(plumes().length,1);
  assert.ok(Math.abs(plumes()[0].position.y-4.3)<.01);
  Object.assign(ship,{disabled:true,hull:20,boardable:false});sync();
  assert.equal(plumes().length,1);assert.ok(!f.root.getChildMeshes().some(m=>m.name==='Emergency hatch strobe'));
  Object.assign(ship,{disabled:false,crippled:false,hull:100});sync();
  assert.equal(plumes().length,0);assert.equal(effects.stats().ward.decals,0);
 }finally{f.scene.dispose();f.engine.dispose();}
});
test('ordinary combat damage on a fighter vents from the hit without adding a synthetic scar',()=>{
 const f=fixture();try{
  f.beacons.dispose();
  const effects=createHullScorches(f.scene),ship={id:'fighter',hullId:'starfury',hull:30,maxHull:100};
  effects.sync(f.root,[{id:1,point:[8,0,0],size:2}],ship);effects.frame(1);
  assert.equal(effects.stats().fighter.decals,1);
  const plume=f.root.getChildMeshes().find(m=>m.name==='Escaping coolant');
  assert.ok(Math.abs(plume.position.x-8.3)<.01);
  ship.hull=70;effects.frame(2);assert.equal(plume.isEnabled(),false);
 }finally{f.scene.dispose();f.engine.dispose();}
});

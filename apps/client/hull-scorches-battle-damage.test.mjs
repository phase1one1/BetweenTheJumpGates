import assert from 'node:assert/strict';
import {test} from 'node:test';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder.js';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {createHullScorches,damageSeverity,markLook,BURN_VARIANTS} from './hull-scorches.js';

test('a battle-damaged ship at full hull glows and vents; without the flag it stays quiet',t=>{
  const engine=new NullEngine(),scene=new Scene(engine);
  t.after(()=>engine.dispose());
  engine.createCanvas=(width,height)=>({width,height,getContext:()=>({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){}})});
  const fx=createHullScorches(scene);
  const make=name=>{const root=new TransformNode(name,scene);MeshBuilder.CreateBox(name+' plate',{size:20},scene).parent=root;return root;};
  const scars=[{id:1,point:[10,0,0],size:2},{id:2,point:[0,10,0],size:5}];
  const hurt={id:'hurt',hull:100,maxHull:100,battleDamage:.6},whole={id:'whole',hull:100,maxHull:100};
  const a=make('a'),b=make('b');
  fx.sync(a,scars,hurt);fx.sync(b,scars,whole);fx.frame(0);fx.frame(1);
  const plume=scene.getMeshByName('Escaping coolant');
  assert.ok(plume&&plume.isEnabled(),'the damaged ship vents');
  assert.equal(scene.meshes.filter(m=>m.name==='Escaping coolant').length,1,'the undamaged ship does not');
  assert.ok(scene.materials.some(m=>/^Exposed compartment/.test(m.name)));
  assert.ok(damageSeverity(hurt)>=.6);assert.equal(damageSeverity(whole),0);
  assert.equal(damageSeverity({...hurt,hull:0}),1);// a dead hull is the ordinary maximum, not the cosmetic one
});

test('severity never drops below the flag and ordinary damage still raises it',()=>{
  assert.equal(damageSeverity(null),0);
  assert.equal(damageSeverity({hull:100,maxHull:100,battleDamage:.3}),.3);
  assert.ok(damageSeverity({hull:20,maxHull:100,battleDamage:.3})>=.8);
  assert.equal(damageSeverity({hull:100,maxHull:100,battleDamage:.5,shrouded:1}),0);
});

test('a mark always looks the same; consecutive marks use several variants and irregular turns',()=>{
  assert.deepEqual(markLook('ship-a',3),markLook('ship-a',3));
  const run=[1,2,3,4,5,6,7,8].map(id=>markLook('ship-a',id));
  assert.ok(new Set(run.map(l=>l.variant)).size>=3,'several variants in a row');
  assert.ok(run.every(l=>l.variant<BURN_VARIANTS&&l.along>=.8&&l.along<=1.4));
  const steps=run.slice(1).map((l,i)=>Math.round((l.angle-run[i].angle)*100));
  assert.ok(new Set(steps).size>=run.length-2,'no regular angle step');
  assert.notDeepEqual(markLook('ship-a',1),markLook('ship-b',1));
});

test('variant materials are created on use and released with their ship',t=>{
  const engine=new NullEngine(),scene=new Scene(engine);
  t.after(()=>engine.dispose());
  engine.createCanvas=(width,height)=>({width,height,getContext:()=>({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){}})});
  const fx=createHullScorches(scene),root=new TransformNode('r',scene);
  MeshBuilder.CreateBox('plate',{size:20},scene).parent=root;
  const entity={id:'x',hull:30,maxHull:100,battleDamage:.6};
  const scars=[1,2,3,4,5,6].map(id=>({id,point:[10,id-3,0],size:3}));
  const before=scene.materials.length;
  fx.sync(root,scars,entity);fx.frame(0);fx.frame(1);
  const used=scene.materials.length-before;
  assert.ok(used>0&&used<=BURN_VARIANTS*3+2,'bounded by the variants in use: '+used);
  root.dispose();
  assert.ok(!scene.materials.some(m=>/^(Exposed compartment|Smouldering plating)/.test(m.name)));
});

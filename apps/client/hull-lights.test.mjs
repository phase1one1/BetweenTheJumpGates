// Scale cues (hull-lights.js): lights sit on the hull's surface, a dead or half-gated ship is dark, and disposal is complete.
import test from 'node:test';
import assert from 'node:assert/strict';
import {LIGHT_PLANS,layoutLights,lightLevel,distanceFade,lightsPowered} from './hull-lights-layout.mjs';
import {createHullLights} from './hull-lights.js';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {FreeCamera} from '@babylonjs/core/Cameras/freeCamera.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {CreateBox} from '@babylonjs/core/Meshes/Builders/boxBuilder.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';

// A 20 x 10 x 100 box hull.
const box=()=>{
  const p=[],t=[];
  for(const x of [-10,10])for(const y of [-5,5])for(const z of [-50,50])p.push(x,y,z);
  for(const [a,b,c,d] of [[0,1,3,2],[4,6,7,5],[0,4,5,1],[2,3,7,6],[0,2,6,4],[1,5,7,3]])t.push(a,b,c,a,c,d);
  return {key:'box',positions:p,indices:t};
};

test('every light of every plan lies on the hull surface, on both flanks',()=>{
  for(const [hull,plan] of Object.entries(LIGHT_PLANS)){
    const lights=layoutLights(plan,[box()]);
    assert.ok(lights.length>0,hull);
    for(const {p} of lights){
      assert.ok(Math.abs(p[0])<=10.001 && Math.abs(p[1])<=5.001 && Math.abs(p[2])<=50.001,hull);
      assert.ok([[0,10],[1,5],[2,50]].some(([a,v])=>Math.abs(Math.abs(p[a])-v)<.001),hull+' floats at '+p);
    }
    const windows=lights.filter(l=>l.kind==='window');
    if(plan.windows)for(const s of [-1,1])assert.ok(windows.some(l=>l.p[0]*s>0 && l.n[0]*s>0),hull+' flank '+s);
  }
});

test('freight hides what is behind it and takes no windows',()=>{
  const lights=layoutLights(LIGHT_PLANS.cargo,[{...box(),bare:true}]);
  assert.equal(lights.filter(l=>l.kind==='window').length,0);
  assert.ok(lights.length>0,'running lights stay');
});

test('Shadow, Vorlon, Minbari, the Dark ship and raiders have no lights',()=>{
  for(const hull of ['shadow-vessel','shadow-scout','shadow-fighter','shadow-planet-killer','vorlon-transport','vorlon-fighter',
    'vorlon-planet-killer','dark-ship','babylon','sharlin','tinashi','white-star','torotha','salt-jackal','kestrel'])assert.equal(LIGHT_PLANS[hull],undefined,hull);
});

test('wrecks, disabled, crippled, shrouded and docked ships are dark; strobes blink, and reduced motion holds the nav lights and leaves strobes off',()=>{
  assert.ok(lightsPowered({hull:10}));
  for(const state of [{hull:0},{disabled:true},{crippled:true},{unlit:true},{shrouded:true},{docked:true},{destroyed:true}])assert.ok(!lightsPowered(state),JSON.stringify(state));
  const levels=Array.from({length:60},(_,i)=>lightLevel('strobe',i*.05,0));
  assert.ok(levels.includes(1) && levels.filter(l=>!l).length>levels.length/2);
  const still=kind=>new Set(Array.from({length:60},(_,i)=>lightLevel(kind,i*.05,0,true)));
  assert.deepEqual([...still('strobe')],[0],'a strobe held half lit is a grey ball');
  assert.ok(still('nav').size===1 && !still('nav').has(0));
  assert.ok(distanceFade('window',5000)===0 && distanceFade('nav',3500,true)===1 && distanceFade('strobe',3500)===0,'far away only the side lights are left');
  assert.ok(distanceFade('window',1400,true)===0 && distanceFade('window',1000)===1 && distanceFade('window',200,true)===1,'in-between windows only show close up');
});

test('one instanced draw on High only; a gate cut and power loss take lights away; dispose removes everything',()=>{
  const engine=new NullEngine(),scene=new Scene(engine),camera=new FreeCamera('c',new Vector3(-300,0,-100),scene);
  camera.computeWorldMatrix(true);
  const root=new TransformNode('ship',scene),mesh=CreateBox('hull',{width:20,height:10,depth:100},scene);
  mesh.parent=root;mesh.material=new StandardMaterial('plate',scene);
  const row={id:'a',hullId:'hyperion',hull:100},roots=new Map([['a',root]]);
  const before={meshes:scene.meshes.length,materials:scene.materials.length};
  const lights=createHullLights(scene);
  const frame=(high=true)=>lights.frame({high,groups:[[[row],roots]],camera,seconds:.05});
  frame(false);
  assert.equal(scene.meshes.length,before.meshes,'nothing is made below High');
  frame();
  const full=lights.stats().lights;
  assert.ok(full>10);
  assert.equal(scene.meshes.length,before.meshes+1);
  root.gateCut=[0,0,1,0];frame();// everything ahead of z = 0 is behind the mouth
  assert.ok(lights.stats().lights<full && lights.stats().lights>0);
  root.gateCut=null;row.disabled=true;frame();
  assert.equal(lights.stats().lights,0);
  row.disabled=false;root.setEnabled(false);frame();
  assert.equal(lights.stats().lights,0);
  root.setEnabled(true);mesh.setEnabled(false);frame();
  assert.equal(lights.stats().lights,0,'a hidden part takes its lights');
  lights.dispose();
  assert.equal(scene.meshes.length,before.meshes);
  assert.equal(scene.materials.length,before.materials);
  scene.dispose();engine.dispose();
});

test('a window needs wall all round it, and no two rows are lit alike',()=>{
  const rod={key:'rod',positions:[],indices:[]};
  for(const x of [-.2,.2])for(const y of [-.2,.2])for(const z of [-50,50])rod.positions.push(x,y,z);
  for(const [a,b,c,d] of [[0,1,3,2],[4,6,7,5],[0,4,5,1],[2,3,7,6],[0,2,6,4],[1,5,7,3]])rod.indices.push(a,b,c,a,c,d);
  assert.equal(layoutLights(LIGHT_PLANS.hyperion,[rod]).filter(l=>l.kind==='window').length,0,'none on a truss rod');
  const windows=layoutLights(LIGHT_PLANS.hyperion,[box()]).filter(l=>l.kind==='window');
  assert.ok(new Set(windows.map(l=>l.color[0].toFixed(2))).size>5);
});

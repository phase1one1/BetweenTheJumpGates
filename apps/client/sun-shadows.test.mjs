import test from 'node:test';
import assert from 'node:assert/strict';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {FreeCamera} from '@babylonjs/core/Cameras/freeCamera.js';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
import {Matrix,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {lightFragment} from '@babylonjs/core/Shaders/ShadersInclude/lightFragment.js';
import {createSunShadows,receiveSunShadows} from './sun-shadows.js';
import {RANGES,castsInto,dot,fitMaps,lightFrame,localCut} from './sun-shadow-fit.mjs';
import {clipTransitHull,transitPlane} from './transit-plane.mjs';
import {gateClipZ} from '../../packages/sim/jump-timing.mjs';
import {gatePoint} from '../../packages/sim/gate-frame.mjs';
import {systemStar} from '../../packages/sim/system-bodies.mjs';

const [sx,sy,sz]=systemStar('epsilon').direction,frame=lightFrame({x:-sx,y:-sy,z:-sz});

test('maps move in whole texels, whatever the camera does',()=>{
  const eye={x:1234.5,y:-60,z:7100},rows=[];
  for(let i=0;i<40;i++){
    const a=i*.031,forward={x:Math.sin(a),y:.1,z:Math.cos(a)};
    rows.push(fitMaps(frame,{x:eye.x+i*.37,y:eye.y+i*.11,z:eye.z-i*.53},forward,null,0));
  }
  for(const row of rows)for(const [i,map] of row.entries()){
    assert.equal(map.range,RANGES[i]);
    for(const v of [map.x,map.y]){const steps=v/map.texel;assert.ok(Math.abs(steps-Math.round(steps))<1e-4);}
  }
});
test('the pilot hull stays centred in its own map and every map covers the view ahead of it',()=>{
  const eye={x:0,y:0,z:0},forward={x:0,y:0,z:1},pilot={x:2,y:-6,z:30};
  const maps=fitMaps(frame,eye,forward,pilot,14);
  assert.ok(Math.abs(maps[0].x-dot(frame.right,pilot))<1e-9 && Math.abs(maps[0].y-dot(frame.up,pilot))<1e-9);
  const inside=(map,p)=>[[frame.right,map.x],[frame.up,map.y],[frame.sun,map.z]].every(([axis,c])=>Math.abs(dot(axis,p)-c)<map.range);
  for(const map of maps.slice(1))for(const depth of [.05,.5,1])assert.ok(inside(map,{x:0,y:0,z:map.range*depth}),map.range+' at '+depth);
  for(let i=1;i<maps.length;i++)assert.ok(maps[i].texel>maps[i-1].texel);
});
test('casters are kept toward the sun and dropped behind, beside or below a texel',()=>{
  const map=fitMaps(frame,{x:0,y:0,z:0},{x:0,y:0,z:1},null,0)[2];
  assert.ok(castsInto(map,map.x,map.y,map.z-map.range*4,50));
  assert.ok(!castsInto(map,map.x,map.y,map.z+map.range+80,50));
  assert.ok(!castsInto(map,map.x+map.range+80,map.y,map.z,50));
  assert.ok(!castsInto(map,map.x,map.y,map.z,map.texel*.5));
});
test('the half of a ship beyond the gate mouth casts nothing',()=>{
  const root={position:new Vector3(0,0,0)},gate={x:100,y:0,z:-300,kind:'gate',yaw:.6};
  clipTransitHull(root,'crossing',gate);
  const mouth=gatePoint(gate,0,0,gateClipZ);
  const plane=transitPlane(root),world=Matrix.RotationYawPitchRoll(.8,.1,.3).multiply(Matrix.Translation(mouth.x+4,mouth.y,mouth.z-3));
  const cut=localCut(plane,world.m,[]);
  let hidden=0;
  for(let i=0;i<60;i++){
    const p=new Vector3(Math.sin(i)*20,Math.cos(i*3)*9,i-30),w=Vector3.TransformCoordinates(p,world);
    const expected=w.x*plane[0]+w.y*plane[1]+w.z*plane[2]+plane[3]; // gate-crossing.js discards the positive side
    assert.ok(Math.abs(cut[0]*p.x+cut[1]*p.y+cut[2]*p.z+cut[3]-expected)<1e-2);
    hidden+=expected>0;
  }
  assert.ok(hidden>0 && hidden<60);
});

function setup(t){
  const engine=new NullEngine(),scene=new Scene(engine),camera=new FreeCamera('flight',Vector3.Zero(),scene);
  t.after(()=>engine.dispose());
  Object.defineProperty(engine,'webGLVersion',{value:2});
  engine._createDepthStencilTexture=()=>({dispose(){}}); // the null engine has no GL texture behind it
  const ship=new TransformNode('ship',scene),hull=MeshBuilder.CreateBox('hull',{},scene),lamp=MeshBuilder.CreateBox('lamp',{},scene);
  hull.parent=lamp.parent=ship;
  hull.material=new StandardMaterial('paint',scene);lamp.material=new StandardMaterial('light',scene);lamp.material.disableLighting=true;
  const view=createSunShadows(scene,camera),key={direction:new Vector3(-sx,-sy,-sz)};
  const step=(high=true,active=true,groups=[[ship]])=>view.frame({high,active,root:ship,key,exposure:1,groups});
  return {engine,scene,ship,hull,lamp,view,step};
}
const shaded=(scene,mesh)=>{const defines={};mesh.material.pluginManager.getPlugin('Sun shadows').prepareDefines(defines,scene,mesh);return defines.SUNSHADOW;};

test('only High quality carries the maps and the shader variant, and a switch leaves nothing behind',t=>{
  const {scene,hull,lamp,view,step}=setup(t),textures=scene.textures.length;
  step(false);
  assert.equal(scene.textures.length,textures);
  step();
  assert.equal(shaded(scene,hull),true);
  assert.ok(!lamp.material.pluginManager?.getPlugin('Sun shadows'));
  assert.equal(scene.textures.length,textures+1);
  step(false);
  assert.equal(shaded(scene,hull),false);
  assert.equal(scene.textures.length,textures+1,'the outgoing shader still has its map');
  for(let i=0;i<400;i++)step(false);
  assert.equal(scene.textures.length,textures);
  step();step(true,false);
  assert.equal(view.stats().live,false);
});
test('departed ships and dispose release their records, observers and textures',async t=>{
  const {scene,ship,view,step}=setup(t);
  const counts=()=>[scene.textures.length,scene.onBeforeRenderTargetsRenderObservable.observers.length,scene.onAfterActiveMeshesEvaluationObservable.observers.length];
  step();
  assert.equal(view.stats().roots,1);
  ship.dispose();step();
  assert.equal(view.stats().roots,0);
  const [textures,targets,evaluated]=counts();
  view.dispose();view.dispose();
  await new Promise(resolve=>setTimeout(resolve,5)); // Babylon drops removed observers on the next tick
  assert.deepEqual(counts(),[textures-1,targets-1,evaluated-1]);
});
test('the shader hooks touch the sun, the skylight and the planet glow alone',t=>{
  const {scene,hull}=setup(t);
  receiveSunShadows(hull.parent);
  const code=hull.material.pluginManager.getPlugin('Sun shadows').getCustomCode('fragment');
  const [sun,glow,sky]=Object.keys(code).filter(k=>k.startsWith('!')).map(k=>new RegExp(k.slice(1)));
  const slot=n=>lightFragment.shader.replaceAll('{X}',String(n));
  assert.ok(sun.test(slot(0)) && !sun.test(slot(1)));
  assert.ok(sky.test(slot(1)) && !sky.test(slot(0)) && !sky.test(slot(2)));
  assert.ok(glow.test(slot(2)) && !glow.test(slot(0)) && !glow.test(slot(1)));
});

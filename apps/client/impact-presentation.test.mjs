import test from 'node:test';
import assert from 'node:assert/strict';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {weapons} from '../../packages/sim/flight-content.mjs';
import {weaponClass} from './weapon-feel.mjs';
import {contactRadius,contactStyle,ejectAxis} from './impact-presentation.mjs';
import {createWeaponDischarge} from './weapon-discharge.js';

function fixture(t,options={}){
  const engine=new NullEngine(),scene=new Scene(engine);
  t.after(()=>{scene.dispose();engine.dispose();});
  engine.createCanvas=(width,height)=>({width,height,getContext:()=>({
    createRadialGradient:()=>({addColorStop(){}}),fillRect(){},
    createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){},
  })});
  const fx=createWeaponDischarge(scene,{random:()=>.4,...options});
  const camera={position:new Vector3(0,0,-20),getDirectionToRef:(axis,out)=>out.copyFrom(axis)};
  return {scene,fx,step:dt=>fx.frame(dt,camera)};
}

test('distant impacts keep an angular floor with room for local fire during a fleet burst',t=>{
  const size=(d,own)=>contactRadius(d,.88,720,own,.5);
  assert.equal(size(6000,true),2*size(3000,true));
  assert.ok(size(3000,true)>size(3000,false));
  const {scene,fx,step}=fixture(t),point={x:0,y:0,z:6000},meshes=scene.meshes.length;
  const hit=own=>fx.impact(weapons.lumen,point,{distance:6000,layer:'armor',own});
  for(let i=0;i<100;i++)hit(false);
  const capped=fx.liveParticles;
  assert.ok(capped>0&&capped<100);
  hit(true);
  assert.equal(fx.liveParticles,capped+1);
  assert.equal(scene.meshes.length,meshes);
  step(.5);
  assert.equal(fx.liveParticles,0);
  hit(false);assert.equal(fx.liveParticles,1);
});

test('weapon families have distinct contacts and oblique fire ejects metal downrange',t=>{
  const {fx,step}=fixture(t);
  const point={x:1,y:0,z:0},normal={x:0,y:1,z:0},origin={x:0,y:1,z:0};
  const axis=ejectAxis(normal,point,origin);
  assert.ok(axis.x>0&&axis.y>0);
  assert.deepEqual(ejectAxis(normal,point),normal);
  const styles=new Set();
  for(const id of ['lumen','shadowSlicer','vorlonTransportBeam','rangerNeutron','tungstenRail']){
    assert.ok(weapons[id],id);
    styles.add(contactStyle(id,weaponClass(weapons[id])));
    fx.hit(weapons[id],point,{layer:'armor',normal,origin,id});
    assert.ok(fx.liveParticles>0);step(5);
  }
  assert.equal(styles.size,5);
});

test('an uninterrupted cut moves with the hull, stops on a missed sample and clears on disposal',t=>{
  const glowMeshes=[];
  const {scene,fx,step}=fixture(t,{glow:{add:mesh=>glowMeshes.push(mesh)}}),hull=new TransformNode('target',scene);
  const sample=(x,tick)=>fx.scar(weapons.rangerNeutron,hull,[x,x,0],'beam',tick);
  sample(1,1);sample(1.15,5);
  assert.equal(fx.liveParticles,1,'dwell does not stack more molten spots');
  sample(1.5,9);
  sample(3,17);sample(90,21);
  assert.equal(fx.liveParticles,4);
  const scars=scene.getMeshByName('beam cut scars');
  assert.ok(!glowMeshes.includes(scars));
  const centre=()=>{
    hull.computeWorldMatrix(true);step(.04);
    const points=scars.getVerticesData('position');
    const tilt=i=>Math.abs(points[i*12+1]-points[i*12+4]);
    assert.ok(tilt(1)>0,'small movements eventually join into a diagonal line');
    assert.equal(tilt(2),0,'a missed sample leaves a spot');
    assert.equal(tilt(3),0,'a jump leaves a spot');
    return (points[12]+points[15]+points[18]+points[21])/4;
  };
  const start=centre();
  hull.position.x=10;
  assert.ok(Math.abs(centre()-start-10)<.001);
  hull.dispose();step(.04);assert.equal(fx.liveParticles,0);
});

test('a close beam penetration clears its contact flash ahead of the cooling scar',t=>{
  const {scene,fx,step}=fixture(t),hull=new TransformNode('target',scene);
  const weapon=weapons.rangerNeutron,point={x:1,y:0,z:0};
  fx.impact(weapon,point,{layer:'hull',distance:100});
  assert.equal(fx.liveParticles,1);
  fx.scar(weapon,hull,[1,0,0],'beam',1);
  fx.scar(weapon,hull,[2,0,0],'beam',5);
  step(.4);
  assert.ok(!scene.getMeshByName('weapon discharge glow').isEnabled());
  assert.ok(scene.getMeshByName('beam cut scars').isEnabled());
  step(5);
  assert.equal(fx.liveParticles,0);
});

test('only close own scars project and a projection miss breaks the line',t=>{
  const surface={},normal=new Vector3(0,0,-1),projected=[];
  const {scene,fx,step}=fixture(t,{projectScar:(_target,local)=>{
    projected.push(local);
    if(local[0]!==1.5)return {local,surface,normal};
  }});
  const hull=new TransformNode('target',scene),weapon=weapons.rangerNeutron;
  const sample=(x,tick,own=true,distance=50)=>fx.scar(weapon,hull,[x,x,0],'beam',tick,distance,own);
  sample(1,1);sample(1.5,5);sample(2,9);
  assert.equal(fx.liveParticles,2);
  step(.1);
  const p=scene.getMeshByName('beam cut scars').getVerticesData('position');
  assert.equal(p[13],p[16],'the second mark is a spot, with no ribbon across the missed plate');
  sample(3,13,false);sample(4,17,true,1200);
  assert.equal(projected.length,3);
});

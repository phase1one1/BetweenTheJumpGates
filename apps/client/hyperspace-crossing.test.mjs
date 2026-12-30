// Entering and leaving hyperspace: what must not change (shaders), what must end (the white cover) and what must be ready before (the scene).
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {DirectionalLight} from '@babylonjs/core/Lights/directionalLight.js';
import {HemisphericLight} from '@babylonjs/core/Lights/hemisphericLight.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder.js';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {blendGlow,createEnvironmentLighting} from './environment-lighting.js';
import {COVER_FADE,COVER_HOLD,createCoverClock} from './hyper-cover.js';
import {createHyperspacePreparer,rideAhead} from './hyperspace-prepare.mjs';
import {BEAM_REACH,layBeam} from './hyperspace-beam.js';
import {keepStretchShader,transitVisual} from './transit-visual.mjs';
import {createBendMap} from '../../packages/sim/hyperspace-bends.mjs';

function space(t){
  const engine=new NullEngine(),scene=new Scene(engine);
  t.after(()=>{scene.dispose();engine.dispose();});
  const key=new DirectionalLight('sun',new Vector3(-.5,-.7,.35),scene),eclipse=new DirectionalLight('eclipsed sun',key.direction.clone(),scene);
  const fill=new HemisphericLight('fill',Vector3.Up(),scene);
  key.intensity=2.1;
  const planet=MeshBuilder.CreateSphere('planet',{},scene),atmosphere=MeshBuilder.CreateSphere('air',{},scene);
  const lighting=createEnvironmentLighting(scene,{planet,atmosphere,fill,key,eclipse,nearbyRoots:()=>[]});
  const root=new TransformNode('ship',scene),hull=MeshBuilder.CreateBox('hull',{},scene);
  hull.parent=root;hull.material=new StandardMaterial('paint',scene);root.position.set(1e6,1e6,1e6);
  const frame=(system,hyper,ride)=>lighting.frame(system,Vector3.ZeroReadOnly,hyper?null:root,.1,hyper,ride);
  // What picks a hull's shader: the fog mode, and which lights reach it in which order.
  const shader=()=>[scene.fogMode,...hull.lightSources.map(light=>light.name)].join();
  return {scene,key,fill,frame,shader};
}

test('a crossing changes no hull shader, neither on the way in nor on the way out',t=>{
  for(const [from,to] of [['epsilon','narn'],['narn','epsilon'],['narn','minbar'],['epsilon','epsilon']]){
    const {scene,frame,shader}=space(t);
    frame(from,false);frame(from,false);
    const before=shader();
    assert.equal(scene.fogDensity,0,'no fog in ordinary space');
    const ride={destination:to,glow:{x:0,y:0,z:-1,r:1,g:.4,b:.3,level:1}};
    for(let i=0;i<8;i++){frame(from,true,ride);assert.equal(shader(),before,from+' to '+to+', going in');}
    for(let i=0;i<60;i++)frame(from,true,ride);
    const riding=shader();
    for(let i=0;i<8;i++){frame(to,false);assert.equal(shader(),riding,from+' to '+to+', coming out');}
  }
});

test('the stretch of a jump needs no other shader than the hull at rest',t=>{
  const engine=new NullEngine(),scene=new Scene(engine);t.after(()=>{scene.dispose();engine.dispose();});
  const root=new TransformNode('ship',scene),part=MeshBuilder.CreateBox('part',{},scene);part.parent=root;
  const uneven=()=>{root.computeWorldMatrix(true);part.computeWorldMatrix(true);return part.nonUniformScaling;};
  keepStretchShader(root.scaling);keepStretchShader(root.scaling);
  const base=root.scaling.clone();
  assert.equal(uneven(),true);assert.ok(Math.abs(base.z-1)<1e-4,'nobody can see it');
  for(const [phase,remaining] of [['crossing',2.2],['crossing',1],['crossing',0],['arriving',2.2],['arriving',.5],['arriving',0]]){
    const look=transitVisual({phase,remaining});
    root.scaling.set(base.x*look.squeeze,base.y*look.squeeze,base.z*look.stretch);
    assert.equal(uneven(),true,phase+' '+remaining);
  }
});

test('the light of ordinary space comes back exactly',t=>{
  const {key,fill,frame}=space(t),read=()=>[key.intensity,...key.diffuse.asArray(),...key.direction.asArray(),fill.intensity,...fill.diffuse.asArray(),...fill.groundColor.asArray(),...fill.direction.asArray()];
  frame('epsilon',false);
  const before=read();
  for(let i=0;i<30;i++)frame('epsilon',true,{destination:'epsilon',glow:{x:1,y:0,z:0,r:1,g:.4,b:.3,level:i%2}});
  assert.notDeepEqual(read(),before);
  frame('epsilon',false);
  read().forEach((value,i)=>assert.ok(Math.abs(value-before[i])<1e-6,'value '+i));
});

test('a glow in the clouds lights the flank that faces it, in its own colour',()=>{
  const lane={sky:[.12,.03,.03],ground:[.04,.01,.01]},shine=(lit,n)=>lit.diffuse.map((d,i)=>{const k=.5+.5*(n[0]*lit.direction[0]+n[1]*lit.direction[1]+n[2]*lit.direction[2]);return lit.ground[i]+(d-lit.ground[i])*k;});
  const dark=blendGlow(lane,[0,0,0],{x:0,y:0,z:0});
  assert.deepEqual(shine(dark,[0,1,0]).map(v=>+v.toFixed(6)),lane.sky);assert.deepEqual(shine(dark,[0,-1,0]).map(v=>+v.toFixed(6)),lane.ground);
  const flash=blendGlow(lane,[1,.4,.3],{x:-4,y:0,z:0}),near=shine(flash,[-1,0,0]),far=shine(flash,[1,0,0]);
  assert.ok(near[0]>far[0]*4,'the far flank stays dark');
  assert.ok(near[0]>near[1] && near[1]>near[2],'red-orange');
  assert.ok([...flash.diffuse,...flash.ground].every(v=>v>=0 && Number.isFinite(v)));
});

test('the cover holds until the arrival is ready, clears, and never outlasts its limit',()=>{
  const run=(readyAt,dt=1/60)=>{const clock=createCoverClock();clock.show(.9);clock.leave(true);let t=0;const seen=[clock.level];
    while(clock.holding && t<9){clock.step(dt,t>=readyAt);t+=dt;seen.push(clock.level);}return {t,seen};};
  const quick=run(0),late=run(.5),never=run(Infinity);
  assert.equal(quick.seen[0],1);assert.equal(quick.seen[1],1,'the first frame is covered');
  assert.ok(Math.abs(quick.t-COVER_FADE)<.08,'ready at once: only the fade, '+quick.t);
  assert.ok(Math.abs(late.t-.5-COVER_FADE)<.08);
  assert.ok(never.t<COVER_HOLD+COVER_FADE+.08,'an arrival that never gets ready: '+never.t);
  for(const {seen} of [quick,late,never]){assert.equal(seen.at(-1),0);seen.reduce((a,b)=>{assert.ok(b<=a);return b;});}
  const clock=createCoverClock();clock.leave(true);clock.step(.7,false);clock.step(.5,false);assert.equal(clock.level,1);clock.step(.5,true);
  assert.ok(clock.level>.8,'one long frame does not swallow the fade');
});

test('no cover is left behind with reduced motion, or when the ride ends without an exit',()=>{
  const clock=createCoverClock();
  clock.show(.4);clock.leave(false);
  assert.equal(clock.level,0);assert.equal(clock.holding,false);
  clock.leave(true);clock.show(0);
  assert.equal(clock.holding,false,'a new ride takes the cover back');
});

test('the scene is built a step at a time in calm frames before the ride, and the rest at once if the ride begins early',()=>{
  let done=0;
  const make=()=>createHyperspacePreparer({start:function*(){for(let i=0;i<5;i++){done++;yield;}return 'scene';}});
  let maker=make();
  for(let now=0;now<5000;now+=16)maker.frame(null,now,16);
  assert.equal(done,0,'no ride ahead, no work');
  let most=0;
  for(let now=0;now<5000;now+=16){const was=done;maker.frame('soon',now,16);most=Math.max(most,done-was);}
  assert.equal(most,1);assert.ok(maker.ready);assert.equal(maker.take(),'scene');
  done=0;maker=make();
  for(let now=0;now<700;now+=70)maker.frame('soon',now,70);
  assert.ok(done<=1,'busy frames are left alone');
  assert.equal(maker.take(),'scene');assert.equal(done,5);
  const errors=[];let fail=true;
  maker=createHyperspacePreparer({start:function*(){if(fail){fail=false;throw Error('lost');}return 'scene';},onError:error=>errors.push(error.message)});
  for(let now=0;now<900;now+=16)maker.frame('now',now,16);
  assert.deepEqual(errors,['lost']);assert.equal(maker.take(),'scene','the ride still gets its scene');
});

test('a ride is ahead once a course is set, at a berth and in the gate',()=>{
  const state=(pilot,rest)=>({pilots:[{id:'a',...pilot}],...rest});
  assert.equal(rideAhead(state({}),'a'),null);
  assert.equal(rideAhead(state({},{course:{next:{id:'narn',hops:3}}}),'a'),'soon');
  assert.equal(rideAhead(state({docked:true}),'a'),'soon');
  assert.equal(rideAhead(state({jump:{phase:'charging'}}),'a'),'now');
  assert.equal(rideAhead(state({jump:{phase:'arriving'}}),'a'),null);
  assert.equal(rideAhead(state({},{hyper:{}}),'a'),null);
});

test('the beam follows the bend map in small, even turns',()=>{
  const map=createBendMap([0,4400,8800,13200],[0,.6,-.5,0],1200),rows=113,points=new Float32Array(rows*6),runs=new Float32Array(rows*6);
  const base=layBeam(map,3000,points,runs,rows,40);
  assert.ok((rows-1)*40>=BEAM_REACH+880);
  for(let i=0;i<rows;i++){
    const at=map.place(0,0,3000+i*40);
    assert.ok(Math.hypot(points[i*6]+base.x-at.x,points[i*6+2]+base.z-at.z)<.01);
    assert.ok(Math.abs(Math.hypot(runs[i*6],runs[i*6+2])-1)<1e-6);
    if(i)assert.ok(runs[i*6]*runs[i*6-6]+runs[i*6+2]*runs[i*6-4]>Math.cos(.03),'no corner at '+i);
  }
});

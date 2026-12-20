import test from 'node:test';
import assert from 'node:assert/strict';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
import {registerTransitHull} from './gate-crossing.js';
import {vortexPlane} from './transit-plane.mjs';
import {createPropulsionWash,driveBank,PROPULSION_WASH_LIMIT} from './propulsion-wash.js';
import {createShipEffects} from './ship-effects.js';
import {DRIVE,FULL} from './propulsion-detail.mjs';
import {driveSockets,PLUME_SOCKET_OFFSET,plumeLength,plumeWidth} from '../../packages/sim/drive-plume.mjs';
import {reactorSpillPlan} from './reactor-spill.mjs';
import {applyHullFinish,updateHullReflection} from './hull-finish.js';

test('real Meridian thrust lights nearby paint from between the engines only at high quality',t=>{
  const engine=new NullEngine(),scene=new Scene(engine),wash=createPropulsionWash(scene);
  t.after(()=>{wash.dispose();engine.dispose();});
  const root=new TransformNode('ship',scene),paint=new StandardMaterial('sibling paint',scene);
  root.position.x=32;root.computeWorldMatrix(true);
  const update=createShipEffects(scene,{wash})(root,'meridian');
  applyHullFinish(paint);
  const coat=paint.pluginManager.getPlugin('flight hull finish');
  const sent={},effect={setFloat4:(key,...v)=>{sent[key]=v;},setFloat3:(key,...v)=>{sent[key]=v;}};
  updateHullReflection(scene,null,null,null);
  function draw(quality,thrust,hot=false){
    wash.begin(Vector3.Zero(),quality);update(thrust,1,undefined,0,{},hot);wash.end();
    coat.hardBindForSubMesh(null,scene,engine,{effect});
    return sent.hullDrive;
  }
  const [x,,z,inverseRangeSq]=draw('high',1);
  assert.ok(Math.abs(x-32)<.01&&z<0&&inverseRangeSq>0);
  const blue=sent.driveTint[2];
  draw('high',1,true);assert.ok(sent.driveTint[2]>blue);
  assert.equal(draw('medium',1)[3],0);
  assert.equal(draw('low',1)[3],0);
  assert.ok(draw('high',-1)[2]>0);
  assert.equal(draw('high',0)[3],0);
  root.gateCut=[1,0,0,50];assert.equal(draw('high',1)[3],0);
  assert.equal(scene.lights.length,0);
});

test('plasma starts on the surveyed socket, ignites, boosts, coasts, idles and powers down',t=>{
  const engine=new NullEngine(),scene=new Scene(engine),root=new TransformNode('pilot',scene);
  t.after(()=>{scene.dispose();engine.dispose();});
  let quality='high';
  const mount=createShipEffects(scene,{quality:()=>quality}),update=mount(root,'meridian');
  const drives=root.getChildMeshes().filter(m=>m.name==='drive exhaust');
  const collars=root.getChildMeshes().filter(m=>m.name==='drive nozzle'&&m.position.z<0);
  const [plume,twin]=drives,[x,y,z,diameter]=driveSockets('meridian')[0][0];
  assert.deepEqual(plume.position.asArray(),[x,y,z-PLUME_SOCKET_OFFSET]);
  assert.equal(plume.geometry,twin.geometry);
  assert.notEqual(plume.metadata.phase,twin.metadata.phase);
  function step(thrust,dt,boost=false,detail=FULL,powered=true){
    update(thrust,dt,undefined,0,undefined,boost,detail,powered);
  }
  const glow=()=>collars[0].metadata.cowlLight[2];
  step(0,1);
  const idle=glow();
  assert.ok(idle>0 && !plume.isEnabled());
  step(0,.85);
  assert.notEqual(glow(),idle);
  step(1,.05);
  const ignition=plume.metadata.ignition;
  assert.ok(ignition>0 && plume.isEnabled());
  step(1,1);
  const {clock,intensity}=plume.metadata;
  assert.equal(plume.metadata.ignition,0);
  assert.ok(glow()>idle);
  assert.ok(Math.abs(plume.scaling.z-plumeLength(diameter,1,0,false))<.001);
  assert.ok(Math.abs(plume.scaling.x-diameter*plumeWidth(1,0))<.001);
  step(1,1,true);
  assert.ok(plume.scaling.z>plumeLength(diameter,1,0,false) && plume.metadata.intensity>intensity && plume.metadata.clock>clock);
  step(0,.05);
  assert.ok(plume.isEnabled() && plume.metadata.intensity>0);
  step(0,1);
  assert.ok(!plume.isEnabled() && glow()>0 && Math.abs(glow()-idle)<.02);
  quality='medium';step(1,.1);assert.equal(plume.metadata.detail,1);
  step(1,.1,false,DRIVE);assert.equal(plume.metadata.detail,0);
  step(1,.001,false,FULL,false);
  assert.ok(!plume.isEnabled() && glow()===0);
  root.dispose();
  const replacement=new TransformNode('replacement',scene);
  // A factory must rebuild its shared geometry after the last hull releases it.
  assert.equal(scene.meshes.length,0);
  mount(replacement,'meridian')(1,1);
  assert.ok(replacement.getChildMeshes().some(m=>m.name==='drive exhaust'&&m.isEnabled()&&m.getTotalVertices()>0));
});

test('hull families light their collars and distant plumes in the same palette',t=>{
  const engine=new NullEngine(),scene=new Scene(engine),wash=createPropulsionWash(scene);
  t.after(()=>{wash.dispose();scene.dispose();engine.dispose();});
  const mount=createShipEffects(scene,{wash});
  const profiles=[['aurora','blue'],['frazi','cyan'],['sentri','amber'],['nial','violet'],
    ['sky_serpent','teal'],['kestrel','yellow',true],['meridian','pale']];
  const paletteChecks={
    blue:([r,g,b])=>b>g*2&&g>r*4,
    cyan:([r,g,b])=>b>g&&g>b*.8&&g>r*5,
    amber:([r,g,b])=>r>g*2&&g>b*5,
    violet:([r,g,b])=>b>r*2&&r>g,
    teal:([r,g,b])=>g>b&&b>r*5,
    yellow:([r,g,b])=>r>g&&g>r*.5&&g>b*5,
    pale:([r,g,b])=>b>g&&g>r&&r>b*.2,
  };
  const mesh=scene.getMeshByName('pooled propulsion wash'),distantSlot=PROPULSION_WASH_LIMIT*9*4;
  for(const [id,color,isRaider] of profiles){
    const root=new TransformNode(id,scene);
    const near=mount(root,id,undefined,undefined,isRaider);
    root.computeWorldMatrix(true);
    wash.begin(Vector3.Zero(),'high');near(1,1);wash.end();
    assert.ok(paletteChecks[color](driveBank(scene).tint),id+' virtual light');
    const collar=root.getChildMeshes().find(m=>m.name==='drive nozzle'&&m.position.z<0);
    assert.ok(paletteChecks[color](collar.metadata.cowlLight),id+' cowling');
    near(0,1,undefined,0,undefined,false,DRIVE);
    wash.begin(Vector3.Zero(),'high');near.distant(1,undefined,1,1);wash.end();
    assert.equal(wash.stats.distant,1);
    assert.ok(paletteChecks[color](mesh.getVerticesData('color').slice(distantSlot,distantSlot+3)),id+' distant plume');
    root.dispose();
  }
});

test('large separated nacelles keep the shared hull light near one engine',t=>{
  const engine=new NullEngine(),scene=new Scene(engine),wash=createPropulsionWash(scene);
  t.after(()=>{wash.dispose();scene.dispose();engine.dispose();});
  const root=new TransformNode('Sun Hawk',scene),update=createShipEffects(scene,{wash})(root,'sun-hawk');
  wash.begin(new Vector3(-29,0,12),'high');update(1,1);wash.end();
  const bank=driveBank(scene);
  assert.ok(bank.position.x<-20 && bank.position.z>0 && bank.strength>0);
});

test('shared engine materials clip only the crossing ship and pooled light resumes when clear',()=>{
  const engine=new NullEngine(),scene=new Scene(engine),wash=createPropulsionWash(scene);
  try{
    const material=new StandardMaterial('shared drive light',scene);
    const ships=['jumping','local'].map(id=>{
      const root=new TransformNode(id,scene),mesh=new Mesh(id+' engine',scene);
      mesh.parent=root;mesh.material=material;
      registerTransitHull(root);root.computeWorldMatrix(true);
      return {root,mesh};
    });
    const plugin=material.pluginManager.getPlugin('Hyperspace crossing');
    const bind=({mesh})=>{
      let values;
      plugin.hardBindForSubMesh(null,scene,engine,{getMesh:()=>mesh,effect:{setFloat4:(name,...args)=>{values=args;}}});
      return values;
    };
    const spot={x:0,y:0,z:0,diameter:1,ux:1,uy:0,uz:0,vx:0,vy:1,vz:0};
    const draw=()=>{
      wash.begin(Vector3.Zero(),'high');
      for(const {root} of ships)wash.submit(root,spot,1);
      wash.end();return wash.stats.active;
    };
    const [jumping,local]=ships;
    jumping.root.vortexCut=vortexPlane({x:0,y:5,z:10,kind:'depart'},.7,.2);
    assert.deepEqual(bind(jumping),jumping.root.vortexCut);
    assert.deepEqual(bind(local),[0,0,0,0]);
    assert.equal(draw(),1);
    jumping.root.vortexCut=null;
    assert.deepEqual(bind(jumping),[0,0,0,0]);
    assert.equal(draw(),2);
  }finally{wash.dispose();engine.dispose();}
});

test('shared plasma shader binds each rendered ship’s own gate or vortex plane',t=>{
  const engine=new NullEngine(),scene=new Scene(engine);
  t.after(()=>{scene.dispose();engine.dispose();});
  const mount=createShipEffects(scene);
  const makeDrive=id=>{
    const root=new TransformNode(id,scene);
    mount(root,'meridian')(1,1);
    return root.getChildMeshes().find(m=>m.name==='drive exhaust');
  };
  const first=makeDrive('first'),second=makeDrive('second');
  assert.equal(first.material,second.material);
  const sent={};
  first.material.getEffect=()=>({
    setFloat4:(key,...v)=>{sent[key]=v;},
    setFloat3(){},
    setFloat2(){},
  });
  const bind=mesh=>{
    mesh.material.onBindObservable.notifyObservers(mesh);
    return sent.gateCut;
  };
  first.parent.gateCut=[1,0,0,50];
  second.parent.vortexCut=vortexPlane({x:0,y:5,z:10,kind:'depart'},.7,.2);
  assert.deepEqual(bind(first),first.parent.gateCut);
  assert.deepEqual(bind(second),second.parent.vortexCut);
  first.parent.gateCut=null;
  assert.deepEqual(bind(first),[0,0,0,0]);
});

test('reactor spill is bounded, local, quality-aware and rejects bad input',()=>{
  assert.equal(reactorSpillPlan(100,0,'low'),null);
  assert.equal(reactorSpillPlan(100,10000,'high'),null);
  assert.equal(reactorSpillPlan(NaN,0),null);
  const near=reactorSpillPlan(500,20,'high'),far=reactorSpillPlan(500,300,'high');
  assert.ok(near.peak>far.peak&&near.range<=650&&near.seconds<1);
  assert.ok(reactorSpillPlan(500,20,'medium').peak<near.peak);
  assert.ok(reactorSpillPlan(90,20,'high').seconds<near.seconds);
  const distant=reactorSpillPlan(500,6000,'high');
  assert.equal(distant.range,near.range,'light remains local to the explosion');
  assert.ok(distant.peak>0 && distant.peak<near.peak && distant.seconds<near.seconds);
  assert.ok(reactorSpillPlan(500,6700,'high').peak<distant.peak);
  assert.equal(reactorSpillPlan(500,6000,'low'),null);
});

test('one shared wash mesh honors quality and distance limits and disposes cleanly',()=>{
  const engine=new NullEngine(),scene=new Scene(engine),wash=createPropulsionWash(scene),root=new TransformNode('ship',scene);
  const spot={x:0,y:0,z:0,diameter:1,ux:1,uy:0,uz:0,vx:0,vy:1,vz:0};
  root.computeWorldMatrix(true);
  wash.begin(Vector3.Zero(),'low');for(let i=0;i<30;i++)wash.submit(root,spot,1);wash.end();
  assert.equal(wash.stats.active,4);assert.equal(wash.stats.allocated,PROPULSION_WASH_LIMIT);
  wash.begin(Vector3.Zero(),'medium');for(let i=0;i<30;i++)wash.submit(root,spot,1);wash.end();assert.equal(wash.stats.active,8);
  wash.begin(Vector3.Zero(),'high');for(let i=0;i<30;i++)wash.submit(root,spot,1);wash.end();assert.equal(wash.stats.active,16);
  wash.begin(new Vector3(1000,0,0),'high');wash.submit(root,spot,1);wash.end();assert.equal(wash.stats.active,0);
  wash.begin(Vector3.Zero(),'high');wash.submit(root,spot,0);wash.end();assert.equal(wash.stats.active,0);
  wash.dispose();assert.equal(scene.getMeshByName('pooled propulsion wash'),null);engine.dispose();
});

test('drive, reverse, maneuver and overdrive submit only their active nozzle washes',()=>{
  const engine=new NullEngine(),scene=new Scene(engine),root=new TransformNode('ship',scene),submissions=[];
  const update=createShipEffects(scene,{wash:{submit(_root,spot,level,hot){submissions.push({spot,level,hot});}}})(root,'meridian');
  update(0,1);assert.equal(submissions.length,0);
  update(1,1,undefined,0,{},true);assert.equal(submissions.length,2);assert.ok(submissions.every(entry=>entry.hot&&entry.spot.z<0));
  submissions.length=0;update(-1,1);assert.equal(submissions.length,2);assert.ok(submissions.every(entry=>entry.spot.z>0));
  submissions.length=0;update(0,1,[1,0,0,0,0]);assert.equal(submissions.length,2);assert.ok(submissions.every(entry=>entry.spot.x<0));
  submissions.length=0;update(0,1);assert.equal(submissions.length,0);
  engine.dispose();
});

test('distant combat plumes use a fitted nozzle and share the bounded wash draw',t=>{
  const engine=new NullEngine(),scene=new Scene(engine),wash=createPropulsionWash(scene);
  t.after(()=>{wash.dispose();scene.dispose();engine.dispose();});
  const camera=Vector3.Zero(),root=new TransformNode('Meridian',scene);
  root.position.set(0,0,5000);
  const update=createShipEffects(scene,{wash})(root,'meridian',undefined,()=>{});
  const originalMeshes=scene.meshes.length;
  const draw=(quality,thrust,motion=[0,0,0,0,0],count=1)=>{
    wash.begin(camera,quality);
    for(let i=0;i<count;i++)update.distant(thrust,motion,6,1);
    wash.end();
    return wash.stats.distant;
  };
  const mesh=scene.getMeshByName('pooled propulsion wash');
  assert.equal(draw('high',0),0);
  assert.equal(draw('high',.5),1);
  const base=PROPULSION_WASH_LIMIT*9*3,positions=mesh.getVerticesData('position');
  assert.ok(positions[base]<0 && positions[base+2]<5000,'starts at an aft drive on an end-on view');
  assert.equal(draw('high',-.5),1);
  assert.ok(mesh.getVerticesData('position')[base+2]>5000,'uses the bow reverse socket');
  assert.equal(draw('high',0,[1,0,0,0,0]),1);
  assert.ok(mesh.getVerticesData('position')[base]<0,'uses a steering port opposite applied thrust');
  assert.equal(draw('low',.5,undefined,20),2);
  assert.equal(draw('medium',.5,undefined,20),4);
  assert.equal(draw('high',.5,undefined,20),6);
  assert.equal(scene.meshes.length,originalMeshes);
  assert.equal(scene.lights.length,0);
  root.gateCut=[1,0,0,50];
  assert.equal(draw('high',.5),0);
  assert.equal(mesh.isEnabled(),false);
});

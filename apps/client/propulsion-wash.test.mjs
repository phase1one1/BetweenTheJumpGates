import test from 'node:test';
import assert from 'node:assert/strict';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {FreeCamera} from '@babylonjs/core/Cameras/freeCamera.js';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
import {registerTransitHull} from './gate-crossing.js';
import {vortexPlane} from './transit-plane.mjs';
import {createPropulsionWash,driveBank,PROPULSION_WASH_LIMIT} from './propulsion-wash.js';
import {createShipEffects} from './ship-effects.js';
import {DRIVE,FULL} from './propulsion-detail.mjs';
import {driveHeft,flameLength,flameLevel,flameWidth,plumeShare,pointShare} from './drive-look.mjs';
import {viewPixel} from './beam-range.mjs';
import {driveSockets,PLUME_SOCKET_OFFSET,plumeLength} from '../../packages/sim/drive-plume.mjs';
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
  const [plume,twin]=drives,[x,y,z]=driveSockets('meridian')[0][0];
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
  const full=plume.scaling.clone();
  step(.3,1);
  assert.ok(plume.scaling.z<full.z && plume.scaling.x<full.x && plume.metadata.intensity<intensity,'the flame follows the throttle');
  step(1,1);
  step(1,1,true);
  assert.ok(plume.scaling.z>full.z && plume.scaling.x>full.x && plume.metadata.intensity>intensity && plume.metadata.clock>clock);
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
    wash.begin(new Vector3(0,0,-5000),'high');near.distant(1,undefined,40,1);wash.end();
    assert.equal(wash.stats.distant,1);
    assert.ok(paletteChecks[color](mesh.getVerticesData('color').slice(distantSlot,distantSlot+3)),id+' distant plume');
    root.dispose();
  }
});

test('a bigger ship burns a bigger flame, and a dead drive burns none',()=>{
  const flame=(id,level,surge=0,reverse=false)=>{
    const sockets=driveSockets(id),anchors=sockets.flat(),heft=driveHeft(anchors),diameter=sockets[0][0][3],shown=flameLevel(level,heft);
    return {length:flameLength(diameter,shown,surge,reverse,heft),width:flameWidth(diameter,shown,surge,heft),burning:plumeLength(diameter,level,surge,reverse),diameter};
  };
  const ladder=['sentri','aurora','bulk-freighter','omega'].map(id=>flame(id,.6));
  for(let i=1;i<ladder.length;i++)assert.ok(ladder[i].length>ladder[i-1].length && ladder[i].width>ladder[i-1].width);
  const fighter=flame('aurora',.6),capital=flame('octurion',.6);
  assert.ok(capital.length/capital.diameter>fighter.length/fighter.diameter,'more than its nozzles alone would give');
  for(const id of ['aurora','bulk-freighter','octurion','gquan']){
    const [idle,cruise,full,boost]=[flame(id,.1),flame(id,.6),flame(id,1),flame(id,1,1)];
    assert.ok(idle.length<cruise.length && cruise.length<full.length && full.length<boost.length,id);
    assert.ok(cruise.length>cruise.burning,id+' never burns past the end of the flame a pilot sees');
  }
  assert.equal(flameLevel(0,1),0);
  assert.equal(flameLevel(1,1),1);
});

test('the point of light and the plume change over without a gap or a dark step',t=>{
  for(const diameter of [.6,1.4,5.7,9.8,60]){
    let last=0;
    for(let metres=3500;metres>20;metres*=.97){
      const pixel=metres*.0013,point=pointShare(diameter,pixel),plume=plumeShare(diameter,pixel);
      assert.ok(point>=0 && point<=1 && plume>=0 && plume<=1);
      assert.ok(point+plume>=1,diameter+' m nozzle at '+metres);
      assert.ok(plume>=last-1e-9,'the plume only grows on approach');last=plume;
    }
    assert.ok(plumeShare(diameter,2.6)===0 && pointShare(diameter,2.6)===1,'plumes stop being drawn unseen');
  }
  const engine=new NullEngine(),scene=new Scene(engine),wash=createPropulsionWash(scene);
  t.after(()=>{wash.dispose();scene.dispose();engine.dispose();});
  const camera=new FreeCamera('eye',Vector3.Zero(),scene);camera.fov=.88;
  const root=new TransformNode('Octurion',scene),update=createShipEffects(scene,{wash})(root,'octurion',undefined,()=>{});
  const shine=metres=>{
    root.position.set(0,0,metres);root.computeWorldMatrix(true);camera.getViewMatrix(true);
    wash.begin(camera.position,'high');update(.6,1,undefined,0,undefined,false,DRIVE);
    update.distant(.6,[0,0,0,0,0],viewPixel(scene,root.position),1);wash.end();
    const plume=root.getChildMeshes().find(m=>m.name==='drive exhaust');
    return {points:wash.stats.distant,plume:plume.metadata.intensity,shown:plume};
  };
  const far=shine(2500),middle=shine(1000),near=shine(200),close={...near};
  assert.ok(far.points===4 && far.plume===0);
  assert.ok(middle.points===4 && middle.plume>0);
  assert.ok(close.points===0 && close.plume>middle.plume);
  update.dark=true;const dark=shine(200);update.dark=false;
  assert.ok(dark.plume>0&&dark.plume<close.plume*.4,'a ship that sails dark banks its drives');
  update.dark=true;assert.equal(shine(2500).points,0,'and shows no point of light far off');update.dark=false;shine(200);
  // The distance model hides the plume of a ship that is still winding down: its point must be there at once.
  close.shown.isVisible=false;
  assert.ok(shine(200).points>0);
  close.shown.isVisible=true;
  wash.begin(camera.position,'high');update(0,2,undefined,0,undefined,false,DRIVE);update.distant(0,[0,0,0,0,0],.3,1);wash.end();
  assert.ok(!close.shown.isEnabled() && wash.stats.distant===0,'a drive that is off stays dark');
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

test('distant drives use the fitted nozzles, need the stern in view and share the bounded wash draw',t=>{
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
  assert.ok(Math.abs(positions[base])<.01 && positions[base+2]<5000,'far off, the aft drives read as one point between them');
  root.rotation.y=Math.PI;
  assert.equal(draw('high',.5),0,'nose on, the hull hides its drive');
  root.rotation.y=Math.PI/2;
  assert.equal(draw('high',.5),1,'side on, the plume shows');
  root.rotation.y=0;
  wash.begin(camera,'high');update.distant(.5,[0,0,0,0,0],1,1);wash.end();
  assert.equal(wash.stats.distant,2,'closer in, each drive shows');
  root.rotation.y=Math.PI;
  assert.equal(draw('high',-.5),1);
  assert.ok(mesh.getVerticesData('position')[base+2]<5000,'uses the bow reverse socket');
  root.rotation.y=0;
  assert.equal(draw('high',0,[1,0,0,0,0]),1);
  const most=['low','medium','high'].map(quality=>draw(quality,.5,undefined,200));
  assert.ok(most[0]>=16 && most[0]<most[1] && most[1]<most[2] && most[2]<200,'a bounded number at every quality');
  assert.equal(scene.meshes.length,originalMeshes);
  assert.equal(scene.lights.length,0);
  root.gateCut=[1,0,0,50];
  assert.equal(draw('high',.5),0);
  assert.equal(mesh.isEnabled(),false);
});

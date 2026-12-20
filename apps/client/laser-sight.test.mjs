import test from 'node:test';
import assert from 'node:assert/strict';
import {Quaternion,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {FreeCamera} from '@babylonjs/core/Cameras/freeCamera.js';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {beamEnvelope,drawBeam,pulseSustainedBeam} from './ship-effects.js';
import {createWeaponShotFactory} from './weapon-shot-models.js';
import {weapons} from '../../packages/sim/flight-content.mjs';
import {launchFrame} from '../../packages/sim/flight-combat.mjs';
import {laneOriginOf,toLaneFrame} from './lane-origin.mjs';

test('short held beams keep a full-width plateau before collapsing at expiry',()=>{
  const span=weapons.vorlonTransportBeam.beamSeconds;
  assert.equal(beamEnvelope(span*.3,span),1);
  assert.equal(beamEnvelope(span*.6,span),1);
  assert.ok(beamEnvelope(span*.8,span)>.5);
  assert.ok(beamEnvelope(span*.9,span)<.5);
  const mesh={scaling:{}};
  pulseSustainedBeam(mesh,{age:span,span,id:1},span,false);
  assert.equal(mesh.scaling.x,0);
  assert.equal(mesh.scaling.y,0);
  const long=weapons.rangerPatrolNeutron.beamSeconds;
  assert.equal(beamEnvelope(long-.4,long),1);
  assert.ok(Math.abs(beamEnvelope(long-.175,long)-.5)<1e-6);
});

test('held beams reuse their gas material but keep independent motion and faction style',t=>{
  const engine=new NullEngine(),scene=new Scene(engine),make=createWeaponShotFactory(scene);
  t.after(()=>{scene.dispose();engine.dispose();});
  const held=weaponId=>({id:3,weaponId,primitive:'beam',sustained:true,age:.25,span:weapons[weaponId].beamSeconds});
  const shot=held('shadowSlicer'),a=make(shot),b=make(shot),sheath=m=>m.metadata.sustained.sheath;
  assert.equal(sheath(a).material,sheath(b).material);
  const {length:materials}=scene.materials;
  pulseSustainedBeam(a,shot,.25,false);
  b.metadata.strands.rotation.z=2;
  pulseSustainedBeam(b,shot,.95,true);
  assert.equal(b.metadata.strands.rotation.z,0);
  assert.ok(sheath(a).metadata.seconds>0);
  assert.equal(sheath(b).metadata.seconds,0);
  pulseSustainedBeam(a,shot,.7,false);
  assert.ok(sheath(a).metadata.seconds>.25);
  assert.equal(scene.materials.length,materials);
  const style=id=>sheath(make(held(id))).metadata.style;
  assert.notEqual(style('shadowSlicer'),style('rangerNeutron'));
  assert.notEqual(style('vorlonLance'),style('rangerNeutron'));
  for(const unique of ['vorlonLanceHead_eWeapon','rangerNeutronHead_eWeapon']){
    assert.equal(style(unique),style(weapons[unique].baseWeaponId));
  }
});

test('held ignition restarts on reuse and respects reduced motion',t=>{
  const engine=new NullEngine(),scene=new Scene(engine),make=createWeaponShotFactory(scene);
  t.after(()=>{scene.dispose();engine.dispose();});
  const shot={id:1,weaponId:'rangerNeutron',primitive:'beam',sustained:true,age:.06,span:1};
  const mesh=make(shot),layers=mesh.metadata.sustained,gas=layers.sheath.metadata;
  pulseSustainedBeam(mesh,shot,.06,false);
  assert.ok(gas.ignition>0);
  shot.age=.4;
  pulseSustainedBeam(mesh,shot,.4,false);
  assert.equal(gas.ignition,0);
  shot.age=.06;
  pulseSustainedBeam(mesh,shot,.9,true);
  assert.equal(gas.ignition,0);
  assert.ok(layers.reduced);
  pulseSustainedBeam(mesh,shot,1,false);
  assert.ok(gas.ignition>0);
  assert.ok(!layers.reduced);
});

test('brief Shadow cutters share a sheath and reset their ribbon pattern on reuse',t=>{
  const engine=new NullEngine(),scene=new Scene(engine),make=createWeaponShotFactory(scene);
  t.after(()=>{scene.dispose();engine.dispose();});
  const shot={id:23,weaponId:'shadowFighterRay',primitive:'beam',range:900,x:0,y:0,z:50,pitch:0,yaw:0};
  const mesh=make(shot),sheath=mesh.metadata.beam.sheath;
  assert.equal(sheath.material,make(shot).metadata.beam.sheath.material);
  assert.equal(sheath.metadata.style,make({...shot,weaponId:'shadowSlicer',sustained:true}).metadata.beam.sheath.metadata.style);
  const start=Vector3.Zero(),end=Vector3.Zero(),axis=Vector3.Zero();
  const pattern=()=>{drawBeam(mesh,shot,null,start,end,axis);return sheath.metadata.seconds;};
  const first=pattern();
  assert.equal(pattern(),first);
  shot.id++;
  assert.notEqual(pattern(),first);
  assert.equal(mesh.scaling.z,shot.range);
});

test('distant capital and held beams scale the existing layers and leave point defense alone',t=>{
  const engine=new NullEngine({renderWidth:1280,renderHeight:720}),scene=new Scene(engine),make=createWeaponShotFactory(scene);
  t.after(()=>{scene.dispose();engine.dispose();});
  scene.activeCamera=new FreeCamera('view',Vector3.Zero(),scene);
  scene.activeCamera.fov=.88;
  const start=Vector3.Zero(),end=Vector3.Zero(),axis=Vector3.Zero();
  for(const weaponId of ['omegaLaser','shadowSlicer','rangerNeutron','b5GridLaser','laserPointDefense']){
    const weapon=weapons[weaponId];
    const shot={id:3,weaponId,primitive:'beam',sustained:!!weapon.beamSeconds,age:.2,span:weapon.beamSeconds,
      x:-500,y:0,z:5500,yaw:Math.PI/2,pitch:0,range:1000};
    const mesh=make(shot),count=scene.meshes.length;
    drawBeam(mesh,shot,null,start,end,axis);
    if(shot.sustained)pulseSustainedBeam(mesh,shot,.2,true);
    assert.equal(scene.meshes.length,count);
    assert.equal(mesh.scaling.z,shot.range);
    const layers=mesh.metadata?.beam;
    if(weapon.pointDefense){assert.equal(layers,undefined);continue;}
    assert.ok(layers.core.scaling.x>1,weaponId);
    assert.ok(layers.sheath.scaling.x>1,weaponId);
    shot.z=300;
    drawBeam(mesh,shot,null,start,end,axis);
    if(shot.sustained)pulseSustainedBeam(mesh,shot,.2,true);
    assert.equal(layers.core.scaling.x,1);
    assert.equal(layers.sheath.scaling.x,1);
  }
});

test('laser flash tracks the displayed boresight throughout a rolling lateral turn',()=>{
  const owner={metadata:{hullId:'meridian'}};
  const shot={x:0,y:0,z:0,yaw:0,pitch:0,range:1080,muzzle:[-3,-1,7],sourceHullId:'meridian'};
  const mesh={position:new Vector3(),rotation:new Vector3(),scaling:new Vector3()};
  const start=new Vector3(),end=new Vector3(),axis=new Vector3();
  for(const t of [0,.03,.08,.15]){
    const pose={x:t*200,y:t*36,z:t*95,yaw:t*2,pitch:-t,roll:t*3};
    drawBeam(mesh,shot,owner,start,end,axis,pose);
    const muzzle=launchFrame(pose,shot.muzzle);
    for(const k of ['x','y','z']){
      assert.ok(Math.abs(start[k]-muzzle[k])<1e-6);
      assert.ok(Math.abs(end[k]-muzzle[k]-muzzle.direction[k]*shot.range)<1e-6);
    }
    assert.ok(Math.abs(mesh.scaling.z-shot.range)<1e-6);
  }
});

test('converged beams follow rendered muzzles and keep their server hit endpoints',()=>{
  const owner={metadata:{hullId:'meridian'}};
  const mesh={position:new Vector3(),rotation:new Vector3(),scaling:new Vector3()};
  const start=new Vector3(),end=new Vector3(),axis=new Vector3();
  const pose={x:6,y:3,z:18,yaw:.2,pitch:-.03,roll:.18};
  for(const muzzle of [[-3,-1,7],[4,-1,6]]){
    const [x,y,z]=muzzle,range=Math.hypot(x,y,439-z);
    const shot={x,y,z,yaw:Math.atan2(-x,439-z),pitch:Math.asin(-y/range),range,muzzle,sourceHullId:'meridian',focused:true};
    drawBeam(mesh,shot,owner,start,end,axis,pose);
    const rendered=launchFrame(pose,muzzle);
    for(const key of ['x','y','z'])assert.ok(Math.abs(start[key]-rendered[key])<1e-9);
    assert.ok(Vector3.Distance(end,new Vector3(0,0,439))<1e-9);
  }
});

test('confirmed pulses join the current drawn muzzle to the same local contact on a turning hull in lane space',t=>{
  const engine=new NullEngine(),scene=new Scene(engine);
  t.after(()=>{scene.dispose();engine.dispose();});
  const owner=new TransformNode('Meridian',scene),target=new TransformNode('Salt Jackal',scene);
  owner.metadata={hullId:'meridian'};
  owner.position.set(4,3,0);
  owner.rotationQuaternion=Quaternion.RotationYawPitchRoll(.1,-.05,-.15);
  const raw={x:0,y:0,z:48000,yaw:0,pitch:0,range:240,sourceHullId:'meridian',
    muzzle:[-3,-1,7],impact:true,contact:['target',2.5,1,-3]};
  const origin=laneOriginOf({laneFlight:true,z:48000}),shot=toLaneFrame(raw,origin);
  const mesh={position:new Vector3(),rotation:new Vector3(),scaling:new Vector3()};
  const start=new Vector3(),end=new Vector3(),axis=new Vector3();
  const localContact=new Vector3(...raw.contact.slice(1));
  const expectedStart=Vector3.TransformCoordinates(Vector3.FromArray(raw.muzzle),owner.computeWorldMatrix(true));
  for(const focused of [true,false]){
    for(const time of [0,.07,.15]){
      const rendered={x:160*time,y:3,z:242+30*time,yaw:2*time,pitch:time,roll:-3*time};
      target.position.set(rendered.x,rendered.y,rendered.z);
      target.rotation.set(-rendered.pitch,rendered.yaw,-rendered.roll);
      drawBeam(mesh,{...shot,focused},owner,start,end,axis,{x:0,y:0,z:0,yaw:-.2},target);
      const contact=launchFrame(rendered,localContact.asArray());
      const expectedEnd=new Vector3(contact.x,contact.y,contact.z);
      assert.ok(Vector3.Distance(start,expectedStart)<1e-6);
      assert.ok(Vector3.Distance(end,expectedEnd)<1e-6);
      assert.ok(Vector3.Distance(end,target.position)>1,'the point remains deliberately off centre');
      assert.ok(Math.abs(mesh.scaling.z-Vector3.Distance(start,end))<1e-6);
    }
  }
  const aim={x:4,y:0,z:0,yaw:-.2,pitch:0,roll:0};
  drawBeam(mesh,shot,owner,start,end,axis,aim);
  assert.deepEqual(end.asArray(),[0,0,240],'a missing hull falls back to the confirmed server contact in lane space');
  drawBeam(mesh,{...shot,impact:false},owner,start,end,axis,aim);
  assert.ok(end.x<-30,'the unconfirmed ray still follows the manually aimed muzzle');
});

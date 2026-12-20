import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3,Quaternion,Matrix} from '@babylonjs/core/Maths/math.vector.js';
import {shipBoxes} from '../../packages/sim/ship-boxes.mjs';
import {hullBound} from '../../packages/sim/compound-sweep.mjs';
import {chaseOffsets} from './chase-camera.mjs';
import {battleSubjects,battleHalfTan,createBattleCamera} from './battle-camera.js';

const aspect=1280/720, fov=.88, baseTan=Math.tan(fov/2);
const pilot=new Vector3(), local={hullId:'meridian'}, pilotRadius=hullBound(shipBoxes(local));
const chase=chaseOffsets(local);
const contact=(name,kind,hullId,faction,position,status)=>({
  name,kind,faction,position,status,radius:hullBound(shipBoxes({kind,hullId})),
});
const cargo=contact('Merchant','freighter','cargo','earth',new Vector3(0,0,4300));
const defender=contact('Escort','escort','starfury','earth',new Vector3(170,0,4260));
const pursuer=contact('Raider','escort','salt-jackal','outlaw',new Vector3(900,-210,3950),'Engaging Merchant');
const other=contact('Wingman','escort','salt-jackal','outlaw',new Vector3(590,0,4260),'Engaging Escort');

function rig(contacts,shotAspect=aspect){
  const camera=createBattleCamera({Vector3,Quaternion,Matrix},id=>contacts[id]);
  function frame(focus,weight=1,dt=1/60){
    const eye=new Vector3(0,chase.up,-chase.back),aim=new Vector3(0,chase.aimUp,chase.aimForward),up=Vector3.Up();
    const lens=camera.apply(eye,aim,up,pilot,pilotRadius,focus,weight,fov,shotAspect,dt);
    const view=Matrix.LookAtLH(eye,aim,up);
    const project=point=>Vector3.TransformCoordinates(point,view);
    return {eye,aim,lens,project,screen:(point)=>{
      const p=project(point),tan=Math.tan(lens/2);
      return {x:p.x/(p.z*tan*shotAspect),y:p.y/(p.z*tan),z:p.z};
    }};
  }
  return {camera,frame};
}
const cue=(position,...members)=>({x:position.x,y:position.y,z:position.z,members});

test('frames the freighter with its pursuer, then tracks the live combatants after it is lost',()=>{
  const focus=cue(cargo.position,'cargo','defender','pursuer','other');
  assert.deepEqual(battleSubjects([defender,pursuer,other,cargo],focus),[cargo,pursuer]);
  assert.deepEqual(battleSubjects([defender,other,cargo],focus),[cargo,other]);
  assert.deepEqual(battleSubjects([defender,cargo],focus),[cargo]);
  assert.deepEqual(battleSubjects([defender,pursuer],defender.position),[defender,pursuer]);

  const contacts={cargo,defender,pursuer,other};
  const {frame}=rig(contacts);
  const before=frame(focus);
  delete contacts.cargo;
  delete contacts.defender;
  delete contacts.other;
  let after=frame(focus);
  assert.ok(Math.abs(after.screen(pursuer.position).x)<Math.abs(before.screen(pursuer.position).x));
  assert.ok(Math.abs(after.screen(pursuer.position).x)>.01,'acquiring the survivor takes more than a frame');
  for(let i=0;i<40;i++)after=frame(focus);
  assert.ok(Math.abs(after.screen(pursuer.position).x)<.001);
});

test('a distant convoy and pursuer both fit while the optical lens clears the pilot hull',()=>{
  const {frame}=rig({cargo,pursuer});
  const shot=frame(cue(cargo.position,'cargo','pursuer'));
  const zoom=baseTan/Math.tan(shot.lens/2);
  assert.ok(zoom>=1.5 && zoom<=2.5+1e-8);
  for(const subject of [cargo,pursuer]){
    const p=shot.screen(subject.position);
    assert.ok(p.z>0 && Math.abs(p.x)<.76 && Math.abs(p.y)<.76);
  }

  const axial=rig({cargo}).frame(cue(cargo.position,'cargo'));
  assert.ok(axial.project(pilot).y<-pilotRadius);
  assert.ok(Math.abs(axial.screen(cargo.position).y)<.001);
});

test('widens for a tall viewport, closely spaced flybys and widely separated subjects',()=>{
  const wide=contact('Wide flanker','escort','salt-jackal','outlaw',new Vector3(2200,0,3950));
  const focus=cue(cargo.position,'cargo','wide');
  const landscape=rig({cargo,wide}).frame(focus);
  const portrait=rig({cargo,wide},.85).frame(focus);
  assert.ok(portrait.lens>landscape.lens);
  assert.ok(Math.abs(portrait.screen(wide.position).x)<.76);
  assert.equal(battleHalfTan(baseTan,200,.04),baseTan);
  assert.equal(battleHalfTan(baseTan,4300,1),baseTan);

  const diverging=contact('Diverging flanker','escort','salt-jackal','outlaw',new Vector3(4200,0,-200));
  const unfit=rig({cargo,diverging},.85).frame(cue(cargo.position,'cargo','diverging'));
  assert.ok(Math.abs(unfit.screen(cargo.position).x)<.76,'an outlying attacker cannot drag the freighter out of view');
});

test('releases the last shot smoothly and restores the chase camera and lens',()=>{
  const {camera,frame}=rig({cargo,pursuer});
  const focus=cue(cargo.position,'cargo','pursuer');
  const held=frame(focus),release=frame(null,.5),rest=frame(null,0);
  assert.ok(held.lens<release.lens && release.lens<rest.lens);
  assert.ok(Math.abs(rest.lens-fov)<1e-8);
  assert.deepEqual(rest.eye.asArray(),[0,chase.up,-chase.back]);
  camera.reset();
  assert.equal(frame(null,.5).lens,fov,'an interrupted shot cannot be resumed using stale focus');
});

test('can frame a fallback behind or directly above the pilot without an invalid view',()=>{
  for(const position of [new Vector3(0,240,-4200),new Vector3(0,4500,-chase.back)]){
    const p=rig({}).frame(cue(position)).screen(position);
    assert.ok(p.z>0 && Math.abs(p.x)<.001 && Math.abs(p.y)<.001);
  }
});

// Owner decision 2026-11-27: the gate autopilot sets engine power to maximum and gives the pilot's distribution back when it ends,
// unless the pilot changed the power by hand while it was engaged. Plus the 25 percent speed increase on real content.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createRegion,joinRegion,plotCourse,requestJump,cancelCourse,tickRegion} from './regional.mjs';
import {setInput,snapshot} from './flight.mjs';
import {describeLoadout} from './flight-content.mjs';
import {driveCapability} from './outfit-performance.mjs';
import {shipSpeedScale} from './ship-speed.mjs';
import {PURSUIT_SPEED} from './mission-detection.mjs';

const step=1/30;
function setup() {
  const region=createRegion(),source=region.get('epsilon');
  joinRegion(region,'ship','ship');
  const ship=source.pilots.get('ship');
  Object.assign(ship,{x:-18,y:61,z:35,yaw:-.01,pitch:0,roll:0,vx:0,vy:0,vz:0,speed:0,docked:false,portId:null});
  let seq=1;
  const send=(extra={})=>setInput(source,'ship',{seq:seq++,flightAssist:true,...extra});
  const run=(seconds,extra)=>{for(let i=0;i<seconds/step;i++){send(extra);tickRegion(region,step);if(!ship.gateStage&&!ship.jump)break;}};
  send();
  return {region,source,ship,send,run};
}

test('engage boosts engine power to the maximum preset and shows it in the snapshot',()=>{
  const {source,ship,send,run}=setup();
  assert.equal(ship.power,'balanced');
  requestJump(source,'ship',{destination:'new_harbor'});
  run(1);
  assert.ok(ship.gateStage);
  assert.equal(ship.power,'engines');
  assert.ok(ship.autoPower);
  const view=snapshot(source).pilots.find(p=>p.id==='ship');
  assert.equal(view.power,'engines');assert.equal(view.autoPower,true);
  send();
});

test('a plotted course boosts too, and the prior distribution returns when staging ends in the jump',()=>{
  const {region,source,ship,send}=setup();
  assert.ok(plotCourse(source,'ship',{destination:'new_harbor'}));
  let boosted=false,seconds=0;
  while(seconds<90&&!ship.jump){send();tickRegion(region,step);seconds+=step;if(ship.gateStage&&ship.power==='engines')boosted=true;}
  assert.ok(boosted,'engines preset while the autopilot flew');
  assert.ok(ship.jump,'the jump began on arrival');
  assert.equal(ship.power,'balanced','restored on arrival');
  assert.equal(ship.autoPower,undefined);
});

test('a manual manualPower distribution is restored exactly on disengage',()=>{
  const {region,source,ship,send,run}=setup();
  send({powerStep:'weapons'});
  assert.equal(ship.power,'manual');
  const before={...ship.manualPower};
  requestJump(source,'ship',{destination:'new_harbor'});
  run(1);
  assert.equal(ship.power,'engines');
  cancelCourse(source,'ship');
  assert.equal(ship.gateStage,null);
  assert.equal(ship.power,'manual');
  assert.deepEqual(ship.manualPower,before);
  assert.equal(ship.autoPower,undefined);
  tickRegion(region,step);
});

test('steering away (pilot disengages) restores the distribution',()=>{
  const {region,source,ship,send}=setup();
  requestJump(source,'ship',{destination:'new_harbor'});
  for(let i=0;i<30*4;i++){send();tickRegion(region,step);}
  assert.equal(ship.power,'engines');
  for(let i=0;i<5;i++){send({turn:1});tickRegion(region,step);}
  assert.equal(ship.gateStage,null,'steering released the autopilot');
  assert.equal(ship.power,'balanced');
});

test('a manual power change during the autopilot is never touched again, boost or restore',()=>{
  const {region,source,ship,send,run}=setup();
  requestJump(source,'ship',{destination:'new_harbor'});
  run(1);
  assert.equal(ship.power,'engines');
  send({power:'weapons'});
  tickRegion(region,step);
  assert.equal(ship.power,'weapons','the pilot choice stands while the autopilot flies');
  for(let i=0;i<30*3;i++){send();tickRegion(region,step);}
  assert.equal(ship.power,'weapons','no boost is reapplied');
  cancelCourse(source,'ship');
  assert.equal(ship.power,'weapons','no restore either');
  // And a powerStep counts as manual too.
  const other=setup();
  requestJump(other.source,'ship',{destination:'new_harbor'});
  other.run(1);
  other.send({powerStep:'defenses'});
  const chosen={...other.ship.manualPower};
  cancelCourse(other.source,'ship');
  assert.equal(other.ship.power,'manual');
  assert.deepEqual(other.ship.manualPower,chosen);
});

test('the boosted autopilot reaches the maximum drive speed, and a later engage boosts again',()=>{
  const {region,source,ship,send}=setup();
  requestJump(source,'ship',{destination:'new_harbor'});
  for(let i=0;i<30*8;i++){send();tickRegion(region,step);}
  const full=driveCapability({engines:.72,defenses:.12,weapons:.16},describeLoadout(ship.loadoutId).drive);
  assert.ok(Math.abs(ship.speedLimit-full.speedLimit)<1,'speed limit at the engines preset ('+ship.speedLimit.toFixed(1)+' of '+full.speedLimit.toFixed(1)+')');
  cancelCourse(source,'ship');
  assert.equal(ship.power,'balanced');
  requestJump(source,'ship',{destination:'new_harbor'});
  for(let i=0;i<5;i++){send();tickRegion(region,step);}
  assert.equal(ship.power,'engines');
});

test('top speeds are 25 percent above the original tuning on real hulls, thrust scaled to match',()=>{
  const balanced={engines:.42,defenses:.18,weapons:.40};
  const expected={'meridian-courier':238.7,'kestrel-interceptor':277.4,'frontier-hauler':200.5};
  for(const [id,old] of Object.entries(expected)) {
    const caps=driveCapability(balanced,describeLoadout(id).drive);
    assert.ok(Math.abs(caps.speedLimit-old*shipSpeedScale)<.2,id+' '+caps.speedLimit.toFixed(1));
  }
  const meridian=driveCapability(balanced,describeLoadout('meridian-courier').drive);
  assert.ok(Math.abs(meridian.ratedAcceleration-119.6*shipSpeedScale)<.5,'acceleration scales with speed');
  assert.ok(Math.abs(PURSUIT_SPEED/meridian.speedLimit-.82)<.01,'the customs cutter flies at 82 percent of a Meridian top speed ('+(PURSUIT_SPEED/meridian.speedLimit).toFixed(3)+')');
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {slipAngle,flipSteering,stopReadout,thrustLimitLabel,flightModeLabel} from './flight-vector.mjs';

const ship=(o={})=>({x:10,y:0,z:0,yaw:0,pitch:0,roll:0,vx:0,vy:0,vz:0,...o});

test('slip angle is 0 along the nose, 90 sideways, 180 reversed',()=>{
  assert.ok(Math.abs(slipAngle(ship({vz:40})))<1e-6);
  assert.ok(Math.abs(slipAngle(ship({vx:40}))-90)<1e-6);
  assert.ok(Math.abs(slipAngle(ship({vz:-40}))-180)<1e-6);
  assert.equal(slipAngle(ship({vz:1})),null);
});
test('flip steering turns toward retrograde and settles when aligned',()=>{
  const f=flipSteering(ship({vz:40}));
  assert.ok(f.error>3 && Math.abs(f.turn)===1);
  const aligned=flipSteering(ship({vz:-40}));
  assert.ok(aligned.error<1e-9 && Math.abs(aligned.turn)<1e-9 && Math.abs(aligned.look)<1e-9);
  assert.equal(flipSteering(ship({vz:1})),null);
});
test('flip steering yaw sign matches the G assist convention',()=>{
  // retrograde to the +x side (ship moving -x, nose +z): yaw error positive => turn positive
  assert.ok(flipSteering(ship({vx:-40,vz:1,yaw:0})).turn>0);
  // retrograde above (ship descending): pitch error positive => look positive
  assert.ok(flipSteering(ship({vy:-40,vz:1})).look>0);
});
test('stop readout uses v/a and v^2/2a',()=>{
  const r=stopReadout(100,20);
  assert.equal(r.seconds,5);assert.equal(r.distance,250);
  assert.equal(stopReadout(1,20),null);assert.equal(stopReadout(100,0),null);
});
test('labels',()=>{
  assert.equal(thrustLimitLabel({thrustLimit:'speed-cap'}),'SPEED CAP');
  assert.equal(thrustLimitLabel({thrustLimit:'power'}),'ENGINE POWER LOW');
  assert.equal(thrustLimitLabel({thrustLimit:'overspeed',autoApproach:true}),'AUTO-APPROACH');
  assert.equal(thrustLimitLabel({thrustLimit:'overspeed',paused:true}),'INPUT PAUSED');
  assert.equal(thrustLimitLabel({thrustLimit:null}),'');
  assert.equal(flightModeLabel({flightAssist:true}),'ASSIST');
  assert.equal(flightModeLabel({flightAssist:true,driftHeld:true}),'DRIFT (HELD)');
  assert.equal(flightModeLabel({flightAssist:false}),'DRIFT');
  assert.equal(flightModeLabel({fullMomentum:true,flightAssist:true,driftHeld:true}),'FULL MOMENTUM');
});

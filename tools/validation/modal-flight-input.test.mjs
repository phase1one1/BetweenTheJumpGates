import test from 'node:test';
import assert from 'node:assert/strict';
import {modalFlightInput} from '../../apps/client/modal-flight-input.mjs';
const moving={seq:71,thrust:1,strafe:1,lift:-1,turn:1,look:-1,roll:1,fire:true,kinetic:true,interact:true,choice:'',power:'',cancelCharge:true};
test('an airborne full modal brakes assisted flight and suppresses every helm and fire axis',()=>{
 const result=modalFlightInput(moving,{blocked:true,airborne:true,assisted:true,fullMomentum:false});
 assert.equal(result.brake,true);assert.equal(result.seq,71);assert.equal(result.cancelCharge,true);
 for(const axis of ['thrust','strafe','lift','turn','look','roll'])assert.equal(result[axis],0);
 for(const control of ['fire','kinetic','interact'])assert.equal(result[control],false);
 assert.equal(moving.thrust,1);
});
test('drift and strict momentum retain coast while full menus still suppress accidental firing',()=>{
 for(const mode of [{assisted:false,fullMomentum:false},{assisted:true,fullMomentum:true}]){
  const result=modalFlightInput(moving,{blocked:true,airborne:true,...mode});
  assert.equal(result.brake,false);assert.equal(result.thrust,0);assert.equal(result.fire,false);assert.equal(result.cancelCharge,true);
 }
});
test('normal flight, nonmodal radio and docked interfaces keep their existing controls',()=>{
 assert.strictEqual(modalFlightInput(moving,{blocked:false,airborne:true,assisted:true,fullMomentum:false}),moving);
 assert.strictEqual(modalFlightInput(moving,{blocked:true,airborne:false,assisted:true,fullMomentum:false}),moving);
});

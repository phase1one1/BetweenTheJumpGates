// A ship lost while the pilot is already berthed (a campaign replay brings the pilot back docked, then carries the loss back:
// apps/server/main.mjs replay return, recoverFromNpcDefeat) recovers at that berth, and the pilot can depart (owner playtest 2026-12-11).
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {addPilot,createWorld,setInput,tick} from './flight.mjs';
import {recoverFromNpcDefeat} from './combat-strike.mjs';

test('a pilot docked with a recovery pending recovers at the berth and can request departure',()=>{
  const world=createWorld('epsilon');addPilot(world,'p','Pilot');
  const pilot=world.pilots.get('p'),port=world.sites.find(site=>site.kind==='port');
  let seq=0;const step=input=>{setInput(world,'p',{seq:++seq,...input});tick(world,1/30);};
  Object.assign(pilot,{docked:true,portId:port.id,x:port.x,y:port.y,z:port.z});
  pilot.hull=0;recoverFromNpcDefeat(world,pilot);
  assert.ok(pilot.trainingRecoverySeconds>0,'the carried-back loss starts a recovery');
  assert.equal(pilot.docked,true);
  step({});
  assert.equal(pilot.trainingRecoverySeconds,0,'the recovery completes at the berth');
  assert.equal(pilot.hull,pilot.maxHull,'the recovered ship is repaired');
  assert.equal(pilot.docked,true,'still berthed');
  step({interact:true});step({});
  assert.equal(pilot.docked,false,'Request departure undocks');
});

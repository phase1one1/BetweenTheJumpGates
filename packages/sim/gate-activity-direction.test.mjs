import assert from 'node:assert/strict';
import test from 'node:test';
import {playerGateActivity} from './gate-pilot-transit.mjs';
import {withdrawalGateActivity} from './gate-withdrawal.mjs';
import {fleetGateActivity} from './faction-fleet.mjs';
import {gateActivity} from './jump-timing.mjs';

// The gate view colours its vortex from activity.direction (orange departing, blue arriving). Before this the client guessed from
// pilot state, which flipped to blue in the last frames of a departure once the pilot's phase had moved on to hyperspace.
const world=(systemId,jumps)=>({systemId,pilots:new Map(jumps.map((jump,i)=>['p'+i,{id:'p'+i,jump}]))});

test('gateActivity keeps the old three-field shape without a direction', () => {
  assert.deepEqual(gateActivity('open',1,-1),{phase:'open',elapsed:1,side:-1});
  assert.deepEqual(gateActivity('open',1,-1,'departing'),{phase:'open',elapsed:1,side:-1,direction:'departing'});
});

test('a pilot jumping out is departing, in the charge and in the open vortex', () => {
  const w=world('epsilon',[{phase:'charging',elapsed:.3,remaining:5,side:-1,destination:'x'}]);
  assert.equal(playerGateActivity(w,new Map([['epsilon',w]])).direction,'departing');
  const o=world('epsilon',[{phase:'crossing',elapsed:1.5,remaining:3,side:-1,destination:'x'}]);
  const open=playerGateActivity(o,new Map([['epsilon',o]]));
  assert.equal(open.phase,'open');assert.equal(open.direction,'departing');
});

test('a pilot emerging, and a pilot still on the way here, is arriving', () => {
  const w=world('x',[{phase:'arriving',elapsed:.5,remaining:2,side:-1,destination:'x'}]);
  assert.equal(playerGateActivity(w,new Map([['x',w]])).direction,'arriving');
  const origin=world('epsilon',[{phase:'crossing',elapsed:3,remaining:.4,side:-1,destination:'x'}]);
  const target=world('x',[]);
  const activity=playerGateActivity(target,new Map([['epsilon',origin],['x',target]]));
  assert.equal(activity.direction,'arriving');
});

test('withdrawing raiders depart, bounty arrivals arrive', () => {
  const out={targets:[{withdrawal:'transit',hull:10,gateTime:.2}],raiders:[],ambientTraffic:[]};
  assert.equal(withdrawalGateActivity(out).direction,'departing');
  const incoming={targets:[],raiders:[{bountyContract:true,inTransit:true,bountyArrival:.2}]};
  assert.equal(withdrawalGateActivity(incoming).direction,'arriving');
});

test('fleet waves carry their gate phase as the direction', () => {
  const member={hullId:'sentri',hull:10,x:0,y:0,z:0};
  const arrival=fleetGateActivity({fleetWaves:[{gatePhase:'arrival',seconds:-.1,members:[member]}]});
  assert.equal(arrival.direction,'arriving');
  const departure=fleetGateActivity({fleetWaves:[{gatePhase:'departure',seconds:1e6,members:[member]}]});
  assert.equal(departure?.direction ?? 'departing','departing');
});

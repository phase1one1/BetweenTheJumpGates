import test from 'node:test';
import assert from 'node:assert/strict';
import {createHostileContactAlarm,incomingThreat} from './combat-warning.mjs';
import {addPilot,createWorld,snapshot} from '../../packages/sim/flight.mjs';
import {launchRaider} from '../../packages/sim/raider-encounters.mjs';

test('a pilot hears personal threats while watching neutral traffic quietly',()=>{
  const pilot={id:'local'};
  const escort={name:'Escort',id:'escort',armed:true,aggressor:'other',hull:12};
  const state={traffic:[escort],shots:[]};
  assert.equal(incomingThreat(state,pilot),undefined);
  escort.aggressor=pilot.id;
  assert.equal(incomingThreat(state,pilot),'Escort');
  assert.equal(incomingThreat(state,{...pilot,docked:true}),undefined);
  escort.disabled=true;
  assert.equal(incomingThreat(state,pilot),undefined);
  state.shots.push({lockId:pilot.id});
  assert.equal(incomingThreat(state,pilot),'Incoming missile');
});

test('new contacts alarm the targeted pilot even while another attacker remains',()=>{
  const world=createWorld('epsilon');
  addPilot(world,'local','Local');addPilot(world,'wing','Wing');
  const pilot=world.pilots.get('local'),wing=world.pilots.get('wing');
  const calls=[],observerCalls=[];
  const warn=createHostileContactAlarm((...cue)=>{calls.push(cue);return true});
  const observe=createHostileContactAlarm((...cue)=>{observerCalls.push(cue);return true});
  function update(at){const state=snapshot(world);warn(state,pilot,at);observe(state,wing,at);}
  update(0);
  launchRaider(world,pilot,true);update(.2);update(.3);
  assert.deepEqual(calls,[['alarm.hostile']]);
  assert.equal(world.shots.length,0);
  world.targets[0].aggressor=pilot.id;update(.4);update(2);
  assert.equal(calls.length,2);
  update(20);assert.equal(calls.length,2);
  assert.equal(observerCalls.length,0);
  world.targets[0].aggressor=wing.id;update(21);
  assert.equal(observerCalls.length,1);
  world.targets[0].aggressor=pilot.id;update(22);
  assert.equal(calls.length,3);
});

test('an unloaded alarm retries active threats, drops withdrawn ones and groups simultaneous attackers',()=>{
  const p={id:'local'},state={systemId:'epsilon',traffic:[]};
  const wave=[1,2].map(id=>({id,name:'Escort',aggressor:p.id}));
  let ready=false,plays=0;
  const warn=createHostileContactAlarm(()=>{if(ready)plays++;return ready;});
  state.traffic=wave;warn(state,p,0);
  state.traffic=[];ready=true;warn(state,p,.1);assert.equal(plays,0);
  state.traffic=wave;ready=false;warn(state,p,.2);
  ready=true;warn(state,p,.3);warn(state,p,10);assert.equal(plays,1);
  state.duel={status:'active',opponentId:'wing',opponentName:'Wing'};warn(state,p,11);
  assert.equal(plays,2);
});

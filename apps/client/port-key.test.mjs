import test from 'node:test';
import assert from 'node:assert/strict';
import {portAccountView,portDeskParts,portMissionView} from './port-key.mjs';
import {stateKey} from './state-key.js';

test('a decaying grudge does not change the port desk key, a real account change does', () => {
  const a={credits:100,items:[{id:'x'}],grudge:{earth:0.5}};
  const b={...a,grudge:{earth:0.49}};
  assert.equal(stateKey(portAccountView(a)),stateKey(portAccountView(b)));
  assert.notEqual(stateKey(portAccountView(a)),stateKey(portAccountView({...a,credits:99})));
  assert.equal(a.grudge.earth,0.5,'the account itself is not modified');
});

test('the per-tick side and attacked-faction countdowns never change the desk key, their start or end does', () => {
  const key=account=>stateKey(portAccountView(account));
  const a={credits:5,attackedFactions:{narn:30},contractSide:{faction:'earth',seconds:90},missionSide:{faction:'narn',seconds:90},grudge:{earth:1}};
  const later={...a,attackedFactions:{narn:29.9},contractSide:{faction:'earth',seconds:89.9},missionSide:{faction:'narn',seconds:89.9},grudge:{earth:.9}};
  assert.equal(key(a),key(later));
  assert.notEqual(key(a),key({...a,attackedFactions:{narn:30,earth:30}}));
  assert.notEqual(key(a),key({...a,contractSide:undefined}));
  assert.notEqual(key(a),key({...a,missionSide:{faction:'earth',seconds:90}}));
  assert.equal(a.contractSide.seconds,90,'the account itself is not modified');
});

test('accounts without a grudge pass through unchanged', () => {
  const a={credits:1};
  assert.equal(portAccountView(a),a);
  assert.equal(portAccountView(undefined),undefined);
});

test('mission hold and scan counters never change the desk key, a status change does (CLI-5)', () => {
  const view=(progress,detection)=>({year:2259,revision:4,offers:[{id:'a'}],active:{runId:'r1',next:'Hold',detection,objectives:[{id:'r1:n:0',status:'active',progress}]}});
  const base={visibleReceipt:'',p:{account:{credits:1}},m:{},state:{missionSystem:view('3 / 60 s',{progress:.1})},psi:null,zoneIds:[],selected:'bar'};
  const key=state=>stateKey(portDeskParts({...base,state}));
  assert.equal(key(base.state),key({missionSystem:view('4 / 60 s',{progress:.2})}));
  assert.notEqual(key(base.state),key({missionSystem:{...view('4 / 60 s'),active:{...view('4 / 60 s').active,objectives:[{id:'r1:n:0',status:'complete'}]}}}));
  assert.notEqual(key(base.state),key({missionSystem:{...view('3 / 60 s',{progress:.1}),offers:[]}}));
  assert.equal(portMissionView(undefined),undefined);
  assert.equal(base.state.missionSystem.active.objectives[0].progress,'3 / 60 s','the view itself is not modified');
});

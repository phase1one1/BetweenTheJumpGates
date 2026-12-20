import test from 'node:test';
import assert from 'node:assert/strict';
import {battleBarView,designationCues,meterPriority,wardBarView} from './battle-view.mjs';

test('priority follows the closest failure threshold, then changes with the withdrawal phase',()=>{
  const fleet={allies:.4,enemies:.5,allyFailBelow:.3},ward={strain:.8};
  assert.equal(meterPriority(null,fleet,ward)[0],'battleBar');
  assert.equal(meterPriority(null,{...fleet,allies:.6},ward)[0],'wardBar');
  assert.equal(meterPriority(null,{allies:.15,enemies:.7},{strain:.05})[0],'wardBar');
  assert.equal(meterPriority({percent:5},fleet,ward)[0],'defenseGrid');
  assert.equal(meterPriority(null,fleet,{hull:8})[0],'wardBar');
  assert.match(wardBarView({name:'Green Ninth',hull:8}).text,/Green Ninth.*8% hull/);
  const flagship={name:'Flagship',hull:24,critical:20};
  assert.match(wardBarView(flagship).text,/24% hull.*critical at 20%/);
  assert.equal(meterPriority(null,fleet,flagship)[0],'wardBar');
});

test('the strength bar rounds, clamps and warns when the line is low',()=>{
  assert.equal(battleBarView(null),null);
  assert.equal(battleBarView({allies:NaN,enemies:1}),null);
  assert.deepEqual(battleBarView({allies:.756,enemies:2}),{allies:76,enemies:100,text:'Our line 76% · Enemy 100%',warning:false});
  assert.equal(battleBarView({allies:.3,enemies:.9}).warning,true);
});

test('the ally tick follows the loss rule without moving the earlier warning',()=>{
  const view=(allies,allyFailBelow=.3)=>battleBarView({allies,enemies:.52,allyFailBelow});
  assert.equal(view(.76).limit,30);
  assert.equal(view(.41).warning,false);
  assert.equal(view(.4).warning,true);
  assert.equal(view(.30).text,'Our line 30% (fail below 30%) · Enemy 52%');
  assert.equal(view(.299).text,'Our line <30% (fail below 30%) · Enemy 52%');
  assert.equal(view(.302,.301).text,'Our line ≥30.1% (fail below 30.1%) · Enemy 52%');
  for(const bad of [NaN,0,1.1])assert.equal(view(.6,bad).limit,undefined);
});

test('marked ships and the lock ring become cues only for ships the snapshot carries',()=>{
  const traffic=[{id:'a',name:'Destroyer'},{id:'b',name:'Sister'}];
  const cues=designationCues({traffic,designated:[{id:'a',until:17.2},{id:'gone',until:5}],designationLock:{id:'b',progress:.5}});
  assert.equal(cues.length,2);
  assert.equal(cues[0].text,'MARKED · Destroyer · 18 s');assert.equal(cues[0].lock,false);
  assert.equal(cues[1].lock,true);assert.equal(cues[1].progress,.5);
  assert.deepEqual(designationCues({}),[]);
});

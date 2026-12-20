import test from 'node:test';
import assert from 'node:assert/strict';
import {createMissileLockWarning,lockInterval,lockBannerText,lockedMissiles} from './missile-lock-warning.mjs';

const pilot={id:'p1',x:0,y:0,z:0};
const missile=(d,extra={})=>({kind:'missile',lockId:'p1',x:d,y:0,z:0,...extra});
const world=(...shots)=>({systemId:'s',shots});

test('interval runs 0.8 s at 3 km or more down to 0.15 s under 500 m',()=>{
  assert.equal(lockInterval(5000),.8);assert.equal(lockInterval(3000),.8);
  assert.equal(lockInterval(500),.15);assert.equal(lockInterval(100),.15);
  const mid=lockInterval(1750);assert.ok(mid>.15 && mid<.8);
  assert.ok(lockInterval(1000)<lockInterval(2000));
});

test('beeps at the distance interval, starts on lock and stops on unlock',()=>{
  const warn=createMissileLockWarning();
  assert.equal(warn(world(),pilot,0).active,false);
  const far=world(missile(4000));
  assert.equal(warn(far,pilot,1).beep,true,'first beep as soon as locked');
  assert.equal(warn(far,pilot,1.5).beep,false);
  assert.equal(warn(far,pilot,1.81).beep,true);
  const near=world(missile(300));
  assert.equal(warn(near,pilot,1.9).beep,false);
  assert.equal(warn(near,pilot,1.97).beep,true,'fast cadence when close');
  const gone=warn(world(),pilot,2);
  assert.deepEqual([gone.active,gone.beep,gone.lit],[false,false,false]);
  assert.equal(warn(far,pilot,2.01).beep,true,'a new lock beeps at once');
});

test('counts locked missiles and ignores others',()=>{
  const state=world(missile(1200),missile(900),missile(100,{lockId:'other'}),{kind:'bullet',lockId:'p1',x:1,y:0,z:0});
  assert.equal(lockedMissiles(state,pilot),2);
  const r=createMissileLockWarning()(state,pilot,0);
  assert.equal(r.count,2);assert.equal(r.meters,900);
  assert.equal(lockBannerText(2,1200),'MISSILE LOCK ×2 · 1.2 km');
  assert.equal(lockBannerText(1,450),'MISSILE LOCK · 450 m');
});

test('no warning while docked, jumping or recovering',()=>{
  const state=world(missile(500));
  for(const p of [{...pilot,docked:true},{...pilot,jump:{phase:'hyperspace'}},{...pilot,trainingRecoverySeconds:3}]){
    assert.equal(createMissileLockWarning()(state,p,0).active,false);
  }
});

test('banner lights at each beep and goes dark between',()=>{
  const warn=createMissileLockWarning(),state=world(missile(4000));
  assert.equal(warn(state,pilot,0).lit,true);
  assert.equal(warn(state,pilot,.3).lit,false);
});

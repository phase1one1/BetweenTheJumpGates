// The default region tick and the default difficulty measurement do not change when the measurement focus is absent or false.
import test from 'node:test';
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {measureDifficulty} from './mission-combat-flight.mjs';
import {newRegion} from './mission-autoplay-support.mjs';
import {tickRegion} from './regional.mjs';
import {seedSimRandom} from './sim-random.mjs';
import {rng} from './aim-assist-eval.mjs';
import {trafficContacts} from './flight-traffic.mjs';

const fingerprint=region=>JSON.stringify([...region.values()].map(world=>[world.systemId,world.tick,trafficContacts(world).map(ship=>[ship.id,ship.x,ship.y,ship.z,ship.hull])]));
function ticked(flag){
  const realRandom=Math.random;Math.random=rng(77);
  try{
    const region=seedSimRandom(newRegion(),77);
    if(flag!==undefined)region.measureFocus=flag;
    for(let step=0;step<90;step++)tickRegion(region,1/30);
    return fingerprint(region);
  }finally{Math.random=realRandom;}
}

test('a seeded region ticks the same with the focus flag absent or false, and differently with it on',()=>{
  const absent=ticked(),off=ticked(false);
  assert.equal(off,absent);
  assert.equal(ticked(),absent,'the default tick is deterministic');
  assert.notEqual(ticked(true),absent,'the flag is really read');
});

test('measureDifficulty rows are the same with focus absent or false',()=>{
  const firingLine=missionDefinitions.find(entry=>entry.id==='ch1-firing-line'),options={loadout:'frazi-retrofit',seeds:2};
  const pinned=measureDifficulty(firingLine,options);
  assert.ok(pinned.length>0&&pinned.every(row=>row.runs===2));
  assert.deepEqual(measureDifficulty(firingLine,{...options,focus:false}),pinned);
});

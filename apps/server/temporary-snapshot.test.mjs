import assert from 'node:assert/strict';
import test from 'node:test';
import {createRegion,joinRegion} from '../../packages/sim/regional.mjs';
import {defaultLoadoutId} from '../../packages/sim/flight-content.mjs';
import {snapshotTemporarySortie,saveSeatKey} from './sortie-save.mjs';

test('temporary checkpoint preserves both pilots and translates their identities without altering the room',()=>{
  const region=createRegion();
  assert.throws(()=>snapshotTemporarySortie(region),/No pilot/);
  joinRegion(region,'first','Alix',defaultLoadoutId);
  joinRegion(region,'second','Inez',defaultLoadoutId);
  region.get('epsilon').pilots.get('first').account.credits=287;
  const {checkpoint,recoveries}=snapshotTemporarySortie(region);
  const [first,second]=recoveries;
  assert.notEqual(first.key,second.key);
  assert.notEqual(first.recoveryKey,second.recoveryKey);
  assert.equal(checkpoint.seats[first.key].owner,saveSeatKey(first.recoveryKey));
  assert.equal(checkpoint.seats[first.key].account.credits,287);
  assert.equal(checkpoint.version,7);
  for(const field of ['chapter','spine','wingMission'])assert.equal(Object.hasOwn(checkpoint,field),false,field);
  assert.equal(JSON.stringify(checkpoint).includes(first.recoveryKey),false);
});

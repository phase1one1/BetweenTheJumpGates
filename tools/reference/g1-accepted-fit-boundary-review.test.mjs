// Comparison model on candidate records, not a full equipment-fit validator.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const root=new URL('../../',import.meta.url);
const read=async p=>JSON.parse(await readFile(new URL(p,root),'utf8'));
const hull=await read('content/fixtures/g1/ship.meridian.json');
const loadout=await read('content/fixtures/g1/loadout.meridian.json');
const candidates=await read('content/fixtures/g1-candidates/records.draft.json');
const more=await read('content/fixtures/g1-candidates/transitive-records.draft.json');
const get=id=>candidates.records.find(r=>r.id===id);
function location(assignment){
  if(Object.hasOwn(assignment,'slotId')===Object.hasOwn(assignment,'mountId'))return null;
  const field=Object.hasOwn(assignment,'slotId')?'slotId':'mountId';
  return (field==='slotId'?hull.slots:hull.mounts).find(x=>x.id===assignment[field])??null;
}
function partial(location,outfit){return !!location && location.kind===outfit.kind && Number.isSafeInteger(outfit.size) && outfit.size>0 && outfit.size<=location.maxSize;}

test('correct namespace and category/size comparisons alone succeed for both candidates',()=>{
  for(const id of ['outfit.human.cargo_scanner','outfit.human.light_pulse_cannon']){
    const a=loadout.installed.find(x=>x.outfitId===id);assert.equal(partial(location(a),get(id)),true);
  }
});
test('swapped location categories, wrong namespace, ambiguous assignment and oversize fail',()=>{
  const scanner=get('outfit.human.cargo_scanner'),pulse=get('outfit.human.light_pulse_cannon');
  assert.equal(partial(location({mountId:'nose_a'}),scanner),false);
  assert.equal(partial(location({slotId:'utility_a'}),pulse),false);
  assert.equal(location({slotId:'nose_a'}),null);
  assert.equal(location({mountId:'nose_a',slotId:'utility_a'}),null);
  assert.equal(partial(location({mountId:'nose_a'}),{...pulse,size:2}),false);
});
test('passing comparisons leaves essential fit and weapon fields unavailable',()=>{
  const scanner=get('outfit.human.cargo_scanner'),pulse=get('outfit.human.light_pulse_cannon');
  const weapon=more.records.find(r=>r.id===pulse.weaponId);
  assert.equal(Object.hasOwn(scanner,'volumeM3'),false);
  assert.equal(pulse.busAndRecoil,'unresolved');assert.equal(pulse.fitAndClearance,'unresolved');
  assert.equal(weapon.ammoPolicy,'unresolved');assert.equal(weapon.collisionAndMuzzle,'unresolved');
  assert.equal(weapon.cooldownAndHeat,'unresolved');
});

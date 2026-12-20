import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {reviewReferences} from '../validation/g1-fixture-review.mjs';
const root=new URL('../../',import.meta.url),read=async p=>JSON.parse(await readFile(new URL(p,root),'utf8'));
const base=await Promise.all(['ship.meridian.json','outfit.reactor.json','outfit.drive.json','loadout.meridian.json'].map(f=>read(`content/fixtures/g1/${f}`)));
const direct=await read('content/fixtures/g1-candidates/records.draft.json'),transitive=await read('content/fixtures/g1-candidates/transitive-records.draft.json');
const all=[...base,...direct.records,...transitive.records];
test('omission mutation removes exactly one target and leaves its source reference intact',()=>{
  const target='weapon.human.light_pulse_cannon',weaponOutfit=all.find(r=>r.weaponId===target),remaining=all.filter(r=>r.id!==target);
  assert.equal(all.filter(r=>r.id===target).length,1);assert.ok(remaining.includes(weaponOutfit));
  assert.equal(weaponOutfit.weaponId,target);assert.deepEqual(reviewReferences(remaining),[target]);
});
test('deleting the referencing source hides its missing dependency',()=>{
  const source=all.find(r=>r.weaponId==='weapon.human.light_pulse_cannon');
  const altered=all.filter(r=>r!==source&&r.id!=='weapon.human.light_pulse_cannon');
  const unresolved=reviewReferences(altered);assert.equal(unresolved.includes('weapon.human.light_pulse_cannon'),false);
  assert.ok(unresolved.includes(source.id)); // loadout still references the omitted outfit
});
test('unknown presentation and invalid local mount are outside field-name existence review',()=>{
  const docs=structuredClone(all),weapon=docs.find(r=>r.id==='weapon.human.light_pulse_cannon'),loadout=docs.find(r=>r.id==='loadout.human.meridian_trader');
  weapon.presentationId='presentation.fixture.missing';loadout.installed.find(x=>x.mountId).mountId='missing_mount';
  assert.deepEqual(reviewReferences(docs),[]);
});
test('arbitrary nested recognized key is counted even where no source schema declares an edge',()=>{
  const docs=structuredClone(all);docs[0].unrelated={weaponId:'weapon.fixture.absent'};
  assert.deepEqual(reviewReferences(docs),['weapon.fixture.absent']);
});

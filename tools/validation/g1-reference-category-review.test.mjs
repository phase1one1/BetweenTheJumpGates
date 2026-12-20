import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {reviewG1Categories} from './g1-reference-category-review.mjs';
const root=new URL('../../',import.meta.url),read=async p=>JSON.parse(await readFile(new URL(p,root)));
const baseline=await Promise.all(['ship.meridian.json','outfit.reactor.json','outfit.drive.json','loadout.meridian.json'].map(f=>read(`content/fixtures/g1/${f}`)));
const direct=await read('content/fixtures/g1-candidates/records.draft.json'),extra=await read('content/fixtures/g1-candidates/transitive-records.draft.json');
const candidateKind={faction:'faction',license:'license',visual_asset:'asset',collision:'collision',utility:'outfit',fixed_weapon:'outfit',weapon:'weapon'};
const records=[...baseline,...direct.records,...extra.records];
const identities=[...baseline.map((r,i)=>({id:r.id,category:['hull','outfit','outfit','loadout'][i]})),...direct.records.concat(extra.records).map(r=>({id:r.id,category:candidateKind[r.kind]}))];

test('recognized G1 candidate references match reviewer-assigned categories',()=>{
  assert.deepEqual(reviewG1Categories(records,identities),[]);
});
test('existing wrong-kind IDs, missing and invalid references do not pass category review',()=>{
  let altered=structuredClone(records);altered.find(r=>r.id==='outfit.human.light_pulse_cannon').weaponId='asset.outfit.human.cargo_scanner';
  assert.ok(reviewG1Categories(altered,identities).some(e=>e.category==='weapon'&&e.code==='WRONG_CATEGORY'));
  altered=structuredClone(records);altered.find(r=>r.id==='outfit.human.cargo_scanner').assetId='asset.test.missing';
  assert.ok(reviewG1Categories(altered,identities).some(e=>e.code==='MISSING_REFERENCE'));
  altered=structuredClone(records);altered.find(r=>r.id==='ship.human.meridian_light_freighter').acquisition.licenseIds=['invalid'];
  assert.ok(reviewG1Categories(altered,identities).some(e=>e.code==='INVALID_REFERENCE'));
  assert.throws(()=>reviewG1Categories(records,[...identities,identities[0]]),/Duplicate/);
});
test('ammo is a global category; slots and provenance are outside this registry',()=>{
  const docs=[{id:'loadout.test.sample',ammo:[{ammoId:'ammo.test.round'}],installed:[{slotId:'utility_a',mountId:'nose_a'}],provenance:{sourceRecordIds:['source.test.unchecked']}}];
  assert.equal(reviewG1Categories(docs,[{id:'ammo.test.round',category:'weapon'}])[0].code,'WRONG_CATEGORY');
  assert.deepEqual(reviewG1Categories(docs,[{id:'ammo.test.round',category:'ammo'}]),[]);
});
test('rejects duplicate and invalid declared source IDs without requiring fragment IDs',()=>{
  assert.throws(()=>reviewG1Categories([...records,structuredClone(records[0])],identities),/duplicate source document ID/);
  assert.throws(()=>reviewG1Categories([{id:'invalid'}],[]),/source document ID/);
  assert.deepEqual(reviewG1Categories([{weaponId:'weapon.test.one'}],[{id:'weapon.test.one',category:'weapon'}]),[]);
});

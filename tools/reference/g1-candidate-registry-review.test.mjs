// Isolated provisional category mapping; not an approved registry or pack validator.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createReferenceRegistry} from '../../packages/content-schema/reference-registry.mjs';
const root=new URL('../../',import.meta.url);
const read=async p=>JSON.parse(await readFile(new URL(p,root),'utf8'));
const candidate=await read('content/fixtures/g1-candidates/records.draft.json');
const files=['ship.meridian.json','outfit.reactor.json','outfit.drive.json','loadout.meridian.json'];
const baseline=await Promise.all(files.map(f=>read(`content/fixtures/g1/${f}`)));
// Review-only mapping: utility/fixed_weapon are outfit subtypes, not accepted category definitions.
const candidateKind={faction:'faction',license:'license',visual_asset:'asset',collision:'collision',utility:'outfit',fixed_weapon:'outfit'};
const categories=new Set(['faction','license','asset','collision','outfit','hull','loadout','weapon']);
const identity=[...baseline.map((r,i)=>({id:r.id,category:['hull','outfit','outfit','loadout'][i]})),
  ...candidate.records.map(r=>({id:r.id,category:candidateKind[r.kind]}))];
const registry=createReferenceRegistry(identity,categories);

test('each direct original reference has the selected provisional identity category',()=>{
  const [ship,reactor,drive,loadout]=baseline;
  const checks=[[ship.factionId,'faction'],...ship.acquisition.licenseIds.map(id=>[id,'license']),
    [ship.assetId,'asset'],[ship.collisionId,'collision'],[ship.defaultLoadoutId,'loadout'],
    [reactor.assetId,'asset'],[drive.assetId,'asset'],[loadout.hullId,'hull'],
    ...loadout.installed.map(x=>[x.outfitId,'outfit'])];
  for(const [id,category] of checks)assert.deepEqual(registry.resolve(id,category),{ok:true,id});
  const collision=candidate.records.find(x=>x.id===ship.collisionId);
  assert.equal(collision.physicalProxy,'unresolved');assert.equal(collision.broadPhase,'unresolved');
});
test('duplicate and wrong-category references fail',()=>{
  assert.throws(()=>createReferenceRegistry([...identity,{...identity[0]}],categories),/Duplicate/);
  assert.deepEqual(registry.resolve('collision.ship.human.meridian','asset'),{ok:false,code:'WRONG_CATEGORY'});
});
test('three candidate transitive references remain missing',()=>{
  const scanner=candidate.records.find(x=>x.id==='outfit.human.cargo_scanner');
  const weapon=candidate.records.find(x=>x.id==='outfit.human.light_pulse_cannon');
  for(const [id,category] of [[scanner.assetId,'asset'],[weapon.assetId,'asset'],[weapon.weaponId,'weapon']])
    assert.deepEqual(registry.resolve(id,category),{ok:false,code:'MISSING_REFERENCE'});
});

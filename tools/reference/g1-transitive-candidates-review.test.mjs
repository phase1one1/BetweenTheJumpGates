// Isolated reference coverage for unapproved review-only content.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,access} from 'node:fs/promises';
import {createReferenceRegistry} from '../../packages/content-schema/reference-registry.mjs';
const root=new URL('../../',import.meta.url);
const read=async p=>JSON.parse(await readFile(new URL(p,root),'utf8'));
const direct=await read('content/fixtures/g1-candidates/records.draft.json');
const transitive=await read('content/fixtures/g1-candidates/transitive-records.draft.json');
const kind={faction:'faction',license:'license',visual_asset:'asset',collision:'collision',utility:'outfit',fixed_weapon:'outfit',weapon:'weapon'};
const categories=new Set(Object.values(kind));
const records=[...direct.records,...transitive.records].map(r=>({id:r.id,category:kind[r.kind]}));
const scanner=direct.records.find(r=>r.id==='outfit.human.cargo_scanner');
const pulse=direct.records.find(r=>r.id==='outfit.human.light_pulse_cannon');
const refs=[[scanner.assetId,'asset'],[pulse.assetId,'asset'],[pulse.weaponId,'weapon']];

test('three candidate IDs address the previously missing direct-transitive references',()=>{
  const registry=createReferenceRegistry(records,categories);
  assert.deepEqual(transitive.records.map(r=>r.id).sort(),refs.map(([id])=>id).sort());
  for(const [id,category] of refs)assert.deepEqual(registry.resolve(id,category),{ok:true,id});
});
test('removing each target or changing its category fails reference lookup',()=>{
  for(const [id,category] of refs) {
    assert.deepEqual(createReferenceRegistry(records.filter(r=>r.id!==id),categories).resolve(id,category),{ok:false,code:'MISSING_REFERENCE'});
    assert.deepEqual(createReferenceRegistry(records.map(r=>r.id===id?{...r,category:category==='asset'?'weapon':'asset'}:r),categories).resolve(id,category),{ok:false,code:'WRONG_CATEGORY'});
  }
});
test('paths exist but assets and placeholder mechanics remain unapproved',async()=>{
  const paths=new Set(['assets/runtime/human/cargo_scanner.blockout.v002.glb','assets/runtime/human/light_pulse_cannon.blockout.v001.glb']);
  for(const r of transitive.records.filter(x=>x.kind==='visual_asset')){assert.equal(paths.has(r.candidateRuntimePath),true);await access(new URL(r.candidateRuntimePath,root));assert.equal(r.status,'wip_not_accepted');}
  const weapon=transitive.records.find(r=>r.kind==='weapon');
  assert.equal(weapon.status,'invented_placeholder_not_implemented');assert.equal(weapon.ammoPolicy,'unresolved');assert.equal(weapon.collisionAndMuzzle,'unresolved');
});

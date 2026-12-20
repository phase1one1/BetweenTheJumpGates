// Proposal oracle over bounded, prevalidated identity and edge tuples only.
// It is not a source schema validator or a pack compiler.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createReferenceRegistry} from '../../packages/content-schema/reference-registry.mjs';

// No ammunition discriminator exists in the current candidate records or schemas.
const kinds=Object.freeze({hull:'hull',reactor:'outfit',drive:'outfit',loadout:'loadout',faction:'faction',license:'license',visual_asset:'asset',collision:'collision',utility:'outfit',fixed_weapon:'outfit',weapon:'weapon'});
const categories=new Set([...Object.values(kinds),'ammo']);
// Edges must be emitted by source-type-specific validation, not found by
// recursively guessing from property names. This oracle checks the output only.
const allowed=Object.freeze({hull:{factionId:'faction',assetId:'asset',collisionId:'collision',defaultLoadoutId:'loadout',licenseIds:'license'},reactor:{assetId:'asset'},drive:{assetId:'asset'},loadout:{hullId:'hull',outfitId:'outfit',ammoId:'ammo'},utility:{assetId:'asset'},fixed_weapon:{assetId:'asset',weaponId:'weapon'},weapon:{ammoId:'ammo'}});
function check(rows,edges){
  const identity=rows.map(({id,kind})=>{if(!Object.hasOwn(kinds,kind))throw Error('UNKNOWN_KIND');return {id,category:kinds[kind]};});
  const registry=createReferenceRegistry(identity,categories),sources=new Map(rows.map(r=>[r.id,r]));
  return edges.map(({source,field,target})=>{
    const owner=sources.get(source);
    if(!owner) return 'MISSING_SOURCE';
    if(!Object.hasOwn(allowed,owner.kind)||!Object.hasOwn(allowed[owner.kind],field)) return 'UNKNOWN_EDGE';
    return registry.resolve(target,allowed[owner.kind][field]).code ?? 'OK';
  });
}
const root=new URL('../../',import.meta.url);
const load=async p=>JSON.parse(await readFile(new URL(p,root),'utf8'));
const direct=await load('content/fixtures/g1-candidates/records.draft.json');
const transitive=await load('content/fixtures/g1-candidates/transitive-records.draft.json');
const candidate=[...direct.records,...transitive.records];

test('actual candidate kinds map explicitly and transitive edges resolve',()=>{
  const scanner=candidate.find(r=>r.kind==='utility'),gun=candidate.find(r=>r.kind==='fixed_weapon');
  assert.deepEqual(check(candidate,[{source:scanner.id,field:'assetId',target:scanner.assetId},{source:gun.id,field:'assetId',target:gun.assetId},{source:gun.id,field:'weaponId',target:gun.weaponId}]),['OK','OK','OK']);
});
test('unknown kinds and duplicate IDs cannot create an identity snapshot',()=>{
  assert.throws(()=>check([...candidate,{id:'asset.extra.unknown',kind:'future_kind'}],[]),/UNKNOWN_KIND/);
  for(const kind of ['ammo','ammunition']) assert.throws(()=>check([...candidate,{id:'ammo.fixture.round',kind}],[]),/UNKNOWN_KIND/);
  assert.throws(()=>check([...candidate,{...candidate[0],kind:'license'}],[]),/Duplicate/);
});
test('an omitted edge is invisible to this tuple oracle, so it cannot prove extraction completeness',()=>{
  const gun=candidate.find(r=>r.kind==='fixed_weapon');
  assert.ok(gun.weaponId);
  assert.deepEqual(check(candidate,[]),[]);
});
test('source validation, edge typing and target category are distinct checks',()=>{
  const gun=candidate.find(r=>r.kind==='fixed_weapon'),asset=candidate.find(r=>r.kind==='visual_asset');
  assert.deepEqual(check(candidate,[{source:'weapon.missing.source',field:'weaponId',target:gun.weaponId},{source:asset.id,field:'weaponId',target:gun.weaponId},{source:gun.id,field:'weaponId',target:asset.id},{source:gun.id,field:'weaponId',target:'weapon.missing.target'},{source:gun.id,field:'weaponId',target:4}]),['MISSING_SOURCE','UNKNOWN_EDGE','WRONG_CATEGORY','MISSING_REFERENCE','INVALID_REFERENCE']);
});
test('ID spelling does not determine record type; source and target type still control references',()=>{
  const rows=[{id:'weapon.fixture.visual',kind:'visual_asset'},{id:'asset.fixture.gun',kind:'fixed_weapon'}];
  assert.deepEqual(check(rows,[{source:'asset.fixture.gun',field:'assetId',target:'weapon.fixture.visual'},{source:'asset.fixture.gun',field:'weaponId',target:'weapon.fixture.visual'}]),['OK','WRONG_CATEGORY']);
});

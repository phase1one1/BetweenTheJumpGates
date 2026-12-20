// Test-only composition of draft validators/extractors; not a pack compiler.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import Ajv2020 from 'ajv/dist/2020.js';
import {createReferenceRegistry} from '../../packages/content-schema/reference-registry.mjs';
import {g1HullReferenceFields} from '../../packages/content-schema/g1-hull-reference-fields.mjs';
import {g1LoadoutReferenceFields} from '../../packages/content-schema/g1-loadout-reference-fields.mjs';
import {g1PowerOutfitReferenceFields} from '../../packages/content-schema/g1-power-outfit-reference-fields.mjs';
import {g1OutfitReferenceFields} from '../../packages/content-schema/g1-outfit-reference-fields.mjs';
import {createG1HullLocalIdentity} from '../../packages/content-schema/g1-hull-local-identity.mjs';
import {checkG1LocationOccupancy} from '../../packages/content-schema/g1-location-occupancy.mjs';
import {checkG1GroupNumberUniqueness} from '../../packages/content-schema/g1-group-number-uniqueness.mjs';
const root=new URL('../../',import.meta.url),read=async p=>JSON.parse(await readFile(new URL(p,root)));
const ajv=new Ajv2020({strict:true,allErrors:false});
const schemas=['content-id.v1.schema.json','g1-faction-candidate.v0.schema.json','g1-license-candidate.v0.schema.json','g1-visual-candidate.v0.schema.json','g1-collision-candidate.v0.schema.json','g1-outfit-candidate.v0.schema.json','g1-weapon-candidate.v0.schema.json'];
for(const file of schemas)ajv.addSchema(await read(`packages/content-schema/${file}`));
const baseShape=ajv.compile(await read('packages/content-schema/g1-records.v0.schema.json'));
const bundleShape=ajv.compile(await read('packages/content-schema/g1-candidate-bundle.v0.schema.json'));
const candidateTypes=[['g1-faction-candidate.v0.schema.json','faction'],['g1-license-candidate.v0.schema.json','license'],['g1-visual-candidate.v0.schema.json','asset'],['g1-collision-candidate.v0.schema.json','collision'],['g1-outfit-candidate.v0.schema.json','outfit'],['g1-weapon-candidate.v0.schema.json','weapon']];
const classifiers=await Promise.all(candidateTypes.map(async([file,category])=>({category,validate:ajv.getSchema((await read(`packages/content-schema/${file}`)).$id)})));
const originals=await Promise.all(['ship.meridian.json','outfit.reactor.json','outfit.drive.json','loadout.meridian.json'].map(f=>read(`content/fixtures/g1/${f}`)));
const direct=await read('content/fixtures/g1-candidates/records.draft.json'),extra=await read('content/fixtures/g1-candidates/transitive-records.draft.json');
const hullSource=await read('content/fixtures/g1-provenance/meridian-generator-source.draft.json'),equipmentSources=await read('content/fixtures/g1-provenance/equipment-generators.draft.json');
const types=['hull','reactor','drive','loadout'],baseKinds={hull:'hull',reactor:'outfit',drive:'outfit',loadout:'loadout'},fields={hullId:'hull',outfitId:'outfit',ammoId:'ammo'};
// Fixed inventory for this experiment only, not an authoritative content catalog.
const expectedBase=new Map([
  ['ship.human.meridian_light_freighter','hull'],
  ['outfit.human.fusion_reactor_mk1','reactor'],
  ['outfit.human.drive_mk1','drive'],
  ['loadout.human.meridian_trader','loadout']
]);
function sampleBase(){return originals.map((r,i)=>({...structuredClone(r),recordType:types[i],schemaVersion:0,contentVersion:'fixture.0',provenance:{tier:'inspired',note:'synthetic closure experiment',sourceRecordIds:[]}}));}
function exercise(base,bundles){
  if(base.some(r=>!baseShape(r))||bundles.some(b=>!bundleShape(b)))throw Error('INVALID_SHAPE');
  if(base.length!==expectedBase.size||new Set(base.map(r=>r.id)).size!==expectedBase.size||base.some(r=>expectedBase.get(r.id)!==r.recordType))throw Error('BASE_INVENTORY_MISMATCH');
  const identities=base.map(r=>({id:r.id,category:baseKinds[r.recordType]}));
  const candidates=bundles.flatMap(b=>b.records);
  for(const record of candidates){const matches=classifiers.filter(c=>c.validate(record));if(matches.length!==1)throw Error('INVALID_CATEGORY');identities.push({id:record.id,category:matches[0].category});}
  const registry=createReferenceRegistry(identities,new Set(['hull','outfit','loadout','faction','license','asset','collision','weapon','ammo']));
  const refs=base.flatMap(r=>{
    if(r.recordType==='hull')return g1HullReferenceFields(r).map(ref=>({...ref,source:r.id}));
    if(r.recordType==='loadout')return g1LoadoutReferenceFields(r).map(ref=>({...ref,category:fields[ref.field],source:r.id}));
    return g1PowerOutfitReferenceFields(r).map(ref=>({...ref,source:r.id}));
  });
  for(const record of candidates.filter(r=>r.kind==='utility'||r.kind==='fixed_weapon'))refs.push(...g1OutfitReferenceFields(record).map(ref=>({...ref,source:record.id})));
  const errors=refs.flatMap(ref=>{const result=registry.resolve(ref.id,ref.category);return result.ok?[]:[{source:ref.source,path:ref.path,code:result.code}];});
  return {refs,errors};
}
// A fixed review inventory and private frozen copy are experimental only; they
// do not specify canonical bytes, immutable storage or a publication protocol.
const expectedCandidates=[
  ['faction.earth','license.civilian_pilot','asset.ship.human.meridian','asset.outfit.human.reactor_mk1','asset.outfit.human.drive_mk1','collision.ship.human.meridian','outfit.human.cargo_scanner','outfit.human.light_pulse_cannon'],
  ['asset.outfit.human.cargo_scanner','asset.outfit.human.light_pulse_cannon','weapon.human.light_pulse_cannon']
];
// Exact selected source/path/category/target tuples for this review fixture.
const expectedEdges=[
  ['ship.human.meridian_light_freighter','/factionId','faction','faction.earth'],
  ['ship.human.meridian_light_freighter','/assetId','asset','asset.ship.human.meridian'],
  ['ship.human.meridian_light_freighter','/collisionId','collision','collision.ship.human.meridian'],
  ['ship.human.meridian_light_freighter','/defaultLoadoutId','loadout','loadout.human.meridian_trader'],
  ['ship.human.meridian_light_freighter','/acquisition/licenseIds/0','license','license.civilian_pilot'],
  ['outfit.human.fusion_reactor_mk1','/assetId','asset','asset.outfit.human.reactor_mk1'],
  ['outfit.human.drive_mk1','/assetId','asset','asset.outfit.human.drive_mk1'],
  ['loadout.human.meridian_trader','/hullId','hull','ship.human.meridian_light_freighter'],
  ['loadout.human.meridian_trader','/installed/0/outfitId','outfit','outfit.human.fusion_reactor_mk1'],
  ['loadout.human.meridian_trader','/installed/1/outfitId','outfit','outfit.human.drive_mk1'],
  ['loadout.human.meridian_trader','/installed/2/outfitId','outfit','outfit.human.cargo_scanner'],
  ['loadout.human.meridian_trader','/installed/3/outfitId','outfit','outfit.human.light_pulse_cannon'],
  ['outfit.human.cargo_scanner','/assetId','asset','asset.outfit.human.cargo_scanner'],
  ['outfit.human.light_pulse_cannon','/assetId','asset','asset.outfit.human.light_pulse_cannon'],
  ['outfit.human.light_pulse_cannon','/weaponId','weapon','weapon.human.light_pulse_cannon']
].map(row=>JSON.stringify(row)).sort();
function freezeTree(value){if(value && typeof value==='object'){for(const child of Object.values(value))freezeTree(child);Object.freeze(value);}return value;}
function snapshotReview(base,bundles){
  const snapshot=freezeTree(structuredClone({base,bundles}));
  if(snapshot.bundles.length!==expectedCandidates.length)throw Error('CANDIDATE_INVENTORY_MISMATCH');
  snapshot.bundles.forEach((bundle,i)=>{
    if(!Array.isArray(bundle?.records))throw Error('CANDIDATE_INVENTORY_MISMATCH');
    const ids=bundle.records.map(r=>r?.id),expected=expectedCandidates[i];
    if(ids.length!==expected.length||new Set(ids).size!==expected.length||ids.some(id=>!expected.includes(id)))throw Error('CANDIDATE_INVENTORY_MISMATCH');
  });
  const result=exercise(snapshot.base,snapshot.bundles);
  if(result.errors.length)throw Error('REFERENCE_RESOLUTION_FAILED');
  const actual=result.refs.map(({source,path,category,id})=>JSON.stringify([source,path,category,id])).sort();
  if(actual.length!==expectedEdges.length||actual.some((edge,i)=>edge!==expectedEdges[i]))throw Error('REFERENCE_INVENTORY_MISMATCH');
  const hull=snapshot.base.find(r=>r.recordType==='hull'),loadout=snapshot.base.find(r=>r.recordType==='loadout');
  if(loadout.hullId!==hull.id)throw Error('HULL_BINDING_MISMATCH');
  if(!checkG1GroupNumberUniqueness(loadout.weaponGroups).ok)throw Error('DUPLICATE_GROUP_NUMBER');
  const locations=createG1HullLocalIdentity(hull);
  if(!locations.ok)throw Error('DUPLICATE_LOCAL_LOCATION');
  if(!checkG1LocationOccupancy(loadout.installed).ok)throw Error('LOCATION_OCCUPIED');
  for(const entry of loadout.installed){
    const kind=Object.hasOwn(entry,'slotId')?'slot':'mount';
    const resolved=locations.resolve(kind,entry[kind==='slot'?'slotId':'mountId']);
    if(!resolved.ok)throw Error('MISSING_LOCAL_LOCATION');
    // The two accepted fixture-only comparisons do not establish full fit.
    const expected=entry.outfitId==='outfit.human.cargo_scanner'?['slot','utility']:entry.outfitId==='outfit.human.light_pulse_cannon'?['mount','fixed_weapon']:null;
    if(expected){
      const outfit=snapshot.bundles.flatMap(b=>b.records).find(r=>r.id===entry.outfitId);
      const location=(kind==='slot'?hull.slots:hull.mounts)[resolved.index];
      if(kind!==expected[0]||location.kind!==expected[1]||outfit?.kind!==expected[1]||!Number.isSafeInteger(outfit.size)||outfit.size<=0||!Number.isSafeInteger(location.maxSize)||location.maxSize<=0||outfit.size>location.maxSize)throw Error('FIXTURE_FIT_SIZE_MISMATCH');
    }
  }
  // Only resolve declared group IDs in this hull's mount namespace. Membership,
  // sharing and equipped-weapon policies remain separate decisions.
  for(const group of loadout.weaponGroups)for(const mountId of group.mountIds){
    if(!locations.resolve('mount',mountId).ok)throw Error('MISSING_GROUP_MOUNT');
  }
  return {snapshot,...result};
}
test('schema-validated adapted examples and candidate bundles have the selected reference closure',()=>{
  const result=exercise(sampleBase(),[direct,extra]);assert.equal(result.refs.length,15);assert.deepEqual(result.errors,[]);
});
test('missing target, wrong category and duplicate IDs fail the selected closure',()=>{
  let changed=structuredClone(extra);changed.records=changed.records.filter(r=>r.id!=='asset.outfit.human.cargo_scanner');
  assert.ok(exercise(sampleBase(),[direct,changed]).errors.some(e=>e.code==='MISSING_REFERENCE'));
  changed=structuredClone(extra);changed.records=changed.records.filter(r=>r.id!=='asset.outfit.human.cargo_scanner');
  changed.records.find(r=>r.kind==='weapon').id='asset.outfit.human.cargo_scanner';
  assert.ok(exercise(sampleBase(),[direct,changed]).errors.some(e=>e.code==='WRONG_CATEGORY'));
  changed=structuredClone(extra);changed.records.push(structuredClone(direct.records[0]));
  assert.throws(()=>exercise(sampleBase(),[direct,changed]),/Duplicate/);
});
test('schema failure blocks extraction rather than accepting a partial reference set',()=>{
  const base=sampleBase();delete base[3].ammo;assert.throws(()=>exercise(base,[direct,extra]),/INVALID_SHAPE/);
  const invalid=structuredClone(direct);invalid.records.find(r=>r.kind==='fixed_weapon').status='accepted';
  assert.throws(()=>exercise(sampleBase(),[invalid,extra]),/INVALID_SHAPE/);
});
test('the fixed example inventory rejects missing, duplicate and substituted base records',()=>{
  const base=sampleBase();
  assert.throws(()=>exercise([],[direct,extra]),/BASE_INVENTORY_MISMATCH/);
  for(let i=0;i<base.length;i++)assert.throws(()=>exercise(base.filter((_,j)=>i!==j),[direct,extra]),/BASE_INVENTORY_MISMATCH/);
  const duplicate=structuredClone(base);duplicate[1]=structuredClone(duplicate[2]);
  assert.throws(()=>exercise(duplicate,[direct,extra]),/BASE_INVENTORY_MISMATCH/);
  const substituted=structuredClone(base);substituted[0].id='ship.human.other';
  assert.throws(()=>exercise(substituted,[direct,extra]),/BASE_INVENTORY_MISMATCH/);
  const swapped=structuredClone(base);[swapped[1].id,swapped[2].id]=[swapped[2].id,swapped[1].id];
  assert.throws(()=>exercise(swapped,[direct,extra]),/BASE_INVENTORY_MISMATCH/);
});
test('the private frozen review snapshot binds schema and reference checks to one candidate set',()=>{
  const base=sampleBase(),bundles=structuredClone([direct,extra]);
  const result=snapshotReview(base,bundles);
  assert.equal(result.refs.length,15);assert.deepEqual(result.errors,[]);
  bundles[0].records.length=0;base[0].id='ship.human.other';
  assert.equal(result.snapshot.base[0].id,'ship.human.meridian_light_freighter');
  assert.equal(result.snapshot.bundles[0].records.length,8);
  assert.throws(()=>{result.snapshot.base[0].id='ship.human.other';},TypeError);
  assert.throws(()=>{result.snapshot.bundles[0].records.pop();},TypeError);
});
test('review inventory detects removed source and target even when their edge is removed',()=>{
  const base=sampleBase(),bundles=structuredClone([direct,extra]);
  base.find(r=>r.recordType==='loadout').installed=base.find(r=>r.recordType==='loadout').installed.filter(r=>r.outfitId!=='outfit.human.cargo_scanner');
  bundles[0].records=bundles[0].records.filter(r=>r.id!=='outfit.human.cargo_scanner');
  bundles[1].records=bundles[1].records.filter(r=>r.id!=='asset.outfit.human.cargo_scanner');
  assert.deepEqual(exercise(base,bundles).errors,[]);
  assert.throws(()=>snapshotReview(base,bundles),/CANDIDATE_INVENTORY_MISMATCH/);
  assert.throws(()=>snapshotReview(sampleBase(),[direct]),/CANDIDATE_INVENTORY_MISMATCH/);
});
test('fixed selected edges reject omission, replacement and extra occurrences',()=>{
  let base=sampleBase(),loadout=base.find(r=>r.recordType==='loadout');
  loadout.installed.splice(2,1);
  assert.deepEqual(exercise(base,[direct,extra]).errors,[]);
  assert.throws(()=>snapshotReview(base,[direct,extra]),/REFERENCE_INVENTORY_MISMATCH/);
  base=sampleBase();loadout=base.find(r=>r.recordType==='loadout');
  loadout.installed[2].outfitId='outfit.human.drive_mk1';
  assert.deepEqual(exercise(base,[direct,extra]).errors,[]);
  assert.throws(()=>snapshotReview(base,[direct,extra]),/REFERENCE_INVENTORY_MISMATCH/);
  base=sampleBase();loadout=base.find(r=>r.recordType==='loadout');
  loadout.installed.push({slotId:'utility_b',outfitId:'outfit.human.cargo_scanner'});
  assert.deepEqual(exercise(base,[direct,extra]).errors,[]);
  assert.throws(()=>snapshotReview(base,[direct,extra]),/REFERENCE_INVENTORY_MISMATCH/);
});
test('review checks local assignments in the selected hull and namespace',()=>{
  const base=sampleBase();
  base.find(r=>r.recordType==='loadout').installed[2].slotId='missing_slot';
  assert.throws(()=>snapshotReview(base,[direct,extra]),/MISSING_LOCAL_LOCATION/);
  base.find(r=>r.recordType==='loadout').installed[2].slotId='nose_a';
  assert.throws(()=>snapshotReview(base,[direct,extra]),/MISSING_LOCAL_LOCATION/);
  base.find(r=>r.recordType==='loadout').installed[2].slotId='utility_a';
  assert.deepEqual(snapshotReview(base,[direct,extra]).errors,[]);
  const hull=base.find(r=>r.recordType==='hull');
  hull.slots.push({...hull.slots[0],maxSize:hull.slots[0].maxSize+1});
  assert.throws(()=>snapshotReview(base,[direct,extra]),/DUPLICATE_LOCAL_LOCATION/);
});
test('selected-edge inventory does not establish provenance closure',()=>{
  const base=sampleBase();
  base.find(r=>r.recordType==='hull').provenance.sourceRecordIds=['source.missing'];
  const result=snapshotReview(base,[direct,extra]);
  assert.deepEqual(result.errors,[]);
  assert.equal(result.refs.length,15);
});
test('review rejects schema-valid duplicate occupancy of an existing slot',()=>{
  const base=sampleBase(),loadout=base.find(r=>r.recordType==='loadout');
  loadout.installed[2].slotId='reactor';
  assert.equal(baseShape(loadout),true);
  assert.deepEqual(exercise(base,[direct,extra]).errors,[]);
  assert.throws(()=>snapshotReview(base,[direct,extra]),/LOCATION_OCCUPIED/);
});
test('the two selected fixture size comparisons reject oversize and wrong kind',()=>{
  let bundles=structuredClone([direct,extra]);
  bundles[0].records.find(r=>r.id==='outfit.human.cargo_scanner').size=2;
  assert.throws(()=>snapshotReview(sampleBase(),bundles),/FIXTURE_FIT_SIZE_MISMATCH/);
  bundles=structuredClone([direct,extra]);
  bundles[0].records.find(r=>r.id==='outfit.human.light_pulse_cannon').size=2;
  assert.throws(()=>snapshotReview(sampleBase(),bundles),/FIXTURE_FIT_SIZE_MISMATCH/);
  const base=sampleBase();base.find(r=>r.recordType==='hull').slots.find(s=>s.id==='utility_a').kind='reactor';
  assert.throws(()=>snapshotReview(base,[direct,extra]),/FIXTURE_FIT_SIZE_MISMATCH/);
  const wrongMount=sampleBase();wrongMount.find(r=>r.recordType==='hull').mounts.find(m=>m.id==='nose_a').kind='missile_rack';
  assert.throws(()=>snapshotReview(wrongMount,[direct,extra]),/FIXTURE_FIT_SIZE_MISMATCH/);
  const namespace=sampleBase(),hull=namespace.find(r=>r.recordType==='hull'),loadout=namespace.find(r=>r.recordType==='loadout');
  hull.mounts.push({...hull.mounts[0],id:'utility_a'});
  loadout.installed[2]={mountId:'utility_a',outfitId:'outfit.human.cargo_scanner'};
  assert.equal(baseShape(hull),true);assert.equal(baseShape(loadout),true);
  assert.throws(()=>snapshotReview(namespace,[direct,extra]),/FIXTURE_FIT_SIZE_MISMATCH/);
  assert.deepEqual(snapshotReview(sampleBase(),[direct,extra]).errors,[]);
});
test('complete review fails closed on same-ID wrong-category targets',()=>{
  const bundles=structuredClone([direct,extra]);
  const index=bundles[0].records.findIndex(r=>r.id==='asset.ship.human.meridian');
  const replacement=structuredClone(bundles[0].records.find(r=>r.kind==='faction'));
  replacement.id='asset.ship.human.meridian';bundles[0].records[index]=replacement;
  assert.ok(exercise(sampleBase(),bundles).errors.some(e=>e.code==='WRONG_CATEGORY'));
  assert.throws(()=>snapshotReview(sampleBase(),bundles),/REFERENCE_RESOLUTION_FAILED/);
});
test('weapon group mount IDs resolve in the selected hull mount namespace',()=>{
  const base=sampleBase(),loadout=base.find(r=>r.recordType==='loadout');
  loadout.weaponGroups[0].mountIds=['missing_mount'];
  assert.equal(baseShape(loadout),true);
  assert.throws(()=>snapshotReview(base,[direct,extra]),/MISSING_GROUP_MOUNT/);
  loadout.weaponGroups[0].mountIds=['utility_a'];
  assert.equal(baseShape(loadout),true);
  assert.throws(()=>snapshotReview(base,[direct,extra]),/MISSING_GROUP_MOUNT/);
  loadout.weaponGroups[0].mountIds=['nose_a'];
  assert.deepEqual(snapshotReview(base,[direct,extra]).errors,[]);
});
test('group uniqueness rejects duplicate numbers without deciding shared mounts',()=>{
  let base=sampleBase(),loadout=base.find(r=>r.recordType==='loadout');
  loadout.weaponGroups.push({group:1,mountIds:['rack_a']});
  assert.equal(baseShape(loadout),true);
  assert.throws(()=>snapshotReview(base,[direct,extra]),/DUPLICATE_GROUP_NUMBER/);
  base=sampleBase();loadout=base.find(r=>r.recordType==='loadout');
  loadout.weaponGroups.push({group:2,mountIds:['nose_a']});
  assert.equal(baseShape(loadout),true);
  assert.deepEqual(snapshotReview(base,[direct,extra]).errors,[]);
});
test('WIP source associations join the selected visual snapshot and captured byte hashes',async()=>{
  const {snapshot}=snapshotReview(sampleBase(),[direct,extra]);
  const expected=[
    ['source.g1.meridian_blockout_generator_v003','asset.ship.human.meridian','assets/source/human/meridian/generate-blockout.mjs','assets/runtime/human/meridian_light_freighter.blockout.v003.glb','assets/manifests/meridian-wip-v003.draft.json'],
    ['source.g1.reactor_generator_v001','asset.outfit.human.reactor_mk1','assets/source/human/reactor-mk1/generate.mjs','assets/runtime/human/fusion_reactor_mk1.blockout.v001.glb','assets/source/human/reactor-mk1/README.md'],
    ['source.g1.drive_generator_v001','asset.outfit.human.drive_mk1','assets/source/human/drive-mk1/generate.mjs','assets/runtime/human/drive_mk1.blockout.v001.glb','assets/source/human/drive-mk1/README.md'],
    ['source.g1.scanner_generator_v002','asset.outfit.human.cargo_scanner','assets/source/human/cargo-scanner/generate-v002.mjs','assets/runtime/human/cargo_scanner.blockout.v002.glb','assets/source/human/cargo-scanner/v002-review.md'],
    ['source.g1.pulse_generator_v001','asset.outfit.human.light_pulse_cannon','assets/source/human/light-pulse/generate.mjs','assets/runtime/human/light_pulse_cannon.blockout.v001.glb','assets/source/human/light-pulse/README.md']
  ];
  const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
  const captures=await Promise.all(expected.map(async([id,,source,runtime,notes])=>{
    const [a,b,c]=await Promise.all([source,runtime,notes].map(path=>readFile(new URL(path,root))));
    return {id,sourceHash:sha(a),runtimeHash:sha(b),notes:c.toString('utf8')};
  }));
  const evidence=freezeTree(structuredClone({hullSource,equipmentSources,captures}));
  function check(value){
    if(value.hullSource.status!=='draft_not_approved'||value.hullSource.rightsReview!=='unreviewed'||value.equipmentSources.status!=='draft_not_approved'||value.equipmentSources.rightsReview!=='unreviewed')return false;
    const sources=[value.hullSource,...value.equipmentSources.records],visuals=snapshot.bundles.flatMap(b=>b.records);
    if(sources.length!==expected.length)return false;
    return expected.every(([id,assetId,sourcePath,runtimePath,notesPath])=>{
      const matching=sources.filter(s=>s.id===id),assets=visuals.filter(v=>v.id===assetId);
      if(matching.length!==1||assets.length!==1||matching[0].visualAssetId!==assetId)return false;
      const source=matching[0],visual=assets[0],captured=value.captures.find(c=>c.id===id);
      if(!captured||source.sourcePath!==sourcePath||visual.candidateRuntimePath!==runtimePath||visual.provenanceRecord!==notesPath)return false;
      if(id===expected[0][0]){
        const manifest=JSON.parse(captured.notes);
        return source.manifestPath===notesPath&&source.sha256===captured.sourceHash&&manifest.candidateAssetId===assetId&&manifest.source?.path===sourcePath&&manifest.source.sha256===captured.sourceHash&&manifest.runtime?.path===runtimePath&&manifest.runtime.sha256===captured.runtimeHash;
      }
      return source.notesPath===notesPath&&source.runtimePath===runtimePath&&source.sourceSha256===captured.sourceHash&&source.runtimeSha256===captured.runtimeHash&&captured.notes.includes(captured.sourceHash)&&captured.notes.includes(captured.runtimeHash);
    });
  }
  assert.equal(check(evidence),true);
  let changed=structuredClone(evidence);changed.equipmentSources.records.pop();assert.equal(check(changed),false);
  changed=structuredClone(evidence);changed.hullSource.visualAssetId='asset.outfit.human.drive_mk1';assert.equal(check(changed),false);
  changed=structuredClone(evidence);changed.equipmentSources.rightsReview='approved';assert.equal(check(changed),false);
  changed=structuredClone(evidence);changed.captures[1].sourceHash='0'.repeat(64);assert.equal(check(changed),false);
});

import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {reportG1Sources,reviewHullManifest} from './g1-source-presence-draft.mjs';
import {createHash} from 'node:crypto';
const root=new URL('../../',import.meta.url);
const inputs=await Promise.all(['content/fixtures/g1-candidates/records.draft.json','content/fixtures/g1-candidates/transitive-records.draft.json'].map(async p=>JSON.parse(await readFile(new URL(p,root)))));
test('fixed review inventory reports missing files and explicit unresolved provenance',async()=>{
  const checked=[],report=await reportG1Sources(inputs,async path=>{checked.push(path);return path.endsWith('v003.glb')?'missing':'present_file';});
  assert.equal(report.assets.length,5);assert.equal(checked.length,15);
  assert.ok(report.assets.every(r=>r.recordStatus==='matched'));
  assert.equal(report.assets[0].runtime.status,'missing');assert.equal(report.rights,'unreviewed');
  assert.match(report.sourceRecordIds,/unresolved/);
});
test('fixed hull manifest matches source and runtime bytes and rejects altered association',async()=>{
  const paths=['assets/manifests/meridian-wip-v003.draft.json','assets/source/human/meridian/generate-blockout.mjs','assets/runtime/human/meridian_light_freighter.blockout.v003.glb'];
  const [manifestBytes,source,runtime]=await Promise.all(paths.map(p=>readFile(new URL(p,root))));
  const manifest=JSON.parse(manifestBytes),digest=b=>createHash('sha256').update(b).digest('hex');
  assert.equal(reviewHullManifest(manifest,digest(source),digest(runtime)).status,'manifest_hashes_match');
  assert.equal(reviewHullManifest(manifest,digest(source),digest(Buffer.from('changed'))).status,'hash_mismatch');
  const changed=structuredClone(manifest);changed.runtime.path='assets/runtime/other.glb';
  assert.equal(reviewHullManifest(changed,digest(source),digest(runtime)).status,'identity_or_path_mismatch');
  assert.equal(reviewHullManifest(manifest,null,digest(runtime)).status,'missing_source_or_runtime');
  assert.equal(reviewHullManifest(null,digest(source),digest(runtime)).status,'missing_manifest');
});
test('missing, duplicate and altered records are reported without inspecting their supplied paths',async()=>{
  const changed=structuredClone(inputs),records=changed[0].records;
  const hull=records.find(r=>r.id==='asset.ship.human.meridian');hull.provenanceRecord='../../outside';
  const reactor=records.find(r=>r.id==='asset.outfit.human.reactor_mk1');records.push(structuredClone(reactor));
  changed[1].records=changed[1].records.filter(r=>r.id!=='asset.outfit.human.cargo_scanner');
  const checked=[],report=await reportG1Sources(changed,async p=>{checked.push(p);return 'present_file';});
  assert.equal(report.assets[0].recordStatus,'path_mismatch');assert.equal(report.assets[1].recordStatus,'duplicate');
  assert.equal(report.assets[3].recordStatus,'missing');assert.ok(!checked.includes('../../outside'));
});

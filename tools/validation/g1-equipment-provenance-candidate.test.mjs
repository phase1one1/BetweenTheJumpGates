// Review of fixed local artifacts only; no paths supplied by records are opened.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const root=new URL('../../',import.meta.url),read=p=>readFile(new URL(p,root));
const expected=[
  ['source.g1.reactor_generator_v001','asset.outfit.human.reactor_mk1','assets/source/human/reactor-mk1/generate.mjs','assets/runtime/human/fusion_reactor_mk1.blockout.v001.glb','assets/source/human/reactor-mk1/README.md'],
  ['source.g1.drive_generator_v001','asset.outfit.human.drive_mk1','assets/source/human/drive-mk1/generate.mjs','assets/runtime/human/drive_mk1.blockout.v001.glb','assets/source/human/drive-mk1/README.md'],
  ['source.g1.scanner_generator_v002','asset.outfit.human.cargo_scanner','assets/source/human/cargo-scanner/generate-v002.mjs','assets/runtime/human/cargo_scanner.blockout.v002.glb','assets/source/human/cargo-scanner/v002-review.md'],
  ['source.g1.pulse_generator_v001','asset.outfit.human.light_pulse_cannon','assets/source/human/light-pulse/generate.mjs','assets/runtime/human/light_pulse_cannon.blockout.v001.glb','assets/source/human/light-pulse/README.md']
];
const input=JSON.parse(await read('content/fixtures/g1-provenance/equipment-generators.draft.json'));
const wrappers=await Promise.all(['content/fixtures/g1-candidates/records.draft.json','content/fixtures/g1-candidates/transitive-records.draft.json'].map(async p=>JSON.parse(await read(p))));
const sha=b=>createHash('sha256').update(b).digest('hex');
function matches(r,e,source,runtime,notes,visual){return r.id===e[0]&&r.visualAssetId===e[1]&&r.sourcePath===e[2]&&r.runtimePath===e[3]&&r.notesPath===e[4]&&r.sourceSha256===sha(source)&&r.runtimeSha256===sha(runtime)&&notes.includes(r.sourceSha256)&&notes.includes(r.runtimeSha256)&&visual?.candidateRuntimePath===e[3]&&visual?.provenanceRecord===e[4];}
test('four proposed source associations match fixed local bytes, notes and visual records',async()=>{
  assert.equal(input.status,'draft_not_approved');assert.equal(input.rightsReview,'unreviewed');assert.equal(input.sourceClaim,'local_artifacts_only_not_lore_evidence');assert.equal(input.records.length,4);
  const all=wrappers.flatMap(w=>w.records);
  for(const e of expected){
    const records=input.records.filter(r=>r.id===e[0]),visuals=all.filter(r=>r.id===e[1]);assert.equal(records.length,1);assert.equal(visuals.length,1);
    const [source,runtime,notes]=await Promise.all(e.slice(2).map(read));
    assert.equal(matches(records[0],e,source,runtime,notes.toString('utf8'),visuals[0]),true,e[0]);
    assert.equal(matches(records[0],e,Buffer.from('changed'),runtime,notes.toString('utf8'),visuals[0]),false);
    assert.equal(matches(records[0],e,source,Buffer.from('changed'),notes.toString('utf8'),visuals[0]),false);
    assert.equal(matches(records[0],e,source,runtime,'',visuals[0]),false);
  }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,lstat,mkdtemp,mkdir,writeFile,symlink,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {reportG1Sources} from '../validation/g1-source-presence-draft.mjs';
const root=new URL('../../',import.meta.url),read=async p=>JSON.parse(await readFile(new URL(p,root),'utf8'));
const inputs=await Promise.all(['content/fixtures/g1-candidates/records.draft.json','content/fixtures/g1-candidates/transitive-records.draft.json'].map(read));
const exact=[
  ['asset.ship.human.meridian','assets/runtime/human/meridian_light_freighter.blockout.v003.glb','assets/manifests/meridian-wip-v003.draft.json','assets/source/human/meridian/generate-blockout.mjs'],
  ['asset.outfit.human.reactor_mk1','assets/runtime/human/fusion_reactor_mk1.blockout.v001.glb','assets/source/human/reactor-mk1/README.md','assets/source/human/reactor-mk1/generate.mjs'],
  ['asset.outfit.human.drive_mk1','assets/runtime/human/drive_mk1.blockout.v001.glb','assets/source/human/drive-mk1/README.md','assets/source/human/drive-mk1/generate.mjs'],
  ['asset.outfit.human.cargo_scanner','assets/runtime/human/cargo_scanner.blockout.v002.glb','assets/source/human/cargo-scanner/v002-review.md','assets/source/human/cargo-scanner/generate-v002.mjs'],
  ['asset.outfit.human.light_pulse_cannon','assets/runtime/human/light_pulse_cannon.blockout.v001.glb','assets/source/human/light-pulse/README.md','assets/source/human/light-pulse/generate.mjs']
];
test('actual candidates select the exact five ID/path triples and no arbitrary paths',async()=>{
  const called=[],report=await reportG1Sources(inputs,async p=>{called.push(p);return 'present_file';});
  assert.deepEqual(report.assets.map(r=>[r.id,r.runtime.path,r.provenance.path,r.generator.path]),exact);
  assert.deepEqual(called,exact.flatMap(row=>row.slice(1)));assert.ok(report.assets.every(r=>r.recordStatus==='matched'));
});
test('inspect failure propagates, and matched is not source-schema or approval validation',async()=>{
  await assert.rejects(reportG1Sources(inputs,async()=>{throw Object.assign(Error('denied'),{code:'EACCES'});}),/denied/);
  const changed=structuredClone(inputs);changed[0].records.find(r=>r.id===exact[0][0]).status='approved';
  assert.equal((await reportG1Sources(changed,async()=> 'missing')).assets[0].recordStatus,'matched');
});
test('final-component lstat alone follows an ancestor symlink',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'b5-presence-review-'));
  try{await mkdir(join(dir,'real'));await writeFile(join(dir,'real','asset'),'x');await symlink(join(dir,'real'),join(dir,'link'),'dir');
    assert.equal((await lstat(join(dir,'link'))).isSymbolicLink(),true);
    assert.equal((await lstat(join(dir,'link','asset'))).isFile(),true);
  }finally{await rm(dir,{recursive:true,force:true});}
});

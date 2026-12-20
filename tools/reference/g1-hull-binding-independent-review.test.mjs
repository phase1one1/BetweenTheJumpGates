// Isolated mutation of review fixtures; never modifies project assets.
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,copyFile,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {dirname,join,resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
const root=new URL('../../',import.meta.url);

test('coordinated path/revision changes fail before fixed binary acquisition',async()=>{
  const base=resolve(tmpdir()),dir=await mkdtemp(join(base,'b5-hull-review-'));
  const files=['tools/validation/g1-hull-binding-review.test.mjs','content/fixtures/g1-candidates/records.draft.json',
    'assets/manifests/meridian-wip-v003.draft.json','assets/source/human/meridian/generate-blockout.mjs'];
  try {
    for(const path of files){await mkdir(dirname(join(dir,path)),{recursive:true});await copyFile(new URL(path,root),join(dir,path));}
    const cp=join(dir,files[1]),mp=join(dir,files[2]);
    const candidates=JSON.parse(await readFile(cp,'utf8')),manifest=JSON.parse(await readFile(mp,'utf8'));
    const asset=candidates.records.find(r=>r.id==='asset.ship.human.meridian');
    const absent='assets/runtime/human/meridian_light_freighter.blockout.v005.glb';
    asset.candidateRuntimePath=absent;manifest.runtime.path=absent;manifest.revision='blockout.v005';
    await writeFile(cp,JSON.stringify(candidates));await writeFile(mp,JSON.stringify(manifest));
    const env={...process.env};delete env.NODE_TEST_CONTEXT;
    const child=spawnSync(process.execPath,['--test',join(dir,files[0])],{cwd:dir,env,encoding:'utf8',timeout:20000,windowsHide:true});
    assert.equal(child.error,undefined);assert.equal(child.signal,null);assert.equal(child.status,1);
    assert.match(child.stdout,/actual G1 draft hull path agrees with its v003 review manifest and bytes/);
    assert.match(child.stdout,/rejects a v006 path swapped under the v003 provenance record and stale bytes/);
    assert.match(child.stdout,/\btests 2\b/);
    assert.match(child.stdout,/meridian_light_freighter\.blockout\.v005\.glb/);
    assert.doesNotMatch(child.stdout+child.stderr,/ENOENT/);
    await assert.rejects(readFile(join(dir,absent)),{code:'ENOENT'});
  } finally {assert.equal(dirname(resolve(dir)),base);await rm(dir,{recursive:true,force:true});}
});

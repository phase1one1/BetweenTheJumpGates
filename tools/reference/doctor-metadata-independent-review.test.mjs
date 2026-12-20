// Isolated diagnostic review; no installations or real external tools are run.
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,copyFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {dirname,join,resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
import {describePackageManagerPin} from '../../scripts/doctor-package.mjs';

test('prerelease text is hidden but lexical validator is not a strict semantic-version parser',()=>{
  const input=JSON.stringify({packageManager:'pnpm@1.2.3-..'});
  assert.equal(describePackageManagerPin(input),'pnpm@1.2.3 (prerelease)');
  assert.equal(describePackageManagerPin(JSON.stringify({packageManager:'pnpm@1.2.3-private-token'})),'pnpm@1.2.3 (prerelease)');
});
test('whole doctor output may expose shell and WSL values even when DATABASE_URL is hidden',async()=>{
  const base=resolve(tmpdir()),dir=await mkdtemp(join(base,'b5-doctor-review-'));
  try {
    await mkdir(join(dir,'scripts'));
    await copyFile(new URL('../../scripts/doctor.mjs',import.meta.url),join(dir,'scripts','doctor.mjs'));
    await copyFile(new URL('../../scripts/doctor-package.mjs',import.meta.url),join(dir,'scripts','doctor-package.mjs'));
    await writeFile(join(dir,'package.json'),'{}');
    const env={...process.env,PATH:dir,Path:dir,ComSpec:join(dir,'missing.exe'),SHELL:'SHELL_REVIEW_MARKER',WSL_DISTRO_NAME:'WSL_REVIEW_MARKER',DATABASE_URL:'DB_PRIVATE_MARKER'};
    const result=spawnSync(process.execPath,[join(dir,'scripts','doctor.mjs')],{env,cwd:dir,encoding:'utf8',timeout:20000,windowsHide:true});
    assert.equal(result.status,0,result.error?.message);
    assert.match(result.stdout,/SHELL_REVIEW_MARKER/);assert.match(result.stdout,/WSL_REVIEW_MARKER/);
    assert.doesNotMatch(result.stdout,/DB_PRIVATE_MARKER/);
  } finally {
    assert.equal(dirname(resolve(dir)),base);
    await rm(dir,{recursive:true,force:true});
  }
});

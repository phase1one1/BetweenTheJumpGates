import assert from 'node:assert/strict';
import test from 'node:test';
import {mkdtemp, mkdir, copyFile, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import { describePackageManagerPin } from './doctor-package.mjs';

test('reports a package-manager pin or a missing declaration', () => {
  assert.equal(describePackageManagerPin('{"packageManager":"pnpm@11.25.0"}'), 'pnpm@11.25.0');
  assert.equal(describePackageManagerPin('{}'), 'not declared');
});

test('malformed or non-object metadata remains a diagnostic, not a crash', () => {
  for (const input of ['', '{', 'null', '[]', '{"packageManager":42}']) {
    assert.equal(describePackageManagerPin(input), 'unavailable (invalid package.json)');
  }
});

test('does not echo malformed, control-bearing or arbitrary prerelease metadata', () => {
  for (const pin of ['','pnpm@11.25.0\nSECRET_VALUE','pnpm@11.25.0\u001b[31m','https://user:SECRET@example.test','pnpm@11.25.0+sha512.abc','pnpm@'+ '9'.repeat(500)]) {
    const result=describePackageManagerPin(JSON.stringify({packageManager:pin}));
    assert.equal(result,'unavailable (invalid packageManager)');
    assert.ok(!result.includes('SECRET'));
  }
  assert.equal(describePackageManagerPin(JSON.stringify({packageManager:'pnpm@11.25.0-SECRET_VALUE'})),'unavailable (invalid packageManager)');
  assert.equal(describePackageManagerPin(JSON.stringify({packageManager:'pnpm@11.25.0-secret'})),'pnpm@11.25.0 (prerelease)');
  assert.equal(describePackageManagerPin(JSON.stringify({packageManager:`pnpm@11.25.0+sha512.${'a'.repeat(128)}`})),'pnpm@11.25.0 (integrity declared)');
});

test('doctor continues after bad metadata without echoing it or environment values', async () => {
  const workspace=await mkdtemp(join(tmpdir(),'doctor-metadata-review-'));
  const scripts=join(workspace,'scripts');await mkdir(scripts);
  await copyFile(new URL('./doctor.mjs',import.meta.url),join(scripts,'doctor.mjs'));
  await copyFile(new URL('./doctor-package.mjs',import.meta.url),join(scripts,'doctor-package.mjs'));
  await writeFile(join(workspace,'package.json'),JSON.stringify({packageManager:'pnpm@11.25.0\nSECRET_PIN_REVIEW'}));
  await writeFile(join(workspace,'.nvmrc'),'v24.14.0\nSECRET_NVM_REVIEW');
  // Empty executable search path prevents unrelated external diagnostic tools from running.
  const env={...process.env,PATH:workspace,Path:workspace,ComSpec:join(workspace,'absent-cmd.exe'),SHELL:'',WSL_DISTRO_NAME:'',DATABASE_URL:'SECRET_DATABASE_REVIEW'};
  const result=spawnSync(process.execPath,[join(scripts,'doctor.mjs')],{cwd:workspace,env,encoding:'utf8',timeout:20000,windowsHide:true});
  assert.equal(result.status,0,result.error?.message);
  assert.match(result.stdout,/Package manager pin: unavailable \(invalid packageManager\)/);
  assert.match(result.stdout,/Node pin: unavailable \(invalid \.nvmrc\)/);
  assert.match(result.stdout,/database default 127\.0\.0\.1:54329/);
  assert.doesNotMatch(result.stdout,/SECRET_PIN_REVIEW|SECRET_NVM_REVIEW|SECRET_DATABASE_REVIEW/);
  await writeFile(join(workspace,'package.json'),'{"packageManager": "SECRET_INCOMPLETE');
  const malformed=spawnSync(process.execPath,[join(scripts,'doctor.mjs')],{cwd:workspace,env,encoding:'utf8',timeout:20000,windowsHide:true});
  assert.equal(malformed.status,0,malformed.error?.message);
  assert.match(malformed.stdout,/Package manager pin: unavailable \(invalid package\.json\)/);
  assert.match(malformed.stdout,/database default 127\.0\.0\.1:54329/);
  assert.doesNotMatch(malformed.stdout,/SECRET_INCOMPLETE|SECRET_NVM_REVIEW|SECRET_DATABASE_REVIEW/);
});

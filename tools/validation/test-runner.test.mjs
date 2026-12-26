// The test runner itself (scripts/test.mjs, scripts/test-snapshot.mjs): what it must never call a pass, and what it must stop.
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdirSync,mkdtempSync,readdirSync,rmSync,writeFileSync} from 'node:fs';
import {basename,dirname,join,relative,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'../..');
mkdirSync(join(root,'.tmp'),{recursive:true});
const dir=mkdtempSync(join(root,'.tmp/runner-test-'));
const logs=join(root,'.tmp/test-run/logs');
test.after(()=>{
  rmSync(dir,{recursive:true,force:true});
  // The inner runs' kept logs belong to this test only.
  for(const name of readdirSync(logs))if(name.startsWith('.tmp__'+basename(dir)))rmSync(join(logs,name),{force:true});
});
const file=(name,source)=>{writeFileSync(join(dir,name),source);return relative(root,join(dir,name)).replaceAll('\\','/');};
// NODE_TEST_CONTEXT would make the inner `node --test` report to this test's own runner.
const env={...process.env};delete env.NODE_TEST_CONTEXT;delete env.B5_TEST_SNAPSHOT;
const run=(...args)=>{const r=spawnSync(process.execPath,['scripts/test.mjs','x',...args],{cwd:root,env,encoding:'utf8'});return {code:r.status,text:r.stdout+r.stderr};};
const pass="import test from 'node:test';test('fine',()=>{});";
// The snapshot is only written on Linux and has its own test below.
const quick=['--no-snapshot'];

test('a name that does not exist stops the run before anything runs, and names the likely file',()=>{
  const r=run(file('a.test.mjs',pass),'packages/sim/save-corpus.test.mjs',...quick);
  assert.equal(r.code,2);assert.match(r.text,/nothing was run/);assert.match(r.text,/did you mean apps\/server\/save-corpus\.test\.mjs/);
  assert.doesNotMatch(r.text,/^files /m);
});
test('a failing test, a file that cannot load and a file without tests all fail the run; a passing one does not',()=>{
  assert.equal(run(file('b.test.mjs',pass),...quick).code,0);
  const r=run(file('bad.test.mjs',"import test from 'node:test';test('broken rule',()=>{throw Error('one is not two');});"),
    file('load.test.mjs',"import './nowhere.mjs';"),file('none.test.mjs','export const nothing=1;'),...quick);
  assert.equal(r.code,1);assert.match(r.text,/failed-files 3/);
  assert.match(r.text,/not ok broken rule/);assert.match(r.text,/one is not two/);
  assert.match(r.text,/load\.test\.mjs \(did not load/);assert.match(r.text,/it declares no test/);assert.match(r.text,/rerun: node scripts\/test\.mjs x /);
});
test('a file that hangs is stopped and reported',()=>{
  const r=run(file('hang.test.mjs',"import test from 'node:test';test('waits',()=>new Promise(()=>setInterval(()=>{},1000)));"),'--timeout','2',...quick);
  assert.equal(r.code,1);assert.match(r.text,/stopped after 2 s/);
});
test('the snapshot serves the same modules as the files, and still refuses a JSON import without its type',{skip:process.platform!=='linux'&&'the snapshot is only used under Linux'},()=>{
  const source=`import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import tactics from '../../content/systems/npc-tactics.json' with {type:'json'};import * as lead from '../../packages/sim/projectile-lead.mjs';
test('same',async()=>{assert.ok(process.env.B5_TEST_SNAPSHOT);
  assert.deepEqual(tactics,JSON.parse(readFileSync(new URL('../../content/systems/npc-tactics.json',import.meta.url),'utf8')));
  assert.equal(typeof lead.interceptPoint,'function');
  await assert.rejects(import('../../content/systems/npc-tactics.json'),/type/);});`;
  const r=run(file('snap.test.mjs',source));
  assert.equal(r.code,0,r.text);
});

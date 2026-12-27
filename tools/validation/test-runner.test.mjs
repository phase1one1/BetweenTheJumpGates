// The test runner itself (scripts/test.mjs, scripts/test-snapshot.mjs): what it must never call a pass, and what it must stop.
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdirSync,mkdtempSync,readFileSync,readdirSync,rmSync,utimesSync,writeFileSync} from 'node:fs';
import {basename,dirname,join,relative,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'../..');
mkdirSync(join(root,'.tmp'),{recursive:true});
const dir=mkdtempSync(join(root,'.tmp/runner-test-'));
const logs=join(root,'.tmp/test-run/logs');
test.after(()=>{
  rmSync(dir,{recursive:true,force:true});
  // The inner runs' kept logs belong to this test only.
  for(const folder of [logs,join(root,'.tmp/test-run/passed')])for(const name of readdirSync(folder))if(name.startsWith('.tmp__'+basename(dir)))rmSync(join(folder,name),{force:true});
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
// Written "a minute ago": what changes while its test runs is no evidence, so a file that was just edited is not kept.
const settled=(name,source)=>{const path=file(name,source),then=new Date(Date.now()-60e3);utimesSync(join(root,path),then,then);return path;};
test('a finished file is reported at once, and --resume runs only what failed or uses something that changed',()=>{
  settled('rule.mjs','export const rule=1;');
  const a=settled('uses.test.mjs',"import test from 'node:test';import {rule} from './rule.mjs';test('rule',()=>{if(rule>1)throw Error('too big');});"),b=settled('alone.test.mjs',pass);
  const first=run(a,b,'--resume',...quick);
  assert.equal(first.code,0,first.text);assert.match(first.text,/^\[1\/2\] ok .*test\.mjs/m);assert.match(first.text,/^\[2\/2\] ok /m);
  const second=run(a,b,'--resume',...quick);
  assert.match(second.text,/2 files passed before/);assert.match(second.text,/^files 2 {2}tests 2 {2}pass 2 /m);assert.doesNotMatch(second.text,/^\[/m);
  assert.match(run(a,b,...quick).text,/^\[2\/2\] ok /m,'x without --resume runs what it is given');
  settled('rule.mjs','export const rule=2;');
  for(const round of [1,2]){const r=run(a,b,'--resume',...quick);assert.equal(r.code,1,'round '+round);assert.match(r.text,/^\[1\/1\] FAIL .*uses\.test\.mjs {2}rule: too big/m);}
});
test('what a test reads, lists and asks about is noted with its result',()=>{
  // .tmp is scratch and not tracked, so this one looks at the repo's own files.
  const path=settled('reads.test.mjs',"import test from 'node:test';import {readFileSync,readdirSync,existsSync} from 'node:fs';test('reads',()=>{readFileSync('AGENTS.md');readdirSync('content/missions');existsSync('docs/nowhere.md');});");
  assert.equal(run(path,'--resume',...quick).code,0);
  const kept=JSON.parse(readFileSync(join(root,'.tmp/test-run/passed',path.replaceAll('/','__')+'.json'),'utf8'));
  for(const use of ['rAGENTS.md','dcontent/missions','edocs/nowhere.md'])assert.ok(kept.uses.includes(use),use);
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

// Offline adversarial suffix review; no database client or real backup.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readdir,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {EventEmitter} from 'node:events';
import {Readable} from 'node:stream';
import {createBackup} from './backup.mjs';

test('suffix rejects terminators, alternate encodings and traversal before effects',async()=>{
  const workspaceRoot=await mkdtemp(join(tmpdir(),'b5-suffix-review-'));let calls=0;
  const valid='0123456789abcdef';
  for(const suffix of [
    '',valid+'\n',valid+'\r',valid+'\r\n',valid+'\u2028',valid+'\u2029',valid+'\0',
    '\ufeff'+valid,valid+' ',valid+'/',valid+'/../../outside',valid.slice(1),valid+'0',
    '0123456789abcdeF','０123456789abcdef',null,0,true,[],{toString(){throw Error('must not coerce');}},
  ]) await assert.rejects(createBackup({workspaceRoot,env:{},suffix,spawnProcess:()=>{calls++;throw Error('must not spawn');}}),/Invalid backup suffix/);
  assert.equal(calls,0);assert.deepEqual(await readdir(workspaceRoot),[]);
});
test('valid lowercase boundary produces one exclusive fake archive and manifest',async()=>{
  const workspaceRoot=await mkdtemp(join(tmpdir(),'b5-suffix-review-')),calls=[];
  const fake=(command,args)=>{
    calls.push({command,args});const child=new EventEmitter();
    if(command==='pg_dump')child.stdout=Readable.from([Buffer.from('offline synthetic archive')]);
    setImmediate(()=>child.emit('close',0,null));return child;
  };
  const suffix='0000000000000000',options={workspaceRoot,env:{},suffix,now:new Date('2026-01-01T00:00:00Z'),spawnProcess:fake};
  const result=await createBackup(options);
  assert.ok(result.path.endsWith(`-${suffix}.dump`));assert.equal((await readFile(result.path)).toString(),'offline synthetic archive');
  assert.deepEqual(calls.map(c=>c.command),['pg_dump','pg_restore']);
  await assert.rejects(createBackup(options),/EEXIST/);assert.equal(calls.length,2);
});

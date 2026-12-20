import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,unlink,rmdir} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {readBoundedFile,readBoundedHandle,DRAFT_MAX_FILE_BYTES} from './bounded-read.mjs';

function shortReader(source, perRead = 2) {
  let offset=0, total=0;
  return { async read(target,start,length,position) {
    assert.equal(position,null);
    const count=Math.min(perRead,length,source.length-offset);
    source.copy(target,start,offset,offset+count); offset+=count; total+=count;
    return {bytesRead:count,buffer:target};
  }, total:()=>total };
}
test('handles repeated short reads and exact-boundary EOF', async () => {
  const reader=shortReader(Buffer.from('abcdef'));
  assert.deepEqual(await readBoundedHandle(reader,6),Buffer.from('abcdef'));
  assert.equal(reader.total(),6);
  assert.deepEqual(await readBoundedHandle(shortReader(Buffer.alloc(0)),0),Buffer.alloc(0));
});
test('detects one excess byte without reading the rest', async () => {
  const reader=shortReader(Buffer.from('abcdefghijk'),1);
  await assert.rejects(readBoundedHandle(reader,4),/exceeds byte limit/);
  assert.equal(reader.total(),5);
});
test('rejects invalid bounds, read results, and propagates read errors', async () => {
  for (const limit of [-1,1.5,Infinity,DRAFT_MAX_FILE_BYTES+1]) await assert.rejects(readBoundedHandle(shortReader(Buffer.alloc(0)),limit),/Invalid provisional/);
  await assert.rejects(readBoundedHandle({read:async()=>({bytesRead:999})},3),/Invalid read result/);
  await assert.rejects(readBoundedHandle({read:async()=>{throw new Error('read failed');}},3),/read failed/);
});
test('opens actual files read-only and enforces limits', async t => {
  const directory=await mkdtemp(join(tmpdir(),'b5-bounded-read-'));
  const path=join(directory,'fixture.json');
  t.after(async()=>{await unlink(path); await rmdir(directory);});
  await writeFile(path,'{"x":1}');
  assert.equal((await readBoundedFile(path,7)).toString(),'{"x":1}');
  await assert.rejects(readBoundedFile(path,6),/exceeds byte limit/);
  assert.equal((await readBoundedFile(path,7)).toString(),'{"x":1}');
});
test('does not read invalid configurations or beyond EOF', async () => {
  let calls=0;
  const handle={read:async()=>{calls++; return {bytesRead:0};}};
  await assert.rejects(readBoundedHandle(handle,DRAFT_MAX_FILE_BYTES+1),/Invalid provisional/);
  assert.equal(calls,0);
  assert.deepEqual(await readBoundedHandle(handle,5),Buffer.alloc(0));
  assert.equal(calls,1);
});

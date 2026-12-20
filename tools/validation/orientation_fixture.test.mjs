import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { validateOrientationFixture } from './orientation_fixture.mjs';

const original = await readFile(new URL('../../assets/fixtures/orientation_fixture.glb', import.meta.url));
function mutateJson(change) {
  const length = original.readUInt32LE(12);
  const doc = JSON.parse(original.toString('utf8', 20, 20 + length));
  change(doc);
  const raw = Buffer.from(JSON.stringify(doc));
  const json = Buffer.alloc(Math.ceil(raw.length / 4) * 4, 0x20);
  raw.copy(json);
  const header = Buffer.from(original.subarray(0,20));
  const binChunk = original.subarray(20 + length);
  header.writeUInt32LE(20 + json.length + binChunk.length,8);
  header.writeUInt32LE(json.length,12);
  return Buffer.concat([header,json,binChunk]);
}
test('fixture passes independent checks', () => assert.equal(validateOrientationFixture(original).totalTriangles,16));
test('rejects socket movement and root rotation', () => {
  const moved = mutateJson(doc => { doc.nodes.find(n=>n.name==='engine_01').translation[2] = -0.35; });
  const rotated = mutateJson(doc => { doc.nodes[0].rotation = [0,1,0,0]; });
  assert.throws(()=>validateOrientationFixture(moved));
  assert.throws(()=>validateOrientationFixture(rotated));
});
test('rejects geometry transform and wrong declared bounds', () => {
  const flipped = mutateJson(doc => { doc.nodes.find(n=>n.name==='forward_minus_z').scale = [1,1,-1]; });
  const wrongBounds = mutateJson(doc => { doc.accessors[0].min[0] = -99; });
  assert.throws(()=>validateOrientationFixture(flipped));
  assert.throws(()=>validateOrientationFixture(wrongBounds));
});
test('rejects truncated binary and out-of-range indices', () => {
  assert.throws(()=>validateOrientationFixture(original.subarray(0,40)));
  const corrupt = Buffer.from(original);
  corrupt.writeUInt16LE(999,corrupt.length-24);
  assert.throws(()=>validateOrientationFixture(corrupt));
});

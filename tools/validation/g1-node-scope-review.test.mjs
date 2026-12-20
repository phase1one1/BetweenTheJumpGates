import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

// Static audit of named nodes in original WIP candidates, not a registry or loader.
const root = new URL('../../assets/runtime/human/', import.meta.url);
const files = {
  hull: 'meridian_light_freighter.blockout.v005.glb',
  drive: 'drive_mk1.blockout.v001.glb',
  reactor: 'fusion_reactor_mk1.blockout.v001.glb',
  cannon: 'light_pulse_cannon.blockout.v001.glb',
  scanner: 'cargo_scanner.blockout.v002.glb',
};
const nodes = {};
for (const [asset, file] of Object.entries(files)) {
  const buffer = await readFile(new URL(file, root));
  assert.equal(buffer.toString('ascii', 0, 4), 'glTF');
  assert.equal(buffer.readUInt32LE(8), buffer.length);
  assert.equal(buffer.toString('ascii', 16, 20), 'JSON');
  const length = buffer.readUInt32LE(12);
  assert.ok(length > 0 && 20 + length <= buffer.length);
  const doc = JSON.parse(buffer.toString('utf8', 20, 20 + length));
  nodes[asset] = doc.nodes.map(n => n.name);
  assert.equal(new Set(nodes[asset]).size, nodes[asset].length, `${asset}: duplicate internal name`);
}
function scoped(asset, name) {
  if (!Object.hasOwn(nodes, asset) || nodes[asset].filter(n => n === name).length !== 1) throw new Error('missing or ambiguous scoped node');
  return [asset, name];
}
function global(name) {
  const found = Object.keys(nodes).filter(asset => nodes[asset].includes(name));
  if (found.length !== 1) throw new Error('missing or ambiguous global node');
  return [found[0], name];
}

test('sampled WIP node names overlap between distinct assets', () => {
  assert.deepEqual(Object.keys(nodes).filter(a => nodes[a].includes('engine_01')), ['hull','drive']);
  assert.deepEqual(Object.keys(nodes).filter(a => nodes[a].includes('install_origin')), ['drive','reactor','scanner']);
  assert.deepEqual(Object.keys(nodes).filter(a => nodes[a].includes('bus_coupler')), ['reactor','scanner']);
  for (const name of ['engine_01','install_origin','bus_coupler']) assert.throws(() => global(name));
  assert.deepEqual(scoped('hull','engine_01'), ['hull','engine_01']);
  assert.deepEqual(scoped('drive','engine_01'), ['drive','engine_01']);
  assert.throws(() => scoped('cannon','engine_01'));
  assert.throws(() => scoped('unknown','engine_01'));
});

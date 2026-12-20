import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { validateBlockout } from './validate-blockout-v005.mjs';

const glb = await readFile(new URL('../../../runtime/human/meridian_light_freighter.blockout.v005.glb', import.meta.url));
validateBlockout(glb);
const size = glb.readUInt32LE(12), original = JSON.parse(glb.toString('utf8', 20, 20 + size));
const clone = () => structuredClone(original);
// Fixture-specific material/dependency review, not a general glTF validator.
function check(doc) {
  for (const key of ['images', 'textures', 'samplers', 'extensionsUsed', 'extensionsRequired', 'extensions']) assert.equal(doc[key], undefined, key);
  assert.equal(doc.buffers.length, 1);
  assert.equal(doc.buffers[0].uri, undefined);
  assert.equal(doc.materials.length, 14);
  assert.equal(new Set(doc.materials.map(m => m.name)).size, 14);
  for (const material of doc.materials) {
    assert.deepEqual(Object.keys(material).sort(), ['doubleSided','name','pbrMetallicRoughness']);
    assert.equal(material.doubleSided, true);
    const pbr = material.pbrMetallicRoughness;
    assert.deepEqual(Object.keys(pbr).sort(), ['baseColorFactor','metallicFactor','roughnessFactor']);
    assert.equal(pbr.baseColorFactor.length, 4);
    assert.ok([...pbr.baseColorFactor, pbr.metallicFactor, pbr.roughnessFactor].every(n => Number.isFinite(n) && n >= 0 && n <= 1));
  }
  const refs = doc.meshes.flatMap(mesh => mesh.primitives.map(primitive => primitive.material));
  assert.equal(refs.length, 14);
  assert.ok(refs.every(index => Number.isInteger(index) && index >= 0 && index < doc.materials.length));
  assert.equal(new Set(refs).size, 14);
}
test('v005 materials are bounded and have no image, texture or external-buffer dependencies', () => check(original));
test('rejects bad material bindings, invalid factors and hidden texture dependencies', () => {
  let doc = clone(); doc.meshes[0].primitives[0].material = 14; assert.throws(() => check(doc));
  doc = clone(); doc.materials[0].pbrMetallicRoughness.baseColorFactor[0] = 1.01; assert.throws(() => check(doc));
  doc = clone(); doc.materials[0].pbrMetallicRoughness.baseColorTexture = {index:0}; assert.throws(() => check(doc));
  doc = clone(); doc.images = [{uri:'untracked.png'}]; assert.throws(() => check(doc));
  doc = clone(); doc.buffers[0].uri = 'external.bin'; assert.throws(() => check(doc));
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { validateBlockout } from './validate-blockout-v005.mjs';

const glb = await readFile(new URL('../../../runtime/human/meridian_light_freighter.blockout.v005.glb', import.meta.url));
const proposal = JSON.parse(await readFile(new URL('./broadphase-v005.draft.json', import.meta.url)));
// Deliberately scoped reader: the fixture validator rejects altered transforms, layout and geometry.
function points(data) {
  validateBlockout(data);
  const length = data.readUInt32LE(12), doc = JSON.parse(data.toString('utf8', 20, 20 + length)), bin = 28 + length;
  return doc.nodes.filter(n => n.mesh !== undefined).flatMap(node => {
    const accessor = doc.accessors[doc.meshes[node.mesh].primitives[0].attributes.POSITION];
    const view = doc.bufferViews[accessor.bufferView], start = bin + (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
    return Array.from({length: accessor.count}, (_, i) => [0,1,2].map(axis => data.readFloatLE(start + i * 12 + axis * 4)));
  });
}
function covers(vertices, center, half, padding = 0) {
  if (![center, half].every(a => Array.isArray(a) && a.length === 3 && a.every(Number.isFinite)) || half.some(v => v <= 0) || !Number.isFinite(padding) || padding < 0) return false;
  return vertices.every(p => p.every((v, i) => v >= center[i] - half[i] + padding - 1e-5 && v <= center[i] + half[i] - padding + 1e-5));
}
test('padded v005 review box contains every fixture vertex and rejects smaller or invalid boxes', () => {
  const matchesDigest = data => createHash('sha256').update(data).digest('hex') === proposal.assetSha256;
  assert.match(proposal.assetSha256, /^[0-9a-f]{64}$/);
  assert.ok(matchesDigest(glb), 'candidate must identify the exact source GLB bytes');
  const changed = Buffer.from(glb); changed[changed.length - 1] ^= 1;
  assert.equal(matchesDigest(changed), false);
  const vertices = points(glb);
  assert.equal(proposal.status, 'review_only_not_runtime_not_accepted');
  assert.equal(proposal.shape, 'axis_aligned_box');
  assert.equal(vertices.length, 112);
  assert.ok(covers(vertices, proposal.centerM, proposal.halfExtentsM, proposal.nominalPaddingM));
  assert.equal(covers(vertices, proposal.centerM, [6.1, 2.3, 14.85]), false);
  assert.equal(covers(vertices, [0, 0, 0], [6.1, 2.5, 14.85]), false);
  assert.equal(covers(vertices, proposal.centerM, [6.1, NaN, 14.85]), false);
  assert.throws(() => points(glb.subarray(0, 100)));
});

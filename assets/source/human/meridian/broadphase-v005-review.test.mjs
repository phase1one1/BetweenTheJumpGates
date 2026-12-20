import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { validateBlockout } from './validate-blockout-v005.mjs';

// Offline visual-vertex bounds study only; neither box is a collision proxy.
const glb = await readFile(new URL('../../../runtime/human/meridian_light_freighter.blockout.v005.glb', import.meta.url));
const draft = JSON.parse(await readFile(new URL('../../../manifests/meridian-wip-v003.draft.json', import.meta.url)));
function vertexBounds(data) {
  validateBlockout(data); // Reject unexpected structure, transforms and bounds before this narrow reader.
  const jsonLength = data.readUInt32LE(12), doc = JSON.parse(data.toString('utf8', 20, 20 + jsonLength));
  const binStart = 20 + jsonLength + 8;
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const node of doc.nodes.filter(n => n.mesh !== undefined)) {
    const primitive = doc.meshes[node.mesh].primitives[0], accessor = doc.accessors[primitive.attributes.POSITION];
    const view = doc.bufferViews[accessor.bufferView];
    const start = binStart + (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
    for (let vertex = 0; vertex < accessor.count; vertex++) for (let axis = 0; axis < 3; axis++) {
      const value = data.readFloatLE(start + vertex * 12 + axis * 4);
      min[axis] = Math.min(min[axis], value); max[axis] = Math.max(max[axis], value);
    }
  }
  return { min, max };
}
const contains = (bounds, center, half) => bounds.min.every((v, i) => v >= center[i] - half[i] - 1e-5 && bounds.max[i] <= center[i] + half[i] + 1e-5);

test('old draft v003 envelope misses v005 cargo rails; a measured outer box contains this static mesh', () => {
  const bounds = vertexBounds(glb), old = draft.collision.proposedBroadPhaseOnly;
  assert.equal(draft.collision.status, 'unimplemented_not_for_runtime');
  assert.deepEqual(bounds.min.map(n => Math.round(n * 10) / 10), [-6, -2.4, -15.5]);
  assert.deepEqual(bounds.max.map(n => Math.round(n * 10) / 10), [6, 2.4, 14]);
  assert.equal(contains(bounds, old.centerM, old.halfExtentsM), false);
  assert.equal(contains(bounds, [0, 0, -0.75], [6, 2.4, 14.75]), true);
  assert.equal(contains(bounds, [0, 0, -0.75], [6, 2.39, 14.75]), false);
});

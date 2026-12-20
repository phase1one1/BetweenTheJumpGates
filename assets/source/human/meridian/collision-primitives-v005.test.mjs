import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { validateBlockout } from './validate-blockout-v005.mjs';

const glb = await readFile(new URL('../../../runtime/human/meridian_light_freighter.blockout.v005.glb', import.meta.url));
const proposal = JSON.parse(await readFile(new URL('./collision-primitives-v005.draft.json', import.meta.url)));
validateBlockout(glb);
const length = glb.readUInt32LE(12), doc = JSON.parse(glb.toString('utf8', 20, 20 + length)), bin = 28 + length;
function vertices(name) {
  const node = doc.nodes.find(n => n.name === name);
  assert.ok(node && node.mesh !== undefined);
  const accessor = doc.accessors[doc.meshes[node.mesh].primitives[0].attributes.POSITION], view = doc.bufferViews[accessor.bufferView];
  const start = bin + (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
  return Array.from({ length: accessor.count }, (_, i) => [0,1,2].map(axis => glb.readFloatLE(start + i * 12 + axis * 4)));
}
const inside = (p, b) => p.every((x, i) => x >= b.min[i] - 1e-5 && x <= b.max[i] + 1e-5);

test('candidate boxes contain their specified static visual parts and retain known gaps', () => {
  assert.equal(proposal.status, 'review_only_not_runtime_not_accepted');
  assert.equal(proposal.boxes.length, 6);
  assert.equal(new Set(proposal.boxes.map(b => b.name)).size, 6);
  for (const box of proposal.boxes) {
    assert.ok(/^candidate_[a-z_]+$/.test(box.name));
    assert.ok(box.min.length === 3 && box.max.length === 3 && box.min.every((x,i) => Number.isFinite(x) && Number.isFinite(box.max[i]) && x < box.max[i]));
    assert.ok(vertices(box.coversVisualPart).every(p => inside(p, box)), box.name);
  }
  // Deliberately incomplete: rails and cockpit frame require separate decisions.
  for (const name of ['cargo_rail_port_forward', 'cockpit_port_frame']) {
    assert.ok(vertices(name).some(p => !proposal.boxes.some(b => inside(p, b))), name);
  }
  // Sample empty space between aft engine pods, not a full gap or docking proof.
  assert.equal(proposal.boxes.some(b => inside([0, 0, 13], b)), false);
});

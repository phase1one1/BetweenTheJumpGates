import {test} from 'node:test';
import assert from 'node:assert/strict';
import {findImportedNode} from './asset-scope-review.mjs';

test('same name in separate imports resolves to the selected asset', () => {
  const hullNode = {name:'engine_01'}, driveNode = {name:'engine_01'};
  const hull = {meshes:[hullNode],transformNodes:[]}, drive = {meshes:[],transformNodes:[driveNode]};
  assert.equal(findImportedNode(hull,'engine_01'),hullNode);
  assert.equal(findImportedNode(drive,'engine_01'),driveNode);
  assert.throws(() => findImportedNode({meshes:[hullNode,driveNode],transformNodes:[]},'engine_01'), /found 2/);
  assert.throws(() => findImportedNode(hull,'install_origin'), /found 0/);
});
test('counts repeated references once but rejects separate same-name nodes across lists', () => {
  const node = {name:'install_origin'};
  assert.equal(findImportedNode({meshes:[node],transformNodes:[node]},'install_origin'),node);
  assert.throws(() => findImportedNode({meshes:[node],transformNodes:[{name:'install_origin'}]},'install_origin'), /found 2/);
  assert.throws(() => findImportedNode({meshes:[],transformNodes:[]},''), TypeError);
  assert.throws(() => findImportedNode({meshes:[]},'engine_01'), TypeError);
  assert.throws(() => findImportedNode(null,'engine_01'), TypeError);
});

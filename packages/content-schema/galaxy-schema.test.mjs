import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import Ajv2020 from 'ajv/dist/2020.js';
import { validateGalaxy } from '../../tools/validation/launch40.mjs';
import { mapGalaxySource } from './galaxy-mapping.mjs';

const read = async name => JSON.parse(await readFile(new URL(name, import.meta.url), 'utf8'));
const source = await read('../../content/systems/launch40.json');
const ajv = new Ajv2020({strict:true});
const checkSource = ajv.compile(await read('./galaxy-source.v1.schema.json'));
const checkRegistry = ajv.compile(await read('./galaxy-registry.v1.schema.json'));

test('fixture source maps losslessly into a schema-valid review registry', () => {
  assert.equal(checkSource(source), true, JSON.stringify(checkSource.errors));
  assert.deepEqual(validateGalaxy(source), []);
  const registry = mapGalaxySource(source);
  assert.equal(checkRegistry(registry), true, JSON.stringify(checkRegistry.errors));
  for (const s of source.systems) {
    const mapped = registry.systems.find(row => row.mapKey === s.key);
    assert.deepEqual(mapped,{id:`system.${s.id}`,mapKey:s.key,label:s.name,sourceClass:s.source,role:s.role,entryRequirement:source.entryRequirements[s.key] ?? null});
  }
  const byKey = new Map(source.systems.map(s=>[s.key,`system.${s.id}`]));
  assert.deepEqual(registry.routes,source.edges.map(([a,b])=>({from:byKey.get(a),to:byKey.get(b)})));
});
test('source schema and semantic validation reject broken source and registry mapping', () => {
  const unknown = structuredClone(source); unknown.systems[0].extra = true;
  assert.equal(checkSource(unknown),false);
  const misclassified = structuredClone(source); [misclassified.systems[0].source,misclassified.systems[1].source] = [misclassified.systems[1].source,misclassified.systems[0].source];
  assert.equal(checkSource(misclassified),true);
  assert.ok(validateGalaxy(misclassified).length);
  const ungated = structuredClone(source); delete ungated.entryRequirements['40'];
  assert.equal(checkSource(ungated),false);
  const duplicate = structuredClone(source); duplicate.systems[1].key = duplicate.systems[0].key;
  assert.throws(()=>mapGalaxySource(duplicate),/Invalid source semantics/);
  const dangling = structuredClone(source); dangling.edges[0][0] = 99;
  assert.equal(checkSource(dangling),false);
  assert.throws(()=>mapGalaxySource(dangling),/Invalid source shape/);
  const registry = mapGalaxySource(source); registry.systems[0].id = 'system.BAD';
  assert.equal(checkRegistry(registry),false);
});
test('mapper fails closed on shape-valid but semantically invalid inputs', () => {
  const cases = [];
  const duplicateEdge = structuredClone(source); duplicateEdge.edges[1] = [...duplicateEdge.edges[0]].reverse(); cases.push(duplicateEdge);
  const wrongTier = structuredClone(source); [wrongTier.systems[0].source, wrongTier.systems[1].source] = [wrongTier.systems[1].source, wrongTier.systems[0].source]; cases.push(wrongTier);
  const wrongId = structuredClone(source); wrongId.systems[0].id = 'epsilon_wrong'; cases.push(wrongId);
  const selfRoute = structuredClone(source); selfRoute.edges[0] = [1,1]; cases.push(selfRoute);
  for (const item of cases) {
    assert.equal(checkSource(item),true);
    assert.throws(()=>mapGalaxySource(item),/Invalid source semantics/);
  }
});
test('mapper rejects malformed or unsupported gates without silently dropping them', () => {
  const cases = [];
  const missing = structuredClone(source); delete missing.entryRequirements['40']; cases.push(missing);
  const extra = structuredClone(source); extra.entryRequirements['2'] = 'personal_technomage_token'; cases.push(extra);
  const alternate = structuredClone(source); alternate.entryRequirements['38'] = 'personal_vorlon_main_story'; cases.push(alternate);
  const trailing = structuredClone(source); trailing.systems[0].id += '\n'; cases.push(trailing);
  for (const item of cases) assert.throws(()=>mapGalaxySource(item),/Invalid source shape/);
  assert.throws(()=>mapGalaxySource(null),/Invalid source shape/);
});

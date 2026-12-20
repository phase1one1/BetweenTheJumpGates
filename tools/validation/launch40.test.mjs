import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { validateGalaxy, validateAccessGates, reachableWithPermissions } from './launch40.mjs';

const original = JSON.parse(await readFile(new URL('../../content/systems/launch40.json', import.meta.url)));
test('baseline passes', () => assert.deepEqual(validateGalaxy(original), []));
test('rejects shortcuts and duplicate routes', () => {
  const modified = structuredClone(original);
  modified.edges.push([37,38], [2,1]);
  assert.ok(validateGalaxy(modified).some(e => e.includes('Duplicate edge')));
  assert.ok(validateGalaxy(modified).some(e => e.includes('12 hops')));
});
test('rejects altered IDs, names, or source assignments even when counts are preserved', () => {
  for (const field of ['id', 'name']) {
    const modified = structuredClone(original);
    [modified.systems[0][field], modified.systems[1][field]] = [modified.systems[1][field], modified.systems[0][field]];
    assert.ok(validateGalaxy(modified).some(e => e.includes('Roster mapping differs')));
  }
  const modified = structuredClone(original);
  [modified.systems[0].source, modified.systems[1].source] = [modified.systems[1].source, modified.systems[0].source];
  assert.ok(validateGalaxy(modified).some(e => e.includes('Roster mapping differs')));
});
test('personal permissions admit only their corresponding branches', () => {
  const ordinary = reachableWithPermissions(original);
  assert.deepEqual([37,38,39,40].filter(n => ordinary.has(n)), []);
  const mage = reachableWithPermissions(original, ['personal_technomage_token']);
  assert.deepEqual([37,38,39,40].filter(n => mage.has(n)), [39,40]);
  const vorlon = reachableWithPermissions(original, ['personal_vorlon_main_story']);
  assert.deepEqual([37,38,39,40].filter(n => vorlon.has(n)), [37]);
  const shadow = reachableWithPermissions(original, ['personal_shadow_main_story']);
  assert.deepEqual([37,38,39,40].filter(n => shadow.has(n)), [38]);
});
test('rejects missing personal access gate and disconnected systems', () => {
  const modified = structuredClone(original);
  delete modified.entryRequirements['40'];
  modified.edges = modified.edges.filter(e => !e.includes(40));
  const errors = validateGalaxy(modified);
  assert.ok(errors.some(e => e.includes('requirement for 40')));
  assert.ok(errors.some(e => e.includes('disconnected')));
});
test('gate validation rejects each missing or borrowed permission and extra restrictions', () => {
  for (const key of ['37','38','39','40']) {
    for (const value of [undefined, '', 'personal_vorlon_main_story_typo']) {
      const modified = structuredClone(original);
      if (value === undefined) delete modified.entryRequirements[key]; else modified.entryRequirements[key] = value;
      assert.ok(validateAccessGates(modified).some(e => e.includes(`requirement for ${key}`)));
    }
  }
  const changed = structuredClone(original);
  changed.entryRequirements['38'] = 'personal_vorlon_main_story';
  changed.entryRequirements['2'] = 'personal_technomage_token';
  assert.ok(validateAccessGates(changed).some(e => e.includes('requirement for 38')));
  assert.ok(validateAccessGates(changed).some(e => e.includes('Unexpected access requirement for 2')));
});
test('malformed records and routes produce errors instead of throwing', () => {
  const modified = structuredClone(original);
  modified.systems[0] = null;
  modified.edges.push(null, 12, ['1', 39], [1], [2,2]);
  assert.ok(validateGalaxy(modified).some(e => e.includes('Invalid system record')));
  assert.ok(validateGalaxy(modified).some(e => e.includes('Invalid edge')));
  assert.deepEqual(validateGalaxy(null), ['Invalid fixture']);
});
test('direct haven bypass or unauthorized branch link is rejected by exact topology', () => {
  for (const edge of [[1,40], [37,39], [38,40]]) {
    const modified = structuredClone(original);
    modified.edges.push(edge);
    assert.ok(validateGalaxy(modified).some(e => e.includes('Edges differ')));
  }
});

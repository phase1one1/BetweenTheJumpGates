// Roster alias check only: no lore, gameplay, access or asset validation.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const root=new URL('../../',import.meta.url);
const read=async p=>readFile(new URL(p,root),'utf8');
const fixture=JSON.parse(await read('content/fixtures/launch40-roster-anchors.draft.json'));
const graph=JSON.parse(await read('content/systems/launch40.json'));

test('the roster has 40 distinct systems',()=>{
  assert.equal(fixture.systems.length,40);
  assert.equal(new Set(fixture.systems.map(r=>r.mapKey)).size,40);
});
test('each roster alias agrees with the existing graph alias without creating runtime records',()=>{
  for(const r of fixture.systems) {
    const system=graph.systems.find(s=>s.key===r.mapKey);
    assert.equal(system.id,r.suffix);assert.equal(system.name,r.label);assert.equal(system.source,r.sourceClass);
  }
  assert.equal(fixture.status,'spec_transcription_review_only_not_runtime');
});

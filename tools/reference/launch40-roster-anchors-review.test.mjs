// Text-transcription check only: no lore, gameplay, access or asset validation.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const root=new URL('../../',import.meta.url);
const read=async p=>readFile(new URL(p,root),'utf8');
const spec=await read('Babylon5_Free_Captain_Design_Spec.md');
const roster=spec.slice(spec.indexOf('### 32.2'),spec.indexOf('### 32.3'));
const fixture=JSON.parse(await read('content/fixtures/launch40-roster-anchors.draft.json'));
const graph=JSON.parse(await read('content/systems/launch40.json'));

test('all identity and purpose fields match exact authored roster rows',()=>{
  assert.equal(fixture.systems.length,40);
  assert.equal(fixture.systems.filter(r=>r.sourceClass==='R').length,17);
  assert.equal(fixture.systems.filter(r=>r.sourceClass==='I').length,23);
  const found=new Set();
  for(const record of fixture.systems) {
    assert.equal(found.has(record.mapKey),false);found.add(record.mapKey);
    const row=roster.split(/\r?\n/).find(line=>line.startsWith(`| ${String(record.mapKey).padStart(2,'0')} |`));
    assert.ok(row,`missing source row ${record.mapKey}`);
    const cols=row.split('|').map(x=>x.trim());
    assert.equal(cols[2],`${record.label} / \`${record.suffix}\``);
    assert.equal(cols[3],record.baselineIdentity);assert.equal(cols[4],record.sourceClass);assert.equal(cols[5],record.purpose);
  }
});
test('each roster alias agrees with the existing graph alias without creating runtime records',()=>{
  for(const r of fixture.systems) {
    const system=graph.systems.find(s=>s.key===r.mapKey);
    assert.equal(system.id,r.suffix);assert.equal(system.name,r.label);assert.equal(system.source,r.sourceClass);
  }
  assert.equal(fixture.status,'spec_transcription_review_only_not_runtime');
});

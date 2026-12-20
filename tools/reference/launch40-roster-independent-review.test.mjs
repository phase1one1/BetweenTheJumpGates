// Independent boundary review: no lore authentication or gameplay gate.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {isContentId} from '../../packages/contracts/content-id.mjs';
const root=new URL('../../',import.meta.url);
const fixture=JSON.parse(await readFile(new URL('content/fixtures/launch40-roster-anchors.draft.json',root),'utf8'));
const rows=new Map(fixture.systems.map(r=>[r.mapKey,r]));

test('selected direct roster anchors retain their exact scope and qualification',()=>{
  assert.deepEqual([rows.get(1).label,rows.get(1).baselineIdentity],['Epsilon','Neutral; B5/Epsilon III']);
  assert.deepEqual([rows.get(5).label,rows.get(5).baselineIdentity],['Sol','Earth Alliance']);
  assert.equal(rows.get(6).baselineIdentity,'Earth Alliance; Proxima III anchor');
  assert.equal(rows.get(28).baselineIdentity,'Drazi border colony; Zagros VII anchor');
  assert.equal(rows.get(34).baselineIdentity,'Vree region; expanded-lore anchor');
});
test('suffixes and numeric aliases are not valid accepted content IDs',()=>{
  for(const r of fixture.systems) {
    assert.equal(isContentId(r.suffix),false,r.suffix);
    assert.equal(isContentId(r.mapKey),false,String(r.mapKey));
  }
});
test('source classifications and sensitive destination descriptions do not establish live access',()=>{
  assert.equal(rows.get(37).purpose,'Forbidden until personal Vorlon main-story alignment');
  assert.equal(rows.get(38).purpose,'Forbidden until personal Shadow main-story alignment');
  assert.equal(rows.get(40).purpose,'Mage-token-gated optional end-of-first-act exploration and loot');
  assert.match(fixture.provenance.sourceClassMeaning,/Neither is independent rights or screen-provenance verification/);
  assert.equal(fixture.status,'spec_transcription_review_only_not_runtime');
});

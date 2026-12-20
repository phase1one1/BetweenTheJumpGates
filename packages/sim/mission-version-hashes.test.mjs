// ENG-7: the version-hash rule catches a changed definition with an unchanged version, and a stale fixture. The real-fixture check
// is in consequences-content.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {legacyMissionDefinitions} from '../../content/missions/index.mjs';
import {canonicalJson,missionVersionHashes,missionVersionProblems} from './mission-version-hashes.mjs';

const fixture=()=>JSON.parse(fs.readFileSync(new URL('./fixtures/mission-version-hashes.json',import.meta.url),'utf8'));

test('the committed fixture covers exactly the authored definitions and agrees with them',()=>{
  const pinned=fixture();
  assert.deepEqual(Object.keys(pinned).sort(),legacyMissionDefinitions.map(item=>item.id).sort());
  assert.deepEqual(pinned,missionVersionHashes(legacyMissionDefinitions));
});

test('canonical JSON ignores key order, undefined fields and nothing else',()=>{
  assert.equal(canonicalJson({b:1,a:[{d:2,c:undefined}]}),canonicalJson({a:[{c:undefined,d:2}],b:1}));
  assert.notEqual(canonicalJson({a:1}),canonicalJson({a:2}));
  assert.throws(()=>canonicalJson({a:()=>1}),/plain data/);
});

test('a changed definition at the same version, a new, a removed and a regressed definition are each reported',()=>{
  const pinned=fixture(),definitions=structuredClone(legacyMissionDefinitions);
  assert.deepEqual(missionVersionProblems(definitions,pinned),[]);
  const [first,second,third]=definitions;
  first.nodes[first.start].note='edited';                      // content changed, version not bumped
  second.version+=1;                                            // bumped, fixture not regenerated
  third.version-=1;                                             // went backwards
  definitions.push({id:'brand-new',version:1,nodes:{}});        // not in the fixture
  const problems=missionVersionProblems(definitions.filter(item=>item.id!==definitions[3].id),pinned);
  const text=problems.join('\n');
  assert.match(text,new RegExp(first.id+' changed but is still version '+first.version+': bump its version'));
  assert.match(text,new RegExp(second.id+' is at version '+second.version+' but the fixture has '+(second.version-1)));
  assert.match(text,new RegExp(third.id+' version went down'));
  assert.match(text,/brand-new is new/);
  assert.match(text,/is in the fixture but no longer authored/);
  // Bumping the version of the edited definition moves it from "bump" to "regenerate the fixture".
  first.version+=1;
  assert.match(missionVersionProblems(definitions,pinned).join('\n'),new RegExp(first.id+' is at version'));
  // Regenerating the fixture from the new state clears everything.
  assert.deepEqual(missionVersionProblems(definitions,missionVersionHashes(definitions)),[]);
});

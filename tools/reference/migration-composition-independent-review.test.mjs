// Independent boundary counterexample; not a migration executor.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {migrationIdentityDigestDraft as digest} from './migration-identity-framing-draft.mjs';
import {decideMigrationHistoryDraft as decide} from './migration-history-draft.mjs';
test('framing accepts null-prototype identity while the history model rejects it',()=>{
  const ordinary={id:'0001_first',sourceDigest:'a'.repeat(64),planDigest:'b'.repeat(64),compiler:'migration-plan-draft-v1'};
  const nullPrototype=Object.assign(Object.create(null),ordinary);
  assert.equal(digest(nullPrototype),digest(ordinary));
  assert.deepEqual(decide([],ordinary),{decision:'apply'});
  assert.deepEqual(decide([],nullPrototype),{decision:'invalid_input'});
});

import {test} from 'node:test';
import assert from 'node:assert/strict';
import {assertMigrationExecutionSafe} from './core.mjs';

test('normal migration CLI refuses every nonempty migration set',()=>{
  assert.doesNotThrow(()=>assertMigrationExecutionSafe([]));
  for(const value of [[{name:'0001_safe.sql',sql:'SELECT 1'}],[{name:'0001_escape.sql',sql:'COMMIT'}],null,undefined])
    assert.throws(()=>assertMigrationExecutionSafe(value),/Nonempty migrations are disabled/);
});

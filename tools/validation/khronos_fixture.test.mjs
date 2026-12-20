import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateWithKhronos } from './khronos_fixture.mjs';

test('passes bytes and self-contained options to the validator', async () => {
  let received;
  const report = await validateWithKhronos(Buffer.from([1,2,3]), { validateBytes: async (bytes,options) => {
    received = {bytes,options};
    return {issues:{numErrors:0,numWarnings:0}};
  }});
  assert.deepEqual([...received.bytes],[1,2,3]);
  assert.equal(received.options.format,'glb');
  assert.equal(received.options.writeTimestamp,false);
  await assert.rejects(received.options.externalResourceFunction('outside.bin'),/External resource forbidden/);
  assert.equal(report.issues.numErrors,0);
});
test('rejects malformed validation results', async () => {
  await assert.rejects(validateWithKhronos(Buffer.alloc(1),{validateBytes: async () => ({})}),/invalid report/);
});

// Pure hypothetical input-binding model; no client, SQL execution or target attestation.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {compileMigrationPlanDraft as compile} from './migration-plan-draft.mjs';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
function capture(sourceBytes,parse){
  const bytes=Buffer.from(sourceBytes);const sourceDigest=sha(bytes);
  const document=parse(bytes);const plan=compile(document);
  return {sourceDigest,planDigest:plan.sha256,statements:[...plan.statements]};
}
// Test parser only: a real parser needs strict UTF-8, duplicate-key and limits.
const parse=bytes=>JSON.parse(bytes.toString('utf8'));
const plain='{"version":1,"operations":[{"kind":"create_table","table":"fixture_a","columns":[{"name":"value","type":"integer","nullable":false}]}]}';
test('exact source bytes and compiled plan are independent identities',()=>{
  const a=capture(Buffer.from(plain),parse),b=capture(Buffer.from(` ${plain}\n`),parse);
  assert.notEqual(a.sourceDigest,b.sourceDigest);assert.equal(a.planDigest,b.planDigest);
});
test('captured source bytes and plan do not change when caller mutates its buffer',()=>{
  const input=Buffer.from(plain),a=capture(input,parse),before=structuredClone(a);input.fill(0);
  assert.deepEqual(a,before);assert.notEqual(sha(input),a.sourceDigest);
});
test('a supplied digest is merely a claim and must match captured source bytes',()=>{
  const source=Buffer.from(plain),captured=capture(source,parse),forged='a'.repeat(64);
  assert.notEqual(forged,captured.sourceDigest);assert.equal(captured.sourceDigest,sha(source));
});
test('ordinary JSON parse collapses duplicate keys and cannot establish source safety',()=>{
  const ambiguous=Buffer.from(plain.replace('"version":1','"version":0,"version":1'));
  assert.equal(capture(ambiguous,parse).planDigest,capture(Buffer.from(plain),parse).planDigest);
  assert.notEqual(sha(ambiguous),sha(Buffer.from(plain)));
});

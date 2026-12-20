// Review-only tests of the existing candidate inventory, not a secure filesystem resolver.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { posix } from 'node:path';
import { inventoryDigest } from './pack-inventory-v0.mjs';

const entry = (path, sha256 = 'a'.repeat(64)) => ({ path, sha256 });
const sha = (value) => createHash('sha256').update(value).digest('hex');

test('candidate rejects common Windows-reserved or nonportable path components', () => {
  for (const path of ['con', 'aux.txt', 'nested/com1.log', 'content/item.']) {
    assert.throws(() => inventoryDigest([entry(path)]), /invalid path/, path);
  }
});

test('candidate rejects trailing-dot aliases and file/child conflicts', () => {
  assert.throws(() => inventoryDigest([entry('content/item'), entry('content/item.')]), /invalid path/);
  assert.throws(() => inventoryDigest([entry('content/item'), entry('content/item/child.json')]), /descendant conflict/);
});

test('current candidate rejects line breaks and lexical traversal; this does not establish safe discovery', () => {
  for (const path of ['content/a\n', 'content/a\r', '../outside', 'content/../outside', 'content//a']) {
    assert.throws(() => inventoryDigest([entry(path)]), /invalid path/);
  }
  assert.throws(() => inventoryDigest([entry('content/a', `${'a'.repeat(64)}\n`)]), /invalid hash/);
});

test('declared inventory does not verify file bytes after a change', () => {
  const original = Buffer.from('before'), replacement = Buffer.from('after');
  const declared = [entry('content/a.json', sha(original))];
  const recordedDigest = inventoryDigest(declared);
  assert.equal(inventoryDigest(declared), recordedDigest, 'no actual file is read');
  assert.notEqual(sha(replacement), declared[0].sha256, 'a byte verifier would detect the modeled replacement');
});

test('lexical containment is not evidence of resolved containment', () => {
  const root = '/pack', candidate = posix.resolve(root, 'link/file.json');
  assert.ok(candidate.startsWith(`${root}/`));
  const modeledResolvedTarget = '/outside/file.json'; // hypothetical link target; no filesystem link is created
  assert.equal(modeledResolvedTarget.startsWith(`${root}/`), false);
});

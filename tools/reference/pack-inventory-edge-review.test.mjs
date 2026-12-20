// Independent bounded review of a draft helper, not a production pack-hash test.
import test from 'node:test';
import assert from 'node:assert/strict';
import { inventoryDigest } from './pack-inventory-v0.mjs';

const entry = (path) => ({ path, sha256: 'a'.repeat(64) });

test('sparse arrays fail rather than silently omit entries', () => {
  assert.throws(() => inventoryDigest(Array(1)), /sparse inventory/);
  const sparse = [entry('content/a'), , entry('content/b')];
  assert.throws(() => inventoryDigest(sparse), /sparse inventory/);
  assert.throws(() => inventoryDigest(Array(10000)), /sparse inventory/);
});

test('candidate rejects long components; metadata policy remains open', () => {
  assert.throws(() => inventoryDigest([entry('a'.repeat(256))]), /invalid path/);
  assert.doesNotThrow(() => inventoryDigest([entry('.git/config')]));
  assert.doesNotThrow(() => inventoryDigest([entry('.codex/config')]));
});

test('reserved component guard rejects device names, not merely similar ordinary words', () => {
  for (const path of ['nested/con.txt', 'aux.tar.gz', 'com1.log', 'lpt9', 'content/item.', 'content/item/child.']) {
    assert.throws(() => inventoryDigest([entry(path)]), /invalid path/, path);
  }
  for (const path of ['console.txt', 'auxiliary.json', 'com0.log', 'lpt10.data', '.gitkeep']) {
    assert.doesNotThrow(() => inventoryDigest([entry(path)]), path);
  }
});

test('candidate bounds deep prefix constructions', () => {
  const paths = Array.from({ length: 50 }, (_, i) => `${'a/'.repeat(253)}${String(i).padStart(4, '0')}`);
  assert.ok(paths.every((path) => path.length === 510));
  assert.throws(() => inventoryDigest(paths.map(entry)), /invalid path/);
  // The old algorithm would construct one prefix per ancestor; no timing claim.
  assert.equal(paths.reduce((count, path) => count + path.split('/').length - 1, 0), 12650);
});

// Large-byte SHA-256 known-answer checks only; not filesystem acquisition or pack hashing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

const known = {
  millionA: 'cdc76e5c9914fb9281a1c7e284d73e67f1809a48a497200e046d39ccc7112cd0',
  oneMiB: 'fbbab289f7f94b25736c58be46a994c441fd02552cc6022352e3d86d2fab7c83',
  eightMiB: '7d212b9c884f5c77896de960ae17cc341cda43b14d6a971f34ca29ebd4badf7f'
};

function streamPattern(length, chunkSize) {
  const hash = createHash('sha256'); let position = 0;
  while (position < length) {
    const count = Math.min(chunkSize, length - position);
    const chunk = Buffer.alloc(count);
    for (let i = 0; i < count; i++) chunk[i] = (position + i) % 256;
    hash.update(chunk); position += count;
  }
  return { bytesHashed: position, digest: hash.digest('hex') };
}

test('one million ASCII a bytes match fixed known answer', () => {
  const hash = createHash('sha256');
  for (let i = 0; i < 1000; i++) hash.update(Buffer.alloc(1000, 0x61));
  assert.equal(hash.digest('hex'), known.millionA);
});

test('one MiB pattern matches known answer for unequal chunk boundaries', () => {
  const length = 1024 * 1024;
  for (const size of [1, 257, 8191, 65536]) {
    const result = streamPattern(length, size);
    assert.equal(result.bytesHashed, length);
    assert.equal(result.digest, known.oneMiB);
  }
});

test('bounded eight MiB streaming matches fixed independent digest without giant single update', () => {
  const length = 8 * 1024 * 1024;
  const result = streamPattern(length, 8191);
  assert.equal(result.bytesHashed, length);
  assert.equal(result.digest, known.eightMiB);
});

test('truncated stream is not mistaken for complete expected bytes', () => {
  const partial = streamPattern(1024 * 1024 - 1, 4096);
  assert.equal(partial.bytesHashed, 1024 * 1024 - 1);
  assert.notEqual(partial.digest, known.oneMiB);
});

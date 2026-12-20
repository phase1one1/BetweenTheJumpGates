// Test-only byte-digest fixture, not a compiler, filesystem reader or pack-hash implementation.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

const vectors = [
  ['', 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'],
  ['616263', 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'],
  ['6162630a', 'edeaaff3f1774ad2888673770c6d64097e391bc362d7d6fb34982ddf0efd18cb'],
  ['6162630d0a', '552bab6864c7a7b69a502ed1854b9245c0e1a30f008aaa0b281da62585fdb025'],
  ['c3a9', '4a99557e4033c3539de2eb65472017cad5f9557f7a0625a09f1c3f6e2ba69c4c'],
  ['65cc81', 'bf12767b0f2a56b2190075bae8169f656e3ce8d6357d4aff184bc6c7ea48f9f6'],
  ['000aff', 'a0956176ad28cadf4a54b314f9fcd6143d7007957454286ff24580445304b558']
];

function fixtureDigest(bytes) {
  if (!Buffer.isBuffer(bytes)) throw TypeError('fixture requires explicit bytes');
  return createHash('sha256').update(bytes).digest('hex');
}

test('fixed byte vectors match SHA-256 known answers', () => {
  for (const [hex, expected] of vectors) assert.equal(fixtureDigest(Buffer.from(hex, 'hex')), expected);
});

test('streaming boundaries do not change bytes or digest', () => {
  const bytes = Buffer.from('6162630d0a', 'hex');
  const chunked = createHash('sha256').update(bytes.subarray(0, 1)).update(bytes.subarray(1, 4)).update(bytes.subarray(4)).digest('hex');
  assert.equal(chunked, vectors[3][1]);
});

test('line endings, Unicode byte sequences and zero bytes remain distinct', () => {
  assert.notEqual(fixtureDigest(Buffer.from('6162630a', 'hex')), fixtureDigest(Buffer.from('6162630d0a', 'hex')));
  assert.notEqual(fixtureDigest(Buffer.from('c3a9', 'hex')), fixtureDigest(Buffer.from('65cc81', 'hex')));
  assert.notEqual(fixtureDigest(Buffer.from('000aff', 'hex')), fixtureDigest(Buffer.from('00', 'hex')));
});

test('fixture hashes only the provided byte view, and rejects implicit strings', () => {
  const surrounding = Buffer.from('0061626300', 'hex');
  assert.equal(fixtureDigest(surrounding.subarray(1, 4)), vectors[1][1]);
  assert.notEqual(fixtureDigest(surrounding), vectors[1][1]);
  assert.throws(() => fixtureDigest('abc'), /explicit bytes/);
});

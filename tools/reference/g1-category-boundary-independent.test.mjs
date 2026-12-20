// Scope counterexamples only: reviewer-provided identity categories are inputs,
// not authenticated classifications or complete schema validation.
import assert from 'node:assert/strict';
import test from 'node:test';
import {reviewG1Categories} from '../validation/g1-reference-category-review.mjs';

test('a reviewer-supplied category can mask a document whose claimed kind differs',()=>{
  const documents=[{id:'outfit.test.one',weaponId:'weapon.test.one'},{id:'weapon.test.one',kind:'faction'}];
  const untrustedIdentities=[{id:'weapon.test.one',category:'weapon'}];
  assert.deepEqual(reviewG1Categories(documents,untrustedIdentities),[]);
});

test('identity-list and declared top-level source duplicates are rejected',()=>{
  const documents=[{id:'weapon.test.one'},{id:'weapon.test.one'}];
  const identities=[{id:'weapon.test.one',category:'weapon'}];
  assert.throws(()=>reviewG1Categories(documents,identities),/duplicate source document ID/);
  assert.throws(()=>reviewG1Categories([documents[0]],[...identities,...identities]),/Duplicate/);
});

test('ID-less fragments work, while nested document identities remain outside root duplicate checks',()=>{
  const identities=[{id:'weapon.test.one',category:'weapon'}];
  assert.deepEqual(reviewG1Categories([{weaponId:'weapon.test.one'}],identities),[]);
  const wrapper={records:[{id:'weapon.test.one'},{id:'weapon.test.one'}]};
  assert.deepEqual(reviewG1Categories([wrapper],identities),[]);
});

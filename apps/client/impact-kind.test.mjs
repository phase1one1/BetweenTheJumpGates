import test from 'node:test';
import assert from 'node:assert/strict';
import {impactKind} from './impact-kind.mjs';

test('ship reactor events use their warning and detonation timeline even with blast radius',()=>{
  assert.equal(impactKind({detonateTick:90,blastRadius:175,detonated:false}),'ship-detonation');
});

test('ammunition area blasts stay immediate and ordinary impacts stay layered',()=>{
  assert.equal(impactKind({blastRadius:500,layer:'blast'}),'blast');
  assert.equal(impactKind({layer:'hull'}),'impact');
});

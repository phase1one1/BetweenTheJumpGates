import test from 'node:test';
import assert from 'node:assert/strict';
import {migrationIdentityDigestDraft as identity} from './migration-identity-framing-draft.mjs';
const base={id:'0001_first',sourceDigest:'a'.repeat(64),planDigest:'b'.repeat(64),compiler:'migration-plan-draft-v1'};
test('fixed framed identity matches independent Python known-answer vector',()=>{
  assert.equal(identity(base),'9067f33e8b3958232e706f2ef3585f63ac0dfe9f20fcfca74c271279a93cf534');
  assert.equal(identity({compiler:base.compiler,planDigest:base.planDigest,sourceDigest:base.sourceDigest,id:base.id}),identity(base));
});
test('identity changes when any selected dimension changes or digest roles swap',()=>{
  for(const altered of [{id:'0001_second'},{sourceDigest:'c'.repeat(64)},{planDigest:'c'.repeat(64)},{sourceDigest:base.planDigest,planDigest:base.sourceDigest}])
    assert.notEqual(identity({...base,...altered}),identity(base));
});
test('ambiguous concatenation is not an identity framing',()=>{
  assert.equal(['ab','c'].join(''),['a','bc'].join(''));
  const frame=fields=>Buffer.concat(fields.flatMap(s=>{const b=Buffer.from(s),n=Buffer.alloc(4);n.writeUInt32BE(b.length);return [n,b];}));
  assert.notDeepEqual(frame(['ab','c']),frame(['a','bc']));
});
test('invalid fields and accessors fail without coercion',()=>{
  for(const bad of [{...base,id:'0000_first'},{...base,id:'0001_first\n'},{...base,sourceDigest:'A'.repeat(64)},{...base,compiler:'migration-plan-draft-v2'},{...base,extra:'x'}])assert.throws(()=>identity(bad),TypeError);
  const accessor={...base};Object.defineProperty(accessor,'id',{get(){throw Error('getter accessed');},enumerable:true});assert.throws(()=>identity(accessor),TypeError);
});

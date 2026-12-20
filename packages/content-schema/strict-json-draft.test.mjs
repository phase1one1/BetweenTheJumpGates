import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseStrictJsonDraft, StrictJsonError, DRAFT_LIMITS} from './strict-json-draft.mjs';
const bytes = value => new TextEncoder().encode(value);
const rejected = (text,code) => assert.throws(()=>parseStrictJsonDraft(bytes(text)),e=>e instanceof StrictJsonError && e.code===code);

test('parses strict nested JSON and treats string punctuation literally', () => {
  assert.deepEqual(parseStrictJsonDraft(bytes('{"a":"[{\\\"}]", "b":[true,null,2], "c":{"a":1}}')), {a:'[{"}]',b:[true,null,2],c:{a:1}});
  assert.deepEqual(parseStrictJsonDraft(bytes('{"a":{"x":1},"b":{"x":2}}')),{a:{x:1},b:{x:2}});
});
test('rejects duplicate decoded and unsafe property names', () => {
  assert.throws(()=>parseStrictJsonDraft(bytes('{"a":1,"\\u0061":2}')),e=>e.code==='duplicate_key' && e.firstOffset===1 && e.offset===7);
  for (const name of ['__proto__','constructor','prototype']) rejected(`{"nested":{"${name}":1}}`,'forbidden_key');
});
test('rejects malformed syntax, comments and trailing content', () => {
  rejected('{"a":1,}','parse_error');
  rejected('{"a":1} //x','comments_not_allowed');
  rejected('{"a":1}{}','parse_error');
  rejected('[}','mismatched_bracket');
  rejected('','parse_error');
});
test('rejects invalid UTF-8, BOM and lone escaped surrogates', () => {
  assert.throws(()=>parseStrictJsonDraft(Uint8Array.from([0xc3,0x28])),e=>e.code==='invalid_utf8');
  rejected('\ufeff{}','bom_not_allowed');
  rejected('{"x":"\\ud800"}','invalid_unicode');
  assert.equal(parseStrictJsonDraft(bytes('"\\ud83d\\ude00"')),'😀');
});
test('rejects nonfinite, unsafe integer and oversized input', () => {
  rejected('1e400','nonfinite_number');
  rejected('9007199254740992','unsafe_integer');
  assert.throws(()=>parseStrictJsonDraft(new Uint8Array(DRAFT_LIMITS.maxBytes+1)),e=>e.code==='max_bytes');
  rejected(`"${'x'.repeat(DRAFT_LIMITS.maxStringUnits+1)}"`,'max_string');
});
test('enforces actual view length and rejects mutable shared byte storage', () => {
  const oversized = new Uint8Array(DRAFT_LIMITS.maxBytes + 1);
  Object.defineProperty(oversized, 'byteLength', {value: 1});
  assert.throws(() => parseStrictJsonDraft(oversized), e => e.code === 'max_bytes');
  const shared = new Uint8Array(new SharedArrayBuffer(2));
  shared.set(bytes('{}'));
  Object.defineProperty(shared, 'buffer', {value: new ArrayBuffer(2)});
  assert.throws(() => parseStrictJsonDraft(shared), e => e.code === 'shared_bytes');
  const region = bytes('x{}y').subarray(1, 3);
  assert.deepEqual(parseStrictJsonDraft(region), {});
  assert.throws(() => parseStrictJsonDraft(new Proxy(bytes('{}'), {})), e => e.code === 'expected_bytes');
});
test('bounds nesting and token counts before tree construction', () => {
  rejected(`${'['.repeat(DRAFT_LIMITS.maxDepth+1)}0${']'.repeat(DRAFT_LIMITS.maxDepth+1)}`,'max_depth');
  rejected(`[${Array(25001).fill('0').join(',')}]`,'max_tokens');
});
test('rejects numeric underflow while retaining literal zero and its sign', () => {
  rejected('1e-400','numeric_underflow');
  rejected('-2.5e-999','numeric_underflow');
  assert.equal(parseStrictJsonDraft(bytes('0e-999')),0);
  assert.ok(Object.is(parseStrictJsonDraft(bytes('-0e-999')),-0));
});
test('strict parsing catches malformed tokens and repeated escaped property keys', () => {
  for (const input of ['01','[1,,2]','{"a":1 "b":2}','true false','"\\u12xz"']) {
    assert.throws(()=>parseStrictJsonDraft(bytes(input)),StrictJsonError);
  }
  rejected('{"nested":{"\\u005f_proto__":1}}','forbidden_key');
  rejected('{"nested":{"x":1,"\\u0078":2}}','duplicate_key');
  assert.equal(parseStrictJsonDraft(bytes('"[{}] // /*"')),'[{}] // /*');
});
test('safe integer boundaries and exactly representable fractions', () => {
  for (const [text,value] of [
    ['9007199254740991',Number.MAX_SAFE_INTEGER],
    ['-9007199254740991',Number.MIN_SAFE_INTEGER],
    ['9007199254740991.0',Number.MAX_SAFE_INTEGER],
    ['1e3',1000], ['0.125',0.125], ['-1.5',-1.5], ['2.75',2.75]
  ]) assert.equal(parseStrictJsonDraft(bytes(text)),value,text);
  for (const text of ['9007199254740992','-9007199254740992','9.007199254740992e15']) rejected(text,'unsafe_integer');
});
test('provisional decimal-rendering roundtrip rejects visible value changes', () => {
  for (const text of ['9007199254740991.1','1.00000000000000001','0.10000000000000001','123456789.123456789']) rejected(text,'numeric_precision');
  for (const [text,value] of [['0.1',0.1],['1.2300',1.23],['1e-1',0.1],['1000e-3',1],['-0.125',-0.125],['0e100',0]]) assert.equal(parseStrictJsonDraft(bytes(text)),value,text);
  assert.ok(Object.is(parseStrictJsonDraft(bytes('-0.000e+10')),-0));
});
test('numeric token and exponent bounds are enforced before conversion', () => {
  rejected(`1${'0'.repeat(DRAFT_LIMITS.maxNumericUnits)}`,'max_number_length');
  rejected('1e10001','max_exponent');
  rejected('1e-10001','max_exponent');
  assert.equal(parseStrictJsonDraft(bytes('1e+0000000')),1);
});
test('decimal normalization preserves sign and equivalent exponent/zero forms', () => {
  for (const [variants,value] of [
    [['-0.0012300','-123e-5','-0.000123e1'],-0.00123],
    [['100.00','1e2','10e+1','1000e-1'],100],
    [['0.000001','1e-6','10e-7'],0.000001],
    [['1.2300000000000002','12300000000000002e-16'],1.2300000000000002]
  ]) for (const text of variants) assert.equal(parseStrictJsonDraft(bytes(text)),value,text);
  for (const text of ['-0','-0.0','-0e-10000','-0.000e+000']) assert.ok(Object.is(parseStrictJsonDraft(bytes(text)),-0),text);
  for (const text of ['0','0.0','0e+10000']) assert.ok(Object.is(parseStrictJsonDraft(bytes(text)),0),text);
});
test('rejects rounded negative values, overflows and exponents at boundaries', () => {
  rejected('-9007199254740991.1','numeric_precision');
  rejected('-1.00000000000000001','numeric_precision');
  rejected('1e309','nonfinite_number');
  rejected('-1e309','nonfinite_number');
  rejected('1e-10000','numeric_underflow');
  rejected('0e+10001','max_exponent');
  rejected('0e-10001','max_exponent');
  rejected('1e999999999999999999999','max_exponent');
});

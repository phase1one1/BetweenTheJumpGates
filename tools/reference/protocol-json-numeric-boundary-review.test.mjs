// Tests a content-parser draft as an illustrative parser, not an approved network decoder.
import test from 'node:test';
import assert from 'node:assert/strict';
import {parseStrictJsonDraft} from '../../packages/content-schema/strict-json-draft.mjs';
const parse = text => parseStrictJsonDraft(new TextEncoder().encode(text));
const versionMatches = value => typeof value === 'number' && Number.isSafeInteger(value) && value === 1;

test('different exact decimal spellings of one decode to the same value',()=>{
  for (const value of ['1','1.0','1e0','10e-1']) {
    const parsed=parse(`{"protocolVersion":${value}}`);
    assert.equal(versionMatches(parsed.protocolVersion),true,value);
  }
});
test('draft parser catches some number loss and duplicate decoded keys before value check',()=>{
  for(const text of ['{"protocolVersion":1.0000000000000001}',
    '{"protocolVersion":1e400}', '{"protocolVersion":1,"protocolVersion":2}',
    '{"protocolVersion":1,"protocol\\u0056ersion":2}']) assert.throws(()=>parse(text),undefined,text);
  assert.equal(JSON.parse('{"protocolVersion":1.0000000000000001}').protocolVersion,1);
});
test('value rule still rejects a valid JSON string even if it spells one',()=>{
  assert.equal(versionMatches(parse('{"protocolVersion":"1"}').protocolVersion),false);
});

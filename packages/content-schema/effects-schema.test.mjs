import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import Ajv2020 from 'ajv/dist/2020.js';

const read = async path => JSON.parse(await readFile(new URL(path, import.meta.url),'utf8'));
const validate = new Ajv2020({strict:true}).compile(await read('./effects.v1.schema.json'));
const fixtures = await read('./effects-fixtures.json');
test('all draft effect forms satisfy their shape', () => {
  for (const item of fixtures.valid) assert.equal(validate(item),true,JSON.stringify(validate.errors));
});
test('unknown op, wrong version, type, scope, bounds and extra code are rejected', () => {
  for (const item of fixtures.invalid) assert.equal(validate(item),false,JSON.stringify(item));
});
test('missing required effect fields and client subject overrides are rejected', () => {
  for (const item of fixtures.valid) {
    const missing = {...item}; delete missing.version;
    assert.equal(validate(missing),false,JSON.stringify(missing));
    assert.equal(validate({...item,characterId:'character.test.other'}),false,JSON.stringify(item));
  }
});

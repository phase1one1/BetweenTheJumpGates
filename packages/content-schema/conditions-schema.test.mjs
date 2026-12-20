import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import Ajv2020 from 'ajv/dist/2020.js';

const read = async name => JSON.parse(await readFile(new URL(name,import.meta.url),'utf8'));
const validate = new Ajv2020({strict:true}).compile(await read('./conditions.v1.schema.json'));
const fixtures = await read('./conditions-fixtures.json');
test('candidate condition forms validate', () => {
  for (const item of fixtures.valid) assert.equal(validate(item),true,JSON.stringify(validate.errors));
});
test('unknown, malformed and scope-escalating forms fail', () => {
  for (const item of fixtures.invalid) assert.equal(validate(item),false,JSON.stringify(item));
});
test('rejects excessive fanout and an invalid negated child', () => {
  const child = {op:'hasLicense',version:1,licenseId:'license.test.example',scope:'character'};
  assert.equal(validate({op:'all',version:1,conditions:Array(33).fill(child)}),false);
  assert.equal(validate({op:'not',version:1,condition:{...child,version:99}}),false);
});

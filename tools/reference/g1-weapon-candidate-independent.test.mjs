// Draft schema shape counterexamples; never evaluates or authorizes a weapon.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import Ajv2020 from 'ajv/dist/2020.js';

const read=async path=>JSON.parse(await readFile(new URL(`../../${path}`,import.meta.url)));
const ajv=new Ajv2020({strict:true});
ajv.addSchema(await read('packages/content-schema/content-id.v1.schema.json'));
const validate=ajv.compile(await read('packages/content-schema/g1-weapon-candidate.v0.schema.json'));
const records=(await read('content/fixtures/g1-candidates/transitive-records.draft.json')).records;
const weapon=records.find(record=>record.id==='weapon.human.light_pulse_cannon');

test('syntactic identity does not establish a weapon namespace or registry category',()=>{
  assert.equal(validate({...weapon,id:'faction.test.misclassified'}),true);
});

test('individually bounded candidate values do not establish a safe combined energy budget',()=>{
  const candidate={...weapon,candidateShotEnergyJ:1000000000000,candidateShotsPerSecond:1000000};
  assert.equal(validate(candidate),true);
  assert.equal(Number.isSafeInteger(candidate.candidateShotEnergyJ*candidate.candidateShotsPerSecond),false);
  // This is a deliberate shape-only counterexample, not approved tuning.
});

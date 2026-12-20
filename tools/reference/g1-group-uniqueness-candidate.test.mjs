// Proposed group-number comparison only, not a routing or firing implementation.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import Ajv2020 from 'ajv/dist/2020.js';
const root=new URL('../../',import.meta.url),read=async p=>JSON.parse(await readFile(new URL(p,root),'utf8'));
const ajv=new Ajv2020({strict:true});ajv.addSchema(await read('packages/content-schema/content-id.v1.schema.json'));
const validate=ajv.compile(await read('packages/content-schema/g1-records.v0.schema.json'));
const original=await read('content/fixtures/g1/loadout.meridian.json');
function loadout(){return {...structuredClone(original),recordType:'loadout',schemaVersion:0,contentVersion:'fixture.0',provenance:{tier:'inspired',note:'Synthetic review',sourceRecordIds:[]}};}
function uniqueGroups(groups){const seen=new Map();for(let i=0;i<groups.length;i++){const n=groups[i].group;if(seen.has(n))return {ok:false,first:seen.get(n),second:i};seen.set(n,i);}return {ok:true};}
test('duplicate group number passes whole-object uniqueness yet candidate rejects it',()=>{
  const l=loadout();l.weaponGroups.push({group:1,mountIds:['rack_a']});assert.equal(validate(l),true,JSON.stringify(validate.errors));
  assert.deepEqual(uniqueGroups(l.weaponGroups),{ok:false,first:0,second:1});
});
test('different group numbers can share a mount without deciding sharing policy',()=>{
  const l=loadout();l.weaponGroups.push({group:2,mountIds:['nose_a']});assert.equal(validate(l),true,JSON.stringify(validate.errors));
  assert.deepEqual(uniqueGroups(l.weaponGroups),{ok:true});
});
test('uniqueness alone does not require all four groups',()=>{
  assert.deepEqual(uniqueGroups([]),{ok:true});assert.deepEqual(uniqueGroups([{group:4,mountIds:['nose_a']}]),{ok:true});
});

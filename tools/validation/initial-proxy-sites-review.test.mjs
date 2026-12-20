import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {candidateSites,validateProxySiteReferences} from './initial-proxy-sites-review.mjs';
const data=JSON.parse(await readFile(new URL('../../content/systems/launch40.json',import.meta.url)));
test('seven specified potential proxy sites map to their exact launch roster identities',()=>{
  assert.equal(candidateSites.length,7);assert.equal(new Set(candidateSites.map(s=>s.key)).size,7);
  assert.equal(validateProxySiteReferences(data.systems),true);
});
test('rejects missing, duplicate, swapped and renamed sites',()=>{
  let systems=structuredClone(data.systems).filter(s=>s.key!==15);assert.throws(()=>validateProxySiteReferences(systems));
  systems=structuredClone(data.systems);systems.push({...systems.find(s=>s.key===16)});assert.throws(()=>validateProxySiteReferences(systems));
  systems=structuredClone(data.systems);[systems[14].id,systems[15].id]=[systems[15].id,systems[14].id];assert.throws(()=>validateProxySiteReferences(systems));
  systems=structuredClone(data.systems);systems.find(s=>s.key===21).name='Gthar Approach';assert.throws(()=>validateProxySiteReferences(systems));
  assert.throws(()=>validateProxySiteReferences(null));
});

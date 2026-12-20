import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {deriveDraftIdentity} from './g1-schema-category-draft.mjs';
const root=new URL('../../',import.meta.url),read=async path=>JSON.parse(await readFile(new URL(path,root)));
const files=['ship.meridian.json','outfit.reactor.json','outfit.drive.json','loadout.meridian.json'];
const raw=await Promise.all(files.map(name=>read(`content/fixtures/g1/${name}`)));
const later=await read('content/fixtures/g1-candidates/records.draft.json');
const types=['hull','reactor','drive','loadout'],categories=['hull','outfit','outfit','loadout'];
function adapted(index){
  const r=structuredClone(raw[index]);r.recordType=types[index];r.schemaVersion=0;r.contentVersion='fixture.0';
  r.provenance={tier:'inspired',note:'Synthetic schema-review example',sourceRecordIds:[]};return r;
}
test('derives provisional category only after supported full draft shape validates',()=>{
  for(let i=0;i<4;i++)assert.deepEqual(deriveDraftIdentity(adapted(i)),{ok:true,id:raw[i].id,category:categories[i]});
});
test('unadapted snippets, unsupported candidates, malformed and spoofed types fail closed',()=>{
  for(const record of raw)assert.deepEqual(deriveDraftIdentity(record),{ok:false,code:'UNSUPPORTED_OR_INVALID'});
  for(const record of later.records)assert.deepEqual(deriveDraftIdentity(record),{ok:false,code:'UNSUPPORTED_OR_INVALID'});
  const spoof=adapted(0);spoof.recordType='reactor';assert.deepEqual(deriveDraftIdentity(spoof),{ok:false,code:'UNSUPPORTED_OR_INVALID'});
  const bad=adapted(1);bad.massKg=-1;assert.deepEqual(deriveDraftIdentity(bad),{ok:false,code:'UNSUPPORTED_OR_INVALID'});
  const extra=adapted(2);extra.unknown='not allowed';assert.deepEqual(deriveDraftIdentity(extra),{ok:false,code:'UNSUPPORTED_OR_INVALID'});
  for(const type of [{toString:null},[],null,7,true]) assert.deepEqual(deriveDraftIdentity({recordType:type}),{ok:false,code:'UNSUPPORTED_OR_INVALID'});
});
test('draft shape alone does not bind ID namespace to discriminator',()=>{
  const mismatch=adapted(0);mismatch.id='outfit.test.impostor';
  assert.deepEqual(deriveDraftIdentity(mismatch),{ok:true,id:'outfit.test.impostor',category:'hull'});
});

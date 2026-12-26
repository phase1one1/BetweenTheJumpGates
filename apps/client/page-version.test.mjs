import assert from 'node:assert/strict';
import test from 'node:test';
import {createPageVersion,startScript,UPDATED_NOTICE} from './page-version.mjs';
const html=name=>'<script type="module" crossorigin src="/assets/'+name+'"></script><link rel="modulepreload" href="/assets/recent-servers-BOz8MjJ5.js">';
const tab=()=>{const kept=new Map();return {getItem:key=>kept.get(key)??null,setItem:(key,value)=>kept.set(key,value),removeItem:key=>kept.delete(key)};};
const page=(own,served,storage=tab())=>{const seen={loads:0};return {seen,storage,version:createPageVersion({own,storage,load:async()=>{if(served instanceof Error)throw served;return served;},reload:()=>{seen.loads++;}})};};

test('a page left open while the server was updated loads the new version, once, and says so',async()=>{
  const old=page('index-C-y6h_sX.js',html('index-B_eSPiPb.js'));
  assert.equal(await old.version.renew(),true);assert.equal(old.seen.loads,1);
  assert.equal(await old.version.renew(),false,'a server that keeps handing out the old page must not loop');
  const fresh=page('index-B_eSPiPb.js',html('index-B_eSPiPb.js'),old.storage);
  assert.equal(fresh.version.notice(),UPDATED_NOTICE);assert.equal(fresh.version.notice(),'');
});
test('the same version, a server that does not answer and a development page change nothing',async()=>{
  for(const {version,seen} of [page('index-B_eSPiPb.js',html('index-B_eSPiPb.js')),page('index-B_eSPiPb.js',new Error('offline')),page('index-B_eSPiPb.js',''),page(undefined,html('index-B_eSPiPb.js'))]){
    assert.equal(await version.renew(),false);assert.equal(seen.loads,0);assert.equal(version.notice(),'');
  }
  assert.equal(startScript('<script type="module" src="./server-menu.js"></script>'),undefined);
});

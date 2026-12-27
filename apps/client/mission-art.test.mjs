import test from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync,statSync,existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join,relative,sep} from 'node:path';
import manifest from '../../content/missions/mission-art.json' with {type:'json'};
import {renderMissionResult} from './mission-result-ui.mjs';

const root=fileURLToPath(new URL('./mission-art/',import.meta.url));
const walk=dir=>readdirSync(dir,{withFileTypes:true}).flatMap(entry=>entry.isDirectory()?walk(join(dir,entry.name)):[join(dir,entry.name)]);
const referenced=()=>{
  const files=new Set(Object.values(manifest.contracts).filter(file=>typeof file==='string'));
  for(const kinds of Object.values(manifest.failurePlates))for(const file of Object.values(kinds))files.add(file);
  for(const entry of Object.values(manifest.missions)){if(entry.brief)files.add(entry.brief);for(const outcome of entry.outcomes??[])if(outcome.file)files.add(outcome.file);}
  for(const nodes of Object.values(manifest.scenes))for(const file of Object.values(nodes))files.add(file);
  return files;
};

test('every plate the manifest names exists and is at most 200 KB',()=>{
  for(const file of referenced()){
    assert.ok(existsSync(root+file),file+' is missing');
    assert.ok(statSync(root+file).size<=200*1024,file+' is over 200 KB');
  }
});
test('no stray plate: every webp under mission-art is in the manifest',()=>{
  const used=referenced();
  const strays=walk(root).map(path=>relative(root,path).split(sep).join('/')).filter(file=>file.endsWith('.webp')&&!used.has(file));
  assert.deepEqual(strays,[]);
});

// A minimal element stand-in: enough of the DOM for renderMissionResult to build its card.
const fakeDocument=()=>{
  const make=tag=>({tag,children:[],dataset:{},className:'',textContent:'',append(...nodes){this.children.push(...nodes);},prepend(...nodes){this.children.unshift(...nodes);},setAttribute(){},remove(){},classList:{add(){}}});
  return {createElement:make,createTextNode:text=>({text})};
};
const result={runId:'r1',missionId:'ch1-chrysalis',title:'1.3 Chrysalis',outcome:'success',credits:260,items:[],licenses:[],permits:[],reputation:[],remembers:[],choices:[]};
const draw=(row,options)=>{
  globalThis.document=fakeDocument();
  const calls=[],root=document.createElement('div');
  const card=renderMissionResult(root,row,{...options,banner:(...args)=>{calls.push(args);return document.createElement('div');}});
  return {calls,card};
};
test('the result dialog asks for the outcome plate only when the result carries art, and never in the compact history',()=>{
  assert.deepEqual(draw({...result,art:'copy'}).calls.map(call=>call[1]),['ch1-chrysalis/outcome-copy.webp']);
  assert.deepEqual(draw({...result,art:'whole'}).calls.map(call=>call[1]),['ch1-chrysalis/outcome-whole.webp']);
  assert.deepEqual(draw({...result,outcome:'failure',art:'failure:seized'}).calls.map(call=>call[1]),['_failure/ch1-seized.webp']);
  assert.equal(draw(result).calls.length,0,'no art field (an older stored result)');
  assert.equal(draw({...result,art:'nonsense'}).calls.length,0);
  assert.equal(draw({...result,missionId:'ch2-geometry',art:'copy'}).calls.length,0);
  assert.equal(draw({...result,art:'copy'},{compact:true}).calls.length,0);
  const bare=draw({...result,art:'copy'},{});
  assert.ok(bare.card.children.length>0);
  delete globalThis.document;
});

// The copy a search flies, and how a kept change gets into the source: with the real missions, and nothing flown. Needs sh and tar, so Linux.
import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {cpSync,existsSync,mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {applyChanges,findLiteral} from './apply.mjs';
import {makeCopy} from './copy.mjs';

const root=fileURLToPath(new URL('../../',import.meta.url)).replace(/\/$/,''),wait=['nodes','dark','objective','seconds'];
test('a trial changes the mission of the copy, and a kept change its own two numbers in the source',{skip:process.platform==='win32'&&'the copy is made with sh and tar'},async()=>{
  const live=mkdtempSync(join(tmpdir(),'b5-tune-live-')),copy=makeCopy(root);
  try{
    const missions=await copy.load(),mission='side-kindness',game=missions.find(row=>row.id===mission),source=readFileSync(join(root,'content/missions/chapter2.mjs'),'utf8');
    const read=env=>JSON.parse(execFileSync(process.execPath,['--input-type=module','-e',`const {missionDefinitions}=await import('./content/missions/index.mjs');const row=missionDefinitions.find(row=>row.id==='${mission}');process.stdout.write(JSON.stringify([row.nodes.dark.objective.seconds,missionDefinitions.length]))`],{cwd:copy.folder,encoding:'utf8',env:{...process.env,...env}}));
    assert.deepEqual(read({}),[45,missions.length]);assert.deepEqual(read({B5_TUNE_PATCH:copy.patch(mission,[{path:wait,value:44}])}),[44,missions.length]);
    assert.throws(()=>read({B5_TUNE_PATCH:copy.patch(mission,[{path:['nodes','dark','title'],value:44}])}),'a patch that names no number stops the flight');
    cpSync(join(root,'content/missions'),join(live,'content/missions'),{recursive:true});
    const {done}=applyChanges({copy,live,missions,mission,changes:[{path:wait,value:44}]}),after=readFileSync(join(live,'content/missions/chapter2.mjs'),'utf8');
    assert.equal(done.length,2,'the setting and the version');const lines=[source,after].map(text=>text.split('\n')),moved=lines[0].flatMap((line,i)=>line===lines[1][i]?[]:[[line.trim().slice(0,60),lines[1][i].trim().slice(0,60)]]);
    assert.equal(moved.length,2);assert.match(moved[0][1],new RegExp(`version:${game.version},`));assert.match(moved[1][1],/seconds:44/);
    assert.equal(readFileSync(join(root,'content/missions/chapter2.mjs'),'utf8'),source,'the live mission was not touched');
    // One number that two steps share: it can't be changed for one of them, and the search says so instead of guessing.
    assert.match(findLiteral({copy,missions,mission:'ch5-veil',change:{path:['nodes','across','objective','seconds'],value:9}}).why,/no single 10/);
  }finally{copy.remove();rmSync(live,{recursive:true,force:true});}
  assert.equal(existsSync(copy.scratch),false);
});

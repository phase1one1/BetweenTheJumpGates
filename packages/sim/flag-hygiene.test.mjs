// E11 flag hygiene (mission design plan, 2026-11-27): every flag a mission writes must be read by something. A read is a mission
// predicate ({flag, equals} in a node, choice, branch, hail, voice or failWhen), a source callback (a quoted key in game code: the news,
// the speaker registry, psi and access rules), a venue regular's word of mouth, the canon envelope (milestone flags) or an access zone closedFrom flag. Anything else
// must be listed in `allowlist` with a one-line reason. P5 replaces the `todo: P5 replaces` entries, and this test then tightens: an
// allowlisted flag that is read, or no longer written, fails the test, so the list can only shrink.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync,statSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {missionDefinitions as authored} from '../../content/missions/index.mjs';
import {generateMissionContracts} from './mission-contracts.mjs';
import envelope from '../../content/consequences/envelope.json' with {type:'json'};
import {venueWord,primers,reactions,wordThreads} from '../../content/systems/venue-word.mjs';
import {cases} from '../../content/systems/word/cases/index.mjs';
import groundLooks from '../../content/systems/ground-looks.json' with {type:'json'};
import speakers from '../../content/consequences/canon-speakers.json' with {type:'json'};
import access from '../../content/consequences/access.json' with {type:'json'};

const root=fileURLToPath(new URL('../../',import.meta.url));
const effectsOf=definition=>Object.values(definition.nodes).flatMap(node=>[...(node.enter??[]),...(node.choices??[]).flatMap(c=>c.effects??[]),...(node.branches??[]).flatMap(b=>b.effects??[])]);
const definitions=[...authored,...[0,1,2,3].flatMap(epoch=>generateMissionContracts('flag-hygiene',2260,epoch))];

function written(){
  const keys=new Map();
  for(const definition of definitions)for(const effect of effectsOf(definition))if(effect.type==='flag')(keys.get(effect.key)??keys.set(effect.key,new Set()).get(effect.key)).add(definition.id);
  return keys;
}
function predicateReads(){
  const keys=new Set();
  const walk=value=>{
    if(!value||typeof value!=='object')return;
    if(Array.isArray(value)){value.forEach(walk);return;}
    if(typeof value.flag==='string'&&Object.hasOwn(value,'equals'))keys.add(value.flag);
    for(const child of Object.values(value))walk(child);
  };
  for(const definition of definitions)for(const node of Object.values(definition.nodes))walk({when:[node.failWhen,...(node.hails??[]).map(h=>h.when),...(node.voices??[]).map(v=>v.when),...(node.choices??[]).map(c=>c.when),...(node.branches??[]).map(b=>b.when),
    ...(node.events??[]).flatMap(e=>[e.when,...(e.effects??[]).map(effect=>effect.when)]),
    ...(node.enter??[]).map(e=>e.when),...(node.choices??[]).flatMap(c=>[...(c.effects??[]),...(c.epilogues??[])].map(e=>e.when))]});
  // Definition-level predicates: an offer gate (requirements.when) and a conditional equipment reward (rewards.gearWhen).
  for(const definition of definitions)walk({when:[definition.requirements?.when,definition.rewards?.gearWhen]});
  // Word of mouth: what a venue regular says, and who wants to hear it, depends on what the player did.
  walk([venueWord,primers,reactions,wordThreads,cases]);
  // When a canon character is back in his bar (canon-speakers.json, `back`).
  for(const {back} of speakers.speakers??speakers)for(const key of [back?.requires,back?.unlessAny].flat())if(typeof key==='string')keys.add(key);
  walk(groundLooks);// a landing ground that looks different once a flag is set
  return keys;
}
function sourceText(){
  const out=[];
  const walk=dir=>{for(const name of readdirSync(dir)){
    if(['node_modules','dist','.tmp','.toolchain','.claude','.git','fixtures'].includes(name))continue;
    const path=join(dir,name),info=statSync(path);
    if(info.isDirectory())walk(path);
    else if(/\.(mjs|js)$/.test(name)&&!/\.test\.|-browser\.|-edge\.|^quest-guide/.test(name))out.push(readFileSync(path,'utf8'));
  }};
  for(const dir of ['packages','apps/server','apps/client'])walk(join(root,dir));
  return out.join('\n');
}

// Flags written today that nothing reads. Each is marked `todo: P5 replaces` until the chapter rewrite either reads it (a callback in a later
// scene or the 5.5 ledger) or drops it. Do not add to this list: a new mission flag must be read.
const todo='todo: P5 replaces';
const allowlist={
  'side.kindnessShot':'fired on Elric’s apprentice in side-kindness; for Edda Pell’s visit in 5.5 (chapter 5 rebuild)',
  // Chapter 1 and 2 flags whose readers are written with a later chapter (the chapter scripts and side-stories.md name each reader).
  // Chapter 4 canon outcomes set by 4.4 and its failure exits (ch4 plan flags table); their readers are chapter 5 scenes, which another branch is rewriting.
  'canon.marsFreed':'canon record of 4.4; a chapter 5 scene reads it when ch5 is rewritten',
};

test('every flag a mission writes is read by a predicate, the source, the envelope, or is on the explicit allowlist',()=>{
  const flags=written(),predicates=predicateReads(),text=sourceText();
  const envelopeFlags=new Set([...envelope.flags,...access.stations.flatMap(s=>s.zones.map(z=>z.closedFrom?.flag).filter(Boolean))]);
  const dead=[];
  for(const [key,missions] of flags){
    // A source read looks like flags['key'], flags?.['key'] or {flag:'key'}: a bare quoted key can be a mission id or an unrelated string.
    const quoted="['\"]"+key.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+"['\"]";
    const read=predicates.has(key)||envelopeFlags.has(key)||new RegExp('flags\\??\\.?\\[\\s*'+quoted+'|\\bflag\\s*:\\s*'+quoted).test(text);
    if(!read)dead.push(key+' (written by '+[...missions].join(', ')+')');
  }
  const unlisted=dead.filter(entry=>!Object.hasOwn(allowlist,entry.split(' ')[0]));
  assert.deepEqual(unlisted,[],'these flags are written but never read; read them or allowlist them with a reason');
  // Tighten: an allowlisted flag must still be written and still be unread, and every reason is one line.
  for(const [key,reason] of Object.entries(allowlist)){
    assert.ok(flags.has(key),key+' is allowlisted but no mission writes it any more: remove it from the allowlist');
    assert.ok(dead.some(entry=>entry.startsWith(key+' ')),key+' is allowlisted but is read now: remove it from the allowlist');
    assert.match(reason,/^[^\n]{8,120}$/,key+' needs a one-line reason');
  }
});

test('every canon flag in the envelope is written by an authored campaign mission',()=>{
  const flags=written();
  for(const flag of envelope.flags)assert.ok(flags.has(flag),flag+' has no authored writer');
});

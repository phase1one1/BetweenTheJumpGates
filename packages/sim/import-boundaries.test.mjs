import assert from 'node:assert/strict';
import test from 'node:test';
import {readdirSync,readFileSync} from 'node:fs';
import {dirname,join,relative} from 'node:path';
import {fileURLToPath} from 'node:url';

// ENG-5 (code review 2026-12-01): the simulation is the shared core, so it never imports from apps/ (client, server or tools of an app).
// Logic the client needs lives here and the client re-exports it. A real exception goes in HARNESS_ALLOWLIST with a reason.
const here=dirname(fileURLToPath(import.meta.url));
const HARNESS_ALLOWLIST={
  // Eval/test harness support, not runtime sim: it wires the server's reward adapter and ledger into mission playthroughs. Only sim tests,
  // the eval harnesses (mission-combat-flight, mission-engagement-scenarios, mission-evaluator) and tools/ import it; no runtime module does.
  'mission-autoplay-support.mjs':'harness: plays missions against the real server reward adapter and ledger',
  'quiet-road-support.mjs':'test helper: flies The Quiet Road against the real server reward adapter and ledger',
  'word-for-mars-support.mjs':'test helper: plays the Mars case and its side mission against the real server reward adapter and ledger',
  'sanctuary-flight-support.mjs':'test helper: flies the 2.3 battle against the real server reward adapter and ledger, for two test files',
};

const walk=dir=>readdirSync(dir,{withFileTypes:true}).flatMap(entry=>entry.isDirectory()
  ? (entry.name==='node_modules'?[]:walk(join(dir,entry.name)))
  : /\.(mjs|js)$/.test(entry.name)&&!/\.test\.(mjs|js)$/.test(entry.name)?[join(dir,entry.name)]:[]);

// Import specifiers only (static, re-export and dynamic): comments that merely name a client file are fine.
const specifiers=source=>{
  const out=[];
  for(const m of source.matchAll(/\b(?:import|export)\b[^'";]*?\bfrom\s*['"]([^'"]+)['"]|\bimport\s*['"]([^'"]+)['"]|\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g))out.push(m[1]||m[2]||m[3]);
  return out;
};

test('no non-test sim module imports from apps/',()=>{
  const offenders=[];
  for(const file of walk(here)){
    const name=relative(here,file).replace(/\\/g,'/');
    for(const spec of specifiers(readFileSync(file,'utf8'))){
      if(/(^|\/)apps\//.test(spec)&&!HARNESS_ALLOWLIST[name])offenders.push(name+' imports '+spec);
    }
  }
  assert.deepEqual(offenders,[]);
});

test('every allowlisted harness still exists and still needs its exception',()=>{
  for(const [name,reason] of Object.entries(HARNESS_ALLOWLIST)){
    assert.ok(reason.length>10,name+' needs a reason');
    const source=readFileSync(join(here,name),'utf8');
    assert.ok(specifiers(source).some(spec=>/(^|\/)apps\//.test(spec)),name+' no longer imports apps/: remove it from the allowlist');
  }
});

test('the client logic modules moved into sim are still importable from their old client paths',async()=>{
  for(const name of ['mission-navigation','projectile-lead','aim-assist']){
    const moved=await import('./'+name+'.mjs');
    const old=await import('../../apps/client/'+name+'.mjs');
    assert.ok(Object.keys(moved).length>0);
    const clientOnly=name==='mission-navigation'?['findNavigationContact','projectWaypointCue','sameNavigationTarget']:[];
    assert.deepEqual(Object.keys(old).sort(),[...Object.keys(moved),...clientOnly].sort(),name);
    for(const key of Object.keys(moved))assert.equal(old[key],moved[key],name+' must re-export '+key);
  }
});

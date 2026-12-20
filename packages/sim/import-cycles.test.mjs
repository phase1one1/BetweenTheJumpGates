import assert from 'node:assert/strict';
import test from 'node:test';
import {readdirSync,readFileSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';

// ENG-5 (code review 2026-12-01): no static import cycles among the non-test sim modules. faction-fleet/fleet-ops, mission-hails/mission-scenarios,
// port-intel/regional, space-law/flight-traffic and the flight-combat cluster were broken by moving shared pieces into leaf modules.
// A cycle that cannot be broken goes in KNOWN_CYCLES as the sorted module names joined by ' ', with a reason. There are none today.
const here=dirname(fileURLToPath(import.meta.url));
const KNOWN_CYCLES={
  // 'a.mjs b.mjs':'why this cycle cannot be broken yet',
};

const files=readdirSync(here).filter(name=>name.endsWith('.mjs')&&!name.endsWith('.test.mjs'));
const graph=new Map(files.map(name=>{
  const source=readFileSync(join(here,name),'utf8');
  const deps=new Set();
  for(const m of source.matchAll(/\b(?:import|export)\b[^'";]*?\bfrom\s*['"]\.\/([^'"]+)['"]|\bimport\s*['"]\.\/([^'"]+)['"]/g)){
    const dep=m[1]||m[2];
    if(files.includes(dep))deps.add(dep);
  }
  return [name,[...deps]];
}));

// Tarjan strongly connected components; every component with more than one module is a cycle.
function cycles(){
  let index=0;const stack=[],onStack=new Set(),order=new Map(),low=new Map(),found=[];
  const visit=node=>{
    order.set(node,index);low.set(node,index);index++;stack.push(node);onStack.add(node);
    for(const next of graph.get(node)){
      if(!order.has(next)){visit(next);low.set(node,Math.min(low.get(node),low.get(next)));}
      else if(onStack.has(next))low.set(node,Math.min(low.get(node),order.get(next)));
    }
    if(low.get(node)===order.get(node)){
      const group=[];let member;
      do{member=stack.pop();onStack.delete(member);group.push(member);}while(member!==node);
      if(group.length>1)found.push(group.sort().join(' '));
    }
  };
  for(const name of files)if(!order.has(name))visit(name);
  return found.sort();
}

test('the sim has no new import cycles',()=>{
  const unexpected=cycles().filter(group=>!KNOWN_CYCLES[group]);
  assert.deepEqual(unexpected,[],'import cycle among: '+unexpected.join(' | '));
});

test('every allowlisted cycle still exists and has a reason',()=>{
  const live=new Set(cycles());
  for(const [group,reason] of Object.entries(KNOWN_CYCLES)){
    assert.ok(reason.length>10,group+' needs a reason');
    assert.ok(live.has(group),group+' is no longer a cycle: remove it from KNOWN_CYCLES');
  }
});

test('the cycle finder sees the files it should (guard against a scan that finds nothing)',()=>{
  assert.ok(files.length>150);
  assert.ok(graph.get('flight-combat.mjs').includes('combat-strike.mjs'));
  assert.ok(graph.get('faction-fleet.mjs').includes('fleet-roster.mjs'));
});

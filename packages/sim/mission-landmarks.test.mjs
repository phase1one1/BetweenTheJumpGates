// Mission points follow their landmark (owner 2026-12-05): no absolute coordinates in spawn, route or objective positions, and the
// resolver puts a point where its authored offsets say, in the old (legacy gate) layout as in the new one.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {landmarkPoint} from './mission-routes.mjs';
import {createWorld} from './flight.mjs';
import {gateLocal,gatePoint} from './gate-frame.mjs';

const files=['chapter1','chapter2','chapter3','chapter4','chapter5','consequences-arcs','cultures'];
// Allowed numeric literals, with the reason. Offsets and vectors are not positions in the world.
const ALLOWED=[/\blead:\[|\bwing:\[|\baim:\[|\bcourier:\[|\bescort:\[|\bpickup:\[|\bscreen:\[|\bshadow:\[|\bsorel:\[|\bsorelExit:\[|\bpursuers:\[|\bferry:\[|\bfighters:\[/];// formation and set-piece offsets (chapter2 line 18, chapter3 lines 10-11, owned by the set piece)
test('no mission spawn, route or objective position is an absolute numeric literal',()=>{
  const bad=[];
  for(const file of files){
    const text=readFileSync(new URL('../../content/missions/'+file+'.mjs',import.meta.url),'utf8');
    const lines=text.split(/\r?\n/);
    lines.forEach((line,index)=>{
      for(const match of line.matchAll(/\b(position|destination|at|target)\s*:\s*\[\s*-?[0-9.]+\s*,\s*-?[0-9.]+\s*,\s*-?[0-9.]+\s*\]/g))
        if(!ALLOWED.some(rule=>rule.test(match[0])))bad.push(file+':'+(index+1)+' '+match[0]);
    });
  }
  assert.deepEqual(bad,[],'write the point with landmarkPoint(systemId, landmark, {along, across, up}): '+bad.join('; '));
});

test('landmarkPoint resolves offsets in the gate frame, the station frame and the old layout alike',()=>{
  for(const id of ['epsilon','sol','new_harbor']){
    const world=createWorld(id),gate=world.gate,point=landmarkPoint(id,'gate',{across:40,up:10,along:-700});
    const local=gateLocal(gate,{x:point[0],y:point[1],z:point[2]});
    assert.ok(Math.abs(local.x-40)<1.5 && Math.abs(local.y-10)<1.5 && Math.abs(local.z+700)<1.5,id+': gate frame');
    const legacy=createWorld(id,{legacyGate:true}).gate,old=landmarkPoint(id,'gate',{across:40,up:10,along:-700,legacy:true});
    assert.ok(Math.hypot(old[0]-(legacy.x+40),old[1]-(legacy.y+10),old[2]-(legacy.z-700))<1.5,id+': the old layout is the plain +z offset');
    const port=world.sites.find(site=>site.kind==='port'),at=landmarkPoint(id,port.id,{along:1000}),want=gatePoint(gate,0,0,1000);
    assert.ok(Math.hypot(at[0]-(port.x+want.x-gate.x),at[2]-(port.z+want.z-gate.z))<1.5,id+': the station lane runs toward the gate');
    assert.throws(()=>landmarkPoint(id,'nowhere',{}));
  }
});

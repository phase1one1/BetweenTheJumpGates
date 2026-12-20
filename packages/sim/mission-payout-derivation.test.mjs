import assert from 'node:assert/strict';
import {test} from 'node:test';
import {missionDefinitions,legacyMissionDefinitions} from '../../content/missions/index.mjs';
import {generateMissionContracts} from './mission-contracts.mjs';
import {sceneOf} from './mission-offers.mjs';
// No orphans (owner 2026-12-04): the co-op payout place is derived from the mission's own terminal scene, so a debrief, a landing scene or a
// dock objective and its payout can never name different berths. Real content and real generated contracts, through the real entry points.
const generated=[];for(let epoch=0;epoch<2;epoch++)for(const def of generateMissionContracts('payout-derive',2260,epoch))if(!generated.some(row=>row.contract.variant===def.contract.variant))generated.push(def);
const terminalIds=def=>Object.entries(def.nodes).filter(([,n])=>n.onSuccess==='success'||(n.choices??[]).some(c=>c.next==='success')||(n.branches??[]).some(b=>b.next==='success')).map(([id])=>id);
const place=f=>f?.kind==='dock'?f.systemId+'/'+f.portId:f?.kind;
// What the terminal node itself says about where the pilot ends: a scene's berth, a dock objective's port, otherwise wherever the pilot is.
function expectedPlace(def,id){
 const o=def.nodes[id].objective;
 if(def.kind==='compact')return 'atCompletion';// one pilot's own scene, chosen while docked at the broker's berth
 if(o.type==='choice'){const s=sceneOf(def,id);return s.kind==='landing'?s.systemId+'/'+s.portId:'atCompletion';}
 if((o.type==='dock'||o.type==='deliver'||o.type==='smuggle'||o.type==='supply')&&o.portId)return o.systemId+'/'+o.portId;
 return 'atCompletion';
}
test('every authored terminal success node pays out where its scene or objective plays, with no orphan entries',()=>{
 assert.ok(missionDefinitions.length>=35&&missionDefinitions.length===legacyMissionDefinitions.length);
 for(const def of missionDefinitions){
  const terminals=terminalIds(def),finish=def.completion.success;
  assert.ok(terminals.length>0,def.id+' has no terminal success node');
  assert.deepEqual(Object.keys(finish).sort(),[...terminals].sort(),def.id+': completion.success keys must be exactly the terminal success nodes');
  for(const id of terminals)assert.equal(place(finish[id]),expectedPlace(def,id)==='atCompletion'?'atCompletion':expectedPlace(def,id),def.id+'/'+id+' pays at its scene or objective place');
 }
});
test('every terminal landing scene, debriefs included, pays at that scene berth and no dock finish names a berth the scene does not use',()=>{
 let landings=0,debriefs=0;
 for(const def of missionDefinitions)for(const [id,f] of Object.entries(def.completion.success)){
  const node=def.nodes[id];
  if(def.kind==='compact'){assert.equal(f.kind,'atCompletion',def.id+'/'+id+' is a personal scene, so it settles at once');continue;}
  if(node.objective.type==='choice'){
   const scene=sceneOf(def,id);
   if(scene.kind==='landing'){landings++;if(scene.debrief)debriefs++;assert.equal(f.kind,'dock',def.id+'/'+id+' lands, so it pays by docking');assert.deepEqual([f.systemId,f.portId],[scene.systemId,scene.portId],def.id+'/'+id);}
   else assert.equal(f.kind,'atCompletion',def.id+'/'+id+' is a comms scene in flight, so it pays where the pilot is');
  }else if(f.kind==='dock'){const o=node.objective;assert.deepEqual([f.systemId,f.portId],[o.systemId,o.portId],def.id+'/'+id+' dock finish matches its objective port');}
 }
 assert.ok(landings>=20&&debriefs>=3,'the real content has landing scenes and debriefs ('+landings+', '+debriefs+')');
});
test('generated contracts pay out where their terminal node ends',()=>{
 assert.ok(generated.length>=6);
 for(const def of generated){
  const terminals=terminalIds(def),finish=def.completion.success;
  assert.deepEqual(Object.keys(finish).sort(),[...terminals].sort(),def.id+': finish keys are the terminal success nodes');
  for(const id of terminals){
   const want=expectedPlace(def,id),got=place(finish[id]);
   // A contract's field outcomes (intercept, strike, convoy legs) are settled where the fight ends, so in space; every dock finish must be its objective port.
   if(got==='atCompletion')continue;
   assert.equal(got,want,def.id+'/'+id+' dock finish matches its terminal objective');
  }
 }
});

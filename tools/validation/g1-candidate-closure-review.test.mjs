import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {reviewReferences} from './g1-fixture-review.mjs';
const root=new URL('../../',import.meta.url),read=async p=>JSON.parse(await readFile(new URL(p,root)));
const base=await Promise.all(['ship.meridian.json','outfit.reactor.json','outfit.drive.json','loadout.meridian.json'].map(f=>read(`content/fixtures/g1/${f}`)));
const direct=await read('content/fixtures/g1-candidates/records.draft.json'),transitive=await read('content/fixtures/g1-candidates/transitive-records.draft.json');
const all=[...base,...direct.records,...transitive.records];
// Deliberate review scope, not an approved or exhaustive content catalog.
const expectedRecords={
  examples:['ship.human.meridian_light_freighter','outfit.human.fusion_reactor_mk1','outfit.human.drive_mk1','loadout.human.meridian_trader'],
  direct:['faction.earth','license.civilian_pilot','asset.ship.human.meridian','asset.outfit.human.reactor_mk1','asset.outfit.human.drive_mk1','collision.ship.human.meridian','outfit.human.cargo_scanner','outfit.human.light_pulse_cannon'],
  transitive:['asset.outfit.human.cargo_scanner','asset.outfit.human.light_pulse_cannon','weapon.human.light_pulse_cannon'],
};
function inventory(groups){
  const errors=[];
  for(const [name,expected] of Object.entries(expectedRecords)){
    const records=groups[name];if(!Array.isArray(records)){errors.push(`${name}:invalid`);continue;}
    const ids=records.map(r=>r?.id),seen=new Set();
    for(const id of ids){if(seen.has(id))errors.push(`${name}:duplicate:${id}`);seen.add(id);if(!expected.includes(id))errors.push(`${name}:unexpected:${id}`);}
    for(const id of expected)if(!seen.has(id))errors.push(`${name}:missing:${id}`);
  }
  return errors.sort();
}
const referenced=[
  'faction.earth','license.civilian_pilot','asset.ship.human.meridian','collision.ship.human.meridian',
  'loadout.human.meridian_trader','ship.human.meridian_light_freighter',
  'outfit.human.fusion_reactor_mk1','outfit.human.drive_mk1','outfit.human.cargo_scanner','outfit.human.light_pulse_cannon',
  'asset.outfit.human.reactor_mk1','asset.outfit.human.drive_mk1','asset.outfit.human.cargo_scanner',
  'asset.outfit.human.light_pulse_cannon','weapon.human.light_pulse_cannon',
];
test('actual examples plus both draft bundles resolve their recognized reference IDs',()=>{
  assert.deepEqual(inventory({examples:base,direct:direct.records,transitive:transitive.records}),[]);
  assert.deepEqual(reviewReferences(all),[]);
  assert.equal(new Set(referenced).size,referenced.length);
  for(const id of referenced)assert.equal(all.filter(record=>record.id===id).length,1,id);
});
test('expected source inventory detects disappearing source and target even if their references are also removed',()=>{
  const examples=structuredClone(base),sources=structuredClone(direct.records),targets=structuredClone(transitive.records);
  const loadout=examples.find(r=>r.id==='loadout.human.meridian_trader');
  loadout.installed=loadout.installed.filter(r=>r.outfitId!=='outfit.human.cargo_scanner');
  const withoutSource=sources.filter(r=>r.id!=='outfit.human.cargo_scanner');
  const withoutTarget=targets.filter(r=>r.id!=='asset.outfit.human.cargo_scanner');
  assert.deepEqual(reviewReferences([...examples,...withoutSource,...withoutTarget]),[]);
  assert.deepEqual(inventory({examples,direct:withoutSource,transitive:withoutTarget}),[
    'direct:missing:outfit.human.cargo_scanner','transitive:missing:asset.outfit.human.cargo_scanner',
  ]);
  const duplicate=[...sources,structuredClone(sources[0])];
  assert.ok(inventory({examples:base,direct:duplicate,transitive:transitive.records}).some(e=>e.startsWith('direct:duplicate:')));
});
test('removing each referenced target exposes the corresponding missing ID',()=>{
  for(const id of referenced){
    const without=all.filter(record=>record.id!==id);
    assert.ok(reviewReferences(without).includes(id),`${id} omission must be reported`);
  }
});
test('matching ID of the wrong category is not detected by existence review alone',()=>{
  const id='weapon.human.light_pulse_cannon';
  const misleading=all.map(record=>record.id===id?{id,kind:'faction'}:record);
  assert.deepEqual(reviewReferences(misleading),[]);
});

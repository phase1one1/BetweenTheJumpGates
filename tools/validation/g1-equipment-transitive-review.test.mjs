import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';

const root=new URL('../../',import.meta.url);
const readJson=async path=>JSON.parse(await readFile(new URL(path,root)));
const loadout=await readJson('content/fixtures/g1/loadout.meridian.json');
const outfits=await readJson('content/fixtures/g1-candidates/records.draft.json');
const transitive=await readJson('content/fixtures/g1-candidates/transitive-records.draft.json');
const ledger=await readJson('tools/validation/g1-wip-source-bindings.draft.json');
const cases=[
  {outfit:'outfit.human.cargo_scanner',slot:'utility_a',asset:'asset.outfit.human.cargo_scanner',candidate:'scanner_v002',path:'assets/runtime/human/cargo_scanner.blockout.v002.glb'},
  {outfit:'outfit.human.light_pulse_cannon',mount:'nose_a',asset:'asset.outfit.human.light_pulse_cannon',candidate:'cannon_v001',path:'assets/runtime/human/light_pulse_cannon.blockout.v001.glb',weapon:'weapon.human.light_pulse_cannon'},
];
function checkChain(load, primary, other, c) {
  const assignments=load.installed.filter(x=>x.outfitId===c.outfit); assert.equal(assignments.length,1);
  if(c.slot) assert.equal(assignments[0].slotId,c.slot); else assert.equal(assignments[0].mountId,c.mount);
  const matching=primary.records.filter(r=>r.id===c.outfit);assert.equal(matching.length,1);
  const outfit=matching[0];assert.equal(outfit.assetId,c.asset);assert.match(outfit.status,/unapproved/);
  const visuals=other.records.filter(r=>r.id===outfit.assetId);assert.equal(visuals.length,1);
  assert.equal(visuals[0].kind,'visual_asset');assert.equal(visuals[0].candidateRuntimePath,c.path);assert.equal(visuals[0].status,'wip_not_accepted');
  if(c.weapon) {assert.equal(outfit.weaponId,c.weapon);const weapons=other.records.filter(r=>r.id===c.weapon);assert.equal(weapons.length,1);assert.equal(weapons[0].status,'invented_placeholder_not_implemented');}
}
test('unapproved outfit and visual chains point at reviewed WIP bytes',async()=>{
  assert.equal(outfits.status,'draft_invented_values_not_a_runnable_pack');assert.equal(transitive.status,'draft_invented_values_not_a_runnable_pack');
  for(const c of cases) {
    checkChain(loadout,outfits,transitive,c);
    const entries=ledger.entries.filter(e=>e.candidate===c.candidate);assert.equal(entries.length,1);assert.equal(entries[0].runtime,c.path);
    assert.equal(createHash('sha256').update(await readFile(new URL(c.path,root))).digest('hex'),entries[0].runtimeSha256);
    const missing=structuredClone(transitive);missing.records=missing.records.filter(r=>r.id!==c.asset);assert.throws(()=>checkChain(loadout,outfits,missing,c));
    const swapped=structuredClone(transitive);swapped.records.find(r=>r.id===c.asset).candidateRuntimePath=cases.find(x=>x!==c).path;assert.throws(()=>checkChain(loadout,outfits,swapped,c));
  }
});

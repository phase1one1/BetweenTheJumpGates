// Verify exact illustrative records and missing direct definitions; no pack validity claims.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const root=new URL('../../',import.meta.url);
const read=async p=>readFile(new URL(p,root),'utf8');
const spec=await read('Babylon5_Free_Captain_Design_Spec.md');
const section=spec.slice(spec.indexOf('### 14.3'),spec.indexOf('### 14.5'));
const blocks=[...section.matchAll(/```json\s*([\s\S]*?)```/g)].map(m=>JSON.parse(m[1]));
const files=['ship.meridian.json','outfit.reactor.json','outfit.drive.json','loadout.meridian.json'];
const fixture=await Promise.all(files.map(async f=>JSON.parse(await read(`content/fixtures/g1/${f}`))));

test('four G1 fixture records exactly transcribe section 14.3–14.4 examples',()=>{
  assert.equal(blocks.length,4); assert.deepEqual(fixture,blocks);
});
test('direct faction, license, asset, collision and outfit references remain unresolved',()=>{
  const [ship,reactor,drive,loadout]=fixture;
  const refs=[ship.factionId,...ship.acquisition.licenseIds,ship.assetId,ship.collisionId,
    ship.defaultLoadoutId,reactor.assetId,drive.assetId,loadout.hullId,...loadout.installed.map(x=>x.outfitId)];
  const ids=new Set(fixture.map(x=>x.id));
  assert.deepEqual([...new Set(refs.filter(x=>!ids.has(x)))].sort(),[
    'asset.outfit.human.drive_mk1','asset.outfit.human.reactor_mk1','asset.ship.human.meridian',
    'collision.ship.human.meridian','faction.earth','license.civilian_pilot',
    'outfit.human.cargo_scanner','outfit.human.light_pulse_cannon'].sort());
});

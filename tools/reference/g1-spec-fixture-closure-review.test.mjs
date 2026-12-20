// Checks the missing direct definitions of the illustrative G1 records; no pack validity claims.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const root=new URL('../../',import.meta.url);
const read=async p=>readFile(new URL(p,root),'utf8');
const files=['ship.meridian.json','outfit.reactor.json','outfit.drive.json','loadout.meridian.json'];
const fixture=await Promise.all(files.map(async f=>JSON.parse(await read(`content/fixtures/g1/${f}`))));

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

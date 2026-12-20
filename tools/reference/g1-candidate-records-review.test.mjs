// Candidate metadata checks only; no accepted content schema or gameplay behavior.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,access} from 'node:fs/promises';
const root=new URL('../../',import.meta.url);
const json=async p=>JSON.parse(await readFile(new URL(p,root),'utf8'));
const bundle=await json('content/fixtures/g1-candidates/records.draft.json');
const baseline=await Promise.all(['ship.meridian.json','outfit.reactor.json','outfit.drive.json','loadout.meridian.json'].map(n=>json(`content/fixtures/g1/${n}`)));

test('candidate IDs cover eight direct missing references exactly without replacing baseline records',()=>{
  const [ship,reactor,drive,loadout]=baseline;
  const refs=[ship.factionId,...ship.acquisition.licenseIds,ship.assetId,ship.collisionId,ship.defaultLoadoutId,
    reactor.assetId,drive.assetId,loadout.hullId,...loadout.installed.map(x=>x.outfitId)];
  const original=new Set(baseline.map(x=>x.id));
  const unresolved=[...new Set(refs.filter(x=>!original.has(x)))].sort();
  const ids=bundle.records.map(x=>x.id);
  assert.equal(new Set(ids).size,8);assert.deepEqual(ids.sort(),unresolved);
});
test('all candidate asset paths are known fixed WIP files and explicitly unapproved',async()=>{
  const expected=new Set(['assets/runtime/human/meridian_light_freighter.blockout.v003.glb',
    'assets/runtime/human/fusion_reactor_mk1.blockout.v001.glb','assets/runtime/human/drive_mk1.blockout.v001.glb']);
  const assets=bundle.records.filter(x=>x.kind==='visual_asset');assert.equal(assets.length,3);
  for(const asset of assets){assert.equal(expected.has(asset.candidateRuntimePath),true);assert.equal(asset.status,'wip_not_accepted');await access(new URL(asset.candidateRuntimePath,root));}
});
test('candidate intentionally leaves physical collision, license policy and transitive weapon references unresolved',()=>{
  const byId=new Map(bundle.records.map(x=>[x.id,x]));
  assert.equal(bundle.provenance.creatorAndAssetRightsReview,'unreviewed');
  assert.equal(byId.get('collision.ship.human.meridian').physicalProxy,'unresolved');
  assert.equal(byId.get('license.civilian_pilot').grantPolicy,'unresolved');
  assert.equal(byId.has(byId.get('outfit.human.light_pulse_cannon').weaponId),false);
  assert.equal(byId.has(byId.get('outfit.human.light_pulse_cannon').assetId),false);
  assert.equal(byId.has(byId.get('outfit.human.cargo_scanner').assetId),false);
});

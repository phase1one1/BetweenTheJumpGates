// Review-only candidate consistency; no pack, combat or physics implementation.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const root=new URL('../../',import.meta.url);
const read=async path=>readFile(new URL(path,root));
const direct=JSON.parse(await read('content/fixtures/g1-candidates/records.draft.json'));
const next=JSON.parse(await read('content/fixtures/g1-candidates/transitive-records.draft.json'));
const byId=new Map(next.records.map(r=>[r.id,r]));
function gltf(buffer){return JSON.parse(buffer.toString('utf8',20,20+buffer.readUInt32LE(12)));}

test('transitive IDs match selected direct references while candidate status stays unresolved',()=>{
  const scan=direct.records.find(r=>r.id==='outfit.human.cargo_scanner');
  const pulse=direct.records.find(r=>r.id==='outfit.human.light_pulse_cannon');
  assert.equal(byId.get(scan.assetId).status,'wip_not_accepted');
  assert.equal(byId.get(pulse.assetId).status,'wip_not_accepted');
  const weapon=byId.get(pulse.weaponId);
  assert.equal(weapon.status,'invented_placeholder_not_implemented');
  for(const key of ['ammoPolicy','damageType','collisionAndMuzzle','cooldownAndHeat']) assert.equal(weapon[key],'unresolved');
});
test('candidate arithmetic is internally consistent but differs from separate kinetic fixture',()=>{
  const w=byId.get('weapon.human.light_pulse_cannon');
  assert.equal(w.candidateShotEnergyJ*w.candidateShotsPerSecond,40000);
  assert.equal(w.candidateProjectileSpeedMps*w.candidateProjectileLifetimeS,1600);
  assert.notEqual(w.id,'weapon.fixture.kinetic_pulse');
  assert.notEqual(w.candidateShotEnergyJ,0);
});
test('WIP visual anchors exist but are not evidence of accepted transforms or rights',async()=>{
  const scanner=gltf(await read('assets/runtime/human/cargo_scanner.blockout.v002.glb'));
  const pulse=gltf(await read('assets/runtime/human/light_pulse_cannon.blockout.v001.glb'));
  assert.ok(scanner.nodes.some(x=>x.name==='sensor_aperture_01'));
  assert.ok(pulse.nodes.some(x=>x.name==='muzzle_01'));
  assert.equal(next.provenance.creatorAndAssetRightsReview,'unreviewed');
});

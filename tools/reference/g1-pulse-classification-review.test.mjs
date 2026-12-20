// Regression on draft metadata and spec classification; no combat behavior.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const root=new URL('../../',import.meta.url);
const spec=await readFile(new URL('Babylon5_Free_Captain_Design_Spec.md',root),'utf8');
const pack=JSON.parse(await readFile(new URL('content/fixtures/g1-candidates/transitive-records.draft.json',root),'utf8'));
const weapon=pack.records.find(r=>r.id==='weapon.human.light_pulse_cannon');

test('pulse candidate uses the projectile family listed for pulse cannon',()=>{
  const section=spec.slice(spec.indexOf('### 7.2'),spec.indexOf('### 7.3'));
  assert.match(section,/\|\s*`projectile`\s*\|\s*Pulse cannon/);
  assert.equal(weapon.candidatePrimitive,'projectile');
  assert.equal(weapon.status,'invented_placeholder_not_implemented');
});
test('candidate remains gated by unspecified ammo and positive energy cost',()=>{
  assert.equal(weapon.ammoPolicy,'unresolved');
  assert.equal(weapon.candidateShotEnergyJ,20000);
  assert.notEqual(weapon.id,'weapon.fixture.kinetic_pulse');
  assert.equal(weapon.cooldownAndHeat,'unresolved');
  assert.equal(weapon.collisionAndMuzzle,'unresolved');
});

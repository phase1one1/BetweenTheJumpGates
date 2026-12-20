import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {weapons,describeLoadout,fitLoadout} from './flight-content.mjs';
import {rockDamageAtRange} from './flight-combat.mjs';
import {asteroidAssay} from './asteroid-fracture.mjs';
import {createWorld} from './flight.mjs';
import {firstBeltAsteroid} from './outer-asteroids.mjs';

const read=name=>JSON.parse(readFileSync(new URL(name,import.meta.url),'utf8'));

test('rockDamage multiplies rock integrity damage only, and defaults to x1',()=>{
  assert.equal(weapons.tungstenRail.rockDamage,1.6);
  assert.equal(weapons.rail.rockDamage,2.2);
  assert.ok(Math.abs(rockDamageAtRange(weapons.tungstenRail,0)-128)<1e-9);
  assert.ok(Math.abs(rockDamageAtRange(weapons.rail,0)-83.6)<1e-9);
  const plain=Object.values(weapons).find(w=>w.primitive==='projectile' && w.rockDamage===undefined);
  assert.ok(plain);
  assert.equal(rockDamageAtRange(plain,0),plain.damage);
  assert.equal(rockDamageAtRange({...plain,rockDamage:-3},0),plain.damage,'invalid multipliers are ignored');
  // Ship damage is unchanged by the rock multiplier.
  assert.equal(weapons.tungstenRail.damage,80);assert.equal(weapons.rail.damage,38);
});

test('one railgun slug splits a belt rock',()=>{
  const rock=firstBeltAsteroid(createWorld('epsilon'));
  assert.ok(rockDamageAtRange(weapons.tungstenRail,0)>=asteroidAssay(rock).maxIntegrity);
});

test('railgun and coilgun charge, cooldown, magazine, price and slug cost match B-R2/B-R3',()=>{
  const catalog=read('./outfit-catalog.json'),equipment=read('./flight-equipment.json');
  assert.equal(catalog.railgun.magazine,32);assert.equal(catalog.railgun.price,220);
  assert.equal(catalog.sabot.massKg,2);assert.equal(catalog.sabot.price,2);
  assert.equal(equipment.outfits.coilgun.magazine,30);
  assert.equal(weapons.tungstenRail.chargeSeconds,1.5);assert.equal(weapons.tungstenRail.cooldown,.7);
  assert.equal(weapons.rail.chargeSeconds,.7);assert.equal(weapons.rail.cooldown,.6);
});

test('saved loadouts below the new caps still load; above them are rejected',()=>{
  const record=structuredClone(describeLoadout());
  const gun=record.fit.find(item=>item.outfit==='coilgun');
  assert.ok(gun);
  assert.equal(gun.rounds,30,'new pilots start with the coilgun magazine capped to fit the Meridian');
  gun.rounds=28;
  assert.doesNotThrow(()=>fitLoadout(record),'an old save with 28 slugs loads');
  gun.rounds=30;assert.doesNotThrow(()=>fitLoadout(record));
  gun.rounds=31;assert.throws(()=>fitLoadout(record),/magazine capacity/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {shieldColor,shieldHighlight} from './shield-colors.mjs';
import {shipSales} from '../../packages/sim/flight-content.mjs';

test('shield colors follow the operating faction, then player hull origin, then neutral',()=>{
  const factions=['earth','centauri','narn','minbari','drazi','rangers','vorlon','shadow','outlaw','civilian'];
  assert.equal(new Set(factions.map(f=>shieldColor({targetFaction:f}).join(','))).size,factions.length);
  assert.deepEqual(shieldColor({targetFaction:'outlaw',targetHullId:'nial'}),shieldColor({targetFaction:'raiders'}));
  assert.deepEqual(shieldColor({targetHullId:'nial'}),shieldColor({targetFaction:'minbari'}));
  assert.deepEqual(shieldColor({targetHullId:'white-star'}),shieldColor({targetFaction:'rangers'}));
  assert.deepEqual(shieldColor({targetFaction:'unknown',targetHullId:'nial'}),shieldColor({targetFaction:'civilian'}));
  assert.deepEqual(shieldColor(),shieldColor({targetFaction:'civilian'}));
});

test('playable faction shipyard hulls and special commissions use their origin',()=>{
  const vendors={centauri_prime:'centauri',narn:'narn',minbar:'minbari',zhabar:'drazi'};
  for(const sale of shipSales.filter(s=>vendors[s.vendor]))
    assert.deepEqual(shieldColor({targetHullId:sale.hullId}),shieldColor({targetFaction:vendors[sale.vendor]}),sale.hullId);
  for(const [hull,faction] of [['aurora','earth'],['sun-hawk','drazi'],['white-star','rangers'],['vorlon-fighter','vorlon'],['shadow-fighter','shadow']])
    assert.deepEqual(shieldColor({targetHullId:hull}),shieldColor({targetFaction:faction}),hull);
  for(const hull of ['meridian','kestrel','frontier','lantern','gantry','swift','caravan','technomage'])
    assert.deepEqual(shieldColor({targetHullId:hull}),shieldColor({targetFaction:'civilian'}),hull);
  for(const [alias,faction] of [['EarthForce','earth'],['Earth Alliance','earth'],['faction.centauri','centauri'],['outlaw','raiders'],['Independent','civilian']])
    assert.deepEqual(shieldColor({targetFaction:alias}),shieldColor({targetFaction:faction}),alias);
});

test('colors are independent values and highlights remain visible',()=>{
  const color=shieldColor({targetFaction:'shadow'}),other=shieldColor({targetFaction:'shadow'});
  color[0]=0;
  assert.equal(other[0],1);
  assert.ok(shieldHighlight(other).every((v,i)=>v>=other[i] && v<=1));
});

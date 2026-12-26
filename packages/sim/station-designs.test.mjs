import test from 'node:test';
import assert from 'node:assert/strict';
import {ports} from './port-services.mjs';
import {restrictedRecords} from './compact-routes.mjs';
import {STATION_DESIGNS,ARCHETYPE_IDS,KIT_IDS,ROLE_IDS,FORM_IDS,LEAGUE_MARKINGS,KIT_ARCHETYPES,stationDesignFor,stationDesignIds,archetypePortIds} from './station-designs.mjs';

// The real port list: public and regional ports (port-services) plus the restricted ports (built from compact-routes).
const realPortIds=()=>[...ports.map(p=>p.id),...restrictedRecords.map(row=>row[1]+'-port')];
const kindOf=id=>{const p=ports.find(q=>q.id===id);return p?p.kind:(id==='outer_veil-port'?'planet':'station');};

test('every real port id resolves a station design, and the table has no unknown ids', () => {
  const real=new Set(realPortIds());
  assert.equal(real.size,46);
  for(const id of real)assert.ok(stationDesignFor(id),'no station design for '+id);
  for(const id of stationDesignIds())assert.ok(real.has(id),'station design for unknown port '+id);
  assert.equal(stationDesignFor('nope'),null);
  assert.equal(stationDesignFor('toString'),null);
});

test('seeds are finite, integer and unique; kits, archetypes, forms and roles are known', () => {
  const seeds=new Set();
  for(const [id,s] of Object.entries(STATION_DESIGNS)){
    assert.ok(Number.isSafeInteger(s.seed)&&s.seed>0,id+' seed');
    assert.ok(!seeds.has(s.seed),'duplicate seed '+s.seed+' at '+id);seeds.add(s.seed);
    assert.ok(ARCHETYPE_IDS.includes(s.archetype),id+' archetype '+s.archetype);
    assert.ok(KIT_IDS.includes(s.kit),id+' kit '+s.kit);
    assert.ok(s.form===null||FORM_IDS.includes(s.form),id+' form '+s.form);
    for(const r of s.roles)assert.ok(ROLE_IDS.includes(r),id+' role '+r);
    assert.ok(s.variant.tint.length===3&&s.variant.tint.every(v=>Number.isFinite(v)&&v>0&&v<=1.2),id+' tint');
    assert.ok(Number.isFinite(s.weathering)&&s.weathering>=0&&s.weathering<=1,id+' weathering');
    assert.ok(s.variant.marking===null||LEAGUE_MARKINGS.includes(s.variant.marking),id+' marking');
  }
});

test('owner decisions 2026-12-05: heroes, Babylon 5, Kilo surfaces and the shared League kit', () => {
  const heroes=stationDesignIds().filter(id=>STATION_DESIGNS[id].hero).sort();
  assert.deepEqual(heroes,['brakir-port','centauri_prime-port','minbar-port','narn-port','sol-port','station','vorlon_approach-port','vorlon_homeworld-port','zhabar-port','zhadum-port']);
  assert.equal(stationDesignFor('station').archetype,'babylon5');
  for(const id of realPortIds())if(kindOf(id)==='planet')assert.equal(stationDesignFor(id).archetype,'surface',id);
  for(const id of ['brakir-port','markab-port','vreetan-port','copper_exchange-port']){
    assert.equal(stationDesignFor(id).kit,'league',id);assert.ok(stationDesignFor(id).variant.marking,id);}
  // League ports share one kit but must not share a look.
  const tints=new Set(['brakir-port','markab-port','vreetan-port','copper_exchange-port'].map(id=>stationDesignFor(id).variant.tint.join()));
  assert.equal(tints.size,4);
});

test('archetype ports: no two with the same archetype and kit share seed and form', () => {
  const ids=archetypePortIds({withHeroes:true});
  assert.ok(ids.length>=25); // B3: heroes with their own builders (9 of 10) are not archetype ports
  for(const id of ids)assert.ok(KIT_ARCHETYPES.includes(stationDesignFor(id).archetype));
  assert.ok(!ids.includes('station')&&!ids.includes('surface')&&!ids.includes('narn-port')&&!ids.includes('centauri_prime-port'));
  assert.ok(archetypePortIds().every(id=>!stationDesignFor(id).hero));
});

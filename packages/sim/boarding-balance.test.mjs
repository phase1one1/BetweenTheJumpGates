import assert from 'node:assert/strict';
import test from 'node:test';
import {boardingChance,BOARDING_MAX_PERCENT,HATCH_BONUS_POINTS} from './boarding.mjs';
import {replacementFit,describeLoadout} from './flight-content.mjs';
import catalog from './outfit-catalog.json' with {type:'json'};
import {addPilot,createWorld} from './flight.mjs';

// Owner decision 2026-11-26: boarding odds balance. A failed breach still scuttles the prize; there is no second attempt.
const bothScans=[{x:0,y:0,z:1},{x:1,y:0,z:0}];
function setup({marines,module,kills=0,scans=false}={}) {
  const world=createWorld('new_harbor');
  addPilot(world,'a','Ada');
  const pilot=world.pilots.get('a');
  if(marines)pilot.loadoutId=replacementFit(describeLoadout(pilot.loadoutId),marines).id;

  pilot.account.combatRecord={kills};
  if(module){
    pilot.account.items=[{id:'m',template:'plunder-chance',stat:module}];
    pilot.account.installedItemId='m';
  }
  return {pilot,target:{hatchBearings:scans?bothScans:[]}};
}

test('the owner-approved boarding constants and catalog numbers',()=>{
  assert.deepEqual([...HATCH_BONUS_POINTS],[6,4]);
  assert.equal(BOARDING_MAX_PERCENT,95);
  assert.equal(catalog.portMarines.marineBonusPoints,12);
  assert.equal(catalog.regimeMarines.marineBonusPoints,25);
  const module=catalog['plunder-chance'];
  assert.equal(module.baseStat,10);
  assert.equal(module.baseStat+module.quality.uniqueBonus,20);
  assert.deepEqual(module.quality.rareBonuses.map(b=>module.baseStat+b),[11,12,14]);
});

test('the marine ladder: base < rare < unique within a family, and Cunningham tops the Regime base (owner 2026-11-27)',()=>{
  const totals=item=>{const base=item.marineBonusPoints,q=item.quality;return {base,rare:q.rareBonuses.map(b=>base+b),unique:base+q.uniqueBonus};};
  const port=totals(catalog.portMarines),regime=totals(catalog.regimeMarines);
  for(const family of [port,regime]){
    assert.ok(family.base<Math.min(...family.rare)&&Math.max(...family.rare)<family.unique);
    assert.deepEqual(family.rare,[...family.rare].sort((a,b)=>a-b));
  }
  assert.equal(port.unique,27);
  assert.equal(regime.unique,35);
  assert.ok(port.unique>regime.base,'the Cunningham unique is better than a regular Regime squad');
  assert.ok(port.unique<Math.min(...regime.rare),'but below every rare Regime squad');
  assert.ok(port.rare.every(total=>total<regime.base),'rare port teams stay below a regular Regime squad');
});

test('boarding odds with real catalog gear, scans and rank',()=>{
  const chance=options=>{const {pilot,target}=setup(options);return Math.round(100*boardingChance(target,pilot));};
  const base=catalog['plunder-chance'].baseStat,unique=base+catalog['plunder-chance'].quality.uniqueBonus;
  assert.equal(chance({}),33);
  assert.equal(chance({scans:true}),43);
  assert.equal(chance({marines:'portMarines',module:base,scans:true}),65);
  assert.equal(chance({marines:'regimeMarines',module:unique,scans:true}),88);
  assert.equal(chance({marines:'regimeMarines',module:unique,scans:true,kills:1e6}),95);
});

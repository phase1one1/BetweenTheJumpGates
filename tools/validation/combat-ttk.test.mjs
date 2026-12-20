import assert from 'node:assert/strict';
import test from 'node:test';
import {weapons} from '../../packages/sim/flight-content.mjs';
import {fleetWeapons} from '../../packages/sim/faction-fleet.mjs';
import {addPilot,createWorld} from '../../packages/sim/flight.mjs';
import {launchRaider} from '../../packages/sim/raider-encounters.mjs';
import {hitFraction,hitRates,playerKillsRaider,raiderKillsPlayer} from './combat-ttk.mjs';

// Baseline before Release B (same harness, same seeds): the player stripped a
// raider in 1.57-2.43 s; a raider needed a mean 37.9 s (courier) / 43.4 s (kestrel).
test('NPC fighter tuning: Starfury 13 and Frazi 17 damage, raider shield above the old 16',()=>{
  assert.equal(fleetWeapons.furyPulse.damage,13);
  assert.equal(fleetWeapons.fraziParticle.damage,17);
  assert.ok(fleetWeapons.furyPulse.cooldown<1.05 && fleetWeapons.fraziParticle.cooldown<1.15);
  const world=createWorld();addPilot(world,'p','P');
  launchRaider(world,world.pilots.get('p'));
  const raider=world.raiders[0];
  assert.ok(raider.maxShield>16 && raider.shield===raider.maxShield);
  assert.equal(raider.hull,65);
  // NPC projectile radius is untouched.
  assert.equal(fleetWeapons.furyPulse.radius,1.1);
});

test('a player kills a raider in about 2-6 seconds of perfect fire (was 1.6-2.4 s)',()=>{
  for(const id of ['meridian-courier','kestrel-interceptor','meridian-rapier','kestrel-talon']){
    const seconds=playerKillsRaider(id);
    // Lower bound 1.7 (was 1.9): the 2026-11-27 range and falloff change keeps the Talon at full damage farther out (measured 1.83 s).
    assert.ok(seconds>=1.7 && seconds<=6,id+' '+seconds);
  }
  assert.ok(playerKillsRaider('meridian-courier')>=3);
  // Deterministic.
  assert.equal(playerKillsRaider('meridian-courier'),playerKillsRaider('meridian-courier'));
});

// Owner decision 2026-11-26 (commit 83852bc) slowed NPC Starfury cadence 0.65 -> 0.85 s and Frazi 0.72 -> 0.94 s.
// Measured means for these seeds: 13.5 s (courier) / 15.5 s (kestrel) before, 17.4 s / 20.6 s after.
test('a raider defeats a stationary player in roughly 14-23 seconds on average (was 38-43 s; 11-17 s before the 2026-11-26 cadence slowdown)',()=>{
  for(const id of ['meridian-courier','kestrel-interceptor']){
    const times=['interceptor-1','interceptor-2','interceptor-3'].map(seed=>raiderKillsPlayer(id,{seed}));
    const mean=times.reduce((a,b)=>a+b,0)/times.length;
    assert.ok(mean>=14 && mean<=23,id+' '+mean);
    assert.deepEqual(times,['interceptor-1','interceptor-2','interceptor-3'].map(seed=>raiderKillsPlayer(id,{seed})));
  }
});

test('the player-to-raider durability ratio keeps fights decisive but not trivial',()=>{
  const ratio=raiderKillsPlayer('meridian-courier',{seed:'interceptor-2'})/playerKillsRaider('meridian-courier');
  assert.ok(ratio>=3 && ratio<=6,String(ratio));
});

test('hit model: fatter rounds and the shield bubble raise hit rates and shields-down is the precise phase',()=>{
  assert.ok(weapons.rapier.playerRadius>1.2);
  for(const row of hitRates()){
    assert.ok(row.rapierAfterShieldUp>=row.rapierBefore,JSON.stringify(row));
    assert.ok(row.rapierAfterShieldUp>=row.rapierAfterShieldDown,JSON.stringify(row));
    assert.ok(row.rapierAfterShieldDown>=row.rapierBefore,JSON.stringify(row));
  }
  const hard={radius:1.2,shield:16,range:800,errorDegrees:1};
  const before=hitFraction({...hard,shieldVolume:false});
  const after=hitFraction({...hard,radius:weapons.rapier.playerRadius,shieldVolume:true});
  assert.ok(after>before*1.8,before+' to '+after);
});

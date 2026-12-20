import assert from 'node:assert/strict';
import test from 'node:test';
import {damageTypes,weapons,getFittingOutfit} from './flight-content.mjs';
import {applyHit} from './flight-combat.mjs';
import {addPilot,createWorld} from './flight.mjs';
import {launchRaider} from './raider-encounters.mjs';
import {describeWeapon} from './catalog-presentation.mjs';

// Owner request 2026-11-27: railguns cut through the hull portion of a ship's health, not its armour or shields.
const railguns=['tungstenRail','artemisRail','railgun_r1Weapon','railgun_r2Weapon','railgun_r3Weapon','railgun_uWeapon'];

test('penetrator layers: hull 2.4, armour 1.0, shield 0.65',()=>{
  assert.deepEqual(damageTypes.penetrator,{shield:.65,armor:1,hull:2.4});
  assert.deepEqual(damageTypes.impact,{shield:.65,armor:1.45,hull:1.1},'coilgun impact layers unchanged');
});

test('every railgun fires penetrator rods; coilguns stay impact',()=>{
  for(const id of railguns)assert.equal(weapons[id].damageType,'penetrator',id);
  for(const id of ['rail','spurInduction'])assert.equal(weapons[id].damageType,'impact',id);
  assert.equal(weapons[getFittingOutfit('railgun').weapon].damageType,'penetrator');
  assert.equal(weapons[getFittingOutfit('coilgun').weapon].damageType,'impact');
  assert.equal(describeWeapon('tungstenRail').stats.find(row=>row.label==='Damage type').value,'penetrator');
});

const rod=type=>({damage:40,damageType:type,fullRange:0,range:1,endDamage:1});
const target=(shield,armor,hull)=>({shield,armor,hull});
function removed(type,ship){
  const after={...ship};applyHit(after,rod(type),0);
  return {shield:ship.shield-after.shield,armor:ship.armor-after.armor,hull:ship.hull-after.hull};
}

test('a penetrator rod does more hull damage than an equal impact round, and no more armour or shield damage',()=>{
  const bare=target(0,0,500);
  assert.ok(removed('penetrator',bare).hull>removed('impact',bare).hull);
  assert.equal(removed('penetrator',bare).hull,96);
  const plated=target(0,500,500);
  assert.ok(removed('penetrator',plated).armor<=removed('impact',plated).armor);
  const shielded=target(500,500,500);
  assert.ok(removed('penetrator',shielded).shield<=removed('impact',shielded).shield);
});

test('railgun shots to kill a real raider: penetrator vs the old impact type',t=>{
  const world=createWorld();addPilot(world,'p','P');
  launchRaider(world,world.pilots.get('p'));
  const raider=world.raiders[0];
  const shots=type=>{
    const ship={shield:raider.maxShield??raider.shield,armor:raider.maxArmor??raider.armor,hull:raider.hull};
    let n=0;while(ship.hull>0&&n<50){applyHit(ship,{...weapons.tungstenRail,damageType:type},0);n++;}
    return n;
  };
  const cycle=weapons.tungstenRail.cooldown+weapons.tungstenRail.chargeSeconds;
  const before=shots('impact'),after=shots('penetrator');
  t.diagnostic(`raider ${raider.maxShield}/${raider.armor}/${raider.hull}: impact ${before} rods (${(before*cycle).toFixed(1)} s), penetrator ${after} rods (${(after*cycle).toFixed(1)} s)`);
  assert.ok(after<=before);
  assert.ok(after>=2,'a raider still takes two rods');
});

// Owner: railguns are extra effective against hull. Hull-heavy ships (shield/armour/hull) die one rod sooner; light ones do not collapse.
test('penetrator rods kill hull-heavy ships one rod sooner than impact rods, light ships no faster',()=>{
  const rods=(type,[shield,armor,hull])=>{const s={shield,armor,hull};let n=0;while(s.hull>0&&n<99){applyHit(s,{...weapons.tungstenRail,damageType:type},0);n++;}return n;};
  for(const ship of [[65,85,110],[64,78,145]])assert.equal(rods('penetrator',ship),rods('impact',ship)-1,ship.join('/'));
  for(const ship of [[56,18,65],[65,62,80]])assert.equal(rods('penetrator',ship),rods('impact',ship),ship.join('/'));
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {describeLoadout} from '../../packages/sim/flight-content.mjs';
import {gradeOfOutfit,hardwareGrades,hardwareInstance} from '../../packages/sim/hardware-inventory.mjs';
import {poolOf} from '../../packages/sim/item-affixes.mjs';
import {cardModel,tileModel} from './outfit-card-model.mjs';

const fit=describeLoadout('meridian-courier');
const pilot={loadoutId:fit.id,hullId:'meridian',portId:'gorash-port',account:{items:[],hardwareMounts:{},patrons:{}}};
const grade=id=>hardwareGrades().find(entry=>entry.id===id);
const card=(instance,extra={})=>cardModel(instance,{fit,pilot,testMode:true,...extra});

const rare1=hardwareInstance(grade('laserHead_r2'),'t1',{affixes:[{key:'damage',value:3,main:true}]});
const rare2=hardwareInstance(grade('laserHead_r2'),'t2',{affixes:[{key:'damage',value:3,main:true},{key:'fireRate',value:6}]});
const rare3=hardwareInstance(grade('laserHead_r2'),'t3',{affixes:[{key:'damage',value:3,main:true},{key:'fireRate',value:6},{key:'capCost',value:10}]});
const unique=hardwareInstance(grade('laserHead_u'),'t4');

test('a Rare card lists one blue boost line per boost, the main boost first, and counts them in the type line',()=>{
  const one=card(rare1),two=card(rare2),three=card(rare3);
  assert.deepEqual(one.boosts,['+3 damage']);assert.equal(one.boostLabel,'');
  assert.deepEqual(two.boosts,['+3 damage','+6 % fire rate']);assert.equal(two.boostLabel,'2 boosts');
  assert.deepEqual(three.boosts,['+3 damage','+6 % fire rate','-10 % capacitor cost']);assert.equal(three.boostLabel,'3 boosts');
  assert.equal(three.type,'Rare weapon');
  assert.equal(three.name,'Quickcycle Lumen pulse laser of Lean Watts');
  assert.equal(one.name,'Lumen pulse laser');
  assert.ok(three.props.length<=5,'the five-line cap applies to the other properties only');
});

test('core stats show boosted values and no separate line against the regular version (owner 2026-12-05)',()=>{
  const regular=cardModel(hardwareGrades().find(entry=>entry.id==='laserHead'),{fit,pilot,testMode:true});
  const three=card(rare3);
  const damage=three.stats.find(row=>row.key==='damage'),dps=three.stats.find(row=>row.key==='dps');
  const plain=key=>regular.stats.find(row=>row.key===key).value;
  assert.equal(damage.value,plain('damage')+3);
  assert.ok(dps.value/damage.value>plain('dps')/plain('damage'),'the fire rate boost shows in damage per second');
  for(const row of three.stats)assert.equal(row.regularDelta,undefined,'the blue boost lines already show that difference');
  assert.equal(three.regularName,undefined);
});

test('a Unique card keeps its canon name and lists every pool boost',()=>{
  const model=card(unique);
  assert.equal(model.name,'Midnight at Proxima');
  assert.equal(model.grade,'unique');assert.equal(model.boostLabel,'');
  assert.equal(model.boosts.length,1+poolOf('laserHead').length);
  assert.match(model.boosts[0],/^\+[78](\.\d+)? damage$/);
  assert.match(model.signature,/^Signature · Cold lens: each hit on the same target within 1 s adds \+5 % damage.*fires deep blue pulses with a white core$/);
  assert.ok(!model.signature.includes('arrives soon'),'the trait is implemented');
  assert.equal(card(rare3).signature,undefined,'a Rare has no signature');
  assert.match(card(hardwareInstance(grade('courierScreen_u'),'s9')).signature,/Second wind/);
});

test('tiles say how many boosts a Rare has; the Unique tile keeps the canon name',()=>{
  assert.equal(tileModel(rare1).roll,'+3 damage');
  assert.equal(tileModel(rare3).roll,'Lumen pulse laser · 3 boosts');
  assert.equal(tileModel(rare3).boosts,3);
  assert.equal(tileModel(unique).title,'Midnight at Proxima · Unique');
});

test('a shield Rare and Unique carry their own boosts too',()=>{
  const shield=hardwareInstance(grade('courierScreen_r2'),'s1',{affixes:[{key:'shield',value:11,main:true},{key:'recharge',value:5}]});
  const model=card(shield);
  assert.deepEqual(model.boosts,['+11 HP shield capacity','+5 % shield recharge']);
  assert.equal(model.name,'Fast-mend Courier shield generator');
  assert.equal(gradeOfOutfit(shield.outfitId).id,'courierScreen_r2');
  const top=hardwareInstance(grade('courierScreen_u'),'s2');
  assert.equal(card(top).boosts.length,2);
  assert.equal(card(top).name,'Last Ferry shield generator');
});

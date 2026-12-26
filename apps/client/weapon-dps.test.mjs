// One damage per second for every weapon, on every screen (owner 2026-12-24: "something we always show on weapon stats panels").
import test from 'node:test';
import assert from 'node:assert/strict';
import {describeLoadout,getFittingOutfit,outfitStock,isWeaponMount,weapons} from '../../packages/sim/flight-content.mjs';
import {describeWeapon,weaponDamagePerSecond} from '../../packages/sim/catalog-presentation.mjs';
import {hardwareGrades,hardwareInstance} from '../../packages/sim/hardware-inventory.mjs';
import {dealerOutfits,testHangar} from '../../packages/sim/ship-shop.mjs';
import {cardModel,tileModel} from './outfit-card-model.mjs';
import {slotRow} from './outfitter-slot-list.mjs';
import {lootTile} from './boarding-loot-model.mjs';
import {resultSections} from './mission-result-ui.mjs';

const fit=describeLoadout('meridian-courier');
const pilot={loadoutId:fit.id,hullId:'meridian',portId:'station',account:{items:[],hardwareMounts:{},patrons:{}}};
const dealer=dealerOutfits(pilot,testHangar({}).hangar,'epsilon').filter(item=>item.weapon);
const headline=(item,extra)=>cardModel(item,{fit,pilot,...extra}).stats.find(row=>row.key==='dps');

test('every dealer weapon shows one damage per second in the row, tile, hover, card, Shipyard and field guide',()=>{
  assert.ok(dealer.length>=11);
  for(const item of dealer)for(const mount of fit.hull.mounts.filter(isWeaponMount)){
    const row=slotRow(item,{fit,pilot,slotId:mount.id}),hover=headline(item,{mountId:mount.id,installed:true}),card=headline(item,{mountId:mount.id});
    const said=[row.figure.num,tileModel(item).figure.num,hover.num,card.num,lootTile({id:'x',template:'hardware',category:'weapon',outfitId:item.id,name:item.name,rarity:'Regular'},pilot).figure.num];
    const listed=describeWeapon(item.weapon).stats.find(line=>line.label==='Damage per second').value;
    assert.ok(Number(card.num.replaceAll(',',''))>0,item.id);
    assert.deepEqual([...new Set(said)],[Number(listed.replaceAll(',','')).toLocaleString('en-US')],item.id+' '+mount.id);
    assert.equal(row.figure.change?.text,card.delta?.text,item.id+': the row and the card give the same change');
  }
});

test('an equal figure says "same", and a change is the difference between the two numbers shown',()=>{
  const turret=cardModel(getFittingOutfit('lumenTurret'),{fit,pilot,mountId:'chin'});
  assert.equal(turret.counterName,'Lumen pulse laser');
  assert.deepEqual(turret.stats.map(row=>row.delta.text),['same','same','same']);
  assert.equal(slotRow(getFittingOutfit('lumenTurret'),{fit,pilot,slotId:'chin'}).figure.change.text,'same');
  const number=text=>Number(text.replace('−','-').replaceAll(',','').replace(/[^\d.+-]/g,''));
  for(const item of dealer){
    const card=cardModel(item,{fit,pilot,mountId:'chin'});
    if(!card.counterName)continue;
    const fitted=cardModel(getFittingOutfit('laserHead'),{fit,pilot,mountId:'chin',installed:true});
    for(const row of card.stats){
      const other=fitted.stats.find(entry=>entry.key===row.key);
      if(!other)continue;
      assert.ok(row.delta,item.id+' '+row.label+' always shows a change or "same"');
      assert.equal(row.delta.text==='same'?0:number(row.delta.text),Number((number(row.num)-number(other.num)).toFixed(2)),item.id+' '+row.label);
    }
  }
});

test('how it counts: full charge and lock, a turret like any gun, a held beam while it burns, point defense against ships',()=>{
  const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,a+' '+b),railgun=weapons[getFittingOutfit('railgun').weapon],lightGuided=weapons[getFittingOutfit('lightLauncher').weapon];
  near(weaponDamagePerSecond(railgun),railgun.damage/(railgun.cooldown+railgun.chargeSeconds));
  near(weaponDamagePerSecond(lightGuided),lightGuided.damage/(lightGuided.cooldown+lightGuided.lockSeconds));
  const held=Object.values(weapons).filter(weapon=>weapon.heldBeam);
  assert.ok(held.length>=2);
  for(const weapon of held)near(weaponDamagePerSecond(weapon),weapon.damage/weapon.beamSeconds);
  const guard=weapons[getFittingOutfit('defenseLaser').weapon];
  near(weaponDamagePerSecond(guard),guard.shipDamage/(guard.shipCooldown??guard.cooldown));
});

test('with pilot skills the figure moves on the card, the row and the tile together',()=>{
  const trained={...pilot,training:{ranks:{'gun-1':5,'gun-2':5,'missile-3':5}}};
  let moved=0;
  for(const item of dealer){
    const skill=cardModel(item,{fit,pilot:trained,mountId:'chin'}).skillStats.find(row=>row.key==='dps').num;
    assert.equal(slotRow(item,{fit,pilot:trained,slotId:'chin'}).figure.skillNum,skill,item.id);
    assert.equal(tileModel(item,{fit,pilot:trained}).figure.skillNum,skill,item.id);
    if(skill!==headline(item).num)moved++;
  }
  assert.ok(moved>=4);
});

test('a weapon reward names its damage per second; a reward no longer aboard only its name',()=>{
  const gun=hardwareInstance(hardwareGrades().find(grade=>grade.id==='pulseHead'),'reward-1');
  const result={outcome:'success',credits:10,items:[{id:gun.id,name:gun.name,rarity:'Regular',status:'received'}]};
  const note=items=>resultSections(result,{items}).sections.find(section=>section.id==='gear').rows[0].note;
  assert.match(note([gun]),new RegExp('^'+headline(gun,{}).num+' damage per second · '));
  assert.doesNotMatch(note([]),/damage/);
});

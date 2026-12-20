import assert from 'node:assert/strict';
import test from 'node:test';
import {addPilot,createWorld} from './flight.mjs';
import {serviceOrder} from './port-services.mjs';
import {describeLoadout,getFittingOutfit,resolvePilotLoadout,weapons} from './flight-content.mjs';
import {gradeOfOutfit,hardwareGrades,hardwareInstalled,hardwareInstance} from './hardware-inventory.mjs';
import {rareConsignment} from './ship-shop.mjs';
import {affixBytes,poolOf} from './item-affixes.mjs';
import {normalizeSharedRewardItem} from './mission-shared-rewards.mjs';
import {outfitResaleQuote} from './bonded-storage.mjs';

const grade=id=>hardwareGrades().find(entry=>entry.id===id);
const newPilot=()=>{
  const world=createWorld();addPilot(world,'pilot','Test Pilot');
  const pilot=world.pilots.get('pilot');Object.assign(pilot,{docked:true,portId:'station'});pilot.account.credits=5000;pilot.account.items??=[];
  let id=0;
  return {world,pilot,order:(action,fields)=>serviceOrder(pilot,{id:++id,action,...fields},world)};
};

test('a fitted boosted weapon flies with the profile built from its base and its stored boosts',()=>{
  const {pilot,order}=newPilot(),a=pilot.account;
  const stored=[{key:'damage',value:3,main:true},{key:'fireRate',value:6},{key:'range',value:10}];
  const instance=hardwareInstance(grade('laserHead_r2'),'drop-fit-test',{affixes:stored});
  assert.equal(instance.outfitId,'laserHead_r2_fr60_rg100');
  assert.deepEqual(instance.affixes,stored);
  a.items.push(instance);
  order('fitItem',{itemId:instance.id});
  assert.ok(hardwareInstalled(a,instance.id),a.receipt);
  const fit=resolvePilotLoadout(pilot),gun=fit.weaponGroups.primary[0],base=weapons[getFittingOutfit('laserHead').weapon];
  assert.equal(gun.damage,base.damage+3);
  assert.ok(Math.abs(gun.cooldown-base.cooldown/1.06)<1e-6);
  assert.ok(Math.abs(gun.range-base.range*1.1)<1e-3);
  assert.equal(gun.id,'laserHead_r2_fr60_rg100Weapon');
  // The fit id carries the boosted outfit id; a fresh lookup of that id builds the same fit (what a restart or the client does).
  assert.ok(pilot.loadoutId.includes('laserHead_r2_fr60_rg100'),pilot.loadoutId);
  assert.equal(describeLoadout(pilot.loadoutId).primary.damage,gun.damage);
  assert.equal(weapons[gun.id].damage,gun.damage);
});

test('a fitted boosted shield and drive use their boosts, and unfitting returns the item with its boosts',()=>{
  const {pilot,order}=newPilot(),a=pilot.account;
  const shield=hardwareInstance(grade('courierScreen_u'),'drop-shield-test');
  assert.equal(shield.affixes.length,2);
  a.items.push(shield);order('fitItem',{itemId:shield.id});
  assert.ok(hardwareInstalled(a,shield.id),a.receipt);
  const fit=resolvePilotLoadout(pilot),outfit=getFittingOutfit(shield.outfitId);
  assert.equal(fit.shield,outfit.shield);
  assert.ok(outfit.recharge>grade('courierScreen').recharge,'the recharge boost applies');
  assert.equal(fit.recharge,outfit.recharge);
  order('storeItem',{itemId:shield.id});
  assert.equal(a.items.find(item=>item.id===shield.id).outfitId,shield.outfitId,'a stored item keeps its boosted id');
  const drive=hardwareInstance(grade('courierDrive_u'),'drop-drive-test');
  a.items.push(drive);order('fitItem',{itemId:drive.id});
  assert.ok(hardwareInstalled(a,drive.id),a.receipt);
  const outfitDrive=getFittingOutfit(drive.outfitId);
  assert.equal(describeLoadout(pilot.loadoutId).drive.driveRatedThrustN>describeLoadout('meridian-courier').drive.driveRatedThrustN,true);
  assert.ok(outfitDrive.thrustMultiplier>grade('courierDrive').thrustMultiplier);
});

test('every graded hardware item flies: a rolled Rare and Unique of each catalog item resolve and fit a hull that takes the base',()=>{
  for(const base of hardwareGrades().filter(entry=>!entry.qualityIndex&&entry.quality&&!entry.permit)){
    for(const index of [1,2,3,4]){
      const instance=hardwareInstance(grade(base.id+(index===4?'_u':'_r'+index)),'drop-all-'+base.id+index);
      const outfit=getFittingOutfit(instance.outfitId);
      assert.ok(outfit,instance.outfitId);
      assert.equal(outfit.name,instance.name);assert.equal(outfit.baseOutfitId,base.id);
      assert.equal(gradeOfOutfit(instance.outfitId).baseOutfitId,base.id);
      if(outfit.weapon)assert.ok(weapons[outfit.weapon],'weapon registered '+outfit.weapon);
      if(index===4)assert.equal(instance.affixes.length,base.quality.fixedUnique?1:1+poolOf(base.id).length);
    }
  }
});

test('a weapon id nobody has fitted yet still resolves (the client sees a shot before it sees the fit)',()=>{
  const id='surveyLance_u_m1010_fr60_cc120_fd120_rg150_fl200Weapon';
  assert.equal(Object.hasOwn(weapons,id),false);
  const profile=weapons[id];
  assert.ok(profile&&profile.damage>weapons[getFittingOutfit('surveyLance').weapon].damage);
  assert.equal(weapons['surveyLance_u_m1010_fr999Weapon'],undefined);
  assert.equal(weapons['surveyLance_u_m1000_fr60_cc120_fd120_rg150_fl200Weapon'],undefined,'a non-canonical spelling of an id is refused');
  assert.equal(weapons.notAWeapon,undefined);
});

test('old saves: a Rare without boosts reads as one boost; a loose Unique rolls from its id; a fitted one stays main-only until unfitted',()=>{
  const {pilot,order}=newPilot(),a=pilot.account;
  const rare=hardwareInstance(grade('laserHead_r3'),'drop-old-r',{mode:'legacy'});
  assert.equal(rare.outfitId,'laserHead_r3');assert.equal(rare.affixes.length,1);
  const legacyUnique=hardwareInstance(grade('laserHead_u'),'drop-old-u',{mode:'legacy'});
  assert.equal(legacyUnique.outfitId,'laserHead_u');
  // Fit the legacy Unique as saved (its id is the old one), then store it: the boosts roll from its id.
  a.items.push(legacyUnique);order('fitItem',{itemId:legacyUnique.id});
  assert.ok(hardwareInstalled(a,legacyUnique.id),a.receipt);
  const old={...legacyUnique};delete old.affixes;delete old.affixVersion;
  a.items[a.items.findIndex(item=>item.id===old.id)]=old;
  order('storeItem',{itemId:old.id});
  const stored=a.items.find(item=>item.id===old.id);
  assert.equal(stored.affixes.length,1+poolOf('laserHead').length);
  assert.deepEqual(stored,hardwareInstance(grade('laserHead_u'),'drop-old-u'),'deterministic from the id');
});

test('the Outfitter consignment is the same unit for every pilot and carries its boosts and price',()=>{
  const {world,pilot,order}=newPilot(),a=pilot.account;
  const port={id:'station',services:{hangar:{outfitter:true,name:'Dealer'}}};
  let lot;
  for(let day=0;day<4000&&!lot;day++)lot=rareConsignment(world,port,day*86400000);
  assert.ok(lot,'a consignment appears within 4000 days at 5 percent a day');
  assert.deepEqual(lot,rareConsignment(world,port,lot.day*86400000));
  assert.ok(Array.isArray(lot.affixes)&&lot.affixes.length>=1&&lot.affixes.length<=3);
  const base=grade(gradeOfOutfit(lot.outfitId).baseOutfitId);
  assert.equal(lot.price,Math.ceil(Number((base.price*[1.6,2.2,3.5][lot.affixes.length-1]).toFixed(6))));
  const resolved=getFittingOutfit(lot.outfitId);
  assert.deepEqual(resolved.affixes??lot.affixes,lot.affixes);
  Object.assign(pilot,{portId:'station'});
  const unit=hardwareInstance(gradeOfOutfit(lot.outfitId),lot.id,{affixes:lot.affixes});
  assert.equal(unit.outfitId,lot.outfitId);
});

test('a sealed shared reward keeps its boost list; an old seal without one reads as legacy',()=>{
  const roll=hardwareInstance(grade('mediumLauncher_r2'),'sealed-1');
  const sealed={...roll,sharedRewardRoll:{id:roll.id,rarity:'Rare',rolledBonus:roll.rolledBonus,affixes:roll.affixes}};
  assert.deepEqual(normalizeSharedRewardItem(sealed).affixes,roll.affixes);
  assert.equal(normalizeSharedRewardItem(sealed).outfitId,roll.outfitId);
  const old={...hardwareInstance(grade('mediumLauncher_r2'),'sealed-2',{mode:'legacy'})};delete old.affixes;
  old.sharedRewardRoll={id:old.id,rarity:'Rare',rolledBonus:old.rolledBonus};
  const read=normalizeSharedRewardItem(old);
  assert.equal(read.outfitId,'mediumLauncher_r2');assert.equal(read.affixes.length,1);
});

test('buyback: a Rare is worth 15 percent more per extra boost, a Unique is unchanged',()=>{
  const {pilot}=newPilot();
  const boosted=hardwareInstance(grade('laserHead_r2'),'bb-1',{affixes:[{key:'damage',value:3,main:true},{key:'fireRate',value:5},{key:'range',value:9}]});
  const plain=hardwareInstance(grade('laserHead_r2'),'bb-2',{mode:'legacy'});
  const quote=item=>{pilot.account.items=[item];return outfitResaleQuote(pilot,item,'ship');};// only an owned item has a price
  const q3=quote(boosted),q1=quote(plain);
  assert.ok(q1.priceCr>0,q1.reason);assert.ok(q3.priceCr>q1.priceCr,q3.priceCr+' against '+q1.priceCr);
  assert.equal(quote(hardwareInstance(grade('laserHead_u'),'bb-3')).priceCr,quote(hardwareInstance(grade('laserHead_u'),'bb-4',{mode:'legacy'})).priceCr);
});

test('deterministic seeding is by item id only',()=>{
  assert.deepEqual(hardwareInstance(grade('pulseHead_u'),'same'),hardwareInstance(grade('pulseHead_u'),'same'));
  assert.notEqual(hardwareInstance(grade('pulseHead_u'),'same').outfitId,hardwareInstance(grade('pulseHead_u'),'other').outfitId);
  assert.equal(affixBytes('same').length,32);
});

test('a refit string naming a legal but unowned boosted or graded id is refused; owned items still fit; Test mode may refit',()=>{
  const {pilot,order}=newPilot(),a=pilot.account;
  const base=pilot.loadoutId;
  const crafted=['meridian-courier~pulseHead_r2_fr80~courierScreen','meridian-courier~laserHead_u_m1050_fr90_cc180_fd180_rg230_fl290~courierScreen','meridian-courier~pulseHead_r2~courierScreen'];
  for(const id of crafted){
    assert.ok(describeLoadout(id),'the crafted id is legal: '+id);
    order('refit',{loadoutId:id});
    assert.equal(pilot.loadoutId,base,'refused: '+id);
    assert.match(a.receipt,/unavailable|stored items/);
  }
  const owned=hardwareInstance(grade('pulseHead_r2'),'drop-owned',{affixes:[{key:'damage',value:5,main:true},{key:'fireRate',value:6}]});
  a.items.push(owned);order('fitItem',{itemId:owned.id});
  assert.ok(hardwareInstalled(a,owned.id),a.receipt);
  assert.ok(pilot.loadoutId.includes(owned.outfitId));
  const test=newPilot();test.world.testMode=true;
  test.order('refit',{loadoutId:crafted[0]});
  assert.equal(test.pilot.loadoutId,base,'a whole-ship refit string never installs a boosted id, Test mode included (Test mode buys through the dealer)');
});

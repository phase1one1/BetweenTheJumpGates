// Installed state is decided by the exact item id, "Unfit and sell / store" is one atomic order, and Test-mode items sell for 0 cr. Real outfits and a real White Star.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createRegion,joinRegion} from './regional.mjs';
import {hardwareInstance,hardwareGrades,hardwareInstalled,fittedPlace} from './hardware-inventory.mjs';
import {bondedStorageOrder,bondedStorageView} from './bonded-storage.mjs';
import {shipShopOrder,testHangar} from './ship-shop.mjs';
import {portById} from './port-services.mjs';
import {rangerFitId} from './white-star.mjs';
import {stackGroups} from './outfit-stacks.mjs';
import {storageStatus,itemMass} from './outfit-storage.mjs';

const grade=id=>hardwareGrades().find(entry=>entry.id===id);
function fixture(extraItems=[]) {
  const region=createRegion();joinRegion(region,'p','Pilot');
  const world=region.get('epsilon'),pilot=world.pilots.get('p');
  Object.assign(pilot,{docked:true,portId:'station',loadoutId:rangerFitId});
  pilot.account.items=[hardwareInstance(grade('regimeMarines_u'),'uniq'),hardwareInstance(grade('regimeMarines'),'reg'),...extraItems];
  const fit=itemId=>shipShopOrder(pilot,{action:'fitItem',itemId},testHangar(portById.get('station').services),world.systemId,world);
  let seq=0;
  const send=(action,fields={},s=++seq)=>bondedStorageOrder(world,pilot,{action,seq:s,revision:pilot.account.bondedStorage?.revision??0,...fields},{});
  return {world,pilot,fit,send,acct:()=>pilot.account,view:()=>bondedStorageView(world,pilot)};
}

test('a fitted Unique squad does not mark a loose regular squad of the same base outfit as installed',()=>{
  const c=fixture();c.fit('uniq');
  assert.ok(c.acct().hardwareMounts.marines,'the Unique is fitted in the marines slot');
  assert.equal(fittedPlace(c.acct(),'uniq'),'active');assert.equal(fittedPlace(c.acct(),'reg'),'');
  assert.equal(hardwareInstalled(c.acct(),'uniq'),true);assert.equal(hardwareInstalled(c.acct(),'reg'),false);
  const options=c.view().options;
  assert.equal(options.reg.sell.enabled,true,options.reg.sell.reason);assert.ok(options.reg.sell.priceCr>0);
  assert.equal(options.uniq.sell.enabled,false);
  const credits=c.acct().credits,r=c.send('sell',{itemIds:['reg'],source:'ship'});
  assert.equal(r.ok,true,r.reason);assert.equal(c.acct().credits,credits+options.reg.sell.priceCr);
  assert.ok(c.acct().hardwareMounts.marines.itemId==='uniq','the fitted Unique is untouched');
});

test('an item fitted to a parked ship is reported as parked, not as fitted to this ship, and cannot be sold',()=>{
  const c=fixture();
  c.acct().parkedShips=[{id:'old',portId:'station',loadoutId:'meridian-courier',hardwareMounts:{marines:{itemId:'reg',mount:'marines'}}}];
  assert.equal(fittedPlace(c.acct(),'reg'),'parked');
  assert.equal(c.view().options.reg.sell.enabled,false);
  assert.equal(c.view().options.reg.unfitSell,undefined,'only this ship can unfit it');
  assert.equal(c.send('unfitSell',{itemIds:['reg']}).ok,false);
});

test('Unfit and sell: the exact fitted item leaves the slot and is paid for once',()=>{
  const c=fixture();c.fit('uniq');
  const options=c.view().options;assert.equal(options.uniq.unfitSell.enabled,true,options.uniq.unfitSell.reason);
  const price=options.uniq.unfitSell.priceCr;assert.ok(price>0);
  const credits=c.acct().credits;let r=c.send('unfitSell',{itemIds:['uniq']},7);
  assert.equal(r.ok,true,r.reason);assert.match(r.receipt,/Unfitted and sold/);
  assert.equal(c.acct().credits,credits+price);
  assert.deepEqual(c.acct().items.map(i=>i.id),['reg'],'the loose regular copy stays');
  assert.equal(c.acct().hardwareMounts?.marines,undefined);
  const again=c.send('unfitSell',{itemIds:['uniq']},7);assert.equal(again.duplicate,true);assert.equal(c.acct().credits,credits+price,'a repeated sequence pays nothing');
  assert.equal(c.send('unfitSell',{itemIds:['uniq']},8).ok,false,'a loose or sold item cannot be unfit-sold');
});

test('Unfit and store: custody fee charged once, item ends in Bonded Storage and the slot is empty',()=>{
  const c=fixture();c.fit('uniq');
  const credits=c.acct().credits,fee=c.view().options.uniq.unfitDeposit.feeCr;
  const r=c.send('unfitDeposit',{itemIds:['uniq']});assert.equal(r.ok,true,r.reason);
  assert.equal(c.acct().credits,credits-fee);assert.deepEqual(c.acct().bondedStorage.items.map(i=>i.id),['uniq']);
  assert.equal(c.acct().hardwareMounts?.marines,undefined);
});

test('Unfit and sell is refused, with nothing changed, where a plain unfit is refused',()=>{
  const c=fixture([hardwareInstance(grade('courierDrive'),'drv')]);
  c.acct().hardwareMounts={drive:{itemId:'drv',mount:'drive'}};
  assert.equal(c.view().options.drv.unfitSell.enabled,false,'the drive slot is never left empty');
  const before=structuredClone(c.acct());
  for(const action of ['unfitSell','unfitDeposit']){const r=c.send(action,{itemIds:['drv']});assert.equal(r.ok,false,action);assert.deepEqual(c.acct(),before,action);}
  // A full locker does not stop it: the item is sold, so it never needs the room.
  const d=fixture();d.fit('uniq');d.acct().items.push({id:'heavy',category:'outfit',massKg:99999});
  const r=d.send('unfitSell',{itemIds:['uniq']});assert.equal(r.ok,true,r.reason);
  assert.equal(d.acct().hardwareMounts?.marines,undefined);assert.ok(!d.acct().items.some(item=>item.id==='uniq'));
});

test('Test-mode items sell for 0 cr, never pay, and never stack with bought ones',()=>{
  const grade0=grade('courierDrive');
  const test1={...hardwareInstance(grade0,'t1'),purchasePriceCr:0,testModePurchase:true},test2={...hardwareInstance(grade0,'t2'),purchasePriceCr:0,testModePurchase:true},bought={...hardwareInstance(grade0,'b1'),purchasePriceCr:100};
  const c=fixture([test1,test2,bought]);
  const options=c.view().options;
  assert.equal(options.t1.sell.enabled,true,options.t1.sell.reason);assert.equal(options.t1.sell.priceCr,0);
  assert.ok(options.b1.sell.priceCr>0);
  const groups=stackGroups(c.acct().items.filter(i=>/^(t|b)\d$/.test(i.id))).map(g=>g.items.map(i=>i.id));
  assert.deepEqual(groups,[['t1','t2'],['b1']]);
  const credits=c.acct().credits;let r=c.send('sell',{itemIds:['t1','t2'],source:'ship'});
  assert.equal(r.ok,true,r.reason);assert.equal(c.acct().credits,credits);assert.ok(!c.acct().items.some(i=>i.id==='t1'||i.id==='t2'));
  assert.match(r.receipt,/for 0 cr/);
});

test('a Test-mode item fitted to the ship sells for 0 cr through Unfit and sell',()=>{
  const c=fixture();c.acct().items[0]={...c.acct().items[0],purchasePriceCr:0,testModePurchase:true};c.fit('uniq');
  assert.equal(c.view().options.uniq.unfitSell.priceCr,0);
  const credits=c.acct().credits,r=c.send('unfitSell',{itemIds:['uniq']});
  assert.equal(r.ok,true,r.reason);assert.equal(c.acct().credits,credits);assert.equal(c.acct().hardwareMounts?.marines,undefined);
});

// Owner bug 2026-11-28: "Unfit and store / sell" did nothing for a heavy Unique gun (Glasswing) because the unfit step
// demanded locker room for the gun even though it leaves in the same order. Real Aurora Starfury, real Glasswing.
for(const action of ['unfitDeposit','unfitSell'])test('Aurora Starfury with Glasswing fitted and a nearly full locker: '+action+' succeeds',()=>{
  const region=createRegion();joinRegion(region,'p','Pilot');const world=region.get('epsilon'),pilot=world.pilots.get('p');
  Object.assign(pilot,{docked:true,portId:'station',loadoutId:'aurora-standard'});
  const glass=hardwareInstance(grade('houseEmitter_u'),'glass');pilot.account.items=[glass];
  const services=testHangar(portById.get('station').services);
  assert.ok(shipShopOrder(pilot,{action:'fitItem',itemId:'glass'},services,world.systemId,world));
  const kg=itemMass(glass);
  pilot.account.items.push({id:'ballast',name:'Ballast',template:'ballast',category:'cargo',massKg:storageStatus(pilot).remainingKg-kg/2});
  assert.ok(storageStatus(pilot).remainingKg<kg,'the locker could not take the gun back');
  assert.equal(fittedPlace(pilot.account,'glass'),'active');
  const option=bondedStorageView(world,pilot).options.glass[action];assert.equal(option.enabled,true,option.reason);
  const credits=pilot.account.credits;
  const r=bondedStorageOrder(world,pilot,{action,seq:1,revision:0,itemIds:['glass']},{});
  assert.equal(r.ok,true,r.reason);
  assert.equal(fittedPlace(pilot.account,'glass'),'');assert.equal(pilot.account.hardwareMounts?.keel,undefined,'the mount is empty');
  if(action==='unfitDeposit'){assert.deepEqual(pilot.account.bondedStorage.items.map(i=>i.id),['glass']);assert.equal(pilot.account.credits,credits-1);}
  else{assert.equal(pilot.account.credits,credits+option.priceCr);assert.ok(!pilot.account.items.some(i=>i.id==='glass'));}
});

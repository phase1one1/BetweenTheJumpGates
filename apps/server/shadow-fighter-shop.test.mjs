// Shop gate for the Shadow fighter with real content (twin of vorlon-fighter-shop.test.mjs): the real region, the real Z'ha'dum
// port from attachRestrictedSystems, the real service entry point (serviceOrder), and the shared patron-fighter table.
import assert from 'node:assert/strict';
import test from 'node:test';
import {createRegion,locate,requestJump,tickRegion} from '../../packages/sim/regional.mjs';
import {addPilot} from '../../packages/sim/flight.mjs';
import {serviceOrder} from '../../packages/sim/port-services.mjs';
import {shipShopOrder} from '../../packages/sim/ship-shop.mjs';
import {describeLoadout,resolvePilotLoadout,shipSales} from '../../packages/sim/flight-content.mjs';
import {patronFighters,patronFighterPrice} from '../../packages/sim/patron-fighters.mjs';
import {vorlonFighterPrice} from '../../packages/sim/vorlon-ships.mjs';
import {shadowFighterFitId} from '../../packages/sim/shadow-fighter-ship.mjs';
import {placeAtSlot} from '../../packages/sim/gate-test-support.mjs';
import {attachRestrictedSystems} from './restricted-systems.mjs';

function docked(systemId,portId,patrons,hullId='shadow-fighter'){
  const region=createRegion();attachRestrictedSystems(region);
  const world=region.get(systemId);addPilot(world,'p','Pilot');
  const p=world.pilots.get('p');Object.assign(p,{docked:true,portId});
  p.account.credits=10000;p.account.patrons=patrons;
  let id=0;
  const buy=()=>serviceOrder(p,{id:++id,action:'buyFleetHull',hullId},world);
  const bought=()=>(p.account.parkedShips??[]).some(ship=>ship.loadoutId===shadowFighterFitId);
  return {region,world,p,buy,bought,order:(action,fields={})=>serviceOrder(p,{id:++id,action,...fields},world)};
}

test('both patron fighters cost the same 6,000 cr and each follows the shared table',()=>{
  assert.equal(patronFighterPrice,6000);assert.equal(vorlonFighterPrice,patronFighterPrice);
  assert.deepEqual(patronFighters.map(f=>f.permit),['vorlon','shadow']);
  for(const row of patronFighters){
    const sale=shipSales.find(s=>s.hullId===row.hullId);
    assert.deepEqual([sale.loadoutId,sale.price,sale.permit,sale.ports],[row.loadoutId,6000,row.permit,[row.portId]],row.hullId);
    assert.equal(describeLoadout(row.loadoutId).hullId,row.hullId);
  }
});

test('the Shadow fighter is sold at Z\'ha\'dum to a Shadow compact holder, who can board, fit and refit it',()=>{
  const c=docked('zhadum','zhadum-port',{compact:'shadow'});
  c.buy();
  assert.ok(c.bought(),c.p.account.receipt);
  assert.equal(c.p.account.credits,10000-patronFighterPrice);
  c.p.account.credits=0;c.buy();
  assert.equal(c.p.account.parkedShips.length,1,'no second fighter without the credits');
  const parked=c.p.account.parkedShips[0];
  c.order('switchHull',{shipId:parked.id});
  assert.equal(c.p.hullId,'shadow-fighter');assert.equal(c.p.loadoutId,shadowFighterFitId);
  const fit=resolvePilotLoadout(c.p);
  assert.equal(fit.hull.mounts.filter(m=>Array.isArray(m.offset)).length,3);
  assert.ok(c.p.maxShield>0&&c.p.maxHull>0,'a flyable ship');
  // Refit: unfit the issued blade spark to the locker, then fit it back.
  c.p.account.credits=1000;
  const stored=c.order('storeFactory',{mountId:'blade-port'});
  const item=c.p.account.items.find(i=>i.outfitId==='shadowSpineHead');
  assert.ok(item,'the spark went to the locker: '+stored);
  assert.ok(!resolvePilotLoadout(c.p).fit.some(m=>m.mount==='blade-port'),'hardpoint empty');
  const fitted=c.order('fitItem',{itemId:item.id,mountId:'blade-port'});
  assert.ok(resolvePilotLoadout(c.p).fit.some(m=>m.mount==='blade-port'&&m.outfit==='shadowSpineHead'),'refitted: '+fitted);
  // Launch: leave the berth and fly (the pilot stays a valid ship in the world).
  Object.assign(c.p,{docked:false,portId:null});
  for(let i=0;i<30;i++)tickRegion(c.region,1/30);
  assert.equal(locate(c.region,'p').pilots.get('p').hullId,'shadow-fighter');
});

test('not sold to a Vorlon holder, an unaligned pilot or a broken compact, even at the Z\'ha\'dum berth',()=>{
  for(const patrons of [{},{compact:'vorlon'},{haven:true}]){
    const c=docked('zhadum','zhadum-port',patrons);
    c.buy();
    assert.ok(!c.bought(),JSON.stringify(patrons));assert.equal(c.p.account.credits,10000);
    shipShopOrder(c.p,{id:99,action:'buyFleetHull',hullId:'shadow-fighter'},c.world.privatePort.services,'zhadum',c.world);
    assert.ok(!c.bought(),'shop refuses '+JSON.stringify(patrons));assert.equal(c.p.account.credits,10000);
  }
});

test('the two homeworlds each sell only their own fighter, and no other yard sells the Shadow fighter',()=>{
  const v=docked('vorlon_homeworld','vorlon_homeworld-port',{compact:'shadow'});v.buy();assert.ok(!v.bought(),'Vorlon yard, Shadow compact');
  const z=docked('zhadum','zhadum-port',{compact:'vorlon'},'vorlon-fighter');z.buy();
  assert.ok(!(z.p.account.parkedShips??[]).length,'Z\'ha\'dum does not sell the Vorlon fighter');
  for(const [systemId,portId] of [['epsilon','station'],['minbar','minbar-port'],['valens_passage','valens_passage-port']]){
    const c=docked(systemId,portId,{compact:'shadow'});c.buy();
    assert.ok(!c.bought(),portId+': '+c.p.account.receipt);assert.equal(c.p.account.credits,10000);
  }
});

test('a wingmate without the compact cannot enter Z\'ha\'dum or buy there',()=>{
  const region=createRegion();attachRestrictedSystems(region);
  const origin=region.get('sigma_957');
  addPilot(origin,'driver','Driver');addPilot(origin,'guest','Guest');
  const driver=origin.pilots.get('driver'),guest=origin.pilots.get('guest');
  driver.account.patrons={compact:'shadow'};
  const jump=p=>{const local=locate(region,p.id);placeAtSlot(local,p,p===driver?0:1);requestJump(local,p.id,{destination:'zhadum'});};
  jump(guest);assert.equal(guest.jump,undefined,'no jump for the wingmate');
  jump(driver);assert.equal(driver.gateStage.destination,'zhadum');
  for(let i=0;i<1800&&(driver.jump||driver.gateStage);i++)tickRegion(region,1/30);
  assert.equal(locate(region,'driver').systemId,'zhadum');assert.equal(locate(region,'guest').systemId,'sigma_957');
  // Were the wingmate somehow in the berth, the sale itself still refuses.
  const world=region.get('zhadum');addPilot(world,'g2','Guest');
  const g=world.pilots.get('g2');Object.assign(g,{docked:true,portId:'zhadum-port'});g.account.credits=10000;
  serviceOrder(g,{id:1,action:'buyFleetHull',hullId:'shadow-fighter'},world);
  assert.equal((g.account.parkedShips??[]).length,0);assert.equal(g.account.credits,10000);
});

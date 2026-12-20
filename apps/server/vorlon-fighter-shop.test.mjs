// Shop gate for the Vorlon fighter with real content: the real region, the real Vorlon Homeworld port from
// attachRestrictedSystems, the real service entry point (serviceOrder) and the real Babylon 5 shipyard.
import assert from 'node:assert/strict';
import test from 'node:test';
import {createRegion} from '../../packages/sim/regional.mjs';
import {addPilot} from '../../packages/sim/flight.mjs';
import {serviceOrder} from '../../packages/sim/port-services.mjs';
import {shipShopOrder} from '../../packages/sim/ship-shop.mjs';
import {vorlonFighterFitId,vorlonFighterPrice} from '../../packages/sim/vorlon-ships.mjs';
import {attachRestrictedSystems} from './restricted-systems.mjs';

function docked(systemId,portId,patrons){
  const region=createRegion();attachRestrictedSystems(region);
  const world=region.get(systemId);addPilot(world,'p','Pilot');
  const p=world.pilots.get('p');Object.assign(p,{docked:true,portId});
  p.account.credits=10000;p.account.patrons=patrons;
  let id=0;
  const buy=()=>serviceOrder(p,{id:++id,action:'buyFleetHull',hullId:'vorlon-fighter'},world);
  const bought=()=>(p.account.parkedShips??[]).some(ship=>ship.loadoutId===vorlonFighterFitId);
  return {world,p,buy,bought};
}

test('the Vorlon fighter is sold at the Vorlon Homeworld to a pilot with the Vorlon compact',()=>{
  const c=docked('vorlon_homeworld','vorlon_homeworld-port',{compact:'vorlon'});
  c.buy();
  assert.ok(c.bought(),c.p.account.receipt);
  assert.equal(c.p.account.credits,10000-vorlonFighterPrice);
  c.p.account.credits=0;c.buy();
  assert.equal(c.p.account.parkedShips.length,1,'no second fighter without the credits');
});

test('not sold without the Vorlon compact, even at the homeworld berth',()=>{
  for(const patrons of [{},{compact:'shadow'},{haven:true}]){
    const c=docked('vorlon_homeworld','vorlon_homeworld-port',patrons);
    c.buy();
    assert.ok(!c.bought(),JSON.stringify(patrons));assert.equal(c.p.account.credits,10000);
    // The yard's own check, below the homeworld access gate: the sale itself needs the compact.
    shipShopOrder(c.p,{id:99,action:'buyFleetHull',hullId:'vorlon-fighter'},c.world.privatePort.services,'vorlon_homeworld',c.world);
    assert.ok(!c.bought(),'shop refuses '+JSON.stringify(patrons));assert.equal(c.p.account.credits,10000);
  }
});

test('not sold away from the Vorlon Homeworld, even with the compact',()=>{
  for(const [systemId,portId] of [['epsilon','station'],['minbar','minbar-port'],['valens_passage','valens_passage-port']]){
    const c=docked(systemId,portId,{compact:'vorlon'});
    c.buy();
    assert.ok(!c.bought(),portId+': '+c.p.account.receipt);assert.equal(c.p.account.credits,10000);
  }
  // Z'ha'dum's berth has no shipyard at all.
  const z=docked('zhadum','zhadum-port',{compact:'shadow'});z.buy();assert.ok(!z.bought());
});

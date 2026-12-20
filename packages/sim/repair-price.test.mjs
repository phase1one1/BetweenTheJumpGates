import test from 'node:test';
import assert from 'node:assert/strict';
import {createRegion} from './regional.mjs';
import {addPilot} from './flight.mjs';
import {describePilotFit,shipSales,testShipSales} from './flight-content.mjs';
import {combatSystems} from './loadout-swap.mjs';
import {ports,serviceOrder} from './port-services.mjs';
import {FIELD_REPAIR_RATE,needsRepair,repairPrice} from './repair-price.mjs';

const rates=ports.map(p=>p.services.hangar?.repair).filter(Number.isFinite),dearest=Math.max(...rates);
const fleet=[...new Map([...shipSales,...testShipSales].map(s=>[s.hullId,s])).values()].map(sale=>{
  const fit=describePilotFit({account:{}},sale.loadoutId);
  return {sale,massKg:fit.hull.dryMassKg,ship:{...combatSystems(fit,{}),account:{}}};
});
const wreck=ship=>({...ship,hull:0,armor:0});

test('every ship: a heavier one never costs less for the same damage, and the bill is a finite whole number',()=>{
  assert.ok(fleet.length>30);
  const bills=fleet.sort((a,b)=>a.massKg-b.massKg).map(({ship})=>repairPrice(wreck(ship),dearest));
  for(const [i,bill] of bills.entries()){
    assert.ok(Number.isSafeInteger(bill)&&bill>0,fleet[i].sale.hullId);
    if(i)assert.ok(bill>=bills[i-1],fleet[i].sale.hullId+' costs less than '+fleet[i-1].sale.hullId);
  }
  assert.ok(bills.at(-1)>bills[0]*10,'a capital ship costs far more than a fighter');
});
test('rebuilding a wreck at any port costs less than buying the ship new',()=>{
  for(const {sale,ship} of fleet)if(sale.price>0)assert.ok(repairPrice(wreck(ship),dearest)<sale.price,sale.hullId);
});
test('worse damage costs more; shield or drive damage alone pays only the inspection',()=>{
  const {ship}=fleet.find(f=>f.sale.hullId==='meridian'),at=part=>repairPrice({...ship,hull:ship.maxHull*part,armor:ship.maxArmor*part},dearest);
  assert.ok(at(0)>at(.5)&&at(.5)>at(.9)&&at(.9)>at(1));
  assert.equal(repairPrice({...ship,shield:0},dearest),at(1));
  assert.equal(repairPrice({...ship,driveDamaged:true},dearest),at(1));
  assert.ok(!needsRepair(ship)&&needsRepair({...ship,driveDamaged:true})&&needsRepair({...ship,shield:0}));
});
test('a berth without a repair service has no price, and a broken fit or stat still gets a finite one',()=>{
  const {ship}=fleet[0];
  for(const rate of [undefined,0,NaN])assert.equal(repairPrice(ship,rate),undefined);
  assert.ok(Number.isSafeInteger(repairPrice({...ship,hull:NaN},dearest)));
  assert.ok(Number.isSafeInteger(repairPrice({...ship,loadoutId:'gone'},dearest)));
});
test('a patrol ship repairs in the field for more than any port',()=>assert.ok(FIELD_REPAIR_RATE>dearest));
test('the berth charges the quoted bill once and refuses a pilot who cannot pay it',()=>{
  const world=createRegion().get('epsilon');addPilot(world,'p','Pilot');
  const p=world.pilots.get('p');Object.assign(p,{docked:true,portId:'station',hull:p.maxHull/2,armor:0});
  const rate=ports.find(port=>port.id==='station').services.hangar.repair,price=repairPrice(p,rate);
  p.account.credits=price-1;
  serviceOrder(p,{id:1,action:'repair',quoteTotal:price},world);
  assert.equal(p.account.credits,price-1);assert.ok(p.hull<p.maxHull);
  p.account.credits=1000;
  serviceOrder(p,{id:2,action:'repair',quoteTotal:price},world);
  assert.equal(p.account.credits,1000-price);assert.equal(p.hull,p.maxHull);
  serviceOrder(p,{id:3,action:'repair'},world);
  assert.equal(p.account.credits,1000-price,'a sound ship is not charged');
});

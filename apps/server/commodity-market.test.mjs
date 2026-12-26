import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {rmSync} from 'node:fs';
import test from 'node:test';
import {openSortieSave,saveSeatKey} from './sortie-save.mjs';
import {createRegion,locate} from '../../packages/sim/regional.mjs';
import {createWorld,addPilot} from '../../packages/sim/flight.mjs';
import {portById,serviceOrder} from '../../packages/sim/port-services.mjs';
import {commodityRows,commodityTotal} from '../../packages/sim/commodity-market.mjs';
import {occupiedHold} from '../../packages/sim/cargo.mjs';

function dock(world,id,portId) {
  addPilot(world,id,id);
  const pilot = world.pilots.get(id);
  return Object.assign(pilot,{docked:true,portId});
}
function quote(world,portId,id) {
  return commodityRows(portId,world.marketStock?.[portId]).find(row=>row.id===id);
}
function request(world,pilot,id,commodityId,quantity,action='buyCommodity') {
  const {portId} = pilot;
  return {id,action,portId,commodityId,quantity,stock:quote(world,portId,commodityId)?.stock};
}

test('each configured market has baseline goods and local specialties have regional spreads',()=>{
  for (const port of portById.values()) {
    if (port.services.market) {
      const rows = commodityRows(port.id);
      assert.ok(rows.length >= 7);
      assert.equal(rows[0].buy,port.services.market.buy);
      assert.equal(rows[0].sell,port.services.market.sell);
    }
  }
  const source = quote({},'selari_crossing-port','selari-silks');
  const sink = quote({},'station','selari-silks');
  assert.ok(source.buy < sink.sell);
  assert.equal(quote({},'surface','selari-silks'),undefined);
});

test('market rows expose cargo hold units without legacy volume metadata',()=>{
  const row=quote({},'station','machine-spares');
  assert.ok(row.hold>0);
  assert.equal(Object.hasOwn(row,'volumeM3'),false);
});

test('shared stock bounds quotes across pilots and same-port reversal loses credits',()=>{
  const world = createWorld();
  const a = dock(world,'a','station');
  const b = dock(world,'b','station');
  a.cargoCapacity = 100;
  a.account.credits = 5000;
  const id = 'selari-silks';
  const stale = request(world,b,1,id,1);
  const bulk = request(world,a,1,id,6);
  const original = quote(world,'station',id);
  serviceOrder(a,bulk,world);
  serviceOrder(a,bulk,world);
  assert.equal(quote(world,'station',id).stock,0);
  assert.equal(a.account.commodityCargo[id],6);
  assert.equal(a.account.credits,5000-commodityTotal(original,'buy',6));
  serviceOrder(b,stale,world);
  assert.match(b.account.receipt,/changed/);
  serviceOrder(b,request(world,b,2,id,1),world);
  assert.equal(b.account.credits,120);
  serviceOrder(a,request(world,a,2,id,6,'sellCommodity'),world);
  assert.ok(a.account.credits < 5000);
  assert.equal(quote(world,'station',id).stock,6);
});

test('mission freight, ore and escrow compete with commodity lots for hold space',()=>{
  const world = createWorld();
  const pilot = dock(world,'pilot','station');
  pilot.cargoCapacity = 6;
  Object.assign(pilot.account,{credits:200,crates:1,ore:1,missionCargo:{quantity:1},tradeEscrow:{crates:1}});
  const id = 'machine-spares';
  serviceOrder(pilot,request(world,pilot,1,id,1.5),world);
  serviceOrder(pilot,request(world,pilot,2,id,-1),world);
  serviceOrder(pilot,{...request(world,pilot,3,id,1),portId:'surface'},world);
  assert.equal(pilot.account.credits,200);
  serviceOrder(pilot,request(world,pilot,4,id,1),world);
  assert.equal(occupiedHold(pilot.account),6);
  assert.equal(pilot.account.commodityCargo[id],1);
  serviceOrder(pilot,{id:5,action:'buy'},world);
  assert.equal(pilot.account.crates,1);
  serviceOrder(pilot,request(world,pilot,6,id,2,'sellCommodity'),world);
  assert.equal(pilot.account.commodityCargo[id],1);
  world.tradeRestricted = true;
  serviceOrder(pilot,request(world,pilot,7,id,1,'sellCommodity'),world);
  // A closed port answers the order and says why, but sells nothing.
  assert.equal(pilot.account.lastOrder,7);
  assert.equal(pilot.account.commodityCargo[id],1);
  assert.match(pilot.account.receipt,/suspended/);
});

test('named saves retain cargo, stock and last order across restart',()=>{
  const name = 'market-'+randomBytes(8).toString('hex');
  const key = saveSeatKey(randomBytes(32).toString('hex'));
  let region = createRegion();
  let save = openSortieSave(name);
  try {
    assert.ok(save.join(region,'pilot',key,'Market pilot','meridian-courier'));
    let world = locate(region,'pilot');
    let pilot = world.pilots.get('pilot');
    Object.assign(pilot,{docked:true,portId:'station'});
    const order = request(world,pilot,1,'preserved-food',2);
    serviceOrder(pilot,order,world);
    save.tick(region,1);
    save.close();
    region = createRegion();
    save = openSortieSave(name);
    save.restore(region);
    assert.ok(save.join(region,'returning',key,'Market pilot','meridian-courier'));
    world = locate(region,'returning');
    pilot = world.pilots.get('returning');
    serviceOrder(pilot,order,world);
    assert.equal(quote(world,'station','preserved-food').stock,52);
    assert.equal(pilot.account.commodityCargo['preserved-food'],2);
    assert.equal(pilot.account.credits,80);
  } finally {
    save.close();
    rmSync(new URL('../../.toolchain/dev-sessions/sortie-'+name+'.sqlite',import.meta.url),{force:true});
  }
});

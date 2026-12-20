import assert from 'node:assert/strict';import{test}from'node:test';
import{createRegion,joinRegion}from'./regional.mjs';
import{resolvePilotLoadout}from'./flight-content.mjs';
import{hardwareInstance,hardwareGrades}from'./hardware-inventory.mjs';
import{bondedStorageOrder}from'./bonded-storage.mjs';
import{shipShopOrder}from'./ship-shop.mjs';
import{portById}from'./port-services.mjs';

// Real Aurora Starfury with its rack mount emptied (stock missile rack stored), then a stored Unique gun installed.
function setup(){
  const region=createRegion();joinRegion(region,'p','Pilot');const world=region.get('epsilon'),pilot=world.pilots.get('p');
  Object.assign(pilot,{docked:true,portId:'station',loadoutId:'aurora-standard'});
  const services=portById.get('station').services;
  const gun=hardwareInstance(hardwareGrades().find(g=>g.id==='closeEscort_u'),'ember');
  pilot.account.items=[gun];
  const stored=shipShopOrder(pilot,{action:'storeFactory',mountId:'rack'},services,'epsilon',world);
  const fit=()=>Object.fromEntries(resolvePilotLoadout(pilot).fit.map(m=>[m.mount,m.outfit]));
  return{world,pilot,services,gun,fit,stored};
}
for(const named of [true,false])test('Aurora Starfury: a stored weapon fits the empty mount, not the fitted gun ('+(named?'mount named':'no mount named')+')',()=>{
  const c=setup();assert.equal(c.fit().rack,undefined,'rack is empty: '+JSON.stringify(c.stored));assert.equal(c.fit().keel,'pulseHead');
  const order={action:'fitItem',itemId:'ember',...(named&&{mountId:'rack'})};
  shipShopOrder(c.pilot,order,c.services,'epsilon',c.world);
  assert.match(c.fit().rack,/^closeEscort_u/,JSON.stringify(c.fit()));assert.equal(c.fit().keel,'pulseHead','fitted gun stays');
});
test('bondedStorageOrder install with no mountId also lands in the empty mount',()=>{
  const c=setup();const dep=bondedStorageOrder(c.world,c.pilot,{action:'deposit',seq:1,revision:0,itemIds:['ember']},{commit(){}});
  assert.equal(dep.ok,true,dep.reason);
  const r=bondedStorageOrder(c.world,c.pilot,{action:'install',seq:2,revision:c.pilot.account.bondedStorage.revision,itemIds:['ember']},{commit(){}});
  assert.equal(r.ok,true,r.reason);assert.match(c.fit().rack,/^closeEscort_u/);assert.equal(c.fit().keel,'pulseHead');
});

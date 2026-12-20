// Any outfitter buys any sellable outfit (spec, Nov 28 2026): every outfit has a sale price above zero at every outfitter port.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorld,addPilot} from './flight.mjs';
import {ports} from './port-services.mjs';
import {stocked} from './ship-shop.mjs';
import {hardwareGrades,hardwareInstance} from './hardware-inventory.mjs';
import {allItems} from './systems-stock.mjs';
import {gearTemplates} from './loot-items.mjs';
import {outfitResaleQuote,outfitValue,bondedStorageOrder,bondedStorageView} from './bonded-storage.mjs';

const outfitterPorts=ports.filter(port=>stocked(port.services?.hangar,'outfitter'));
function dock(port){
  const world=createWorld(port.systemId);
  addPilot(world,'p','Pilot','meridian-courier');
  const pilot=world.pilots.get('p');
  Object.assign(pilot,{docked:true,portId:port.id});
  pilot.account.credits=1000;
  return {world,pilot};
}
const lootItem=(template,rarity,id)=>({id,template,name:template,category:'weapon',rarity,tradeable:true});

test('every hardware grade and loot item sells for more than 0 cr at every outfitter port',()=>{
  assert.ok(outfitterPorts.length>0);
  const bad=[];
  for(const port of outfitterPorts){
    const {pilot}=dock(port);
    const items=[...hardwareGrades().map(grade=>hardwareInstance(grade,'g-'+grade.id)),
      ...gearTemplates.flatMap(t=>['Regular','Rare','Unique'].map(rarity=>lootItem(t.id,rarity,'l-'+t.id+rarity)))];
    for(const item of items){
      pilot.account.items=[item];
      const quote=outfitResaleQuote(pilot,item,'ship');
      if(!(quote.priceCr>0)||quote.reason)bad.push(port.id+' '+item.id+' '+JSON.stringify(quote));
    }
  }
  assert.deepEqual(bad.slice(0,10),[]);
});

test('Bedrock (Unique heavyParticle) sells at a port that does not stock heavyParticle, at the Unique value',()=>{
  const grade=hardwareGrades().find(g=>g.id==='heavyParticle_u');
  const regular=hardwareGrades().find(g=>g.id==='heavyParticle');
  assert.equal(grade.name,'Bedrock');
  const port=outfitterPorts.find(p=>!stocked(p.services.hangar,'outfitter','heavyParticle'))??outfitterPorts[0];
  const {world,pilot}=dock(port);
  const bedrock=hardwareInstance(grade,'bedrock-1');
  pilot.account.items=[bedrock];
  assert.equal(outfitValue(bedrock),outfitValue(hardwareInstance(regular,'x'))*3);
  const row=bondedStorageView(world,pilot).options['bedrock-1'].sell;
  assert.equal(row.enabled,true,row.reason);
  assert.ok(row.priceCr>0);
  const credits=pilot.account.credits;
  const result=bondedStorageOrder(world,pilot,{action:'sell',seq:1,revision:0,itemIds:['bedrock-1'],source:'ship'});
  assert.equal(result.ok,true,result.reason);
  assert.equal(pilot.account.credits,credits+row.priceCr);
  assert.equal(pilot.account.items.length,0);
});

test('catalog price wins, purchase price caps the sale, test-mode items pay nothing, bound items stay unsellable',()=>{
  const {pilot}=dock(outfitterPorts[0]);
  const priced=allItems.find(i=>i.price>0&&hardwareGrades().some(g=>g.id===i.id));
  const item=hardwareInstance(hardwareGrades().find(g=>g.id===priced.id),'priced');
  assert.equal(outfitValue(item),priced.price);
  const quote=extra=>{const copy={...item,...extra};pilot.account.items=[copy];return outfitResaleQuote(pilot,copy).priceCr;};
  assert.ok(quote({})>1);
  assert.equal(quote({purchasePriceCr:1}),1);
  assert.equal(quote({testModePurchase:true}),0);
  assert.equal(quote({questBound:true}),0);
});

// The compact panel tells the truth (review 2026-12-11): everything it lists with a price and a berth is something a holder can really buy there,
// and a Unique patron outfit is shown only as a drop. Real catalogue, real sales, real private ports, real summary, real shop predicates.
import assert from 'node:assert/strict';
import test from 'node:test';
import {createRegion} from '../../packages/sim/regional.mjs';
import {attachRestrictedSystems} from './restricted-systems.mjs';
import {permitFacts,factRows} from '../../packages/sim/compact-summary.mjs';
import {outfitAvailable,stocked} from '../../packages/sim/ship-shop.mjs';
import {eligibleSale} from '../../packages/sim/faction-duty.mjs';
import {catalogItems} from '../../packages/sim/systems-stock.mjs';
import {shipSales} from '../../packages/sim/flight-content.mjs';

const holder=(permit,portId)=>({portId,hullId:'meridian',account:{patrons:permit==='haven'?{haven:true}:{compact:permit}}});
const region=createRegion();attachRestrictedSystems(region);
const portNamed=portId=>[...['vorlon_homeworld','zhadum','outer_veil'].map(id=>region.get(id).privatePort)].find(port=>port.id===portId);

for(const permit of ['vorlon','shadow','haven']) {
  test(permit+': every row the panel shows as purchasable passes the real shop or sale check for a holder at that berth',()=>{
    const facts=permitFacts(permit,{});
    for(const item of facts.gear)for(const berth of item.ports) {
      const port=portNamed(berth.portId);assert.ok(port,'a real private port for '+berth.portId);
      const catalogued=catalogItems.find(entry=>entry.id===item.id);
      assert.ok(outfitAvailable(holder(permit,port.id),port.services.hangar,port.systemId,catalogued),item.name+' is for sale at '+port.id);
      assert.equal(item.price,catalogued.price);
    }
    for(const ship of facts.ships) {
      const port=portNamed(ship.portId);assert.ok(port,'a real private port for '+ship.portId);
      const sale=shipSales.find(entry=>entry.hullId===ship.hullId);
      assert.ok(sale&&sale.price===ship.price,'the row carries the sale price');
      assert.ok(stocked(port.services.hangar,'shipyard',ship.hullId),ship.name+' is on the shipyard shelf at '+port.id);
      assert.ok(eligibleSale(holder(permit,port.id),sale),ship.name+' is sellable to a holder at '+port.id);
      assert.equal(eligibleSale({...holder(permit,port.id),account:{patrons:{}}},sale),false,'and not to a pilot without the permit');
    }
    // Every permit sale in the content is on the panel, so a new patron ship (a Shadow fighter) needs no panel edit.
    for(const sale of shipSales.filter(entry=>entry.permit===permit))
      assert.ok(facts.ships.some(ship=>ship.hullId===sale.hullId&&ship.price===sale.price),sale.hullId+' sale is on the panel');
  });

  test(permit+': a Unique patron outfit is only ever a drop: no price, no berth, in the drops line',()=>{
    const facts=permitFacts(permit,{});
    const uniques=catalogItems.filter(item=>item.permit===permit&&item.tier==='Unique');
    assert.deepEqual(facts.uniques.sort(),uniques.map(item=>item.name).sort());
    for(const item of uniques) {
      assert.equal(facts.gear.some(entry=>entry.id===item.id),false,item.name+' is not listed as purchasable');
      for(const portId of item.ports??[]) {
        const port=portNamed(portId);
        if(port)assert.equal(outfitAvailable(holder(permit,port.id),port.services.hangar,port.systemId,item),false,'the shop refuses '+item.name);
      }
    }
    const rows=factRows(facts);
    const equipment=rows.find(row=>row.id==='gear')?.text??'';
    for(const item of uniques)assert.equal(equipment.includes(item.name),false,item.name+' is not in the equipment row');
    if(uniques.length)assert.match(rows.find(row=>row.id==='uniques').text,/can drop/);
  });

  test(permit+': a service fit says which hull it needs',()=>{
    const rows=factRows(permitFacts(permit,{}));
    assert.match(rows.find(row=>row.id==='fit').text,/needs a [A-Z]\w+ hull|fits for the [A-Z]\w+/);
  });
}

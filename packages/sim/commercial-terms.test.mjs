import test from 'node:test';
import assert from 'node:assert/strict';
import {commercialRates} from './commercial-rates.mjs';
import {commercialContext} from './commercial-terms.mjs';
import {createRegion} from './regional.mjs';
import {initializeMissionSystem} from './mission-system.mjs';
import {addPilot} from './flight.mjs';
import {portById,serviceOrder} from './port-services.mjs';
import {commodityRows,commodityTotal} from './commodity-market.mjs';
import {effectivePrices} from './war-economy.mjs';
import {DUTY_SECONDS,hireQuote,tickHires} from './hired-crew.mjs';
import {observeBerth} from './port-intel.mjs';
import {marketPlan} from './market-plan.mjs';

function setup(){
  const region=createRegion();initializeMissionSystem(region,[]);
  const world=region.get('epsilon');addPilot(world,'p','Pilot');
  const pilot=world.pilots.get('p');Object.assign(pilot,{docked:true,portId:'station'});
  Object.assign(pilot.account,{credits:10000,missionStanding:{civilian:90}});
  return {region,world,pilot};
}
test('all commercial band boundaries have the planned terms',()=>{
  for(const [points,trade,service] of [[-31,-8,-25],[-30,-8,-25],[-29,-3,-10],[-15,-3,-10],[-14,0,0],[14,0,0],[15,1,5],[39,1,5],[40,2,15],[74,2,15],[75,4,25],[89,4,25],[90,5,35]])
    assert.deepEqual(commercialRates(points),{trade,service});
});
test('authority reflects occupation while union berths remain civilian',()=>{
  const {region}=setup(),world=region.get('narn'),account={missionStanding:{narn:-30,centauri:90,civilian:15}};
  region.missionGraph.year=2260;
  assert.equal(commercialContext(account,'narn-port','narn',world).faction,'centauri');
  assert.equal(commercialContext(account,'station','epsilon',world).faction,'civilian');
});
test('every real market prevents same-berth arbitrage between pilots at any band and stock',()=>{
  const {region}=setup();
  for(const port of portById.values()){
    if(!port.services.market)continue;
    const world=region.get(port.systemId);if(!world)continue;
    for(const base of commodityRows(port.id,{},effectivePrices(world))){
      for(let stock=1;stock<=base.initialStock*2;stock++){
        const map={[base.id]:stock};
        const buyer=commodityRows(port.id,map,effectivePrices(world),undefined,{points:90}).find(r=>r.id===base.id);
        const seller=commodityRows(port.id,{[base.id]:stock-1},effectivePrices(world),undefined,{points:90}).find(r=>r.id===base.id);
        const ask=commodityTotal(buyer,'buy',1),bid=commodityTotal(seller,'sell',1);
        assert.ok(bid<=ask,`${port.id}/${base.id} stock ${stock}: ${ask}/${bid}`);
      }
    }
  }
});
test('sponsored hire is once per simulation day and renewal retains its normal rate',()=>{
  const {region,world,pilot}=setup(),a=pilot.account,hangar=portById.get('station').services.hangar;
  let terms=commercialContext(a,'station','epsilon',world),quote=hireQuote(pilot,hangar,'frontier',terms);
  assert.equal(quote.due,0);const before=a.credits;
  serviceOrder(pilot,{id:1,action:'hireHull',hullId:'frontier'},world);
  assert.equal(a.credits,before);assert.equal(a.hires[0].rate,quote.rate);
  terms=commercialContext(a,'station','epsilon',world);assert.equal(terms.sponsored,false);
  quote=hireQuote(pilot,hangar,'frontier',terms);assert.equal(quote.due,quote.rate);
  pilot.docked=false;tickHires(world,pilot,DUTY_SECONDS,()=>0);assert.equal(a.credits,before-quote.rate);
  region.missionGraph.clock=3600;assert.equal(commercialContext(a,'station','epsilon',world).sponsored,true);
  a.missionStanding.civilian=-30;assert.match(hireQuote(pilot,hangar,'frontier',commercialContext(a,'station','epsilon',world)).reason,/will not/);
});
test('stale repair and hire previews cannot charge a changed price',()=>{
  const {world,pilot}=setup(),a=pilot.account,start=a.credits;
  pilot.hull=1;pilot.armor=1;
  serviceOrder(pilot,{id:1,action:'repair',quoteTotal:1},world);
  assert.equal(a.credits,start);assert.match(a.receipt,/quote changed/i);
  serviceOrder(pilot,{id:2,action:'hireHull',hullId:'frontier',quoteDue:1,quoteRate:1},world);
  assert.equal(a.credits,start);assert.equal(a.hires?.length??0,0);assert.match(a.receipt,/quote changed/i);
});
test('berth intelligence changes when pilot standing changes',()=>{
  const {world,pilot}=setup();observeBerth(world,pilot,100);
  const before=pilot.account.portIntel.station.market.find(row=>row.id==='pressure-seals');
  pilot.account.missionStanding.civilian=-30;observeBerth(world,pilot,101);
  const after=pilot.account.portIntel.station.market.find(row=>row.id==='pressure-seals');
  assert.ok(after.ask>=before.ask);assert.ok(after.bid<=before.bid);assert.equal(pilot.account.portIntel.station.observedAt,101);
});
test('a real station-to-spur shipment settles at the displayed standing quotes',t=>{
  const {region,world,pilot}=setup(),destination=region.get(portById.get('spur').systemId);
  const rows=(w,id)=>commodityRows(id,w.marketStock?.[id],effectivePrices(w),undefined,commercialContext(pilot.account,id,w.systemId,w));
  serviceOrder(pilot,{id:1,action:'hireHull',hullId:'frontier'},world);
  const rate=pilot.account.hires[0].rate;
  pilot.account.missionStanding.civilian=0;
  const neutral=marketPlan(pilot,rows(world,'station'),rows(destination,'spur'));
  pilot.account.missionStanding.civilian=90;
  const plan=marketPlan(pilot,rows(world,'station'),rows(destination,'spur'));
  assert.ok(plan.out.items.length);const start=pilot.account.credits;
  serviceOrder(pilot,{id:2,portId:'station',action:'loadMarket',lines:plan.out.items},world);
  assert.equal(start-pilot.account.credits,plan.out.cost,pilot.account.receipt);
  pilot.portId='spur';let id=2;
  for(const item of plan.out.items){
    const row=rows(destination,'spur').find(r=>r.id===item.commodityId);
    const quoteTotal=commodityTotal(row,'sell',item.quantity),before=pilot.account.credits;
    serviceOrder(pilot,{id:++id,portId:'spur',action:'sellCommodity',commodityId:item.commodityId,quantity:item.quantity,stock:row.stock,quoteTotal},destination);
    assert.equal(pilot.account.credits-before,quoteTotal,pilot.account.receipt);
  }
  assert.equal(pilot.account.credits-start,plan.out.profit);
  t.diagnostic(`station to spur with Frontier (${rate} cr/day): neutral ${neutral.out.profit} cr, +90 ${plan.out.profit} cr gross, ${plan.out.hold} hold, ${plan.out.cost} cr cost`);
});

import assert from 'node:assert/strict';
import test from 'node:test';
import {seedSimRandom} from './sim-random.mjs';
import {createRegion} from './regional.mjs';
import {initializeMissionSystem} from './mission-system.mjs';
import {addPilot} from './flight.mjs';
import {describeLoadout} from './flight-content.mjs';
import {serviceOrder,portById} from './port-services.mjs';
import {observeBerth} from './port-intel.mjs';
import {commodityRows,commodityTotal,settleHireCargo,tickMarketRecovery} from './commodity-market.mjs';
import {occupiedHold} from './cargo.mjs';
import {aboardWing} from './market-cargo.mjs';
import {marketPlan} from './market-plan.mjs';
import {dutyRate,DUTY_SECONDS} from './hired-crew.mjs';
import {effectivePrices,warEconomyView} from './war-economy.mjs';
import {cargoValueOf} from './raider-encounters.mjs';
import {systemNavy} from './npc-engagement.mjs';

function hire(id=1,fit='caravan-hauler'){
  const ship=describeLoadout(fit);
  return {id:'h'+id,hullId:ship.hullId,name:ship.hull.name,loadoutId:fit,capacity:ship.hull.cargoCrates,
    rate:dutyRate(ship.hullId),remaining:DUTY_SECONDS,crates:0,commodityCargo:{}};
}

function setup(){
  const region=seedSimRandom(createRegion(),77);
  initializeMissionSystem(region,[]);
  const world=id=>region.get(portById.get(id).systemId);
  function pilot(id='p',hires=[hire()],fit='meridian-courier'){
    const w=world('station');
    addPilot(w,id,id,fit);
    const p=w.pilots.get(id);
    Object.assign(p,{docked:true,portId:'station'});
    Object.assign(p.account,{credits:10000,hires});
    return p;
  }
  const rows=id=>commodityRows(id,world(id).marketStock?.[id],effectivePrices(world(id)));
  function send(p,portId,fields){
    p.portId=portId;
    serviceOrder(p,{id:p.account.lastOrder+1,portId,...fields},world(portId));
  }
  function trade(p,portId,commodityId,quantity,action='buyCommodity'){
    const row=rows(portId).find(r=>r.id===commodityId);
    const quoteTotal=commodityTotal(row,action==='buyCommodity'?'buy':'sell',quantity);
    send(p,portId,{action,commodityId,quantity,stock:row.stock,quoteTotal});
  }
  return {region,world,pilot,rows,send,trade};
}

test('shared stock recovers fractionally, stops at normal and respects restrictions',()=>{
  const {world,pilot,trade,rows}=setup(),w=world('station'),p=pilot();
  const row=rows('station')[0];
  trade(p,'station',row.id,20);
  const stock=w.marketStock.station;
  w.tradeRestricted=true;
  tickMarketRecovery(w,60);
  assert.equal(stock[row.id],row.initialStock-20);
  w.tradeRestricted=false;
  for(let i=0;i<600;i++)tickMarketRecovery(w,.1);
  assert.equal(stock[row.id],row.initialStock-20+Math.floor(row.initialStock*.1));
  w.marketRecovery=JSON.parse(JSON.stringify(w.marketRecovery));
  tickMarketRecovery(w,60);
  assert.equal(stock[row.id],row.initialStock-20+Math.floor(row.initialStock*.2));
  trade(p,'station',row.id,20,'sellCommodity');
  assert.ok(stock[row.id]>row.initialStock);
  tickMarketRecovery(w,600);
  assert.equal(stock[row.id],row.initialStock);
  tickMarketRecovery(w,600);
  trade(p,'station',row.id,1);
  tickMarketRecovery(w,.1);
  assert.equal(stock[row.id],row.initialStock-1);
});

test('four separate manifests preserve mission space and count once toward raider risk',()=>{
  const {pilot,trade}=setup();
  const crew=[1,2,3,4].map(id=>hire(id,'kestrel-interceptor')),p=pilot('p',crew);
  p.account.missionCargo={quantity:3};
  const capacity=p.cargoCapacity-3+crew.reduce((n,h)=>n+h.capacity,0);
  trade(p,'station','pressure-seals',capacity);
  assert.equal(p.account.crates,p.cargoCapacity-3);
  for(const ship of crew)assert.equal(ship.crates,ship.capacity);
  assert.equal(cargoValueOf(p.account),cargoValueOf({crates:capacity}));
  trade(p,'spur','pressure-seals',capacity,'sellCommodity');
  assert.equal(aboardWing(p,'pressure-seals'),0);
  assert.equal(occupiedHold(p.account),3);
  crew[0].remaining=0;
  crew[0].release=true;
  crew[1].release=true;
  const credits=p.account.credits;
  trade(p,'station','pressure-seals',capacity-crew[0].capacity+1);
  assert.equal(p.account.credits,credits);
  trade(p,'station','pressure-seals',p.cargoCapacity);
  assert.equal(crew[0].crates,0);
  assert.equal(crew[1].crates,3,'scheduled release still serves through paid duty');
});

test('stale prices, competing pilots, duplicates and fragmented holds cannot partially commit',()=>{
  const {pilot,rows,trade,send,world}=setup(),p=pilot(),q=pilot('q');
  const order={action:'loadMarket',lines:marketPlan(p,rows('station'),rows('spur')).out.items};
  assert.ok(order.lines.length>1);
  const before=p.account.credits;
  const w=world('station');
  w.missionPrices={[order.lines.at(-1).commodityId]:2};
  send(p,'station',order);
  assert.equal(p.account.credits,before);
  w.missionPrices={};
  send(p,'station',{...order,lines:[order.lines[0],order.lines[0]]});
  assert.equal(p.account.credits,before);
  trade(q,'station',order.lines.at(-1).commodityId,1);
  send(p,'station',order);
  assert.equal(p.account.credits,before);
  assert.equal(occupiedHold(p.account),0);
  p.account.missionCargo={quantity:p.cargoCapacity-1};
  p.account.hires[0].crates=p.account.hires[0].capacity-1;
  trade(p,'station','machine-spares',1);
  assert.equal(p.account.credits,before);
});

test('release uses the live local bid once, including in flight, with no profitable buyback or overflow',()=>{
  const {pilot,trade,rows,world}=setup(),p=pilot(),[ship]=p.account.hires;
  p.account.missionCargo={quantity:p.cargoCapacity};
  const before=p.account.credits;
  trade(p,'station','pressure-seals',20);
  const w=world('station');
  w.missionPrices={'pressure-seals':2};
  settleHireCargo(w,p,ship);
  assert.ok(p.account.credits<=before);
  assert.equal(settleHireCargo(w,p,ship),0);
  w.missionPrices={};
  trade(p,'station','pressure-seals',20);
  const destination=world('spur'),row=rows('spur')[0];
  Object.assign(p,{docked:false,portId:null});
  const cash=p.account.credits;
  const paid=settleHireCargo(destination,p,ship);
  assert.equal(paid,commodityTotal(row,'sell',20));
  assert.equal(p.account.credits,cash+paid);
  assert.equal(rows('spur')[0].stock,row.stock+20);
  assert.equal(ship.crates,0);
  p.docked=true;
  trade(p,'station','pressure-seals',8);
  destination.marketStock.spur[row.id]=2*row.initialStock;
  p.portId='spur';
  const excess=settleHireCargo(destination,p,ship);
  assert.ok(excess>0 && excess<paid);
  assert.equal(rows('spur')[0].stock,2*row.initialStock);
});

test('observed prices include story and war changes, and relief requires imports with a shared cap',()=>{
  const {pilot,trade,region,world,rows}=setup();
  const p=pilot(),q=pilot('q'),w=world('narn-port');
  region.missionGraph.year=2259;
  const navy=systemNavy(w);
  assert.ok(navy);
  const goods=warEconomyView(region.missionGraph,w.systemId).shortage;
  assert.equal(goods.length,4);
  p.portId='narn-port';
  observeBerth(w,p,1000);
  const intel=()=>p.account.portIntel['narn-port'];
  const initial=intel();
  assert.equal(initial.market.find(r=>r.id===goods[0].id).buy,rows(p.portId).find(r=>r.id===goods[0].id).buy);
  w.missionPrices={[goods[0].id]:.6};
  observeBerth(w,p,1100);
  assert.notEqual(intel(),initial);
  assert.ok(intel().market.find(r=>r.id===goods[0].id).buy<initial.market.find(r=>r.id===goods[0].id).buy);
  const id=goods[0].id;
  trade(p,'narn-port',id,6);
  trade(p,'narn-port',id,6,'sellCommodity');
  assert.equal(p.account.missionStanding?.[navy]??0,0);
  for(const {id} of goods){
    trade(p,'station',id,7);
    trade(p,'narn-port',id,1,'sellCommodity');
    trade(p,'narn-port',id,6,'sellCommodity');
  }
  assert.equal(p.account.missionStanding[navy],3);
  trade(q,'station',id,6);
  trade(q,'narn-port',id,6,'sellCommodity');
  assert.equal(q.account.missionStanding?.[navy]??0,0);
});

test('seeded bulk and regular loads at Vega and Copper execute as quoted for 20 shared-market runs',()=>{
  for(const [a,b] of [['station','spur'],['surface','copper_exchange-port']])for(const regular of [false,true]){
    const {pilot,world,send,rows,trade}=setup();
    const p=pilot(),q=pilot('q',[]);
    const profits=[];
    for(let run=0;run<20;run++){
      const before=p.account.credits;
      const plan=marketPlan(p,rows(a),rows(b),regular,a==='station'?2:1);
      if(!run){
        assert.ok(plan.net>marketPlan(q,rows(a),rows(b),regular).profit);
        assert.ok(plan.net<plan.profit);
      }
      for(const [from,to,leg] of [[a,b,plan.out],[b,a,plan.back]]){
        if(!leg.items.length)continue;
        send(p,from,{action:'loadMarket',lines:leg.items});
        for(const item of leg.items)trade(p,to,item.commodityId,item.quantity,'sellCommodity');
        assert.equal(occupiedHold(p.account)+occupiedHold(p.account.hires[0]),0);
      }
      assert.equal(p.account.credits-before,plan.profit);
      profits.push(plan.profit);
      for(const port of [a,b])tickMarketRecovery(world(port),120);
    }
    assert.ok(profits.every(n=>n>0));
    if(regular)assert.ok(profits.at(-1)>profits[0]/2);
    if(process.env.B5_MARKET_BENCH)console.log(b,regular?'regular':'bulk',profits.slice(0,5),profits.at(-1));
  }
});

test('the planner and its load order both skip crews signed off for release',()=>{
  const {pilot,rows,send}=setup(),p=pilot('p',[hire(1),hire(2)]);
  const [leaving,continuing]=p.account.hires;
  leaving.release=true;
  const plan=marketPlan(p,rows('station'),rows('spur'),false,2);
  assert.equal(plan.hire,6*continuing.rate);
  send(p,'station',{action:'loadMarket',lines:plan.out.items});
  assert.equal(occupiedHold(leaving),0);
  assert.ok(occupiedHold(continuing)>0);
});

test('planned payroll reserves renewals for both legs without charging the first day twice',()=>{
  const {pilot,rows}=setup(),p=pilot(),rate=p.account.hires[0].rate;
  p.account.credits=410;
  const route=hops=>marketPlan(p,rows('station'),rows('spur'),false,hops);
  const plan=route(2);
  assert.equal(plan.hire,6*rate);
  assert.equal(plan.prepaid,rate);
  assert.equal(plan.net,plan.profit-plan.hire);
  assert.ok(plan.out.cost+2*rate<=p.account.credits);
  assert.equal(route(0).hire,2*rate);
  p.account.hires[0].remaining=0;
  assert.equal(route(2).prepaid,0);
  assert.ok(route(2).out.cost+3*rate<=p.account.credits);
});

test('recommended cargo stays within cash after a hire and omits legacy observations',()=>{
  const {pilot,rows}=setup(),p=pilot(),q=pilot('q',[]);
  p.account.credits=400;
  q.account.credits=500;
  const plan=marketPlan(p,rows('station'),rows('spur'),false,2);
  assert.ok(plan.capital<=p.account.credits && plan.out.cashLimited);
  assert.ok(plan.net<marketPlan(q,rows('station'),rows('spur')).profit);
  assert.equal(marketPlan(p,rows('station'),[{id:'pressure-seals',bid:60,ask:66,stock:10}]).profit,0);
});

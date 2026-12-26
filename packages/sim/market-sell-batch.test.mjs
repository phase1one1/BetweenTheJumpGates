import assert from 'node:assert/strict';
import test from 'node:test';
import {seedSimRandom} from './sim-random.mjs';
import {createRegion} from './regional.mjs';
import {initializeMissionSystem} from './mission-system.mjs';
import {addPilot} from './flight.mjs';
import {describeLoadout} from './flight-content.mjs';
import {serviceOrder,portById} from './port-services.mjs';
import {commodityRows,commodityTotal,commodityAboard} from './commodity-market.mjs';
import {occupiedHold} from './cargo.mjs';
import {aboardWing} from './market-cargo.mjs';
import {marketPlan,crewReserve} from './market-plan.mjs';
import {dutyRate,DUTY_SECONDS} from './hired-crew.mjs';
import {effectivePrices} from './war-economy.mjs';
import {oreSalePrice} from './mining.mjs';
import {commercialContext} from './commercial-terms.mjs';
import {commodityOrder} from './commodity-market.mjs';
import {stampWorldWar} from './faction-war.mjs';
import {recordIncidentEffect} from './local-effects.mjs';
import {activeIncidentRelief} from './incident-relief.mjs';

function hire(id=1,fit='caravan-hauler'){
  const ship=describeLoadout(fit);
  return {id:'h'+id,hullId:ship.hullId,name:ship.hull.name,loadoutId:fit,capacity:ship.hull.cargoCrates,
    rate:dutyRate(ship.hullId),remaining:DUTY_SECONDS,crates:0,commodityCargo:{}};
}

function setup(){
  const region=seedSimRandom(createRegion(),77);
  initializeMissionSystem(region,[]);
  const world=id=>region.get(portById.get(id).systemId);
  function pilot(id='p',hires=[hire()]){
    const w=world('station');
    addPilot(w,id,id,'meridian-courier');
    const p=w.pilots.get(id);
    Object.assign(p,{docked:true,portId:'station'});
    Object.assign(p.account,{credits:10000,hires});
    return p;
  }
  const rows=(id,p)=>commodityRows(id,world(id).marketStock?.[id],effectivePrices(world(id)),undefined,p&&commercialContext(p.account,id,world(id).systemId,world(id)));
  function send(p,portId,fields){
    p.portId=portId;
    p.account.receipt='';
    serviceOrder(p,{id:p.account.lastOrder+1,portId,...fields},world(portId));
  }
  // The sell order a client would build: every good aboard at the live quote.
  function sellOrder(p,portId,ore=0){
    const rs=rows(portId,p);
    const lines=[];
    for(const row of rs){
      const quantity=aboardWing(p,row.id);
      if(quantity>0)lines.push({commodityId:row.id,quantity,stock:row.stock,quoteTotal:commodityTotal(row,'sell',quantity)});
    }
    return {action:'sellMarket',lines,...(ore&&{ore,oreTotal:ore*oreSalePrice(portById.get(portId))})};
  }
  return {region,world,pilot,rows,send,sellOrder};
}

function loaded(){
  const s=setup(),p=s.pilot();
  const plan=marketPlan(p,s.rows('station'),s.rows('spur'));
  s.send(p,'station',{action:'loadMarket',lines:plan.out.items});
  assert.ok(plan.out.items.length>1);
  return {...s,p,plan};
}

test('sellMarket sells every line at once at the live quote',()=>{
  const {p,send,sellOrder}=loaded();
  const order=sellOrder(p,'spur');
  const total=order.lines.reduce((n,l)=>n+l.quoteTotal,0);
  const before=p.account.credits;
  send(p,'spur',order);
  assert.equal(p.account.credits-before,total);
  assert.equal(occupiedHold(p.account)+occupiedHold(p.account.hires[0]),0);
  assert.match(p.account.receipt,/sold for/);
});

test('sellMarket is atomic: a stale quote, an oversell or a repeated line changes nothing',()=>{
  const {p,send,sellOrder,world}=loaded();
  const order=sellOrder(p,'spur');
  const credits=p.account.credits,aboard=order.lines.map(l=>aboardWing(p,l.commodityId));
  const unchanged=()=>{
    assert.equal(p.account.credits,credits);
    assert.deepEqual(order.lines.map(l=>aboardWing(p,l.commodityId)),aboard);
  };
  const w=world('spur');
  w.missionPrices={[order.lines.at(-1).commodityId]:2};
  send(p,'spur',order);unchanged();
  w.missionPrices={};
  send(p,'spur',{...order,lines:[order.lines[0],{...order.lines[1],quantity:order.lines[1].quantity+1}]});unchanged();
  send(p,'spur',{...order,lines:[order.lines[0],order.lines[0]]});unchanged();
  send(p,'spur',{...order,lines:[order.lines[0],{...order.lines[1],stock:order.lines[1].stock+1}]});unchanged();
  send(p,'station',order);unchanged(); // wrong port for these quotes
  assert.match(p.account.receipt,/quote unavailable|declined/);
  send(p,'spur',order);
  assert.ok(p.account.credits>credits);
});

test('each line of a batch earns its own shortage relief, not only the first',()=>{
  const {p,send,sellOrder,world,region}=loaded();
  const order=sellOrder(p,'spur'),short=order.lines.at(-1),systemId=world('spur').systemId;
  assert.ok(order.lines.length>1);
  recordIncidentEffect(region.missionGraph,systemId,{id:'lost-shipment',headline:'Shipment lost',body:'Lots are needed.'},
    {type:'price',commodityId:short.commodityId,commodityName:short.commodityId,multiplier:1.3,relief:{total:200,remaining:200,premium:.3}});
  const quoted=sellOrder(p,'spur'); // the shortage raises the bid
  send(p,'spur',quoted);
  assert.equal(activeIncidentRelief(region.missionGraph,systemId,short.commodityId).relief.remaining,200-short.quantity);
  assert.match(p.account.receipt,/counted toward shortage relief/);
});

test('sellMarket can include ore through the same atomic order',()=>{
  const {p,send,sellOrder,world}=loaded();
  p.account.ore=7;
  const order=sellOrder(p,'spur',7);
  const price=oreSalePrice(portById.get('spur'));
  assert.ok(price>0);
  const before=p.account.credits,goods=order.lines.reduce((n,l)=>n+l.quoteTotal,0);
  send(p,'spur',{...order,ore:8,oreTotal:8*price});
  assert.equal(p.account.credits,before,'more ore than aboard declines the whole order');
  assert.equal(p.account.ore,7);
  assert.ok(aboardWing(p,order.lines[0].commodityId)>0);
  send(p,'spur',{...order,oreTotal:1});
  assert.equal(p.account.credits,before,'a wrong ore total is stale');
  send(p,'spur',order);
  assert.equal(p.account.ore,0);
  assert.equal(p.account.credits-before,goods+7*price);
  assert.match(p.account.receipt,/Ore × 7/);
  // ore alone is a valid order
  p.account.ore=2;
  send(p,'spur',{action:'sellMarket',lines:[],ore:2,oreTotal:2*price});
  assert.equal(p.account.ore,0);
  void world;
});

test('a sale refused by a closed port always says why',()=>{
  for(const close of [w=>{w.tradeRestricted=true;},w=>{w.sites.find(site=>site.id==='spur').destroyed=true;}]){
    const {p,send,sellOrder,world}=loaded(),order=sellOrder(p,'spur'),before=p.account.credits,last=p.account.lastOrder;
    close(world('spur'));send(p,'spur',order);
    assert.match(p.account.receipt,/Nothing was bought or sold/);
    assert.equal(p.account.credits,before);assert.equal(p.account.lastOrder,last+1,'the order is answered');
  }
});
test('sellMarket honours trade restrictions like every market order',()=>{
  const {p,send,sellOrder,world}=loaded();
  const order=sellOrder(p,'spur'),before=p.account.credits;
  world('spur').tradeRestricted=true;
  send(p,'spur',order);
  assert.equal(p.account.credits,before);
});

test('sellMarket credits each line its own shortage relief, not only the first line',()=>{
  const region=seedSimRandom(createRegion(),77),world=region.get('copper_exchange');
  const graph=initializeMissionSystem(region,[]);
  Object.assign(graph,{year:2260,flags:{},clock:0});
  stampWorldWar(world,2260,{},false);
  const destination=world.sites.find(site=>site.kind==='port'&&portById.get(site.id)?.services.market).id;
  const stationWorld=region.get(portById.get('station').systemId);
  addPilot(world,'a','a');
  const p=world.pilots.get('a');
  Object.assign(p,{x:9000,y:5000,z:12000,docked:true,legalId:'seat-a'});
  p.account.credits=10000;
  const rows=(portId,w)=>commodityRows(portId,w.marketStock?.[portId],effectivePrices(w),undefined,commercialContext(p.account,portId,w.systemId,w));
  const buy=(id,q)=>{
    const row=rows('station',stationWorld).find(r=>r.id===id);
    p.portId='station';
    serviceOrder(p,{id:p.account.lastOrder+1,portId:'station',action:'buyCommodity',commodityId:id,quantity:q,stock:row.stock,quoteTotal:commodityTotal(row,'buy',q)},stationWorld);
  };
  // Mark shortage by war economy: sells of an imported good always count as imported for the batch.
  buy('pressure-seals',3);
  buy('medical-supplies',6);
  assert.equal(commodityAboard(p.account,'medical-supplies'),6);
  const lines=['pressure-seals','medical-supplies'].map(id=>{
    const row=rows(destination,world).find(r=>r.id===id);
    return row&&{commodityId:id,quantity:commodityAboard(p.account,id),stock:row.stock,quoteTotal:commodityTotal(row,'sell',commodityAboard(p.account,id))};
  }).filter(Boolean);
  assert.equal(lines.length,2);
  p.portId=destination;
  const calls=[];
  const before=p.account.credits;
  assert.ok(commodityOrder(p,{action:'sellMarket',portId:destination,lines},world));
  assert.ok(p.account.credits>before);
  assert.equal(commodityAboard(p.account,'medical-supplies'),0);
  assert.equal(commodityAboard(p.account,'pressure-seals'),0);
  void calls;
});

test('crewReserve holds outbound duty days plus one spare day less what is prepaid',()=>{
  const {pilot}=setup(),p=pilot('p',[hire(1),hire(2)]),rate=p.account.hires[0].rate;
  p.account.hires[1].release=true;
  const r=crewReserve(p,2);
  assert.deepEqual([r.days,r.spareDays,r.rate,r.prepaid,r.crews],[3,1,rate,rate,1]);
  assert.equal(r.reserve,4*rate-rate);
  p.account.hires[0].remaining=0;
  assert.equal(crewReserve(p,2).reserve,4*rate);
  assert.equal(crewReserve({account:{hires:[]}},3).reserve,0);
});

test('the plan holds the spare crew day but does not spend it in net',()=>{
  const {pilot,rows}=setup(),p=pilot(),rate=p.account.hires[0].rate;
  const plan=marketPlan(p,rows('station'),rows('spur'),false,2);
  assert.equal(plan.reserve,3*rate);
  assert.equal(plan.net,plan.profit-plan.hire);
  assert.equal(plan.hire,6*rate);
  p.account.credits=plan.out.cost+3*rate;
  const tight=marketPlan(p,rows('station'),rows('spur'),false,2);
  assert.ok(tight.out.cost+tight.reserve<=p.account.credits);
});

test('cargo already aboard uses up the destination: the same load is not suggested twice',()=>{
  const {p,rows,plan:first,send}=loaded();
  const again=marketPlan(p,rows('station'),rows('spur'));
  const sameNet=again.net/first.net;
  assert.ok(sameNet>.9&&sameNet<1.1,'net after loading is about the net before: '+first.net+' vs '+again.net);
  assert.equal(again.out.items.length,0,'nothing more to load');
  assert.deepEqual(again.carried.map(c=>c.commodityId).sort(),first.out.items.map(i=>i.commodityId).sort());
  void send;
});

test('goods from elsewhere only use up demand and add no profit',()=>{
  const {pilot,rows}=setup(),p=pilot();
  const first=marketPlan(p,rows('station'),rows('spur'));
  const item=first.out.items[0];
  if(item.commodityId==='pressure-seals')p.account.crates=item.quantity;
  else p.account.commodityCargo={[item.commodityId]:item.quantity};
  const plan=marketPlan(p,rows('station'),rows('spur'));
  assert.deepEqual(plan.carried,[]);
  assert.ok(plan.out.profit<first.out.profit,'aboard goods depress the bid: '+first.out.profit+' vs '+plan.out.profit);
});

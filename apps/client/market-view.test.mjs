// The Trading post's pure logic against real ports, goods and crews.
import assert from 'node:assert/strict';
import test from 'node:test';
import {seedSimRandom} from '../../packages/sim/sim-random.mjs';
import {createRegion} from '../../packages/sim/regional.mjs';
import {initializeMissionSystem} from '../../packages/sim/mission-system.mjs';
import {addPilot} from '../../packages/sim/flight.mjs';
import {describeLoadout} from '../../packages/sim/flight-content.mjs';
import {serviceOrder,portById} from '../../packages/sim/port-services.mjs';
import {commodityRows,commodityTotal} from '../../packages/sim/commodity-market.mjs';
import {effectivePrices} from '../../packages/sim/war-economy.mjs';
import {dutyRate,DUTY_SECONDS} from '../../packages/sim/hired-crew.mjs';
import {marketPlan} from '../../packages/sim/market-plan.mjs';
import {publicStorageAccount} from '../../packages/sim/bonded-storage-state.mjs';
import {cargoRows,chooseDestination,holdSummary,loadRows,neededGoods,loadTotals,parseQuantity,rankDestinations,reserveFor,sellEverything,sellRow,spendNote,topCards} from './market-view.mjs';
import {marketPlanner} from './market-planner.js';

function setup(){
  const region=seedSimRandom(createRegion(),77);
  initializeMissionSystem(region,[]);
  const world=id=>region.get(portById.get(id).systemId);
  const ship=describeLoadout('caravan-hauler');
  const hire=i=>({id:'h'+i,hullId:ship.hullId,name:ship.hull.name,loadoutId:'caravan-hauler',capacity:ship.hull.cargoCrates,rate:dutyRate(ship.hullId),remaining:DUTY_SECONDS,crates:0,commodityCargo:{}});
  const w=world('station');
  addPilot(w,'p','p','meridian-courier');
  const pilot=w.pilots.get('p');
  Object.assign(pilot,{docked:true,portId:'station'});
  Object.assign(pilot.account,{credits:10000,hires:[hire(1),hire(2)]});
  const rows=id=>commodityRows(id,world(id).marketStock?.[id],effectivePrices(world(id)));
  const send=(portId,fields)=>{pilot.portId=portId;serviceOrder(pilot,{id:pilot.account.lastOrder+1,portId,...fields},world(portId));};
  const record=portId=>({portId,systemId:portById.get(portId).systemId,name:portById.get(portId).name,observedAt:Date.now(),market:rows(portId)});
  const intel={records:[record('spur')],recordedLinks:[],stance:{},recordVersion:1};
  const routes=[{destination:portById.get('spur').systemId}];
  return {pilot,rows,send,intel,routes,port:portById.get('station'),world};
}

test('parseQuantity keeps digits only',()=>{
  assert.deepEqual(['12','1,2','','abc','0','-3',undefined].map(parseQuantity),[12,12,0,0,0,3,0]);
});

test('Sell everything covers every accepted good and the ore, but not what was bought here',()=>{
  const {pilot,rows,send,port,intel,routes}=setup();
  const memo={};
  const ranked=rankDestinations({pilot,rows:rows('station'),port,intel,routes,memo});
  assert.equal(ranked.length,1);
  const plan=ranked[0].plan;
  send('station',{action:'loadMarket',lines:plan.out.items});
  // Everything aboard was bought at this port: nothing for Sell everything.
  assert.equal(sellEverything(pilot,rows('station'),port),undefined);
  const entries=cargoRows(pilot,rows('station'),'station');
  assert.ok(entries.length>1&&entries.every(e=>e.here===e.aboard&&e.elsewhere===0));
  assert.equal(sellRow(entries[0],undefined).quantity,Math.min(entries[0].accepted,entries[0].aboard),'its own Sell button still defaults to everything');
  // Carry goods in from elsewhere and some ore: those are sold, the fresh load is not.
  pilot.account.commodityCargo={...pilot.account.commodityCargo,'drive-coolant':3};
  pilot.account.ore=4;
  const all=sellEverything(pilot,rows('station'),port);
  const sold=new Set(all.order.lines.map(l=>l.commodityId));
  assert.ok(sold.has('drive-coolant'));
  for(const item of plan.out.items)if(item.commodityId!=='drive-coolant')assert.ok(!sold.has(item.commodityId),item.commodityId);
  assert.equal(all.order.ore,4);
  assert.equal(all.total,all.order.lines.reduce((n,l)=>n+l.quoteTotal,0)+all.order.oreTotal);
  // The order the button sends is accepted by the real server code.
  const credits=pilot.account.credits;
  send('station',all.order);
  assert.equal(pilot.account.credits-credits,all.total);
  assert.equal(pilot.account.ore,0);
});

test('a typed sell quantity wins over the default and over-selling has no price',()=>{
  const {pilot,rows}=setup();
  pilot.account.crates=5;
  const [entry]=cargoRows(pilot,rows('station'),'station');
  assert.equal(entry.aboard,5);
  assert.equal(sellRow(entry,undefined).quantity,entry.accepted>=5?5:entry.accepted);
  assert.equal(sellRow(entry,'2').total,commodityTotal(entry.row,'sell',2));
  assert.equal(sellRow(entry,'6').total,null);
  assert.equal(sellRow(entry,'0').total,null);
});

test('the chosen port follows the best profit until the player pins one',()=>{
  const {pilot,rows,port,intel,routes}=setup();
  const spur=intel.records[0];
  const other={...spur,portId:'other-port',name:'Other',market:spur.market.map(r=>({...r,sell:Math.max(1,r.sell-4)}))};
  const two={...intel,records:[spur,other],recordVersion:2};
  const ranked=rankDestinations({pilot,rows:rows('station'),port,intel:two,routes:[{destination:spur.systemId}],memo:{}});
  const selection={};
  assert.equal(chooseDestination(selection,ranked).record.portId,ranked[0].record.portId);
  assert.equal(selection.pinned,false);
  selection.destination=ranked.at(-1).record.portId;selection.pinned=true;
  assert.equal(chooseDestination(selection,ranked),ranked.at(-1));
  selection.destination='gone';
  assert.equal(chooseDestination(selection,ranked),ranked[0],'a pinned port that is no longer known falls back to the best');
  assert.ok(topCards(ranked,ranked.at(-1)).includes(ranked.at(-1)));
  assert.equal(topCards(ranked,ranked[0]).length,Math.min(3,ranked.length));
});

test('crew pay is reserved for the route, or one jump when no destination is known',()=>{
  const {pilot,rows,port,intel,routes}=setup();
  const [best]=rankDestinations({pilot,rows:rows('station'),port,intel,routes,memo:{}});
  const rate=pilot.account.hires[0].rate*2;
  const known=reserveFor(pilot,best);
  assert.equal(known.reserve,(1+best.hops+1)*rate-known.prepaid);
  const none=reserveFor(pilot,undefined);
  assert.equal(none.days,2);
  assert.equal(none.reserve,3*rate-none.prepaid);
  assert.equal(reserveFor({account:{hires:[]}},undefined).reserve,0);
});

test('the load table defaults to the plan, keeps typed quantities and folds goods that lose money',()=>{
  const {pilot,rows,port,intel,routes}=setup();
  const live=rows('station');
  const [best]=rankDestinations({pilot,rows:live,port,intel,routes,memo:{}});
  const {pays,loses}=loadRows({pilot,rows:live,chosen:best,typed:new Map()});
  assert.ok(pays.length&&loses.length);
  const planned=new Map(best.plan.out.items.map(i=>[i.commodityId,i.quantity]));
  for(const e of pays)assert.equal(e.quantity,planned.get(e.row.id)??0);
  for(const e of loses)assert.ok(e.unitGain===null||e.unitGain<=0);
  const id=pays[0].row.id;
  const typed=loadRows({pilot,rows:live,chosen:best,typed:new Map([[id,'3']])});
  assert.equal(typed.pays.find(e=>e.row.id===id).quantity,3);
  assert.equal(typed.pays.find(e=>e.row.id===id).cost,commodityTotal(live.find(r=>r.id===id),'buy',3));
  // No destination: a plain list of everything to buy from.
  const plain=loadRows({pilot,rows:live,chosen:undefined,typed:new Map([[id,'2']])});
  assert.equal(plain.loses.length,0);
  assert.equal(plain.pays.length,live.length);
  assert.equal(plain.pays.find(e=>e.row.id===id).quantity,2);
});

test('buying the whole plan: the totals, the warnings and the order the server accepts',()=>{
  const {pilot,rows,port,intel,routes,send}=setup();
  const live=rows('station');
  const [best]=rankDestinations({pilot,rows:live,port,intel,routes,memo:{}});
  const reserve=reserveFor(pilot,best).reserve;
  const entries=()=>[...Object.values(loadRows({pilot,rows:live,chosen:best,typed:new Map()})).flat()];
  const totals=loadTotals({pilot,entries:entries(),reserve});
  assert.equal(totals.cost,best.plan.out.cost);
  assert.equal(totals.status,'ok');
  assert.equal(totals.left-totals.spare,reserve);
  pilot.account.credits=totals.cost+reserve-1;
  assert.equal(loadTotals({pilot,entries:entries(),reserve}).status,'reserve');
  pilot.account.credits=totals.cost-1;
  assert.equal(loadTotals({pilot,entries:entries(),reserve}).status,'short');
  pilot.account.credits=10000;
  pilot.account.missionCargo={quantity:pilot.cargoCapacity};
  for(const h of pilot.account.hires)h.crates=h.capacity;
  assert.equal(loadTotals({pilot,entries:entries(),reserve}).status,'nofit');
  pilot.account.missionCargo={quantity:0};
  for(const h of pilot.account.hires)h.crates=0;
  assert.equal(loadTotals({pilot,entries:[],reserve}).status,'none');
  const credits=pilot.account.credits;
  send('station',loadTotals({pilot,entries:entries(),reserve}).order);
  assert.equal(credits-pilot.account.credits,totals.cost);
  const hold=holdSummary(pilot);
  assert.ok(hold.used>0&&hold.total>hold.used);
});

test('after buying the plan, the same port shows about the same net and suggests no more',()=>{
  const {pilot,rows,port,intel,routes,send}=setup();
  const [before]=rankDestinations({pilot,rows:rows('station'),port,intel,routes,memo:{}});
  send('station',{action:'loadMarket',lines:before.plan.out.items});
  const [after]=rankDestinations({pilot,rows:rows('station'),port,intel,routes,memo:{}});
  assert.ok(after.plan.net>before.plan.net*.9&&after.plan.net<before.plan.net*1.1,before.plan.net+' vs '+after.plan.net);
  assert.equal(after.plan.out.items.length,0);
  assert.equal(marketPlan(pilot,rows('station'),intel.records[0].market).out.cost,0);
});

test('a container purchase warns when it dips into held crew pay',()=>{
  assert.deepEqual(spendNote(5000,1800,120),{left:3200,dip:0,affordable:true,covered:true});
  assert.equal(spendNote(1850,1800,120).dip,70);
  assert.equal(spendNote(1000,1800,120).affordable,false);
});

test('the snapshot the client sees still tells goods bought here from goods brought in',()=>{
  const {pilot,rows,port,intel,routes,send}=setup();
  const [plan]=rankDestinations({pilot,rows:rows('station'),port,intel,routes,memo:{}});
  send('station',{action:'loadMarket',lines:plan.plan.out.items});
  pilot.account.commodityCargo={...pilot.account.commodityCargo,'drive-coolant':3};
  const seen={...pilot,account:publicStorageAccount(pilot.account)};
  assert.equal(seen.account.marketOrigin,undefined,'the private record stays private');
  assert.deepEqual(sellEverything(seen,rows('station'),port),sellEverything(pilot,rows('station'),port));
  const [after]=rankDestinations({pilot:seen,rows:rows('station'),port,intel,routes,memo:{}});
  const [truth]=rankDestinations({pilot,rows:rows('station'),port,intel,routes,memo:{}});
  assert.equal(after.plan.net,truth.plan.net);
  assert.ok(after.plan.carried.length>0);
});

test('the price shown is what the next lot costs, also when the port is overstocked',()=>{
  const row=commodityRows('station',{'machine-spares':80}).find(r=>r.id==='machine-spares');
  const pilot={portId:'station',cargoCapacity:9,account:{credits:5000,crates:0,commodityCargo:{}}};
  const [entry]=loadRows({pilot,rows:[row],typed:new Map([['machine-spares','1']])}).pays;
  assert.ok(entry.buyOne<row.buy);
  assert.equal(entry.buyOne,entry.cost);
});

// Just enough of the DOM for the load panel to build itself.
const node=tag=>({tag,children:[],dataset:{},textContent:'',value:'',
  append(...items){this.children.push(...items);},replaceChildren(...items){this.children=items;},setAttribute(){}});
const texts=n=>typeof n==='string'?[n]:[n.textContent,...n.children.flatMap(texts)];

test('a destination with no room for even one unit says so and the load panel still builds',t=>{
  const {pilot,rows,port,intel,routes}=setup();
  const live=rows('station');
  const [best]=rankDestinations({pilot,rows:live,port,intel,routes,memo:{}});
  const full={...best,record:{...best.record,market:best.record.market.map(r=>({...r,stock:2*r.initialStock}))}};
  const {pays,loses}=loadRows({pilot,rows:live,chosen:full,typed:new Map()});
  assert.ok([...pays,...loses].some(e=>e.there&&e.sellOne===null));
  const before=globalThis.document;
  globalThis.document={createElement:node};
  t.after(()=>{globalThis.document=before;});
  const panel=node('div');
  marketPlanner(panel,{port,pilot,send(){},rows:live,selection:{buyQty:new Map()},ranked:[full],chosen:full,reserve:reserveFor(pilot,full),redraw(){}});
  assert.ok(texts(panel).includes('No room'));
});

test('goods a running mission asks for stand first, even when they lose money, and only once',()=>{
  const {pilot,rows,port,intel,routes}=setup(),live=rows('station'),[best]=rankDestinations({pilot,rows:live,port,intel,routes,memo:{}});
  const plain=loadRows({pilot,rows:live,chosen:best,typed:new Map()});
  assert.equal(plain.needed.length,0);assert.ok(plain.loses.length,'something loses money there');
  const id=plain.loses[0].row.id,needed=neededGoods({active:{joined:true,objectives:[{commodityId:id,status:'active'},{commodityId:'other',status:'complete'}]}});
  assert.deepEqual([...needed],[id]);
  const list=loadRows({pilot,rows:live,chosen:best,typed:new Map(),needed});
  assert.deepEqual(list.needed.map(row=>row.row.id),[id]);assert.ok(![...list.pays,...list.loses].some(row=>row.row.id===id));
});

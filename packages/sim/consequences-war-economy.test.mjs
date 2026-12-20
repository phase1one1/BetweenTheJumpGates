// Faction consequences P5: the war economy (data, layers, effects, relief, supply link, stock, baseline impact, determinism).
import test from 'node:test';
import assert from 'node:assert/strict';
import commodities from '../../content/systems/commodities.json' with {type:'json'};
import {
 envelopeRow,warIntensity,effectiveInfluence
} from './consequences.mjs';
import {
 applyWarAtBaseline,validateCommodityWar,warSensitivity,isLuxury,warLevel,shortageIndex,warMultiplier,
 combineMultipliers,effectiveMultiplier,priceLayers,effectivePrices,effectiveMissionStock,warEconomyView,warEconomyMap,militaryOutfits,goodIds
} from './war-economy.mjs';
import {commodityRows,commodityOrder} from './commodity-market.mjs';
import {portById} from './port-services.mjs';
import {validateMissionDefinitions} from './mission-graph.mjs';
import {applyMissionEffect,missionTransaction} from './mission-scenarios.mjs';
import {initializeMissionSystem,missionOrder,advanceMissionSystem} from './mission-system.mjs';
import {globalResourceFootprint} from './mission-resources.mjs';
import {shipShopOrder,stocked,outfitAvailable} from './ship-shop.mjs';
import {createRegion} from './regional.mjs';
import {addPilot,createWorld} from './flight.mjs';
import {outfitStock} from './flight-content.mjs';
import {testBrief} from './test-brief.mjs';

function mulberry32(seed){return()=>{seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
const war=(systemId,amount)=>({type:'war',systemId,amount});
const relief=(systemId,commodityId,amount)=>({type:'relief',systemId,commodityId,amount});
function definition({id='war',kind='arc',effects=[],milestone}={}){
 return {id,version:1,brief:testBrief,kind,title:'War '+id,contact:{name:'Dispatcher',role:'Dispatcher',systemId:'epsilon',portId:'station'},premise:'Premise.',stakes:'Stakes.',requirements:{},start:'a',rewards:{credits:10},
  nodes:{a:{title:'A',text:'Choose.',...(milestone!==undefined&&{milestone}),objective:{type:'choice'},choices:[{id:'c',label:'Choose',consequence:'Shifts.',next:'success',effects}]}}};
}
function setup(year=2258,flags={}){
 const region=createRegion(),state=initializeMissionSystem(region,[]);
 state.year=year;state.flags=structuredClone(flags);
 return {region,state,run:{id:'run-1',actor:'seat-a',receipts:[],members:[{id:'seat-a'}],groups:{}}};
}
let receipt=0;
const apply=(w,effect,run=w.run)=>applyMissionEffect(w.region,w.region.missionGraph,run,effect,'r'+ ++receipt);

test('data: war sensitivity is validated at load and the shipped values are sensible',()=>{
 assert.doesNotThrow(()=>validateCommodityWar(commodities));
 const bad=(patch,pattern)=>assert.throws(()=>validateCommodityWar({goods:{x:{name:'X',...patch}}}),pattern);
 bad({warSensitivity:-0.1},/warSensitivity must be a number 0..1/);bad({warSensitivity:1.2},/0\.\.1/);bad({warSensitivity:'high'},/0\.\.1/);
 bad({luxury:'yes'},/luxury must be a boolean/);bad({luxury:true,warSensitivity:0.5},/luxury good cannot also be war-sensitive/);
 bad({suppliedBy:'shadow'},/suppliedBy must be one of/);
 assert.doesNotThrow(()=>validateCommodityWar({goods:{x:{name:'X'}}}),'the field is optional');
 for(const id of ['medical-supplies','preserved-food','drive-coolant','anvil-alloy','tungsten-concentrate'])assert.ok(warSensitivity(id)>=0.6,id+' is war-sensitive');
 assert.equal(warSensitivity('medical-supplies'),1);
 for(const id of ['selari-silks','luminous-prisms']){assert.equal(isLuxury(id),true);assert.equal(warSensitivity(id),0);}
 assert.equal(warSensitivity('not-a-good'),0);
 // Public market rows never carry the pricing inputs.
 const world=createRegion().get('epsilon');
 for(const row of commodityRows('station',{},{}))for(const key of ['warSensitivity','luxury','suppliedBy','volumeM3'])assert.equal(Object.hasOwn(row,key),false);
 assert.ok(world);
});

test('shortage index, war multiplier and the layered price clamp',()=>{
 const w=setup(2260,{'canon.narnSurrender':true}),g=()=>w.region.missionGraph;
 assert.equal(warLevel(g(),'narn'),2);
 assert.equal(shortageIndex(g(),'narn','medical-supplies'),0.667);
 assert.equal(warMultiplier(g(),'narn','medical-supplies'),1.4,'medicine +40% at intensity 2');
 assert.equal(warMultiplier(g(),'narn','preserved-food'),1.32,'sensitivity 0.8: s=.533');
 assert.equal(warMultiplier(g(),'narn','machine-spares'),1.2);
 assert.equal(warMultiplier(g(),'narn','selari-silks'),0.9,'luxury goods take 0.9 at the front line');
 assert.equal(warMultiplier(g(),'narn','not-a-good'),1);
 // Unmodelled systems and quiet systems carry no war.
 assert.equal(warLevel(g(),'zhadum'),0);assert.equal(warMultiplier(g(),'zhadum','medical-supplies'),1);
 assert.equal(warMultiplier(g(),'centauri_prime','medical-supplies'),1,'quiet system');
 assert.equal(warMultiplier(g(),'narn','medical-supplies',{baseline:false}),1,'baseline flag off: nothing without a push');
 // clamp(mission*war, 0.5, 2)
 assert.equal(combineMultipliers(1.2,1.4),1.68);
 assert.equal(combineMultipliers(1.5,1.4),2,'upper clamp');
 assert.equal(combineMultipliers(0.5,0.9),0.5,'lower clamp');
 assert.equal(combineMultipliers(1.23456,1),1.23456,'with no war the mission value passes through exactly');
 assert.equal(combineMultipliers(3,1),2);assert.equal(combineMultipliers(0.1,1),0.5);
 assert.equal(effectiveMultiplier(g(),'narn','medical-supplies',1.5),2);
 assert.equal(effectiveMultiplier(g(),'narn','medical-supplies',1),1.4);
 // The market applies it (ceil on buy, floor on sell, sell below buy).
 const plain=commodityRows('narn-port',{},{}),priced=commodityRows('narn-port',{},effectivePrices(w.region.get('narn')));
 const medicine=id=>rows=>rows.find(row=>row.id===id);
 assert.ok(medicine('medical-supplies')(priced).buy>medicine('medical-supplies')(plain).buy);
 for(const row of priced)assert.ok(row.sell<row.buy,'sell stays below buy: '+row.id);
 for(const row of commodityRows('narn-port',{},{'medical-supplies':2}))assert.ok(row.buy>=2);
});

function effectiveInfluenceShare(graph,systemId,faction){return effectiveInfluence(graph,systemId)[faction];}

test('old missionPrices behaviour is unchanged: price still writes the mission layer, and a bare world is exactly the old map',()=>{
 const w=setup(2258),world=w.region.get('epsilon');
 assert.equal(applyWarAtBaseline,true);
 apply(w,{type:'price',systemId:'epsilon',commodityId:'machine-spares',multiplier:1.2});
 assert.equal(world.missionPrices['machine-spares'],1.2);
 apply(w,{type:'price',systemId:'epsilon',commodityId:'circuit-modules',multiplier:0.8,layer:'mission'});
 assert.deepEqual(world.missionPrices,{'machine-spares':1.2,'circuit-modules':0.8});
 // Epsilon 2258 is quiet (band 0-1, midpoint 0): the effective map is the mission map.
 assert.deepEqual(effectivePrices(world),{'machine-spares':1.2,'circuit-modules':0.8});
 assert.deepEqual(commodityRows('station',{},effectivePrices(world)),commodityRows('station',{},world.missionPrices));
 // A world with no graph (the old call sites and the standalone tests) reads missionPrices untouched.
 const bare=createWorld();bare.missionPrices={'machine-spares':1.2};
 assert.equal(effectivePrices(bare),bare.missionPrices);
 assert.deepEqual(effectivePrices({}),{});
 // With the baseline flag off, a system at baseline war keeps its old prices exactly (missions no longer move war).
 const narn=setup(2259),narnWorld=narn.region.get('narn');
 assert.deepEqual(effectivePrices(narnWorld,{baseline:false}),{});
 // Unknown mission-layer keys (outside the goods list) pass through.
 narnWorld.missionPrices={ore:1.1};assert.equal(effectivePrices(narnWorld).ore,1.1);
});

test('world.priceLayers is {mission,war}, mission is the old map, and it is derived, never saved or stale',()=>{
 const w=setup(2260,{'canon.narnSurrender':true}),world=w.region.get('narn'),g=()=>w.region.missionGraph;
 world.missionPrices={'machine-spares':1.1};
 const layers=world.priceLayers;
 assert.deepEqual(Object.keys(layers),['mission','war']);
 assert.equal(layers.mission,world.missionPrices);
 assert.equal(layers.war['medical-supplies'],1.4);assert.equal(layers.war['selari-silks'],0.9);assert.equal(Object.hasOwn(layers.war,'not-a-good'),false);
 assert.equal(Object.keys(JSON.parse(JSON.stringify(world))).includes('priceLayers'),false,'never serialised with the world');
 assert.equal(Object.keys(world).includes('priceLayers'),false);
 // The war layer follows the year: the same system in another year reads that year's envelope row.
 w.region.missionGraph.year=2262;
 assert.equal(warIntensity(g(),'narn'),warIntensity({year:2262,flags:g().flags},'narn'));
});

test('stock at intensity 3: military outfits are flagged unavailable through missionStock; an authored entry wins; baseline flag off removes it',()=>{
 const w=setup(2259,{'canon.gorashShadowStrike':true}),world=w.region.get('gorash');
 assert.equal(warLevel(w.region.missionGraph,'gorash'),3);
 const flagged=effectiveMissionStock(world);
 for(const id of militaryOutfits)assert.equal(flagged.outfits[id],0);
 assert.equal(stocked({outfitter:true,missionStock:flagged},'outfitter','railgun'),false);
 assert.equal(world.missionStock,undefined,'the world policy itself is not written');
 world.missionStock={outfits:{railgun:true,compactScreen:false},hulls:{}};
 const merged=effectiveMissionStock(world);
 assert.equal(merged.outfits.railgun,true,'an authored stock effect wins over the derived flag');assert.equal(merged.outfits.mediumLauncher,0);assert.equal(merged.outfits.compactScreen,false);
 assert.equal(world.missionStock.outfits.mediumLauncher,undefined);
 world.missionStock=undefined;
 assert.equal(effectiveMissionStock(world,{baseline:false}),undefined,'baseline flag off: nothing without a push');
 // Below intensity 3 the world's own object comes back untouched (identity).
 const calm=setup(2259),narn=calm.region.get('narn');narn.missionStock={outfits:{},hulls:{}};
 assert.equal(effectiveMissionStock(narn),narn.missionStock);
 assert.equal(warLevel(calm.region.missionGraph,'narn'),2);
});

// ---------- canon baseline impact ----------
// For every year, which ports and goods change versus the pre-P5 market. This is the review artefact for the coordinator; the
// numbers are pinned so any change to the data or the formula shows up here, and docs/reviews/faction-consequences-p5.md lists them.
function marketDiff(region,year,flags,options){
 const graph=region.missionGraph;graph.year=year;graph.flags=structuredClone(flags);
 const changed=[];
 for(const [systemId,world] of region){
  const prices=effectivePrices(world,options);
  for(const site of world.sites){
   if(site.kind!=='port'||!portById.get(site.id)?.services?.market)continue;
   const before=commodityRows(site.id,{},{}),after=commodityRows(site.id,{},prices);
   for(const [i,row] of before.entries())if(row.buy!==after[i].buy||row.sell!==after[i].sell)changed.push({systemId,portId:site.id,good:row.id,buy:[row.buy,after[i].buy],sell:[row.sell,after[i].sell],war:warLevel(graph,systemId,options)});
  }
 }
 return changed;
}
const pinnedNoFlags={
 2258:{cells:33,systems:'proxima:1 ragesh:2 narn:1 gorash:1'},
 2259:{cells:41,systems:'proxima:1 ragesh:1 narn:2 gorash:1 zagros:2'},
 2260:{cells:65,systems:'epsilon:1 proxima:1 ragesh:1 narn:2 gorash:2 zagros:2 brakir:1'},
 2261:{cells:49,systems:'proxima:1 ragesh:1 narn:2 gorash:2 minbar:1 zagros:1'},
 2262:{cells:41,systems:'proxima:1 ragesh:1 narn:2 gorash:2 zagros:1'},
};
const allCanonFlags={'canon.b5Secession':true,'canon.narnSurrender':true,'canon.allianceFounded':true,'canon.proximaIndependence':true,'canon.gorashShadowStrike':true,'canon.zagrosBlockadeLifted':true};

test('canon baseline impact: exactly which ports and commodities change versus pre-P5, per year (flags unset)',()=>{
 const region=createRegion();initializeMissionSystem(region,[]);
 for(const year of [2258,2259,2260,2261,2262]){
  const changed=marketDiff(region,year,{}),pin=pinnedNoFlags[year];
  assert.equal(changed.length,pin.cells,year+' changed cells');
  const systems=[...new Map(changed.map(c=>[c.systemId,c.war])).entries()].map(([id,w])=>id+':'+w).join(' ');
  assert.equal(systems,pin.systems,year+' systems and their intensity');
  for(const c of changed){
   assert.ok(c.war>=1,'only systems with envelope war above 0 change: '+c.systemId);
   assert.ok(warSensitivity(c.good)>0,'only war-sensitive goods change at intensity 1 and 2 here: '+c.good);
   assert.ok(c.buy[1]>c.buy[0]&&c.sell[1]>=c.sell[0],'shortages only raise prices: '+c.portId+' '+c.good);
  }
  // Independent check against the envelope: every system whose midpoint war is at least 1 and has a market shows up, and no other.
  const expected=new Set();
  for(const [systemId,world] of region){
   let war=null;try{war=envelopeRow(systemId,year,{})&&warIntensity(region.missionGraph,systemId);}catch{war=null;}
   if(war>=1&&world.sites.some(site=>site.kind==='port'&&portById.get(site.id)?.services?.market))expected.add(systemId);
  }
  assert.deepEqual([...new Set(changed.map(c=>c.systemId))].sort(),[...expected].sort(),year+' the changed systems are exactly those at war above 0');
  // Systems at war 0 are untouched, including Epsilon outside 2260 and the Centauri home region.
  for(const quiet of ['centauri_prime','sol','zhabar','new_harbor','wayfarer','copper_exchange','vreetan','green_anvil','sigma_957','arcturus'])assert.equal(changed.some(c=>c.systemId===quiet),false,quiet);
  if(year!==2260)assert.equal(changed.some(c=>c.systemId==='epsilon'),false,'Babylon 5 is quiet outside 2260');
 }
});

test('canon baseline impact: with the single baseline flag off, every canon-baseline price is exactly the old price',()=>{
 const region=createRegion();initializeMissionSystem(region,[]);
 for(const flags of [{},allCanonFlags])for(const year of [2258,2259,2260,2261,2262])
  assert.deepEqual(marketDiff(region,year,flags,{baseline:false}),[],'year '+year);
 // And the stock cap is off at baseline too, even where intensity is 3.
 region.missionGraph.year=2259;region.missionGraph.flags={'canon.gorashShadowStrike':true};
 assert.equal(effectiveMissionStock(region.get('gorash'),{baseline:false}),undefined);
 assert.ok(effectiveMissionStock(region.get('gorash')));
});

test('canon baseline impact with every canon milestone flag set: intensity changes the size of the rise, not which goods change',()=>{
 const region=createRegion();initializeMissionSystem(region,[]);
 const none=year=>marketDiff(region,year,{}),all=year=>marketDiff(region,year,allCanonFlags);
 for(const year of [2258,2259,2260,2261,2262]){
  const a=all(year),n=none(year);
  assert.equal(a.length,n.length,'same cells: '+year);
  assert.deepEqual(a.map(c=>c.portId+':'+c.good),n.map(c=>c.portId+':'+c.good));
 }
 const gorash=all(2259).filter(c=>c.systemId==='gorash'),plain=none(2259).filter(c=>c.systemId==='gorash');
 assert.ok(gorash.every(c=>c.war===3));
 assert.ok(gorash.every((c,i)=>c.buy[1]>=plain[i].buy[1]),'the Shadow strike makes Gorash dearer than the unflagged year');
 assert.equal(all(2259).some(c=>c.systemId==='sigma_957'),false,'Narn-region default systems stay quiet even after the surrender flag');
});

test('a commodity order is charged the effective price shown in the market row',()=>{
 const w=setup(2259,{'canon.narnSurrender':true}),world=w.region.get('narn');
 const shop=createWorld();addPilot(shop,'p','Trader','meridian-courier');
 const pilot=shop.pilots.get('p');Object.assign(pilot,{docked:true,portId:'narn-port',cargoCapacity:30});pilot.account.credits=5000;
 const rows=commodityRows('narn-port',world.marketStock?.['narn-port'],effectivePrices(world)),row=rows.find(r=>r.id==='medical-supplies');
 const baseRow=commodityRows('narn-port',undefined,{}).find(r=>r.id==='medical-supplies');
 assert.ok(row.buy>baseRow.buy);
 const before=pilot.account.credits;
 commodityOrder(pilot,{action:'buyCommodity',commodityId:'medical-supplies',quantity:1,portId:'narn-port',stock:row.stock},world);
 assert.equal(before-pilot.account.credits,row.buy,'one unit costs the war-adjusted buy price');
});

test('war economy view: words, shortages sorted by size, quiet systems omitted',()=>{
 const w=setup(2260,{'canon.narnSurrender':true}),g=()=>w.region.missionGraph;
 const view=warEconomyView(g(),'narn');
 assert.equal(view.war,2);assert.equal(view.label,'Front line');
 assert.deepEqual(view.shortage.map(item=>item.id),['medical-supplies','preserved-food','drive-coolant','tungsten-concentrate'],'ties keep the commodity list order');
 assert.deepEqual(view.shortage[0],{id:'medical-supplies',name:'medical supplies',pct:40});
 assert.equal(view.shortage.length,4,'at most four goods are named');
 assert.equal(warEconomyView(g(),'centauri_prime'),null);assert.equal(warEconomyView(g(),'zhadum'),null);
 const map=warEconomyMap(g(),['narn','centauri_prime','gorash']);
 assert.deepEqual(Object.keys(map),['gorash','narn']);
 assert.equal(warEconomyView(setup(2259).region.missionGraph,'epsilon'),null);
 assert.equal(warEconomyView(g(),'narn',{baseline:false}),null,'baseline flag off');
 // After relief the named goods shrink, but never below the canon floor shortage at an intensity-2 band.
 apply(w,relief('narn','medical-supplies',10));apply(w,relief('narn','medical-supplies',10));
 assert.equal(warEconomyView(g(),'narn').shortage[0].id,'medical-supplies');
});

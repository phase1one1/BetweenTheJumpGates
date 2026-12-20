import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import commodities from '../../content/systems/commodities.json' with {type:'json'};
import {describeLoadout} from '../../packages/sim/flight-content.mjs';
import {hardwareGrades,hardwareInstance} from '../../packages/sim/hardware-inventory.mjs';
import {itemMass,storageStatus} from '../../packages/sim/outfit-storage.mjs';
import {APPROACH_REASON,cargoState,columnsOf,lootCardModel,lootTile,moveSelection,settleSelection,shownEntry,takeAllPreview,takeState,twoPress} from './boarding-loot-model.mjs';

const fit=describeLoadout('meridian-courier');
const pilot={loadoutId:fit.id,hullId:'meridian',portId:'gorash-port',cargoCapacity:20,account:{items:[],hardwareMounts:{},patrons:{},crates:0,ore:0,credits:0}};
const grade=id=>hardwareGrades().find(entry=>entry.id===id);
const real=(id,name)=>hardwareInstance(grade(id),name);
const common=real('courierScreen','loot-common'),rare=real('courierDrive_r1','loot-rare'),unique=real('courierDrive_u','loot-unique');

test('a tile carries the grade on the name, a stat line, the mass and the Prize crew ribbon',()=>{
  assert.equal(lootTile(common,pilot).grade,'regular');
  assert.ok(!/·/.test(lootTile(common,pilot).name),'a Common name has no grade suffix');
  const tile=lootTile(unique,pilot);
  assert.equal(tile.grade,'unique');
  assert.match(tile.name,/ · Unique$/);
  assert.match(lootTile(rare,pilot).name,/ · Rare$/);
  assert.match(tile.value,/ kg$/);
  assert.ok(tile.detail.length>0,'there is a short stat line');
  assert.equal(tile.ribbon,undefined);
  assert.equal(lootTile({...unique,prizeCrew:true},pilot).ribbon,'Prize crew');
});

test('every real outfit grade gets a tile and a card model',()=>{
  const sample=hardwareGrades().slice(0,60);
  assert.ok(sample.length>20);
  for(const entry of sample){
    const item=hardwareInstance(entry,'sample-'+entry.id);
    const tile=lootTile(item,pilot);
    assert.ok(tile.name,entry.id);
    assert.ok(lootCardModel(item,pilot),entry.id);
  }
});

test('the card compares against the fitted gear and keeps no price',()=>{
  const card=lootCardModel(unique,pilot);
  assert.equal(card.grade,'unique');
  assert.equal(card.price,undefined);
  assert.ok(card.stats.length>0);
});

test('a take that will not fit is disabled with the reason on the card',()=>{
  const need=itemMass(unique);
  const roomy={remainingKg:need+500},tight={remainingKg:need-1};
  assert.deepEqual(takeState(unique,{ready:true,storage:roomy}),{enabled:true,reason:''});
  const refused=takeState(unique,{ready:true,storage:tight});
  assert.equal(refused.enabled,false);
  assert.match(refused.reason,/^Needs [\d,.]+ kg · [\d,.]+ kg free$/);
  assert.ok(refused.reason.includes((need-1).toLocaleString('en-US',{maximumFractionDigits:1})+' kg free'));
  assert.equal(takeState(unique,{ready:false,storage:roomy}).reason,APPROACH_REASON);
});

test('the real locker status feeds the reason: a locker with no room refuses every outfit',()=>{
  const full={...pilot,account:{...pilot.account,items:[]}};
  const status=storageStatus(full);
  const state=takeState(unique,{ready:true,storage:{...status,remainingKg:0}});
  assert.equal(state.enabled,false);
  assert.match(state.reason,/kg free$/);
});

test('a full cargo hold is reported once, on the cargo row, and disables its Take',()=>{
  const good=commodities.goods['pressure-seals'];
  const entry={commodityId:'pressure-seals',quantity:3};
  const free=cargoState(entry,good,{ready:true,holdUsed:0,capacity:20,quantity:1});
  assert.equal(free.enabled,true);assert.equal(free.note,'');
  const full=cargoState(entry,good,{ready:true,holdUsed:20,capacity:20,quantity:1});
  assert.equal(full.enabled,false);assert.equal(full.max,0);assert.equal(full.full,true);assert.match(full.note,/^Cargo hold full/);
  assert.equal(free.full,false);
  const over=cargoState(entry,good,{ready:true,holdUsed:20-good.hold*2,capacity:20,quantity:3});
  assert.equal(over.enabled,false);assert.equal(over.note,'Only 2 will fit.');
  assert.equal(cargoState(entry,good,{ready:false,holdUsed:0,capacity:20,quantity:1}).enabled,false);
  // An outfit never mentions the hold.
  assert.ok(!/hold/i.test(takeState(unique,{ready:true,storage:{remainingKg:0}}).reason));
});

test('Take all that fits previews outfits first, each using the locker, then cargo',()=>{
  const a=itemMass(common),b=itemMass(rare);
  const both=takeAllPreview([common,rare],[{commodityId:'pressure-seals',quantity:4}],{ready:true,storage:{remainingKg:a+b},holdUsed:18,capacity:20,goods:commodities.goods});
  assert.equal(both.outfits,2);assert.equal(both.cargoUnits,2);assert.equal(both.enabled,true);
  assert.match(both.text,/^Takes 2 outfits \(.+ kg\) and 2 hold units of cargo\.$/);
  const one=takeAllPreview([common,rare],[],{ready:true,storage:{remainingKg:a+.5},holdUsed:0,capacity:20,goods:commodities.goods});
  assert.equal(one.outfits,1);
  const none=takeAllPreview([common],[{commodityId:'pressure-seals',quantity:1}],{ready:true,storage:{remainingKg:0},holdUsed:20,capacity:20,goods:commodities.goods});
  assert.equal(none.enabled,false);assert.equal(none.text,'Nothing fits right now.');
  assert.equal(takeAllPreview([],[],{ready:true,storage:{remainingKg:5},holdUsed:0,capacity:20,goods:commodities.goods}).text,'Nothing left to take.');
  assert.equal(takeAllPreview([common],[],{ready:false,storage:{remainingKg:500},holdUsed:0,capacity:20,goods:commodities.goods}).enabled,false);
});

test('arrow keys move over the grid by tile and by row, and stop at the edges',()=>{
  const ids=['a','b','c','d','e'];
  assert.equal(moveSelection(ids,'a','ArrowRight',3),'b');
  assert.equal(moveSelection(ids,'b','ArrowLeft',3),'a');
  assert.equal(moveSelection(ids,'a','ArrowLeft',3),'a');
  assert.equal(moveSelection(ids,'a','ArrowDown',3),'d');
  assert.equal(moveSelection(ids,'e','ArrowUp',3),'b');
  assert.equal(moveSelection(ids,'c','ArrowDown',3),'c');
  assert.equal(moveSelection(ids,'e','ArrowRight',3),'e');
  assert.equal(moveSelection(ids,'c','Home',3),'a');
  assert.equal(moveSelection(ids,'c','End',3),'e');
  assert.equal(moveSelection(ids,undefined,'ArrowRight',3),'a');
  assert.equal(moveSelection([],'a','ArrowRight',3),undefined);
  assert.equal(moveSelection(ids,'b','x',3),'b');
  assert.equal(columnsOf([10,10,10,200,200]),3);
  assert.equal(columnsOf([]),1);
});

test('hover previews, selection pins, and a taken item hands the selection to its neighbour',()=>{
  const keys=['p:a','p:b','o:c'];
  assert.deepEqual(shownEntry(keys,{selected:'p:a',hovered:'p:b'}),{key:'p:b',preview:true});
  assert.deepEqual(shownEntry(keys,{selected:'p:a',hovered:'p:a'}),{key:'p:a',preview:false});
  assert.deepEqual(shownEntry(keys,{selected:'p:a'}),{key:'p:a',preview:false});
  assert.deepEqual(shownEntry(keys,{selected:'gone',hovered:'gone'}),{key:undefined,preview:false});
  assert.equal(settleSelection(keys,'p:b',keys),'p:b');
  assert.equal(settleSelection(['p:a','o:c'],'p:b',keys),'o:c');
  assert.equal(settleSelection(['p:a'],'o:c',keys),'p:a');
  assert.equal(settleSelection([],'p:a',keys),undefined);
  assert.equal(settleSelection(keys,undefined),'p:a');
});

test('Jettison needs a second press on the same item',()=>{
  const confirm=twoPress();
  assert.equal(confirm.press('o:x'),false);assert.equal(confirm.armed,'o:x');
  assert.equal(confirm.press('o:y'),false);assert.equal(confirm.armed,'o:y');
  assert.equal(confirm.press('o:y'),true);assert.equal(confirm.armed,undefined);
  confirm.press('o:z');confirm.reset();assert.equal(confirm.armed,undefined);
});

test('the screen sends only the existing orders, offers no Take and fit, and keeps the numbered shortcuts for buttons',()=>{
  const source=readFileSync(new URL('./boarding-loot.js',import.meta.url),'utf8');
  const actions=[...source.matchAll(/action:'([A-Za-z]+)'/g)].map(match=>match[1]);
  assert.deepEqual([...new Set(actions)].sort(),['jettison','takeLoot']);
  assert.ok(!/fitItem|Take and fit/.test(source),'fitting needs a port: the host only accepts fitItem while docked');
  assert.match(source,/tag:'div'/,'tiles are listbox options, so only real buttons take numbered shortcuts');
  assert.match(source,/key==='Enter'/);
  assert.match(source,/cargoNote/,'the full-hold note is one element for the whole cargo block');
});

test('Unique and Rare read differently on every screen that sets a grade colour',()=>{
  const css=file=>readFileSync(new URL(file,import.meta.url),'utf8');
  const rarity=css('./outfit-rarity.css');
  assert.match(rarity,/"Unique"\] \{ --outfit-frame: #ff8a2a/);
  assert.match(rarity,/"Rare"\] \{ --outfit-frame: #ffe84a/);
  assert.match(rarity,/"Unique"\]\s*\{\s*box-shadow/);
  assert.ok(!/"Rare"\][^}]*box-shadow/.test(rarity),'Rare has no glow');
  assert.match(css('./outfit-card.css'),/--grade-unique:#ff8a2a/);
  assert.match(css('./outfit-card.css'),/--grade-rare:#ffe84a/);
  for(const file of ['./outfit-card.css','./equipment-browser.css','./outfit-rarity.css','./service-fits.css'])assert.ok(!/d9a53a/i.test(css(file)),file+' still has the old gold');
});

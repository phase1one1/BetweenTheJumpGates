import assert from 'node:assert/strict';
import test from 'node:test';
import {dealerShelf,dealerStanding,honorStanding} from './dealer-display.mjs';
import {portDeskParts} from './port-key.mjs';
import {stateKey} from './state-key.js';
import {portById} from '../../packages/sim/port-services.mjs';
import {dealerOutfits} from '../../packages/sim/ship-shop.mjs';
import {sponsorFor} from '../../packages/sim/faction-benefits.mjs';
import {dealerLots,dealerSummary,dealerHonorLots,dealerHonorStatus} from '../../packages/sim/faction-dealer.mjs';

const daily={id:'first',outfitId:'pulseHead_r2_fr80',price:1450,affixes:[{key:'fireRate',value:8}]};
const graded={id:'second',outfitId:'laserHead_r2',price:2400,faction:'earth',factionName:'Earth',required:40};

test('Babylon 5 dealer separates stock, locked previews and each purchase quote',()=>{
  const port=portById.get('station');
  const pilot={portId:port.id,account:{missionStanding:{narn:50}}};
  const base=dealerOutfits(pilot,port.services.hangar,port.systemId);
  const lock={outfitId:'laserHead_u',price:5200,name:'Earth',standing:49,required:75};
  const {items,offers,factionCount,lotCount,lockCount}=dealerShelf(base,[daily,graded],[lock],id=>sponsorFor(pilot,id));
  assert.equal(items.length,base.length+3);
  assert.ok(factionCount>=3);
  assert.equal(offers.get('regimePlating').sponsor,'Narn');
  assert.equal(lotCount,2);
  for(const lot of [daily,graded]){
    const item=items.find(row=>row.id===lot.outfitId);
    assert.equal(item.price,lot.price);
    assert.equal(offers.get(item.id).lot.id,lot.id);
  }
  assert.deepEqual(items.find(row=>row.id===daily.outfitId).affixes,daily.affixes);
  assert.equal(lockCount,1);
  const locked=offers.get(lock.outfitId);
  assert.equal(locked.lot,undefined);
  assert.equal(locked.requirement.met,false);
  assert.match(locked.requirement.text,/Earth.*\+49.*\+75/);
  assert.match(locked.requirement.reason,/26/);
});

test('hostile pilots see how far to recover and no rare draws',()=>{
  const supplier={name:'Earth',standing:-39,slots:0,chance:0};
  const {offers}=dealerShelf([],undefined,[{...supplier,required:-29,outfitId:'laserHead'}],()=>undefined);
  assert.match(offers.get('laserHead').requirement.reason,/10/);
  assert.match(dealerStanding(supplier),/Earth -39.*hostile.*unavailable/);
  assert.match(dealerStanding({...supplier,standing:80,slots:2,chance:.25}),/\+80.*ally.*25%.*2/);
});

test('legacy single lot renders and a second lot changing invalidates the desk',()=>{
  assert.equal(dealerShelf([],daily,[],()=>undefined).offers.get(daily.outfitId).lot,daily);
  const key=lots=>stateKey(portDeskParts({p:{},m:{},state:{rareConsignment:daily,rareConsignments:lots}}));
  assert.notEqual(key([daily,graded]),key([daily]));
  assert.notEqual(key([]),key(undefined));
});

test('home dealers show one draw and distinguish every requisition from other consignments',()=>{
  const port=portById.get('narn-port'),pilot={portId:port.id,account:{missionStanding:{narn:90}}};
  const lots=dealerLots({},port,pilot,0);
  const {offers,choiceCount}=dealerShelf(dealerOutfits(pilot,port.services.hangar,port.systemId),lots,[],()=>undefined);
  const summary=dealerSummary(pilot,port);
  assert.ok(choiceCount>=2);
  assert.match(dealerStanding(summary,choiceCount),/50% chance.*choose one/);
  assert.match(dealerStanding(summary,0),/Requisition unavailable/);
  for(const lot of lots){
    const offer=offers.get(lot.outfitId);
    assert.equal(offer.ribbon==='Requisition',lot.required===90);
    assert.equal(offer.lot.id,lot.id);
  }
});

test('standing honor cards carry the no-charge award and name the claimed Unique afterward',()=>{
  const port=portById.get('sol-port'),pilot={portId:port.id,account:{missionStanding:{earth:100}}};
  const daily=dealerLots({},port,pilot,0),awards=dealerHonorLots({},port,pilot);
  const {offers,items,honors,lotCount,choiceCount}=dealerShelf([],daily.concat(awards),[],()=>undefined);
  assert.equal(lotCount,daily.length);
  assert.equal(choiceCount,daily.filter(lot=>lot.required===90).length);
  assert.equal(honors.length,2);
  for(const lot of honors){
    const item=items.find(row=>row.id===lot.outfitId);
    assert.equal(item.rarity,'Unique');
    assert.equal(item.price,0);
    assert.equal(offers.get(lot.outfitId).ribbon,'Standing honor');
  }
  assert.match(honorStanding(dealerHonorStatus(pilot,port)[0],true),/Alliance Service Citation.*Choose one Unique/);
  pilot.account.missionStanding.earth=90;
  assert.match(honorStanding(dealerHonorStatus(pilot,port)[0],false),/Available at \+100/);
  pilot.account.factionHonors={earth:'defenseLaser_u'};
  assert.match(honorStanding(dealerHonorStatus(pilot,port)[0],false),/claimed.*Silent Umbrella/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {shipSales} from '../../packages/sim/flight-content.mjs';
import {factionShips} from '../../packages/sim/faction-ships.mjs';
import {hullOffer,marketStandingTerms,supplierStanding} from './vendor-terms.mjs';

test('market standing labels the supplier, the sign, and both sides of the quote',()=>{
  assert.equal(supplierStanding({faction:'earth',points:90}),'Earth Alliance standing +90');
  assert.equal(supplierStanding({faction:'civilian',points:-30}),'Civilian standing −30');
  assert.match(marketStandingTerms({points:90}),/Buy −\d+% · Sell \+\d+%/);
  assert.match(marketStandingTerms({points:-30}),/Buy \+\d+% · Sell −\d+%/);
  assert.match(marketStandingTerms({points:0}),/Standard buy and sell/);
});

test('a Flyer upgrade can still have a standing surcharge on the Nial hull',()=>{
  const sale=shipSales.find(row=>row.hullId==='nial');
  const neutral=hullOffer({hullId:'flyer',account:{}},sale);
  const hostile=hullOffer({hullId:'flyer',account:{missionStanding:{minbari:-40}}},sale);
  assert.ok(neutral.upgradeSavings>0);
  assert.equal(neutral.standingDifference,0);
  assert.equal(hostile.upgradeSavings,neutral.upgradeSavings);
  assert.ok(hostile.standingDifference>0);
  assert.equal(hostile.quote,sale.price-neutral.upgradeSavings+hostile.standingDifference);
  assert.ok(hostile.quote<sale.price);
});

test('hull standing savings exclude fitted kit discounts and do not appear on standard hulls',()=>{
  const pilot={hullId:'meridian',account:{missionStanding:{minbari:90,civilian:90}}};
  const nial=shipSales.find(row=>row.hullId==='nial');
  const kit=factionShips.find(row=>row.variantId==='minbari-guard');
  const frontier=shipSales.find(row=>row.hullId==='frontier');
  assert.equal(hullOffer(pilot,kit).standingDifference,hullOffer(pilot,nial).standingDifference);
  assert.ok(hullOffer(pilot,nial).standingDifference<0);
  assert.deepEqual(hullOffer(pilot,frontier),{quote:frontier.price,standingDifference:0,upgradeSavings:0});
});

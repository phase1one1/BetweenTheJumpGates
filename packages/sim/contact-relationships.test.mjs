import test from 'node:test';
import assert from 'node:assert/strict';
import {confidenceOf,migrateContactRelationships,settleContactRelationships} from './contact-relationships.mjs';
import {contactPrograms} from './contact-confidence.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {contractIssuer,generateMissionContracts} from './mission-contracts.mjs';
import {advanceMissionSystem,missionOrder,missionSystemView} from './mission-system.mjs';
import {newRegion} from './mission-autoplay-support.mjs';
import {addPilot} from './flight.mjs';
import {createRegion} from './regional.mjs';
import {ports,serviceOrder} from './port-services.mjs';
import {dealerOutfits} from './ship-shop.mjs';
import {eligibleSale} from './faction-duty.mjs';
import {outfitStock,shipSales} from './flight-content.mjs';
import {contactById,setWorldAccessContext} from './consequences.mjs';

const clinic={id:'ch2-twilight'};
const contract={id:'contract-supply-narn-port-2',contract:{issuer:{id:'narn'},port:'narn-port'}};
const settle=(account,changes,definition,options={})=>settleContactRelationships(account,changes,{definition,outcome:'success',chapter:2,...options});

test('a clinic memory qualifies for Recommended and a replay cannot re-award it',()=>{
  const account={},changes=[{contactId:'ha_rin',remember:'+'}];
  assert.equal(settle(account,changes,clinic)[0].after,'recommended');
  assert.equal(confidenceOf(account,'ha_rin'),24);
  assert.deepEqual(settle(account,changes,clinic),[]);
  assert.equal(confidenceOf(account,'ha_rin'),24);
});

test('three paid routine jobs reach Recommended, and budgeted routine work never reduces Trusted',()=>{
  const account={};
  for(let count=1;count<=4;count++){
    settle(account,[],contract);
    assert.equal(confidenceOf(account,'ha_rin'),Math.min(count,3)*8);
  }
  settle(account,[{contactId:'ha_rin',remember:'+'}],clinic);
  assert.equal(confidenceOf(account,'ha_rin'),48);
  settle(account,[],contract,{chapter:3});
  assert.equal(confidenceOf(account,'ha_rin'),48);
});

test('legacy marks are retained and migration is idempotent',()=>{
  const account={consequences:{contacts:{ha_rin:{remembers:'+'},vestara:{remembers:'-'}}}};
  migrateContactRelationships(account);
  assert.deepEqual(account.consequences.contacts,{ha_rin:{remembers:'+',confidence:24},vestara:{remembers:'-',confidence:-24}});
  const before=structuredClone(account);
  migrateContactRelationships(account);
  assert.deepEqual(account,before);
});

test('a training replay cannot seed confidence through a legacy mark on a fresh account',()=>{
  const account={};
  settle(account,[{contactId:'ha_rin',remember:'+'}],clinic,{trainingReplay:true});
  assert.equal(confidenceOf(account,'ha_rin'),0);
});

const seat=(system,id,account={})=>{
  const region=createRegion(),world=region.get(system);
  addPilot(world,id,id,'aurora-standard');
  const pilot=world.pilots.get(id);
  Object.assign(pilot,{docked:true,portId:system+'-port'});
  Object.assign(pilot.account,{credits:5000},account);
  return {region,world,pilot};
};

test('real private offers appear only to qualified seats and the clinic assignment crosses Trusted once',()=>{
  const {region,pilot}=seat('narn','pilot');
  const privateDefs=generateMissionContracts('contact-test',2259,0).filter(def=>def.contract.relationship);
  assert.equal(privateDefs.length,Object.keys(contactPrograms).length);
  const definitions=[...missionDefinitions,...privateDefs];
  const offer=privateDefs.find(def=>def.contract.relationship==='ha_rin');
  const visible=()=>missionSystemView(region,pilot,definitions).offers.some(row=>row.id===offer.id);
  assert.equal(visible(),false);
  settle(pilot.account,[{contactId:'ha_rin',remember:'+'}],missionDefinitions.find(def=>def.id==='ch2-twilight'));
  assert.equal(visible(),true);
  assert.equal(settle(pilot.account,[],offer)[0].after,'trusted');
  assert.deepEqual(settle(pilot.account,[],offer),[]);
});

test('a clinic pilot accepts and settles the real private supply job with a concrete debrief',()=>{
  const region=newRegion(),world=region.get('narn');
  addPilot(world,'p','Clinic pilot','caravan-hauler');
  const pilot=world.pilots.get('p');
  Object.assign(pilot,{docked:true,portId:'narn-port',legalId:'seat:clinic'});
  const offer=generateMissionContracts('clinic-referral',2258,0).find(def=>def.contract.relationship==='ha_rin');
  const definitions=[...missionDefinitions,offer];
  missionSystemView(region,pilot,definitions);
  const order={action:'accept',missionId:offer.id,offerRevision:region.missionGraph.worldRevision};
  assert.equal(missionOrder(region,pilot,order,definitions),false);
  settle(pilot.account,[{contactId:'ha_rin',remember:'+'}],missionDefinitions.find(def=>def.id==='ch2-twilight'));
  assert.ok(missionOrder(region,pilot,{...order,offerRevision:region.missionGraph.worldRevision},definitions),region.missionGraph.notice);
  const objective=offer.nodes[offer.start].objective;
  if(objective.commodityId==='ore')pilot.account.ore=objective.quantity;
  else pilot.account.commodityCargo={[objective.commodityId]:objective.quantity};
  for(let i=0;i<4;i++)advanceMissionSystem(region,1,definitions);
  assert.equal(confidenceOf(pilot.account,'ha_rin'),48,region.missionGraph.notice);
  assert.equal(pilot.account.missionResult.relationships[0].after,'trusted');
  assert.match(pilot.account.missionResult.relationships[0].text,/Narn Frazi license.*standing/);
  assert.equal(pilot.account.missionLicenses?.narn,undefined);
});

test('the authorized port order issues the exact live Frazi license and changes dealer eligibility',()=>{
  const {world,pilot}=seat('narn','pilot',{consequences:{contacts:{ha_rin:{confidence:48}}},missionStanding:{narn:10}});
  const sale=shipSales.find(row=>row.hullId==='frazi');
  assert.equal(eligibleSale(pilot,sale),false);
  let year=2260;
  setWorldAccessContext(world,()=>({year,flags:{}}));
  const claim=id=>serviceOrder(pilot,{id,action:'claimContactLicense',endorsementId:'narn-frazi-license'},world);
  claim(1);
  assert.match(pilot.account.receipt,/current authority/);
  assert.equal(pilot.account.missionLicenses?.narn,undefined);
  year=2262;
  pilot.account.missionStanding.narn=9;
  claim(2);
  assert.match(pilot.account.receipt,/standing 10/);
  pilot.account.missionStanding.narn=10;
  claim(3);
  assert.equal(pilot.account.missionLicenses.narn,sale.level);
  assert.equal(eligibleSale(pilot,sale),true);
  claim(4);
  assert.match(pilot.account.receipt,/already hold/);
  serviceOrder(pilot,{id:5,action:'buyFleetHull',hullId:'frazi'},world);
  assert.ok(pilot.account.parkedShips?.some(ship=>ship.loadoutId===sale.loadoutId),pilot.account.receipt);
  settle(pilot.account,[{contactId:'ha_rin',confidence:-40}],{id:'betrayal-test'});
  assert.equal(confidenceOf(pilot.account,'ha_rin'),8);
  assert.equal(eligibleSale(pilot,sale),true,'issued license survives lost confidence');
});

test('the endorsed armor is visible and purchasable through the existing Copper Exchange outfitter only for the approved pilot',()=>{
  const {world,pilot}=seat('copper_exchange','pilot',{consequences:{contacts:{vestara:{confidence:48}}},missionStanding:{narn:9}});
  const port=ports.find(row=>row.id===pilot.portId);
  const armor=()=>dealerOutfits(pilot,port.services.hangar,port.systemId).find(item=>item.id==='regimePlating');
  const buy=id=>serviceOrder(pilot,{id,action:'buyOutfit',outfitId:'regimePlating'},world);
  assert.equal(armor(),undefined);
  buy(1);
  assert.match(pilot.account.receipt,/unavailable/);
  pilot.account.missionStanding.narn=10;
  const price=armor().price;
  buy(2);
  assert.equal(pilot.account.credits,5000-price,pilot.account.receipt);
  assert.ok(pilot.account.items.some(item=>item.outfitId==='regimePlating'));
});

test('all contact programs resolve their live venue, contract source and faction merchandise',()=>{
  const ids=new Set();
  for(const [id,program] of Object.entries(contactPrograms)){
    const contact=contactById(id),port=ports.find(row=>row.id===program.portId&&row.systemId===program.systemId);
    assert.ok(contact&&port?.services.market,id);
    assert.equal(contractIssuer(port).id,program.issuer,id);
    assert.ok(port.services.bar.venue.contacts.some(row=>row.name===program.giver),id);
    const offer=program.endorsement;
    if(!offer)continue;
    assert.ok(!ids.has(offer.id),offer.id);
    ids.add(offer.id);
    const dealer=ports.find(row=>row.id===offer.portId&&row.systemId===offer.systemId);
    assert.ok(dealer?.services.hangar,offer.id);
    if(offer.kind==='license')assert.ok(shipSales.some(sale=>sale.hullId===offer.hullId&&sale.vendor===offer.vendor&&sale.level===offer.level),offer.id);
    else assert.ok(outfitStock.some(item=>item.id===offer.outfitId&&!item.permit&&item.tier!=='Unique'),offer.id);
  }
});

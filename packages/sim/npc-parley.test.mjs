import assert from 'node:assert/strict';
import test from 'node:test';
import {addPilot,createWorld,tick} from './flight.mjs';
import {negotiateWithdrawal} from './npc-parley.mjs';
import {launchRaider} from './raider-encounters.mjs';
import {withdrawalGateActivity} from './gate-withdrawal.mjs';
import {launchBountyHunters} from './bounty-hunters.mjs';
import {pickupRange} from './encounter-transit.mjs';

function frontier(){
  const world=createWorld('riftwatch');
  for(const id of ['lead','wing'])addPilot(world,id,id);
  const pilot=world.pilots.get('lead');
  launchRaider(world,pilot);
  const [ship]=world.raiders,order={kind:'traffic',id:ship.id};
  return {world,pilot,ship,order};
}
const pay=offer=>({...offer,action:'pay-withdrawal'});

function intercepted(kind){
  const world=createWorld('riftwatch');
  addPilot(world,'p','Pilot');
  const pilot=world.pilots.get('p');
  Object.assign(pilot,{docked:false,jump:null});
  pilot.account.encounterTransit={eventId:'incident',title:'Passage',kind,quantity:1,generation:pilot.account.shipGeneration??0};
  const [ship]=launchBountyHunters(world,pilot,()=>.1,null,{hull:'starfury',employer:'Recovery office',eventId:'incident',subject:kind});
  ship.inTransit=false;
  const order={kind:'traffic',id:ship.id};
  return {world,pilot,ship,order};
}

for(const kind of ['passenger','cargo'])test(kind+' surrender needs a current quote and a nearby interceptor',()=>{
  const {world,pilot,ship,order}=intercepted(kind);
  Object.assign(pilot,{x:ship.x+pickupRange+1,y:ship.y,z:ship.z});
  const before=structuredClone(pilot.account);
  const hail=negotiateWithdrawal(world,pilot,order,100);
  assert.match(hail.line,/within 350 m/);
  const surrender={...hail.withdrawalOffer,action:'surrender-transfer'};
  const blocked=negotiateWithdrawal(world,pilot,surrender,101);
  assert.match(blocked.line,/within 350 m/);
  assert.ok(blocked.withdrawalOffer.eventId);
  assert.deepEqual(pilot.account,before);
  assert.equal(ship.withdrawal,undefined);
  pilot.x=ship.x+pickupRange;
  assert.match(negotiateWithdrawal(world,pilot,surrender,30100).line,/fresh quote/);
  assert.deepEqual(pilot.account,before);
  const fresh=negotiateWithdrawal(world,pilot,order,30101).withdrawalOffer;
  assert.match(negotiateWithdrawal(world,pilot,{...fresh,action:'surrender-transfer'},30102,()=>{throw Error('save');}).line,/manifest is unchanged/);
  assert.deepEqual(pilot.account,before);
  assert.equal(ship.withdrawal,undefined);
  assert.match(negotiateWithdrawal(world,pilot,{...fresh,action:'surrender-transfer'},30103).line,/handed over/);
  assert.equal(pilot.account.encounterTransit,undefined);
  assert.equal(pilot.account.credits,before.credits);
  assert.equal(ship.withdrawal,'approach');
});

test('interceptor payment remains available remotely while the transfer stays aboard',()=>{
  const {world,pilot,ship,order}=intercepted('cargo');
  Object.assign(pilot,{x:ship.x+20000,y:ship.y,z:ship.z});
  pilot.account.credits=500;
  const lot=structuredClone(pilot.account.encounterTransit);
  const quote=negotiateWithdrawal(world,pilot,order,100).withdrawalOffer;
  assert.match(negotiateWithdrawal(world,pilot,pay(quote),101).line,/received/);
  assert.deepEqual(pilot.account.encounterTransit,lot);
  assert.equal(pilot.account.credits,500-quote.price);
});

test('quotes require an eligible encounter, a matching seat, sufficient credits and valid terms',()=>{
  const {world,pilot,ship,order}=frontier();
  const wing=world.pilots.get('wing'),balance=pilot.account.credits;
  const {withdrawalOffer:quote}=negotiateWithdrawal(world,pilot,order,100);
  for(const terms of [{...quote,price:0},{...quote,systemId:'epsilon'}]) assert.match(negotiateWithdrawal(world,pilot,pay(terms),101).line,/No credits/);
  assert.match(negotiateWithdrawal(world,wing,pay(quote),101).line,/No credits/);
  assert.match(negotiateWithdrawal(world,pilot,pay(quote),31001).line,/fresh quote/);
  const fresh=negotiateWithdrawal(world,pilot,order,31002).withdrawalOffer;
  assert.match(negotiateWithdrawal(world,pilot,pay(fresh),31003,()=>{throw Error('save unavailable');}).line,/could not be recorded/);
  assert.equal(pilot.account.credits,balance);
  assert.equal(ship.aggressor,pilot.id);
  pilot.account.credits=0;
  assert.match(negotiateWithdrawal(world,pilot,pay(fresh),31004).line,/Transfer declined/);
  pilot.x=ship.x+1900;
  assert.match(negotiateWithdrawal(world,pilot,pay(fresh),31005).line,/Transfer declined/);
  assert.equal(ship.withdrawal,undefined);
});

test('withdrawal credits can be quoted and paid across the system, but an old quote cannot cross systems',()=>{
  const {world,pilot,ship,order}=frontier();
  pilot.account.credits=500;pilot.x=ship.x+30000;pilot.y=ship.y+5000;
  const quote=negotiateWithdrawal(world,pilot,order,100).withdrawalOffer;
  assert.ok(quote,'a remote hostile ship can quote terms');
  pilot.x=ship.x-30000;
  const balance=pilot.account.credits;
  assert.match(negotiateWithdrawal(world,pilot,pay(quote),101).line,/received/);
  assert.equal(pilot.account.credits,balance-quote.price);
  assert.equal(ship.withdrawal,'approach');

  const other=frontier(),newWorld=createWorld('epsilon');
  other.pilot.account.credits=500;
  const oldQuote=negotiateWithdrawal(other.world,other.pilot,other.order,200).withdrawalOffer;
  other.world.pilots.delete(other.pilot.id);
  assert.equal(negotiateWithdrawal(other.world,other.pilot,pay(oldQuote),201),undefined,'pilot is no longer in the quoted system');
  newWorld.pilots.set(other.pilot.id,other.pilot);newWorld.raiders.push(other.ship);
  assert.match(negotiateWithdrawal(newWorld,other.pilot,pay(oldQuote),202).line,/fresh quote/);
  assert.equal(other.pilot.account.credits,500);assert.equal(other.ship.withdrawal,undefined);
});

test('paid interceptor stops firing, can still be disabled and boards the gate only after charging',()=>{
  const {world,pilot,ship,order}=frontier();
  const {withdrawalOffer:quote}=negotiateWithdrawal(world,pilot,order);
  const balance=pilot.account.credits;
  assert.match(negotiateWithdrawal(world,pilot,pay(quote)).line,/received/);
  assert.equal(ship.aggressor,null);
  assert.equal(pilot.account.credits,balance-quote.price);
  assert.match(negotiateWithdrawal(world,pilot,pay(quote)).line,/already/);
  assert.equal(pilot.account.credits,balance-quote.price);
  const start={x:ship.x,z:ship.z};
  pilot.docked=true;
  for(let i=0;i<6;i++)tick(world,.05);
  assert.notEqual(ship.z,start.z);
  ship.disabled=true;
  const phase=ship.withdrawal;
  const disabledAt={x:ship.x,y:ship.y,z:ship.z};
  tick(world,.05);
  assert.notDeepEqual({x:ship.x,y:ship.y,z:ship.z},disabledAt,'disabled ship retains momentum');
  for(let i=0;i<139;i++){
    tick(world,.05);
    assert.equal(ship.withdrawal,phase,'disabled ships cannot advance their withdrawal');
    assert.equal(world.shots.some(shot=>shot.ownerId===ship.id),false,'paid interceptor holds fire');
  }
  const stopped={x:ship.x,y:ship.y,z:ship.z};
  for(let i=0;i<20;i++)tick(world,.05);
  assert.deepEqual({x:ship.x,y:ship.y,z:ship.z},stopped,'drift ends after braking');
  assert.equal(ship.withdrawal,phase);
  assert.equal(world.shots.some(shot=>shot.ownerId===ship.id),false);
  assert.equal(world.raiders[0],ship);
  ship.disabled=false;
  let charged=false,opened=false;
  for(let i=0;i<1900 && world.raiders.includes(ship);i++){
    tick(world,.05);
    const activity=withdrawalGateActivity(world);
    if(activity?.phase==='charging')charged=true;
    if(activity?.phase==='open')opened=true;
  }
  assert.equal(charged && opened,true);
  assert.equal(world.raiders.includes(ship),false);
});

test('military defenders and named prize captains refuse a payoff',()=>{
  const world=createWorld('new_harbor');
  addPilot(world,'p','Pilot');
  const pilot=world.pilots.get('p');
  assert.match(negotiateWithdrawal(world,pilot,{kind:'targets',id:'harbor-pirate'}).line,/reputation/);
  world.traffic.push({kind:'patrol',id:'patrol',name:'Patrol',aggressor:pilot.id});
  assert.match(negotiateWithdrawal(world,pilot,{kind:'traffic',id:'patrol'}).line,/under orders/);
});


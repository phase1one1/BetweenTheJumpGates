import assert from 'node:assert/strict';
import test from 'node:test';
import {createAcquisitionTracker} from './acquisition-feed.mjs';
import {addPilot,createWorld} from '../../packages/sim/flight.mjs';
import {boardPirate,resolvePrizeDamage,advanceBoarding,BOARDING_CHANNEL_MS} from '../../packages/sim/boarding.mjs';
import {lootOrder} from '../../packages/sim/boarding-loot.mjs';
import {serviceOrder} from '../../packages/sim/port-services.mjs';
import {attachRewardLedger} from '../server/reward-ledger.mjs';

test('boarding credits announce immediately while cargo and equipment announce only after transfer',()=>{
  const w=createWorld('new_harbor');
  attachRewardLedger(new Map([[w.systemId,w]]),Buffer.alloc(32));
  addPilot(w,'a','A');addPilot(w,'b','B');
  const [a,b]=w.pilots.values(),trackers=[createAcquisitionTracker(),createAcquisitionTracker()];
  const ship={id:'merchant',kind:'freighter',hullId:'bulk-freighter',name:'Iron Wharf',x:3000,y:0,z:0,
    hull:10,maxHull:100,cargoStock:7,creditStock:51,manifest:{id:'machine-spares'}};
  w.traffic.push(ship);w.randomPrize=()=>0;
  for(const [i,p] of [a,b].entries()){
    Object.assign(p,{x:ship.x,y:0,z:0});p.account.crates=i?13:0;
    assert.deepEqual(trackers[i].observe(p),[]);
  }
  resolvePrizeDamage(w,ship,ship.maxHull);
  boardPirate(w,a,{action:'plunder',targetId:ship.id},0);
  advanceBoarding(w,undefined,BOARDING_CHANNEL_MS);
  for(const [i,p] of [a,b].entries()){
    const observer=trackers[i];
    p.account.pendingLoot=p.account.rewardLedger.pending.map(c=>({...c,portName:'New Harbor Exchange'}));
    const gains=observer.observe(p);
    assert.equal(gains.find(g=>g.key==='credits').count,288); // (525 heavy-hull bonus + 51 purse) split two ways
    assert.equal(gains.length,1);
    assert.deepEqual(observer.observe(p),[]);
    const cargo=lootOrder(w,p,{action:'takeLoot',targetId:ship.id,revision:ship.lootManifest.revision,commodityId:'machine-spares',quantity:1});
    assert.equal(cargo,i===0);
    const cargoGains=observer.observe(p);
    assert.equal(cargoGains[0]?.name,i===0?'Machine spares':undefined);
    const item=ship.lootManifest.items.find(item=>ship.lootOwners[item.id]===p.id);
    assert.ok(lootOrder(w,p,{action:'takeLoot',targetId:ship.id,revision:ship.lootManifest.revision,itemId:item.id}));
    assert.deepEqual(observer.observe(p).map(g=>g.name),[p.account.items[0].name]);
    assert.deepEqual(observer.observe(p),[]);

  }
});

test('outfitter acquisitions stay quiet, and changing sessions never replays a saved inventory',()=>{
  const w=createWorld();addPilot(w,'pilot','Pilot');
  const p=w.pilots.get('pilot'),tracker=createAcquisitionTracker();
  Object.assign(p,{docked:true,portId:'station'});tracker.observe(p);
  serviceOrder(p,{id:1,action:'buyOutfit',outfitId:'vernierJets'},w);
  assert.ok(p.account.items.length);
  assert.deepEqual(tracker.observe(p,true),[]);
  assert.deepEqual(tracker.observe(p,false),[]);
  tracker.reset();assert.deepEqual(tracker.observe(p),[]);
  p.account.ore=2;
  assert.deepEqual(tracker.observe(p).map(({name,count})=>[name,count]),[['Ore',2]]);
  p.account.credits-=10;
  assert.deepEqual(tracker.observe(p),[]);
});

test('moving equipment or credits out of old trade escrow does not create a new pickup',()=>{
  const tracker=createAcquisitionTracker();
  const item={id:'test',name:'Focus',rarity:'Rare'};
  const p={id:'pilot',account:{credits:38,tradeEscrow:{credits:42,item}}};
  tracker.observe(p);
  p.account={credits:80,items:[item]};
  assert.deepEqual(tracker.observe(p),[]);
});

test('a mission result shows its own pay and prize, so no pop-up covers it or names the prize',()=>{
  const tracker=createAcquisitionTracker(),pilot={id:'p',account:{credits:100,items:[]}};
  tracker.observe(pilot);
  pilot.account={credits:520,items:[{id:'prize',name:'Red Hill Carapace',rarity:'Unique'}],missionResult:{runId:'run-1',items:[{id:'prize',prize:{}}]}};
  assert.deepEqual(tracker.observe(pilot),[]);
  pilot.account={...pilot.account,credits:560};
  assert.deepEqual(tracker.observe(pilot).map(row=>[row.key,row.count]),[['credits',40]],'later pay is announced as before');
});

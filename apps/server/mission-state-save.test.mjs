import {pilotTrainingXpForLevel} from '../../packages/sim/pilot-training.mjs';
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {randomBytes} from 'node:crypto';
import {rmSync} from 'node:fs';
import {openSortieSave,saveSeatKey} from './sortie-save.mjs';
import {createRegion,locate} from '../../packages/sim/regional.mjs';
import {initializeMissionSystem,missionOrder,advanceMissionSystem,missionSystemView} from '../../packages/sim/mission-system.mjs';

const config={id:'pinned-operation',version:1,brief:testBrief,kind:'campaign',title:'A saved operation',contact:{name:'Dispatcher',role:'Dispatcher',systemId:'epsilon',portId:'station'},premise:'A physical shipment survives updates.',stakes:'The real carrier can lose it.',requirements:{minYear:2259},start:'carry',rewards:{credits:70,failureCredits:0,rewardFamily:'thrusters',odds:{Regular:0,Rare:100,Unique:0},licenses:[{vendor:'narn',level:2}]},nodes:{
 carry:{title:'Load the shipment',text:'Carry the real machinery.',objective:{type:'choice'},choices:[{id:'load',label:'Load',consequence:'One hold unit is used.',next:'delivery',effects:[{type:'cargo',id:'saved-packet',name:'Machinery',quantity:1}]}]},
 delivery:{title:'Deliver to Kilo',text:'The carrier must dock at Kilo.',objective:{type:'deliver',cargo:'saved-packet',systemId:'epsilon',portId:'surface'},onSuccess:'report',onFailure:'failure'},
 report:{title:'Record the result',text:'The choice survives a content update.',objective:{type:'choice'},choices:[{id:'original',label:'File original report',consequence:'Prices change.',next:'success',effects:[{type:'price',systemId:'epsilon',commodityId:'machine-spares',multiplier:1.2}]}]}
}};

test('saved active definition and physical cargo survive catalog replacement without resetting legacy accounts',()=>{
 const name='mission-save-'+randomBytes(6).toString('hex'),key=saveSeatKey(randomBytes(32).toString('hex'));
 let save=openSortieSave(name),region=createRegion();attachRewardLedger(region,Buffer.alloc(32,31));
 const join=id=>{assert.ok(save.join(region,id,key,'Carrier','meridian-courier'));return locate(region,id).pilots.get(id);};
 try{
  let p=join('old');Object.assign(p,{docked:true,portId:'station'});p.account.credits=943;p.account.job='outbound';p.account.prizeCargo=2;
  initializeMissionSystem(region,[config]);region.missionGraph.year=2259;
  const commit=()=>save.commit(region);
  assert.ok(missionOrder(region,p,{action:'accept',missionId:config.id},[config],commit));let run=region.missionGraph.runs[0];
  assert.ok(missionOrder(region,p,{action:'choose',runId:run.id,choiceId:'load'},[config],commit));assert.ok(p.account.missionCargo);
  const runId=run.id;save.leave(region,p.id);save.close();save=openSortieSave(name);region=createRegion();save.restore(region);attachRewardLedger(region,Buffer.alloc(32,31));p=join('new');run=region.missionGraph.runs[0];
  const changed=structuredClone(config);changed.version=2;changed.nodes.report.choices[0].id='replacement';
  initializeMissionSystem(region,[changed]);assert.equal(run.id,runId);assert.equal(run.definitionSnapshot.version,1);assert.equal(p.account.missionCargo.id,'saved-packet');assert.equal(p.account.credits,943);assert.equal(p.account.job,'outbound');assert.equal(p.account.prizeCargo,2);assert.equal(region.missionGraph.year,2259);
  Object.assign(p,{docked:true,portId:'surface'});advanceMissionSystem(region,.1,[changed],commit);assert.equal(run.node,'report');
  assert.ok(missionOrder(region,p,{action:'choose',runId:run.id,choiceId:'original'},[changed],commit));assert.equal(p.account.credits,1013);assert.equal(run.stage,'success');
  save.leave(region,p.id);save.close();save=openSortieSave(name);region=createRegion();save.restore(region);attachRewardLedger(region,Buffer.alloc(32,31));p=join('again');
  assert.equal(p.account.credits,1013);assert.equal(p.account.missionReceipts.length,1);assert.equal(p.account.items.length,1);assert.equal(p.account.items[0].rarity,'Rare');assert.equal(p.account.missionLicenses.narn,2);assert.equal(region.get('epsilon').missionPrices['machine-spares'],1.2);assert.equal(region.missionGraph.year,2259);
  advanceMissionSystem(region,.1,[changed],commit);assert.equal(p.account.credits,1013);
 }finally{save.close();rmSync(new URL('../../.toolchain/dev-sessions/sortie-'+name+'.sqlite',import.meta.url),{force:true});}
});
import {applyMissionEffect} from '../../packages/sim/mission-scenarios.mjs';

test('an offline pilot whose berth was destroyed returns at a safe live port with possessions intact',()=>{
 const name='mission-berth-'+randomBytes(6).toString('hex'),key=saveSeatKey(randomBytes(32).toString('hex'));
 let save=openSortieSave(name),region=createRegion();attachRewardLedger(region,Buffer.alloc(32,31));
 try{
  assert.ok(save.join(region,'absent',key,'Returning captain','meridian-courier'));let pilot=locate(region,'absent').pilots.get('absent');Object.assign(pilot,{docked:true,portId:'surface'});pilot.account.credits=733;
  save.leave(region,pilot.id);locate(region,pilot.id).pilots.delete(pilot.id);
  // The berth is destroyed while this seat is offline (the outpost mission effect was removed in E10; the world can still lose a site).
  region.missionGraph={year:2258,flags:{}};
  const kilo=region.get('epsilon').sites.find(site=>site.id==='surface');kilo.destroyed=true;kilo.missionPreviousKind=kilo.kind;kilo.kind='wreck';save.commit(region);save.close();
  save=openSortieSave(name);region=createRegion();save.restore(region);attachRewardLedger(region,Buffer.alloc(32,31));assert.ok(save.join(region,'returned',key,'Returning captain','meridian-courier'));pilot=locate(region,'returned').pilots.get('returned');
  assert.equal(pilot.account.credits,733);assert.equal(pilot.docked,true);assert.equal(pilot.portId,'station');assert.match(pilot.account.receipt,/previous berth was lost/);assert.equal(region.get('epsilon').sites.find(site=>site.id==='surface').destroyed,true);
 }finally{save.close();rmSync(new URL('../../.toolchain/dev-sessions/sortie-'+name+'.sqlite',import.meta.url),{force:true});}
});
import {attachRewardLedger} from './reward-ledger.mjs';
import {addPilot} from '../../packages/sim/flight.mjs';
import {serviceOrder} from '../../packages/sim/port-services.mjs';
import {eligibleSale,licenseLevel} from '../../packages/sim/faction-duty.mjs';
import {shipSales} from '../../packages/sim/flight-content.mjs';
import {testBrief} from '../../packages/sim/test-brief.mjs';

test('mission equipment is delivered in flight or retained for collection by actual mass and only once per pilot',()=>{
 const region=createRegion(),world=region.get('epsilon');attachRewardLedger(region,Buffer.alloc(32,71));
 for(const id of ['free','full']){addPilot(world,id,id);Object.assign(world.pilots.get(id),{legalId:id,docked:true,portId:'station'});}
 const free=world.pilots.get('free'),full=world.pilots.get('full');full.account.items=[{id:'ballast',category:'outfit',massKg:100000}];
 const definition=structuredClone(config);definition.start='report';definition.nodes={report:definition.nodes.report};definition.requirements={};definition.rewards={credits:70,rewardFamily:'thrusters',odds:{Regular:0,Rare:100,Unique:0},licenses:[{vendor:'narn',level:2}]};
 initializeMissionSystem(region,[definition]);missionOrder(region,free,{action:'accept',missionId:definition.id},[definition]);const run=region.missionGraph.runs[0];missionOrder(region,full,{action:'join',runId:run.id},[definition]);
 free.docked=false;full.docked=false;
 assert.ok(missionOrder(region,free,{action:'choose',runId:run.id,choiceId:'original'},[definition]));
 assert.equal(free.account.items.length,1);assert.equal(free.account.items[0].rarity,'Rare');assert.equal(free.account.rewardLedger.pending.length,0);assert.equal(free.account.lastLootDelivery.length,1);
 assert.equal(full.account.items.length,1);assert.equal(full.account.rewardLedger.pending.length,1);assert.equal(full.account.rewardLedger.pending[0].destination,'station');assert.equal(full.account.rewardLedger.pending[0].item.rarity,'Rare');assert.notEqual(full.account.rewardLedger.pending[0].item.id,free.account.items[0].id);
 assert.equal(full.account.missionLicenses.narn,2);assert.equal(full.account.factions,undefined);
 full.account.items=[];full.docked=true;world.claimLoot(full);world.claimLoot(full);advanceMissionSystem(region,.1,[definition]);assert.equal(full.account.items.length,1);assert.equal(full.account.rewardLedger.pending.length,0);assert.equal(full.account.missionReceipts.length,1);
});

test('new personal licenses unlock actual alien dealers without manufacturing legacy mission completion',()=>{
 const region=createRegion(),world=region.get('epsilon');addPilot(world,'buyer','Buyer');const p=world.pilots.get('buyer');p.account.credits=10000;p.account.missionLicenses={centauri_prime:2,narn:2,minbar:4,zhabar:2};
 let order=1;
 for(const hull of ['sentri','frazi','flyer','sky_serpent','nial']){
  const sale=shipSales.find(entry=>entry.hullId===hull),vendor=region.get(sale.vendor);for(const area of region.values())area.pilots.delete(p.id);vendor.pilots.set(p.id,p);Object.assign(p,{docked:true,portId:sale.vendor+'-port'});
  if(hull==='nial'){
   assert.equal(eligibleSale(p,sale),false,'licence alone does not meet the pilot level requirement');
   p.account.training={xp:pilotTrainingXpForLevel(10),ranks:{},revision:0,cooldowns:{}};
  }
  assert.equal(eligibleSale(p,sale),true);serviceOrder(p,{id:order++,action:'buyFleetHull',hullId:hull},vendor);assert.ok(p.account.parkedShips.some(ship=>ship.loadoutId===sale.loadoutId));
 }
 assert.equal(p.account.factions,undefined);p.account.missionLicenses.minbar=0;assert.equal(licenseLevel(p.account,'minbar'),0);
 p.account.missionReceipts=[{missionId:'ch5-objects-at-rest',outcome:'success',choices:['who']}];assert.equal(licenseLevel(p.account,'minbar'),4);
 p.account.missionReceipts=[{missionId:'ch5-objects-at-rest',outcome:'success',choices:['bought']}];assert.equal(licenseLevel(p.account,'minbar'),0);
});

test('saved legacy and speaker-bearing pins reconnect without inheriting new catalog speakers',()=>{
 for(const hasSpeaker of [false,true]){
  const name='speaker-pin-'+randomBytes(6).toString('hex'),key=saveSeatKey(randomBytes(32).toString('hex'));let save=openSortieSave(name),region=createRegion();
  const original=structuredClone(config);original.requirements={};if(hasSpeaker)original.nodes.carry.speaker={name:'Original guest',role:'Recorded witness',channel:'message'};
  try{
   assert.ok(save.join(region,'before',key,'Pilot','meridian-courier'));let pilot=locate(region,'before').pilots.get('before');Object.assign(pilot,{docked:true,portId:'station'});initializeMissionSystem(region,[original]);assert.ok(missionOrder(region,pilot,{action:'accept',missionId:original.id},[original],()=>save.commit(region)));
   save.leave(region,pilot.id);save.close();save=openSortieSave(name);region=createRegion();save.restore(region);assert.ok(save.join(region,'after',key,'Pilot','meridian-courier'));pilot=locate(region,'after').pilots.get('after');
   const changed=structuredClone(original);changed.nodes.carry.speaker={name:'New catalog guest',role:'Different role',channel:'local'};
   const view=missionSystemView(region,pilot,[changed]);assert.deepEqual(view.active.speaker,hasSpeaker?original.nodes.carry.speaker:undefined);
  }finally{save.close();rmSync(new URL('../../.toolchain/dev-sessions/sortie-'+name+'.sqlite',import.meta.url),{force:true});}
 }
});

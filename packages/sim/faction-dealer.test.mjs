import test from 'node:test';
import assert from 'node:assert/strict';
import {createRegion} from './regional.mjs';
import {addPilot} from './flight.mjs';
import {portById,serviceOrder} from './port-services.mjs';
import {dealerLots,outfitAvailable} from './ship-shop.mjs';
import {dealerSummary,lockedOutfits,dealerHonorLots,dealerHonorStatus,factionHonors} from './faction-dealer.mjs';
import {sponsoredStock,sponsorFor} from './faction-benefits.mjs';
import {getFittingOutfit,outfitStock} from './flight-content.mjs';
import {gradeOfOutfit,hardwareInstalled} from './hardware-inventory.mjs';

const day=86400000;
const pilotFor=(port,faction,points)=>({portId:port.id,account:{missionStanding:{[faction]:points}}});
const item=id=>outfitStock.find(o=>o.id===id);

test('each real supplier unlocks local stock at the advertised standing, subject to embargo',()=>{
  for(const {faction,port:id,item:key,required} of sponsoredStock){
    const port=portById.get(id),{hangar}=port.services;
    const before=pilotFor(port,faction,required-1),after=pilotFor(port,faction,required);
    const locked=lockedOutfits(before,port).find(o=>o.outfitId===key);
    assert.equal(locked?.required,required,key);
    assert.equal(locked.price,item(key).price);
    assert.equal(sponsorFor(after,key),locked.name);
    assert.ok(!outfitAvailable(before,hangar,port.systemId,item(key),{}),key);
    assert.ok(outfitAvailable(after,hangar,port.systemId,item(key),{}),key);
    assert.ok(!outfitAvailable(after,{...hangar,missionStock:{outfits:{[key]:0}}},port.systemId,item(key),{}));
  }
});
test('hostile dealers retain basics, mission stock and service access',()=>{
  const port=portById.get('narn-port'),{hangar}=port.services,p=pilotFor(port,'narn',-30);
  const can=(id,stock)=>outfitAvailable(p,{...hangar,missionStock:{outfits:stock}},port.systemId,item(id),{});
  assert.ok(can('laserHead')&&can('courierDrive'));
  assert.ok(!can('railgun')&&can('railgun',{railgun:1}));
  assert.ok(!can('phaseDrive',{phaseDrive:true}));
  assert.ok(lockedOutfits(p,port).some(row=>row.outfitId==='railgun'&&row.required===-29));
  assert.deepEqual(dealerLots({},port,p,0),[]);
});
test('trusted and allied stock previews match real hardware and prices at each participating dealer',()=>{
  for(const [id,faction] of [['narn-port','narn'],['zhabar-port','drazi'],['sol-port','earth'],
    ['centauri_prime-port','centauri'],['minbar-port','minbari'],['harbor','civilian'],['minbar-port','ranger']]){
    const port=portById.get(id);
    assert.equal(dealerSummary({},port).faction,faction==='ranger'?'minbari':faction);
    for(const required of [40,75]){
      const before=pilotFor(port,faction,required-1),after=pilotFor(port,faction,required);
      const isOffer=row=>row.faction===faction&&row.required===required;
      const locked=lockedOutfits(before,port).find(row=>isOffer(row)&&gradeOfOutfit(row.outfitId)?.rarity==='Rare');
      assert.ok(locked,id);
      assert.ok(!dealerLots({},port,before,0).some(isOffer));
      after.portId='station'; // A remote chart uses the destination, not the pilot's berth.
      const lot=dealerLots({},port,after,0).find(isOffer);
      assert.equal(lot.outfitId,locked.outfitId);
      assert.equal(lot.price,locked.price);
      const gear=getFittingOutfit(lot.outfitId);
      assert.ok(gear.stat!==gear.baseStat&&gear.rarity==='Rare');
      assert.ok(!dealerLots({missionStock:{outfits:{[gear.baseOutfitId]:0}}},port,after,0).some(isOffer));
    }
  }
});
test('stock rolls persist across visits, reputation increases and sales of the other slot',()=>{
  const port=portById.get('sol-port');
  const random=(standing,time,world={})=>dealerLots(world,port,pilotFor(port,'earth',standing),time).filter(o=>!o.faction);
  let pair,single;
  for(let i=0;i<120&&!pair;i++){
    const time=i*day;
    single=random(40,time);
    const both=random(89,time);
    if(single.length===1&&single[0].slot!==port.id&&both.length===2)pair=both;
  }
  assert.ok(pair);
  const [first,second]=pair;
  assert.deepEqual(single,[second]);
  const sold={soldConsignments:{[port.id]:first.day}};
  assert.deepEqual(random(89,first.day*day+200,sold),[second]);
  assert.deepEqual(random(89,first.day*day+200),pair);
  assert.deepEqual(random(90,first.day*day+200),[first]);
  assert.notEqual(first.outfitId,second.outfitId);
  assert.deepEqual(random(90,first.day*day,{tradeRestricted:true}),[]);
});
test('home requisitions replace only the second roll and always offer distinct, eligible Rare equipment',()=>{
  for(const [id,faction] of [['narn-port','narn'],['zhabar-port','drazi'],['sol-port','earth'],
    ['centauri_prime-port','centauri'],['minbar-port','minbari'],['harbor','civilian'],['minbar-port','ranger']]){
    const port=portById.get(id),pilot=pilotFor(port,faction,90),before=pilotFor(port,faction,89);
    const summary=dealerSummary(pilot,port);
    assert.ok(summary.requisition);
    assert.equal(summary.slots,1);
    assert.equal(summary.chance,faction==='ranger'?.05:.5);
    assert.ok(!dealerSummary(before,port).requisition);
    for(let i=0;i<100;i++){
      const lots=dealerLots({},port,pilot,i*day),choices=lots.filter(l=>l.required===90);
      assert.ok(choices.length>=2&&choices.length<=3,faction);
      assert.equal(new Set(lots.map(l=>l.id)).size,lots.length);
      assert.equal(new Set(lots.map(l=>gradeOfOutfit(l.outfitId).id)).size,lots.length);
      assert.ok(lots.every(l=>l.faction||l.slot===id));
      assert.deepEqual(lots.filter(l=>l.required&&l.required<90),dealerLots({},port,before,i*day).filter(l=>l.required));
      for(const l of choices){
        assert.equal(l.slot,id+':2');
        assert.equal(l.faction,faction);
        assert.equal(getFittingOutfit(l.outfitId).rarity,'Rare');
        assert.ok(l.price>0);
      }
    }
  }
  const station=portById.get('station'),visitor=pilotFor(station,'civilian',90);
  assert.equal(dealerSummary(visitor,station).slots,2);
  assert.ok(!dealerSummary(visitor,station).requisition);
  const minbar=portById.get('minbar-port'),both=pilotFor(minbar,'ranger',90);
  both.account.missionStanding.minbari=90;
  const choices=dealerLots({},minbar,both,0).filter(l=>l.required===90);
  assert.equal(new Set(choices.map(l=>l.slot)).size,1);
  assert.deepEqual(new Set(choices.map(l=>l.faction)),new Set(['ranger','minbari']));
  both.account.missionStanding.minbari=-30;
  assert.deepEqual(dealerLots({},minbar,both,0),[]);
});

test('a shared sale closes every second-slot offer across pilots and standing changes until midnight',()=>{
  const world=createRegion().get('sol'),port=portById.get('sol-port');
  let now=0;
  world.clock=()=>now;
  const join=(id,earth)=>{
    addPilot(world,id,id,'aurora-standard');
    const pilot=world.pilots.get(id);
    Object.assign(pilot,{docked:true,portId:port.id});
    Object.assign(pilot.account,{credits:2000,missionStanding:{earth}});
    return pilot;
  };
  const buyer=join('buyer',90),other=join('other',89);
  const second=p=>dealerLots(world,port,p).filter(l=>l.slot===port.id+':2');
  let order=0;
  const buy=(pilot,lot)=>serviceOrder(pilot,{action:'buyConsignment',itemId:lot.id,id:++order},world);
  for(let i=0;i<100&&!second(other).length;i++)now+=day;
  const [random]=second(other),[choice,alternative]=second(buyer);
  assert.ok(random&&choice&&alternative);
  buy(other,choice);
  buy(buyer,random);
  const grade=gradeOfOutfit(choice.outfitId);
  world.missionStock={outfits:{[grade.baseOutfitId]:1,[grade.id]:0},hulls:{}};
  buy(buyer,choice);
  assert.equal(buyer.account.credits,2000);
  world.missionStock.outfits[grade.id]=1;
  buy(buyer,choice);
  assert.equal(buyer.account.credits,2000-choice.price,buyer.account.receipt);
  assert.equal(buyer.account.items.find(item=>item.id===choice.id)?.outfitId,choice.outfitId);
  assert.equal(world.missionStock.outfits[grade.id],0);
  assert.equal(world.missionStock.outfits[grade.baseOutfitId],0);
  world.missionStock=undefined;
  buy(other,random);
  other.account.missionStanding.earth=90;
  buy(other,alternative);
  assert.equal(other.account.credits,2000);
  assert.deepEqual(second(other),[]);
  now+=day;
  assert.ok(second(other).length>=2);
  other.account.missionStanding.earth=89;
  for(let i=0;i<100&&!second(other).length;i++)now+=day;
  const [next]=second(other);
  buy(other,next);
  assert.equal(other.account.credits,2000-next.price);
  other.account.missionStanding.earth=90;
  assert.deepEqual(second(other),[]);
  assert.deepEqual(second(buyer),[]);
});
test('only eligible pilots can buy the quoted unit once per day, consuming any mission limit',()=>{
  const world=createRegion().get('sol'),port=portById.get('sol-port');
  world.clock=()=>day;
  const join=id=>{
    addPilot(world,id,id,'aurora-standard');
    const p=world.pilots.get(id);
    Object.assign(p,{docked:true,portId:port.id});
    Object.assign(p.account,{credits:2000,missionStanding:{earth:75}});
    return p;
  };
  const p=join('owner'),other=join('other'),a=p.account;
  const lots=()=>dealerLots(world,port,p);
  const lot=lots().find(row=>row.required===75);
  assert.ok(lot);
  const buy=(pilot,id,itemId=lot.id)=>serviceOrder(pilot,{action:'buyConsignment',id,itemId},world);
  a.missionStanding.earth=74;
  buy(p,1);
  a.missionStanding.earth=75;
  buy(p,2,dealerLots(world,port,p,0).find(row=>row.required===75).id);
  world.missionStock={outfits:{pulseHead:0},hulls:{}};
  buy(p,3);
  assert.equal(a.credits,2000);
  world.missionStock.outfits.pulseHead=1;
  buy(p,4);
  assert.equal(a.credits,2000-lot.price,a.receipt);
  assert.equal(world.missionStock.outfits.pulseHead,0);
  const owned=a.items.find(i=>i.id===lot.id);
  assert.deepEqual(owned.affixes,lot.affixes);
  world.missionStock.outfits.pulseHead=1;
  buy(other,1);
  assert.equal(other.account.credits,2000);
  a.missionStanding.earth=-60;
  assert.deepEqual(lots(),[]);
  assert.ok(a.items.includes(owned));
  serviceOrder(p,{action:'fitItem',id:5,itemId:owned.id},world);
  assert.ok(hardwareInstalled(a,owned.id),a.receipt);
  assert.ok(dealerLots(world,port,other,day*2).some(o=>o.required===75));
});

test('each home supplier offers two ordinary Unique awards at +100 alongside the +90 Rare choice',()=>{
  const homes={narn:'narn-port',drazi:'zhabar-port',earth:'sol-port',centauri:'centauri_prime-port',
    minbari:'minbar-port',civilian:'harbor',ranger:'minbar-port'};
  assert.deepEqual(Object.keys(factionHonors).sort(),Object.keys(homes).sort());
  for(const [faction,id] of Object.entries(homes)){
    const port=portById.get(id),pilot=pilotFor(port,faction,99);
    const requisition=dealerLots({},port,pilot,0);
    assert.ok(requisition.some(row=>row.required===90),faction);
    assert.deepEqual(dealerHonorLots({},port,pilot),[]);
    pilot.account.missionStanding[faction]=100;
    assert.deepEqual(dealerLots({},port,pilot,0),requisition);
    assert.equal(dealerHonorStatus(pilot,port).find(row=>row.faction===faction).standing,100);
    const lots=dealerHonorLots({},port,pilot);
    assert.equal(lots.length,2,faction);
    assert.equal(new Set(lots.map(lot=>lot.outfitId)).size,2);
    for(const lot of lots){
      assert.equal(lot.faction,faction);
      assert.equal(lot.honor,factionHonors[faction].name);
      assert.equal(lot.price,0);
      const grade=gradeOfOutfit(lot.outfitId);
      assert.equal(grade.rarity,'Unique');
      assert.equal(grade.permit,undefined);
      assert.ok(getFittingOutfit(lot.outfitId));
      assert.ok(!dealerHonorLots({missionStock:{outfits:{[grade.baseOutfitId]:0}}},port,pilot).includes(lot));
      assert.ok(!dealerHonorLots({missionStock:{outfits:{[grade.id]:0}}},port,pilot).includes(lot));
    }
    assert.deepEqual(dealerHonorLots({},portById.get('station'),pilot),[]);
  }
});

test('a shared home berth gives separate lifetime choices to Minbari and Ranger allies',()=>{
  const port=portById.get('minbar-port'),world=createRegion().get(port.systemId);
  addPilot(world,'ally','Ally','meridian-courier');
  const pilot=world.pilots.get('ally');
  Object.assign(pilot,{portId:port.id,docked:true});
  Object.assign(pilot.account,{missionStanding:{minbari:100,ranger:100},credits:0});
  const [minbari,otherMinbari,ranger]=dealerHonorLots(world,port,pilot);
  let id=0;
  const order=(lot,action='claimFactionHonor')=>serviceOrder(pilot,{id:++id,action,itemId:lot.id},world);
  order(minbari,'buyConsignment');
  assert.equal(pilot.account.factionHonors,undefined);
  order(minbari);
  assert.equal(pilot.account.factionHonors.minbari,gradeOfOutfit(minbari.outfitId).id);
  order(otherMinbari);
  assert.equal(pilot.account.items.length,1);
  assert.ok(dealerHonorLots(world,port,pilot).every(lot=>lot.faction==='ranger'));
  order(ranger);
  assert.equal(pilot.account.factionHonors.ranger,gradeOfOutfit(ranger.outfitId).id);
  assert.equal(pilot.account.items.length,2);
  assert.equal(pilot.account.credits,0);
  assert.deepEqual(dealerHonorLots(world,port,pilot),[]);
});

test('a stale choice cannot spend another pilot’s award or consume stock on refusal',()=>{
  const port=portById.get('sol-port'),world=createRegion().get(port.systemId);
  function ally(id){
    addPilot(world,id,id,'meridian-courier');
    const pilot=world.pilots.get(id);
    Object.assign(pilot,{portId:port.id,docked:true});
    pilot.account.missionStanding={earth:100};
    return pilot;
  }
  const pilot=ally('first'),other=ally('second'),[lot]=dealerHonorLots(world,port,pilot);
  const grade=gradeOfOutfit(lot.outfitId);
  world.missionStock={outfits:{[grade.id]:2,[grade.baseOutfitId]:2}};
  function order(p=pilot,id=p.account.lastOrder+1){serviceOrder(p,{id,action:'claimFactionHonor',itemId:lot.id},world);}
  pilot.account.missionStanding.earth=99;
  order();
  pilot.account.missionStanding.earth=100;
  pilot.account.localHeat={sol:2};
  order();
  pilot.account.localHeat.sol=0;
  pilot.account.items=[{id:'locker-filler',massKg:10000}];
  order();
  assert.match(pilot.account.receipt,/locker needs/i);
  pilot.account.items=[];
  assert.equal(pilot.account.factionHonors,undefined);
  assert.deepEqual(Object.values(world.missionStock.outfits),[2,2]);
  order();
  order(pilot,pilot.account.lastOrder);
  assert.equal(pilot.account.items.length,1);
  assert.deepEqual(Object.values(world.missionStock.outfits),[1,1]);
  order(other);
  assert.equal(other.account.items.length,1);
  assert.notEqual(other.account.items[0].id,pilot.account.items[0].id);
  assert.deepEqual(Object.values(world.missionStock.outfits),[0,0]);
  assert.equal(world.soldConsignments?.['sol-port:2'],undefined);
});

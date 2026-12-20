import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {unlinkSync} from 'node:fs';
import {createRegion,locate} from '../../packages/sim/regional.mjs';
import {portById,serviceOrder} from '../../packages/sim/port-services.mjs';
import {rareConsignment} from '../../packages/sim/ship-shop.mjs';
import {dealerHonorLots} from '../../packages/sim/faction-dealer.mjs';
import {gradeOfOutfit,hardwareGrades} from '../../packages/sim/hardware-inventory.mjs';
import {openSortieSave,saveSeatKey} from './sortie-save.mjs';
import {transactionalPortOrder} from './retrofit-transaction.mjs';

test('a personal Ranger commission and active White Star survive parked and boarded SQLite restarts',()=>{
  const name='ranger-'+randomBytes(10).toString('hex'),key=saveSeatKey(randomBytes(32).toString('hex'));
  let region=createRegion(),save=openSortieSave(name);
  function join(id){
    assert.ok(save.join(region,id,key,'Ranger','meridian-courier'));
    return locate(region,id).pilots.get(id);
  }
  function reopen(id,nextId){
    save.leave(region,id);save.close();region=createRegion();
    save=openSortieSave(name);save.restore(region);return join(nextId);
  }
  try{
    let p=join('first');
    region.get('epsilon').pilots.delete('first');region.get('minbar').pilots.set('first',p);
    Object.assign(p,{portId:'minbar-port',docked:true});
    p.account.missionReceipts=[{missionId:'ch5-objects-at-rest',outcome:'success',choices:['who']}];
    serviceOrder(p,{id:1,action:'claimRangerCommission'},region.get('minbar'));
    p=reopen('first','second');
    assert.equal(p.portId,'minbar-port');assert.equal(p.account.parkedShips.length,1);
    serviceOrder(p,{id:2,action:'claimRangerCommission'},region.get('minbar'));
    assert.equal(p.account.parkedShips.length,1);
    serviceOrder(p,{id:3,action:'switchHull',shipId:p.account.parkedShips[0].id},region.get('minbar'));
    p=reopen('second','third');
    assert.equal(p.loadoutId,'white-star-ranger');assert.equal(p.account.rangerCommissionClaimed,true);
    assert.equal(p.account.parkedShips.length,1);assert.equal(p.account.parkedShips[0].loadoutId,'meridian-courier');
  }finally{
    save.close();
    unlinkSync(new URL('../../.toolchain/dev-sessions/sortie-'+name+'.sqlite',import.meta.url));
  }
});

test('a faction honor survives SQLite restart, item loss and regained standing',()=>{
  const name='honor-'+randomBytes(10).toString('hex'),key=saveSeatKey(randomBytes(32).toString('hex'));
  const port=portById.get('sol-port');
  let region=createRegion(),save=openSortieSave(name),world=region.get(port.systemId);
  function join(id){
    assert.ok(save.join(region,id,key,id,'meridian-courier'));
    const current=locate(region,id);
    const pilot=current.pilots.get(id);
    current.pilots.delete(id);
    world.pilots.set(id,pilot);
    Object.assign(pilot,{portId:port.id,docked:true});
    return pilot;
  }
  try{
    let pilot=join('original');
    pilot.account.missionStanding={earth:100};
    const [lot,other]=dealerHonorLots(world,port,pilot);
    const order={id:1,action:'claimFactionHonor',itemId:lot.id};
    const grade=gradeOfOutfit(lot.outfitId);
    world.missionStock={outfits:{[grade.id]:1}};
    const refused=transactionalPortOrder(pilot,order,world,{},()=>{throw new Error('unavailable');});
    assert.equal(refused.committed,false);
    assert.equal(pilot.account.factionHonors,undefined);
    assert.equal(world.missionStock.outfits[grade.id],1);
    const committed=transactionalPortOrder(pilot,order,world,{},()=>save.commit(region));
    assert.equal(committed.committed,true);
    assert.equal(world.missionStock.outfits[grade.id],0);
    save.leave(region,'original');save.close();
    region=createRegion();save=openSortieSave(name);save.restore(region);world=region.get(port.systemId);
    pilot=join('reconnected');
    assert.equal(pilot.account.factionHonors.earth,grade.id);
    assert.equal(pilot.account.items.find(i=>i.outfitId===lot.outfitId)?.rarity,'Unique');
    pilot.account.items=[];
    pilot.account.missionStanding.earth=99;
    assert.deepEqual(dealerHonorLots(world,port,pilot),[]);
    pilot.account.missionStanding.earth=100;
    serviceOrder(pilot,{...order,id:2,itemId:other.id},world);
    assert.deepEqual(pilot.account.items,[]);
    assert.match(pilot.account.receipt,/unavailable/);
    assert.equal(pilot.account.factionHonors.earth,grade.id);
  }finally{
    save.close();
    unlinkSync(new URL('../../.toolchain/dev-sessions/sortie-'+name+'.sqlite',import.meta.url));
  }
});

test('one shared Rare consignment survives retries and a SQLite reopen',t=>{
  const name='lot-'+randomBytes(10).toString('hex');
  const buyerKey=saveSeatKey(randomBytes(32).toString('hex'));
  const otherKey=saveSeatKey(randomBytes(32).toString('hex'));
  const port=portById.get('station');
  let region=createRegion(),save=openSortieSave(name);
  const join=(id,key)=>{
    assert.ok(save.join(region,id,key,id,'meridian-courier'));
    const pilot=locate(region,id).pilots.get(id);
    Object.assign(pilot,{docked:true,portId:port.id});
    return pilot;
  };
  try {
    let world=region.get(port.systemId);
    const dayMs=86400000;
    const deliveries=Array.from({length:1000},(_,day)=>rareConsignment(world,port,day*dayMs)).filter(Boolean);
    assert.ok(deliveries.length>=30 && deliveries.length<=70);
    const gradeById=new Map(hardwareGrades().map(grade=>[grade.id,grade]));
    for(const delivery of deliveries)assert.equal(gradeOfOutfit(delivery.outfitId).rarity,'Rare');
    const lot=deliveries[0];
    t.mock.method(Date,'now',()=>lot.day*dayMs+123);
    const buyer=join('buyer',buyerKey),other=join('other',otherKey);
    buyer.account.credits=0;other.account.credits=1000;
    const purchase=(pilot,id,itemId=lot.id)=>serviceOrder(pilot,{id,action:'buyConsignment',itemId},world);
    purchase(buyer,1);
    assert.match(buyer.account.receipt,/Insufficient credits/);
    buyer.account.credits=1000;buyer.account.localHeat={[port.systemId]:2};
    purchase(buyer,2);
    assert.match(buyer.account.receipt,/warrant/i);
    buyer.account.localHeat={};
    purchase(buyer,3,deliveries[1].id);
    assert.equal(buyer.account.credits,1000);
    purchase(buyer,4);purchase(buyer,4);purchase(other,1);
    assert.equal(buyer.account.credits,1000-lot.price);
    assert.equal(other.account.credits,1000);
    assert.match(other.account.receipt,/no longer on the shelf/);
    const item=buyer.account.items.find(i=>i.id===lot.id);
    assert.equal(item.outfitId,lot.outfitId);assert.equal(item.tradeable,true);
    assert.match(item.acquisition,/Rare consignment · Babylon 5/);
    save.leave(region,'buyer');save.leave(region,'other');save.close();
    region=createRegion();save=openSortieSave(name);save.restore(region);
    world=region.get(port.systemId);
    assert.equal(rareConsignment(world,port),undefined);
    assert.deepEqual(rareConsignment(world,port,deliveries[1].day*dayMs),deliveries[1]);
    const restored=join('restored',buyerKey);
    assert.deepEqual(restored.account.items.find(i=>i.id===lot.id),item);
    assert.equal(restored.account.credits,1000-lot.price);
  } finally {
    save.close();
    unlinkSync(new URL('../../.toolchain/dev-sessions/sortie-'+name+'.sqlite',import.meta.url));
  }
});

test('shipyard and component receipts persist through a named SQLite save reopen and order retries',()=>{
  const name='yard-'+randomBytes(10).toString('hex');
  const key=saveSeatKey(randomBytes(32).toString('hex'));
  let region=createRegion(),save=openSortieSave(name);
  const join=id=>{
    assert.ok(save.join(region,id,key,'Mechanic','meridian-courier'));
    return locate(region,id).pilots.get(id);
  };
  try {
    let p=join('old');Object.assign(p,{docked:true,portId:'station'});
    p.account.credits=800;p.ammo=3;
    serviceOrder(p,{id:1,action:'buyOutfit',outfitId:'pulseHead'});
    const fit=p.loadoutId;
    assert.match(fit,/pulseHead/);
    const buy={id:2,action:'buyFleetHull',hullId:'frontier'};
    serviceOrder(p,buy);serviceOrder(p,buy);
    const shipId=p.account.parkedShips[0].id;
    assert.equal(p.account.parkedShips.length,1);
    p.account.items.push({id:'legacy-drive',template:'hardware',outfitId:'courierDrive_r1',
      baseStat:1.1,rolledBonus:0.03,stat:1.13,rarity:'Rare',category:'outfit'});
    save.leave(region,'old');save.close();
    region=createRegion();save=openSortieSave(name);save.restore(region);
    p=join('new');assert.equal(p.loadoutId,fit);assert.equal(p.account.credits,560);
    const restoredDrive=p.account.items.find(item=>item.id==='legacy-drive');
    assert.equal(restoredDrive.outfitId,'courierDrive_r1');
    assert.equal(restoredDrive.stat,1.16);
    assert.equal(restoredDrive.rolledBonus,0.06);
    serviceOrder(p,buy);assert.equal(p.account.credits,560);
    serviceOrder(p,{id:3,action:'switchHull',shipId});assert.equal(p.hullId,'frontier');
    const returningId=p.account.parkedShips.find(ship=>ship.loadoutId===fit).id;
    serviceOrder(p,{id:4,action:'switchHull',shipId:returningId});assert.equal(p.loadoutId,fit);assert.equal(p.ammo,3);
  } finally {
    save.close();
    unlinkSync(new URL('../../.toolchain/dev-sessions/sortie-'+name+'.sqlite',import.meta.url));
  }
});

test('a retrofitted multi-mount ship and its separate ammunition stores survive parking and a SQLite reopen',()=>{
  const name='sockets-'+randomBytes(10).toString('hex'),key=saveSeatKey(randomBytes(32).toString('hex'));
  let region=createRegion(),save=openSortieSave(name);
  const join=id=>{
    assert.ok(save.join(region,id,key,'Gantry pilot','gantry-standard'));
    return locate(region,id).pilots.get(id);
  };
  try{
    let p=join('old');
    Object.assign(p,{docked:true,portId:'station',ammo:6});
    let world=region.get('epsilon');
    world.testMode=true;
    serviceOrder(p,{id:1,action:'buyOutfit',outfitId:'defenseMinigun',mountId:'port-gun'},world);
    serviceOrder(p,{id:2,action:'rearm',quantity:5,mountId:'port-gun'},world);
    serviceOrder(p,{id:3,action:'buyOutfit',outfitId:'laserHead',mountId:'dorsal-gun'},world);
    const id=p.loadoutId;
    assert.ok(id.includes('dorsal-gun=laserHead,port-gun=defenseMinigun'));
    serviceOrder(p,{id:4,action:'buyFleetHull',hullId:'meridian'},world);
    const parked=p.account.parkedShips[0].id;
    serviceOrder(p,{id:5,action:'switchHull',shipId:parked},world);
    save.leave(region,'old');save.close();
    region=createRegion();save=openSortieSave(name);save.restore(region);
    p=join('new');world=region.get('epsilon');world.testMode=true;
    const returningId=p.account.parkedShips.find(ship=>ship.loadoutId===id).id;
    serviceOrder(p,{id:6,action:'switchHull',shipId:returningId},world);
    assert.equal(p.loadoutId,id);assert.equal(p.ammo,6);assert.equal(p.mountAmmo['port-gun'],5);
    save.leave(region,'new');save.close();
    region=createRegion();save=openSortieSave(name);save.restore(region);
    p=join('restored');
    assert.equal(p.loadoutId,id);assert.equal(p.mountAmmo['port-gun'],5);
    assert.equal(Object.keys(p.account.hardwareMounts).length,2);
  }finally{
    save.close();
    unlinkSync(new URL('../../.toolchain/dev-sessions/sortie-'+name+'.sqlite',import.meta.url));
  }
});

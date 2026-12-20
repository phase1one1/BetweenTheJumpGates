import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {unlinkSync} from 'node:fs';
import {createWorld,addPilot} from '../../packages/sim/flight.mjs';
import {ammunition,describeLoadout,getFittingOutfit,resolvePilotLoadout,retrofitLoadoutId,retrofitOffers,retrofitOptions,retrofitSizeClass,retrofitClass,retrofitPositionCounts,shipSales,weapons} from '../../packages/sim/flight-content.mjs';
import {ports,serviceOrder} from '../../packages/sim/port-services.mjs';
import {dealerOutfits} from '../../packages/sim/ship-shop.mjs';
import {replacementFit} from '../../packages/sim/flight-content.mjs';
import {hardwareInstalled} from '../../packages/sim/hardware-inventory.mjs';
import {transactionalPortOrder} from './retrofit-transaction.mjs';
import {createRegion,locate} from '../../packages/sim/regional.mjs';
import {openSortieSave,saveSeatKey} from './sortie-save.mjs';
import {createDrone,fireMount,launchFrame} from '../../packages/sim/flight-combat.mjs';

function fixture({loadoutId='meridian-courier',testMode=false}={}){
  const world=createWorld('epsilon');world.testMode=testMode;
  addPilot(world,'captain','Captain',loadoutId);
  const pilot=world.pilots.get('captain');pilot.docked=true;pilot.portId='station';pilot.account.credits=1000;
  pilot.hull=47;pilot.armor=31;pilot.shield=14;pilot.ammo=8;
  return {world,pilot};
}
function order(f,id,action,fields={}){
  return serviceOrder(f.pilot,{id,action,...fields,expectedShipId:fields.expectedShipId??f.pilot.account.activeShipId,
    expectedShipGeneration:fields.expectedShipGeneration??f.pilot.account.activeShipGeneration,
    expectedRevision:fields.expectedRevision??(f.pilot.account.activeRetrofit?.revision??0)},f.world);
}

test('retrofit resolver covers every flyable hull and rejects forged records',()=>{
  const hullIds=new Set(shipSales.map(sale=>sale.hullId));
  assert.ok(hullIds.size>2,'the shops sell more than the two patron fighters');
  // The patron fighters take no bolt-on frame (living hulls with no spare hardpoints; vorlon-ships.mjs 2026-11-27, shadow-fighter-ship.mjs 2026-12-11).
  for(const id of ['vorlon-fighter','shadow-fighter']){assert.deepEqual(retrofitOptions(id),[]);hullIds.delete(id);}
  for(const hullId of hullIds){
    const sale=shipSales.find(item=>item.hullId===hullId),fit=describeLoadout(sale.loadoutId);
    assert.ok(fit&&fit.hullId===hullId,'factory fit resolves for '+hullId);
    const options=retrofitOptions(hullId);
    assert.ok(options.length>0,'surveyed candidate is offered for '+hullId);
    const option=options[0],forged={loadoutId:fit.id+'@'+option.mountId+'='+option.id+':'+option.fitMarker,hullId,account:{}};
    const resolved=resolvePilotLoadout(forged);
    assert.ok(!resolved||!resolved.hull.mounts.some(mount=>mount.retrofit));
  }
});

test('every retrofit socket has an affordable regular stock weapon at a real outfitter',()=>{
  for(const sale of shipSales){
    for(const option of retrofitOffers(sale.hullId)){
      const outfitId=option.socket==='rack'?'lightLauncher':option.group==='primary'?'laserHead':'railgun';
      const port=ports.find(entry=>entry.services?.hangar&&dealerOutfits({portId:entry.id,account:{credits:10000}},entry.services.hangar,entry.systemId).some(item=>item.id===outfitId)),portId=port?.id;
      assert.ok(port?.services?.hangar,outfitId+' is sold at a real outfitter');
      const offer=dealerOutfits({portId,account:{credits:10000}},port.services.hangar,port.systemId).find(item=>item.id===outfitId);
      assert.ok(offer&&offer.price>0&&offer.price<=10000,sale.hullId+'/'+option.id+' regular offer');
      const frame=describeLoadout(retrofitLoadoutId(sale.loadoutId,option.fitMarker,option.id,option.mountId));
      const fit=replacementFit(frame,offer.id,option.mountId),weapon=fit?.weaponGroups[option.group].find(entry=>entry.mountId===option.mountId);
      assert.ok(weapon,sale.hullId+'/'+option.id+' fits actual stock offer');
      const fullMass=fit.massKg+(weapon.ammo?weapon.rounds*(ammunition[weapon.ammo]?.massKg??0):0);
      const totalPrice=option.price+offer.price+(weapon.ammo?weapon.rounds*(ammunition[weapon.ammo]?.price??0):0);
      assert.ok(fullMass<=fit.hull.outfitMassKg,sale.hullId+'/'+option.id+' full stock magazine fits');
      assert.ok(totalPrice<=10000,sale.hullId+'/'+option.id+' frame, weapon and magazine are affordable');
    }
  }
});

test('each hull retrofit option installs, fits a compatible owned weapon, fires and survives SQLite reopen',()=>{
  for(const sale of shipSales){
    // Position 1 is exercised here; later positions are bought in order in retrofit-positions.test.mjs.
    for(const option of retrofitOffers(sale.hullId).filter(offer=>offer.position===1)){
      const label=sale.hullId+'/'+option.id,name='fleet-'+randomBytes(8).toString('hex'),key=saveSeatKey(randomBytes(32).toString('hex'));
      let region=createRegion(),save=openSortieSave(name),pilot;
      const id='fleet-'+sale.hullId;
      try{
        assert.ok(save.join(region,id,key,'Fleet retrofit captain',sale.loadoutId),label+' join');
        pilot=locate(region,id).pilots.get(id);const world=region.get('epsilon');
        Object.assign(pilot,{docked:true,portId:'station',x:0,y:0,z:0,yaw:0,pitch:0,roll:0,capacitor:10000});
        pilot.account.credits=10000;
        const submit=(orderId,action,fields={})=>serviceOrder(pilot,{id:orderId,action,...fields,
          expectedShipId:pilot.account.activeShipId,expectedShipGeneration:pilot.account.activeShipGeneration,
          expectedRevision:pilot.account.activeRetrofit?.revision??0},world);
        const startingCredits=pilot.account.credits;
        submit(1,'installRetrofit',{optionId:option.id});
        assert.equal(pilot.account.activeRetrofit?.mountId,option.mountId,label+' purchased frame');
        assert.equal(pilot.account.credits,startingCredits-option.price,label+' debited catalog price');
        const frameFit=resolvePilotLoadout(pilot);
        assert.ok(frameFit?.hull.mounts.some(mount=>mount.id===option.mountId&&mount.retrofit),label+' resolved frame');
        const resolvedMount=frameFit.hull.mounts.find(mount=>mount.id===option.mountId);
        assert.equal(resolvedMount.support?.kind,
          sale.hullId==='meridian'?undefined:'twin-strut-bridge',label+' support metadata');
        if(sale.hullId!=='meridian'){
          assert.deepEqual(resolvedMount.support.receiverOffset,[0,0,sale.hullId==='flyer'?-1:-1.35],label+' receiver offset');
          assert.ok(resolvedMount.support.receiver.every((value,index)=>Math.abs(value-(option.offset[index]+resolvedMount.support.receiverOffset[index]))<.002),label+' absolute receiver');
        }

        const outfitId=option.socket==='rack'?'lightLauncher':option.group==='primary'?'laserHead':'coilgun',outfit=getFittingOutfit(outfitId);
        assert.ok(outfit?.weapon,label+' compatible outfit definition exists for an owned instance');
        const item=owned('owned-'+sale.hullId+'-'+option.id,outfitId);(pilot.account.items??=[]).push(item);
        submit(2,'installRetrofitWeapon',{itemId:item.id,mountId:option.mountId});
        assert.equal(pilot.account.activeRetrofit.itemId,item.id,label+' exact owned item bound');
        const profile=weapons[outfit.weapon];
        if(profile.ammo)submit(3,'rearm',{quantity:outfit.magazine,mountId:option.mountId});
        let loadedFit=resolvePilotLoadout(pilot);
        assert.ok(loadedFit.massKg<=loadedFit.hull.outfitMassKg,label+' full load fits mass capacity');
        const weapon=loadedFit.weaponGroups[option.group].find(entry=>entry.mountId===option.mountId);
        assert.ok(weapon,label+' weapon resolves on authored mount');
        if(weapon.ammo)assert.equal(pilot.mountAmmo[option.mountId],weapon.rounds,label+' full magazine loaded');
        pilot.docked=false;
        const muzzle=launchFrame(pilot,weapon.offset);
        const target=createDrone('target-'+sale.hullId,'test target',muzzle.x,muzzle.y,muzzle.z+1000,10000,30);
        world.targets.push(target);
        if(weapon.ammo&&weapon.primitive==='charged_projectile')
          pilot.weaponControls={[option.mountId]:{weaponId:weapon.id,cooldown:0,chargeProgress:1,chargeTripped:false}};
        else if(weapon.primitive==='guided_projectile')
          pilot.weaponControls={[option.mountId]:{weaponId:weapon.id,cooldown:0,lockTarget:target.id,lockProgress:1}};
        // Weapon rules efce878: only the selected secondary type fires, so select the retrofit weapon explicitly.
        if(option.group==='secondary')pilot.secondaryChoice={...pilot.secondaryChoice,[loadedFit.id]:weapon.id};
        fireMount(world,pilot,option.group,.1);
        assert.ok(world.shots.some(shot=>shot.mountId===option.mountId),label+' fired in '+option.group+' group');
        pilot.docked=true;
        const roundsAfterFire=pilot.mountAmmo?.[option.mountId]??0;
        save.commit(region);save.leave(region,id);save.close();
        region=createRegion();save=openSortieSave(name);save.restore(region);
        const restoredId=id+'-reload';
        assert.ok(save.join(region,restoredId,key,'Fleet retrofit captain',sale.loadoutId),label+' reload join');
        pilot=locate(region,restoredId).pilots.get(restoredId);
        const restored=resolvePilotLoadout(pilot);
        assert.equal(pilot.account.activeRetrofit.mountId,option.mountId,label+' mount persisted');
        assert.equal(pilot.account.activeRetrofit.itemId,item.id,label+' item identity persisted');
        assert.ok(restored?.hull.mounts.some(mount=>mount.id===option.mountId&&mount.retrofit),label+' mount restored');
        assert.equal(pilot.mountAmmo?.[option.mountId]??0,roundsAfterFire,label+' rounds preserved');
        assert.ok(restored.massKg<=restored.hull.outfitMassKg,label+' restored fit remains within capacity');
      }finally{
        save.close();
        try{unlinkSync(new URL('../../.toolchain/dev-sessions/sortie-'+name+'.sqlite',import.meta.url));}catch{}
      }
    }
  }
});
const owned=(id,outfitId,category='weapon')=>({id,template:'hardware',name:outfitId,outfitId,category,tradeable:true});

test('paid frame is hull-specific, adds mass once, and preserves unrelated fit and condition',()=>{
  const f=fixture(),before={loadoutId:f.pilot.loadoutId,credits:f.pilot.account.credits,condition:[f.pilot.hull,f.pilot.armor,f.pilot.shield,f.pilot.ammo],items:[...f.pilot.account.items??[]]};
  assert.equal(retrofitOptions('meridian').length,3);assert.equal(retrofitOffers('swift').length,1);assert.equal(retrofitOptions('swift').length,2,'the old swift gun frame stays resolvable');
  order(f,1,'installRetrofit',{optionId:'gun'});
  const fit=resolvePilotLoadout(f.pilot);
  assert.equal(f.pilot.account.credits,before.credits-180);assert.equal(f.pilot.loadoutId,'meridian-courier@retrofit-port=gun:frame');
  assert.equal(fit.massKg,describeLoadout(before.loadoutId).massKg+85);assert.equal(fit.hull.mounts.find(m=>m.id==='retrofit-port').group,'secondary');
  assert.deepEqual([f.pilot.hull,f.pilot.armor,f.pilot.shield,f.pilot.ammo],before.condition);
  assert.deepEqual(f.pilot.account.items??[],before.items);assert.equal(fit.weaponGroups.secondary.some(w=>w.mountId==='retrofit-port'),false);
});

test('weapon install and return conserve exact item and never fill a new magazine',()=>{
  const f=fixture();order(f,1,'installRetrofit',{optionId:'gun'});
  const gun=owned('owned-coil','coilgun');(f.pilot.account.items??=[]).push(gun);
  const oldAmmo=f.pilot.ammo;
  order(f,2,'installRetrofitWeapon',{itemId:gun.id,mountId:'retrofit-port'});
  let fit=resolvePilotLoadout(f.pilot);
  assert.ok(fit.weaponGroups.secondary.find(w=>w.mountId==='retrofit-port').rounds>0);
  assert.equal(f.pilot.mountAmmo['retrofit-port'],0,'New magazine remains empty until an ammo order.');
  assert.equal(f.pilot.account.activeRetrofit.itemId,gun.id);assert.equal(f.pilot.account.hardwareMounts['retrofit-port'].itemId,gun.id);
  assert.equal(f.pilot.account.items.filter(i=>i.id===gun.id).length,1);assert.equal(hardwareInstalled(f.pilot.account,gun.id),true);
  assert.equal(f.pilot.ammo,oldAmmo);
  order(f,3,'storeItem',{itemId:gun.id});fit=resolvePilotLoadout(f.pilot);
  assert.equal(fit.id,'meridian-courier@retrofit-port=gun:frame');assert.equal(f.pilot.account.activeRetrofit.itemId,null);
  assert.equal(f.pilot.account.hardwareMounts['retrofit-port'],undefined);assert.equal(f.pilot.account.items.filter(i=>i.id===gun.id).length,1);
  order(f,4,'removeRetrofit');assert.equal(f.pilot.loadoutId,'meridian-courier');assert.equal(f.pilot.account.credits,820);
});

test('the Meridian retrofit position takes light missiles at zero rounds (no socket choice any more)',()=>{
  const f=fixture();
  order(f,0,'installRetrofit',{optionId:'rack'});assert.equal(f.pilot.account.activeRetrofit,undefined,'the rack frame is no longer sold');
  order(f,1,'installRetrofit',{optionId:'gun'});
  assert.equal(f.pilot.loadoutId,'meridian-courier@retrofit-port=gun:frame');
  const launcher=owned('owned-light-rack','lightLauncher');(f.pilot.account.items??=[]).push(launcher);
  order(f,2,'installRetrofitWeapon',{itemId:launcher.id,mountId:'retrofit-port'});
  const fit=resolvePilotLoadout(f.pilot),weapon=fit.weaponGroups.secondary.find(w=>w.mountId==='retrofit-port');
  assert.ok(weapon.rounds>0);assert.equal(f.pilot.mountAmmo['retrofit-port'],0);assert.equal(weapon.ammo,'lightMissile');
});

test('secondary fire uses the purchased mount and only after a paid rearm',()=>{
  const f=fixture();order(f,1,'installRetrofit',{optionId:'gun'});
  const gun=owned('fire-coil','coilgun');(f.pilot.account.items??=[]).push(gun);
  order(f,2,'installRetrofitWeapon',{itemId:gun.id,mountId:'retrofit-port'});
  assert.equal(f.pilot.mountAmmo['retrofit-port'],0);
  order(f,3,'rearm',{quantity:1,mountId:'retrofit-port'});
  assert.equal(f.pilot.mountAmmo['retrofit-port'],1);
  f.pilot.docked=false;f.pilot.capacitor=100;
  f.pilot.weaponControls={'retrofit-port':{weaponId:'rail',chargeProgress:1,cooldown:0,chargeTripped:false}};
  fireMount(f.world,f.pilot,'secondary',.1);
  assert.ok(f.world.shots.some(shot=>shot.mountId==='retrofit-port'));
  assert.equal(f.pilot.mountAmmo['retrofit-port'],0);
});

test('factory and retrofit secondary weapons fire independently in one firing step',()=>{
  const f=fixture();order(f,1,'installRetrofit',{optionId:'gun'});
  const gun=owned('simultaneous-retrofit-coil','coilgun');(f.pilot.account.items??=[]).push(gun);
  order(f,2,'installRetrofitWeapon',{itemId:gun.id,mountId:'retrofit-port'});
  order(f,3,'rearm',{quantity:1,mountId:'retrofit-port'});
  f.pilot.docked=false;f.pilot.capacitor=100;f.pilot.ammo=10;
  const factoryMount=resolvePilotLoadout(f.pilot).secondary.mountId;
  f.pilot.weaponControls={[factoryMount]:{weaponId:'flank',cooldown:0},'retrofit-port':{weaponId:'rail',cooldown:0}};
  fireMount(f.world,f.pilot,'secondary',.1);
  const fired=new Set(f.world.shots.map(shot=>shot.mountId));
  assert.ok(fired.has(factoryMount),'factory secondary mount fired');
  assert.ok(fired.has('retrofit-port'),'paid retrofit mount fired');
});

test('atomic weapon swap rejects a full locker then conserves both exact items',()=>{
  const f=fixture();order(f,1,'installRetrofit',{optionId:'gun'});
  const first=owned('swap-coil','coilgun'),second=owned('swap-rail','railgun');
  f.pilot.account.items=[first,second];order(f,2,'installRetrofitWeapon',{itemId:first.id,mountId:'retrofit-port'});
  const revision=f.pilot.account.activeRetrofit.revision,loadout=f.pilot.loadoutId,credits=f.pilot.account.credits;
  f.pilot.account.items.push({id:'locker-fill',category:'outfit',massKg:3600});
  order(f,3,'swapRetrofitWeapon',{itemId:second.id,mountId:'retrofit-port'});
  assert.match(f.pilot.account.receipt,/capacity|locker/i);assert.equal(f.pilot.account.activeRetrofit.itemId,first.id);
  assert.equal(f.pilot.loadoutId,loadout);assert.equal(f.pilot.account.hardwareMounts['retrofit-port'].itemId,first.id);
  assert.deepEqual(f.pilot.account.items.filter(item=>[first.id,second.id].includes(item.id)).map(item=>item.id),[first.id,second.id]);
  assert.equal(f.pilot.account.activeRetrofit.revision,revision);assert.equal(f.pilot.account.credits,credits);
  f.pilot.account.items=f.pilot.account.items.filter(item=>item.id!=='locker-fill');
  order(f,4,'swapRetrofitWeapon',{itemId:second.id,mountId:'retrofit-port'});
  assert.equal(f.pilot.account.activeRetrofit.itemId,second.id);assert.equal(f.pilot.account.hardwareMounts['retrofit-port'].itemId,second.id);
  assert.equal(hardwareInstalled(f.pilot.account,first.id),false);assert.equal(hardwareInstalled(f.pilot.account,second.id),true);
  assert.equal(f.pilot.account.items.filter(item=>item.id===first.id).length,1);
  assert.equal(f.pilot.account.items.filter(item=>item.id===second.id).length,1);
  order(f,5,'storeItem',{itemId:second.id,expectedShipId:f.pilot.account.activeShipId,expectedShipGeneration:f.pilot.account.activeShipGeneration});
  assert.equal(f.pilot.account.activeRetrofit.itemId,null);assert.equal(f.pilot.account.items.filter(item=>item.id===second.id).length,1);
});

test('surveyed Kestrel and Frontier candidates coexist with their existing free mounts',()=>{
  assert.equal(retrofitOffers('kestrel').length,1);assert.equal(retrofitOffers('frontier').length,4);
  for(const [hullId,base,extra] of [['kestrel','kestrel-interceptor','@wing-gun=laserHead'],['frontier','frontier-hauler','@port-rack=lightLauncher']]){
    const f=fixture({loadoutId:base+extra});
    assert.equal(resolvePilotLoadout(f.pilot).hullId,hullId);
    assert.ok(resolvePilotLoadout(f.pilot).fit.some(row=>row.mount==='wing-gun'||row.mount==='port-rack'));
  }
});

test('frame state follows its individual ship across parking and switching',()=>{
  const f=fixture(),meridianId=f.pilot.account.activeShipId;order(f,1,'installRetrofit',{optionId:'gun'});
  order(f,2,'buyFleetHull',{hullId:'meridian'});
  const parked=f.pilot.account.parkedShips[0];
  order(f,3,'switchHull',{shipId:parked.id});
  assert.equal(f.pilot.hullId,'meridian');assert.equal(f.pilot.account.activeRetrofit,undefined);
  order(f,4,'installRetrofit',{optionId:'gun'});
  order(f,5,'switchHull',{shipId:meridianId});
  assert.equal(f.pilot.hullId,'meridian');assert.equal(resolvePilotLoadout(f.pilot).retrofitMount.group,'secondary');
  const other=f.pilot.account.parkedShips.find(ship=>ship.id!==meridianId);
  assert.equal(other.retrofit.optionId,'gun');
});

test('test mode installs at zero credits and forged unowned loadout grants no server mount',()=>{
  const f=fixture({testMode:true});const credits=f.pilot.account.credits;
  order(f,1,'installRetrofit',{optionId:'gun'});assert.equal(f.pilot.account.credits,credits);
  const forged={loadoutId:'meridian-courier@retrofit-port=gun:frame',hullId:'meridian',account:{}};
  assert.equal(resolvePilotLoadout(forged).hull.mounts.some(m=>m.id==='retrofit-port'),false);
});

test('wrong berth, insufficient funds, warrant and malformed records fail closed',()=>{
  const wrong=fixture();wrong.pilot.portId='not-this-berth';
  order(wrong,1,'installRetrofit',{optionId:'gun'});assert.equal(wrong.pilot.account.activeRetrofit,undefined);
  const poor=fixture();poor.pilot.account.credits=0;
  order(poor,1,'installRetrofit',{optionId:'gun'});assert.equal(poor.pilot.account.activeRetrofit,undefined);
  assert.match(poor.pilot.account.receipt,/Insufficient credits/i);
  const wanted=fixture();wanted.pilot.account.localHeat={epsilon:2};
  order(wanted,1,'installRetrofit',{optionId:'gun'});assert.equal(wanted.pilot.account.activeRetrofit,undefined);
  assert.match(wanted.pilot.account.receipt,/warrant/i);
  const malformed=fixture();order(malformed,1,'installRetrofit',{optionId:'gun'});
  const savedFit=malformed.pilot.loadoutId,savedCredits=malformed.pilot.account.credits;
  malformed.pilot.account.activeRetrofit={...malformed.pilot.account.activeRetrofit,optionId:'rack'};
  const record=structuredClone(malformed.pilot.account.activeRetrofit);
  order(malformed,2,'removeRetrofit');
  assert.equal(malformed.pilot.loadoutId,savedFit);assert.equal(malformed.pilot.account.credits,savedCredits);
  assert.deepEqual(malformed.pilot.account.activeRetrofit,record);
  assert.equal(resolvePilotLoadout(malformed.pilot),undefined);
});

test('delayed revision-zero order is rejected after switching away and back to the same ship',()=>{
  const f=fixture(),firstShip=f.pilot.account.activeShipId,firstGeneration=f.pilot.account.activeShipGeneration;
  order(f,1,'buyFleetHull',{hullId:'meridian'});
  const parkedId=f.pilot.account.parkedShips[0].id;
  order(f,2,'switchHull',{shipId:parkedId});
  const original=f.pilot.account.parkedShips.find(ship=>ship.id===firstShip);
  assert.equal(original.loadoutId,'meridian-courier');
  order(f,3,'switchHull',{shipId:firstShip});
  assert.equal(f.pilot.account.activeShipId,firstShip);
  assert.equal(f.pilot.account.activeShipGeneration,firstGeneration+2);
  const credits=f.pilot.account.credits;
  order(f,4,'installRetrofit',{optionId:'gun',expectedShipId:firstShip,expectedShipGeneration:firstGeneration,expectedRevision:0});
  assert.equal(f.pilot.account.activeRetrofit,undefined);assert.equal(f.pilot.account.credits,credits);
});

test('durable failure rolls back whole order and retry after acknowledgement loss does not charge twice',()=>{
  const f=fixture(),request={id:1,action:'installRetrofit',optionId:'gun',expectedShipId:f.pilot.account.activeShipId,
    expectedShipGeneration:f.pilot.account.activeShipGeneration,expectedRevision:0};
  const failed=transactionalPortOrder(f.pilot,request,f.world,undefined,()=>{throw Error('write failed');},()=>{});
  assert.equal(failed.committed,false);assert.equal(f.pilot.account.credits,1000);assert.equal(f.pilot.account.activeRetrofit,undefined);
  let durable;
  const result=transactionalPortOrder(f.pilot,request,f.world,undefined,()=>{durable=structuredClone(f.pilot);});
  assert.equal(result.committed,true);assert.equal(durable.account.credits,820);
  transactionalPortOrder(f.pilot,request,f.world,undefined,()=>{durable=structuredClone(f.pilot);});
  assert.equal(f.pilot.account.credits,820);assert.equal(f.pilot.account.activeRetrofit.revision,1);
});

test('SQLite restart restores active and parked retrofit frames independently',()=>{
  const name='retrofit-'+randomBytes(8).toString('hex'),key=saveSeatKey(randomBytes(32).toString('hex'));
  let region=createRegion(),save=openSortieSave(name);
  function join(id){assert.ok(save.join(region,id,key,'Retrofit captain','meridian-courier'));return locate(region,id).pilots.get(id);}
  try{
    let pilot=join('first'),world=region.get('epsilon');Object.assign(pilot,{docked:true,portId:'station'});pilot.account.credits=10000;
    serviceOrder(pilot,{id:1,action:'installRetrofit',optionId:'gun',expectedShipId:pilot.account.activeShipId,
      expectedShipGeneration:pilot.account.activeShipGeneration,expectedRevision:0},world);save.commit(region);
    serviceOrder(pilot,{id:2,action:'buyFleetHull',hullId:'meridian'},world);
    const meridianId=pilot.account.activeShipId,parkedId=pilot.account.parkedShips[0].id;
    serviceOrder(pilot,{id:3,action:'switchHull',shipId:parkedId},world);
    serviceOrder(pilot,{id:4,action:'installRetrofit',optionId:'gun',expectedShipId:pilot.account.activeShipId,
      expectedShipGeneration:pilot.account.activeShipGeneration,expectedRevision:0},world);
    serviceOrder(pilot,{id:5,action:'switchHull',shipId:meridianId},world);save.commit(region);
    assert.equal(resolvePilotLoadout(pilot).hullId,'meridian');
    save.leave(region,'first');save.close();region=createRegion();save=openSortieSave(name);
    save.restore(region);pilot=join('second');
    assert.equal(resolvePilotLoadout(pilot).retrofitMount.group,'secondary');
    const parked=pilot.account.parkedShips.find(ship=>ship.id!==meridianId);
    assert.ok(parked?.retrofit);assert.equal(parked.retrofit.hullId,'meridian');
    assert.equal(parked.retrofit.optionId,'gun');
    assert.equal(describeLoadout(parked.loadoutId).massKg,describeLoadout('meridian-courier').massKg+85);
  }finally{
    save.close();
    try{unlinkSync(new URL('../../.toolchain/dev-sessions/sortie-'+name+'.sqlite',import.meta.url));}catch{}
  }
});

test('Meridian primary frame is no longer sold, but a saved one resolves a primary mount, takes a second Lumen laser; old ids stay valid',()=>{
  const f=fixture();
  order(f,1,'installRetrofit',{optionId:'primary-gun'});
  assert.equal(f.pilot.account.activeRetrofit,undefined,'the primary frame variant is legacy');
  const savedId='meridian-courier@retrofit-port=primary-gun:frame-primary';
  f.pilot.loadoutId=savedId;
  f.pilot.account.activeRetrofit={version:1,shipId:f.pilot.account.activeShipId,hullId:'meridian',mountId:'retrofit-port',optionId:'primary-gun',fitId:savedId,revision:1,itemId:null};
  assert.equal(f.pilot.account.activeRetrofit.optionId,'primary-gun');
  let fit=resolvePilotLoadout(f.pilot);
  assert.equal(fit.hull.mounts.find(m=>m.id==='retrofit-port').group,'primary');
  const lumen=owned('owned-lumen','laserHead');(f.pilot.account.items??=[]).push(lumen);
  order(f,2,'installRetrofitWeapon',{itemId:lumen.id,mountId:'retrofit-port'});
  fit=resolvePilotLoadout(f.pilot);
  assert.equal(f.pilot.account.activeRetrofit.itemId,lumen.id);
  assert.equal(fit.weaponGroups.primary.length,2,'factory Lumen plus the retrofit Lumen');
  assert.ok(fit.weaponGroups.primary.some(w=>w.mountId==='retrofit-port'));
  // Universal weapon mounts (owner 2026-11-27): the retrofit is one more weapon mount, so a Lumen fits the 'gun' frame too.
  const g=fixture();order(g,1,'installRetrofit',{optionId:'gun'});
  const lumen2=owned('owned-lumen2','laserHead');(g.pilot.account.items??=[]).push(lumen2);
  order(g,2,'installRetrofitWeapon',{itemId:lumen2.id,mountId:'retrofit-port'});
  assert.equal(g.pilot.account.activeRetrofit.itemId,lumen2.id,'any weapon fits any retrofit frame');
  // Previously saved ids still resolve.
  assert.ok(describeLoadout('meridian-courier@retrofit-port=gun:frame'));
  assert.ok(describeLoadout('meridian-courier@retrofit-port=rack:frame-rack'));
  assert.equal(describeLoadout('meridian-courier@retrofit-port=primary-gun:frame')?.id,undefined,'mismatched marker is rejected');
});

test('retrofit size split: small hulls are offered primary frames only, larger hulls keep secondary frames',()=>{
  const small=Object.entries(retrofitSizeClass).filter(([,size])=>size==='small').map(([hullId])=>hullId);
  assert.deepEqual(small.sort(),['aurora','flyer','frazi','kestrel','meridian','nial','sentri','sky_serpent','swift','technomage']);
  // Aurora's primary frame clips its thruster housings in the static review, so it is left unchanged.
  // The Meridian and Technomage keep their original 'gun' frame as the one offered.
  const primaryOnly=small.filter(hullId=>!['aurora','meridian','technomage'].includes(hullId));
  for(const hullId of shipSales.map(sale=>sale.hullId).filter(hullId=>!['vorlon-fighter','shadow-fighter'].includes(hullId))){// no frame: see above
    const offers=retrofitOffers(hullId);
    assert.ok(offers.length>0,hullId+' has something to buy');
    if(hullId==='aurora'){
      assert.deepEqual(offers.map(o=>o.id),['rack']);assert.equal(retrofitOptions(hullId).some(o=>o.legacy||o.id==='primary-gun'),false);
    }else if(primaryOnly.includes(hullId)){
      assert.deepEqual(offers.map(o=>[o.id,o.group]),[['primary-gun','primary']],hullId+' offers one primary frame');
      assert.ok(retrofitOptions(hullId).some(o=>o.legacy&&o.group==='secondary'),hullId+' keeps its old secondary frame as legacy');
    }else{
      assert.ok(offers.some(o=>o.group==='secondary'),hullId+' keeps a secondary frame');
      assert.equal(offers.length,retrofitPositionCounts[retrofitClass[hullId]],hullId+' offers one frame per position');
    }
  }
});

test('an existing secondary frame on a small hull still loads, takes a weapon and fires, but cannot be bought again',()=>{
  for(const hullId of ['kestrel','flyer','swift','nial']){
    const legacy=retrofitOptions(hullId).find(option=>option.legacy);
    assert.ok(legacy,hullId+' has a legacy frame');
    const sale=shipSales.find(row=>row.hullId===hullId);
    const id=retrofitLoadoutId(sale.loadoutId,legacy.fitMarker,legacy.id,legacy.mountId);
    const fit=describeLoadout(id);
    assert.ok(fit?.retrofitMount,hullId+' legacy id resolves: '+id);
    assert.equal(fit.hull.mounts.find(m=>m.id===legacy.mountId).group,'secondary');
    const f=fixture({loadoutId:sale.loadoutId});
    order(f,1,'installRetrofit',{optionId:legacy.id});
    assert.equal(f.pilot.account.activeRetrofit,undefined,hullId+' legacy frame is refused for purchase');
    assert.match(f.pilot.account.receipt,/no longer offered/);
  }
  // A saved record for the legacy frame keeps resolving and fits the matching weapon.
  const f=fixture({loadoutId:'swift-standard'});
  const legacy=retrofitOptions('swift').find(option=>option.legacy);
  f.pilot.account.credits=5000;
  const id=retrofitLoadoutId('swift-standard',legacy.fitMarker,legacy.id,legacy.mountId);
  f.pilot.loadoutId=id;
  f.pilot.account.activeRetrofit={version:1,shipId:f.pilot.account.activeShipId,hullId:'swift',mountId:legacy.mountId,optionId:legacy.id,fitId:id,revision:1,itemId:null};
  assert.ok(resolvePilotLoadout(f.pilot),'saved legacy record resolves');
  const gun=owned('owned-legacy-coil','coilgun');(f.pilot.account.items??=[]).push(gun);
  order(f,2,'installRetrofitWeapon',{itemId:gun.id,mountId:legacy.mountId});
  assert.equal(f.pilot.account.activeRetrofit.itemId,gun.id,'legacy frame still accepts a secondary gun');
});

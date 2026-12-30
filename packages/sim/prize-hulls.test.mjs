import assert from 'node:assert/strict';
import {test} from 'node:test';
import {occupiedHold} from './cargo.mjs';
import {hullDistance} from './compound-sweep.mjs';
import {addPilot,createWorld,interactionPoint,interactionRadius,setInput,tick,withinSiteRange} from './flight.mjs';
import {describeLoadout,flightLoadouts,getFittingOutfit,isWeaponMount,replacementFit} from './flight-content.mjs';
import {fleetFits} from './fleet-roster.mjs';
import {gatePoint,gateYaw} from './gate-frame.mjs';
import {mountMagazine,setMountMagazine} from './mount-controls.mjs';
import {NPC_ALLOCATION} from './npc-energy.mjs';
import {npcGroupsFor} from './npc-weapon-groups.mjs';
import {driveCapability} from './outfit-performance.mjs';
import {storageStatus} from './outfit-storage.mjs';
import {portById,rearmQuote,serviceOrder} from './port-services.mjs';
import {prizeLoadoutId,prizeTier,prizeValue} from './prize-hulls.mjs';
import {createRegion,joinRegion,locate,requestJump,tickRegion} from './regional.mjs';
import {shipBoxes} from './ship-boxes.mjs';
import {validateShip} from './ship-invariants.mjs';

const excluded=['cargo-crate','earth-wreck-disc','earth-wreck-engine','earth-wreck-hull','earthforce-one','gallery-breacher','gallery-carrier','gallery-scout','grid-satellite','ground-building','ground-house','rescue-roof','roof-lamp','shadow-planet-killer','shadow-wreck','signal-mast','vorlon-planet-killer'];
const fleetLoadouts=flightLoadouts.filter(fit=>fit.fleetFit);
const prizeFit=hullId=>describeLoadout(prizeLoadoutId(hullId));
const capacity=fit=>fit.hull.outfitMassKg-fit.massKg;

test('every mobile fleet and player hull resolves to a real pilot fit; static and strategic assets are excluded',()=>{
  const mobile=new Set([...Object.keys(fleetFits).filter(id=>!excluded.includes(id)),...flightLoadouts.map(fit=>fit.hullId)]);
  for(const hullId of mobile){
    assert.equal(describeLoadout(prizeLoadoutId(hullId))?.hullId,hullId,hullId);
    assert.ok(Number.isSafeInteger(prizeValue(hullId)) && prizeValue(hullId)>0,hullId+' value');
    assert.ok(Number.isSafeInteger(prizeTier(hullId)) && prizeTier(hullId)>=0 && prizeTier(hullId)<=4,hullId+' tier');
    if(hullId!=='meridian')assert.notEqual(shipBoxes({hullId}),shipBoxes({hullId:'meridian'}),hullId+' collision shape');
  }
  assert.equal(prizeLoadoutId('primus'),prizeLoadoutId('octurion'));
  for(const hullId of [...excluded,'unknown','constructor',undefined])assert.equal(prizeLoadoutId(hullId),null);
  assert.ok(prizeTier('meridian')<prizeTier('olympus') && prizeTier('olympus')<prizeTier('maximus'));
  assert.ok(prizeTier('maximus')<prizeTier('hyperion') && prizeTier('hyperion')<prizeTier('omega'));
  assert.ok(prizeTier('bulk-freighter')<prizeTier('maximus'));
});

test('fleet fits retain structure, armament origins and full magazines while using player weapon and defense tuning',()=>{
  const tunedDefense=['starfury','psi-starfury','thunderbolt'];
  for(const fit of fleetLoadouts){
    const npc=fleetFits[fit.hullId];
    const guns=Object.values(fit.weaponGroups).flat();
    const groups=npcGroupsFor(fit.hullId);
    const batteries=[
      {mounts:npc.battery,magazine:npc.mainMagazine??0},
      ...(npc.secondaryRack?[{mounts:npc.secondaryRack.mounts,magazine:npc.secondaryRack.magazine}]:[]),
      ...groups.map(group=>({mounts:group.mounts,magazine:group.ammo??0})),
    ];
    const origins=new Map(batteries.flatMap(({mounts,magazine})=>mounts.map(({id,offset},index)=>[
      id,{offset,rounds:Math.floor(magazine/mounts.length)+Number(index<magazine%mounts.length)},
    ])));
    assert.equal(fit.hull.hull,npc.hull,fit.id);
    if(tunedDefense.includes(fit.hullId)){
      assert.ok(fit.armor>npc.armor && fit.shield>npc.shield,fit.id+' player defenses');
    }else assert.deepEqual([fit.armor,fit.shield],[npc.armor,npc.shield],fit.id);
    if(npc.weapon)for(const gun of guns){
      const bow=fit.hullId==='tinashi'&&gun.mountId==='bow-emitter';
      const original=bow?{offset:fit.hull.mounts.find(m=>m.id===gun.mountId).offset,rounds:0}:origins.get(gun.mountId);
      assert.ok(original,fit.id+' '+gun.mountId+' original hardpoint');
      if(fit.hullId==='tloth'&&(gun.mountId.startsWith('plasma-turrets')||gun.ammo)){
        const [x,y,z]=gun.offset;
        assert.notDeepEqual(gun.offset,original.offset,gun.mountId+' relocated from blade gap');
        assert.ok(hullDistance({x:0,y:0,z:0},{x,y,z},shipBoxes(fit))<3,gun.mountId+' at blade surface');
      }else assert.deepEqual(gun.offset,original.offset,fit.id+' '+gun.mountId+' native origin');
      const installed=fit.installed.find(item=>item.mountId===gun.mountId);
      const lumen=bow||gun.mountId==='flank-guns-1'||
        (fit.hullId==='dagkar'&&gun.mountId==='side-turrets-1')||
        (fit.hullId==='vorchan'&&gun.mountId==='ion-turrets-1')||
        (fit.hullId==='hyperion'&&gun.mountId==='pulse-turrets-1')||
        (fit.hullId==='tloth'&&gun.mountId==='plasma-turrets-1');
      assert.equal(installed.id,lumen?'lumenTurret':gun.id+'-'+original.rounds,fit.id+' '+gun.mountId+' factory outfit ID');
      assert.equal(gun.rounds,getFittingOutfit(installed.id).magazine??0,fit.id+' '+gun.mountId+' full magazine');
      if(gun.ammo)assert.ok(gun.rounds>original.rounds,fit.id+' '+gun.mountId+' improved capacity');
    }
    assert.ok(capacity(fit)>0 && fit.hull.cargoCrates>0,fit.id+' fitted capacity');
    assert.ok(Math.abs(fit.drive.loadedMassKg-fit.hull.dryMassKg-fit.massKg)<1e-6,fit.id+' fitted mass');
  }
});

test('player battery size limits the maximum aftermarket magazines without dropping the heavy weapon roles',()=>{
  const limit={nova:10,omega:8,'omega-hybrid':8,tloth:6,torotha:3,tinashi:5};
  for(const fit of fleetLoadouts){
    const mounts=fit.hull.mounts.filter(isWeaponMount),count=mounts.length;
    assert.ok(count<=(limit[fit.hullId]??8),fit.id+' hardpoints');
    if(Object.hasOwn(limit,fit.hullId))assert.equal(count,limit[fit.hullId],fit.id+' hardpoints');
    const fullRailFit=mounts.reduce((current,mount)=>replacementFit(current,'railgun',mount.id)??current,fit);
    const rounds=fullRailFit.weaponGroups.secondary.filter(gun=>gun.id==='tungstenRail').reduce((sum,gun)=>sum+gun.rounds,0);
    assert.equal(rounds,count*getFittingOutfit('railgun').magazine,fit.id+' full aftermarket magazines');
    assert.equal(describeLoadout(fullRailFit.id)?.id,fullRailFit.id,fit.id+' saved aftermarket fit');
  }
  for(const id of ['omega','omega-hybrid']){
    const guns=prizeFit(id).weaponGroups.secondary;
    assert.equal(guns.filter(gun=>gun.ammo).length,2,id+' launchers');
    assert.ok(guns.some(gun=>gun.chargeSeconds),id+' railgun');
    assert.ok(guns.some(gun=>gun.pointDefense),id+' point defence');
  }
  const battery=(fit,id)=>fit.weaponGroups.primary.filter(gun=>gun.id==='fleet-'+fit.hullId+'-'+id);
  assert.equal(battery(prizeFit('nova'),'main').length,fleetFits.nova.salvoSize);
  const tloth=prizeFit('tloth');
  assert.equal(battery(tloth,'main').length,2);
  assert.equal(battery(tloth,'plasma-turrets').length,1);
  assert.equal(tloth.weaponGroups.secondary.filter(gun=>gun.ammo).length,2);
  for(const pair of [tloth.weaponGroups.primary.filter(gun=>gun.mountId.startsWith('plasma-turrets')),tloth.weaponGroups.secondary.filter(gun=>gun.ammo)]){
    const [starboard,port]=pair.map(gun=>gun.offset);
    assert.ok(starboard[0]>0&&port[0]<0,'T’Loth mounts straddle the centerline');
    assert.deepEqual(starboard,[-port[0],port[1],port[2]],'T’Loth weapon pair is mirrored');
  }
});

test('Dag’Kar keeps both missile racks and one Sentri alongside its tracking turret',()=>{
  const {primary,secondary}=prizeFit('dagkar').weaponGroups;
  assert.deepEqual(primary.filter(g=>g.trackingTurret).map(g=>g.mountId),['side-turrets-1']);
  assert.equal(primary.find(g=>g.mountId==='side-turrets-2').name,'Sentri particle gun');
  assert.equal(secondary.filter(g=>g.ammo).length,2);
});

test('Minbari hulls retain their fusion guns and two empty mounts alongside the Tinashi bow turret',()=>{
  for(const [id,stockCount,emptyCount] of [['torotha',1,2],['tinashi',3,2]]){
    const fit=prizeFit(id);
    const weapons=Object.values(fit.weaponGroups).flat();
    const empty=fit.hull.mounts.filter(mount=>isWeaponMount(mount) && !fit.fit.some(item=>item.mount===mount.id));
    assert.equal(weapons.length,stockCount,id+' stock weapons');
    assert.equal(empty.length,emptyCount,id+' optional hardpoints');
    assert.deepEqual(weapons.filter(g=>g.trackingTurret).map(g=>g.mountId),id==='tinashi'?['bow-emitter']:[]);
    assert.ok(weapons.filter(g=>!g.trackingTurret).every(gun=>gun.id==='fleet-'+id+'-main'&&!gun.ammo),id+' fusion armament');
    assert.ok(empty.every(mount=>mount.extra && mount.offset.every(Number.isFinite)),id+' optional mount IDs');
    const world=createWorld();
    addPilot(world,'p','Pilot',fit.id);
    const pilot=world.pilots.get('p');
    Object.assign(pilot,{docked:true,portId:'station'});
    pilot.account.credits=100000;
    for(const [index,mount] of empty.entries()){
      serviceOrder(pilot,{id:index+1,action:'buyOutfit',outfitId:'laserHead',mountId:mount.id},world);
      const current=describeLoadout(pilot.loadoutId);
      assert.equal(current.installed.find(item=>item.mountId===mount.id)?.id,'laserHead',id+' '+mount.id);
    }
    assert.equal(describeLoadout(pilot.loadoutId).weaponGroups.primary.length,stockCount+emptyCount);
  }
});

test('fighter, escort, cruiser and capital fits have different capacity and handling tradeoffs',()=>{
  const [star,thunder,scout,dagkar,thentus,hyperion,omega,nova,octurion,shadow,vorlon]=
    ['starfury','thunderbolt','shadow-scout','dagkar','thentus','hyperion','omega','nova','octurion','shadow-vessel','vorlon-transport'].map(prizeFit);
  const motion=fit=>driveCapability(NPC_ALLOCATION,fit.drive);
  for(const key of ['speedLimit','ratedAcceleration','yawLimit'])assert.ok(motion(star)[key]>motion(thunder)[key],key);
  assert.ok(motion(thunder).speedLimit>motion(prizeFit('meridian')).speedLimit);
  assert.ok(thunder.hull.dryMassKg>star.hull.dryMassKg && thunder.shield>star.shield);
  assert.ok(capacity(scout)<capacity(dagkar) && scout.hull.cargoCrates<dagkar.hull.cargoCrates);
  assert.ok(dagkar.hull.dryMassKg>thunder.hull.dryMassKg && dagkar.hull.dryMassKg<thentus.hull.dryMassKg);
  assert.ok(capacity(dagkar)<capacity(hyperion) && capacity(hyperion)<capacity(omega));
  assert.ok(motion(omega).yawLimit>motion(octurion).yawLimit && motion(shadow).yawLimit>motion(omega).yawLimit);
  assert.ok(motion(shadow).speedLimit>motion(star).speedLimit && motion(shadow).ratedAcceleration<motion(thunder).ratedAcceleration);
  const shieldPart=fit=>getFittingOutfit(fit.fit.find(item=>item.mount==='shield').outfit);
  assert.ok(shieldPart(vorlon).massKg>shieldPart(octurion).massKg && vorlon.recharge>octurion.recharge);
  assert.ok(nova.hull.mounts.filter(isWeaponMount).length>omega.hull.mounts.filter(isWeaponMount).length);
  assert.ok(capacity(nova)<capacity(omega));
});

test('civilian freighters fill real commodity hold units and can add a defensive gun from an unarmed fit',()=>{
  const [cargo,bulk]=['cargo','bulk-freighter'].map(prizeFit);
  assert.ok(cargo.hull.cargoCrates>prizeFit('frontier').hull.cargoCrates);
  assert.ok(bulk.hull.cargoCrates>prizeFit('caravan').hull.cargoCrates);
  assert.ok(driveCapability(NPC_ALLOCATION,cargo.drive).yawLimit>driveCapability(NPC_ALLOCATION,bulk.drive).yawLimit);
  for(const fit of [cargo,bulk]){
    const world=createWorld();
    addPilot(world,'p','Pilot',fit.id);
    const pilot=world.pilots.get('p'),account=pilot.account;
    Object.assign(pilot,{docked:true,portId:'station'});
    account.credits=100000;
    assert.equal(pilot.cargoCapacity,fit.hull.cargoCrates);
    assert.equal(fit.weaponGroups.primary.length+fit.weaponGroups.secondary.length,0,fit.id+' stock is unarmed');
    const refit=replacementFit(fit,'defenseLaser','starboard-defense');
    assert.ok(refit?.weaponGroups.secondary.some(gun=>gun.pointDefense),fit.id+' defense retrofit');
    serviceOrder(pilot,{id:1,action:'buyOutfit',outfitId:'defenseLaser',mountId:'starboard-defense'},world);
    assert.equal(pilot.loadoutId,refit.id,fit.id+' installs at the station · '+pilot.account.receipt);
    assert.ok(storageStatus(pilot).fittedKg<storageStatus(pilot).fittingCapacityKg);
    account.crates=pilot.cargoCapacity-2;
    account.recoveryCargo={'machine-spares':2};
    serviceOrder(pilot,{id:2,action:'recoverPrize',commodityId:'machine-spares'},world);
    assert.equal(occupiedHold(account),pilot.cargoCapacity,fit.id+' two-unit commodity fills the hold');
    assert.equal(account.commodityCargo['machine-spares'],1);
    serviceOrder(pilot,{id:3,action:'recoverPrize',commodityId:'machine-spares'},world);
    assert.equal(account.recoveryCargo['machine-spares'],1,fit.id+' full hold declines recovery');
  }
});

test('new hull fits can be docked, repaired, rearmed and refitted at a real port',()=>{
  for(const fit of fleetLoadouts){
    const world=createWorld('epsilon');
    const site=world.sites.find(item=>item.id==='station'),center=interactionPoint(site);
    addPilot(world,'p','Pilot',fit.id);
    const pilot=world.pilots.get('p');
    assert.deepEqual(validateShip(pilot,{requireKind:false}),[],fit.id);
    Object.assign(pilot,{x:center.x,y:center.y,z:center.z-interactionRadius(site)+10,hull:pilot.maxHull/2});
    setInput(world,'p',{seq:1,interact:true});
    tick(world,1/30);
    assert.equal(pilot.portId,site.id,fit.id+' docks');
    let id=0;
    const order=(action,fields)=>serviceOrder(pilot,{id:++id,action,...fields},world);
    pilot.account.credits=100000;
    order('repair');
    assert.equal(pilot.hull,pilot.maxHull,fit.id+' repaired');
    for(const gun of fit.weaponGroups.secondary.filter(gun=>gun.ammo)){
      setMountMagazine(pilot,fit,gun,0);
      const quote=rearmQuote(pilot,portById.get(site.id).services.hangar,undefined,gun.mountId);
      assert.equal(quote?.quantity,gun.rounds,fit.id+' full rearm quote');
      const credits=pilot.account.credits;
      order('rearm',{quantity:quote.quantity,mountId:gun.mountId});
      assert.equal(pilot.account.credits,credits-quote.price,fit.id+' charged for all rounds');
      assert.equal(mountMagazine(pilot,fit,gun),gun.rounds,fit.id+' rearmed '+gun.mountId);
    }
    // Shieldless ships can add protection. Unarmed ships still have drive,
    // reactor, thrusters and outfitting space for non-weapon equipment.
    const shield=replacementFit(fit,'compactScreen');
    assert.equal(describeLoadout(shield?.id)?.hullId,fit.hullId,fit.id+' shield refit round-trip');
    for(const mount of fit.hull.mounts.filter(isWeaponMount)){
      const refit=replacementFit(fit,'laserHead',mount.id);
      assert.equal(describeLoadout(refit?.id)?.installed.find(item=>item.mountId===mount.id)?.id,'laserHead',fit.id+' '+mount.id);
    }
    setInput(world,'p',{seq:2,interact:false});tick(world,1/30);
    setInput(world,'p',{seq:3,interact:true});tick(world,1/30);
    assert.ok(!pilot.docked && !withinSiteRange(pilot,site),fit.id+' launches beyond the berth');
    assert.equal(pilot.lastCollision,undefined,fit.id+' clear of the berth');
  }
});

test('capital and organic hulls steer to the real gate under their own power and emerge in the next system',()=>{
  for(const hullId of ['omega','sharlin','octurion','shadow-vessel']){
    const region=createRegion(),source=region.get('epsilon'),gate=source.gate;
    joinRegion(region,'ship','Pilot',prizeLoadoutId(hullId));
    const pilot=source.pilots.get('ship');
    Object.assign(pilot,{...gatePoint(gate,300,100,-2000),yaw:gateYaw(gate,.3),pitch:0,roll:0});
    requestJump(source,'ship',{destination:'new_harbor'});
    let i=0;
    while((pilot.gateStage||pilot.jump) && i<1500){
      tickRegion(region,1/15);
      i++;
    }
    assert.equal(locate(region,'ship')?.systemId,'new_harbor',hullId+' crossed in '+(i/15)+' seconds');
    assert.ok(!pilot.gateStage && !pilot.jump,hullId+' finished its gate run');
    assert.equal(pilot.lastCollision,undefined,hullId+' cleared the approach');
  }
});

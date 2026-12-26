import assert from 'node:assert/strict';
import test from 'node:test';
import {addPilot,createWorld,stepPilotMotion} from './flight.mjs';
import {getFittingOutfit,describeLoadout,replacementFit,resolvePilotLoadout,weapons} from './flight-content.mjs';
import {eliteInstanceForBase} from './elite-instances.mjs';
import {advanceEliteClock,stepEliteCooldowns} from './elite-state.mjs';
import {activateMageTool,activeMageTool,mageToolProfileForOutfit,mageToolView} from './mage-tools.mjs';
import {eliteMageMotion,eliteMageDecoy,stepEliteMageTools,eliteOreMark,noteEliteMageHullHit} from './elite-mage-tools.mjs';
import {stepEliteUtilities,eliteAuxEnergy,eliteAuxOnRelease,eliteAuxPulseAfter,eliteAuxPulseBefore,eliteUtilityShieldDelay,eliteUtilityMotion} from './elite-utility-traits.mjs';
import {fireMount} from './player-fire.mjs';
import {applyHit,strikeContact} from './combat-strike.mjs';
import {lootStat} from './loot-items.mjs';
import {advanceBoarding,boardPirate,resolvePrizeDamage} from './boarding.mjs';
import {nearbyAsteroids} from './outer-asteroids.mjs';
import {asteroidAssay,deepAssayRadius,rockReserve,tungstenId} from './asteroid-fracture.mjs';
import {shipShopOrder} from './ship-shop.mjs';

function pilotFit(world,base,outfit) {
  const fit=outfit ? replacementFit(describeLoadout(base),outfit) : describeLoadout(base);
  assert.ok(fit,base+' fits '+outfit);
  addPilot(world,'test','Test',fit.id);
  const pilot=world.pilots.get('test');
  Object.assign(pilot,{x:4500,y:0,z:4500,yaw:0,pitch:0,speed:0,speedLimit:100,
    input:{...pilot.input}});
  return pilot;
}
function aux(pilot,base) {
  const item=eliteInstanceForBase(base,'aux-test');
  pilot.account.installedItemId=item.id;
  pilot.account.items=[item];
  return item;
}
const step=(world,dt=.1)=>{world.tick++;advanceEliteClock(world,dt);};
const weapon=(key='pulse')=>({...weapons[key],id:key});

test('asteroid armor reduces a real collision and Stonehold regrows armor after a quiet delay',()=>{
  const world=createWorld('epsilon'),pilot=pilotFit(world,'kestrel-interceptor','ablativePlating_e');
  pilot.shield=0;pilot.armor=pilot.maxArmor=100;
  const contact={x:pilot.x,y:pilot.y,z:pilot.z+1,oreRock:true};
  applyHit(pilot,{damage:20,damageType:'impact',fullRange:0,range:1,endDamage:1},0,contact,{world,kind:'collision',attacker:contact});
  assert.ok(pilot.armor>90);
  assert.ok(pilot.account.eliteCooldowns.ablativePlating_e>0);
  stepEliteUtilities(world,pilot,.1);assert.ok(pilot.eliteUtilityFx.braking<1);
  const another=createWorld('epsilon'),laminate=pilotFit(another,'meridian-courier','regimePlating_e');
  laminate.armor=laminate.maxArmor*.3;
  const damaged=laminate.armor;
  stepEliteUtilities(another,laminate,.1);
  for(let i=0;i<49;i++){step(another);stepEliteUtilities(another,laminate,.1);}
  assert.equal(laminate.armor,damaged);
  for(let i=0;i<2;i++){step(another);stepEliteUtilities(another,laminate,.1);}
  assert.ok(laminate.armor>=damaged+laminate.maxArmor*.15);
  assert.equal(resolvePilotLoadout(laminate).hull.cargoCrates,describeLoadout('meridian-courier').hull.cargoCrates-1);
  applyHit(laminate,{...weapon(),damage:2},0,laminate,{world:another});
  const interrupted=laminate.armor;
  step(another);stepEliteUtilities(another,laminate,.1);
  assert.equal(laminate.armor,interrupted);
});

test('Overcurrent Shunt pays capacitor on collapse and delays only the absorbed hit',()=>{
  const world=createWorld('epsilon'),pilot=pilotFit(world,'kestrel-interceptor');
  aux(pilot,'screen');
  pilot.capacitor=90;
  pilot.shield=1;
  assert.equal(eliteUtilityShieldDelay(pilot,1.4),1.4);
  pilot.armor=pilot.maxArmor=70;
  const previous=pilot.armor;
  const target=world.targets[0];
  Object.assign(target,{x:pilot.x,y:pilot.y,z:pilot.z+400});
  applyHit(pilot,{...weapon(),damage:12},0,pilot,{world,attackerId:target.id});
  assert.equal(pilot.shield,0);
  assert.equal(pilot.armor,previous);
  assert.ok(pilot.capacitor<90);
  assert.ok(pilot.account.eliteCooldowns.screen_e>0);
  assert.equal(eliteUtilityShieldDelay(pilot,1.4),1.9);
  assert.equal(eliteUtilityShieldDelay(pilot,1.4),1.4);
  const reserve=pilot.capacitor;
  pilot.shield=1;
  applyHit(pilot,{...weapon(),damage:12},0,pilot,{world,attackerId:target.id});
  assert.equal(pilot.capacitor,reserve);
  assert.ok(pilot.armor<previous);
  assert.equal(eliteUtilityShieldDelay(pilot,1.4),1.4);
});

test('Retroburn and Tight-Line alter finite movement and recharge only on their trigger inputs',()=>{
  const world=createWorld('epsilon'),pilot=pilotFit(world,'kestrel-interceptor');
  aux(pilot,'capacitor');
  pilot.vz=50;pilot.capacitor=5;pilot.input.brake=true;
  for(let i=0;i<4;i++){step(world);stepEliteUtilities(world,pilot,.1);}
  assert.ok(pilot.capacitor>5);
  assert.ok(pilot.eliteUtilityFx.braking<1);
  pilot.input.brake=false;
  const partial=pilot.capacitor;
  for(let i=0;i<32;i++){step(world);stepEliteUtilities(world,pilot,.1);}
  assert.ok(pilot.capacitor>partial && Math.abs(pilot.capacitor-45)<1e-6);
  assert.equal(pilot.eliteUtilityFx,undefined);
  aux(pilot,'drive-speed');
  pilot.vz=80;
  pilot.input.strafe=1;stepEliteUtilities(world,pilot,.1);
  assert.ok(pilot.eliteUtilityFx.lateral>1 && pilot.eliteUtilityFx.forward<1);
});

test('Short-Throw counters steering, then loses the extra yaw when the window ends',()=>{
  const world=createWorld('epsilon'),pilot=pilotFit(world,'nial-retrofit','humanBridge_e');
  pilot.input.turn=-1;
  stepEliteUtilities(world,pilot,.1);
  const ordinary=pilot.eliteUtilityFx;
  assert.ok(ordinary.roll<1 && ordinary.yaw>1 && ordinary.pitch>1);
  pilot.input.turn=1;
  for(let i=0;i<4;i++){step(world);stepEliteUtilities(world,pilot,.1);}
  assert.ok(pilot.eliteUtilityFx.yaw>ordinary.yaw);
  step(world,3);stepEliteUtilities(world,pilot,.1);
  assert.equal(pilot.eliteUtilityFx.yaw,ordinary.yaw);
});

test('Tight-Line combines with overdrive without repeatedly multiplying the speed limit',()=>{
  const world=createWorld('epsilon'),pilot=pilotFit(world,'kestrel-interceptor');
  const motion=()=>stepPilotMotion(pilot,1/30,undefined,world.systemId);
  motion();
  const speed=pilot.speedLimit;
  aux(pilot,'drive-speed');
  motion();
  const raised=pilot.speedLimit;
  assert.ok(raised>speed);
  pilot.vz=raised*.8;pilot.input.strafe=1;pilot.overdrive=true;
  stepEliteUtilities(world,pilot,1/30);
  motion();
  assert.ok(pilot.speedLimit>raised && pilot.eliteUtilityFx.lateral>1 && Number.isFinite(pilot.vx));
  const peak=pilot.speedLimit;
  motion();
  assert.equal(pilot.speedLimit,peak);
});

test('Focus spends only on four hits on the primed contact and Regulator discounts pulse and beam fire',()=>{
  const world=createWorld('epsilon'),pilot=pilotFit(world,'kestrel-interceptor');
  aux(pilot,'focus');
  const pulse=weapon(),target=world.targets[0],other={...target,id:'other'};
  fireMount(world,pilot,'primary',1/30);
  const shot=world.shots[0];
  assert.ok(shot.eliteFocusPulse);
  assert.ok(shot.damage>pulse.damage);
  const initial=pilot.capacitor;
  assert.equal(eliteAuxEnergy(world,pilot,pulse),1);
  for(let i=0;i<2;i++)eliteAuxPulseAfter(world,pilot,target,shot,true,false);
  eliteAuxPulseAfter(world,pilot,undefined,shot,false,false);
  for(let i=0;i<2;i++)eliteAuxPulseAfter(world,pilot,target,shot,true,false);
  assert.equal(eliteAuxPulseBefore(world,pilot,target,shot),1);
  eliteAuxPulseAfter(world,pilot,target,shot,true,false);
  eliteAuxPulseAfter(world,pilot,other,shot,true,false);
  assert.equal(eliteAuxPulseBefore(world,pilot,other,shot),1);
  assert.equal(pilot.capacitor,initial);
  pilot.capacitor=0;
  assert.equal(eliteAuxPulseBefore(world,pilot,target,shot),1);
  pilot.capacitor=initial;
  const health=()=>target.shield+target.armor+target.hull;
  const before=health();
  strikeContact(world,target,pilot.id,pulse,0,{},target,pilot.account,pilot.id,shot);
  assert.ok(health()<before);
  for(let i=0;i<3;i++){
    assert.ok(eliteAuxPulseBefore(world,pilot,target,shot)>1);
    eliteAuxPulseAfter(world,pilot,target,shot,true,true);
  }
  assert.ok(Math.abs(pilot.capacitor-initial+4*.1*pulse.energyCost)<1e-6);
  assert.equal(eliteAuxPulseBefore(world,pilot,target,shot),1);
  aux(pilot,'regulator');
  assert.ok(lootStat(pilot,'regulator')>.18);
  const rail=weapon('tungstenRail'),beam=weapon('rangerNeutron'),charge=pilot.capacitor;
  assert.ok(eliteAuxEnergy(world,pilot,rail,{winding:true})>1);
  eliteAuxOnRelease(world,pilot,rail,true);
  assert.equal(pilot.capacitor,charge);
  assert.equal(eliteAuxEnergy(world,pilot,beam),.5);
  assert.equal(eliteAuxEnergy(world,pilot,pulse),.5);
  assert.equal(eliteAuxEnergy(world,pilot,rail),1);
  step(world,5);
  assert.equal(eliteAuxEnergy(world,pilot,beam),1);
});

test('Soft Capture tolerates one close drift on a real prize; exceeding the second excursion cancels',()=>{
  const world=createWorld('new_harbor'),pilot=pilotFit(world,'kestrel-interceptor'),target=world.targets.find((row)=>row.boardable);
  aux(pilot,'plunder-chance');
  Object.assign(pilot,{x:target.x,y:target.y,z:target.z-50,speed:5});
  const before=target.hull;target.hull=target.maxHull*.1;
  resolvePrizeDamage(world,target,before);
  boardPirate(world,pilot,{action:'plunder',targetId:target.id},100);
  assert.equal(target.boardingEndsAt,3100);
  pilot.speed=18;
  advanceBoarding(world,undefined,500);
  assert.equal(target.boardingState,'boarding');
  advanceBoarding(world,undefined,2300);
  assert.equal(target.boardingState,'boarding');
  pilot.speed=4;advanceBoarding(world,undefined,2400);
  pilot.speed=18;advanceBoarding(world,undefined,2500);
  assert.equal(target.boardingState,'disabled');
});

test('Elite Homunculus sees a real surveyed deposit, publishes an expiring mark and makes no ore',()=>{
  const world=createWorld('meridian_spur');
  const pilot=pilotFit(world,'white-star-ranger','mage_probe_e');
  const rock=nearbyAsteroids(world,{x:deepAssayRadius+2600,y:0,z:0},1600).filter((row)=>asteroidAssay(row).oreType===tungstenId).sort((a,b)=>b.radius-a.radius)[0];
  assert.ok(rock);
  Object.assign(pilot,{x:rock.x,y:rock.y,z:rock.z-rock.radius-200,yaw:Math.PI,pitch:0});
  const original=rockReserve(world,rock);
  assert.equal(activateMageTool(pilot,1000,true,world),false);
  assert.equal(mageToolView(pilot,1000).remaining,3);
  pilot.yaw=0;
  assert.ok(activateMageTool(pilot,1000,true,world));
  assert.equal(mageToolView(pilot,1000).waitMs,15000);
  assert.equal(activateMageTool(pilot,99000,true,world),false);
  stepEliteCooldowns(pilot,15);
  assert.equal(mageToolView(pilot,1000).waitMs,0);
  for(let i=0;i<13;i++){step(world);stepEliteMageTools(world,pilot,.1);}
  assert.equal(eliteOreMark(world,pilot)?.id,rock.id);
  assert.equal(rockReserve(world,rock),original);
  assert.equal(mageToolProfileForOutfit('mage_probe_e').active,true);
  step(world,36);assert.ok(eliteOreMark(world,pilot));
  step(world,23);assert.equal(eliteOreMark(world,pilot),null);
});

test('Mirage, Veil and Repair use the Elite sortie profile and transient drawback',()=>{
  const world=createWorld('epsilon');
  const pilot=pilotFit(world,'white-star-ranger','mage_mirage_e');
  pilot.input.brake=true;pilot.vz=40;
  assert.ok(activateMageTool(pilot,1000,true,world));
  const cast=eliteMageDecoy(pilot);
  assert.ok(cast.x-pilot.x>30);
  assert.equal(eliteMageMotion(pilot).lateral,.9);
  step(world,2);
  assert.ok(eliteMageDecoy(pilot).z>cast.z);
  step(world,7);assert.ok(activeMageTool(pilot,'mirage'));
  step(world,1);assert.ok(!activeMageTool(pilot,'mirage'));
  pilot.loadoutId=replacementFit(describeLoadout('white-star-ranger'),'mage_veil_e').id;
  pilot.input.brake=false;pilot.speed=0;
  for(let i=0;i<10;i++){step(world);stepEliteMageTools(world,pilot,.1);}
  assert.ok(activateMageTool(pilot,1000,true,world));
  step(world,12);assert.ok(activeMageTool(pilot,'veil'));
  assert.equal(eliteMageMotion(pilot).forward,.85);
  pilot.loadoutId=replacementFit(describeLoadout('white-star-ranger'),'mage_repair_e').id;
  pilot.hull=pilot.maxHull*.2;
  noteEliteMageHullHit(world,pilot);
  const damaged=pilot.hull;
  assert.ok(activateMageTool(pilot,1000,true,world));
  assert.equal(pilot.hull-damaged,25);
  assert.equal(eliteMageMotion(pilot),undefined);
  const after=pilot.hull;
  assert.ok(activateMageTool(pilot,32000,true,world));
  assert.equal(pilot.hull-after,16);
  assert.equal(eliteMageMotion(pilot).forward,.7);
  for(let i=0;i<91;i++){step(world,1/30);stepEliteMageTools(world,pilot,1/30);}
  assert.ok(Math.abs(pilot.hull-after-25)<1e-6);
});

test('fitting a smaller Afterlight magazine returns live excess rounds exactly once',()=>{
  const world=createWorld('epsilon'),pilot=pilotFit(world,'kestrel-interceptor');
  Object.assign(pilot,{docked:true,portId:'station'});
  const item=eliteInstanceForBase('missileRack','used-rack');
  pilot.account.items=[item];
  pilot.ammo=8;
  const packageBefore=pilot.ammo;
  const action={action:'fitItem',itemId:item.id,id:1,mountId:'rack'};
  assert.equal(shipShopOrder(pilot,action,{hangar:{}},'epsilon'),true);
  assert.equal(resolvePilotLoadout(pilot).secondary.id,'missileRack_eWeapon');
  assert.equal(pilot.ammo+pilot.account.ammoReserve.sparrow,packageBefore);
  shipShopOrder(pilot,{...action,id:2},{hangar:{}},'epsilon');
  assert.equal(pilot.ammo+pilot.account.ammoReserve.sparrow,packageBefore);
});

test('the yard refuses to lose Afterlight excess rounds when the reserve is full',()=>{
  const world=createWorld('epsilon'),pilot=pilotFit(world,'kestrel-interceptor');
  Object.assign(pilot,{docked:true,portId:'station'});
  pilot.ammo=8;
  pilot.account.ammoReserve={sparrow:24};
  const item=eliteInstanceForBase('missileRack','blocked-rack');
  pilot.account.items=[item];
  shipShopOrder(pilot,{action:'fitItem',itemId:item.id,id:1,mountId:'rack'},{hangar:{}},'epsilon');
  assert.match(pilot.account.receipt,/ammunition reserve space/);
  assert.equal(pilot.ammo,8);
  assert.equal(pilot.account.ammoReserve.sparrow,24);
});

test('all three hold conversions deliver the approved gross capacity and real maneuver penalties',()=>{
  const cases=[
    ['massExpansionS_e',820,715],['massExpansionM_e',2310,2085],['massExpansionL_e',6200,5550],
  ];
  for(const [id,gain,net] of cases){
    const world=createWorld('epsilon'),stock=describeLoadout('caravan-hauler');
    const pilot=pilotFit(world,'caravan-hauler',id),fit=resolvePilotLoadout(pilot);
    assert.equal(fit.hull.outfitMassKg-stock.hull.outfitMassKg,gain);
    assert.equal(gain-getFittingOutfit(id).massKg,net);
    assert.equal(stock.hull.cargoCrates-fit.hull.cargoCrates,getFittingOutfit(id).holdUnits);
    if(id==='massExpansionS_e'){
      pilot.input.strafe=1;
      for(let i=0;i<12;i++){step(world);stepEliteUtilities(world,pilot,.1);}
      pilot.input.strafe=-1;step(world);stepEliteUtilities(world,pilot,.1);
      assert.ok(pilot.eliteUtilityFx.lateral>1 && pilot.eliteUtilityFx.forward<1);
    }else if(id==='massExpansionM_e'){
      pilot.input.strafe=1;pilot.input.brake=true;
      for(let i=0;i<12;i++){step(world);stepEliteUtilities(world,pilot,.1);}
      assert.ok(pilot.eliteUtilityFx.drift>1 && pilot.eliteUtilityFx.yaw<1);
    }else{
      pilot.hull=pilot.maxHull*.2;pilot.power='engines';
      stepEliteUtilities(world,pilot,.1);
      assert.ok(pilot.eliteUtilityFx.limpRecovery>0 && !pilot.eliteUtilityFx.shieldRecharge);
      pilot.speedLimit=50;eliteUtilityMotion(pilot,{});
      assert.equal(pilot.speedLimit,87.5);
      pilot.power='weapons';step(world);stepEliteUtilities(world,pilot,.1);
      assert.equal(pilot.eliteUtilityFx,undefined);
    }
  }
});

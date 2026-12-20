import assert from 'node:assert/strict';
import {test} from 'node:test';
import {addPilot,createWorld,setInput,tick} from './flight.mjs';
import {createDrone} from './flight-combat.mjs';
import {describeLoadout,getFittingOutfit} from './flight-content.mjs';
import {refitPilot} from './loadout-swap.mjs';
import {mountControl,mountMagazine} from './mount-controls.mjs';
import {offerPrize,prizeOrder,securePrize} from './prize-command.mjs';
import {fleetWeaponClass,tuneFleetRole,tuneFleetWeapon} from './fleet-player-weapon-balance.mjs';
import {fleetFits,fleetWeapons} from './fleet-roster.mjs';
import {npcWeaponCost} from './npc-energy.mjs';
import {playerFleetHulls,prizeLoadoutId} from './prize-hulls.mjs';

const dt=1/30;
const fitFor=id=>describeLoadout(prizeLoadoutId(id));
const magazines=(pilot,fit)=>Object.fromEntries(fit.weaponGroups.secondary.filter(gun=>gun.ammo)
  .map(gun=>[gun.mountId,mountMagazine(pilot,fit,gun)]));

test('the factory Nova tracks on one flank and retains the other Sentri and six plasma cannons',()=>{
  const guns=describeLoadout('nova-fleet').weaponGroups.primary;
  assert.deepEqual(guns.filter(g=>g.trackingTurret).map(g=>[g.mountId,g.name]),[['flank-guns-1','Lumen tracking turret']]);
  assert.equal(guns.find(g=>g.mountId==='flank-guns-2').name,'Sentri particle gun');
  assert.equal(guns.filter(g=>g.name==='Nova heavy plasma cannon').length,6);
});

function stationRange(fit,range,{secondaryOnly=false}={}){
  const world=createWorld('new_harbor');
  world.ambientTraffic=[];
  world.traffic=[];
  addPilot(world,'pilot','Range pilot',fit.id);
  const pilot=world.pilots.get('pilot');
  Object.assign(pilot,{x:6000,y:500,z:1000});
  const target=createDrone('aim','Range target',pilot.x,pilot.y,pilot.z+range,100000,35);
  Object.assign(target,{shield:0,maxShield:0,armor:0,maxArmor:0,missionHoldFire:true,aggressor:pilot.id});
  world.targets=[target];
  const health=target.hull;
  const shots=new Map();
  let low=pilot.capacitor;
  for(let i=0;i<60*30;i++){
    const kinetic=secondaryOnly && mountControl(pilot,fit,fit.secondary).chargeProgress<1;
    setInput(world,pilot.id,{seq:pilot.seq+1,fire:!secondaryOnly,kinetic,pdTarget:'targets:aim'});
    tick(world,dt);
    low=Math.min(low,pilot.capacitor);
    for(const shot of world.shots){
      if(shot.ownerId===pilot.id && shot.mountId && !shots.has(shot.id)){
        shots.set(shot.id,{tick:world.tick,mount:shot.mountId});
      }
    }
  }
  return {damage:health-target.hull,shots:[...shots.values()],low};
}

test('cruiser batteries beat the starter coilgun at fleet ranges using the stock fits',()=>{
  const meridian=fitFor('meridian');
  const vorchan=fitFor('vorchan');
  const tinashi=fitFor('tinashi');
  for(const range of [900,2100]){
    const reference=stationRange(meridian,range,{secondaryOnly:true});
    assert.ok(reference.damage>0,'starter hit the target at '+range);
    for(const fit of [vorchan,tinashi]){
      const firing=stationRange(fit,range);
      assert.ok(firing.damage>reference.damage*1.25,
        fit.hullId+' main battery at '+range+' m ('+firing.damage+' vs '+reference.damage+' damage)');
    }
  }
  const {shots:all,low}=stationRange(vorchan,2100);
  const shots=all.filter(shot=>shot.mount.endsWith('-rail'));
  assert.ok(all.length>shots.length,'the side guns fire on the same trigger');
  assert.equal(shots.length,180,'a full minute fires every visible pulse without a missed cycle');
  assert.ok(shots.slice(1).every((shot,i)=>shot.tick-shots[i].tick===10 && shot.mount!==shots[i].mount),
    'each third-second beat alternates physical barrels');
  assert.ok(low>vorchan.primary.energyCost,'ordinary supply funds the sustained battery');
  const racks=vorchan.weaponGroups.secondary.filter(gun=>gun.ammo);
  assert.equal(racks.length,1);
  assert.equal(racks[0].ammo,'mediumMissile');
  assert.equal(racks[0].rounds,22);
});

test('every unguided fleet main gun hits half again as hard for its energy, and no other stock gun does',()=>{
  const perEnergy=gun=>gun.damage/gun.energyCost;
  // The untuned gun's own rate: what each point of capacitor bought before the owner's increase.
  const untuned=id=>perEnergy({damage:fleetWeapons[id].damage,energyCost:npcWeaponCost(id,fleetWeapons[id])});
  let main=0;
  for(const hullId of Object.keys(playerFleetHulls)){
    const fit=fitFor(hullId),weaponId=fleetFits[hullId].weapon;
    for(const gun of Object.values(fit.weaponGroups).flat()){
      if(gun.id==='fleet-'+hullId+'-main'&&gun.primitive!=='guided_projectile'){
        main++;
        assert.ok(perEnergy(gun)>=1.5*untuned(weaponId)*(1-1e-9),hullId+' main gun');
      }else if(gun.id==='fleet-sharlin-heavy-neutron')assert.ok(gun.damage>fleetWeapons.sharlinNeutron.damage);
      else if(gun.chargeSeconds)assert.equal(gun.ratedDamage,undefined,hullId+' supporting rail');
    }
  }
  assert.ok(main>20);
  // Every hull's own weapon and class: only damage moves, and only in the main group.
  for(const hullId of Object.keys(playerFleetHulls)){
    const {weapon:weaponId}=fleetFits[hullId];
    if(!weaponId)continue;
    const profile={...fleetWeapons[weaponId],energyCost:npcWeaponCost(weaponId,fleetWeapons[weaponId])},balance=fleetWeaponClass(hullId);
    for(const mountCount of [1,2])for(const [groupId,side] of [['main',false],['omega-forward-rail',false],['side-turrets',true]]){
      const group={weaponId,groupId,side,mountCount},before=tuneFleetRole(profile,balance,group),after=tuneFleetWeapon(profile,balance,group);
      const scale=groupId==='main'&&profile.primitive!=='guided_projectile'?1.5:1,{ratedDamage,supportGun,...rest}=after;
      assert.deepEqual(rest,{...before,damage:before.damage*scale},hullId+' '+groupId);
      assert.equal(!!supportGun,side,hullId+' '+groupId+' side gun label');
      assert.equal(ratedDamage,scale>1&&before.chargeSeconds?before.damage:undefined,hullId+' '+groupId+' winding basis');
    }
  }
});

test('prize crews transfer the NPC magazine shares and preserve an independently spent capital rack',()=>{
  for(const [hullId,source,expected] of [
    ['dagkar',{mainAmmo:8},{'starboard-rack':4,'port-rack':4}],
    ['dagkar',{mainAmmo:5},{'starboard-rack':4,'port-rack':1}],
    ['dagkar',{mainAmmo:0},{'starboard-rack':0,'port-rack':0}],
    ['vorchan',{npcGroups:[{ammo:null},{ammo:3}]},{'missile-rack-1':3}],
    ['omega',{npcSecondaryMounts:[{mountId:'port-capital-rack',ammo:0},{mountId:'starboard-capital-rack',ammo:1}]},
      {'port-capital-rack':0,'starboard-capital-rack':1}],
  ]){
    const fit=fitFor(hullId);
    const world=createWorld('new_harbor');
    addPilot(world,'pilot','Prize pilot','meridian-courier');
    const pilot=world.pilots.get('pilot');
    const target={hullId,hull:8,armor:0,shield:0,disabled:true,boardable:true,...source};
    const offer=securePrize(world,pilot,target,{yard:{portId:'station',name:'Babylon 5'},fit});
    offerPrize(pilot,offer);
    prizeOrder(world,pilot,{action:'prizeCommand',shipId:offer.ship.id});
    assert.equal(pilot.loadoutId,fit.id);
    assert.deepEqual(magazines(pilot,fit),expected);
    for(const gun of fit.weaponGroups.secondary.filter(gun=>gun.ammo))assert.ok(gun.rounds>expected[gun.mountId]);
  }
});

test('a legacy Vorchan refit keeps its factory item ID and spent rounds when changing weapons',()=>{
  const fit=describeLoadout('vorchan-fleet~laserHead~fleet-vorchan-shield');
  assert.equal(fit?.primary.id,'lumen');
  assert.equal(fit.installed.find(item=>item.mountId==='missile-rack-1')?.id,'fleet-vorchan-missile-rack-4');
  assert.ok(getFittingOutfit('fleet-vorchan-missile-rack-4').magazine>4);
  const world=createWorld('epsilon');
  addPilot(world,'pilot','Refit pilot',fit.id);
  const pilot=world.pilots.get('pilot');
  assert.equal(pilot.loadoutId,fit.id);
  pilot.ammo=2;
  pilot.docked=true;
  const factory=fitFor('vorchan');
  assert.ok(refitPilot(pilot,factory.id));
  assert.deepEqual(magazines(pilot,factory),{'missile-rack-1':2});
});

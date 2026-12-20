import groups from '../../content/systems/npc-loadouts.json' with {type:'json'};
import performance from '../../content/systems/npc-hull-performance.json' with {type:'json'};
import {hullOffset} from './capital-hulls.mjs';
import {cruiserBatteries,fleetMagazineShare,fleetPlayerPower,fleetWeaponClass,tuneFleetWeapon} from './fleet-player-weapon-balance.mjs';
import {fleetFits,fleetWeapons,freighterDefenseMounts} from './fleet-roster.mjs';
import {analogueProfile,npcAnalogues,npcDrive,npcWeaponCost} from './npc-energy.mjs';
import {playerFleetHulls,prizeLoadoutId} from './prize-hulls.mjs';
import {shipSpeedScale} from './ship-speed.mjs';

const capacities={
  small:{hold:6,roomKg:1100},medium:{hold:25,roomKg:4100},heavy:{hold:42,roomKg:6100},
  capital:{hold:84,roomKg:8400},freighter:{hold:72,roomKg:3400},
};
// Player roles sometimes need different numbers from scripted opposition.
// Speeds and thrust here are the live drive ratings, before reactor allocation.
const playerTuning={
  starfury:{loadedKg:62000,armor:72,shield:64,mainDamageScale:1.7},
  'psi-starfury':{loadedKg:65000,armor:72,shield:64,mainDamageScale:1.7},
  thunderbolt:{roomKg:1450,speed:425,thrust:29000000,armor:98,shield:85,mainDamageScale:1.45},
  'salt-jackal':{hold:8,roomKg:900,loadedKg:76000,mainDamageScale:1.55},
  'shadow-scout':{hold:8,roomKg:1800,mainDamageScale:1.55},
  cargo:{speed:282,thrust:35000000,handling:.94},
  'bulk-freighter':{hold:210,roomKg:5800,speed:222,thrust:98000000,handling:.83},
  olympus:{hold:26},
  artemis:{hold:18,roomKg:3700,handling:1.06},
  thentus:{roomKg:3500},
  dagkar:{hold:22,roomKg:3800,loadedKg:240000,speed:365,thrust:42000000,handling:1.07},
  tloth:{hold:54,roomKg:6500},
  maximus:{hold:22},
  vorchan:{hold:26,roomKg:4300,speed:370,thrust:55000000,handling:1.16},
  torotha:{hold:30,roomKg:3800,mainDamageScale:1.55},
  tinashi:{hold:32,roomKg:4800},
  'dark-ship':{hold:34,roomKg:5200,loadedKg:400000,speed:340,thrust:54857000,handling:1.20,mainDamageScale:1.3},
  'vorlon-transport':{roomKg:6800,speed:340,thrust:82000000,handling:1.08,rechargeScale:1.4},
  omega:{hold:90,speed:225,handling:.93},
  'omega-hybrid':{hold:80,roomKg:7600,speed:240,handling:1.02},
  nova:{hold:82,roomKg:6200,speed:212,handling:.89},
  gquan:{hold:86,speed:183,thrust:135000000,handling:.88},
  octurion:{hold:100,roomKg:9200,speed:180,handling:.84},
  sharlin:{roomKg:8600,speed:225,thrust:135000000,handling:.98},
  'shadow-vessel':{hold:62,roomKg:7000,thrust:429000000,handling:1.22},
};
// The player can refit every hardpoint into any weapon. Retain representative
// positions on the largest NPC batteries so that a refit cannot arm every barrel
// with a full independent missile or accelerator magazine.
const omegaBattery={main:['starboard-prow','port-prow'],'hull-railguns':['hull-railguns-1']};
const playerMounts={
  olympus:{main:['starboard-bow-gun','port-bow-gun'],'pod-turrets':['pod-turrets-1','pod-turrets-2'],
    'missile-racks':['missile-racks-1']},
  artemis:{'hull-turrets':[]},
  hyperion:{main:['starboard-prow','port-prow'],'pulse-turrets':['pulse-turrets-1','pulse-turrets-2']},
  omega:omegaBattery,
  'omega-hybrid':omegaBattery,
  nova:{main:['starboard-prow','port-prow','starboard-bow-lower','port-bow-lower','dorsal-1','ventral-1']},
  thentus:{'side-turrets':['side-turrets-1','side-turrets-2']},
  tloth:{main:['starboard-prow','port-prow'],'plasma-turrets':['plasma-turrets-1','plasma-turrets-2']},
  gquan:{main:['starboard-upper','port-upper']},
  maximus:{main:['starboard-array','port-array'],'array-turrets':['array-turrets-1','array-turrets-2']},
  vorchan:{'ion-turrets':['ion-turrets-1','ion-turrets-2']},
  octurion:{main:['starboard-battery-3','port-battery-3']},
};
// T'Loth player launchers sit at the blade caps and its plasma turrets
// at the dorsal ridges. The earlier NPC offsets sit inside the blade gap.
const playerGroupOffsets={
  tloth:{
    'torpedo-rack':[[22.53,0,47.75],[-22.53,0,47.75]],
    'plasma-turrets':[[22.53,10.2,30],[-22.53,10.2,30]],
  },
};
const weaponArt={beam:'surveyLance',projectile:'pulseHead',guided_projectile:'mediumLauncher',charged_projectile:'railgun'};
const armedMass={beam:580,projectile:290,guided_projectile:360,charged_projectile:480};
const cargoDefenseMounts=freighterDefenseMounts.cargo.map(({id,offset})=>({
  id,offset:[Math.sign(offset[0])*1.4,1.8,14.85],
}));
// Empty refit sockets at the Torotha's nose tine roots and the Tinashi's outer
// fin barrels and bow emitter. Coordinates match the unscaled flight models.
const minbariRefitMounts={
  torotha:[
    {id:'port-nose-gun',offset:[-5.99,-.3,27.01]},
    {id:'starboard-nose-gun',offset:[5.99,-.3,27.01]},
  ],
  tinashi:[
    {id:'port-outer-fin-gun',offset:[-13.02,-31.55,-5.7]},
    {id:'starboard-outer-fin-gun',offset:[13.02,-31.55,-5.7]},
    {id:'bow-emitter',offset:[0,.7,48.92]},
  ],
};

function addWeapons(equipment,hullId,mounts,fit,balance,spec){
  const {id,weaponId,positions,arc,magazine=0,salvo,damageScale=1,overrides}=spec;
  const keptIds=playerMounts[hullId]?.[id];
  const selected=keptIds?positions.filter(mount=>keptIds.includes(mount.id)):positions;
  if(!selected.length)return;
  const weaponKey='fleet-'+hullId+'-'+id;
  const base=fleetWeapons[weaponId] ?? equipment.weapons[weaponId];
  const profile={...base,...overrides};
  if(overrides?.range!==undefined && overrides.fullRange===undefined)profile.fullRange=Math.min(base.fullRange,profile.range*.5);
  // NPC main guns cycle through positions. Player firing visits every mounted
  // gun, so distribute the nominal salvo's damage and capacitor cost.
  profile.damage*=damageScale*(salvo??selected.length)/selected.length;
  if(Object.hasOwn(fleetWeapons,weaponId))profile.energyCost=npcWeaponCost(weaponId,profile);
  if(profile.primitive==='guided_projectile')profile.ammo=analogueProfile(npcAnalogues[weaponId]).ammo;
  const trigger=profile.ammo||profile.chargeSeconds||profile.pointDefense?'secondary':'primary';
  const socket=profile.primitive==='guided_projectile'?'rack':'gun';
  const art=profile.pointDefense?'defenseLaser':weaponArt[profile.primitive];
  const massKg=profile.pointDefense?240:armedMass[profile.primitive];
  equipment.weapons[weaponKey]=tuneFleetWeapon(profile,balance,{weaponId,groupId:id,side:arc==='turret',mountCount:selected.length});
  positions.forEach(({id:mount,offset},i)=>{
    if(keptIds&&!keptIds.includes(mount))return;
    // A saved factory or retrofit ID retains its original NPC magazine suffix.
    const originalShare=fleetMagazineShare(magazine,positions.length,i);
    const rounds=profile.ammo ? Math.max(originalShare,hullId==='vorchan'&&id==='missile-rack'?22:balance.rackRounds) : 0;
    const outfit=weaponKey+'-'+originalShare;
    equipment.outfits[outfit]??={name:profile.name,weapon:weaponKey,socket,size:1,massKg,volumeM3:massKg/140,
      group:trigger,art:'outfit-art/'+art+'.webp',factoryHull:hullId,...(rounds>0&&{magazine:rounds})};
    mounts.push({id:mount,offset,socket,size:1});
    fit.push({mount,outfit,trigger,...(rounds>0&&{rounds})});
  });
}

export function addPlayerFleetFits(equipment){
  for(const [hullId,[,,storageClass,cockpitId,factoryArtFamily]] of Object.entries(playerFleetHulls)){
    const npc=fleetFits[hullId],defaults=capacities[storageClass];
    const balance=npc.weapon ? fleetWeaponClass(hullId) : undefined;
    const player=playerTuning[hullId]??{},own=performance.hulls[hullId];
    const like=equipment.hulls[performance.like[hullId] ?? 'meridian'];
    const reference=fleetPlayerPower(hullId,balance,npcDrive(hullId));
    const flightMass=player.loadedKg ?? own?.loadedMassKg ?? like.dryMassKg;
    const speed=player.speed ?? own?.driveSupportedSpeedMps,thrust=player.thrust ?? own?.driveRatedThrustN;
    const drive={...reference,
      driveRatedW:Math.max(reference.driveRatedW,(reference.reactorAvailableW-reference.essentialW)*.6),
      driveSupportedSpeedMps:speed===undefined?like.drive.driveSupportedSpeedMps:speed/(1.25*shipSpeedScale),
      driveRatedThrustN:thrust===undefined?like.drive.driveRatedThrustN:thrust/shipSpeedScale,
      ...(player.handling&&{handlingMultiplier:player.handling}),
    };
    const mounts=[],fit=[];
    if(npc.weapon)addWeapons(equipment,hullId,mounts,fit,balance,{id:'main',weaponId:npc.weapon,
      positions:npc.battery,magazine:npc.mainMagazine,salvo:npc.salvoSize??1,damageScale:player.mainDamageScale});
    const rack=npc.secondaryRack;
    if(rack)addWeapons(equipment,hullId,mounts,fit,balance,{id:'rack',weaponId:rack.weapon,
      positions:rack.mounts,magazine:rack.magazine,overrides:{cooldown:rack.cooldown}});
    for(const group of groups[hullId]??[]){
      const {id,weapon:weaponId,arc,ammo:magazine,mounts:offsets,fallback:_,...overrides}=group;
      const playerOffsets=playerGroupOffsets[hullId]?.[id];
      const positions=offsets.map((offset,i)=>({id:id+'-'+(i+1),offset:hullOffset(hullId,playerOffsets?.[i]??offset)}));
      addWeapons(equipment,hullId,mounts,fit,balance,{id,weaponId,arc,magazine,positions,overrides});
    }
    const defenseMounts=hullId==='cargo'?cargoDefenseMounts:freighterDefenseMounts[hullId]??[];
    for(const mount of defenseMounts)mounts.push({...mount,socket:'gun',size:1});
    for(const mount of minbariRefitMounts[hullId]??[]){
      mounts.push({...mount,offset:hullOffset(hullId,mount.offset),socket:'gun',size:1});
    }
    // Shieldless fittings have an empty internal position the Outfitter can fill.
    mounts.push({id:'shield',socket:'internal',size:2});
    const shield=player.shield??npc.shield;
    if(shield>0){
      const outfit='fleet-'+hullId+'-shield';
      const massKg=Math.max(360,Math.round(shield*.8)*10);
      const recharge=Math.max(5,Math.round(Math.sqrt(shield)*1.15*(player.rechargeScale??1)));
      equipment.outfits[outfit]={name:npc.name+' shield generator',socket:'internal',size:2,massKg,volumeM3:massKg/140,
        shield,recharge,factoryHull:hullId,art:'outfit-art/escortScreen.webp'};
      fit.push({mount:'shield',outfit});
    }
    const fittedMass=fit.reduce((sum,item)=>{
      const outfit=equipment.outfits[item.outfit],weapon=equipment.weapons[outfit.weapon];
      return sum+outfit.massKg+(item.rounds??0)*(equipment.ammunition[weapon?.ammo]?.massKg??0);
    },0);
    const outfitMassKg=Math.ceil((fittedMass+(player.roomKg??defaults.roomKg))/100)*100;
    equipment.hulls[hullId]={name:npc.name,cockpitId,factoryArtFamily,shipClass:npc.name,storageClass,
      armor:player.armor??npc.armor,hull:npc.hull,cargoCrates:player.hold??defaults.hold,
      dryMassKg:Math.round(flightMass-fittedMass),outfitMassKg,outfitVolumeM3:Math.ceil(outfitMassKg/140),drive,mounts};
    // Keep hull mass and capacity based on the original battery, as for a manual refit.
    const turretMount=cruiserBatteries[hullId]?.mount??(hullId==='dagkar'?'side-turrets-1':'flank-guns-1');
    const flank=fit.find(item=>item.mount===turretMount);
    if(flank)flank.outfit='lumenTurret';
    else if(hullId==='tinashi')fit.push({mount:turretMount,outfit:'lumenTurret',trigger:'primary'});
    equipment.loadouts.push({id:prizeLoadoutId(hullId),hullId,name:npc.name,hangarOnly:true,fleetFit:true,
      description:npc.weapon?'Fleet armament with refittable hardpoints.':'Civilian transport with an unarmed factory fit.',fit});
  }
}

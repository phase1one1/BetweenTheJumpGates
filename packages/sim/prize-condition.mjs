import {fleetFits} from './fleet-roster.mjs';
import {fleetMagazineShare} from './fleet-player-weapon-balance.mjs';
import {weapons} from './flight-content.mjs';
import {analogueProfile,npcAnalogues,NPC_CAPACITY} from './npc-energy.mjs';
import {trafficGroups} from './npc-weapon-groups.mjs';
import {combatSystems} from './loadout-swap.mjs';
import {trainingCapacitorMax} from './pilot-training-power.mjs';

const ammunitionOf=id=>weapons[id]?.ammo ?? analogueProfile(npcAnalogues[id])?.ammo;
const remaining=(value,max)=>Number.isFinite(value)?Math.max(0,Math.min(value,max)):0;
const rounds=(value,capacity)=>Math.floor(remaining(value,capacity));

function capturedMagazines(target,fit){
  const npc=fleetFits[fit.hullId];
  const mounts=fit.weaponGroups.secondary.filter(weapon=>weapon.ammo);
  const mounted={};
  const unallocated=new Map();
  function distribute(magazine,battery,ammo,sourceCapacity){
    for(const [index,{id}] of battery.entries()){
      const mount=mounts.find(weapon=>weapon.mountId===id&&weapon.ammo===ammo);
      if(!mount)continue;
      // Captured NPC batteries transfer their original share into larger player magazines.
      const share=fit.fleetFit ? fleetMagazineShare(sourceCapacity,battery.length,index) : mount.rounds;
      const count=rounds(magazine,Math.min(share,mount.rounds));
      mounted[id]=count;
      magazine-=count;
    }
    if(ammo&&magazine>0)unallocated.set(ammo,(unallocated.get(ammo)??0)+magazine);
  }
  if(npc?.mainMagazine!==undefined){
    const weapon=target.resistanceMissiles?'heavyGuided':npc.weapon;
    distribute(rounds(target.mainAmmo??(target.resistanceMissiles?0:npc.mainMagazine),npc.mainMagazine),npc.battery,ammunitionOf(weapon),npc.mainMagazine);
  }
  const rack=npc?.secondaryRack;
  if(rack){
    const ammo=ammunitionOf(rack.weapon);
    if(Array.isArray(target.npcSecondaryMounts)){
      for(const mount of rack.mounts){
        const saved=target.npcSecondaryMounts.find(state=>state?.mountId===mount.id);
        distribute(rounds(saved?.ammo,rack.mountMagazine),[mount],ammo,rack.mountMagazine);
      }
    }else{
      distribute(rounds(target.npcSecondaryAmmo??rack.magazine,rack.magazine),rack.mounts,ammo,rack.magazine);
    }
  }
  trafficGroups(target).forEach((group,index)=>{
    if(group.ammo===null)return;
    const count=Array.isArray(target.npcGroups)?target.npcGroups[index]?.ammo:group.ammo;
    distribute(rounds(count,group.ammo),group.mounts,ammunitionOf(group.weapon.id),group.ammo);
  });
  // Legacy player fits may use a different mount ID for the same ammunition.
  // Reuse only compatible rounds that were left over from the NPC magazines.
  for(const mount of mounts){
    if(Object.hasOwn(mounted,mount.mountId))continue;
    const available=unallocated.get(mount.ammo)??0;
    const count=rounds(available,mount.rounds);
    mounted[mount.mountId]=count;
    unallocated.set(mount.ammo,available-count);
  }
  const primaryRack=fit.secondary?.mountId;
  const ammo=mounted[primaryRack]??0;
  delete mounted[primaryRack];
  return {ammo,mountAmmo:mounted};
}

export function capturedCondition(target,fit,account){
  const limits=combatSystems(fit,account);
  return {
    hull:remaining(target.hull,limits.maxHull),armor:remaining(target.armor,limits.maxArmor),
    shield:remaining(target.shield,limits.maxShield),capacitor:remaining(target.capacitor??NPC_CAPACITY,trainingCapacitorMax(account,fit)),
    ...(target.driveDamaged===true&&{driveDamaged:true}),
    ...(target.hullScars?.length&&{hullScars:structuredClone(target.hullScars)}),
    ...capturedMagazines(target,fit),
  };
}

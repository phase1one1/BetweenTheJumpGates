// The weapon class is a combat role, independent of hold size and boarding tier.
const classes={
  fighter:{
    gunRange:1800,rackRounds:6,missileDamage:32,missileCycle:5,
  },
  escort:{
    gunRange:3100,gunCycle:1.35,beamRange:1500,beamCycle:1.65,mainDamagePerSecond:28,mainEnergyPerSecond:8.2,
    sideRange:1450,sideDamage:7,sideEnergy:3,rackRounds:12,missileDamage:40,missileCycle:4.6,
    power:{megawatts:50,essential:7,capacitorCapacity:180,capacitorRechargeScale:1.55},
  },
  cruiser:{
    gunRange:3700,gunCycle:1.95,beamRange:2100,beamCycle:2.15,mainDamagePerSecond:34,mainEnergyPerSecond:8.8,
    sideRange:1750,sideDamage:9,sideEnergy:3.4,rackRounds:14,missileDamage:48,missileCycle:4.5,
    power:{megawatts:75,essential:10,capacitorCapacity:280,capacitorRechargeScale:1.95},
  },
  capital:{
    gunRange:3600,gunCycle:2.2,beamRange:2350,beamCycle:2.5,mainDamagePerSecond:44,mainEnergyPerSecond:11.5,
    sideRange:1950,sideDamage:10,sideEnergy:3.7,rackRounds:16,missileDamage:54,missileCycleScale:.62,
    power:{megawatts:145,essential:20,capacitorCapacity:600,capacitorRechargeScale:3},
  },
  missileFrigate:{
    sideRange:1250,sideDamage:5,sideEnergy:3,rackRounds:20,missileDamage:64,missileCycle:3.3,
    power:{megawatts:65,essential:9,capacitorCapacity:220,capacitorRechargeScale:1.75},
  },
};

const roles={
  starfury:'fighter','psi-starfury':'fighter',thunderbolt:'fighter','salt-jackal':'fighter','shadow-scout':'fighter',
  olympus:'escort',artemis:'escort',thentus:'escort',maximus:'escort',torotha:'escort',
  hyperion:'cruiser',tloth:'cruiser',vorchan:'cruiser',tinashi:'cruiser','dark-ship':'cruiser','vorlon-transport':'cruiser',
  omega:'capital','omega-hybrid':'capital',nova:'capital',gquan:'capital',octurion:'capital',sharlin:'capital','shadow-vessel':'capital',
  dagkar:'missileFrigate',
};

// Capital beam batteries trade between quicker cycles and heavier individual salvos.
const capitalBatteries={
  omegaLaser:{cycle:2.4,damagePerSecond:44},
  hybridSpinal:{cycle:2.65,damagePerSecond:48},
  gquanLaser:{cycle:2.25,damagePerSecond:42},
  octurionLaser:{cycle:2.8,damagePerSecond:49},
  shadowSlicer:{cycle:2.8,damagePerSecond:51},
};

export function fleetWeaponClass(hullId){
  const balance=classes[roles[hullId]];
  if(!balance)throw new Error('Player fleet weapon class missing for '+hullId);
  return balance;
}

// Player cruisers that feed a tracking turret alongside the main battery.
// The Hyperion also powers point defense at close range.
export const cruiserBatteries=Object.freeze({
  vorchan:{mount:'ion-turrets-1',recharge:3.25},
  hyperion:{mount:'pulse-turrets-1',recharge:3.4},
  tloth:{mount:'plasma-turrets-1',recharge:3.25},
  tinashi:{mount:'bow-emitter',recharge:3.25},
});

export function fleetPlayerPower(hullId,balance,reference){
  const power=balance?.power;
  if(!power)return reference;
  const reactorAvailableW=power.megawatts*1e6,essentialW=power.essential*1e6;
  const scale=(reactorAvailableW-essentialW)/(reference.reactorAvailableW-reference.essentialW);
  // Preserve the stock drive curve and allocation at the new installed wattage.
  return {...reference,reactorAvailableW,essentialW,driveRatedW:reference.driveRatedW*scale,
    weaponRatedW:reference.weaponRatedW*scale,capacitorCapacity:power.capacitorCapacity,
    capacitorRechargeScale:cruiserBatteries[hullId]?.recharge??power.capacitorRechargeScale*(hullId==='shadow-vessel'?1.3125:1)};
}

export const fleetMagazineShare=(magazine,count,index)=>Math.floor(magazine/count)+Number(index<magazine%count);

// Owner 2026-12-18: unguided main guns and the Sharlin's heavy emitter hit harder for the same energy and cadence.
export const fleetMainDamageScale=1.5;
export function tuneFleetWeapon(profile,balance,group){
  const tuned=tuneFleetRole(profile,balance,group);
  // Side guns support the main battery. The lead marker skips them when that battery is a beam (lead-weapon.mjs).
  if(group.side)return {...tuned,supportGun:true};
  const mainGun=group.groupId==='main' || (group.weaponId==='sharlinNeutron' && group.groupId==='heavy-neutron');
  return mainGun && !tuned.pointDefense && tuned.primitive!=='guided_projectile'
    ? {...tuned,damage:tuned.damage*fleetMainDamageScale,...(tuned.chargeSeconds&&{ratedDamage:tuned.damage})} : tuned;
}

export function tuneFleetRole(profile,balance,{weaponId,groupId,side,mountCount}){
  const main=groupId==='main';
  if(profile.pointDefense)return profile;
  if(profile.primitive==='guided_projectile'){
    const damage=Math.max(profile.damage,balance.missileDamage);
    const cooldown=balance.missileCycleScale ? profile.cooldown*balance.missileCycleScale : Math.min(profile.cooldown,balance.missileCycle);
    return {...profile,damage,cooldown,energyCost:profile.energyCost*damage/profile.damage};
  }
  if(profile.primitive==='charged_projectile'){
    // Artemis is an accelerator escort. The Omega's single forward slug is a supporting gun.
    return weaponId==='artemisRail' ? {...profile,damage:main?16:20,cooldown:main?1.85:4.5} : profile;
  }
  if(side){
    if(!balance.sideRange)return profile;
    return {...profile,range:Math.max(profile.range,balance.sideRange),damage:Math.max(profile.damage,balance.sideDamage),
      energyCost:Math.min(profile.energyCost,balance.sideEnergy)};
  }
  if(!main){
    // Sharlin's separate heavy emitter supports the five main neutron guns.
    return weaponId==='sharlinNeutron' && groupId==='heavy-neutron'
      ? {...profile,range:4900,fullRange:2100,falloffRange:3300,cooldown:4.2,energyCost:10}
      : profile;
  }
  const beam=profile.primitive==='beam';
  if(!balance.mainDamagePerSecond){
    return beam||!balance.gunRange?profile:{...profile,range:Math.max(profile.range,balance.gunRange)};
  }
  const battery=balance===classes.capital ? capitalBatteries[weaponId] : undefined;
  const cooldown=Math.min(profile.cooldown,battery?.cycle ?? (beam?balance.beamCycle:balance.gunCycle));
  const damage=Math.max(profile.damage,(battery?.damagePerSecond ?? balance.mainDamagePerSecond)*cooldown/mountCount);
  const energyCost=Math.min(profile.energyCost*damage/profile.damage,balance.mainEnergyPerSecond*cooldown/mountCount);
  // Beam damage keeps the existing falloff shape. Ballistic falloff is set by the shared player rule.
  const reach=beam?{
    fullRange:Math.max(profile.fullRange,balance.beamRange),falloffRange:Math.max(profile.falloffRange,balance.beamRange+950),
  }:{range:Math.max(profile.range,balance.gunRange)};
  if(weaponId==='vorchanPlasma'&&main&&mountCount===2){
    const cadence=1/3;
    // Divide the old paired damage and cost across the shorter firing beats.
    const share=2*cadence/cooldown;
    return {...profile,...reach,damage:damage*share*1.2,energyCost:energyCost*share,cooldown:2*cadence,alternateCadence:cadence};
  }
  return {...profile,...reach,damage,cooldown,energyCost};
}

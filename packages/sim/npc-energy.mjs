import equipment from './flight-equipment.json' with {type:'json'};
import catalog from './outfit-catalog.json' with {type:'json'};
import {driveCapability} from './outfit-performance.mjs';
import {capitalClassScale,isCapitalHull} from './capital-hulls.mjs';
import captainRules from '../../content/systems/npc-captains.json' with {type:'json'};

// NPC weapons share the basic capacitor and cooldown rules. Player fleet
// storage and charger upgrades do not change these NPC figures.
//   recharge/s = 5 + 15*weaponPower, capacity 100, one deduction per shot, no shot while capacitor < cost,
//   cooldown = weapon.cooldown / (0.83 + 0.32*weaponPower).
// NPC hulls carry no reactor data of their own, so every NPC takes the player's default 'balanced' allocation
// (copied from flight.mjs `power.balanced`; npc-energy.test.mjs asserts it still matches a fresh player) on a
// reference player drive: the Kestrel escort for fighter-class hulls, the Meridian shuttle for everything else.
export const NPC_ALLOCATION=Object.freeze({engines:.42,defenses:.18,weapons:.40});
export const NPC_CAPACITY=100;
const fighterHulls=new Set(['starfury','psi-starfury','thunderbolt','shadow-fighter','frazi','sentri','nial','salt-jackal','kestrel','vorlon-fighter','gallery-scout','gallery-breacher']);
// Capital hulls (isCapitalHull, class scale capitalClassScale) get a reactor derived from hull scale s and fed through the same
// driveCapability path as a player drive (reactor -> weaponPower -> recharge and cooldown). Reactor and
// essential load scale with hull volume (s^3); the weapon rating scales with emitter area (s^2), so
// weaponPower = meridian's * s, capped at 1 as for players. capitalClassScale is one value (1.5) for all
// capitals, so they share one figure; non-capital large hulls keep the Meridian drive.
const scaledDrives=new Map();
function capitalDrive(hullId){
  const s=capitalClassScale(hullId),base=equipment.hulls.meridian.drive;
  if(!scaledDrives.has(hullId))scaledDrives.set(hullId,Object.freeze({...base,
    reactorAvailableW:base.reactorAvailableW*s**3,essentialW:base.essentialW*s**3,weaponRatedW:base.weaponRatedW*s**2}));
  return scaledDrives.get(hullId);
}
export const npcDrive=hullId=>fighterHulls.has(hullId) ? equipment.hulls.kestrel.drive :
  isCapitalHull(hullId) ? capitalDrive(hullId) : equipment.hulls.meridian.drive;
const referenceDrive=npcDrive;

export const npcWeaponPower=craft=>driveCapability(NPC_ALLOCATION,referenceDrive(craft?.hullId)).weaponPower;
export const npcRecharge=craft=>5+15*npcWeaponPower(craft);
// cooldown is the full cycle; a sustained beam keeps its whole duration and only the recovery after it scales.
// The crew tier scales the whole gun cycle (veteran 0.92, elite and champion 0.85, owner 2026-11-29; npc-captains.json "cooldown").
export const crewCooldownFactor=craft=>captainRules.tiers[craft?.captainTier]?.cooldown ?? 1;
export const npcCooldown=(craft,weapon)=>{
  const scale=.83+npcWeaponPower(craft)*.32;
  return crewCooldownFactor(craft)*(weapon.beamSeconds>0 ? weapon.beamSeconds+Math.max(0,weapon.cooldown-weapon.beamSeconds)/scale : weapon.cooldown/scale);
};

// Player-catalog analogues. NPC cost = analogue.energyCost * npcDamage / analogue.damage, i.e. the same
// capacitor per point of damage as the player weapon of the same primitive and class.
const profiles={
  pulse:catalog.pulseHead.weaponProfile,            // projectile, thermal: pulse / fusion / plasma bolts
  rapier:equipment.weapons.rapier,                  // projectile, particle: rapid particle guns
  quarry:equipment.weapons.quarry,                  // projectile, particle: heavy slow particle/plasma bolts
  lumen:catalog.laserHead.weaponProfile,            // beam, thermal: light pulse laser
  lance:catalog.surveyLance.weaponProfile,          // beam, particle: heavy laser cannon
  thread:equipment.weapons.thread,                  // beam: neutron-style precision projector
  mediumMissile:catalog.mediumLauncher.weaponProfile // guided_projectile
};
export const npcAnalogues=Object.freeze({
  furyPulse:'pulse',fraziParticle:'rapier',sentriParticle:'rapier',nialFusion:'pulse',
  rangerPatrolNeutron:'thread',omegaLaser:'lance',hybridSpinal:'lance',novaPlasma:'quarry',hyperionPulse:'pulse',olympusPulse:'pulse',thunderboltPulse:'pulse',shadowFighterRay:'thread',gquanLaser:'lance',
  tlothPlasma:'quarry',thentusLaser:'lance',dagkarMissile:'mediumMissile',capitalMissile:'mediumMissile',
  octurionLaser:'lance',vorchanPlasma:'quarry',maximusArray:'rapier',
  b5GridLaser:'lance',b5GridHeavyLaser:'lance',b5GridPulse:'pulse',
  sharlinNeutron:'thread',tinashiFusion:'pulse',torothaFusion:'lance',corsairGun:'rapier',
  championFreighterGun:'rapier',jackalRepeater:'rapier',spurInduction:'rapier',shadowRay:'thread',darkShipBeam:'thread',
  shadowSlicer:'lance',trainer:'lumen',vorlonFighterBeam:'thread',vorlonTransportBeam:'lance',
  mageLance:'thread',sunHawkPlasma:'quarry',gridMissile:'mediumMissile',
});
export const analogueProfile=key=>profiles[key];
export const analogueCost=(key,damage)=>Math.round(profiles[key].energyCost*damage/profiles[key].damage*100)/100;
// Charged accelerators (artemisRail) keep rateAccelerator's damage/4 winding cost, as for players.
export const npcWeaponCost=(id,weapon)=>weapon.chargeSeconds ? weapon.energyCost : analogueCost(npcAnalogues[id],weapon.damage);

// Old saves and freshly spawned ships have no capacitor field: they start full, like a new player.
export function npcCapacitor(craft){
  if(!Number.isFinite(craft.capacitor))craft.capacitor=NPC_CAPACITY;
  return craft.capacitor;
}

// A ready accelerator that is still held occupies the charger, as in flight.mjs (player recharge is suspended
// while chargeProgress>=1 and the trigger is held). The NPC trigger counts as held while chargingTick is
// current; a stale chargeProgress (target left, trigger released) is cleared rather than honoured.
function holdingCharge(craft,tick){
  if(!(craft.chargeProgress>=1))return false;
  if(Number.isFinite(tick) && !(tick-(craft.chargingTick ?? -Infinity)<=1)){craft.chargeProgress=0;return false;}
  return true;
}

// Same formula and dt as flight.mjs tick for pilots. Only drained ships need work.
export function rechargeNpcCapacitors(craftList,dt,tick){
  for(const craft of craftList){
    if(!(craft.capacitor<NPC_CAPACITY) || craft.disabled || craft.destroyed)continue;
    if(holdingCharge(craft,tick))continue;
    craft.capacitor=Math.min(NPC_CAPACITY,Math.max(0,craft.capacitor)+npcRecharge(craft)*dt);
  }
}

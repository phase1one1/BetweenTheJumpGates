import {derivePilotTrainingEffects} from './pilot-training.mjs';
// Capacity is a derived quantity; no new maximum is saved on the account.
export const baseCapacitorMax=fit=>fit?.drive?.capacitorCapacity??100;
export const trainingCapacitorMax=(account,fit)=>baseCapacitorMax(fit)*(1+derivePilotTrainingEffects(account?.training?.ranks).capacitor);
export const pilotCapacitorMax=pilot=>pilot.maxCapacitor??trainingCapacitorMax(pilot.account??pilot);
export const clampCapacitor=(charge,max)=>Number.isFinite(charge)?Math.max(0,Math.min(max,charge)):0;
export const trainingShieldMax=(fit,account)=>Math.max(0,fit?.shield??0)*(1+derivePilotTrainingEffects(account?.training?.ranks).shieldCapacity);
// Shield Transfer: stored charge becomes shield. A full shield, an empty capacitor or the charge kept for point
// defense (`reserve`, from interceptReserve) stops it, and it takes charge only for the shield it gives.
const shieldRoom=pilot=>pilot.maxShield>0&&Number.isFinite(pilot.shield)?Math.max(0,pilot.maxShield-pilot.shield):0;
const spareCharge=(pilot,reserve)=>Number.isFinite(pilot.capacitor)?Math.max(0,pilot.capacitor-reserve):0;
// A press needs a unit of charge to spare and a damaged shield.
export const canTransferToShield=(pilot,reserve=0)=>shieldRoom(pilot)>1e-9&&spareCharge(pilot,reserve)>=1;
export const transferCanFlow=(pilot,reserve=0)=>shieldRoom(pilot)>1e-9&&spareCharge(pilot,reserve)>1e-9;
export function transferToShield(pilot,rates,dt,reserve=0){
  const room=shieldRoom(pilot);
  const spend=Math.min(rates.charge*pilotCapacitorMax(pilot)*dt,spareCharge(pilot,reserve),room/rates.conversion);
  if(!(spend>0))return;
  pilot.capacitor=Math.max(0,pilot.capacitor-spend);
  pilot.shield=Math.min(pilot.maxShield,pilot.shield+spend*rates.conversion);
}
// The pilot's own energy guns hold fire while a transfer flows; missiles and guns that draw no charge do not.
// stepShieldTransfer keeps the mark; firing (player-fire.mjs) and the client's dry-fire line read the rule.
const flowing=new WeakSet();
export const markShieldTransfer=(pilot,on)=>{if(on)flowing.add(pilot);else flowing.delete(pilot);};
export const heldByShieldTransfer=weapon=>weapon.primitive!=='guided_projectile'&&
  (weapon.energyCost>0||weapon.holdEnergyPerSecond>0||weapon.heldEnergyPerSecond>0);
export const transferHoldsFire=(pilot,weapon)=>flowing.has(pilot)&&heldByShieldTransfer(weapon);
// Call immediately after changing ranks, with the previous ranks. Fit changes use
// combatSystems(fit, account) and retain the existing shield fraction instead.
export function refreshTrainingPower(pilot,fit,previousRanks,describeParkedFit){
  const oldCap=trainingCapacitorMax({training:{ranks:previousRanks}},fit),newCap=trainingCapacitorMax(pilot.account,fit);
  const oldShieldFactor=1+derivePilotTrainingEffects(previousRanks).shieldCapacity;
  const newShieldFactor=1+derivePilotTrainingEffects(pilot.account?.training?.ranks).shieldCapacity;
  const capFraction=clampCapacitor(pilot.capacitor,oldCap)/oldCap;
  const shieldFraction=pilot.maxShield>0 && Number.isFinite(pilot.shield)?Math.max(0,Math.min(1,pilot.shield/pilot.maxShield)):0;
  pilot.maxShield=trainingShieldMax(fit,pilot.account);pilot.shield=pilot.maxShield*shieldFraction;
  pilot.maxCapacitor=newCap;pilot.capacitor=newCap*capFraction;
  // Parked ships save shield charge but not maximum. Keep their charge fraction
  // when training changes; all fitted shield maxima receive the same factor.
  if(oldShieldFactor!==newShieldFactor)for(const ship of pilot.account?.parkedShips??[]){
    if(Number.isFinite(ship.shield) && ship.shield>=0)ship.shield*=newShieldFactor/oldShieldFactor;
  }
  // The same training multiplier applies to each hull's own capacitor.
  if(oldCap!==newCap)for(const ship of pilot.account?.parkedShips??[]){
    if(!Number.isFinite(ship.capacitor))continue;
    const parkedFit=describeParkedFit?.(ship),ratio=newCap/oldCap;
    const maximum=parkedFit?trainingCapacitorMax(pilot.account,parkedFit):Number.MAX_SAFE_INTEGER;
    ship.capacitor=clampCapacitor(ship.capacitor,maximum/ratio)*ratio;
  }
}

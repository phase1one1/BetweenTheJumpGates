import {lootStat} from './loot-items.mjs';
import {surgeFactor} from './power-surge.mjs';

export function driveCapability(allocation,drive) {
  // Accepted power-v1 default curves, with validated ship loadout drive values.
  const distributableW = Math.max(0, drive.reactorAvailableW - drive.essentialW);
  const engineAvailableW = Math.min(distributableW * allocation.engines, drive.driveRatedW);
  const enginePower = engineAvailableW / drive.driveRatedW;
  const weaponPower = Math.min(1, distributableW * allocation.weapons / drive.weaponRatedW);
  return {
    engineAvailableW, enginePower, weaponPower,
    yawLimit:(.77+enginePower*.29)*(drive.turnScale ?? 1),
    pitchLimit:.72*(drive.turnScale ?? 1),
    rollLimit:1.5*(drive.rollScale ?? 1),
    ratedAcceleration: drive.driveRatedThrustN * enginePower * drive.thrustHealthFactor / drive.loadedMassKg,
    speedLimit: drive.driveSupportedSpeedMps * Math.sqrt(enginePower) * drive.driveHealthFactor,
  };
}

// Capacitor charge regained per second by a fitted drive's reactor share, before surges, traits and auxiliaries.
export const capacitorRechargeRate=(weaponPower,scale)=>(5+15*weaponPower)*(scale??1);

export function poweredShieldRecharge(fit,pilot) {
  const baseline=fit.hull.drive.reactorAvailableW-fit.hull.drive.essentialW;
  const available=fit.drive.reactorAvailableW*(pilot.eliteSystemFx?.reactorMultiplier??1)-fit.drive.essentialW;
  const share=Math.min(1,pilot.allocation.defenses*available/baseline);
  return fit.recharge*share*surgeFactor(pilot,'defenses')*(1+lootStat(pilot,'screen'));
}

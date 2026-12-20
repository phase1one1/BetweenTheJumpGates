import {interceptReserve} from './point-defense.mjs';

export const OVERDRIVE_START=30;
export const OVERDRIVE_FLOOR=15;
export const overdriveFloor=(world,pilot)=>Math.max(OVERDRIVE_FLOOR,world?interceptReserve(world,pilot):0);
export const overdriveHasCharge=(pilot,floor)=>Number.isFinite(pilot.capacitor)&&pilot.capacitor>floor&&
  (pilot.overdrive===true||pilot.capacitor>=OVERDRIVE_START);

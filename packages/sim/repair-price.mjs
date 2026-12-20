// The one price rule for ship repairs (owner 2026-12-20), worked out from ship stats: bigger ships and worse damage cost more.
//   full rebuild = rate x 4 x (dry mass / 100 t)^0.85, so a bigger ship costs more but less per tonne
//   price        = full rebuild x (a quarter for the inspection + three quarters x share of hull and armor missing)
// The rate is the berth's own `services.hangar.repair`, so the port's price level, the Psi Corps surcharge and the standing discount
// all work on it unchanged. Shields recharge by themselves: a ship missing only those, or only its drive, pays the inspection.
import {resolvePilotLoadoutSafe} from './flight-content.mjs';

/** The ship a rate is quoted for: a 100 t shuttle pays four times the rate for a full rebuild. */
export const REFERENCE_KG=100_000,REFERENCE_RATES=4;
/** Below 1, capital ships get a lower price per tonne (owner 2026-12-20: scale down the top end a bit). */
export const SIZE_EXPONENT=0.85;
export const INSPECTION_SHARE=0.25;
/** A patrol ship's field kit: dearer than any port, so a berth is always the cheaper choice. */
export const FIELD_REPAIR_RATE=36;

/** Hull, armor or drive damage: what a repair crew has to work on. */
export const structureDamaged=pilot=>!!pilot.driveDamaged||pilot.hull<pilot.maxHull||pilot.armor<pilot.maxArmor;
export const needsRepair=pilot=>structureDamaged(pilot)||pilot.shield<pilot.maxShield;

function missingShare({hull,maxHull,armor,maxArmor}){
  const full=maxHull+maxArmor,share=1-(Math.min(hull,maxHull)+Math.min(armor,maxArmor))/full;
  return Number.isFinite(share)?Math.max(0,Math.min(1,share)):0;
}
/** Credits for a full repair at this rate; undefined where no repair is offered. */
export function repairPrice(pilot,rate){
  if(!Number.isFinite(rate)||rate<=0)return;
  // A ship whose fit can't be read still has to be repairable: price it as the reference ship.
  const massKg=resolvePilotLoadoutSafe(pilot)?.hull.dryMassKg??REFERENCE_KG;
  const rebuild=rate*REFERENCE_RATES*(massKg/REFERENCE_KG)**SIZE_EXPONENT;
  return Math.max(1,Math.ceil(rebuild*(INSPECTION_SHARE+(1-INSPECTION_SHARE)*missingShare(pilot))));
}

// Overdrive (owner 2026-11-29): a player-only burst of speed and thrust, paid from the weapon capacitor like a held beam.
//
// The pilot holds Shift while thrusting forward (input.overdrive). While it is engaged:
//   - top speed x (1 + profile.speed) and acceleration x (1 + profile.thrust), on top of every other drive multiplier
//     (the outfit's own speedMultiplier, a Rare or Unique roll of it, trait bursts). Applied in flight.stepPilotMotion.
//   - the turn rate is untouched (higher speed already widens the turning circle) and nothing here ever sets pilot.shieldDelay,
//     so the shield keeps recharging normally.
//   - the capacitor drains at profile.drain energy a second, scaled by the engine power allocation, while the normal recharge
//     keeps running. It starts at 30 or more, and cuts out at 15, or at the point-defence intercept reserve when that is higher
//     (the reserve is never taken). There is no timer and no cooldown: it can engage again once the capacitor is back at 30.
// NPCs never use it: only pilots in world.pilots reach this step, and the gate/trade autopilot helms carry no overdrive input.
import {overdriveFloor,overdriveHasCharge} from './overdrive-budget.mjs';
export {OVERDRIVE_START,OVERDRIVE_FLOOR,overdriveFloor} from './overdrive-budget.mjs';
import {resolvePilotLoadoutSafe as resolvePilotLoadout} from './flight-content.mjs';
import {stockOverdrive} from './overdrive-profile.mjs';
import {traitOverdriveBegin,traitOverdrivePaid} from './unique-traits.mjs';
import {pilotWindModifiers} from './pilot-training-runtime.mjs';

/** The profile of a hull's stock drive (a drive outfit without its own `overdrive`). */
export const OVERDRIVE_DEFAULT=stockOverdrive;
export const OVERDRIVE_RELEASE_HOLD=2.5;
// The engine share of the reactor runs from 25 % (the weapons preset) to 72 % (the engines preset). Drain is 1.25x at the
// lowest and 0.75x at the highest, linear between.
export const OVERDRIVE_ENGINE_RANGE=Object.freeze({low:.25,high:.72});
export const OVERDRIVE_DRAIN_SCALE=Object.freeze({low:1.25,high:.75});

export const overdriveProfile=drive=>drive?.overdrive??OVERDRIVE_DEFAULT;
export function overdriveDrainScale(allocation){
  const {low,high}=OVERDRIVE_ENGINE_RANGE,share=Math.max(0,Math.min(1,((allocation?.engines??.42)-low)/(high-low)));
  return OVERDRIVE_DRAIN_SCALE.low+(OVERDRIVE_DRAIN_SCALE.high-OVERDRIVE_DRAIN_SCALE.low)*share;
}
/** Energy a second the engaged overdrive takes from the capacitor at the pilot's present engine allocation. */
export const overdriveDrainRate=(pilot,drive)=>overdriveProfile(drive).drain*overdriveDrainScale(pilot.allocation)*
  ((drive?.capacitorCapacity??100)/100)*(pilot.eliteSystemFx?.overdriveCost??1);

const flying=pilot=>!pilot.docked&&!pilot.jump&&!pilot.disabled&&!(pilot.trainingRecoverySeconds>0);

// Shared by the room and prediction. Only a Shift release earns a hold; another
// engagement cannot renew it until motion has returned to the cruise envelope.
export function stopOverdriveForInput(pilot,input=pilot.input??{}){
  if(!flying(pilot)||input.brake){pilot.overdrive=false;pilot.overdriveHold=0;return true;}
  if(input.overdrive!==true || !(input.thrust>0)){
    if(!(input.thrust>0) && input.overdrive===true)pilot.overdriveHold=0;
    if(pilot.overdrive && input.overdrive!==true && !pilot.overdriveHoldUsed){
      pilot.overdriveHold=OVERDRIVE_RELEASE_HOLD;
      pilot.overdriveHoldUsed=true;
    }
    pilot.overdrive=false;return true;
  }
  return false;
}

/** One tick of the engage/drain rule, before the pilot's motion step. Sets pilot.overdrive (read by stepPilotMotion and the snapshot). */
export function stepOverdrive(world,pilot,dt){
  const input=pilot.input??{};
  const floor=overdriveFloor(world,pilot);
  pilot.overdriveFloor=Math.round(floor*10)/10;
  if(stopOverdriveForInput(pilot,input))return;
  const begun=!pilot.overdrive;
  if(begun){
    if(!overdriveHasCharge(pilot,floor)){pilot.overdrive=false;return;}
    pilot.overdrive=true;
    traitOverdriveBegin(pilot);
  }
  const drive=resolvePilotLoadout(pilot)?.drive;
  const cost=overdriveDrainRate(pilot,drive)*traitOverdrivePaid(pilot,dt)*pilotWindModifiers(pilot).drainMultiplier;
  const next=pilot.capacitor-cost;
  if(next<=floor){
    // Out of room: take only what is above the floor and cut out for this tick.
    pilot.capacitor=Math.min(pilot.capacitor,Math.max(next,floor));
    pilot.overdrive=false;
    pilot.overdriveHold=0;
    return;
  }
  pilot.capacitor=next;
}

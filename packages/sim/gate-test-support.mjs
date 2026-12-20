import {slotPosition} from './gate-staging.mjs';
import {gateYaw} from './gate-frame.mjs';
import {tickRegion} from './regional.mjs';

// Test helpers for gate travel. Not used by the game.

// Put a ship exactly on a staging slot, facing the gate and at rest: it is staged, so a jump request goes straight to charging.
export function placeAtSlot(world,pilot,slot=pilot.gateStage?.slot ?? 0) {
  const spot=slotPosition(world.gate,slot);
  Object.assign(pilot,{...spot,yaw:gateYaw(world.gate,0),pitch:0,roll:0,vx:0,vy:0,vz:0,speed:0,docked:false,portId:null});
  return spot;
}

// Tick until the pilot has no jump or staging left, or the budget runs out.
export function flyUntilClear(region,pilot,{seconds=120,dt=1/30,after}={}) {
  for(let i=0;i<seconds/dt && (pilot.jump || pilot.gateStage);i++) {
    tickRegion(region,dt);
    after?.();
  }
  return !pilot.jump && !pilot.gateStage;
}

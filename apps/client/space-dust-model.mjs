// Pure rules for the space dust (space-dust.js): when it shows, how strong it is and what the surroundings add.
// Presentation only; nothing here reaches the sim.

export const DUST_FAR={count:1100,box:240};
export const DUST_GRIT={count:420,box:90};
export const DUST_QUIET_SPEED=30;   // m/s: nothing below this
export const DUST_FULL_SPEED=220;   // m/s: full strength (a fast hull near full burn, any hull in overdrive)
const MAX_SPEED=900;                // a faster reading is a rebase, not flight

const clamp=(v,low=0,high=1)=>Math.max(low,Math.min(high,v));
const smooth=(a,b,v)=>{const t=clamp((v-a)/(b-a));return t*t*(3-2*t);};

// Strength from speed: invisible when stopped, light at cruise, clear at full burn.
export function speedStrength(speed) {
  if(!Number.isFinite(speed) || speed>MAX_SPEED)return 0;
  return smooth(DUST_QUIET_SPEED,DUST_FULL_SPEED,speed);
}

// The wrap offset of a fixed mote lattice, computed in double precision so far-off systems stay steady in the shader.
export function wrapOffset(value,box) { const r=value%box;return r<0?r+box:r; }

// Cases with no dust: every view that is not the pilot's own flight in real space.
export function dustHidden({quality,reduced,ownShip,docked,jumping,recovering,hyper,cinematic}) {
  return quality!=='high' || !!reduced || !ownShip || !!docked || !!jumping || !!recovering || !!hyper || !!cinematic;
}

// 0..1 presence of rocks, of a low orbit, and of any close surface, from distances to their edges (metres).
export const rockPresence=gap=>1-smooth(80,900,gap);
export const orbitPresence=(gap,radius)=>1-smooth(radius*.08,radius*.45,gap);
export const gritPresence=gap=>1-smooth(12,130,gap);

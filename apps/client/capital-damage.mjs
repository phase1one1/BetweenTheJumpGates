// How badly a capital ship shows its damage: which hulls burn, how many fires, and the shape of one venting fire.
// Pure rules, so the client tests can check them without a renderer. capital-fires.js draws them.
export const FIRE_ONSET=.45;// share of the hull lost before the first fire
export const MAX_FIRES=9;
const clamp=v=>Math.max(0,Math.min(1,v));

// Shadow and Vorlon ships are grown, not built: no plating, compartments or deck fires.
export const burnsLikeSteel=hullId=>!!hullId&&!/^(?:shadow-|vorlon-|dark-ship$)/.test(hullId);

/** Share of the hull that looks destroyed, 0 to 1, from the published row. A disabled ship with a whole hull does not burn. */
export function shownDamage(row){
  if(!row||row.shrouded||!(row.hull>0)||!(row.maxHull>0))return 0;
  const share=row.crippled&&Number.isFinite(row.shownHull)?row.shownHull:row.hull/row.maxHull;
  const wound=row.battleDamage>0?Math.min(1,row.battleDamage):0;
  return clamp(Math.max(1-share,wound));
}

/** Fires alight at this damage: 0 above 55% hull, growing to all of them just before the end. */
export function firesAlight(damage,limit=MAX_FIRES){
  if(!(damage>FIRE_ONSET))return 0;
  return Math.min(limit,1+Math.floor((limit-1)*clamp((damage-FIRE_ONSET)/(.93-FIRE_ONSET))));
}
/** Size of each fire: the last ones are about twice the first. */
export const fireScale=damage=>.65+.75*clamp((damage-FIRE_ONSET)/(1-FIRE_ONSET));

/** One puff of escaping, burning air. `t` runs 0 to 1 over its life: distance along the jet, size, colour and opacity. */
export function ventPuff(t,out={}){
  const reach=1-(1-t)**2,heat=(1-t)**1.6;
  out.reach=reach;out.size=.55+1.05*reach;
  out.r=1;out.g=.36+.56*heat;out.b=.12+.5*heat*heat;
  out.a=Math.min(1,t*9)*(1-t)**1.35;
  return out;
}

/** Power left in one hull section during the reactor warning: steady, a short stutter, then dark for good. */
export function sectionPower(age,darkAt,seed){
  if(age>=darkAt)return 0;
  const left=darkAt-age;
  if(left>.75)return 1;
  const beat=Math.sin((Math.floor(age*8)+seed)*12.9898)*43758.5453;
  return beat-Math.floor(beat)<.45?.15:1;
}

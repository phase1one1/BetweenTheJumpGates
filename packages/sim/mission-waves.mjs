// Second waves for rank-scaled hostile spawns (owner 2026-12-05): from level WAVE_LEVEL the opposition arrives in two wings.
// General engine feature, not a raider special case: any rank-scaled hostile attacker spawn splits when the run's committed level reaches it.
// The second wing waits in `run.waves` (additive, optional) and spawns into the SAME group 30-45 s after the first, or as soon as the first wing is
// mostly down, whichever comes first, offset from the site at another bearing. The first wing is never the whole group while a wing is pending,
// so a "destroy the group" objective cannot finish early: the wing is released before the first one is gone.
import {committedLevel,isRankScaled} from './combat-rank-scaling.mjs';
export const WAVE_LEVEL=10,WAVE_DELAY_MIN=30,WAVE_DELAY_SPAN=15,WAVE_DISTANCE=2600;
function unit(text){let value=2166136261;for(const char of text)value=Math.imul(value^char.charCodeAt(0),16777619);return (value>>>0)/4294967296;}
/** Splits a spawn's ship specs into waves: [{specs}] with the plan of the second (due after `delay` s, at `offset` from the site), or one wave. */
export function planWaves(run,effect,specs){
  const level=committedLevel(run);
  if(!effect.hostile||!isRankScaled(run.definitionSnapshot)||effect.single||level<WAVE_LEVEL||specs.length<2)return {first:specs,second:[]};
  const size=Math.ceil(specs.length/2),seed=run.id+':'+effect.group+':wave';
  // Another bearing: the second wing comes in from the opposite half of the circle to the first wing's formation (which flies along the site's +z).
  const angle=Math.PI*(.5+unit(seed+':bearing')),offset=[Math.round(Math.cos(angle)*WAVE_DISTANCE),0,Math.round(Math.sin(angle)*WAVE_DISTANCE)];
  return {first:specs.slice(0,size),second:specs.slice(size),delay:WAVE_DELAY_MIN+Math.floor(unit(seed+':delay')*WAVE_DELAY_SPAN),offset};
}
const alive=ship=>ship&&!ship.destroyed&&!ship.disabled&&ship.hull>0&&!ship.escaped;
/** Is this wave due? The clock ran out, or at most half of what is already out is still flying. */
export function waveDue(run,wave,ships){
  if(run.elapsed>=wave.due)return true;
  return ships.filter(alive).length<=Math.floor(wave.next/2);
}

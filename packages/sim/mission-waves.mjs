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
  if(wave.timed)return false;// a replacement (mission-lure.mjs) keeps to its clock
  return ships.filter(alive).length<=Math.floor(wave.next/2);
}
// Ships that join a living group (`spawn` with `join:true`): boats that leave one by one but count as one group. The group must have been spawned
// before by an ordinary spawn of the same side; where they come from, their orders and their route are written out like any spawn's. Nothing
// happens when that group was left out by its own `when`, or has gone to another system. `record.joined` lists who came with which step.
const NO_JOIN=['carrierGroup','sharedPoint','chance','hostileOnRelease'];
export function joinProblem(item){
  if(item.join!==true)return 'join must be true when set';
  const field=NO_JOIN.find(key=>item[key]!==undefined)??(item.arrival==='shared'?'a shared arrival':null);
  return field?'a joining spawn cannot use '+field:null;
}
export function joinTargetProblem(item,first,effects){
  if(!first)return 'join needs an ordinary spawn of the group '+item.group;
  if(!!first.hostile!==!!item.hostile||first.hostileOnRelease||first.carrierGroup)return 'joining ships must be on the side of a plain group '+item.group;
  return first.systemId===item.systemId||effects.some(effect=>effect.type==='transit'&&effect.group===item.group&&effect.systemId===item.systemId)?null:'join in a system the group never reaches '+item.group;
}
/** The first free number for a joining ship: an id is never used twice, also not that of one whose outcome is still on record. */
export function joinedFrom(record){
  const used=[...record.ids,...Object.keys(record.outcomes??{})].map(id=>Number.parseInt(id.split(':').at(-1),10)).filter(Number.isInteger);
  return Math.max(-1,...used)+1;
}
/** A retried step starts without the ships it had added itself; the group they joined stays. */
export function dropJoined(region,run,nodes){
  for(const record of Object.values(run.groups)){
    const gone=new Set(record.joined?.filter(row=>nodes.includes(row.node)).flatMap(row=>row.ids));
    if(!gone.size)continue;
    record.joined=record.joined.filter(row=>!nodes.includes(row.node));
    record.ids=record.ids.filter(id=>!gone.has(id));
    for(const id of gone)delete record.outcomes?.[id];
    const world=region.get(record.systemId);
    if(world)world.traffic=world.traffic.filter(ship=>!gone.has(ship.id));
  }
}

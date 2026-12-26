// Who is about to act on whom in a standoff (mission-standoff.mjs), without its rules, so the charge glow (charge-beam.mjs) can read it too.
import {hullRadius} from './formations.mjs';

export const standoffSpec=run=>run?.definitionSnapshot?.nodes?.[run.node]?.standoff??null;
export const standoffVisit=run=>run.history?.length??0;
/** The state of the step's own standoff, or null when the stored one belongs to another step or an earlier try. */
export const liveStandoff=run=>run?.standoff?.node===run?.node&&run.standoff.visit===standoffVisit(run)?run.standoff:null;
export const apart=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const flying=ship=>!!ship&&!ship.destroyed&&!ship.disabled&&ship.hull>0&&!ship.missionDeparted;

const shipsOf=(region,run,group)=>{
  const record=run.groups?.[group];
  return record?(region.get(record.systemId)?.traffic??[]).filter(ship=>record.ids.includes(ship.id)&&flying(ship)):[];
};
// The two ships of a call, or null when either side is no longer there.
export function standoffPair(region,run,call){
  const from=shipsOf(region,run,call.group)[0];
  if(!from)return null;
  const to=shipsOf(region,run,call.target).sort((a,b)=>apart(from,a)-apart(from,b)||(a.id<b.id?-1:1))[0];
  return to?{from,to,systemId:run.groups[call.group].systemId}:null;
}
const AIM_REACH=100;
/**
 * The calling ship's guns, as a row for charge-beam.mjs: the glow at the bow, a short stretch towards what it aims at (`reach` metres, well short of the target, so nobody takes it for a shot), and the charge, which climbs for
 * `glow` seconds after the call, waits there, and sinks as the ship is calmed. Null without `glow`, between calls, and in other systems.
 */
export function standoffGlow(region,run,systemId){
  const spec=standoffSpec(run),state=liveStandoff(run);
  if(!spec?.glow||!state?.open||state.over||run.groups?.[spec.calls[state.call]?.group]?.systemId!==systemId)return null;
  const pair=standoffPair(region,run,spec.calls[state.call]);
  if(!pair)return null;
  const {from,to}=pair,gap=apart(from,to)||1,out=Math.min(hullRadius(from.hullId),gap/2)/gap,point=t=>[from.x+(to.x-from.x)*t,from.y+(to.y-from.y)*t,from.z+(to.z-from.z)*t].map(Math.round);
  const calm=spec.settle?1-state.held/spec.settle:1;
  return {id:run.id+':'+run.node+':standoff',seconds:spec.glow,age:Math.round(Math.min(state.lit??0,spec.glow)*calm*10)/10,ships:[point(out)],aim:[point(1)],reach:Math.round(Math.min(AIM_REACH,gap/4)),ids:[from.id]};
}

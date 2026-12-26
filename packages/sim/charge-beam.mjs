// Countdown with a charging weapon (chapter 4.4 `grid`; engine item 5). The effect `{type:'chargeBeam', group, seconds}` records a charge on
// the run (`run.chargeBeams`, additive, at most MAX_CHARGES). It is cosmetic: the countdown that matters is the node's own `timeout` with
// `onFailure`, and "any platform fires" is exactly "the clock ran out with one alive". The charge only makes the clock visible: its age is
// measured from the charge's start on the node clock (`clockElapsed`). The pilot's own snapshot carries one row per charge in their system
// (`chargeBeams`) with the position of every living ship of the group, so the client needs no lookup. Ships that are destroyed drop out of the
// row; the row goes with the last one, and with the node.
// The ship that is calling in a standoff (mission-standoff.mjs `glow`) is a row too. It aims at a ship and not at the planet: `aim`, one point per ship, with a short `reach`.
import {clockElapsed} from './mission-objective-lines.mjs';
import {standoffGlow} from './standoff-ships.mjs';

export const MAX_CHARGES=4;
export const MAX_CHARGE_SHIPS=8;
const finite=value=>Number.isFinite(value)?value:0;
const keyOf=pilot=>pilot.legalId||pilot.id;

export function startChargeBeam(run,effect,receipt){
  const list=run.chargeBeams??=[];
  if(list.some(charge=>charge.id===receipt))return;
  const startedAt=finite(clockElapsed(run.definitionSnapshot?.nodes?.[run.node]??{},run));
  list.push({id:receipt,group:effect.group,seconds:effect.seconds,node:run.node,...(startedAt>0&&{startedAt})});
  while(list.length>MAX_CHARGES)list.shift();
}

// The viewer's rows (spread into their snapshot): nothing unless a charge is on in their system and the run is still at the node that began it.
export function chargeBeamView(region,world,pilot){
  const graph=region.missionGraph;
  if(!graph)return null;
  const key=keyOf(pilot),rows=[];
  for(const run of graph.runs??[]){
    if(run.stage!=='active'||!run.chargeBeams?.length&&!run.standoff||!run.members?.some(member=>member.id===key))continue;
    const glow=standoffGlow(region,run,world.systemId);
    if(glow)rows.push(glow);
    const node=run.definitionSnapshot?.nodes?.[run.node];
    for(const charge of run.chargeBeams??[]){
      const record=run.groups?.[charge.group];
      if(!node||charge.node!==run.node||record?.systemId!==world.systemId)continue;
      // A scripted reserve leaves a stored charge until the final impact, even with the emitter's crew disabled.
      const living=world.traffic.filter(entry=>record.ids.includes(entry.id)&&!entry.destroyed&&(!entry.disabled||entry.scriptedHullFloor)&&entry.hull>0).slice(0,MAX_CHARGE_SHIPS);
      if(!living.length)continue;
      const ships=living.map(entry=>[Math.round(finite(entry.x)),Math.round(finite(entry.y)),Math.round(finite(entry.z))]);
      const age=Math.max(0,finite(clockElapsed(node,run))-finite(charge.startedAt));
      rows.push({id:charge.id,seconds:charge.seconds,age:Math.round(age*10)/10,ships,ids:living.map(entry=>entry.id)});
    }
  }
  return rows.length?{chargeBeams:rows}:null;
}

// Planet strikes (chapter 4-5 contract item 5). The effect `{type:'bodyStrike', systemId, kind:'shatter'|'bombard', by, chargeSeconds, flag?}`
// (`bombard` also takes `city`, a direction from the planet's centre: the shots fall on that one place, which burns while the strike lasts)
// (`burning`, with `city` and no `by`, is a place that is already on fire: the fires without any shots, for a city that ships fire on with their own
// guns, station-combat.mjs, or have finished firing on)
// is one-off and cosmetic: no damage, no world state. The strike is recorded on the run (`run.bodyStrikes`, additive, at most MAX_STRIKES) and
// shown only to the run's members that are in that system, through their own snapshot (`bodyStrikes`). A `shatter` with a flag also sets
// that flag in the mission state; the debris field then stays for every pilot whose campaign flags hold a flag listed in
// content/systems/body-strikes.json (`bodyShattered` in their snapshot; `wound` there is the direction from the planet's centre the beam came from, so
// that the field a pilot comes back to is the one the strike left). `bodyStrikeAhead`: the step the run is on will shatter the planet; it holds that direction. The client draws it (apps/client/body-strike-view.js).
import {primaryBody} from './system-bodies.mjs';
import strikeBodies from '../../content/systems/body-strikes.json' with {type:'json'};

export const MAX_STRIKES=4;
export const SHATTER_SECONDS=24;// after the charge: the beam, the crust failing, the break and the pieces drifting out (apps/client/shatter-plan.mjs)
export const BOMBARD_LIMIT_SECONDS=900;
export const GLASS_SECONDS=16;// `glass` (failure cinematic): beams from the ships onto the planet's face, scorch spreading; never a lasting world change
export const MAX_GLASS_SHIPS=6;
const bodyNames={sol:'Earth'};// the HUD name for a body that is not a shatter row

export function startBodyStrike(region,state,run,effect,receipt){
  const list=run.bodyStrikes??=[];
  if(list.some(strike=>strike.id===receipt))return;
  list.push({id:receipt,systemId:effect.systemId,kind:effect.kind,...(effect.by&&{by:effect.by}),charge:effect.chargeSeconds,at:Math.max(0,state.clock??0),node:run.node,...(effect.city&&{city:[...effect.city]})});
  while(list.length>MAX_STRIKES)list.shift();
  if(effect.kind==='shatter'&&effect.flag)state.flags[effect.flag]=true;
}

// Whether a step of a mission shatters a planet of this system: its pilots' clients build the scene ahead of it, in idle time.
const planned=new WeakMap();
function shatterPlanned(node,systemId){
  if(!node)return false;
  if(!planned.has(node))planned.set(node,[...(node.enter??[]),...(node.events??[]).flatMap(event=>event.effects??[])].filter(effect=>effect.type==='bodyStrike'&&effect.kind==='shatter').map(effect=>effect.systemId));
  return planned.get(node).includes(systemId);
}

const keyOf=pilot=>pilot.legalId||pilot.id;
const bodyRow=systemId=>strikeBodies.find(entry=>entry.systemId===systemId);
/** The row of a planet that this campaign has already lost, or undefined. */
export const shatteredBody=(region,systemId)=>strikeBodies.find(entry=>entry.systemId===systemId&&region.missionGraph?.flags?.[entry.flag]);
// Where a beam struck, as a direction from the planet's centre. It stays where it was when the beam came, whatever the ship does later, and it is the
// listed wound when the ship stood where that one was measured: the field a pilot comes back to is then the very one the strike left.
const wounds=new WeakMap();
const unit=v=>{const m=Math.hypot(...v)||1;return v.map(x=>x/m);};
function woundOf(strike,systemId,from,age){
  const held=wounds.get(strike);
  if(held&&(age>strike.charge||!from))return held;
  const body=primaryBody(systemId),listed=bodyRow(systemId)?.wound,way=from?unit([from[0]-body.x,from[1]-body.y,from[2]-body.z]):null;
  const near=way&&listed&&unit(listed).reduce((sum,v,i)=>sum+v*way[i],0)>.995;
  const wound=near||!way?listed??[.3,.9,-.3]:way.map(v=>Math.round(v*1e4)/1e4);
  wounds.set(strike,wound);return wound;
}
/** Every shatter under way in a system, the newest first: {members (keys), age, charge, wound}. */
export function shatterFor(region,world){
  const graph=region.missionGraph,out=[];
  for(const run of graph?.runs??[]){
    if(run.stage!=='active'||!run.bodyStrikes?.length)continue;
    for(const strike of run.bodyStrikes){
      const age=Math.max(0,(graph.clock??0)-strike.at);
      if(strike.kind!=='shatter'||strike.systemId!==world.systemId||age>strike.charge+SHATTER_SECONDS)continue;
      out.unshift({members:new Set((run.members??[]).map(member=>member.id)),age,charge:strike.charge,wound:woundOf(strike,world.systemId,striker(region,run,strike.by)?.at,age)});
    }
  }
  return out;
}
// Every living ship of the group (at most MAX_GLASS_SHIPS), for a glass strike's beams.
function strikers(region,run,group){
  const record=run.groups?.[group],world=record&&region.get(record.systemId);
  return (world?.traffic.filter(entry=>record.ids.includes(entry.id)&&!entry.destroyed&&entry.hull>0)??[]).slice(0,MAX_GLASS_SHIPS)
    .map(ship=>[Math.round(ship.x),Math.round(ship.y),Math.round(ship.z)]);
}
function striker(region,run,group){
  const record=run.groups?.[group],world=record&&region.get(record.systemId);
  const ship=world?.traffic.find(entry=>record.ids.includes(entry.id)&&!entry.destroyed&&entry.hull>0);
  return ship?{id:ship.id,at:[Math.round(ship.x),Math.round(ship.y),Math.round(ship.z)]}:null;
}
// The viewer's own rows (spread into their snapshot): nothing at all unless a strike is on or a listed flag is held.
export function bodyStrikeView(region,world,pilot){
  const graph=region.missionGraph;
  if(!graph)return null;
  const out={},clock=graph.clock??0,key=keyOf(pilot),strikes=[];
  const name=strikeBodies.find(entry=>entry.systemId===world.systemId)?.name??bodyNames[world.systemId]??world.systemName??world.systemId;// the planet's name for the HUD alert
  for(const run of graph.runs??[]){
    if(run.stage!=='active'||!run.members?.some(member=>member.id===key))continue;
    if(shatterPlanned(run.definitionSnapshot?.nodes?.[run.node],world.systemId))out.bodyStrikeAhead=strikeBodies.find(entry=>entry.systemId===world.systemId)?.wound??[0,1,0];
    for(const strike of run.bodyStrikes??[]){
      if(strike.systemId!==world.systemId)continue;
      const age=Math.max(0,clock-strike.at);
      if(strike.kind==='shatter'?age>strike.charge+SHATTER_SECONDS:strike.kind==='glass'?run.node!==strike.node||age>GLASS_SECONDS:run.node!==strike.node||age>BOMBARD_LIMIT_SECONDS)continue;
      const from=striker(region,run,strike.by),froms=strike.kind==='glass'?strikers(region,run,strike.by):null;
      strikes.push({id:strike.id,kind:strike.kind,charge:strike.charge,name,age:Math.round(age*100)/100,...(from&&{from:from.at}),...(from&&strike.kind==='shatter'&&{ship:from.id}),...(strike.kind==='shatter'&&{wound:woundOf(strike,world.systemId,from?.at,age)}),...(strike.city&&{city:strike.city}),...(froms?.length&&{froms})});
    }
  }
  if(strikes.length)out.bodyStrikes=strikes;
  const shattered=shatteredBody(region,world.systemId);
  if(shattered)out.bodyShattered={name:shattered.name??world.systemId,...(shattered.wound&&{wound:shattered.wound})};
  return Object.keys(out).length?out:null;
}

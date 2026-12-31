// A wall of debris that moves along a lane (node field `debrisFront`), as after a world has broken:
//   {systemId, from:[x,y,z], to:[x,y,z], speed, radius, label, groups, damage, warnSeconds, following?, after?}
//  It starts at `from`, `after` seconds into the step or after the step's event `following`, and moves to `to` at `speed` metres a second. Everything
//  behind the front and within `radius` of the lane is in it. groups: the mission's ships that are lost when it reaches them (never an invulnerable
//  one). damage: the share of a pilot's whole health that a second inside costs; it stops at a quarter of the hull, so it cannot kill by itself.
//  warnSeconds: how long before it reaches a pilot the panel says so. The first ship of the first group is the one the panel measures to.
// It moves only while a pilot of the mission flies in that system. State on the run (`run.debrisFront {node, visit, clock, gone, bite}`), dropped with
// the step. When the step is over the wall lies where it stopped for FRONT_LINGER seconds, as it is drawn, and goes on hurting whoever is in it, less and
// less, but not near a gate or a port (not saved: after a reload it is gone, for the client too). No random draws. The client draws it (apps/client/debris-front-view.js) from
// scenery-rules.mjs debrisFrontRow.
import {debrisBite} from './debris-harm.mjs';
import {destroyShip} from './ship-destruction.mjs';
import {eventClock} from './event-triggers.mjs';
import {findMissionEntities} from './mission-entities.mjs';
import {FRONT_BITE,FRONT_DEPTH,FRONT_LINGER,FRONT_ROOM,frontLength as length,frontState as stateOf} from './scenery-rules.mjs';

const meters=value=>value<1000?Math.round(value/10)*10+' m':(value/1000).toFixed(1)+' km';
/** How far along the lane a point is, and how far beside it. */
function place(spec,{x,y,z}){
  const long=length(spec),at=[x,y,z].map((n,i)=>n-spec.from[i]),along=at.reduce((sum,n,i)=>sum+n*(spec.to[i]-spec.from[i])/long,0);
  return {along,beside:Math.sqrt(Math.max(0,at.reduce((sum,n)=>sum+n*n,0)-along*along))};
}
const under=ship=>!ship.destroyed&&ship.hull>0&&!ship.missionDeparted&&!ship.inTransit&&!ship.missionGateDone&&ship.withdrawal!=='transit'&&!ship.invulnerable;

/** One tick. `pilotsIn(systemId)`: the mission's pilots flying in a system. */
export function stepDebrisFront(region,run,node,pilotsIn,dt){
  const spec=node.debrisFront,world=spec&&region.get(spec.systemId);
  if(!world){
    if(run.debrisFront){
      const left=run.definitionSnapshot?.nodes?.[run.debrisFront.node]?.debrisFront;
      if(left&&run.debrisFront.gone>0)lying.set(run,{spec:left,gone:run.debrisFront.gone,over:0,bite:0});
      delete run.debrisFront;
    }
    stepLying(region,run,pilotsIn,dt);return;
  }
  lying.delete(run);
  const pilots=pilotsIn(spec.systemId);
  const state=stateOf(run,spec)??(run.debrisFront={node:run.node,visit:run.history?.length??0,clock:0,gone:0,bite:0});
  if(!pilots.length)return;
  state.clock+=dt;
  const since=spec.following?eventClock(run,{following:spec.following}):state.clock;
  if(!state.gone&&!(since>=(spec.after??0)))return;
  state.gone=Math.min(length(spec),state.gone+spec.speed*dt);
  const caught=spot=>{const at=place(spec,spot);return at.along<=state.gone&&at.beside<=spec.radius;};
  for(const group of spec.groups)for(const ship of findMissionEntities(region,run,group))if(under(ship)&&caught(ship)){
    ship.shield=ship.armor=ship.hull=0;
    destroyShip(world,ship,undefined,undefined,{cosmetic:true});
    for(const pilot of pilots)if(pilot.account)pilot.account.lawNotice=ship.name+' lost · the '+spec.label.toLowerCase()+' reached her';
  }
  state.bite+=dt;
  if(state.bite<FRONT_BITE)return;
  state.bite=0;
  for(const pilot of pilots)if(caught(pilot))debrisBite(world,pilot,spec.damage,spec.label);
}
const lying=new WeakMap();// run -> {spec, gone, over (seconds since the step ended), bite}
/** Whether a wall of this run still lies somewhere. */
export const debrisLies=run=>lying.has(run);
function inLying(world,{spec,gone},spot){
  const at=place(spec,spot);
  return at.along<=gone&&at.along>=gone-FRONT_DEPTH&&at.beside<=spec.radius&&
    [world.gate,...(world.sites??[]).filter(site=>site.kind==='gate'||site.kind==='port')].every(site=>!site||Math.hypot(spot.x-site.x,spot.y-site.y,spot.z-site.z)>FRONT_ROOM+(site.radius??0));
}
function stepLying(region,run,pilotsIn,dt){
  const wall=lying.get(run),world=wall&&region.get(wall.spec.systemId);
  if(!wall)return;
  wall.over+=dt;wall.bite+=dt;
  if(!world||wall.over>=FRONT_LINGER){lying.delete(run);return;}
  if(wall.bite<FRONT_BITE)return;
  wall.bite=0;
  for(const pilot of pilotsIn(wall.spec.systemId))if(inLying(world,wall,pilot))debrisBite(world,pilot,wall.spec.damage*(1-wall.over/FRONT_LINGER),wall.spec.label);
}
/** What the panel says to this pilot, or null before it starts and once nothing is ahead of it. */
export function debrisFrontLine(region,run,node,pilot){
  const spec=node?.debrisFront,state=stateOf(run,spec),left=!spec&&lying.get(run),there=left&&region.get(left.spec.systemId);
  if(left)return there&&pilot&&!pilot.docked&&there.pilots.has(pilot.id)&&inLying(there,left,pilot)?{danger:true,text:left.spec.label+' · you are in it, get clear'}:null;
  if(!state?.gone)return null;
  const ward=findMissionEntities(region,run,spec.groups[0]).find(under),here=pilot&&!pilot.docked&&region.get(spec.systemId)?.pilots.has(pilot.id)?place(spec,pilot):null;
  if(here&&here.beside<=spec.radius){
    const gap=here.along-state.gone,left=Math.ceil(gap/spec.speed);
    if(gap<=0)return {danger:true,text:spec.label+' · you are in it, get clear'};
    if(left<=spec.warnSeconds)return {danger:true,text:spec.label+' · '+meters(gap)+' away, it reaches you in '+left+' s'};
  }
  if(!ward)return null;
  const at=place(spec,ward);// the way from the edge of the front to the ship, which can lie beside its lane
  return {text:spec.label+' · '+meters(Math.hypot(Math.max(0,at.along-state.gone),Math.max(0,at.beside-spec.radius)))+' from '+ward.name};
}

// A wall of debris that moves along a lane (node field `debrisFront`), as after a world has broken:
//   {systemId, from:[x,y,z], to:[x,y,z], speed, radius, label, groups, damage, warnSeconds, following?, after?}
//  It starts at `from`, `after` seconds into the step or after the step's event `following`, and moves to `to` at `speed` metres a second. Everything
//  behind the front and within `radius` of the lane is in it. groups: the mission's ships that are lost when it reaches them (never an invulnerable
//  one). damage: the share of a pilot's whole health that a second inside costs; it stops at a quarter of the hull, so it cannot kill by itself.
//  warnSeconds: how long before it reaches a pilot the panel says so. The first ship of the first group is the one the panel measures to.
// It moves only while a pilot of the mission flies in that system. State on the run (`run.debrisFront {node, visit, clock, gone, bite}`), dropped with
// the step. No random draws. The client draws it (apps/client/debris-front-view.js) from
// scenery-rules.mjs debrisFrontRow.
import {applyHit} from './combat-strike.mjs';
import {destroyShip} from './ship-destruction.mjs';
import {eventClock} from './event-triggers.mjs';
import {findMissionEntities} from './mission-entities.mjs';
import {FRONT_BITE,FRONT_HULL_LEFT,frontLength as length,frontState as stateOf} from './scenery-rules.mjs';

const meters=value=>value<1000?Math.round(value/10)*10+' m':(value/1000).toFixed(1)+' km';
/** How far along the lane a point is, and how far beside it. */
function place(spec,{x,y,z}){
  const long=length(spec),at=[x,y,z].map((n,i)=>n-spec.from[i]),along=at.reduce((sum,n,i)=>sum+n*(spec.to[i]-spec.from[i])/long,0);
  return {along,beside:Math.sqrt(Math.max(0,at.reduce((sum,n)=>sum+n*n,0)-along*along))};
}
const under=ship=>!ship.destroyed&&ship.hull>0&&!ship.missionDeparted&&!ship.inTransit&&!ship.missionGateDone&&ship.withdrawal!=='transit'&&!ship.invulnerable;

/** One tick. `pilots`: the mission's pilots flying in the field's system. */
export function stepDebrisFront(region,run,node,pilots,dt){
  const spec=node.debrisFront,world=spec&&region.get(spec.systemId);
  if(!world){if(run.debrisFront)delete run.debrisFront;return;}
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
  for(const pilot of pilots)if(caught(pilot)){
    const before=pilot.hull,contact={x:pilot.x,y:pilot.y,z:pilot.z},shielded=pilot.shield>0;
    applyHit(pilot,{damage:spec.damage*FRONT_BITE*(pilot.maxShield+pilot.maxArmor+pilot.maxHull),damageType:'blast',fullRange:0,range:1,endDamage:1},0,contact,{world,kind:'blast',weaponName:spec.label});
    pilot.hull=Math.max(pilot.hull,Math.min(before,pilot.maxHull*FRONT_HULL_LEFT));
    pilot.shieldDelay=Math.max(pilot.shieldDelay||0,2);
    world.impacts.push({id:++world.serial,tick:world.tick,layer:shielded?'shield':'armor',targetId:pilot.id,...contact,expiresAt:world.tick+9});
  }
}
/** What the panel says to this pilot, or null before it starts and once nothing is ahead of it. */
export function debrisFrontLine(region,run,node,pilot){
  const spec=node?.debrisFront,state=stateOf(run,spec);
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

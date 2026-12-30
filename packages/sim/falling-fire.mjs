// Shots that fall from above around a place (node field `fallingFire`): each shows a bright line where it will come down, and the shot follows.
//   {systemId, position:[x,y,z], radius, rate, warnSeconds, damage}
//  rate: shots a second. warnSeconds: how long the line shows first. damage: the share of a pilot's full shield that being under one costs.
// It takes shield only, never armour or hull, so a mission cannot kill with it. Every second shot aims at where a pilot in the area is
// heading, so the lines matter to whoever flies there; the rest fall anywhere in the ring. Runs while a pilot of the mission flies in that
// system. State on the run (`run.fallingFire {node, clock, owed, serial, shots}`), dropped when the step ends; the draws come from simRandom.
import {applyHit} from './combat-strike.mjs';
import {simRandom} from './sim-random.mjs';
import {keepPage} from './kept-pages.mjs';
import {stepDebrisFront} from './debris-front.mjs';
import {pilotSystemId} from './regional.mjs';
import {FALL_AFTER,FALL_BOTTOM,FALL_HIT,FALL_TOP,MAX_FALLING} from './scenery-rules.mjs';

const AIM_SCATTER=90;
const flat=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
function place(world,fire,pilots){
  const random=simRandom(world),[x,,z]=fire.position,near=pilots.filter(pilot=>flat(pilot,{x,z})<=fire.radius);
  const angle=random()*Math.PI*2,spread=Math.sqrt(random()),aimed=random()<.5&&near.length;
  if(!aimed)return {x:x+Math.cos(angle)*spread*fire.radius,z:z+Math.sin(angle)*spread*fire.radius};
  const pilot=near[Math.min(near.length-1,Math.floor(random()*near.length))];
  return {x:pilot.x+(pilot.vx||0)*fire.warnSeconds+Math.cos(angle)*spread*AIM_SCATTER,z:pilot.z+(pilot.vz||0)*fire.warnSeconds+Math.sin(angle)*spread*AIM_SCATTER};
}
/** One tick. `pilots`: the mission's pilots flying in the field's system. */
export function stepFallingFire(run,fire,world,pilots,dt){
  if(!fire||!world){if(run.fallingFire)delete run.fallingFire;return;}
  if(!(run.fallingFire?.node===run.node))run.fallingFire={node:run.node,clock:0,owed:0,serial:0,shots:[]};
  const state=run.fallingFire;
  if(!pilots.length){state.shots=[];return;}
  state.clock+=dt;state.owed=Math.min(4,state.owed+dt*fire.rate);
  while(state.owed>=1){
    state.owed--;
    const spot=place(world,fire,pilots);
    if(state.shots.length<MAX_FALLING)state.shots.push({id:++state.serial,x:Math.round(spot.x),z:Math.round(spot.z),at:state.clock+fire.warnSeconds,down:false});
  }
  const y=fire.position[1];
  for(const shot of state.shots)if(!shot.down&&state.clock>=shot.at){
    shot.down=true;
    for(const pilot of pilots){
      if(!(flat(pilot,shot)<=FALL_HIT&&pilot.y<=y+FALL_TOP&&pilot.y>=y-FALL_BOTTOM))continue;
      const contact={x:shot.x,y:pilot.y,z:shot.z},before=pilot.shield;
      applyHit(pilot,{damage:fire.damage*pilot.maxShield,damageType:'blast',shieldPulse:true},0,contact,{world,kind:'blast',weaponName:'Falling fire'});
      pilot.shieldDelay=Math.max(pilot.shieldDelay||0,2);
      world.impacts.push({id:++world.serial,tick:world.tick,layer:before>0?'shield':'armor',targetId:pilot.id,...contact,expiresAt:world.tick+9});
    }
  }
  state.shots=state.shots.filter(shot=>state.clock<shot.at+FALL_AFTER);
}

const flying=pilot=>!pilot.docked&&!pilot.jump&&!pilot.disabled&&!pilot.trainingRecoverySeconds&&pilot.hull>0;
/** The step's own scenery, each tick of a run with somebody online: a page every member keeps, debris that comes up the lane, and fire over those who fly there. */
export function stepScenery(region,run,node,online,dt){
  if(node.page)keepPage(region.missionGraph,run,node,online);
  const wing=systemId=>online.filter(pilot=>flying(pilot)&&pilotSystemId(region,pilot)===systemId);
  if(node.debrisFront||run.debrisFront)stepDebrisFront(region,run,node,wing(node.debrisFront?.systemId),dt);
  if(!node.fallingFire&&!run.fallingFire)return;
  const {systemId}=node.fallingFire??{};
  stepFallingFire(run,node.fallingFire,region.get(systemId),wing(systemId),dt);
}

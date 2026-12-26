import {markMissionDeparted} from './jump-fx.mjs';
import {enqueueShipBlast} from './ship-blast.mjs';
import {shipBoxes} from './ship-boxes.mjs';
import {compoundSweep} from './compound-sweep.mjs';

const contactEffectTypes=new Set(['scriptedCollision','collect']);
// Does an effect act on the two ships of its range trigger? A `collect` with a `group` needs no trigger: that group is aboard the pilot's own ship.
export const isContactEffect=effect=>contactEffectTypes.has(effect?.type)&&effect.group===undefined;
const alive=ship=>!ship.destroyed&&ship.hull>0&&!ship.missionDeparted;
const underway=ship=>alive(ship)&&!ship.disabled&&!ship.inTransit&&!ship.missionVortex;

// A scripted impact has a real destination. Fleet clearance may have shifted
// either hull since authoring, so use the live partner, not the old waypoint.
// Only a single independent pass, or an ordered `maneuver`, with a guaranteed collision owns this helm.
export function collisionCourse(run,world,ship){
  const pass=ship.missionRoute?.independent&&ship.missionRoute.departs,ordered=ship.missionPost&&ship.missionCeased;
  if(!pass&&!ordered||ship.missionRetiring||
    run.stage!=='active'||run.groups[ship.missionGroup]?.ids.length!==1)return;
  for(const event of run.definitionSnapshot?.nodes?.[run.node]?.events??[]){
    const trigger=event.trigger;
    if(trigger?.kind!=='range'||trigger.group!==ship.missionGroup||event.when||event.unless||
      !event.effects.some(effect=>effect.type==='scriptedCollision'))continue;
    const record=run.groups[trigger.of];
    if(record?.systemId!==world.systemId||record.ids.length!==1)continue;
    return world.traffic.find(other=>other.id===record.ids[0]&&underway(other));
  }
}

// Two long hulls meeting bow to bow touch well outside a separation that suits a broadside, and the collision step
// (flight-collisions.mjs) then holds them apart. So a collision also counts hulls that touch or are within a few metres.
const TOUCH_GAP=6;
function touching(ship,other,gap){
  const reach=Math.min(1,TOUCH_GAP/(gap||1)),toward={...pose(ship)};
  for(const k of ['x','y','z'])toward[k]+=(other[k]-ship[k])*reach;
  return !!compoundSweep(pose(ship),toward,shipBoxes(ship),pose(other),pose(other),shipBoxes(other));
}
const pose=({x,y,z,yaw,pitch,roll})=>({x,y,z,yaw,pitch,roll});

// A range event supplies the two groups and separation. Use the same living
// pair for the effect so distant ships elsewhere in either group are untouched.
export function contactPair(trigger,find,collision=false){
  for(const ship of find(trigger.group).filter(alive)){
    for(const other of find(trigger.of).filter(underway)){
      const gap=Math.hypot(ship.x-other.x,ship.y-other.y,ship.z-other.z);
      if(gap<=trigger.distance||collision&&touching(ship,other,gap))
        return {ship,other};
    }
  }
  return null;
}

export function applyContactEffect(effect,pair){
  const {ship,other}=pair;
  if(effect.type==='collect'){
    // Collection clears the pod without leaving a wreck, boarding prize or kill.
    markMissionDeparted(ship);
    return;
  }
  // The authored impact bypasses combat damage and awards no kill credit.
  for(const hull of [ship,other])Object.assign(hull,{
    hull:0,armor:0,shield:0,destroyed:true,disabled:true,boardable:false,
    stock:0,cargoStock:0,creditStock:0,aggressor:null,npcTarget:null,
    vx:0,vy:0,vz:0,speed:0
  });
}

export function showContactEffect(world,effect,{ship,other}){
  if(effect.type!=='scriptedCollision'||!world)return;
  for(const hull of [ship,other])enqueueShipBlast(world,hull,null,null,{cosmetic:true});
}

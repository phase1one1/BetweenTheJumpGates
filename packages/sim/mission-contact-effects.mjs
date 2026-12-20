import {markMissionDeparted} from './jump-fx.mjs';
import {enqueueShipBlast} from './ship-blast.mjs';

export const contactEffectTypes=new Set(['scriptedCollision','collect']);
const alive=ship=>!ship.destroyed&&ship.hull>0&&!ship.missionDeparted;
const underway=ship=>alive(ship)&&!ship.disabled&&!ship.inTransit&&!ship.missionVortex;

// A scripted impact has a real destination. Fleet clearance may have shifted
// either hull since authoring, so use the live partner, not the old waypoint.
// Only a single independent pass with a guaranteed collision owns this helm.
export function collisionCourse(run,world,ship){
  if(!ship.missionRoute?.independent||!ship.missionRoute.departs||ship.missionRetiring||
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

// A range event supplies the two groups and separation. Use the same living
// pair for the effect so distant ships elsewhere in either group are untouched.
export function contactPair(trigger,find){
  for(const ship of find(trigger.group).filter(alive)){
    for(const other of find(trigger.of).filter(underway)){
      if(Math.hypot(ship.x-other.x,ship.y-other.y,ship.z-other.z)<=trigger.distance)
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

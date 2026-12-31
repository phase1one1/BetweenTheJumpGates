// What flying in debris costs a pilot, by one rule for every kind of it: the wall that comes up a lane (debris-front.mjs) and the field of a broken
// planet (broken-planet.mjs). It takes a share of the ship's whole health, twice a second, and stops at a quarter of the hull, so dust alone never kills.
import {applyHit} from './combat-strike.mjs';
import {brokenField,debrisShare} from './broken-planet.mjs';
import {FIELD_DAMAGE,FIELD_LABEL,FRONT_BITE,FRONT_HULL_LEFT} from './scenery-rules.mjs';

const BITE_TICKS=Math.round(FRONT_BITE*30);
const bites=new WeakMap();// pilot -> {tick, damage}: two kinds of debris in one place hurt as the worse of them does, not as both

/** One bite: `damage` is the share of the pilot's whole health that a second costs. */
export function debrisBite(world,pilot,damage,label){
  const last=bites.get(pilot),fresh=last&&world.tick-last.tick>=0&&world.tick-last.tick<BITE_TICKS,more=damage-(fresh?last.damage:0);
  if(!(more>0))return;
  bites.set(pilot,{tick:fresh?last.tick:world.tick,damage});
  const before=pilot.hull,contact={x:pilot.x,y:pilot.y,z:pilot.z},shielded=pilot.shield>0;
  applyHit(pilot,{damage:more*FRONT_BITE*(pilot.maxShield+pilot.maxArmor+pilot.maxHull),damageType:'blast',fullRange:0,range:1,endDamage:1},0,contact,{world,kind:'blast',weaponName:label});
  pilot.hull=Math.max(pilot.hull,Math.min(before,pilot.maxHull*FRONT_HULL_LEFT));
  pilot.shieldDelay=Math.max(pilot.shieldDelay||0,2);
  world.impacts.push({id:++world.serial,tick:world.tick,layer:shielded?'shield':'armor',targetId:pilot.id,...contact,expiresAt:world.tick+9});
}
const flying=pilot=>!pilot.docked&&!pilot.jump&&!pilot.inTransit&&!pilot.disabled&&!pilot.trainingRecoverySeconds&&pilot.hull>0;
/** After the step of a system: the pilots among the pieces of its broken planet. */
export function stepDebrisField(world){
  if(world.tick%BITE_TICKS)return;
  for(const pilot of world.pilots.values()){
    if(!flying(pilot))continue;
    const share=debrisShare(brokenField(world,pilot.id),pilot);
    if(share>0)debrisBite(world,pilot,FIELD_DAMAGE*share,FIELD_LABEL);
  }
}
/** What the flight screen says to this pilot, or null (also from a client's snapshot). */
export const debrisFieldLine=(view,pilot)=>pilot&&flying(pilot)&&debrisShare(brokenField(view,pilot.id),pilot)>0?FIELD_LABEL+' · you are in it, get clear':null;

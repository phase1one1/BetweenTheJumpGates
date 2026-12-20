// Mission scenery, separate from the mineable belt. Only the designated
// formation is exposed, even when a pilot is close enough to watch the burst.
import {applyHit} from './combat-strike.mjs';
import {blastFraction} from './flight-combat.mjs';
import {destroyShip} from './ship-destruction.mjs';

export function detonateRocks(world,effect,ships){
  if(!world)return;
  const blast={radius:effect.radius,fullRadius:0};
  for(const [x,y,z] of effect.rocks){
    world.impacts.push({id:++world.serial,tick:world.tick,layer:'blast',x,y,z,
      blastRadius:blast.radius,blastFull:blast.fullRadius,expiresAt:world.tick+9});
    for(const ship of ships){
      if(ship.destroyed||ship.hull<=0||ship.inTransit||ship.withdrawal==='transit'||ship.missionDeparted)continue;
      const damage=effect.damage*blastFraction(blast,Math.hypot(ship.x-x,ship.y-y,ship.z-z));
      if(!(damage>0))continue;
      applyHit(ship,{damage,damageType:'blast',fullRange:0,range:1,endDamage:1},0,{x,y,z},
        {world,kind:'blast',weaponName:'Asteroid explosion'});
      // A secondary reactor explosion must not turn a scripted beat into pilot damage.
      if(ship.hull<=0)destroyShip(world,ship,undefined,undefined,{cosmetic:true});
    }
  }
}

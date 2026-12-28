import {steeringInput} from './gate-staging.mjs';
import {moveIntoFight} from './hyperspace-ambush.mjs';
import {hyperSeat} from './hyperspace.mjs';
import {laneMetres} from './hyperspace-lane.mjs';
import {settleShip,wingFlight} from './hyperspace-pull.mjs';

// Flying hyperspace together (owner 2026-12-28). A pilot asks to fly with another pilot of the same trip (the "hyperFollow" message). The flight
// computer then carries the ship to that pilot, on or off the beam, and keeps it beside them until the pilot touches the controls, a fight
// begins or the other pilot leaves the trip. The motion is wingFlight (hyperspace-pull.mjs), which the client prediction calls as well.
// Everything lives on the lane member, so nothing here is saved.

export const wingRules=wingFlight;
const nameOf=pilot=>pilot?.name || 'your wingmate';
const gap=(a,b)=>Math.hypot(a.u-b.u,a.v-b.v,laneMetres(a)-laneMetres(b));

/** The other pilots of the trip, nearest first: [{id,pilot,member,fighting,distanceM}]. */
export function wingmatesOf(region,instance,pilot) {
  const mates=[];
  for(const id of instance?.members ?? []) {
    if(id===pilot.id)continue;
    const seat=hyperSeat(region,instance,id),member=seat?.pilot.hyper;
    if(member && (member.state==='lane' || member.fight))mates.push({id,pilot:seat.pilot,member,fighting:!!member.fight,distanceM:gap(pilot.hyper,member)});
  }
  return mates.sort((a,b)=>a.distanceM-b.distanceM);
}

// Following somebody who follows this pilot, directly or through others, would leave nobody at the controls.
function followsBack(instance,region,from,id) {
  for(let seen=0,next=from;next && seen<instance.members.length;seen++) {
    if(next===id)return true;
    next=hyperSeat(region,instance,next)?.pilot.hyper?.follow?.id;
  }
  return false;
}

// Somebody who is being shot at cannot be carried away from it: an awake enemy near this ship has to be dealt with, or outrun by hand.
const pressed=(world,pilot)=>(world?.raiders ?? []).some(ship=>ship.aggressor===pilot.id && !ship.guardAsleep && !ship.destroyed && !ship.disabled && ship.hull>0 &&
  Math.hypot(ship.x-pilot.hyper.u,ship.y-pilot.hyper.v,ship.z-laneMetres(pilot.hyper))<=wingRules.pressedM);

/** Start flying with a wingmate (`id`, else the nearest one), or stop when already doing so. Returns true when something changed. */
export function requestFollow(region,instance,pilot,id,world) {
  const member=pilot?.hyper;
  if(!instance || member?.state!=='lane' || member.fight || member.skip)return false;
  if(member.follow){release(pilot,'You have the helm.');return true;}
  const mates=wingmatesOf(region,instance,pilot),mate=id?mates.find(item=>item.id===id):mates[0];
  if(!mate){pilot.jumpMessage='Nobody is flying this lane with you.';return false;}
  if(followsBack(instance,region,mate.id,pilot.id)){pilot.jumpMessage=nameOf(mate.pilot)+' is already flying with you.';return false;}
  if(pressed(world,pilot)){pilot.jumpMessage='You cannot break away with an enemy this close.';return false;}
  startFollow(pilot,mate.pilot);
  return true;
}
export function startFollow(pilot,mate) {
  pilot.hyper.follow={id:mate.id,name:nameOf(mate),age:0};
  pilot.jumpMessage='Flying to '+nameOf(mate)+'. Touch the controls to take the helm.';
  if(!mate.hyper?.fight)mate.jumpMessage=nameOf(pilot)+' is flying to you.';
}

function release(pilot,message) {
  const member=pilot.hyper;
  delete member.follow;delete member.wingLead;
  settleShip(member.ship);
  if(message)pilot.jumpMessage=message;
}

/**
 * Before a member's lane step: sets member.wingLead (where the wingmate is and how it moves, lane metres) while the pilot flies with somebody.
 * Returns false when the pilot has just been taken into the wingmate's fight, so the lane step must be left out.
 */
export function stepFollow(region,instance,seat,input,dt) {
  const {pilot,member}=seat,follow=member.follow;
  if(!follow)return true;
  follow.age+=dt;
  const mate=hyperSeat(region,instance,follow.id)?.pilot,lead=mate?.hyper;
  if(!lead || (lead.state!=='lane' && !lead.fight)){release(pilot,follow.name+' has left hyperspace. You have the helm.');return true;}
  // A key held down while asking does not count: the controls are watched once they have been let go, or after the grace time.
  const steering=steeringInput(input);
  if(!steering)follow.clear=true;
  if(steering && (follow.clear || follow.age>=wingRules.graceSeconds)){release(pilot,'You have the helm.');return true;}
  if(lead.fight) {
    const entry=region.hyper.combat?.[instance.id];
    if(entry && gap(member,lead)<=wingRules.joinFightM) {
      release(pilot);
      moveIntoFight(entry.world,[seat],entry.originM,'You are in '+follow.name+'’s fight.');
      return false;
    }
  }
  // The wingmate leaves at the next system: this ship goes out there as well.
  if(lead.dropAt!==null && lead.dropAt>member.node && member.dropAt!==lead.dropAt){member.dropAt=lead.dropAt;pilot.course=null;}
  const ship=mate.hyper.fight?mate:lead.ship,order=instance.members.indexOf(pilot.id);
  member.wingLead={id:follow.id,x:lead.u,y:lead.v,z:laneMetres(lead),vx:lead.du,vy:lead.dv,vz:lead.alongVelocity ?? 0,yaw:ship.yaw,pitch:ship.pitch,order};
  return true;
}

/** The friend's trip a pilot at `systemId` can follow: a wingmate in hyperspace that left by this gate. {pilot,instance,route} or null. */
export function tripToFollow(region,systemId,pilot,hostile=()=>false) {
  for(const instance of Object.values(region?.hyper?.instances ?? {})) {
    if(instance.route[0]!==systemId)continue;
    for(const id of instance.members) {
      const mate=hyperSeat(region,instance,id)?.pilot;
      if(!mate?.hyper || mate.id===pilot.id || hostile(pilot,mate) || hostile(mate,pilot))continue;
      if(mate.hyper.state==='lane' || mate.hyper.fight)return {pilot:mate,instance,route:[...instance.route]};
    }
  }
  return null;
}

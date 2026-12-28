import company from '../../content/systems/hyperspace-company.json' with {type:'json'};
import {crewShip} from './npc-pilots.mjs';
import {commissionCaptain} from './npc-captains.mjs';
import {fleetFits} from './faction-fleet.mjs';
import {laneMetres,metresPerMilli,unit} from './hyperspace-lane.mjs';
import {simNow} from './sim-random.mjs';
import {glideTo} from './hyperspace-calls.mjs';
import {attackerOf,darkHull,darkRules,rouse,stepHunter} from './shadow-passers.mjs';
import {moveAlertTraffic} from './flight-traffic.mjs';
import {inYear,laneVoices,missionSpeaks,pickVoice,sayOnLane} from './hyperspace-talk.mjs';

// The other ships on a lane: freighters, liners and warships that the pilots overtake or meet, one at a time, beside the beam. They only pass, and
// sometimes say a word. And the ship that a pilot far off the beam can follow out: it goes straight to the lane and takes no notice of anybody.
export const passingRules=company.passing,guideRules=company.guide;
const between=(range,key)=>range[0]+(range[1]-range[0])*unit(key);
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const allowed=(kind,year)=>!kind.years || kind.years.includes(year);

function passer(instance,index,lead,year,pilot) {
  const key=name=>'pass-'+name+'|'+instance.seed+'|'+index,kinds=Object.entries(passingRules.kinds).filter(([,kind])=>allowed(kind,year));
  let draw=unit(key('kind'))*kinds.reduce((sum,[,kind])=>sum+kind.weight,0);
  const [id,kind]=kinds.find(([,row])=>(draw-=row.weight)<0) ?? kinds[0];
  const hullId=kind.hulls[Math.floor(unit(key('hull'))*kind.hulls.length)%kind.hulls.length],fit=fleetFits[hullId];
  const lines=laneVoices.passing.filter(row=>row.kind===id && inYear(row,year));
  const line=unit(key('greet'))<passingRules.greetShare?pickVoice(lines,key('line'),pilot):null;
  const oncoming=unit(key('way'))<passingRules.oncomingShare,angle=unit(key('angle'))*Math.PI*2,side=between(passingRules.sideM,key('side'));
  const speed=oncoming?-passingRules.oncomingMps:between(passingRules.overtakenMps,key('speed'));
  const ship={id:'lane-pass-'+instance.id+'-'+index,kind:kind.faction==='civilian'?'freighter':'escort',hullId,name:line?.speaker ?? kind.names[Math.floor(unit(key('name'))*kind.names.length)%kind.names.length],
    faction:kind.faction,lanePass:true,laneLine:line,motivation:'Ride the beam',flightPlan:'Passing on the beam',status:'Under way',
    x:Math.cos(angle)*side,y:Math.sin(angle)*side*.5,z:lead+between(passingRules.aheadM,key('ahead')),yaw:oncoming?Math.PI:0,pitch:0,roll:0,vx:0,vy:0,vz:speed,speed:Math.abs(speed),
    hull:fit.hull,maxHull:fit.hull,armor:fit.armor,maxArmor:fit.armor,shield:fit.shield,maxShield:fit.shield,aggressor:null,alertSeconds:0,invulnerable:true,boardable:false};
  crewShip(ship,kind.faction);
  commissionCaptain(ship,'civilian',undefined,'standard',instance.route[0]);
  return ship;
}

/** Nobody talks while the Shadow vessel comes over: the pilot looks up. The calls come once it is past. */
export const flownOver=world=>!!world?.traffic.some(ship=>ship.flyover && !ship.flyover.away);

/** `flown`: the pilots who ride the beam now. */
export function stepPassing(region,instance,world,flown,dt) {
  for(const ship of world.traffic)if(ship.lanePass)ship.z+=ship.vz*dt;
  if(!flown.length){world.traffic=world.traffic.filter(ship=>!ship.lanePass);return;}
  const places=flown.map(pilot=>laneMetres(pilot.hyper)),last=Math.min(...places),lead=Math.max(...places),end=instance.totalMilli*metresPerMilli;
  world.traffic=world.traffic.filter(ship=>!ship.lanePass || ship.z>last-passingRules.behindM && ship.z<end);
  for(const ship of world.traffic) {
    if(!ship.lanePass || !ship.laneLine || flownOver(world))continue;
    const near=flown.filter(pilot=>dist(ship,{x:pilot.hyper.u,y:pilot.hyper.v,z:laneMetres(pilot.hyper)})<=passingRules.greetM);
    // Never into the middle of a conversation.
    if(near.length){for(const pilot of near)if(!pilot.hyper.talk?.lines && !missionSpeaks(region,instance,pilot) && (pilot.hyper.radioFree ?? 0)<=simNow(region))sayOnLane(region,pilot,ship.laneLine.id+':'+ship.id,ship.laneLine);ship.laneLine=null;}
  }
  const state=world.passing ??= {wait:passingRules.firstSeconds,count:0};
  if(world.traffic.some(ship=>ship.lanePass))return;
  state.wait-=dt;
  if(state.wait>0 || lead>end-passingRules.exitClearM)return;
  world.traffic.push(passer(instance,state.count,lead,instance.siteYear,flown[0]));
  state.count++;state.wait=between(passingRules.everySeconds,'pass-gap|'+instance.seed+'|'+state.count);
}

/** A pilot who has been lost long enough sees the guide once a trip. It comes from behind and goes to the beam ahead of them. */
export function stepGuide(region,instance,world,pilots,dt) {
  const found=world.traffic.find(ship=>ship.laneGuide);
  if(found) {
    if(turnOnAttacker(world,found,pilots))return;
    const left=glideTo(found,found.guideTo,guideRules.speedMps,dt);
    if(left<=guideRules.goneM){world.traffic=world.traffic.filter(ship=>ship!==found);}
    return;
  }
  if(world.guideDone || !guideRules.years.includes(instance.siteYear))return;
  for(const pilot of pilots) {
    const member=pilot.hyper,lost=['lost','edge'].includes(member.zone);
    member.lostSeconds=lost?(member.lostSeconds ?? 0)+dt:0;
    if(member.lostSeconds<guideRules.lostSeconds)continue;
    world.guideDone=true;
    if(unit('guide|'+instance.seed)>=guideRules.chance)return;
    const off=Math.max(1,Math.hypot(pilot.x,pilot.y)),out={x:pilot.x/off,y:pilot.y/off};
    const ship=darkHull({id:'lane-guide-'+instance.id,kind:'escort',name:'Unresolved contact',laneGuide:true,guideTo:{x:0,y:0,z:pilot.z+2500},
      motivation:'Unknown',flightPlan:'Unknown',status:'Takes no notice of you',
      x:pilot.x+out.x*guideRules.behindM-out.y*guideRules.sideM,y:pilot.y+out.y*guideRules.behindM+out.x*guideRules.sideM,z:pilot.z-300,yaw:Math.atan2(-out.x,.4),pitch:0,roll:0,vx:0,vy:0,vz:0,speed:guideRules.speedMps},'vessel');
    world.traffic.push(ship);
    sayOnLane(region,pilot,'guide',laneVoices.guide);
    return;
  }
}

// A Shadow ship that was only passing has been fired on: it leaves the traffic and hunts.
function turnOnAttacker(world,ship,pilots) {
  // Crippled before it could turn: it drifts, a prize like any other.
  if(ship.disabled){delete ship.flyover;delete ship.laneGuide;ship.kind='raider';return true;}
  const attacker=attackerOf(ship,pilots);
  if(!attacker)return false;
  world.traffic=world.traffic.filter(item=>item!==ship);
  world.raiders.push(rouse(ship,attacker));
  return true;
}

/** The Shadow ships that hunt a pilot and belong to no site. One that loses the pilots is gone. */
export function stepHunters(world,pilots,dt) {
  for(const ship of world.raiders)if(ship.roused && !ship.siteId && !ship.destroyed && !stepHunter(world,ship,pilots,dt,moveAlertTraffic))ship.lostThem=true;
  if(world.raiders.some(ship=>ship.lostThem))world.raiders=world.raiders.filter(ship=>!ship.lostThem);
}

/**
 * The sighting of a trip (hyperspace-ambush.mjs startSighting): a Shadow vessel comes up from behind, passes low over the pilot in front, faster than
 * they fly, and pulls away ahead of them into the dark. Its place is reckoned from the pilot until it is past, so a turn does not spoil the pass.
 */
export function stepFlyover(instance,world,pilots,dt) {
  const fly=darkRules.flyover,ship=world.traffic.find(item=>item.flyover);
  if(ship) {
    if(turnOnAttacker(world,ship,pilots))return;
    const path=ship.flyover,pilot=pilots.find(item=>item.id===path.over),{x:hx,z:hz}=path.heading;
    if(!path.away && pilot && path.along<0) {
      path.along+=fly.passMps*dt;
      const left=Math.max(0,-path.along)/fly.behindM,aside=path.side*fly.sideM*left**1.5,before={x:ship.x,y:ship.y,z:ship.z};
      Object.assign(ship,{x:pilot.x+hx*path.along+hz*aside,y:pilot.y+fly.overM+fly.upM*left**1.5,z:pilot.z+hz*path.along-hx*aside});
      if(dt>0)Object.assign(ship,{vx:(ship.x-before.x)/dt,vy:(ship.y-before.y)/dt,vz:(ship.z-before.z)/dt});
    } else {
      // Past the pilot it draws ahead, faster and faster, up and to one side.
      path.away=(path.away ?? 0)+dt;
      const push=fly.leaveMps2*dt;
      ship.vx+=(hx-hz*path.side*.35)*push;ship.vy+=.22*push;ship.vz+=(hz+hx*path.side*.35)*push;
      ship.x+=ship.vx*dt;ship.y+=ship.vy*dt;ship.z+=ship.vz*dt;
      if(path.away>=fly.awaySeconds)world.traffic=world.traffic.filter(item=>item!==ship);
    }
    ship.speed=Math.hypot(ship.vx,ship.vy,ship.vz);
    return;
  }
  if(!instance.sighting || !pilots.length)return;
  instance.sighting.wait=(instance.sighting.wait ?? fly.delaySeconds)-dt;
  if(instance.sighting.wait>0)return;
  const {side}=instance.sighting,pilot=pilots.reduce((best,item)=>item.z>best.z?item:best),yaw=pilot.yaw ?? 0;
  delete instance.sighting;instance.sighted=true;
  const heading={x:Math.sin(yaw),z:Math.cos(yaw)};
  world.traffic.push(darkHull({id:'lane-flyover-'+instance.id,kind:'escort',name:'Unresolved contact',flyover:{over:pilot.id,side,heading,along:-fly.behindM},
    motivation:'Unknown',flightPlan:'Unknown',status:'Takes no notice of you',
    x:pilot.x-heading.x*fly.behindM+heading.z*side*fly.sideM,y:pilot.y+fly.overM+fly.upM,z:pilot.z-heading.z*fly.behindM-heading.x*side*fly.sideM,
    yaw,pitch:0,roll:0,vx:pilot.vx ?? 0,vy:0,vz:pilot.vz ?? 0,speed:0},'vessel'));
}

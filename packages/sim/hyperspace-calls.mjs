import {crewShip} from './npc-pilots.mjs';
import {commissionCaptain} from './npc-captains.mjs';
import {beginVortexArrival} from './jump-fx.mjs';
import {fleetFits} from './faction-fleet.mjs';
import {prizeRunner} from './boarding.mjs';
import {settleStanding} from './mission-standing-effects.mjs';
import {beaconKit} from './hyperspace-beacons.mjs';
import {unit} from './hyperspace-lane.mjs';
import {siteRules,sitesOf} from './hyperspace-sites.mjs';
import {inYear,laneVoices,missionSpeaks,sayOnLane} from './hyperspace-talk.mjs';

// The calls for help on a lane (kinds of hyperspace-sites.mjs). A stranded ship has people aboard: stay close until they are across, or board it
// and take the cargo. A trap sends the same kind of call; its raiders jump in once a pilot is close. A lost survey ship follows the pilot's nav
// beacons, or the pilot, back to the beam.
export const callRules=siteRules.calls,explorerRules=siteRules.explorer;
export const callKinds=['stranded','trap','explorer'];
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const seeded=(range,key)=>range[0]+(range[1]-range[0])*unit(key);

/** What the ship of a call says. The same for every pilot of the trip. */
export function voiceOfCall(instance,site) {
  if(site.kind==='explorer')return laneVoices.explorer;
  const rows=(site.kind==='trap'?laneVoices.traps:laneVoices.stranded).filter(row=>inYear(row,instance.siteYear));
  if(!rows.length)return null;
  // The calls of one trip follow each other through the list, so two ships never say the same thing while there is another.
  const place=sitesOf(instance).filter(other=>other.kind===site.kind).findIndex(other=>other.id===site.id);
  return rows[(Math.floor(unit('call|'+instance.seed+'|'+site.kind)*rows.length)+Math.max(0,place))%rows.length];
}

export function callShip(instance,site,homeId,portId) {
  const voice=voiceOfCall(instance,site);
  if(!voice)return null;
  const survey=site.kind==='explorer',hullId=survey?explorerRules.hullId:callRules.hulls[Math.floor(unit('call-hull|'+instance.seed+'|'+site.id)*callRules.hulls.length)];
  const fit=fleetFits[hullId],faction=survey?'earth':'civilian';
  const ship={id:'site-call-'+instance.id+'-'+site.id,kind:survey?'escort':'freighter',hullId,name:voice.ship,faction,siteId:site.id,siteLeg:site.leg,siteCall:site.kind,siteAdrift:true,...(survey && {siteLarge:true}),
    motivation:survey?'Find the beacon':'Wait for help',flightPlan:'Lost the beacon',status:survey?'Lost':'Adrift',
    x:site.x,y:site.y,z:site.z,yaw:unit('site-yaw|'+instance.seed+'|'+site.id)*Math.PI*2,pitch:0,roll:0,vx:0,vy:0,vz:0,speed:0,
    hull:fit.hull,maxHull:fit.hull,armor:fit.armor,maxArmor:fit.armor,shield:0,maxShield:fit.shield,aggressor:null,alertSeconds:0};
  crewShip(ship,survey?'earth':'civilian');
  commissionCaptain(ship,'civilian',undefined,'standard',homeId);
  if(survey)return Object.assign(ship,{invulnerable:true,boardable:false});
  const stock=5+Math.floor(unit('call-stock|'+instance.seed+'|'+site.id)*8);
  Object.assign(ship,prizeRunner({},stock,portId ?? 'station','hyper-call-'+instance.seed+'-'+site.id,ship.name+' cargo'),{cargoStock:stock});
  return Object.assign(ship,{disabled:true,boardingState:'disabled',hull:Math.max(1,Math.round(ship.maxHull*.4)),disableAttempts:1});
}

export const trapGuardCount=(instance,site,wing=1)=>Math.min(siteRules.guardsMax,callRules.trapGuards[0]+Math.floor(site.guardRoll*(callRules.trapGuards[1]-callRules.trapGuards[0]+1))+Math.max(0,wing-1));

const say=(region,pilots,id,speaker,text)=>{for(const pilot of pilots)sayOnLane(region,pilot,id,{speaker,text});};
function reward(pilot,run,{credits=0,faction,standing=0}) {
  pilot.account.credits+=credits;
  if(standing)settleStanding(pilot.account,{stage:'lane',definitionSnapshot:run},[{type:'reputation',faction,amount:standing}]);
}

/** One line per site and pilot when its call can be made out. False when the site is no call. */
export function hailCall(region,instance,pilot,site) {
  const voice=callKinds.includes(site.kind) && voiceOfCall(instance,site);
  if(!voice)return false;
  // A mission that speaks on this trip keeps the channel; the ship's light is still there. The survey ship must say how to help her.
  if(site.kind!=='explorer' && missionSpeaks(region,instance,pilot))return true;
  sayOnLane(region,pilot,'call:'+site.id,{speaker:voice.speaker,text:voice.call});
  if(site.kind==='explorer' && !beaconKit(pilot).carried)sayOnLane(region,pilot,'call2:'+site.id,{speaker:voice.speaker,text:voice.follow});
  return true;
}

function stepStranded(region,instance,site,ship,pilots,dt,finish) {
  const voice=voiceOfCall(instance,site);
  if(['plundered','boarding'].includes(ship.boardingState)) {
    if(ship.siteRobbed)return;
    ship.siteRobbed=true;
    say(region,pilots,'robbed:'+site.id,voice.speaker,voice.robbed);
    const robber=pilots.find(pilot=>pilot.id===ship.boardingPilotId);
    if(robber)reward(robber,null,{faction:'civilian',standing:callRules.robStanding});
    return;
  }
  const near=pilots.filter(pilot=>dist(pilot,ship)<=callRules.rescueM);
  ship.rescueSeconds=near.length?(ship.rescueSeconds ?? 0)+dt:Math.max(0,(ship.rescueSeconds ?? 0)-dt);
  if(near.length)for(const pilot of near)pilot.hyper.hail={from:ship.name,text:'Helping their crew. Stay within '+callRules.rescueM+' m · '+Math.max(1,Math.ceil(callRules.rescueSeconds-ship.rescueSeconds))+' s',left:.6};
  if(ship.rescueSeconds<callRules.rescueSeconds)return;
  const credits=Math.round(seeded(callRules.rescueCredits,'rescue|'+instance.seed+'|'+site.id)/10)*10;
  for(const pilot of near) {
    reward(pilot,null,{credits,faction:'civilian',standing:callRules.rescueStanding});
    pilot.hyper.hail={from:'Rescue',text:ship.name+' is safe. The Freight Guild pays '+credits+' credits. Civilian standing +'+callRules.rescueStanding+'.',left:9};
  }
  say(region,near,'thanks:'+site.id,voice.speaker,voice.thanks);
  // Their engine runs again: they make for the beam and are gone.
  Object.assign(ship,{disabled:false,boardingState:undefined,boardable:false,invulnerable:true,siteAdrift:false,siteHome:true,status:'Under way',flightPlan:'Back to the beam'});
  finish();
}

// The decoy keeps its raiders off the map (world.siteReserve) until a pilot is close. The callers wake and steer them like any guard.
function stepTrap(region,instance,site,ship,world,pilots,wake) {
  if(ship.trapSprung)return;
  const target=pilots.reduce((best,pilot)=>!best || dist(ship,pilot)<dist(ship,best)?pilot:best,null);
  if(!target || dist(ship,target)>callRules.trapM && ship.boardingState!=='boarding')return;
  ship.trapSprung=true;ship.siteAdrift=false;ship.status='Raider decoy';ship.faction='outlaw';
  const guards=world.siteReserve?.get(site.id) ?? [],side=Math.atan2(ship.x-target.x,ship.z-target.z);
  world.siteReserve?.delete(site.id);
  guards.forEach((guard,index)=>{
    const angle=side+Math.PI*2*(index+.5)/guards.length,range=seeded(callRules.trapArrivalM,'trap-ar|'+guard.id);
    Object.assign(guard,{x:ship.x+Math.sin(angle)*range,y:ship.y+(index%3-1)*60,z:ship.z+Math.cos(angle)*range,yaw:angle+Math.PI});
    guard.home={x:guard.x,y:guard.y,z:guard.z,yaw:guard.yaw};
    wake(guard,target);beginVortexArrival(guard);world.raiders.push(guard);
  });
  const voice=voiceOfCall(instance,site);
  say(region,pilots,'trap:'+site.id,voice.speaker,voice.reveal);
}

function glide(ship,point,speed,dt) {
  const gap=dist(ship,point);
  if(gap<1e-6)return 0;
  const step=Math.min(gap,speed*dt),before={x:ship.x,y:ship.y,z:ship.z};
  for(const axis of ['x','y','z']){ship[axis]+=(point[axis]-ship[axis])/gap*step;ship['v'+axis]=dt>0?(ship[axis]-before[axis])/dt:0;}
  const want=Math.atan2(point.x-before.x,point.z-before.z),turn=Math.atan2(Math.sin(want-ship.yaw),Math.cos(want-ship.yaw));
  ship.yaw+=Math.max(-.5*dt,Math.min(.5*dt,turn));ship.speed=speed;
  return gap-step;
}
export {glide as glideTo};

const offBeam=point=>Math.hypot(point.x,point.y);
function stepExplorer(region,instance,site,ship,pilots,dt,finish) {
  const voice=voiceOfCall(instance,site),rules=explorerRules;
  if(offBeam(ship)<=rules.homeM) {
    for(const pilot of pilots) {
      reward(pilot,null,{credits:rules.credits,faction:'earth',standing:rules.standing});
      pilot.hyper.hail={from:'Rescue',text:ship.name+' is back on the beam. Earthforce pays '+rules.credits+' credits. Earth standing +'+rules.standing+'.',left:10};
    }
    say(region,pilots,'home:'+site.id,voice.speaker,voice.home);
    Object.assign(ship,{siteAdrift:false,siteHome:true,status:'Under way',flightPlan:'Home'});
    finish();
    return;
  }
  // The next beacon that brings her closer to the beam; without one, a pilot who flies ahead of her.
  const beacon=(instance.beacons ?? []).filter(item=>dist(ship,item)<=rules.beaconReachM && offBeam(item)<=offBeam(ship)-rules.beaconGainM).sort((a,b)=>offBeam(a)-offBeam(b))[0];
  const guide=beacon ?? pilots.filter(pilot=>dist(ship,pilot)<=rules.followM && offBeam(pilot)<offBeam(ship)-200).sort((a,b)=>offBeam(a)-offBeam(b))[0];
  if(!guide){Object.assign(ship,{vx:0,vy:0,vz:0,speed:0,status:'Lost'});return;}
  glide(ship,{x:guide.x,y:guide.y,z:guide.z},rules.speedMps,dt);
  ship.status=beacon?'Following your beacon':'Following your lights';
  const step=beacon?.id ?? 'lights',said=ship.guidedBy ??= [];
  if(!said.includes(step) && said.length<2){said.push(step);say(region,pilots,'guide:'+site.id+':'+said.length,voice.speaker,said.length===1?voice.first:voice.second);}
}

/** Step the calls of the lane world. `ctx`: {siteFor(id), isOver(site), finish(site), wake(guard,pilot)}. */
export function stepCalls(region,instance,world,pilots,dt,ctx) {
  for(const ship of [...world.traffic]) {
    if(!ship.siteCall)continue;
    if(ship.siteHome) {
      ship.goneAge=(ship.goneAge ?? 0)+dt;
      glide(ship,{x:0,y:0,z:ship.z+4000},explorerRules.speedMps,dt);
      if(ship.goneAge>14)world.traffic=world.traffic.filter(other=>other!==ship);
      continue;
    }
    const site=ctx.siteFor(ship.siteId);
    if(!site || !pilots.length)continue;
    const finish=()=>ctx.finish(site);
    if(ship.siteCall==='stranded')stepStranded(region,instance,site,ship,pilots,dt,finish);
    else if(ship.siteCall==='trap')stepTrap(region,instance,site,ship,world,pilots,ctx.wake);
    else stepExplorer(region,instance,site,ship,pilots,dt,finish);
  }
}

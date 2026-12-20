import {fittedEliteSystem} from './elite-system-traits.mjs';
import {eliteNow,eliteWindow,startEliteCooldown} from './elite-state.mjs';
import {trafficContacts} from './flight-traffic.mjs';
import {shroudMasked} from './mission-shroud.mjs';
import {cue} from './unique-traits.mjs';
import {veiled} from './combat-math.mjs';

const finite=Number.isFinite;
export const surveyVisible=ship=>ship?.hull>0&&!ship.destroyed&&!ship.docked&&!ship.jump&&!ship.inTransit&&
  !ship.trainingRecoverySeconds&&!ship.darkContact&&!shroudMasked(ship)&&ship.missionGateIncoming?.phase!=='waiting'&&
  !(ship.account&&veiled(ship))&&[ship.x,ship.y,ship.z].every(finite);
const champion=ship=>Boolean(ship.championKey||ship.captainTier==='champion');
const position=(to,from)=>[to.x-from.x,to.y-from.y,to.z-from.z];
const dot=(a,b)=>a.reduce((value,component,index)=>value+component*b[index],0);
const degrees=180/Math.PI;

function windowFor(world,pilot,baseId){
  const slot=fittedEliteSystem(pilot,baseId);
  if(slot)return {id:slot.id,mount:slot.mountId,state:eliteWindow(world,pilot,slot.id,slot.mountId)};
}

function bearing(dx,dy,dz){
  return {bearing:Math.round((Math.atan2(dx,dz)*degrees+360)%360),elevation:Math.round(Math.atan2(dy,Math.hypot(dx,dz))*degrees)};
}

/** Capture only already detectable contacts; store a bounded point-in-time report at a genuine gate exit. */
export function recordEliteGateWakes(world,pilot){
  const scanner=windowFor(world,pilot,'gateScanner');
  if(!scanner)return;
  const contacts=[...world.pilots.values(),...trafficContacts(world),...world.targets]
    .filter(ship=>ship!==pilot&&surveyVisible(ship))
    .map(ship=>({ship,offset:position(ship,pilot)}))
    .sort((a,b)=>champion(b.ship)-champion(a.ship)||Math.hypot(...a.offset)-Math.hypot(...b.offset)||String(a.ship.id).localeCompare(String(b.ship.id)))
    .slice(0,12)
    .map(({ship,offset})=>{
      const v=[ship.vx,ship.vy,ship.vz];
      const velocity=v.every(finite)?v:[0,0,0];
      const heading=bearing(...velocity);
      return {id:ship.id,name:ship.name,...bearing(...offset),heading:heading.bearing,climb:heading.elevation,speed:Math.round(Math.hypot(...velocity))};
    });
  if(!contacts.length||!startEliteCooldown(world,pilot,scanner.id,scanner.mount))return;
  Object.assign(scanner.state,{until:eliteNow(world)+60,contacts});
  cue(pilot,scanner.id,'Gatepost Fast Sweep retained '+contacts.length+' local wake bearings.','violet');
}

function selectedContact(world,key){
  if(typeof key!=='string')return;
  const sep=key.indexOf(':');
  const group=key.slice(0,sep),id=key.slice(sep+1);
  if(group==='pilots')return world.pilots.get(id);
  if(group==='targets')return world.targets.find(ship=>ship.id===id);
  if(group==='traffic')return trafficContacts(world).find(ship=>ship.id===id);
}

function ahead(pilot,offset){
  const {pitch,yaw}=pilot;
  const forward=[Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)];
  return dot(forward,offset)>=Math.hypot(...offset)*Math.cos(Math.PI/3);
}

function relativeEstimate(pilot,target,offset){
  const velocity=[target.vx-pilot.vx,target.vy-pilot.vy,target.vz-pilot.vz];
  if(!velocity.every(finite))return;
  const distance=Math.hypot(...offset),squared=dot(velocity,velocity);
  const projected=dot(velocity,offset);
  const seconds=squared>1e-6?Math.max(0,-projected/squared):0;
  const closest=Math.hypot(...offset.map((component,index)=>component+velocity[index]*seconds));
  const closing=distance>1e-6?-projected/distance:0;
  return {id:target.id,name:target.name,closing:Math.round(closing),
    drift:Math.round(Math.sqrt(Math.max(0,squared-closing*closing))),closest:Math.round(closest),seconds:Math.round(seconds)};
}

/** Acquire ahead, then follow one visible contact without freezing the chart. */
export function stepEliteSurvey(world,pilot,dt){
  if(pilot.docked||pilot.jump||pilot.disabled||pilot.trainingRecoverySeconds)return;
  const scanner=windowFor(world,pilot,'listeningArray');
  if(!scanner)return;
  const state=scanner.state,now=eliteNow(world);
  const tracking=state.until>now;
  const key=tracking?state.key:pilot.input?.pdTarget;
  const target=selectedContact(world,key);
  const offset=surveyVisible(target)&&target!==pilot&&position(target,pilot);
  if(tracking){
    if(!offset){state.until=0;state.estimate=null;return;}
    if(now>=state.nextUpdate){
      state.estimate=relativeEstimate(pilot,target,offset);
      state.nextUpdate=now+1;
    }
    return;
  }
  if(!offset||!ahead(pilot,offset)){state.track=null;return;}
  const track=state.track?.key===key?state.track:{key,seconds:0};
  state.track=track;
  track.seconds=Math.min(1.5,track.seconds+dt);
  if(track.seconds+1e-8<1.5)return;
  const estimate=relativeEstimate(pilot,target,offset);
  if(!estimate||!startEliteCooldown(world,pilot,scanner.id,scanner.mount))return;
  Object.assign(state,{until:now+20,key,estimate,nextUpdate:now+1,track:null});
  cue(pilot,scanner.id,'Parallax Survey Rack fixed the selected contact’s drift.','violet');
}

export function eliteSurveyView(world,pilot){
  if(pilot.docked||pilot.jump||pilot.disabled)return {};
  const now=eliteNow(world);
  const gate=windowFor(world,pilot,'gateScanner')?.state;
  const parallax=windowFor(world,pilot,'listeningArray')?.state;
  return {...(gate?.until>now&&{gateWakes:gate.contacts}),...(parallax?.until>now&&surveyVisible(selectedContact(world,parallax.key))&&{parallaxEstimate:parallax.estimate})};
}

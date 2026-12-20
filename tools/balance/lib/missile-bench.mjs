// Missile bench (matrix 'missiles'): real NPC launchers, real guidance, a scripted pilot. A Dag'Kar frigate or Omega-class capital (the real
// fleetFits rack, fired by the real NPC AI path) is staged `range` metres away at a random bearing inside the pilot's forward cone, aggressor = the pilot, and
// fires one missile per run. Impact events and the shot's removal identify its actual outcome; blast events are reported separately.
// Pilot behaviours (default Meridian courier; 'pd' fits a Guardian defence laser through the real outfitter order):
//   straight : constant thrust, no manoeuvre.
//   average  : the player model's jink (pilot-model.mjs SKILLS.average: jinkPeriod, jinkAmp, reactSeconds) starting reactSeconds after the launch is seen.
//              The model itself only jinks after being hit, which a missile cannot do first, so the trigger is the launch warning.
//   lastbreak: straight until the missile is BREAK_SECONDS from impact, then a full-stick strafe and lift break to one side.
//   strafe   : alternating full left/right inputs, with .75, 1.5 or 3 s legs, after reaction time.
//   sustained: a sustained full strafe after reaction time.
//   pd       : the average jink plus the defence laser (automatic point defence).
//   drift160 : unpowered flight-assist-off drift at 160 m/s, starting before the launcher fires.
//   stationary: hold position with the drive idle.
// For drift160, geometry selects head-on, crossing, or rear relative to that velocity. `defense` also fits the Guardian.
// 'outturned' and 'out of range' both mean range exhaustion; the former was moving away from its closest observed approach.
// Staged ranges differ from launch ranges after motion and rack offsets. Launch range is reconstructed on the first observed tick.
// The optional Anvil scenario carries a separate unshielded bystander 200 m from the pilot to record splash independently of direct hits.
import {createWorld,addPilot,setInput,tick} from '../../../packages/sim/flight.mjs';
import {createDrone} from '../../../packages/sim/flight-combat.mjs';
import {resolvePilotLoadout} from '../../../packages/sim/flight-content.mjs';
import {fleetFits} from '../../../packages/sim/faction-fleet.mjs';
import {trafficGroups} from '../../../packages/sim/npc-weapon-groups.mjs';
import {serviceOrder} from '../../../packages/sim/port-services.mjs';
import {SKILLS} from '../../../packages/sim/pilot-model.mjs';
import {rng} from '../../../packages/sim/aim-assist-eval.mjs';

const DT=1/30;
export const LAUNCHERS={dagkar:'dagkar',capital:'omega',anvil:'dagkar',vorchan:'vorchan'};
export const BEHAVIOURS=['straight','average','strafe','sustained','lastbreak','pd','drift160','stationary'];
export const BREAK_SECONDS=.7;       // the last-moment break starts this long before impact
export const FORWARD_CONE_DEG=60;    // the launcher sits within this angle of the pilot's heading
export const RUN_SECONDS=18;         // after the first launch
export const PILOT_CRUISE=100;       // m/s, as in the duel arena
const ORIGIN={x:4500,y:0,z:4500};

function makePilot(world,behaviour,ship='meridian-courier',defense=false){
  addPilot(world,'p','Pilot',ship);
  const pilot=world.pilots.get('p');
  if(behaviour==='pd'||defense){
    Object.assign(pilot,{docked:true,portId:'station'});pilot.account.credits=5000;
    serviceOrder(pilot,{id:1,action:'buyOutfit',outfitId:'defenseLaser',expectedShipId:pilot.account.activeShipId,
      expectedShipGeneration:pilot.account.activeShipGeneration,expectedRevision:pilot.account.activeRetrofit?.revision??0},world);
    if(!resolvePilotLoadout(pilot).secondary?.pointDefense)throw new Error(`Guardian not fitted on ${ship}: ${pilot.account.receipt}`);
  }
  Object.assign(pilot,{docked:false,portId:null,...ORIGIN,yaw:0,pitch:0,roll:0,vx:0,vy:0,vz:PILOT_CRUISE,speed:PILOT_CRUISE,legalId:'seat:p'});
  if(behaviour==='drift160')Object.assign(pilot,{vx:160,vy:0,vz:0,speed:160,flightAssist:false});
  if(behaviour==='stationary')Object.assign(pilot,{vz:0,speed:0});
  // The bench measures the missile, so the pilot cannot die and respawn mid-run.
  Object.assign(pilot,{hull:1e6,maxHull:1e6,armor:1e6,maxArmor:1e6,shield:1e6,maxShield:1e6});
  return pilot;
}

export function runMissileBench(spec,seed){
  const random=rng(seed*7919+101),realRandom=Math.random;
  Math.random=random;
  try{return fly(spec,seed,random);}finally{Math.random=realRandom;}
}

function fly({launcher,range,behaviour,ship,geometry,defense=false,trace=false,varyShotIds=false},seed,random){
  const world=createWorld('epsilon');world.testMode=true;world.targets=[];world.traffic=[];world.ambientTraffic=[];
  // Match the same launch per seed across variants and vary the serial that seeds NPC shot error.
  if(varyShotIds)world.serial=seed*997;
  const pilot=makePilot(world,behaviour,ship,defense);
  const hullId=LAUNCHERS[launcher],fit=fleetFits[hullId];
  const azimuth=geometry ? ({headon:Math.PI/2,crossing:0,rear:-Math.PI/2}[geometry] ?? 0)+(random()*2-1)*15*Math.PI/180 : (random()*2-1)*FORWARD_CONE_DEG*Math.PI/180,elevation=(random()*2-1)*20*Math.PI/180;
  const offset={x:Math.sin(azimuth)*Math.cos(elevation)*range,y:Math.sin(elevation)*range,z:Math.cos(azimuth)*Math.cos(elevation)*range};
  const npc={id:'npc-'+hullId,name:hullId,kind:'escort',hullId,x:ORIGIN.x+offset.x,y:offset.y,z:ORIGIN.z+offset.z,
    yaw:Math.atan2(-offset.x,-offset.z),pitch:Math.asin(-offset.y/range),vx:0,vy:0,vz:0,
    hull:fit.hull,maxHull:fit.hull,armor:fit.armor,maxArmor:fit.armor,shield:fit.shield,maxShield:fit.shield,aggressor:pilot.id,alertSeconds:3600,responseDelay:0};
  if(launcher==='anvil'){npc.resistanceMissiles=true;npc.mainAmmo=1;}
  if(launcher==='vorchan'){
    // Isolate the actual fitted missile rack; its main gun and ion turrets are not missile samples.
    npc.responseDelay=1e9;
    npc.npcGroups=trafficGroups(npc).map(group=>({cooldown:group.id==='missile-rack'?.9:1e9,ammo:group.ammo}));
  }
  const bystander=launcher==='anvil'?createDrone('blast-bystander','Blast bystander',0,0,0,100000,10):null;
  if(bystander){Object.assign(bystander,{shield:0,maxShield:0,armor:0,maxArmor:0});world.targets.push(bystander);}
  // The Omega normally launches a pair. Load one alternating real rack so an impact can be attributed to one missile.
  if(fit.secondaryRack)npc.npcSecondaryMounts=fit.secondaryRack.mounts.map((mount,i)=>({mountId:mount.id,ammo:i===seed%fit.secondaryRack.mounts.length?1:0,cooldown:0}));
  world.traffic.push(npc);
  const params=SKILLS.average,side=random()<.5?-1:1,upDown=random()<.5?-1:1;
  const tracked=new Map(),done=[];
  let firstLaunch=null,seq=0;const tracePoints=[];
  for(let t=0;t<60;t+=DT){
    npc.alertSeconds=3600;
    // Pilot input from the nearest live missile aimed at it.
    const live=[...tracked.values()].filter(m=>m.alive);
    let nearestTti=Infinity;
    for(const m of live)nearestTti=Math.min(nearestTti,m.lastDist/Math.max(1,m.speed));
    const input={thrust:['strafe','sustained','drift160','stationary'].includes(behaviour)?0:.5};
    if(bystander)Object.assign(bystander,{x:pilot.x+200,y:pilot.y,z:pilot.z});
    if(behaviour==='average'||behaviour==='pd'){
      if(firstLaunch!==null&&t-firstLaunch>=params.reactSeconds){
        const phase=2*Math.PI*t/params.jinkPeriod;
        input.strafe=Math.sign(Math.sin(phase))*params.jinkAmp;input.lift=Math.sign(Math.cos(phase*.7))*params.jinkAmp*.6;
      }
    }else if((behaviour==='strafe'||behaviour==='sustained') && firstLaunch!==null && t-firstLaunch>=params.reactSeconds){
      input.thrust=0;
      const leg=behaviour==='strafe' ? Math.floor((t-firstLaunch-params.reactSeconds)/[.75,1.5,3][seed%3]) : 0;
      input.strafe=(leg%2?-1:1)*side;
    }else if(behaviour==='lastbreak'&&nearestTti<BREAK_SECONDS){input.strafe=side;input.lift=upDown;}
    setInput(world,'p',{seq:++seq,...input});
    tick(world,DT);
    const now=new Set();
    for(const shot of world.shots){
      if(shot.kind!=='missile'||shot.ownerId!==npc.id)continue;
      now.add(shot.id);
      const dist=Math.hypot(shot.x-pilot.x,shot.y-pilot.y,shot.z-pilot.z);
      let m=tracked.get(shot.id);
      if(!m && tracked.size)throw new Error('Missile bench requires one missile per run');
      if(!m){
        const launchRange=Math.hypot(shot.x-shot.direction.x*shot.traveled-pilot.x,shot.y-shot.direction.y*shot.traveled-pilot.y,shot.z-shot.direction.z*shot.traveled-pilot.z);
        m={id:shot.id,weaponId:shot.weaponId,launchRange,launchT:t,minDist:dist,alive:true,pilotSpeed:Math.hypot(pilot.vx,pilot.vy,pilot.vz)};tracked.set(shot.id,m);if(firstLaunch===null)firstLaunch=t;npc.missionHoldFire=true;
      }
      Object.assign(m,{lastDist:dist,speed:shot.speed,traveled:shot.traveled,flightRange:shot.range,lastT:t});
      if(trace && (tracePoints.length===0 || Math.floor((t-firstLaunch)*2)>Math.floor((tracePoints.at(-1).t-firstLaunch)*2))){
        tracePoints.push({t:+t.toFixed(2),distance:+dist.toFixed(1),traveled:+shot.traveled.toFixed(1),range:shot.range,
          speed:+shot.speed.toFixed(1),lockId:shot.lockId,interceptHealth:shot.interceptHealth,
          position:{x:shot.x,y:shot.y,z:shot.z},pilotPosition:{x:pilot.x,y:pilot.y,z:pilot.z},direction:shot.direction,seekerError:shot.seekerError});
      }
      m.minDist=Math.min(m.minDist,dist);
    }
    for(const m of tracked.values()){
      if(!m.alive||now.has(m.id))continue;
      m.alive=false;
      const reachedEnd=m.traveled>=m.flightRange-m.speed*DT*1.5;
      const impacts=world.impacts.filter(i=>i.tick===world.tick);
      const direct=impacts.find(i=>i.ownerId===npc.id && i.weaponId===m.weaponId && i.targetId===pilot.id && ['shield','armor','hull','unarmed'].includes(i.layer));
      const obstruction=impacts.find(i=>i.ownerId===npc.id && i.weaponId===m.weaponId && i.targetId!==pilot.id && i.layer!=='blast');
      const intercepted=impacts.some(i=>i.targetId==='missile-'+m.id && i.layer==='destruction');
      const blast=impacts.some(i=>i.weaponId===m.weaponId && i.layer==='blast');
      const hit=!!direct && direct.layer!=='unarmed';
      const cause=hit?'hit':direct?'unarmed':intercepted?'intercepted':obstruction?'obstruction':reachedEnd?(m.lastDist>m.minDist+5?'outturned':'out of range'):'other';
      done.push({hit,cause,blast,splashDamage:bystander?+(100000-bystander.hull).toFixed(2):0,launchRange:Math.round(m.launchRange),pilotSpeed:+m.pilotSpeed.toFixed(1),miss:Math.round(m.minDist),flightSeconds:+(t-m.launchT).toFixed(2),seed,
        ...(cause==='other'&&{otherImpacts:impacts.map(({ownerId,targetId,weaponId,layer})=>({ownerId,targetId,weaponId,layer}))})});
    }
    if(firstLaunch!==null&&(t-firstLaunch>=RUN_SECONDS||(done.length&&![...tracked.values()].some(m=>m.alive)&&t-firstLaunch>4)))break;
  }
  return {launcher,range,behaviour,seed,missiles:done,launched:tracked.size,...(trace&&{trace:tracePoints})};
}

// ---- NPC gunnery (missiles.mjs --guns): one stationary NPC gunship fires its real weapon at the pilot through the real trainingResponse path.
// hits = ticks in which the pilot's shield+armour+hull dropped; fired = rounds the NPC launched (beams are not counted). Pilot behaviours: straight | average
// (the player model's jink from the start of the run: the NPC is already shooting). `firedAt` lists the distances the rounds were launched from.
export const GUNSHIPS={starfury:'furyPulse',hyperion:'hyperionPulse',artemis:'artemisRail',frazi:'fraziParticle',vorchan:'vorchanPlasma'};
export const GUN_SECONDS=6;          // short runs: the pilot closes about 100 m/s, so the run stays near its range bin
export const GUN_START_BEYOND=300;   // m: the run starts this far past the bin so the bin is the middle of the run
const unitOf=v=>{const l=Math.hypot(v.x,v.y,v.z)||1;return {x:v.x/l,y:v.y/l,z:v.z/l};};
const angleDeg=(a,b)=>Math.acos(Math.max(-1,Math.min(1,a.x*b.x+a.y*b.y+a.z*b.z)))*180/Math.PI;
export function runGunBench(spec,seed){
  const random=rng(seed*6151+97),realRandom=Math.random;
  Math.random=random;
  try{return flyGuns(spec,seed,random);}finally{Math.random=realRandom;}
}
// moving:true leaves the NPC free: the real traffic AI flies it (closing, turning, holding range) and fires through trainingResponse. `shots` then
// carries per-round diagnostics: range, hull facing error and shot-axis error (deg) at launch, closest approach to the pilot centre (m), pilot speed.
function flyGuns({hullId,range:bin,behaviour,moving,ship},seed,random){
  const range=bin+GUN_START_BEYOND;
  const world=createWorld('epsilon');world.testMode=true;world.targets=[];world.traffic=[];world.ambientTraffic=[];
  const pilot=makePilot(world,'straight',ship),fit=fleetFits[hullId],params=SKILLS.average;
  const azimuth=(random()*2-1)*FORWARD_CONE_DEG*Math.PI/180,elevation=(random()*2-1)*20*Math.PI/180;
  const offset={x:Math.sin(azimuth)*Math.cos(elevation)*range,y:Math.sin(elevation)*range,z:Math.cos(azimuth)*Math.cos(elevation)*range};
  const npc={id:'npc-'+hullId,name:hullId,kind:'escort',hullId,x:ORIGIN.x+offset.x,y:offset.y,z:ORIGIN.z+offset.z,
    yaw:Math.atan2(-offset.x,-offset.z),pitch:Math.asin(-offset.y/range),vx:0,vy:0,vz:0,
    hull:fit.hull,maxHull:fit.hull,armor:fit.armor,maxArmor:fit.armor,shield:fit.shield,maxShield:fit.shield,aggressor:pilot.id,alertSeconds:3600,responseDelay:0};
  // The gun bench measures the main gun only: the hull's extra loadout groups (missile racks, 2026-11-29) are held on a cooldown that never ends.
  npc.npcGroups=trafficGroups(npc).map(group=>({cooldown:1e9,ammo:group.ammo}));
  world.traffic.push(npc);
  const seen=new Set(),firedAt=[],shotLog=new Map();
  let hits=0,fired=0,seq=0,last=pilot.shield+pilot.armor+pilot.hull;
  for(let t=0;t<GUN_SECONDS;t+=DT){
    // Pinned: the NPC keeps its post and faces the pilot, so the range bin is the real firing range (its own movement is flight-traffic's, not the gun's).
    const toPilot={x:pilot.x-npc.x,y:pilot.y-npc.y,z:pilot.z-npc.z};
    if(moving)Object.assign(npc,{alertSeconds:3600,aggressor:pilot.id});
    else Object.assign(npc,{x:ORIGIN.x+offset.x,y:offset.y,z:ORIGIN.z+offset.z,vx:0,vy:0,vz:0,alertSeconds:3600,aggressor:pilot.id,
      yaw:Math.atan2(toPilot.x,toPilot.z),pitch:Math.asin(toPilot.y/Math.hypot(toPilot.x,toPilot.y,toPilot.z))});
    const input={thrust:.5};
    if(behaviour==='average'){
      const phase=2*Math.PI*t/params.jinkPeriod;
      input.strafe=Math.sign(Math.sin(phase))*params.jinkAmp;input.lift=Math.sign(Math.cos(phase*.7))*params.jinkAmp*.6;
    }else if(behaviour==='strafe'){
      // Owner style (2026-11-28): full-stick side strafe, reversing every 3 s, no forward thrust.
      input.thrust=0;input.strafe=Math.sign(Math.sin(Math.PI*t/3))||1;
    }
    setInput(world,'p',{seq:++seq,...input});
    tick(world,DT);
    for(const shot of world.shots){
      if(shot.ownerId!==npc.id||shot.primitive==='beam')continue;
      const d=Math.hypot(shot.x-pilot.x,shot.y-pilot.y,shot.z-pilot.z);
      if(seen.has(shot.id)){
        const s=shotLog.get(shot.id);
        if(s){
          s.closest=Math.min(s.closest,d);
          // Cross-track miss: how far the pilot is from the round's line on the tick the round passes it (the round moves speed/30 m a tick).
          const rel={x:pilot.x-shot.x,y:pilot.y-shot.y,z:pilot.z-shot.z},along=rel.x*shot.direction.x+rel.y*shot.direction.y+rel.z*shot.direction.z;
          if(Math.abs(along)<=shot.speed*DT){
            const cross=Math.sqrt(Math.max(0,d*d-along*along));
            if(cross<s.miss){
              s.miss=cross;
              // Signed lead error along the pilot's velocity (+ = the pilot is ahead of the round: under-led; - = over-led).
              const pv=Math.hypot(pilot.vx,pilot.vy,pilot.vz)||1,px=rel.x-along*shot.direction.x,py=rel.y-along*shot.direction.y,pz=rel.z-along*shot.direction.z;
              s.leadErr=Math.round((px*pilot.vx+py*pilot.vy+pz*pilot.vz)/pv);s.shotSpeed=Math.round(shot.speed);
            }
          }
        }
        continue;
      }
      seen.add(shot.id);fired++;firedAt.push(Math.round(d));
      const ideal=unitOf({x:pilot.x-shot.x,y:pilot.y-shot.y,z:pilot.z-shot.z}),fwd={x:Math.sin(npc.yaw)*Math.cos(npc.pitch),y:Math.sin(npc.pitch),z:Math.cos(npc.yaw)*Math.cos(npc.pitch)};
      shotLog.set(shot.id,{range:Math.round(d),faceDeg:+angleDeg(fwd,ideal).toFixed(1),axisDeg:+angleDeg(shot.direction,ideal).toFixed(2),
        pilotSpeed:Math.round(Math.hypot(pilot.vx,pilot.vy,pilot.vz)),npcSpeed:Math.round(Math.hypot(npc.vx,npc.vy,npc.vz)),closest:d,miss:Infinity,t:+t.toFixed(2)});
    }
    const now=pilot.shield+pilot.armor+pilot.hull;
    if(now<last-1e-6)hits++;
    last=now;
  }
  return {hullId,range:bin,behaviour,seed,fired,hits,firedAt,shots:[...shotLog.values()].map(s=>({...s,closest:Math.round(s.closest),miss:Number.isFinite(s.miss)?Math.round(s.miss):null}))};
}

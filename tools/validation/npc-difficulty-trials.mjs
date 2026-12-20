// NPC combat difficulty for a flying, imperfect player. Staged 1v1 duels on the production
// simulation (createWorld/addPilot/setInput/tick at 30 Hz). The pilot is only ever driven through
// setInput; no health, position or hit is edited after staging.
//
//   node tools/validation/npc-difficulty-trials.mjs --out result.json [--reps 24] [--loadouts meridian-courier]
//        [--foes raider,frazi,sentri,nial,starfury] [--profiles stress,intermediate,approximate,reference]
//        [--range 700] [--limit 90]
//
// Aim/fire = tools/validation/player-skill.mjs (same profiles, same observation delay). A maneuver layer
// reads the same delayed observation and closes to a preferred range, then circle-strafes with periodic
// direction changes. NPC randomness (crew phase/reaction from the id, accuracy rolls) is not seeded;
// only the controller and maneuver RNG are, so repeated runs differ and counts are what matter.
import {writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {createWorld,addPilot,setInput,tick} from '../../packages/sim/flight.mjs';
import {describeLoadout} from '../../packages/sim/flight-content.mjs';
import {launchRaider} from '../../packages/sim/raider-encounters.mjs';
import {fleetFits} from '../../packages/sim/faction-fleet.mjs';
import {crewShip} from '../../packages/sim/npc-pilots.mjs';
import {createSkillController,profiles} from './player-skill.mjs';

const dt=1/30,aimGain=10,fireCone=.06;
const wrap=x=>Math.atan2(Math.sin(x),Math.cos(x));
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
function random(seed){let s=(seed*2654435761+12345)>>>0;return()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296;};}

// Maneuver quality per skill profile. Not calibrated to humans; tuned so profiles separate.
export const maneuvers=Object.freeze({
  stress:Object.freeze({gain:.5,strafe:.4,flipMin:4.5,flipMax:5.5,lift:0,prefer:260,band:.5}),
  intermediate:Object.freeze({gain:.8,strafe:.7,flipMin:3,flipMax:5,lift:.3,prefer:260,band:.35}),
  approximate:Object.freeze({gain:1,strafe:.9,flipMin:2,flipMax:4,lift:.5,prefer:260,band:.25}),
  reference:Object.freeze({gain:1,strafe:1,flipMin:1.2,flipMax:3,lift:.7,prefer:260,band:.2})
});

// Pure: strafe/thrust/lift commands from a (delayed) observation. Flip schedule is state in `m`.
export function maneuverStep(m,cfg,now,obs,rand){
  if(!obs)return {thrust:1,strafe:0,lift:0};
  const {pilot,target}=obs;
  const range=Math.hypot(target.x-pilot.x,target.y-pilot.y,target.z-pilot.z);
  if(now>=m.nextFlip){m.dir=m.dir?-m.dir:(rand()<.5?-1:1);m.vdir=rand()<.5?-1:1;m.nextFlip=now+1000*(cfg.flipMin+rand()*(cfg.flipMax-cfg.flipMin));}
  // No auto-brake in the flight model (coasting persists), so control radial speed toward a range-keeping target.
  const ux=(target.x-pilot.x)/range,uy=(target.y-pilot.y)/range,uz=(target.z-pilot.z)/range;
  const closing=pilot.vx*ux+pilot.vy*uy+pilot.vz*uz;
  const wanted=clamp((range-cfg.prefer)*.35,-70,110);
  const thrust=clamp((wanted-closing)/40*cfg.gain,-1,1);
  return {thrust,strafe:m.dir*cfg.strafe,lift:m.vdir*cfg.lift};
}

const fractions=ship=>(ship.hull+ship.armor+ship.shield)/(ship.maxHull+ship.maxArmor+ship.maxShield);
const factionOf={frazi:'narn',sentri:'centauri',nial:'minbari',starfury:'earth'};

function stage(world,pilot,foeKind,range,rep){
  Object.assign(pilot,{x:0,y:6000,z:0,yaw:0,pitch:0,roll:0,vx:0,vy:0,vz:0,speed:0});
  if(foeKind==='raider'){
    world.serial+=rep*7;  // vary the id so the id-seeded crew phase/reaction varies
    pilot.yaw=-.6;        // launchRaider spawns 390 m out at yaw+.6; relocate afterwards
    launchRaider(world,pilot);
    const foe=world.raiders.at(-1);
    pilot.yaw=0;
    Object.assign(foe,{x:0,y:6000+54,z:range,yaw:Math.PI,pitch:0});
    foe.responseDelay=foe.responseDelay??2;
    return foe;
  }
  const fit=fleetFits[foeKind];
  const id='fleet-'+foeKind+'-'+rep+'-'+(++world.serial);
  const foe={id,hullId:foeKind,name:fit.name??foeKind,kind:'escort',x:0,y:6000,z:range,yaw:Math.PI,pitch:0,
    maxHull:fit.hull,hull:fit.hull,maxArmor:fit.armor,armor:fit.armor,maxShield:fit.shield,shield:fit.shield,
    from:{x:0,y:6000,z:range},to:{x:0,y:6000,z:range},progress:0,fleetFaction:factionOf[foeKind],
    aggressor:pilot.id,alertSeconds:60,responseDelay:.8};
  crewShip(foe,factionOf[foeKind]??'civilian');
  foe.responseDelay=foe.flightCrew?.reaction??.8;
  world.traffic.push(foe);
  return foe;
}

export function runDuel({loadoutId='meridian-courier',foeKind='raider',profileName,seed,range=700,limit=150}){
  const world=createWorld();addPilot(world,'p','Duelist',loadoutId);
  world.targets=[];world.traffic=[];world.ambientTraffic=[];world.raiders=[];
  const pilot=world.pilots.get('p'),weapon=describeLoadout(loadoutId).primary;
  const foe=stage(world,pilot,foeKind,range,seed);
  const controller=createSkillController(profiles[profileName],seed),rand=random(seed),cfg=maneuvers[profileName];
  const m={dir:0,vdir:1,nextFlip:0};
  const shots={p:new Set(),n:new Set()},hits={p:new Set(),n:new Set()};
  let seq=0,obs=null,man={thrust:1,strafe:0,lift:0},outcome='draw',t=limit;
  for(let i=0;i<limit/dt;i++){
    const now=i*1000/30;
    const to=Math.hypot(foe.x-pilot.x,foe.y-pilot.y,foe.z-pilot.z);
    const bearing=Math.atan2(foe.x-pilot.x,foe.z-pilot.z),elevation=Math.atan2(foe.y-pilot.y,Math.hypot(foe.x-pilot.x,foe.z-pilot.z));
    const r=controller.step(now,{pilot:{x:pilot.x,y:pilot.y,z:pilot.z,vx:pilot.vx,vy:pilot.vy,vz:pilot.vz,yaw:pilot.yaw,pitch:pilot.pitch,roll:pilot.roll},
      target:{id:foe.id,x:foe.x,y:foe.y,z:foe.z,vx:foe.vx??0,vy:foe.vy??0,vz:foe.vz??0,hull:foe.hull},weapon,
      wantFire:to<(weapon.range??1500)&&Math.abs(wrap(bearing-pilot.yaw))<fireCone&&Math.abs(elevation-pilot.pitch)<fireCone});
    if(r.updated&&r.observation){obs=r.observation;man=maneuverStep(m,cfg,now,obs,rand);}
    else if(!obs)man=maneuverStep(m,cfg,now,null,rand);
    const turn=r.ready?clamp(wrap(r.yaw-pilot.yaw)*aimGain,-1,1):0,look=r.ready?clamp((r.pitch-pilot.pitch)*aimGain,-1,1):0;
    setInput(world,'p',{seq:++seq,turn,look,thrust:man.thrust,strafe:man.strafe,lift:man.lift,roll:clamp(-wrap(pilot.roll)*4,-1,1),fire:r.fire===true});
    tick(world,dt);
    for(const s of world.shots){if(s.ownerId==='p')shots.p.add(s.id);else if(s.ownerId===foe.id)shots.n.add(s.id);}
    for(const h of world.impacts){if(h.ownerId==='p'&&h.targetId===foe.id)hits.p.add(h.id);else if(h.ownerId===foe.id&&h.targetId==='p')hits.n.add(h.id);}
    const foeDown=foe.hull<=0||foe.destroyed||foe.disabled,pilotDown=pilot.hull<=0||pilot.trainingRecoverySeconds>0;
    if(foeDown&&!pilotDown){outcome='win';t=(i+1)*dt;break;}
    if(pilotDown){outcome='loss';t=(i+1)*dt;break;}
  }
  return {loadoutId,foeKind,profile:profileName,seed,outcome,seconds:+t.toFixed(2),
    remaining:+fractions(pilot).toFixed(3),foeRemaining:+Math.max(0,fractions(foe)).toFixed(3),
    shots:{player:shots.p.size,npc:shots.n.size},hits:{player:hits.p.size,npc:hits.n.size}};
}

const pct=(a,q)=>{if(!a.length)return null;const s=[...a].sort((x,y)=>x-y);return s[Math.min(s.length-1,Math.floor(q*s.length))];};
const mean=a=>a.length?a.reduce((x,y)=>x+y,0)/a.length:null;
export const quantile=pct;
export function summarize(rows){
  const wins=rows.filter(r=>r.outcome==='win'),losses=rows.filter(r=>r.outcome==='loss'),draws=rows.filter(r=>r.outcome==='draw');
  const f=x=>x==null?null:+x.toFixed(2);
  return {n:rows.length,win:+(wins.length/rows.length).toFixed(2),loss:+(losses.length/rows.length).toFixed(2),draw:+(draws.length/rows.length).toFixed(2),
    ttkMed:f(pct(wins.map(r=>r.seconds),.5)),ttkP90:f(pct(wins.map(r=>r.seconds),.9)),ttdMed:f(pct(losses.map(r=>r.seconds),.5)),foeLeft:f(mean(rows.filter(r=>r.outcome!=='win').map(r=>r.foeRemaining))),
    remainWin:f(mean(wins.map(r=>r.remaining))),shotsP:f(mean(rows.map(r=>r.shots.player))),hitsP:f(mean(rows.map(r=>r.hits.player))),
    shotsN:f(mean(rows.map(r=>r.shots.npc))),hitsN:f(mean(rows.map(r=>r.hits.npc)))};
}

if(import.meta.url===pathToFileURL(process.argv[1]??'').href){
  const args=Object.fromEntries(process.argv.slice(2).reduce((a,x,i,all)=>x.startsWith('--')?[...a,[x.slice(2),all[i+1]]]:a,[]));
  const reps=+(args.reps??24),range=+(args.range??700),limit=+(args.limit??150);
  const loadouts=(args.loadouts??'meridian-courier').split(','),foes=(args.foes??'raider,frazi,sentri,nial,starfury').split(','),profs=(args.profiles??Object.keys(profiles).join(',')).split(',');
  const raw=[],table=[];const t0=Date.now();
  for(const loadoutId of loadouts)for(const foeKind of foes)for(const profileName of profs){
    const rows=[];for(let k=1;k<=reps;k++)rows.push(runDuel({loadoutId,foeKind,profileName,seed:1000+k*13,range,limit}));
    raw.push(...rows);table.push({loadout:loadoutId.split('-')[0],foe:foeKind,profile:profileName,...summarize(rows)});
  }
  console.table(table);
  console.log('runtime s',((Date.now()-t0)/1000).toFixed(0));
  if(args.out)writeFileSync(args.out,JSON.stringify({generated:new Date().toISOString(),reps,range,limit,note:'NPC randomness unseeded',maneuvers,table,raw},null,1));
}

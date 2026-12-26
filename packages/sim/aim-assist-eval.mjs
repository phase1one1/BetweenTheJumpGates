// Aim-assist evaluation: a human-like pilot flies real fights against real NPCs, with the sticky reticle (packages/sim/aim-assist.mjs)
// on or off. The pilot never touches positions, headings or health: it only sends steering, thrust and trigger input, and every hit
// is made by the real combat model. See docs/reviews/aim-assist-tuning.md for the results and the limits this is judged against.
//
// The human model (per pilot): it sees the target `delayMs` late, aims at the lead point with an angular error that wanders over time
// (an Ornstein-Uhlenbeck drift of `errorDeg` standard deviation per axis, 1 s correlation), steers with a stick gain high enough
// to overshoot through the ship's own turn ramp, and holds the trigger whenever the nose is within `fireDeg` of what it sees.
import {createRegion,tickRegion} from './regional.mjs';
import {seedSimRandom} from './sim-random.mjs';
import {addPilot,setInput} from './flight.mjs';
import {describeLoadout} from './flight-content.mjs';
import {launchFrame} from './flight-combat.mjs';
import {createBot,botAlive} from './combat-bot.mjs';
import {rangerFitId} from './white-star.mjs';
import {applyMissionEffect,findMissionEntities,moveMissionEntities} from './mission-scenarios.mjs';
import {projectileLead} from './projectile-lead.mjs';
import {assistSteering,AIM_ASSIST} from './aim-assist.mjs';

const DT=1/30,DEG=Math.PI/180,LIMIT_SECONDS=100;
/**
 * Where the open-space benches are flown (2026-12-12; the same point as tools/balance/lib/duel.mjs ARENA). At the system origin facing +z,
 * Epsilon III stood behind the target: missed projectiles struck the planet and beams could end on it. Here, on the far side of the origin,
 * every miss flies out to its range. Bench positions (spawns, goals) are given relative to it.
 */
export const BENCH_ORIGIN=Object.freeze({x:3100,y:2300,z:-9200});
const CAP_LOW=40,CAP_EMPTY=12,CAP_RESUME=40;// of the 100-unit weapon capacitor

export const AIMERS={
  perfect:{label:'perfect',errorDeg:0,delayMs:0,fireDeg:1.2},
  // The near-perfect aimer has no reaction lag and a tenth-of-a-degree wander. (A fighter at 1 km is only 0.7 deg wide and a beam is a
  // hitscan, so a 0.25-0.5 deg wander or a 200 ms lag already costs a third of the shots; the assist, which sees the true lead, rightly
  // helps that pilot. See docs/reviews/aim-assist-tuning.md.)
  near:{label:'0.1 deg',errorDeg:.1,delayMs:0,fireDeg:1.5},
  two:{label:'2 deg',errorDeg:2,delayMs:200,fireDeg:4},
  four:{label:'4 deg',errorDeg:4,delayMs:200,fireDeg:4},
  six:{label:'6 deg',errorDeg:6,delayMs:200,fireDeg:4}
};

// `weapon` picks the mount the pilot aims with and its trigger input.
export const SCENARIOS={
  'meridian-1-frazi':{label:'Meridian vs 1 Frazi',loadout:'meridian-courier',trigger:'fire',weapon:f=>f.primary,hostiles:[['frazi',1]]},
  'meridian-3-frazi':{label:'Meridian vs 3 Frazi',loadout:'meridian-courier',trigger:'fire',weapon:f=>f.primary,hostiles:[['frazi',3]]},
  'whitestar-pulse-fighter':{label:'White Star pulses vs Starfury',loadout:rangerFitId,trigger:'kinetic',weapon:f=>f.weaponGroups.secondary[0],hostiles:[['starfury',1]]},
  'whitestar-beam-fighter':{label:'White Star beam vs Starfury',loadout:rangerFitId,trigger:'fire',weapon:f=>f.primary,hostiles:[['starfury',1]]}
};

export function rng(seed){let a=seed>>>0;return()=>{a=(a+0x6D2B79F5)>>>0;let t=a;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296;};}

/**
 * The human model as a reusable pilot (mission design plan 9a: story fights are measured with it). `step(pilot,target,t,dt)` returns the
 * control input for one tick against one target: perception `delayMs` late, a wandering hand error, the combat bot's stick steering and
 * positioning toward the hand point, the trigger held when the nose is on what it sees, and the sticky reticle when `assist` is on.
 */
export function createHumanPilot({aimer,assist=true,random,mount,trigger='fire',tuning=AIM_ASSIST}){
  const gauss=()=>Math.sqrt(-2*Math.log(random()||1e-9))*Math.cos(2*Math.PI*random());
  const bot=createBot({tracking:false}),history=[],noise={yaw:0,pitch:0},tau=1;
  let resting=false;
  return {step(pilot,target,t,dt=DT){
    history.push({t,id:target.id,x:target.x,y:target.y,z:target.z,vx:target.vx,vy:target.vy,vz:target.vz});
    if(history.length>40)history.shift();
    const wanted=t-aimer.delayMs/1000,seenTarget=[...history].reverse().find(h=>h.id===target.id&&h.t<=wanted)??history.find(h=>h.id===target.id)??history.at(-1);
    const muzzle=launchFrame(pilot,mount?.offset??[0,0,0]);
    const leadOf=pose=>!mount||mount.primitive==='beam'?pose:projectileLead(muzzle,pilot,pose,[pose.vx??0,pose.vy??0,pose.vz??0],mount)??pose;
    const seenAim=leadOf(seenTarget),trueAim=leadOf(target);
    noise.yaw+=(-noise.yaw/tau)*dt+aimer.errorDeg*DEG*Math.sqrt(2/tau*dt)*gauss();
    noise.pitch+=(-noise.pitch/tau)*dt+aimer.errorDeg*DEG*Math.sqrt(2/tau*dt)*gauss();
    const dx=seenAim.x-muzzle.x,dy=seenAim.y-muzzle.y,dz=seenAim.z-muzzle.z,range=Math.hypot(dx,dy,dz)||1;
    const yaw=Math.atan2(dx,dz)+noise.yaw,pitch=Math.asin(dy/range)+noise.pitch;
    const handPoint={id:'aim',hull:1,destroyed:false,x:muzzle.x+Math.sin(yaw)*Math.cos(pitch)*range,y:muzzle.y+Math.sin(pitch)*range,z:muzzle.z+Math.cos(yaw)*Math.cos(pitch)*range};
    const cmd=bot.step(pilot,{hostiles:[handPoint],dt});
    const nose={x:Math.sin(pilot.yaw)*Math.cos(pilot.pitch),y:Math.sin(pilot.pitch),z:Math.cos(pilot.yaw)*Math.cos(pilot.pitch)};
    const dot=(nose.x*dx+nose.y*dy+nose.z*dz)/range,off=Math.acos(Math.max(-1,Math.min(1,dot)));
    // Capacitor discipline: a pilot who sprays an empty capacitor lands nothing. Below LOW only a tight aim fires, and under EMPTY the
    // trigger is let go until the capacitor has recovered to RESUME.
    const charge=pilot.capacitor??100;
    if(charge<CAP_EMPTY)resting=true;else if(charge>=CAP_RESUME)resting=false;
    const fireCone=aimer.fireDeg*DEG*(charge<CAP_LOW?.5:1);
    const shoot=!!mount&&!resting&&off<fireCone&&range<(mount.range??2000)*.9;
    const steered=assistSteering({enabled:assist,group:'traffic',weapon:mount,radius:12,pilot,from:muzzle,aim:trueAim,turn:cmd.turn,look:cmd.look,tuning});
    return {turn:steered.turn,look:steered.look,thrust:cmd.thrust,brake:cmd.brake,fire:trigger==='fire'&&shoot,kinetic:trigger==='kinetic'&&shoot};
  }};
}

// A scenario's hostiles sit still unless it sets `moving`: then the mission mover flies them, as it does in play (evasion and flight styles).
function fight({scenario,aimer,assist,seed,tuning=AIM_ASSIST}){
  const random=rng(seed*7919+13);
  const realRandom=Math.random;Math.random=random;
  try{
    const region=createRegion(),world=region.get('epsilon');seedSimRandom(region,seed*7919+13);world.traffic=[];world.ambientTraffic=[];world.targets=[];
    addPilot(world,'p','Pilot',scenario.loadout);
    const pilot=world.pilots.get('p');
    const o=BENCH_ORIGIN;
    Object.assign(pilot,{x:o.x,y:o.y,z:o.z,docked:false,portId:null,yaw:0,pitch:0,roll:0,vx:0,vy:0,vz:100,speed:100,legalId:'seat:p'});
    const run={id:'aim',stage:'active',title:'Aim',members:[{id:scenario.moving?'seat:p':'p'}],groups:{},receipts:[]};
    let slot=0;
    for(const [hullId,count,spec={}] of scenario.hostiles)for(let i=0;i<count;i++){
      const spread=count>1?(i-(count-1)/2)*220:0;
      applyMissionEffect(region,{},run,{type:'spawn',group:'bad'+slot,systemId:'epsilon',position:[o.x+spread+(random()-.5)*60,o.y+(random()-.5)*80,o.z+1900+(random()-.5)*100],ships:[{hullId,name:'bad'+slot,count:1,...spec}],hostile:true},'bad'+slot);slot++;
    }
    const hostiles=[...Array(slot).keys()].flatMap(i=>findMissionEntities(region,run,'bad'+i));
    const fit=describeLoadout(scenario.loadout),mount=scenario.weapon(fit);
    const human=createHumanPilot({aimer,assist,random,mount,trigger:scenario.trigger,tuning});
    const maxHealth=pilot.maxHull+pilot.maxArmor+pilot.maxShield;
    const seen=new Set(),stats={shots:0,hits:0,beamTicks:0,beamHitTicks:0};
    const impactSeen=new Set();
    let seq=0,killedAt=null;
    for(let tick=0,t=0;t<(scenario.seconds??LIMIT_SECONDS);tick++,t+=DT){
      const live=hostiles.filter(botAlive);
      if(!live.length){killedAt=t;break;}
      if(pilot.hull<=0||pilot.trainingRecoverySeconds>0)break;
      live.sort((a,b)=>Math.hypot(a.x-pilot.x,a.y-pilot.y,a.z-pilot.z)-Math.hypot(b.x-pilot.x,b.y-pilot.y,b.z-pilot.z));
      const target=live[0];
      setInput(world,'p',{seq:++seq,...human.step(pilot,target,t,DT)});
      if(scenario.moving)moveMissionEntities(region,run,DT);
      tickRegion(region,DT);
      // Bookkeeping: shots are the pilot's own projectiles; beams are scored per tick on a live pilot beam.
      for(const shot of world.shots){
        if(shot.ownerId!=='p')continue;
        if(shot.primitive==='beam'){stats.beamTicks++;if(shot.impact)stats.beamHitTicks++;}
        else if(!seen.has(shot.id)){seen.add(shot.id);stats.shots++;}
      }
      for(const hit of world.impacts)if(hit.ownerId==='p'&&!impactSeen.has(hit.id)&&hostiles.some(h=>h.id===hit.targetId)){impactSeen.add(hit.id);stats.hits++;}
    }
    const left=pilot.hull>0&&!(pilot.trainingRecoverySeconds>0)?Math.max(0,pilot.hull+pilot.armor+pilot.shield)/maxHealth:0;
    const won=killedAt!==null&&left>0;
    const beam=mount.primitive==='beam';
    return {won,time:killedAt,left:won?left:0,shots:beam?stats.beamTicks:stats.shots,hits:beam?stats.beamHitTicks:Math.min(stats.hits,stats.shots)};
  }finally{Math.random=realRandom;}
}

const mean=a=>a.length?a.reduce((x,y)=>x+y,0)/a.length:NaN;
/** Runs seeds 1..seeds for one combination and pools them: {hitRate,ttk (wins only),left (all fights),win}. */
export function evaluate({scenario,aimer,assist,seeds=20,tuning}){
  const runs=[];for(let seed=1;seed<=seeds;seed++)runs.push(fight({scenario:SCENARIOS[scenario],aimer:AIMERS[aimer],assist,seed,tuning}));
  const shots=runs.reduce((s,r)=>s+r.shots,0),hits=runs.reduce((s,r)=>s+r.hits,0);
  return {hitRate:shots?hits/shots:0,shots,ttk:mean(runs.filter(r=>r.won).map(r=>r.time)),left:mean(runs.map(r=>r.left)),win:runs.filter(r=>r.won).length/runs.length,runs};
}

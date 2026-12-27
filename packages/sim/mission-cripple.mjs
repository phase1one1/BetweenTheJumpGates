// Scripted cripple and the covered ward (chapter 4.3, plan docs/plans/chapters/ch4-civil-war.md engine item 3).
// Effect `{type:'cripple', group, by?, hullShown?}`: every living ship of the group stops firing and manoeuvring and drifts on a slowing vector.
// It carries `crippled` (snapshot flag, client: lights out, fires, venting) and a shown hull fraction (`hullShown`, default 0.15). `dark:true` is a crew that puts
// its own lights out: no damage is shown or done. If `by` names a
// group, the nearest living ship of it plays one heavy beam onto the target first (`run.crippleBeams`, cosmetic, no damage). The engine stages
// it, never the damage model, so it works on an invulnerable canon ship (which still loses no hull) and on a mortal one (which also becomes
// disabled and boardable, like a spawned derelict). An optional fatal hit destroys mortal ships through the normal ship blast.
// `underway:true` is a wound that does not stop her: the beam and the burns only. She keeps her helm, her guns and her hull. With `hullShown` a mortal
// ship's hull also falls to that share, never rises to it.
// `wreck:true` is a dead ship that still falls where the story sends her (`maneuver`): no shield, no armour, engines and turrets out, for good. All she
// had is counted as hull and shown at `hullShown`, so she takes as much to destroy as before, and no pause gives any of it back.
// Covered ward: node field `ward:{group,strain}`. Hostile mission fire that lands on an invulnerable ship that is crippled, or that is the active
// node's ward group (`wardCovered`, set by the mission step each tick so strain never carries in from an earlier node), is deflected as ever, but its
// damage is tallied on the ship (`wardStrain`) and, each tick, into `run.wardStrain[group]` (finite, additive, capped at MAX_STRAIN). The predicate
// `{wardStrained:group}` (or `{wardStrained:{group,fraction}}`, default 1) is true once the tally reaches that share of `strain`, so covering a
// canon ship can fail a node without the ship ever dying. Players' and NPCs' hits go through the one applyHit branch (combat-strike.mjs).
// A leaf module: regional.mjs reads the viewer's rows from here.
import {routePace} from './route-pace.mjs';
import {applyBattleDamage,crippledDamage} from './battle-damage.mjs';
export const MAX_STRAIN=1e6;
export const BEAM_SECONDS=3.5;
export const MAX_BEAMS=4;
export const DEFAULT_HULL_SHOWN=.15;
const DRIFT_KEEP=.25;// the share of its speed a ship keeps the moment it is crippled
const DRIFT_HALF_LIFE=14;// seconds for a crippled ship's drift to halve
const finite=value=>Number.isFinite(value)?value:0;
const readable=value=>typeof value==='string'&&value.length>0&&value.length<=64&&value===value.trim();
const keyOf=pilot=>pilot.legalId||pilot.id;

// Problem text for a `cripple` effect, or null. `groups` is the set of spawned group names in the definition.
export function crippleProblem(effect,groups){
  for(const key of Object.keys(effect))if(!['type','group','by','hullShown','fatal','underway','wreck','dark'].includes(key))return 'unknown cripple field '+key;
  if(!readable(effect.group)||!groups.has(effect.group))return 'cripple names an unknown group '+effect.group;
  if(effect.by!==undefined&&(!readable(effect.by)||!groups.has(effect.by)||effect.by===effect.group))return 'cripple by must name another spawned group';
  if(effect.hullShown!==undefined&&(!Number.isFinite(effect.hullShown)||effect.hullShown<=0||effect.hullShown>1))return 'cripple hullShown must be above 0 and at most 1';
  if(effect.dark!==undefined&&(effect.dark!==true||effect.by||effect.hullShown!==undefined||effect.fatal||effect.wreck))return 'dark stands alone: a ship that puts its own lights out is not hit';
  if(effect.fatal!==undefined&&(effect.fatal!==true||effect.hullShown!==undefined))return 'fatal cripple cannot set hullShown';
  if(effect.underway!==undefined&&(effect.underway!==true||effect.fatal))return 'cripple underway must be true and not fatal';
  if(effect.wreck!==undefined&&(effect.wreck!==true||effect.fatal||effect.underway))return 'cripple wreck must be true, and neither fatal nor underway';
  return null;
}
// Problem text for a node's `ward` field, or null.
export function wardProblem(ward,groups){
  if(!ward||typeof ward!=='object'||Array.isArray(ward))return 'ward must be an object';
  for(const key of Object.keys(ward))if(!['group','strain'].includes(key))return 'unknown ward field '+key;
  if(!readable(ward.group)||!groups.has(ward.group))return 'ward names an unknown group '+ward.group;
  if(!Number.isFinite(ward.strain)||ward.strain<=0||ward.strain>MAX_STRAIN)return 'ward strain must be above 0 and at most '+MAX_STRAIN;
  return null;
}
// Problem text for the `wardStrained` predicate value, or null.
export function wardPredicateProblem(test){
  if(typeof test==='string')return readable(test)?null:'invalid wardStrained predicate';
  if(!test||typeof test!=='object'||Object.keys(test).some(key=>!['group','fraction'].includes(key))||!readable(test.group))return 'invalid wardStrained predicate';
  if(test.fraction!==undefined&&(!Number.isFinite(test.fraction)||test.fraction<=0||test.fraction>1))return 'wardStrained fraction must be above 0 and at most 1';
  return null;
}

export const wardSpec=run=>run?.definitionSnapshot?.nodes?.[run.node]?.ward??null;
export function wardStrained(run,test){
  const group=typeof test==='string'?test:test?.group,share=typeof test==='string'?1:test?.fraction??1,spec=wardSpec(run);
  if(!spec||spec.group!==group)return false;
  return finite(run.wardStrain?.[group])>=spec.strain*share;
}
export const wardFraction=run=>{
  const spec=wardSpec(run);
  return spec?Math.max(0,Math.min(1,finite(run.wardStrain?.[spec.group])/spec.strain)):null;
};

// Marks one ship crippled: it holds fire and its targets from here on (the movement step keeps it so). A mortal ship also becomes a disabled,
// boardable derelict at the shown hull; an invulnerable one stays a live target that no hit can hurt.
export function crippleShip(ship,hullShown=DEFAULT_HULL_SHOWN){
  ship.crippled=true;ship.crippledHull=hullShown;
  applyBattleDamage(ship,crippledDamage(hullShown));// the shared burn marks and venting; cosmetic, so an invulnerable canon ship shows them too
  for(const axis of ['vx','vy','vz'])ship[axis]=finite(ship[axis])*DRIFT_KEEP;// drifts on its current vector, slowed
  Object.assign(ship,{aggressor:null,npcTarget:null,alertSeconds:0,missionHoldFire:true,status:'Crippled'});
  if(!ship.invulnerable&&!ship.disabled){
    Object.assign(ship,{disabled:true,boardable:!ship.scriptedHullFloor,boardingState:'disabled',hull:Math.max(1,Math.round(ship.maxHull*hullShown)),shield:0});
    if(ship.scriptedHullFloor){delete ship.missionRole;delete ship.missionAction;}
  }
}
function wreckShip(ship,hullShown){
  const all=ship.maxHull+(ship.maxArmor??0)+(ship.maxShield??0);
  for(const field of ['crippled','crippledHull','scriptedHullFloor'])delete ship[field];
  Object.assign(ship,{wreck:true,disabled:false,boardable:false,boardingState:'active',hull:all,maxHull:Math.round(all/hullShown),armor:0,maxArmor:0,shield:0,maxShield:0,partWear:{engines:1,turrets:1,launchers:1}});
  delete ship.partRest;delete ship.partsRecover;
  applyBattleDamage(ship,crippledDamage(DEFAULT_HULL_SHOWN));
}
// `dark`: the crew puts the lights out and stands down. The same look and silence, without the damage.
function goDark(ship){
  Object.assign(ship,{crippled:true,crippledHull:1,vx:0,vy:0,vz:0,speed:0,aggressor:null,npcTarget:null,alertSeconds:0,missionHoldFire:true,status:'Lights out · guns down'});
}
// The effect. `find(group)` returns a group's ships (mission-entities.mjs findMissionEntities, passed in so this module stays a leaf).
export function applyCripple(run,effect,receipt,find,destroy){
  const targets=find(effect.group).filter(ship=>!ship.destroyed&&ship.hull>0);
  const shown=effect.hullShown??DEFAULT_HULL_SHOWN;
  let source;
  if(effect.by&&targets.length){
    const target=targets[0];
    source=find(effect.by).filter(ship=>!ship.destroyed&&ship.hull>0&&!ship.crippled)
      .sort((a,b)=>Math.hypot(a.x-target.x,a.y-target.y,a.z-target.z)-Math.hypot(b.x-target.x,b.y-target.y,b.z-target.z))[0];
    if(source){
      const list=run.crippleBeams??=[];
      if(!list.some(beam=>beam.id===receipt))list.push({id:receipt,node:run.node,from:source.id,to:target.id,left:BEAM_SECONDS});
      while(list.length>MAX_BEAMS)list.shift();
    }
  }
  for(const ship of targets){
    if(effect.dark)goDark(ship);
    else if(effect.fatal&&!ship.invulnerable)destroy(ship,source?.id);
    else if(effect.wreck){if(!ship.invulnerable)wreckShip(ship,shown);}
    else if(effect.underway){
      applyBattleDamage(ship,crippledDamage(shown));
      if(effect.hullShown!==undefined&&!ship.invulnerable)ship.hull=Math.min(ship.hull,Math.max(1,Math.round(ship.maxHull*shown)));
    }
    else crippleShip(ship,shown);
  }
}
// One tick of the run's cosmetic beams.
export function stepCrippleBeams(run,dt){
  if(!run.crippleBeams?.length)return;
  for(const beam of run.crippleBeams)beam.left=finite(beam.left)-dt;
  run.crippleBeams=run.crippleBeams.filter(beam=>beam.left>0);
  if(!run.crippleBeams.length)delete run.crippleBeams;
}
// Normal cripples coast freely. A scripted impact keeps its line even if a
// physics contact deflected the hull or a saved pass already drifted wide.
export function driftCrippled(ship,dt,collisionTarget){
  if(collisionTarget){
    const dx=collisionTarget.x-ship.x,dy=collisionTarget.y-ship.y,dz=collisionTarget.z-ship.z;
    const distance=Math.hypot(dx,dy,dz);
    if(distance>0&&dt>0){
      const speed=Math.hypot(finite(ship.vx),finite(ship.vy),finite(ship.vz));
      // A stalled pass closes within the remaining drift budget, never
      // accelerating beyond the route's post-cripple speed to catch up.
      const recovery=Math.min(distance/DRIFT_HALF_LIFE,routePace(ship.missionRoute,[ship])*DRIFT_KEEP);
      const rate=Math.min(distance/dt,Math.max(speed,recovery))/distance;
      ship.vx=dx*rate;ship.vy=dy*rate;ship.vz=dz*rate;
    }
  }
  const keep=Math.pow(.5,dt/DRIFT_HALF_LIFE);
  for(const axis of ['vx','vy','vz']){ship[axis]=finite(ship[axis])*keep;}
  ship.x+=ship.vx*dt;ship.y+=ship.vy*dt;ship.z+=ship.vz*dt;
  ship.speed=Math.hypot(ship.vx,ship.vy,ship.vz);
  Object.assign(ship,{aggressor:null,npcTarget:null,alertSeconds:0,missionHoldFire:true,status:'Crippled · drifting'});
}

// The one tally, called from applyHit's immune branch. Only fire from a hostile mission ship counts: the pilot's own stray shots, the wing's and
// every non-mission hit never strain a ward. `damage` is the hit's damage at range before any layer (the shield would have taken it).
export function noteWardHit(target,source,damage){
  if(!target.invulnerable||!(target.crippled||target.wardCovered)||!(damage>0))return;
  const shooter=source?.attacker??source?.world?.traffic?.find(craft=>craft.id===source.attackerId);
  if(!shooter||shooter.missionEntity!==true||shooter.missionHostile!==true)return;
  target.wardStrain=Math.min(MAX_STRAIN,finite(target.wardStrain)+damage);
}
// Copies the ships' tallies into the run (called with the run's groups each tick). Additive: a tally never falls.
export function syncWardStrain(run,group,ships){
  const sum=ships.reduce((total,ship)=>total+finite(ship.wardStrain),0);
  if(!(sum>0)&&run.wardStrain?.[group]===undefined)return;
  run.wardStrain??={};
  run.wardStrain[group]=Math.min(MAX_STRAIN,Math.max(finite(run.wardStrain[group]),sum));
}

// The viewer's rows, spread into their snapshot: `ward` (the covered ward's strain bar) and `crippleBeams` (the one heavy beam, from and to points).
export function crippleView(region,world,pilot){
  const graph=region.missionGraph;
  if(!graph)return null;
  const key=keyOf(pilot),out={};
  for(const run of graph.runs??[]){
    if(run.stage!=='active'||!run.members?.some(member=>member.id===key))continue;
    const spec=wardSpec(run),record=spec&&run.groups?.[spec.group];
    if(spec&&!out.ward&&record?.systemId===world.systemId){
      const ship=world.traffic.find(craft=>record.ids.includes(craft.id)&&!craft.destroyed);
      out.ward={group:spec.group,name:ship?.name??spec.group,strain:Math.round(wardFraction(run)*100)/100};
    }
    for(const beam of run.crippleBeams??[]){
      if(beam.node!==run.node)continue;
      const from=world.traffic.find(craft=>craft.id===beam.from),to=world.traffic.find(craft=>craft.id===beam.to);
      if(!from||!to)continue;
      (out.crippleBeams??=[]).push({id:beam.id,from:[Math.round(finite(from.x)),Math.round(finite(from.y)),Math.round(finite(from.z))],
        to:[Math.round(finite(to.x)),Math.round(finite(to.y)),Math.round(finite(to.z))],progress:Math.round((1-finite(beam.left)/BEAM_SECONDS)*100)/100});
    }
  }
  return Object.keys(out).length?out:null;
}

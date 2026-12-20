// Per-tick combat probe for the balance harness. It only READS the sim (ship health, world.shots, world.impacts, pilot.damageLog); it
// never changes anything. One probe watches one pilot for a whole run (a duel, or a mission across systems and nodes).
//   const probe=createProbe(pilot); each tick: probe.sample(region,t); at the end: probe.summary()
// Attribution is approximate and says so: damage dealt is the health lost by hostiles in a tick, credited to the weapons that scored a
// hit that tick (impacts, or a pilot beam with an impact); damage taken comes from the pilot's own damage log (attacker ship + weapon).
import {locate} from '../../../packages/sim/regional.mjs';
import {bump} from './stats.mjs';
import {resolvePilotLoadout} from '../../../packages/sim/flight-content.mjs';
import {createCombatTelemetry} from '../../../packages/sim/combat-telemetry.mjs';
import {aggregateCombat} from './combat-log.mjs';

const health=ship=>(ship.hull??0)+(ship.armor??0)+(ship.shield??0);
const maxHealth=ship=>(ship.maxHull??0)+(ship.maxArmor??0)+(ship.maxShield??0);
const alive=ship=>!!ship&&!ship.destroyed&&ship.hull>0;
const CONTACT=3000;
// Time-weighted mean range to the target over the telemetry fights (movement.meanRange per fight), or null.
const meanRange=lines=>{let sum=0,weight=0;for(const line of lines){const r=line.movement?.meanRange;if(Number.isFinite(r)&&line.seconds>0){sum+=r*line.seconds;weight+=line.seconds;}}return weight?sum/weight:null;};
const isWard=ship=>!!ship.missionEntity&&!ship.missionHostile&&!!ship.missionRoute&&!ship.missionRetiring&&!ship.missionAttackGroup&&ship.missionRole!=='avoid';
const isHostile=ship=>!!ship.missionHostile||!!ship.aggressor;

export function createProbe(pilot){
  const tracked=new Map();// id -> {kind,hullId,last,max,deadAt}
  const seenShots=new Set(),seenImpacts=new Set(),logSeen=new Map();
  const s={ticks:0,t:0,minHull:1,minTotal:1,firstContact:null,lastKill:null,kills:[],
    fired:{},hit:{},beamTicks:{},beamHitTicks:{},dealtByWeapon:{},dealtByEnemy:{},takenByWeapon:{},takenByEnemy:{},dealtTotal:0,takenTotal:0,takenUnknown:0,
    wardHullLost:0,wardLostEnemy:0,wardLostFriendly:0,wardsDestroyed:0,friendlyHits:0,hostilesSeen:0,ammoStart:null,ammoEnd:null,startHealth:null,lastTaken:0};
  // pilot.ammo is the magazine of the secondary mount (a number, not a per-type map) and pilot.mountAmmo the other mounts' magazines by mount id.
  // Ammo is recorded per weapon id: the secondary's own weapon (the seeker carries 6 rounds), and each extra mount by its weapon.
  const startAmmo=()=>{
    const ammo={},fit=resolvePilotLoadout(pilot);
    for(const weapon of [...(fit?.weaponGroups?.primary??[]),...(fit?.weaponGroups?.secondary??[])]){
      if(!weapon.ammo)continue;
      const count=weapon.mountId===fit.secondary?.mountId?pilot.ammo??0:pilot.mountAmmo?.[weapon.mountId]??0;
      ammo[weapon.id]=(ammo[weapon.id]??0)+count;
    }
    return {ammo,mount:{}};
  };
  s.ammoStart=startAmmo();
  function track(ship){
    let entry=tracked.get(ship.id);
    if(!entry){
      const kind=isWard(ship)?'ward':isHostile(ship)?'hostile':null;
      if(!kind)return null;
      entry={kind,hullId:ship.hullId??ship.hull_id??'?',last:health(ship),max:maxHealth(ship)||health(ship),dead:false};
      tracked.set(ship.id,entry);
      if(kind==='hostile')s.hostilesSeen++;
    }
    return entry;
  }
  const telemetry=createCombatTelemetry({only:pilot.id});
  function sample(region,t,dt=1/30){
    const world=locate(region,pilot.id);
    if(!world)return;
    telemetry.sample(region,dt);
    s.ticks++;s.t=t;
    if(s.startHealth===null)s.startHealth=health(pilot);
    // pilot health
    if(pilot.maxHull>0)s.minHull=Math.min(s.minHull,Math.max(0,pilot.hull)/pilot.maxHull);
    const total=maxHealth(pilot)>0?Math.max(0,health(pilot))/maxHealth(pilot):1;s.minTotal=Math.min(s.minTotal,total);
    // damage taken, from the damage log (each entry keeps growing while its source keeps hitting)
    let taken=0;
    for(const entry of pilot.damageLog??[]){
      const key=entry.tick+'|'+entry.attackerId+'|'+entry.weapon+'|'+entry.kind,sum=entry.shield+entry.armor+entry.hull,before=logSeen.get(key)??0;
      if(sum>before+1e-9){
        const delta=sum-before;logSeen.set(key,sum);taken+=delta;
        bump(s.takenByWeapon,entry.weapon||entry.kind,delta);bump(s.takenByEnemy,entry.ship||entry.attacker||entry.kind,delta);
      }
    }
    s.takenTotal+=taken;
    // impacts and shots
    const impactsHere=[];
    for(const impact of world.impacts??[]){if(seenImpacts.has(impact.id))continue;seenImpacts.add(impact.id);impactsHere.push(impact);}
    const mine=impactsHere.filter(impact=>impact.ownerId===pilot.id);
    for(const shot of world.shots??[]){
      if(shot.ownerId!==pilot.id)continue;
      if(shot.primitive==='beam'){bump(s.beamTicks,shot.weaponId);if(shot.impact)bump(s.beamHitTicks,shot.weaponId);}
      else if(!seenShots.has(shot.id)){seenShots.add(shot.id);bump(s.fired,shot.weaponId);}
    }
    const beamHitters=(world.shots??[]).filter(shot=>shot.ownerId===pilot.id&&shot.primitive==='beam'&&shot.impact).map(shot=>shot.weaponId);
    // ships
    const ships=[...(world.traffic??[]),...(world.targets??[]),...(world.ambientTraffic??[])];
    let nearest=Infinity;
    for(const ship of ships){
      const entry=track(ship);
      if(!entry)continue;
      const now=health(ship),drop=entry.last-now;entry.last=now;
      if(entry.kind==='hostile'){
        if(alive(ship))nearest=Math.min(nearest,Math.hypot(ship.x-pilot.x,ship.y-pilot.y,ship.z-pilot.z));
        if(drop>1e-9){
          s.dealtTotal+=drop;bump(s.dealtByEnemy,entry.hullId,drop);
          const mineHere=mine.filter(impact=>impact.targetId===ship.id),weaponsHit=[...mineHere.map(impact=>impact.weaponId??'other'),...beamHitters];
          const share=weaponsHit.length?weaponsHit:['unattributed'];
          for(const id of share)bump(s.dealtByWeapon,id,drop/share.length);
        }
        for(const impact of mine)if(impact.targetId===ship.id)bump(s.hit,impact.weaponId);
        if(!entry.dead&&!alive(ship)){
          entry.dead=true;s.lastKill=t;
          s.kills.push({hullId:entry.hullId,t,sinceContact:s.firstContact===null?null:t-s.firstContact});
        }
      }else{
        if(drop>1e-9){
          s.wardHullLost+=drop/entry.max;
          const ownHits=mine.filter(impact=>impact.targetId===ship.id).length,allHits=impactsHere.filter(impact=>impact.targetId===ship.id).length;
          const friendly=allHits?drop*ownHits/allHits:0;
          s.wardLostFriendly+=friendly/entry.max;s.wardLostEnemy+=(drop-friendly)/entry.max;
        }
        for(const impact of mine)if(impact.targetId===ship.id)s.friendlyHits++;
        if(!entry.dead&&!alive(ship)){entry.dead=true;s.wardsDestroyed++;}
      }
    }
    if(s.firstContact===null&&nearest<=CONTACT)s.firstContact=t;
  }
  function summary(){
    s.ammoEnd=startAmmo();
    const fired={...s.fired};for(const [id,n] of Object.entries(s.beamTicks))fired[id]=(fired[id]??0)+n;
    const hit={...s.hit};
    for(const [id,n] of Object.entries(s.beamHitTicks))hit[id]=(hit[id]??0)+n;
    // A projectile impact is one hit; cap by shots fired (a missile can register more than one impact record).
    const hitByWeapon={};for(const id of Object.keys(fired))hitByWeapon[id]=Math.min(hit[id]??0,fired[id]);
    const totalFired=Object.values(fired).reduce((a,b)=>a+b,0),totalHit=Object.values(hitByWeapon).reduce((a,b)=>a+b,0);
    // Ammo: each ammo type start/end; "spent" counts the carried ammo used.
    const spent={},carried={},dry=[];
    const types=new Set([...Object.keys(s.ammoStart.ammo),...Object.keys(s.ammoStart.mount)]);
    for(const type of types){
      const a=(s.ammoStart.ammo[type]??0)+(s.ammoStart.mount[type]??0),b=(s.ammoEnd.ammo[type]??0)+(s.ammoEnd.mount[type]??0);
      if(a>0){carried[type]=a;spent[type]=Math.max(0,a-b);if(b<=0)dry.push(type);}
    }
    return {
      seconds:s.t,minHull:s.minHull,minTotal:s.minTotal,nearDeath:s.minHull<.2,
      firstContact:s.firstContact,fightSeconds:s.firstContact!==null&&s.lastKill!==null?s.lastKill-s.firstContact:null,
      kills:s.kills,hostilesSeen:s.hostilesSeen,killed:s.kills.length,
      ttkMean:s.kills.length&&s.kills.every(kill=>kill.sinceContact!==null)?s.kills.reduce((a,k)=>a+k.sinceContact,0)/s.kills.length:null,
      dealtTotal:s.dealtTotal,takenTotal:s.takenTotal,dealtByWeapon:s.dealtByWeapon,dealtByEnemy:s.dealtByEnemy,takenByWeapon:s.takenByWeapon,takenByEnemy:s.takenByEnemy,
      fired,hitByWeapon,shotsFired:totalFired,shotsHit:totalHit,hitRate:totalFired?totalHit/totalFired:null,
      ammoCarried:carried,ammoSpent:spent,ammoDry:dry,
      // pooled combat telemetry of the pilot (per-weapon shots/hits, lock attempts and completions, missile outcomes); see packages/sim/combat-telemetry.mjs
      // fights/seconds/kills/lines (2026-12-12, additive): the telemetry's own fight clock (first shot or hit to last), as the log measures a fight.
      combat:(()=>{const lines=telemetry.finish(),pooled=aggregateCombat(lines);return {weapons:pooled.weapons,locks:pooled.locks,missiles:pooled.missiles,lockSeconds:pooled.locks.seconds??null,
        fights:pooled.fights,seconds:pooled.seconds,kills:pooled.kills,movement:pooled.movement,meanRange:meanRange(lines)};})(),
      wardHullLost:s.wardHullLost,wardLostEnemy:s.wardLostEnemy,wardLostFriendly:s.wardLostFriendly,wardsDestroyed:s.wardsDestroyed,friendlyHits:s.friendlyHits
    };
  }
  return {sample,summary,raw:s};
}

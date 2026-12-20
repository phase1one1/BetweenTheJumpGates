import {fleetFits} from './faction-fleet.mjs';
import {measuredPilots} from './pilot-observer.mjs';

// Death report: a short ring of the damage a pilot's ship has taken, kept so the
// client can say what ended the flight. Hits are recorded where damage is applied
// (applyHit) and read only when the pilot is disabled or destroyed.
export const DAMAGE_LOG_MAX=8;
export const DAMAGE_LOG_TICKS=300;     // 10 s at 30 Hz
export const DAMAGE_MERGE_TICKS=15;    // a sustained beam or burst from one source is a single entry
export const DAMAGE_SUMMARY_TICKS=150; // "last 5 s" totals
export const DAMAGE_REPORT_ENTRIES=5;
const DISABLE_FRACTION=.20;            // mirrors DISABLE_HULL_FRACTION in boarding.mjs

export const damageSourceKinds=Object.freeze(['weapon','missile','beam','blast','collision','hazard','other']);

export function weaponSourceKind(weapon){
  if(weapon?.primitive==='beam' || weapon?.sustained)return 'beam';
  if(weapon?.primitive==='guided_projectile')return 'missile';
  return 'weapon';
}

function findShip(world,id){
  if(id===undefined || id===null)return null;
  const pilot=world.pilots?.get(id);
  if(pilot)return pilot;
  for(const list of [world.targets,world.traffic,world.ambientTraffic]){
    if(!list)continue;
    for(const ship of list)if(ship.id===id)return ship;
  }
  return null;
}

// source: {world,kind,attackerId?,attacker?,weaponName?}. attacker is a ship-like object when the caller holds it.
export function recordPilotDamage(pilot,source,before,weapon){
  const world=source.world;
  if(!world || !pilot.account)return;
  const shield=before[0]-pilot.shield,armor=before[1]-pilot.armor,hull=before[2]-pilot.hull;
  if(!(shield>1e-9 || armor>1e-9 || hull>1e-9))return;
  const kind=source.kind ?? (weapon ? weaponSourceKind(weapon) : 'other');
  const ship=source.attacker ?? findShip(world,source.attackerId);
  const attackerId=ship?.id ?? source.attackerId ?? null;
  measuredPilots?.get(pilot)?.damage(ship,attackerId,shield+armor+hull);
  const attacker=ship?.name ?? source.attackerName ?? '';
  const type=ship?.hullId ? (fleetFits[ship.hullId]?.name ?? '') : (source.attackerType ?? '');
  const name=source.weaponName ?? weapon?.name ?? '';
  const tick=world.tick;
  const log=pilot.damageLog ??= [];
  while(log.length && tick-log[0].last>DAMAGE_LOG_TICKS)log.shift();
  const outcome=pilot.hull<=0 ? 'destroyed' : before[2]>pilot.maxHull*DISABLE_FRACTION && pilot.hull<=pilot.maxHull*DISABLE_FRACTION+1e-8 ? 'disabled' : '';
  const last=log[log.length-1];
  if(last && last.kind===kind && last.attackerId===attackerId && last.weapon===name && tick-last.last<=DAMAGE_MERGE_TICKS){
    last.shield+=shield;last.armor+=armor;last.hull+=hull;last.last=tick;last.count++;
    if(outcome==='destroyed' || (outcome && !last.outcome))last.outcome=outcome;
    return;
  }
  if(log.length>=DAMAGE_LOG_MAX)log.shift();
  log.push({tick,last:tick,kind,attackerId,attacker,ship:type,weapon:name,shield,armor,hull,count:1,outcome});
}

export function clearDamageLog(pilot){
  if(pilot.damageLog)pilot.damageLog.length=0;
}

const round=n=>Math.round(n*10)/10;
// The client payload: newest first, a few entries, plus 5 s totals. Null when nothing was recorded.
export function deathReportView(pilot){
  const log=pilot.damageLog;
  if(!log?.length)return null;
  const newest=log[log.length-1].last;
  const attackers=new Set();
  let recent=0;
  for(const entry of log){
    if(newest-entry.last>DAMAGE_SUMMARY_TICKS)continue;
    recent+=entry.shield+entry.armor+entry.hull;
    attackers.add(entry.attackerId ?? (entry.attacker || entry.kind));
  }
  const hits=[];
  for(let i=log.length-1;i>=0 && hits.length<DAMAGE_REPORT_ENTRIES;i--){
    const e=log[i];
    hits.push({kind:e.kind,attacker:e.attacker,ship:e.ship,weapon:e.weapon,shield:round(e.shield),armor:round(e.armor),
      hull:round(e.hull),count:e.count,outcome:e.outcome,ago:round((newest-e.last)/30)});
  }
  return {hits,recentTotal:round(recent),recentSeconds:DAMAGE_SUMMARY_TICKS/30,attackers:attackers.size};
}

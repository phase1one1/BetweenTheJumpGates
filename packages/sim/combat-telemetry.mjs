// Per-fight combat telemetry (balance kit 2026-11-28). A pure observer: it only READS worlds (shots, impacts, damage log, mount controls,
// ship health) and never changes anything. The owner's playtest log (apps/server/playtest-log.mjs) and the balance probe both use it.
//   const telemetry=createCombatTelemetry(); each tick: telemetry.sample(region,dt); fights come out of telemetry.take() (finished fights)
//   and telemetry.finish() (also closes fights still open).
// A fight opens on the first shot fired, damage dealt or damage taken by a flying pilot and closes after IDLE_SECONDS without any of them,
// when the pilot is destroyed, or when it docks. Each fight record carries no player names or ids:
//   {kind:'combat', ship, hull, fit:{primary,secondary:[]}, seconds, kills, died, cause,
//    weapons:{id:{fired,hit,damage,unit}}   unit is 'shot' for projectiles and missiles and 'tick' for beams (one count per sim tick held)
//    locks:{attempts,completions}, missiles:{fired,hit,expired,lost}   lost = shot down (point defence) or self-destroyed
//    taken:{total,byWeapon,bySource}, reactor:{engines,defenses,weapons} (mean allocation), healthStart, healthEnd, friendlyHits,
//    mission:{id,node,version}|null (the pilot's active run when the fight opened), chapter, rank, attempt (times the run entered that node),
//    enemies:[{hull,tier,faction,count,killed,onYou}] (onYou: percent of their living time spent after this pilot, within 2 s of a shot or hit, null if never sampled; at most MAX_ENEMY_GROUPS; any ship of everyShip(world): traffic, raiders and frontier encounters, fleet battle ships, dark contacts),
//    came:[[seconds,ships,range,right,up],…] on each enemy group says where and when it came in (fight-company.mjs),
//    noShipHit:true when shots hit but no known ship lost health and nothing was taken (usually ore), allies:{count,groups:[{hull,faction,count,lost,came}]}, others:{count} (most other pilots in flight in the system at once), ward:{hull,healthStart,healthEnd,lost}|null,
//    movement:{meanSpeed,meanRange,minRange,overdriveSeconds,driftSeconds,strafeSeconds,powerChanges} (speed and range sampled at 2 Hz;
//    range is to the pilot's selected target, else the nearest engaged hostile; null when there was none), healthMin (lowest fraction), shieldDownSeconds}
// With `detail` each record also carries `hands` and `spared` (playtest-signals.mjs); with `seats` it carries the pilot's `seat` (1 to 4).
// Telemetry state is per pilot, lives only in this object (never in a snapshot or save) and a pilot's entry is dropped when the pilot leaves.
import {worldsOf} from './hyperspace.mjs';
import {resolvePilotLoadoutSafe as resolvePilotLoadout} from './flight-content.mjs';
import {mountControl} from './mount-controls.mjs';
import {secondaryManual} from './secondary-select.mjs';
import {missionPilotKey,findMissionEntities} from './mission-entities.mjs';
import {isEscortWard} from './escort-ward.mjs';
import {everyShip} from './flight-traffic.mjs';
import {BEAM_SPARK_TICKS} from './combat-strike.mjs';
import {noteCompany,arrivals,friends} from './fight-company.mjs';
import {createFightDetail,stepHands,stepSpared,fightDetailLine} from './playtest-signals.mjs';

export const IDLE_SECONDS=10;
export const MAX_ENEMY_GROUPS=12,MAX_ENEMY_TRACKED=64,MOVEMENT_STEP=.5,ENGAGE_RANGE=3000,LEAVE_GRACE_SECONDS=10,MAX_WARD_MISSES=10;
const finite=value=>Number.isFinite(value)?value:0;
const health=ship=>(ship.hull??0)+(ship.armor??0)+(ship.shield??0);
const maxHealth=ship=>(ship.maxHull??0)+(ship.maxArmor??0)+(ship.maxShield??0);
const bump=(table,key,amount=1)=>{table[key]=(table[key]??0)+amount;};
const round=(value,places=2)=>{const f=10**places;return Math.round(value*f)/f;};
const deadShip=ship=>ship.destroyed||ship.hull<=0;

function blank(pilot,fit,start){
  return {start,last:start,seconds:0,weapons:{},locks:{attempts:0,completions:0},missiles:{fired:0,hit:0,expired:0,lost:0},takenTotal:0,byWeapon:{},bySource:{},kills:0,friendlyHits:0,
    reactorSum:{engines:0,defenses:0,weapons:0},reactorTicks:0,healthStart:health(pilot),fit,
    enemies:new Map(),bystanders:new Set(),company:new Map(),allies:0,others:0,ward:null,wardMisses:0,mission:null,run:null,
    move:{speedSum:0,rangeSum:0,samples:0,rangeSamples:0,minRange:null,overdrive:0,drift:0,strafe:0,powerChanges:0,power:pilot.power,nextAt:start,healthMin:1,shieldDown:0}};
}
function fitOf(pilot){
  try{
    const fit=resolvePilotLoadout(pilot);
    return fit?{primary:fit.primary?.id??null,secondary:secondaryManual(fit).map(weapon=>weapon.id),pointDefense:(fit.weaponGroups?.secondary??[]).filter(weapon=>weapon.pointDefense).map(weapon=>weapon.id),resolved:fit}:{primary:null,secondary:[],pointDefense:[],resolved:null};
  }catch{return {primary:null,secondary:[],pointDefense:[],resolved:null};}
}

function extras(fight){
  const groups=new Map();
  for(const [id,e] of fight.enemies){
    const key=e.hull+'|'+e.tier+'|'+e.faction,row=groups.get(key)??{hull:e.hull,tier:e.tier,faction:e.faction,count:0,killed:0,onYou:0,seen:0,ids:[]};
    row.onYou+=e.onYou??0;row.seen+=e.seen??0;row.count++;row.ids.push(id);if(deadShip(e.ref))row.killed++;groups.set(key,row);
  }
  const all=[...groups.values()].sort((a,b)=>b.count-a.count),enemies=all.slice(0,MAX_ENEMY_GROUPS).map(({seen,ids,...row})=>({...row,onYou:seen?Math.round(100*row.onYou/seen):null,...arrivals(fight.company,ids)}));
  const omitted=all.slice(MAX_ENEMY_GROUPS).reduce((sum,row)=>sum+row.count,0);
  const m=fight.move,ward=fight.ward;
  return {mission:fight.mission?{id:fight.mission.id,node:fight.mission.node,version:fight.mission.version}:null,
    ...(fight.mission&&{chapter:fight.mission.chapter,rank:fight.mission.rank,nodeVisits:fight.mission.nodeVisits,attempt:fight.mission.attempt}),
    enemies,...(omitted&&{enemiesOmitted:omitted}),bystanders:{count:Math.min(fight.bystanders.size,MAX_ENEMY_TRACKED)},allies:{count:fight.allies,groups:friends(fight.company)},others:{count:fight.others},
    ward:ward?{hull:ward.hull,healthStart:round(ward.start,0),healthEnd:round(health(ward.ref),0),lost:deadShip(ward.ref)}:null,
    movement:{meanSpeed:m.samples?round(m.speedSum/m.samples,1):0,meanRange:m.rangeSamples?round(m.rangeSum/m.rangeSamples,0):null,minRange:m.minRange===null?null:round(m.minRange,0),
      overdriveSeconds:round(Math.min(m.overdrive,fight.seconds),1),driftSeconds:round(Math.min(m.drift,fight.seconds),1),strafeSeconds:round(Math.min(m.strafe,fight.seconds),1),powerChanges:Math.min(m.powerChanges,999)},
    healthMin:round(Math.max(0,Math.min(m.healthMin,1)),3),shieldDownSeconds:round(Math.min(m.shieldDown,fight.seconds),1)};
}
// The pilot's active mission run. Compact conversation scenes are skipped (the engine's own test, mission-system.mjs autoJoinable: run.conversation or
// kind 'compact'). When several runs match, the one whose groups hold an engaged ship wins.
const isConversation=run=>!!run.conversation||run.definitionSnapshot?.kind==='compact';
function missionOf(region,pilot,engaged=[]){
  const key=missionPilotKey(pilot),all=region.missionGraph?.runs??[];
  const candidates=all.filter(r=>r.stage==='active'&&!r.paused&&!isConversation(r)&&r.members?.some(member=>member.id===key));
  const run=candidates.length>1?(candidates.find(r=>Object.values(r.groups??{}).some(g=>engaged.some(ship=>g.ids?.includes(ship.id))))??candidates[0]):candidates[0];
  if(!run)return null;
  // attempt: this pilot's earlier failed or abandoned runs of the same mission, plus one (the graph keeps ended runs until mission-compaction.mjs drops them, so it is a floor).
  const earlier=all.filter(r=>r!==run&&r.definitionId===run.definitionId&&r.stage!=='active'&&r.stage!=='success'&&r.members?.some(member=>member.id===key)).length;
  return {run,id:run.definitionId??null,node:run.node??null,version:finite(run.definitionVersion??0),chapter:Math.max(0,Math.min(9,finite((region.missionGraph?.year??0)-2257))),
    rank:finite(run.members.find(member=>member.id===key)?.rank??0),nodeVisits:Math.max(1,(run.history??[]).filter(h=>h.node===run.node).length),attempt:Math.min(99,earlier+1)};
}
// A node's ward group: its strain `ward` spec, else the group of an `escort` objective anywhere in its objective tree.
function wardGroupOf(node){
  if(node?.ward?.group)return node.ward.group;
  const walk=(item,depth)=>{
    if(!item||typeof item!=='object'||depth>6)return null;
    if(item.type==='escort'&&item.group)return item.group;
    for(const value of Object.values(item)){const found=Array.isArray(value)?value.map(v=>walk(v,depth+1)).find(Boolean):(value&&typeof value==='object'?walk(value,depth+1):null);if(found)return found;}
    return null;
  };
  return walk(node?.objective,0);
}
// The ship a fight's range is measured to: the selected target, else the nearest live enemy.
function rangeTarget(pilot,fight){
  const input=pilot.input??{},dist=ship=>Math.hypot(ship.x-pilot.x,ship.y-pilot.y,(ship.z??0)-(pilot.z??0));
  const selected=typeof input.pdTarget==='string'&&input.pdTarget.startsWith('traffic:')?fight.enemies.get(input.pdTarget.slice(8))?.ref:null;
  if(selected&&!deadShip(selected)&&Number.isFinite(dist(selected)))return {ship:selected,range:dist(selected)};
  let ship=null,range=null;
  for(const [,e] of fight.enemies){if(deadShip(e.ref))continue;const d=dist(e.ref);if(Number.isFinite(d)&&(range===null||d<range)){range=d;ship=e.ref;}}
  return {ship,range};
}
const AFTER_SECONDS=2;
const isAlly=ship=>!!ship.missionEntity&&!ship.missionHostile&&!isEscortWard(ship);
// Called every tick for a pilot in a fight: only cheap reads; speed, range, allies and the ward are sampled every MOVEMENT_STEP seconds.
function trackMovement(region,world,pilot,fight,clock,dt){
  const m=fight.move,input=pilot.input??{};
  if(pilot.overdrive===true)m.overdrive+=dt;
  if(input.drift===true)m.drift+=dt;
  if(Math.abs(input.strafe??0)>.2||Math.abs(input.lift??0)>.2)m.strafe+=dt;
  if(pilot.power!==m.power){m.powerChanges++;m.power=pilot.power;}
  const max=maxHealth(pilot);
  if(max>0)m.healthMin=Math.min(m.healthMin,health(pilot)/max);
  if((pilot.maxShield??0)>0&&(pilot.shield??0)<=0)m.shieldDown+=dt;
  if(fight.detail)stepHands(fight.detail,pilot,clock,()=>rangeTarget(pilot,fight));
  if(clock<m.nextAt)return;
  m.nextAt=clock+MOVEMENT_STEP;
  m.speedSum+=finite(pilot.speed);m.samples++;
  const {range}=rangeTarget(pilot,fight);
  if(Number.isFinite(range)){m.rangeSum+=range;m.rangeSamples++;m.minRange=m.minRange===null?range:Math.min(m.minRange,range);}
  noteCompany(fight.company,pilot,everyShip(world),clock-fight.start,isAlly);
  let allies=0;
  for(const ship of world.traffic??[])if(isAlly(ship)&&!ship.destroyed&&ship.hull>0)allies++;
  fight.allies=Math.max(fight.allies,Math.min(allies,999));
  let others=0;
  for(const other of world.pilots?.values?.()??[])if(other!==pilot&&other.account&&!other.docked&&other.hull>0)others++;
  fight.others=Math.max(fight.others,Math.min(others,999));
  // The quiet seconds that close a fight say nothing about whom the enemies were after.
  if(clock-fight.last<=AFTER_SECONDS)for(const [,e] of fight.enemies)if(!deadShip(e.ref)&&!e.ref.disabled){e.seen=(e.seen??0)+1;if((e.ref.npcTarget??e.ref.aggressor)===pilot.id)e.onYou=(e.onYou??0)+1;}
  const run=fight.run;
  if(run&&run.stage==='active'&&run.node===fight.mission.node){
    const group=wardGroupOf(run.definitionSnapshot?.nodes?.[run.node]);
    if(group){
      if(!fight.ward&&fight.wardMisses<MAX_WARD_MISSES){
        let ref=null;
        try{ref=findMissionEntities(region,run,group).find(isEscortWard);}catch{ref=null;}// a missing system counts as a miss
        if(ref)fight.ward={ref,hull:String(ref.hullId??'unknown').slice(0,48),start:health(ref)};else fight.wardMisses++;
      }
    }
  }
}

export function createCombatTelemetry({idleSeconds=IDLE_SECONDS,only=null,onError=null,detail=false,seats=null}={}){
  const per=new Map(),done=[];
  // Player pilots seen this session: a player who damaged someone is logged as 'pilot', never by callsign.
  const players=new Set();
  const notePlayer=(...keys)=>{for(const key of keys)if(key!=null){players.delete(key);players.add(key);if(players.size>256)players.delete(players.values().next().value);}};
  let clock=0;
  function state(pilot){
    let entry=per.get(pilot.id);
    if(!entry){entry={fight:null,shots:new Set(),impacts:new Set(),logSeen:new Map(),missiles:new Map(),shipHealth:new Map(),lockSeen:new Map(),dead:false};per.set(pilot.id,entry);}
    return entry;
  }
  function close(entry,pilot,{died=false}={}){
    const fight=entry.fight;if(!fight)return;
    entry.fight=null;
    const weapons={};
    for(const [id,row] of Object.entries(fight.weapons))weapons[id]={fired:row.fired,hit:Math.min(row.hit,row.fired),damage:round(row.damage,1),unit:row.unit};
    const top=Object.entries(fight.byWeapon).sort((a,b)=>b[1]-a[1])[0];
    const reactor=fight.reactorTicks?Object.fromEntries(Object.entries(fight.reactorSum).map(([key,value])=>[key,round(value/fight.reactorTicks,3)])):null;
    done.push({kind:'combat',ship:pilot.loadoutId??null,hull:pilot.hullId??null,fit:{primary:fight.fit.primary,secondary:fight.fit.secondary},seconds:round(fight.last-fight.start,1),
      kills:fight.kills,died,cause:died?(top?top[0]:'unknown'):null,weapons,locks:{...fight.locks},missiles:{...fight.missiles},
      taken:{total:round(fight.takenTotal,1),byWeapon:Object.fromEntries(Object.entries(fight.byWeapon).map(([k,v])=>[k,round(v,1)])),bySource:Object.fromEntries(Object.entries(fight.bySource).map(([k,v])=>[k,round(v,1)]))},
      reactor,healthStart:round(fight.healthStart,0),healthEnd:round(health(pilot),0),friendlyHits:fight.friendlyHits,...extras(fight,pilot),...(fight.seat!=null&&{seat:fight.seat,seatBy:'session'}),...(fight.detail&&fightDetailLine(fight.detail,fight.last-fight.start))});
    const row=done[done.length-1];
    if(row.enemies.length===0&&row.bystanders.count===0&&row.kills===0&&row.taken.total===0&&Object.values(weapons).some(w=>w.hit>0)&&!Object.values(weapons).some(w=>w.damage>0))row.noShipHit=true;
  }
  function watch(region,world,pilot,dt){
    const entry=state(pilot);entry.seen=clock;
    const flying=!pilot.docked&&!pilot.jump;
    const dead=pilot.hull<=0||pilot.trainingRecoverySeconds>0;
    if(dead&&!entry.dead){entry.dead=true;if(entry.fight){entry.fight.last=clock;close(entry,pilot,{died:true});}}
    if(!dead)entry.dead=false;
    if(!flying){if(entry.fight)close(entry,pilot);return;}
    // Resolving the loadout is the costly part; it runs on the owner's host every tick, so it is cached for 2 s per pilot and loadout.
    if(!entry.info||entry.infoLoadout!==pilot.loadoutId||clock-entry.infoAt>2){entry.info=fitOf(pilot);entry.infoLoadout=pilot.loadoutId;entry.infoAt=clock;}
    const info=entry.info;
    let active=false;
    // damage taken, from the damage log (an entry keeps growing while its source keeps hitting)
    const taken={total:0,byWeapon:{},bySource:{}},attackers=new Set(),engaged=[],bystanders=[];
    for(const log of pilot.damageLog??[]){
      const key=log.tick+'|'+log.attackerId+'|'+log.weapon+'|'+log.kind,sum=(log.shield??0)+(log.armor??0)+(log.hull??0),before=entry.logSeen.get(key)??0;
      if(sum>before+1e-9){const delta=sum-before;entry.logSeen.set(key,sum);taken.total+=delta;bump(taken.byWeapon,log.weapon||log.kind||'other',delta);bump(taken.bySource,players.has(log.attackerId)||players.has(log.attacker)?'pilot':log.ship||log.attacker||log.kind||'other',delta);if(log.attackerId!==undefined)attackers.add(log.attackerId);}
    }
    // my shots, impacts and missiles
    const mine={fired:[],beams:[],impacts:[],missiles:new Set()};
    for(const shot of world.shots??[]){
      if(shot.ownerId!==pilot.id)continue;
      if(shot.primitive==='beam')mine.beams.push(shot);
      else if(!entry.shots.has(shot.id)){entry.shots.add(shot.id);mine.fired.push(shot);}
      if(shot.kind==='missile')mine.missiles.add(shot.id);
    }
    for(const impact of world.impacts??[]){if(entry.impacts.has(impact.id))continue;entry.impacts.add(impact.id);if(impact.ownerId===pilot.id&&impact.weaponId)mine.impacts.push(impact);}// blast events carry no weapon: they are not a weapon's hit
    if(entry.shots.size>4000)entry.shots.clear();
    if(entry.impacts.size>4000)entry.impacts.clear();
    // Which ships each of my beams is on. A sustained beam strikes every tick but records its contact only every BEAM_SPARK_TICKS, so the last
    // contact counts until the next one is due. In a battle other ships lose health in the same tick: they are never credited to my beam.
    entry.beamOn??=new Map();
    for(const [key,at] of entry.beamOn)if(world.tick-at.tick>=BEAM_SPARK_TICKS||world.tick<at.tick)entry.beamOn.delete(key);
    const beaming=new Set(mine.beams.map(shot=>shot.weaponId));
    for(const impact of mine.impacts)if(beaming.has(impact.weaponId))entry.beamOn.set(impact.weaponId+'|'+impact.targetId,{tick:world.tick,weaponId:impact.weaponId,targetId:impact.targetId});
    // damage dealt, credited to the weapons that scored a hit on the ship this tick
    const dealt={};let kills=0,friendly=0;
    // The health baseline is kept every tick even when idle: the first hit of a fight is credited against the tick before it.
    const visited=new Set();
    for(const list of [everyShip(world,{wrecks:true}),world.targets??[]])for(const ship of list){
      if(visited.has(ship.id))continue;visited.add(ship.id);
      const now=health(ship),before=entry.shipHealth.get(ship.id);entry.shipHealth.set(ship.id,now);
      // A hired flight is the pilot's own side, never a foe. A fleet ship is a foe only when it shot the pilot or is set on it (aggressor, npcTarget);
      // one the pilot merely hit is a bystander, so the other ships of a fleet battle are not enemies.
      const foe=!(ship.missionEntity&&!ship.missionHostile)&&ship.hireOwnerId==null;
      // Enemies: (a) damaged this pilot, (b) took a hit credited to this pilot while hostile, (c) mission-hostile and lost health within ENGAGE_RANGE of this pilot.
      // A non-hostile ship the pilot hit is a bystander.
      if(foe&&attackers.size&&attackers.has(ship.id))engaged.push(ship);
      if(before===undefined||now>=before-1e-9)continue;
      if(foe&&ship.missionHostile&&!engaged.includes(ship)&&Math.hypot(ship.x-pilot.x,ship.y-pilot.y,(ship.z??0)-(pilot.z??0))<=ENGAGE_RANGE)engaged.push(ship);
      const hits=mine.impacts.filter(impact=>impact.targetId===ship.id).map(impact=>impact.weaponId),beam=mine.beams.filter(shot=>shot.impact&&shot.sustained&&entry.beamOn.has(shot.weaponId+'|'+ship.id)).map(shot=>shot.weaponId);
      const credit=[...hits,...beam];
      if(!credit.length)continue;
      if(foe&&!engaged.includes(ship)){if(ship.missionHostile||ship.hostile===true||ship.aggressor===pilot.id||ship.npcTarget===pilot.id||entry.fight?.enemies.has(ship.id))engaged.push(ship);else bystanders.push(ship);}
      for(const id of credit)bump(dealt,id,(before-now)/credit.length);
      if(deadShip(ship)&&before>0)kills++;
      if(ship.missionEntity&&!ship.missionHostile)friendly+=hits.length;
    }
    if(entry.shipHealth.size>600)entry.shipHealth.clear();
    active=taken.total>0||mine.fired.length>0||mine.beams.length>0||Object.keys(dealt).length>0;
    if(!entry.fight&&!active)return;
    if(!entry.fight){entry.fight=blank(pilot,info,clock);entry.lockSeen.clear();const m=missionOf(region,pilot,engaged);entry.fight.mission=m;entry.fight.run=m?.run??null;
      entry.fight.seat=seats?.of(pilot)??null;if(detail)entry.fight.detail=createFightDetail(clock);}
    entry.fight.pilotRef=pilot;
    const fight=entry.fight;
    fight.fit=info;
    if(active)fight.last=clock;
    // idle: close the fight (its own seconds stop at the last activity)
    if(!active&&clock-fight.last>idleSeconds){close(entry,pilot);return;}
    fight.seconds+=dt;
    for(const ship of engaged)if(!fight.enemies.has(ship.id)&&fight.enemies.size<MAX_ENEMY_TRACKED)fight.enemies.set(ship.id,{ref:ship,hull:String(ship.hullId??'unknown').slice(0,48),tier:ship.captainTier??null,faction:ship.fleetFaction??ship.faction??null});
    for(const ship of bystanders)if(!fight.enemies.has(ship.id)&&fight.bystanders.size<MAX_ENEMY_TRACKED)fight.bystanders.add(ship.id);
    for(const ship of engaged)fight.bystanders.delete(ship.id);
    trackMovement(region,world,pilot,fight,clock,dt);
    if(fight.detail)stepSpared(fight.detail,{region,pilot,run:fight.run,mine,clock,dt});
    fight.takenTotal+=taken.total;for(const [k,v] of Object.entries(taken.byWeapon))bump(fight.byWeapon,k,v);for(const [k,v] of Object.entries(taken.bySource))bump(fight.bySource,k,v);
    const row=id=>fight.weapons[id]??(fight.weapons[id]={fired:0,hit:0,damage:0,unit:'shot'});
    for(const shot of mine.fired){row(shot.weaponId).fired++;if(shot.kind==='missile')fight.missiles.fired++;}
    for(const shot of mine.beams){const r=row(shot.weaponId);r.unit='tick';r.fired++;if(shot.impact)r.hit++;}
    for(const impact of mine.impacts){const r=row(impact.weaponId);if(r.unit==='shot')r.hit++;}
    for(const [id,amount] of Object.entries(dealt))row(id).damage+=amount;
    fight.kills+=kills;fight.friendlyHits+=friendly;
    // missiles: which of this pilot's missiles left the world, and how
    for(const shot of world.shots??[])if(mine.missiles.has(shot.id))entry.missiles.set(shot.id,{weaponId:shot.weaponId,traveled:shot.traveled,range:shot.range});
    const claimed=new Set();
    for(const [id,last] of [...entry.missiles]){
      if(mine.missiles.has(id))continue;
      entry.missiles.delete(id);
      const hit=mine.impacts.find((impact,index)=>impact.weaponId===last.weaponId&&!claimed.has(index));
      if(hit){claimed.add(mine.impacts.indexOf(hit));fight.missiles.hit++;}
      else if(last.traveled>=last.range*.95)fight.missiles.expired++;
      else fight.missiles.lost++;
    }
    // locks: a rising lock progress on a guided secondary is an attempt; a missile fired is a completion (an instant lock counts as both)
    if(info.resolved){
      for(const weapon of secondaryManual(info.resolved)){
        if(weapon.primitive!=='guided_projectile')continue;
        const control=mountControl(pilot,info.resolved,weapon),progress=control.lockProgress,before=entry.lockSeen.get(weapon.mountId)??0;
        const firedNow=mine.fired.filter(shot=>shot.weaponId===weapon.id).length,rising=progress>0&&before===0;
        if(rising){fight.locks.attempts++;entry.lockStart=entry.lockStart??new Map();entry.lockStart.set(weapon.mountId,clock);}
        if(firedNow){
          fight.locks.completions+=firedNow;if(!rising&&before===0)fight.locks.attempts+=firedNow;
          // seconds from the start of the lock to the missile leaving (an instant lock took one tick)
          fight.locks.seconds=(fight.locks.seconds??0)+(entry.lockStart?.has(weapon.mountId)?clock-entry.lockStart.get(weapon.mountId):dt);
          entry.lockStart?.delete(weapon.mountId);
        }
        entry.lockSeen.set(weapon.mountId,progress);
      }
    }
    const allocation=pilot.allocation;
    if(allocation){for(const key of ['engines','defenses','weapons'])fight.reactorSum[key]+=allocation[key]??0;fight.reactorTicks++;}
  }
  return {
    sample(region,dt){
      clock+=dt;
      // Every player is noted before anyone's damage log is read.
      for(const world of worldsOf(region))for(const pilot of world.pilots?.values?.()??[])if(pilot.account){notePlayer(pilot.id,pilot.name);try{seats?.of(pilot);}catch(error){onError?.(error);}}
      for(const world of worldsOf(region))for(const pilot of world.pilots?.values?.()??[])if(pilot.account&&(!only||pilot.id===only)){
        // One pilot's failure stays local: the tick goes on, the owner of the telemetry hears of it through onError.
        try{watch(region,world,pilot,dt);}catch(error){try{onError?.(error);}catch{}}
      }
      // A pilot that is in no world (a jump or system handoff, or gone) closes its open fight at once, but keeps its state for LEAVE_GRACE_SECONDS so the
      // persistent damage log is not counted again when it returns; after that the entry is dropped.
      for(const [id,entry] of per)if(entry.seen!==clock&&entry.seen!==undefined){
        try{if(entry.fight&&entry.fight.pilotRef)close(entry,entry.fight.pilotRef);}catch(error){try{onError?.(error);}catch{}}
        entry.fight=null;
        if(clock-entry.seen>LEAVE_GRACE_SECONDS)per.delete(id);
      }
    },
    inFight:id=>!!per.get(id)?.fight,
    /** Finished fights since the last call. */
    take(){return done.splice(0);},
    /** Closes every open fight and returns everything finished. */
    finish(){
      for(const [,entry] of per)if(entry.fight){const pilot=entry.fight.pilotRef;if(pilot){try{close(entry,pilot);}catch(error){try{onError?.(error);}catch{}}}entry.fight=null;}
      return done.splice(0);
    },
    _per:per
  };
}

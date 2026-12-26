// Flight orders and muster belong to this live session. Legacy saves retain
// their existing abstract/live clocks and never restore a pilot's claim.
const intercepts=new WeakMap(),claimants=new WeakMap(),musters=new WeakMap(),holds=new WeakMap(),settled=new WeakMap();
export const routePatrolTargets=new WeakMap();
// The opening exchange lasts for what is left of the report's arrival window,
// longer for pilots on the way, and this long once one is within contact range.
export const routeMusterSeconds=20;
export const routeVisualContactRange=3000;
// The far side of a system is 55 km away: 395 s in a slow ship at 140 m/s,
// plus a fifth for turns, detours and trouble. One budget per battle.
export const routeHoldSeconds=480;
// Without 100 m of progress: a pilot waiting to leave, and one in flight, who
// may be going round a station or be caught in a short fight.
const waitingIdleSeconds=25,flyingIdleSeconds=60;

export const battleIntercept=pilot=>intercepts.get(pilot);

export function releaseBattleIntercept(pilot){
  const claim=intercepts.get(pilot);
  if(!claim)return false;
  claimants.get(claim.world)?.delete(claim);
  intercepts.delete(pilot);
  return true;
}

export function reserveBattleIntercept(world,pilot,home,helm=true){
  releaseBattleIntercept(pilot);
  // Without `helm` the pilot flies, and only the marker and the hold remain.
  const claim={world,pilot,home,helm,count:world.clash.count,idle:0,flown:!pilot.docked};
  let claims=claimants.get(world);
  if(!claims){claims=new Set();claimants.set(world,claims);}
  claims.add(claim);
  intercepts.set(pilot,claim);
  return claim;
}

// The battle this pilot is following, for as long as it goes on.
export function currentBattleIntercept(pilot,world){
  const claim=intercepts.get(pilot),clash=world?.clash;
  return claim?.world===world && claim.count===clash?.count &&
    (clash.phase==='abstract' || clash.phase==='live'&&clash.endedAt==null)?claim:undefined;
}

const claimHolds=claim=>claim.idle<(claim.leg==='waiting'?waitingIdleSeconds:flyingIdleSeconds);
export function battleHeldBy(pilot,world){
  const claim=currentBattleIntercept(pilot,world);
  return !!claim && (world.clash.phase==='abstract' || routeMusterActive(world)) &&
    claimHolds(claim) && holdSpent(world.clash)<routeHoldSeconds;
}

export const battleClaims=world=>[...claimants.get(world)??[]];

export function routeBattleReserved(world){
  let reserved=false;
  for(const claim of battleClaims(world)){
    const {pilot,home}=claim;
    if(claim.count!==world.clash?.count || home.pilots.get(pilot.id)!==pilot)releaseBattleIntercept(pilot);
    else reserved||=battleHeldBy(pilot,world);
  }
  return reserved;
}

const holdSpent=clash=>{const hold=holds.get(clash);return hold?.count===clash.count?hold.seconds:0;};
// Held time is counted once per battle, however many pilots share it.
export function spendBattleHold(clash,dt){
  holds.set(clash,{count:clash.count,seconds:holdSpent(clash)+dt});
}

// A pilot who arrived at a battle or cancelled it is not signed up again.
export function settleBattleIntercept(pilot,world){
  settled.set(pilot,{world,count:world.clash.count});
}
export function battleInterceptSettled(pilot,world){
  const last=settled.get(pilot);
  return last?.world===world && last.count===world.clash?.count;
}

// `start` is where the fighting is counted from: the first report, until a
// pilot has come.
export function beginRouteMuster(clash,seconds=routeMusterSeconds,reported=0){
  musters.set(clash,{count:clash.count,duration:seconds,start:-reported});
}

const musterOf=clash=>{const muster=musters.get(clash);return muster?.count===clash?.count?muster:undefined;};
// What the battle takes off the pause before the next one, so that ships in
// sight earlier do not change how often battles happen.
export const routeClashSeconds=clash=>clash.elapsed-(musterOf(clash)?.start??0);
// The window ran out and nobody came.
export function routeBattleMissed(clash){
  const muster=musterOf(clash);
  return clash.phase==='live' && !!muster && !muster.joined && clash.elapsed>=muster.duration;
}

export const routeMusterWaiting=world=>routeMusterActive(world)&&!musters.get(world.clash).joined;
export const routeMusterLeft=world=>routeMusterActive(world)?musters.get(world.clash).duration-world.clash.elapsed:0;

export function routeMusterActive(world){
  const clash=world.clash,muster=clash&&musterOf(clash);
  return clash?.phase==='live' && !!muster && clash.elapsed<muster.duration;
}

const inVisualContact=(pilot,craft)=>Math.hypot(pilot.x-craft.x,pilot.y-craft.y,pilot.z-craft.z)<=routeVisualContactRange;

// Until a pilot is close the two sides trade fire at range and nobody gives
// way: only a pilot's own fire counts, so there is a battle left to join.
export function openingExchange(target,source){
  const world=source?.world;
  return !!world && routeMusterActive(world) && !world.pilots.has(source.attackerId) &&
    world.fleetWaves.some(wave=>wave.clashId===world.clash.count && wave.members.includes(target)) &&
    ![...world.pilots.values()].some(pilot=>!pilot.docked && inVisualContact(pilot,target));
}

export function releaseRouteMusterOnContact(world,waves,pilots,range){
  const {clash}=world,muster=musterOf(clash);
  if(!muster||muster.joined&&!routeMusterActive(world))return;
  const contact=waves.some(wave=>wave.members.some(craft=>craft.aggressor||craft.lastHitTick!=null||
    craft.destroyed||craft.disabled||!craft.inTransit&&pilots.some(pilot=>inVisualContact(pilot,craft))));
  if(!contact&&(muster.joined||!pilots.some(pilot=>
    Math.hypot(pilot.x-clash.center.x,pilot.y-clash.center.y,pilot.z-clash.center.z)<=range)))return;
  if(!muster.joined)Object.assign(muster,{joined:true,start:clash.elapsed});
  const end=Math.min(muster.duration,clash.elapsed+(contact?0:routeMusterSeconds));
  clash.duration-=muster.duration-end;
  muster.duration=end;
}

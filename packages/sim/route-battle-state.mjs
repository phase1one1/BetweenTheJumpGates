// Flight orders and muster belong to this live session. Legacy saves retain
// their existing abstract/live clocks and never restore a pilot's claim.
const intercepts=new WeakMap(),claimants=new WeakMap(),musters=new WeakMap();
export const routePatrolTargets=new WeakMap();
export const routeMusterSeconds=20;
export const routeVisualContactRange=3000;

export const battleIntercept=pilot=>intercepts.get(pilot);

export function releaseBattleIntercept(pilot){
  const claim=intercepts.get(pilot);
  if(!claim)return false;
  claimants.get(claim.world)?.delete(claim);
  intercepts.delete(pilot);
  return true;
}

export function reserveBattleIntercept(world,pilot,home){
  releaseBattleIntercept(pilot);
  const claim={world,pilot,home,count:world.clash.count,age:0,idle:0};
  let claims=claimants.get(world);
  if(!claims){claims=new Set();claimants.set(world,claims);}
  claims.add(claim);
  intercepts.set(pilot,claim);
  return claim;
}

export function currentBattleIntercept(pilot,world){
  const claim=intercepts.get(pilot);
  return claim?.world===world && claim.count===world.clash?.count &&
    (world.clash.phase==='abstract' || routeMusterActive(world)&&world.pilots.get(pilot.id)===pilot)?claim:undefined;
}

export function routeBattleReserved(world){
  let reserved=false;
  for(const claim of claimants.get(world)??[]){
    const {pilot,home}=claim;
    if(claim.count!==world.clash?.count || home.pilots.get(pilot.id)!==pilot)releaseBattleIntercept(pilot);
    else reserved=true;
  }
  return reserved;
}

export function releaseWorldBattleIntercepts(world,{retainLocal=false}={}){
  for(const claim of claimants.get(world)??[]){
    if(!retainLocal || world.pilots.get(claim.pilot.id)!==claim.pilot || claim.pilot.jump)releaseBattleIntercept(claim.pilot);
  }
}

export function beginRouteMuster(clash){
  musters.set(clash,{count:clash.count,duration:routeMusterSeconds});
}

export function routeMusterElapsed(world){
  const clash=world.clash;
  const muster=musters.get(clash);
  return clash?.phase==='live'&&muster?.count===clash.count?Math.min(clash.elapsed,muster.duration):0;
}

export function routeMusterActive(world){
  const clash=world.clash;
  const muster=musters.get(clash);
  return clash?.phase==='live' && muster?.count===clash.count && clash.elapsed<muster.duration;
}

export function releaseRouteMusterOnContact(world,waves,pilots){
  if(!routeMusterActive(world))return;
  const contact=waves.some(wave=>wave.members.some(craft=>craft.aggressor||craft.lastHitTick!=null||
    craft.destroyed||craft.disabled||!craft.inTransit&&pilots.some(pilot=>
      Math.hypot(pilot.x-craft.x,pilot.y-craft.y,pilot.z-craft.z)<=routeVisualContactRange)));
  if(!contact)return;
  const clash=world.clash;
  musters.get(clash).duration=clash.elapsed;
  clash.duration-=routeMusterSeconds-clash.elapsed;
}

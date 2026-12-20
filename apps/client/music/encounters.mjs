// Local score observations only. A removed ship's protect label needs to
// survive the three-second reactor warning, without retaining old snapshots.
const near=(a,b,meters)=>(a.x-b.x)**2+(a.y-b.y)**2+(a.z-b.z)**2<=meters*meters;
const ancientHull=id=>id?.startsWith('shadow-') || id?.startsWith('vorlon-');
export function createEncounterTracker(){
  let pilotId,systemId,heardAncient=false,previousTick;
  const protectedUntil=new Map();
  return {
    // A gate arrival or cooldown can veto this observation. Retry only
    // while the pilot still has a nearby contact.
    accepted(stinger){
      if(stinger==='ancient')heardAncient=true;
    },
    observe(state,pilot){
      const change=pilotId!==pilot?.id || systemId!==state?.systemId;
      if(change || !pilot || pilot.docked || pilot.jump || pilot.trainingRecoverySeconds){
        protectedUntil.clear();
        previousTick=undefined;
        if(pilot && pilotId!==pilot.id)heardAncient=false;
        if(pilot)pilotId=pilot.id;
        systemId=state?.systemId;
        if(!pilot || pilot.docked || pilot.jump || pilot.trainingRecoverySeconds)return;
      }
      const tick=state.tick;
      let ancient=false;
      for(const list of [state.traffic,state.targets])for(const ship of list??[]){
        if(ship.destroyed || ship.hull===0)continue;
        if(ship.missionRole==='protect' && Number.isFinite(tick)){
          if(protectedUntil.size>=64 && !protectedUntil.has(ship.id))protectedUntil.delete(protectedUntil.keys().next().value);
          protectedUntil.set(ship.id,tick+150);
        }else if(protectedUntil.size && ship.missionRole==='target')protectedUntil.delete(ship.id);
        if(!heardAncient && ancientHull(ship.hullId) && near(ship,pilot,4500))ancient=true;
      }
      // The first packet after joining a world can include an old detonation.
      const previous=previousTick;
      previousTick=tick;
      let capital=false;
      if(tick>previous)for(const hit of state.impacts??[]){
        if(!hit.detonated || hit.targetId===pilotId || !(hit.detonateTick>previous && tick>=hit.detonateTick &&
          tick-hit.detonateTick<=15) || !near(hit,pilot,6000))continue;
        if(protectedUntil.get(hit.targetId)>=tick)return 'loss';
        if(hit.blastClass==='capital')capital=true;
      }
      if(ancient)return 'ancient';
      if(capital)return 'rupture';
    },
  };
}

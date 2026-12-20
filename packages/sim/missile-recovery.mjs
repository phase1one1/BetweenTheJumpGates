// The launcher recovery belongs to the current ship, across all guided weapons.
// Keep it with the transient firing sequence, outside snapshots and saves.
const states=new WeakMap();

export function missileLaunchState(pilot){
  const {hullId,account}=pilot;
  const {activeShipGeneration,shipGeneration}=account ?? {};
  let state=states.get(pilot);
  if(!state || state.hullId!==hullId || state.activeShipGeneration!==activeShipGeneration || state.shipGeneration!==shipGeneration){
    state={hullId,activeShipGeneration,shipGeneration,recovery:0,gate:0,last:null};
    states.set(pilot,state);
  }
  return state;
}

export function advanceMissileRecovery(pilot,dt){
  const state=states.get(pilot);
  if(state?.recovery>0)state.recovery=Math.max(0,state.recovery-dt);
}

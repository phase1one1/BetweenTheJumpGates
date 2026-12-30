// Builds the hyperspace scene ahead of the first ride, one step in a calm frame and never two: the ride begins at the worst moment to build
// anything. The steps come from buildHyperspaceScene (hyperspace-scene.js); whatever is not done when the ride begins is done then.
const CALM_MS=34,GAP_MS=60;           // a frame that leaves room for a step, and the rest between two of them
const PATIENCE_MS=1500,HURRY_MS=80;   // a slow PC has no calm frame: wait this long for one, or this long once the gate is open

/** Is a ride likely? 'soon': a course is set or the ship is at a berth. 'now': the gate has the ship. */
export function rideAhead(state,pilotId) {
  const me=state?.pilots?.find(pilot=>pilot.id===pilotId);
  if(!me || state.hyper)return null;
  return me.jump?me.jump.phase==='arriving'?null:'now':me.gateStage || me.docked || state.course?.next?'soon':null;
}

/** start: () => iterator of steps that returns the finished scene. */
export function createHyperspacePreparer({start,onError=()=>{}}) {
  let steps=null,made=null,last=-Infinity,failed=false;
  function step() {
    steps??=start();
    const {done,value}=steps.next();
    if(done)made=value;
  }
  return {
    get ready(){return !!made;},
    /** Once a frame. Does one step at most. */
    frame(ride,now,frameMs) {
      if(made || failed || !ride)return;
      const since=now-last;
      if(since<GAP_MS || frameMs>CALM_MS && since<(ride==='now'?HURRY_MS:PATIENCE_MS))return;
      last=now;
      try{step();}catch(error){failed=true;steps=null;onError(error);} // the ride itself tries again, in one go
    },
    /** The finished scene, now. */
    take() {
      while(!made)step();
      return made;
    },
  };
}

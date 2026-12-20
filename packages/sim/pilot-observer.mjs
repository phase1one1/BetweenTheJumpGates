// Optional synchronous measurement probes. Live sim has no registry, lookups,
// callbacks or extra entity fields. A cloned pilot never inherits a listener.
export let measuredPilots=null;

export function withPilotObserver(pilot,observer,fly){
  const previous=measuredPilots?.get(pilot),outer=measuredPilots;
  measuredPilots??=new WeakMap();
  measuredPilots.set(pilot,observer);
  try{return fly();}
  finally{
    if(previous)measuredPilots.set(pilot,previous);
    else measuredPilots.delete(pilot);
    measuredPilots=outer;
  }
}

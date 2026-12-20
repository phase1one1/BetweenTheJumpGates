import {asteroidBatches} from '../../packages/sim/outer-asteroids.mjs';

export const asteroidHorizon=12000;
export const asteroidNearRange=2400;
const shellLimit=144;
const refreshTicks=45;
const refreshDistance=550;
const sliceMs=2;
const maxBatchesPerFrame=32;

const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const beltTick=state=>(state.tick ?? 0)+(state.beltTickOffset ?? 0);

// Keep only the most prominent rocks as batches come in. Insert after ties to
// preserve the same order as a stable sort of the complete scan.
function keepProminent(shell,rock,prominence) {
  if(shell.length===shellLimit && prominence<=shell.at(-1).prominence)return;
  let first=0,last=shell.length;
  while(first<last) {
    const middle=(first+last)>>>1;
    if(prominence>shell[middle].prominence)last=middle;
    else first=middle+1;
  }
  shell.splice(first,0,{rock,prominence});
  if(shell.length>shellLimit)shell.pop();
}

export function createDistantAsteroidSample(state,pilot) {
  const tick=beltTick(state),position={x:pilot.x,y:pilot.y,z:pilot.z};
  const fractures=state.mining?.fractures;
  const {systemId,sites,mining,beltTickOffset}=state;
  const batches=asteroidBatches({systemId,sites,mining,beltTickOffset,tick:state.tick},position,asteroidHorizon);
  const shells=[[],[]];
  return {
    tick,position,
    advance() {
      const started=performance.now();
      for(let count=0;count<maxBatchesPerFrame;count++) {
        const {done,value}=batches.next();
        if(done)return {tick,position,rocks:shells.flatMap(shell=>shell.map(entry=>entry.rock))};
        for(const rock of value) {
          const range=distance(rock,position);
          if(range<asteroidNearRange-180 || fractures?.[rock.id]?.integrity===0)continue;
          keepProminent(shells[Number(range>6500)],rock,rock.radius/range);
        }
        if(performance.now()-started>=sliceMs)break;
      }
    }
  };
}

export function createDistantAsteroidSampler() {
  let pending,ready,previous;
  const reset=()=>{pending=ready=previous=undefined;};
  return {
    sync(state,pilot) {
      if(!pilot || state.hyper || state.combatSpace) {
        reset();
        return;
      }
      const tick=beltTick(state);
      if(previous && (state.systemId!==previous.systemId || tick<previous.tick || state.tick<previous.rawTick ||
        distance(pilot,previous)>refreshDistance))reset();
      previous={systemId:state.systemId,tick,rawTick:state.tick,x:pilot.x,y:pilot.y,z:pilot.z};
      if(!pending && (!ready || tick-ready.tick>=refreshTicks || distance(pilot,ready.position)>refreshDistance)) {
        pending=createDistantAsteroidSample(state,pilot);
      }
      return ready;
    },
    frame() {
      const completed=pending?.advance();
      if(!completed)return;
      ready=completed;
      pending=undefined;
    }
  };
}

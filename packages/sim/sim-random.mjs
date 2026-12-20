// Seedable randomness and wall clock for the simulation (code review ENG-6).
//
// simRandom(world) returns the world's own uniform [0,1) generator (same distribution as Math.random). Live play is still
// random: when nothing seeds a world, its generator starts from one Math.random draw. Tests call seedSimRandom(region|world, seed)
// to make a run repeatable. The generator state is NOT saved (as with Math.random before): after a load every world starts a
// fresh stream.
//
// simNow(region|world) is the wall clock for timestamps that are persisted or compared with client time (hail expiry, claims).
// It returns `clock()` when a test or host has set a function `clock` on the region/world, otherwise Date.now(), so persisted
// semantics are unchanged. (A numeric `world.clock` is the unrelated tick clock and is ignored here.)

function sfc32(a,b,c,d){
  return function(){
    a|=0;b|=0;c|=0;d|=0;
    const t=(((a+b)|0)+d)|0;
    d=(d+1)|0;a=b^(b>>>9);b=(c+(c<<3))|0;c=(c<<21)|(c>>>11);c=(c+t)|0;
    return (t>>>0)/4294967296;
  };
}

function hashString(text){
  let h=2166136261;
  for(let i=0;i<text.length;i++){h^=text.charCodeAt(i);h=Math.imul(h,16777619);}
  return h>>>0;
}

export function createSeededRandom(seed,salt=''){
  const base=(Number(seed)>>>0)^hashString(String(salt));
  const s=Math.imul(base^0x9e3779b9,0x85ebca6b)>>>0;
  const next=sfc32(s,s^0xdeadbeef,Math.imul(s,0x27d4eb2d)>>>0,0x165667b1);
  for(let i=0;i<12;i++)next();
  return next;
}

let processSeed=null;
const defaultSeed=()=>processSeed??=Math.floor(Math.random()*4294967296)>>>0;

// Kept in a WeakMap, not on the world, so a world never gains a function property that breaks cloning.
const streams=new WeakMap();

export function simRandom(world){
  if(!world)return Math.random;
  let rng=streams.get(world);
  if(!rng){rng=createSeededRandom(defaultSeed(),world.systemId??'');streams.set(world,rng);}
  return rng;
}

// A region is a Map of worlds; a single world is also accepted. Each world gets its own stream derived from the seed and its systemId.
export function seedSimRandom(target,seed){
  const worlds=target instanceof Map?[...target.values()]:[target];
  for(const world of worlds)streams.set(world,createSeededRandom(seed,world.systemId??''));
  return target;
}

export function simNow(source){
  const clock=source?.clock;
  return typeof clock==='function'?clock():Date.now();
}

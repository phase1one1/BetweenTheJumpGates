// Shadow battlecrab in local tactical metres (+Z forward). The dorsal reference
// establishes the span. Its forked shoulders reach ahead of the axial emitter.
export const battlecrabCore=[
  [6,2,2],[9,12,5],[13,18,8],[20,23,11],[29,26,12],[34,24,11],
  [38,18,9],[40,11,6],[41,4,3],[41.5,1,.8],
];
export const battlecrabMuzzle=[0,0,41.5];

// Each ring is [outboard X, radius across the path, vertical radius, Y, Z].
// Forks share their parent's first section before peeling away.
const branches=[
  [[13,10,8,0,29],[17,10,8,2,41],[19,8,6,3,53],[22,7,5,3,57],[32,6.2,4.6,3,56],[52,4.5,3,4,55],[82,3,1.9,5,56],[118,1.4,.8,7,58],[119,.25,.19,7,58]],
  [[25,6,4.8,2,54],[36,5.4,4,2,52],[56,3.3,2.6,0,49],[83,2.6,1.9,-2,44],[110,1.9,1.2,-4,38],[128,.65,.44,-5,33]],
  [[14,6.3,5,1,33],[25,5.2,3.9,2,40],[35,3.6,2.7,3,34],[49,2.5,2,5,23],[69,1.1,.7,8,10]],
  [[24,4,3,0,36],[34,2.4,1.9,-1,33],[49,1.3,1,-3,22],[65,.35,.25,-6,5]],
  [[16,6,4.8,0,31],[23,4.6,3.7,0,22],[32,3.2,2.6,0,7],[46,2.2,1.9,-1,-17],[61,1.5,1.2,-5,-42],[74,.55,.4,-12,-64]],
  [[43,2.3,1.8,-1,-12],[48,1.6,1.3,0,-23],[52,.95,.7,2,-37],[55,.25,.18,3,-48]],
  [[12,5.8,4.5,0,22],[18,4.3,3.4,-1,14],[22,2.8,2.2,-2,4],[29,1.8,1.4,-4,-20],[37,1.1,.8,-6,-46],[43,.24,.17,-8,-64]],
  [[28,1.65,1.3,-4,-17],[30,1.25,1,-3,-27],[32,.42,.32,-2,-45]],
  [[17,3.5,2.5,3,29],[26,2.6,2,5,20],[35,1,.8,8,8],[43,.2,.18,12,-5]],
];

// Round the shoulder bends in both the visible surface and the hit geometry.
export const battlecrabLimbs=branches.map(path=>{
  const rings=[path[0]];
  for(let i=1;i<path.length-1;i++){
    for(const neighbor of [path[i-1],path[i+1]]){
      rings.push(path[i].map((value,k)=>value*.8+neighbor[k]*.2));
    }
  }
  rings.push(path.at(-1));
  return rings;
});

// A piece of a battlecrab cut loose in a battle: part of the core and the starboard shoulder, with its limbs broken off short. Local metres
// about the middle of the piece. Core rows are [Z, half-width, half-height, Y, X]; `breaks` are the open ends, which glow.
const wreckZ=30,wreckX=16;
const wreckLimb=(path,rings)=>battlecrabLimbs[path].slice(0,rings).map(([x,w,h,y,z])=>[x-wreckX,w,h,y,z-wreckZ]);
export const shadowWreckCore=[[-20,6,4,-1,-8],[-14,12,7,0,-9],[-6,17,10,1,-10],[2,18,12,1,-9],[9,11,8,0,-7],[13,4,3,-1,-6]];
export const shadowWreckLimbs=[wreckLimb(0,12),wreckLimb(1,6),wreckLimb(3,5),wreckLimb(4,8),wreckLimb(6,4)];
export const shadowWreckBreaks=shadowWreckLimbs.map(rings=>rings.at(-1));

// Where the lit window decks and blinking running lights sit on big ships (hull-lights.js draws them).
// Pure data and geometry, so Node can test it: a light is placed by casting a ray at the built hull's own triangles, so
// it always sits on the surface. Positions are fractions of the hull's bounding box: z 0 stern to 1 bow, y 0 keel to 1
// top. Shadow, Vorlon, Minbari, the Dark ship and raider hulls have no plan and so show nothing.

const WARM='#ffc470',PALE='#b8d2ff',NARN='#ff9c4a',GOLD='#ffd27a',DRAZI='#ffc070';
const RED='#ff3020',GREEN='#30ff70',WHITE='#e8f0ff',AMBER='#ffb020';
// Blinker sets: [extremity, colour, kind]
const EARTH=[['port',RED,'nav'],['starboard',GREEN,'nav'],['top',WHITE,'strobe'],['stern',WHITE,'strobe']];
const NARN_NAV=[['port',RED,'nav'],['starboard',RED,'nav'],['top',AMBER,'strobe'],['stern',AMBER,'nav']];
const CENTAURI=[['port',GOLD,'nav'],['starboard',GOLD,'nav'],['top',WHITE,'strobe'],['stern',GOLD,'strobe']];
const DRAZI_NAV=[['port',GREEN,'nav'],['starboard',GREEN,'nav'],['top',AMBER,'strobe']];
const CIVIL=[['port',RED,'nav'],['starboard',GREEN,'nav'],['top',WHITE,'strobe'],['stern',WHITE,'nav']];

// A block of two window decks: n places along z from height y, tried on both flanks.
const row=(y,z0,z1,n,color)=>({y,z0,z1,n,color});
const WINDOW_SIZE=.8; // metres tall
const NAV_SIZE=8; // metres across the glow; the bright point in it is about 1 m
const DECK=.1; // the second deck's height above the first, as a fraction of the hull's height

export const LIGHT_PLANS={
  // Omega and Nova already carry modelled red-lit window rows; they get running lights only. T'Loth and Vorchan too.
  omega:{blink:EARTH},'omega-hybrid':{blink:EARTH},nova:{blink:EARTH},tloth:{blink:NARN_NAV},vorchan:{blink:CENTAURI},
  hyperion:{blink:EARTH,windows:[row(.5,.52,.93,10,WARM),row(.42,.4,.68,7,WARM),row(.44,.12,.34,7,PALE)]},
  artemis:{blink:EARTH,windows:[row(.52,.1,.5,14,WARM),row(.4,.55,.92,14,WARM)]},
  olympus:{blink:EARTH,windows:[row(.52,.35,.85,15,WARM),row(.4,.15,.5,10,WARM)]},
  gquan:{blink:NARN_NAV,windows:[row(.47,.08,.45,20,NARN),row(.53,.5,.8,15,NARN)]},
  thentus:{blink:NARN_NAV,windows:[row(.46,.18,.72,15,NARN)]},
  dagkar:{blink:NARN_NAV,windows:[row(.46,.15,.7,15,NARN)]},
  octurion:{blink:CENTAURI,windows:[row(.53,.08,.62,30,GOLD),row(.4,.18,.56,20,GOLD)]},
  maximus:{blink:CENTAURI,windows:[row(.48,.25,.8,15,GOLD)]},
  'sun-hawk':{blink:DRAZI_NAV,windows:[row(.48,.3,.75,15,DRAZI)]},
  cargo:{blink:CIVIL,windows:[row(.52,.08,.96,14,WARM)]},
  'bulk-freighter':{blink:CIVIL,windows:[row(.5,.02,.98,34,WARM),row(.3,.02,.98,34,WARM)]},
};

// Deterministic 0..1 from integers, so every client and every copy of a hull lights the same windows.
export function lightNoise(a,b=0,c=0){
  let h=(a*374761393+b*668265263+c*2147483647)|0;h=Math.imul(h^(h>>>13),1274126177);
  return ((h^(h>>>16))>>>0)/4294967296;
}

// parts: [{key, positions:[x,y,z,...], indices:[...], bare}] with positions in the hull's own frame. A bare part (freight)
// hides what is behind it and takes no windows.
function bounds(parts){
  const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
  for(const {positions:p} of parts)for(let i=0;i<p.length;i+=3)for(let a=0;a<3;a++){
    if(p[i+a]<min[a])min[a]=p[i+a];if(p[i+a]>max[a])max[a]=p[i+a];}
  return {min,max};
}

// The parts cut down to the triangles that cross one height: a row of rays then looks at a few hundred, not all of them.
function slice(parts,y){
  return parts.map(part=>{
    const {positions:p,indices:t}=part,near=[];
    for(let i=0;i<t.length;i+=3){
      const ay=p[t[i]*3+1],by=p[t[i+1]*3+1],cy=p[t[i+2]*3+1];
      if(!((ay<y && by<y && cy<y) || (ay>y && by>y && cy>y)))near.push(t[i],t[i+1],t[i+2]);
    }
    return {...part,indices:near};
  }).filter(part=>part.indices.length);
}

// The outermost surface a ray along the x axis meets from side s (+1 starboard, -1 port) at height y, station z.
export function flankHit(parts,y,z,s){
  let best=null;
  for(const part of parts){
    const {positions:p,indices:t}=part;
    for(let i=0;i<t.length;i+=3){
      const a=t[i]*3,b=t[i+1]*3,c=t[i+2]*3;
      const ay=p[a+1],az=p[a+2],by=p[b+1],bz=p[b+2],cy=p[c+1],cz=p[c+2];
      // Most triangles are nowhere near the ray: reject them before any arithmetic.
      if((ay<y && by<y && cy<y) || (ay>y && by>y && cy>y) || (az<z && bz<z && cz<z) || (az>z && bz>z && cz>z))continue;
      const det=(by-ay)*(cz-az)-(cy-ay)*(bz-az);
      if(det>-1e-9 && det<1e-9)continue;
      const u=((y-ay)*(cz-az)-(cy-ay)*(z-az))/det,v=((by-ay)*(z-az)-(y-ay)*(bz-az))/det;
      if(u<0||v<0||u+v>1)continue;
      const x=p[a]+u*(p[b]-p[a])+v*(p[c]-p[a]);
      if(best && x*s<=best.x*s)continue;
      const e=[p[b]-p[a],by-ay,bz-az],f=[p[c]-p[a],cy-ay,cz-az];
      const n=[e[1]*f[2]-e[2]*f[1],e[2]*f[0]-e[0]*f[2],e[0]*f[1]-e[1]*f[0]];
      const len=Math.hypot(...n)||1,flip=n[0]*s<0?-1:1;
      best={key:part.key,bare:part.bare,x,p:[x,y,z],n:n.map(q=>q/len*flip)};
    }
  }
  return best;
}

// A window needs wall all round it: none on a truss rod, a pipe or the edge of a plate.
// A wall may slope or curve, so opposite corners are compared through their middle.
const WALL_Y=.5,WALL_Z=.9,WALL_STEP=.6; // metres above and below, fore and aft, and the most the wall may step in or out
function onWall([below,above],hit,y,z,s){
  return [-WALL_Z,WALL_Z].every(dz=>{
    const a=flankHit(below,y-WALL_Y,z+dz,s),b=flankHit(above,y+WALL_Y,z-dz,s);
    return a && b && !a.bare && !b.bare && Math.abs((a.x+b.x)/2-hit.x)<=WALL_STEP;
  });
}

const EXTREMES={port:[0,-1],starboard:[0,1],top:[1,1],stern:[2,-1]};

// The vertex furthest along one direction: by construction on the surface.
function extremity(parts,which,box){
  const [axis,sign]=EXTREMES[which],mid=box.min.map((v,i)=>(v+box.max[i])/2);
  const slack=(box.max[axis]-box.min[axis])*.004;
  let top=-Infinity;
  for(const {positions:p} of parts)for(let i=axis;i<p.length;i+=3)if(p[i]*sign>top)top=p[i]*sign;
  let best=null,score=Infinity;
  for(const {key,positions:p} of parts)for(let i=0;i<p.length;i+=3){
    if(p[i+axis]*sign<top-slack)continue;
    let d=0;for(let a=0;a<3;a++)if(a!==axis)d+=(p[i+a]-mid[a])**2;
    if(d<score){score=d;best={key,p:[p[i],p[i+1],p[i+2]]};}
  }
  return best;
}

// -> [{key, p, n:[x,y,z]|null, color:[r,g,b], kind:'window'|'nav'|'strobe', size, seed, fine, side}]
export function layoutLights(plan,parts){
  if(!plan || !parts.length)return [];
  const box=bounds(parts),span=box.max.map((v,i)=>v-box.min[i]),lights=[];
  const rgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255);
  (plan.windows??[]).forEach((w,r)=>{
    for(let deck=0;deck<2;deck++){
      const y=box.min[1]+span[1]*(w.y+deck*DECK),level=slice(parts,y),decks=[slice(parts,y-WALL_Y),slice(parts,y+WALL_Y)];
      for(let i=0;i<w.n;i++){
        // Even spacing in cabins of four with a bulkhead between: reads as decks, not as specks.
        if(i%5===4)continue;
        const cabin=Math.floor(i/5),step=span[2]*(w.z1-w.z0)/w.n;
        // Every other window only shows close up, where the gaps between the rest would look like metres of blank wall.
        for(const fine of i%5<3 && step>4?[false,true]:[false])for(const s of [-1,1]){
          const z=box.min[2]+span[2]*w.z0+step*(i+(fine?1:.5));
          if(lightNoise(r*2+deck,cabin,s)<.18)continue;
          const hit=flankHit(level,y,z,s);
          // Only on a wall that faces out to that side.
          if(!hit || hit.bare || hit.n[0]*s<.35)continue;
          if(!onWall(decks,hit,y,z,s))continue;
          // No two rooms are lit alike: from a dim lamp to a bright one, some of them whiter.
          const seed=lightNoise(r*4+deck*2+(fine?1:0),i,s),lamp=.45+.55*seed,white=.35*lightNoise(i,r*4+deck*2,s+7);
          lights.push({key:hit.key,p:hit.p,n:hit.n,color:rgb(w.color).map(c=>(c+(1-c)*white)*lamp),kind:'window',size:WINDOW_SIZE,fine,seed});
        }
      }
    }
  });
  (plan.blink??[]).forEach(([where,color,kind],i)=>{
    const at=extremity(parts,where,box);
    if(at)lights.push({key:at.key,p:at.p,n:null,color:rgb(color),kind,side:where==='port'||where==='starboard',size:NAV_SIZE,seed:lightNoise(i,11)});
  });
  return lights;
}

// A wreck, a disabled, crippled, unlit or shrouded ship, and a ship in dock show nothing.
export const lightsPowered=ship=>!!ship && !ship.disabled && !ship.crippled && !ship.unlit && !ship.shrouded && !ship.destroyed &&
  !ship.docked && ship.hull!==0;

// Brightness 0..1 of one light at a moment. Running lights blink slowly. Reduced motion holds the nav lights
// steady and leaves the strobes off: a strobe held at half brightness is a grey ball.
export function lightLevel(kind,seconds,phase,reduced=false){
  if(kind==='window')return 1;
  if(reduced)return kind==='nav'?.85:0;
  if(kind==='nav')return (seconds+phase*2.4)%2.4<1.6?1:.12;
  return (seconds+phase*2)%2<.14?1:0;
}

// `mark` is true for a window that only shows close up (`fine`) or a light on the ship's side (`side`). Windows and the lights on top
// and astern go first, so a far ship keeps its two side lights.
export function distanceFade(kind,metres,mark=false){
  const [from,to]=kind==='window'?(mark?[700,1300]:[1800,3400]):mark?[4000,8000]:[1200,2200];
  return metres<=from?1:metres>=to?0:1-(metres-from)/(to-from);
}

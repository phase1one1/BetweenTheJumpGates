// The breaking of a planet (a `shatter` strike, body-strike.mjs) as numbers: when each stage runs, where the crust parts, where its pieces and its small
// stones go. The client draws from it (apps/client/shatter-plan.mjs, debris-rocks.js) and the sim makes the same places solid (broken-planet.mjs), so what
// a pilot sees is what they hit. No Babylon and no state: everything follows from the strike's age and the direction the beam comes from.
// Directions are unit vectors from the planet's centre.
import {SHATTER_SECONDS} from './body-strike.mjs';

// Seconds after the charge. LINE: the beam is a thin line; COLUMN: it has its full width; FAIL: the cracks open; BREAK: the crust parts.
export const LINE=.2,COLUMN=.5,FAIL=1,BREAK=7,DRIFT=SHATTER_SECONDS-BREAK;
export const PIECES=16,THICKNESS=.27; // the crust's depth at its thickest, in planet radii
export const BEAM_RADIUS=300,SHOCK_SPEED=.3; // metres; planet radii a second
const KICK=DRIFT/.85; // the drift over the seconds in which the blast spends itself
const STILL=.9; // seconds of stillness before the shot
export const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v)),ease=v=>{v=clamp(v);return v*v*(3-2*v);};
export const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
export const unit=v=>{const m=Math.hypot(...v)||1;return v.map(x=>x/m);};

/**
 * The state of the strike at an age, all 0..1 unless noted. flow: how far along the hull the charge has run; charge: the light at the focus;
 * beam: brightness, beamRadius in metres; wound: seconds the beam has burned; crack; bulge; pieces: how far the crust has drifted, null before it
 * parts; heat: glow of the broken rock (1 white-hot, .3 for good); flash: the light that bursts out of every crack as it parts; shock: radius of the
 * front in planet radii, or null.
 */
export function shatterAt(age,charge,{still=false}={}){
  const t=age-charge,filling=clamp(age/Math.max(.1,charge-STILL));
  // The light climbs in four steps, each with a rest, then stands still for a moment.
  const steps=4,at=filling*steps,step=Math.min(steps-1,Math.floor(at)),climbed=(step+ease((at-step)*1.5))/steps;
  const out={t,flow:t<0?filling:1,still:t<0&&age>charge-STILL,charge:t<0?.12*Math.min(1,age)+.88*climbed**1.6:0,beam:0,beamRadius:0,wound:clamp(t,0,BREAK),crack:0,bulge:0,pieces:null,heat:1,flash:flashAt(t-BREAK)*(still?.3:1),shock:null};
  if(t>=0&&t<BREAK+.35){
    const open=ease((t-LINE)/(COLUMN-LINE)),end=1-ease((t-BREAK+.5)/.85);
    out.beam=Math.min(1,t/.06)*end*(still?1:1-.07*Math.sin(t*41)*Math.sin(t*17.3));
    out.beamRadius=(22+(BEAM_RADIUS-22)*open)*(.35+.65*end);
  }
  if(t>FAIL){out.crack=ease((t-FAIL)/(BREAK-FAIL-.6));out.bulge=ease((t-FAIL-2.6)/(BREAK-FAIL-2.6));}
  if(t>=BREAK){
    const since=t-BREAK;
    out.pieces=drifted(since/DRIFT);out.heat=.3+.7*(1-clamp(since/DRIFT))**1.7;
    const front=1+SHOCK_SPEED*since;out.shock=front<5.4?front:null;
  }
  return out;
}
/** The state of the field that stays. */
export const settled=()=>({t:Infinity,flow:0,still:false,charge:0,beam:0,beamRadius:0,wound:BREAK,crack:1,bulge:1,pieces:1,heat:.3,flash:0,shock:null});
/** The burst of light, 0..1, at seconds after the break: it swells in the last tenth of a second before, stands for a third, and falls fast. */
export const flashAt=since=>since<-.12?0:since<.05?ease((since+.12)/.17):since<.32?1:since<4?Math.exp(-(since-.32)*2.1):0;
/** Way made by a piece, 0..1, at a share of the drift: kicked off at the break, more than half of it within two seconds, and it comes to rest without a jerk. */
export const drifted=share=>{const s=clamp(share);return .52*(1-Math.exp(-s*KICK))/(1-Math.exp(-KICK))+.48*(1-(1-s)**2.2);};

/** A frame round the wound: [side, side, wound]. */
export function frameOf(wound){
  const n=unit(wound),a=unit(cross(Math.abs(n[1])>.9?[1,0,0]:[0,1,0],n));
  return [a,cross(n,a),n];
}
// The middles of the pieces: rings round the wound, so that the first cracks run outward from it. The pieces near it are the smallest.
const RINGS=[[5,.52],[6,1.32],[4,2.16],[1,Math.PI]];
export function pieceSites(wound){
  const random=seeded(4102261),frame=frameOf(wound),sites=[];
  for(const [count,angle] of RINGS)for(let i=0,turn=random()*6.283;i<count;i++){
    const around=turn+(i+(random()-.5)*.5)/count*6.283,away=angle>3?angle:angle+(random()-.5)*.3,s=Math.sin(away),c=Math.cos(away);
    sites.push(frame[0].map((_,k)=>frame[0][k]*s*Math.cos(around)+frame[1][k]*s*Math.sin(around)+frame[2][k]*c));
  }
  return sites;
}
/** The place `d` counts as when the crust is shared out, so that the cracks wander. */
export function wander([x,y,z]){
  return [x+.085*Math.sin(5.1*y+1.3)+.05*Math.sin(11.7*z+.4)+.024*Math.sin(27*y+19*z),
    y+.085*Math.sin(4.7*z+2.1)+.05*Math.sin(12.9*x+1.9)+.024*Math.sin(25*z+21*x),
    z+.085*Math.sin(5.6*x+.7)+.05*Math.sin(10.9*y+2.8)+.024*Math.sin(29*x+17*y)];
}
/** Distance from `d` to the nearest place where the crust parts, in planet radii. */
export function crackDistance(sites,d){
  const w=wander(d),near=sites[pieceOf(sites,d)],first=dot(w,near);let least=9;
  for(const site of sites){const apart=near.map((v,i)=>v-site[i]),long=Math.hypot(...apart);if(long>.001)least=Math.min(least,(first-dot(w,site))/long);}
  return least;
}
export function pieceOf(sites,d){
  const w=wander(d);let best=0,most=-9;
  for(let i=0;i<sites.length;i++){const k=dot(w,sites[i]);if(k>most){most=k;best=i;}}
  return best;
}
/** Where each piece goes: {away (unit), far (planet radii), axis (unit), turn (radians)}. Those near the wound go further and turn more. */
export function pieceCourses(sites,wound){
  const random=seeded(9172261),n=unit(wound);
  return sites.map(site=>{
    const near=(1+dot(site,n))/2,helper=unit([random()-.5,random()-.5,random()-.5]),axis=unit(cross(site,helper));
    return {away:site,far:.2+.17*near+.12*random(),axis,turn:(random()<.5?-1:1)*(.3+.5*near)*(.6+.6*random())};
  });
}
/** A piece's place as a rotation (quaternion x,y,z,w about `pivot`) and an offset, both in planet radii. */
export function piecePose(course,state,out={}){
  const gone=state.pieces??0,half=course.turn*gone/2,s=Math.sin(half),off=course.far*gone+.011*state.bulge;
  out.q=[course.axis[0]*s,course.axis[1]*s,course.axis[2]*s,Math.cos(half)];
  const pivot=course.away.map(v=>v*(1-THICKNESS/2)),r=turnBy(out.q,pivot);
  out.p=pivot.map((v,i)=>v-r[i]+course.away[i]*off);
  return out;
}
export function turnBy([x,y,z,w],v){
  const [a,b,c]=v,s=2*(y*c-z*b),t=2*(z*a-x*c),u=2*(x*b-y*a);
  return [a+w*s+(y*u-z*t),b+w*t+(z*s-x*u),c+w*u+(x*t-y*s)];
}

const rough=(d,k)=>Math.sin(9*d[0]+4*d[1]+k)*Math.sin(8*d[1]-5*d[2]+2*k)+.5*Math.sin(23*d[2]+17*d[0]+3*k);
/** How thick the crust is under a direction, in planet radii. */
export const crustDepth=d=>THICKNESS*(.86+.14*rough(d,1.7));
/** How far a point of a piece's wall is pulled toward the piece's middle (a share of the way) at a depth of 0..1. */
export const edgeLean=(piece,d,depth)=>depth?(.05+.05*rough(d,7*depth+piece))*Math.sin(depth*2.2):0;
/** The field turns a little about the planet's axis (radians) as it drifts out, and comes to rest with the pieces: the field that stays stands still. */
export const fieldTurn=since=>{const s=clamp(since/DRIFT);return .006*DRIFT*(1-(1-s)**2);};
/** The molten core's radius, in planet radii: it fills the cracks until the pieces part, then sinks. */
export const coreSize=gone=>{const sunk=clamp(gone/.3);return .985+(.71-.27*gone-.985)*sunk*sunk*(3-2*sunk);};

/**
 * Walks the globe, a sphere of `grid` rows, and finds where the crust parts, in steps. face(piece, corner, corner, ...) gets every flat part of the
 * surface, edge(piece, from, to) every stretch of a piece's own edge; a corner is [x,y,z,u,v]. Returns the partings, [[point, point],...].
 */
export function* walkCrust(sites,{grid=72,face=()=>{},edge=()=>{}}={}){
  const rows=grid,turns=grid*2,seams=[],corners=[],owner=new Uint8Array((rows+1)*(turns+1));
  for(let i=0;i<=rows;i++){
    const down=i/rows*Math.PI;
    for(let j=0;j<=turns;j++){
      const round=j/turns*2*Math.PI,s=Math.sin(down),d=[s*Math.cos(round),Math.cos(down),-s*Math.sin(round)];
      owner[corners.length]=pieceOf(sites,d);corners.push([...d,j/turns,i/rows]);
    }
    if(i%8===7)yield;
  }
  const flat=corner=>unit(corner.slice(0,3));
  // The point of an edge where the crust parts: halving finds it on the wandering line.
  const parts=new Map();
  const partingOf=(a,b)=>{
    const key=a<b?a*65536+b:b*65536+a;let found=parts.get(key);if(found)return found;
    let from=corners[Math.min(a,b)],to=corners[Math.max(a,b)];const mine=owner[Math.min(a,b)];
    for(let k=0;k<7;k++){const mid=from.map((v,n)=>(v+to[n])/2);if(pieceOf(sites,flat(mid))===mine)from=mid;else to=mid;}
    const mid=from.map((v,n)=>(v+to[n])/2);found=[...flat(mid),mid[3],mid[4]];parts.set(key,found);return found;
  };
  // Every parting runs with the same piece on its left, so that what stands on it leans one way all along.
  const part=(a,b,p,q)=>{const s=sites[Math.min(p,q)],left=dot(cross(a.slice(0,3),b.slice(0,3)),s);seams.push(left>0?[a,b]:[b,a]);};
  const triangle=(a,b,c)=>{
    const ids=[a,b,c],own=ids.map(i=>owner[i]),pts=ids.map(i=>corners[i]);
    if(own[0]===own[1]&&own[1]===own[2]){face(own[0],...pts);return;}
    const odd=own[0]===own[1]?2:own[1]===own[2]?0:own[0]===own[2]?1:-1;
    if(odd>=0){
      const q=(odd+1)%3,r=(odd+2)%3,m=partingOf(ids[odd],ids[q]),n=partingOf(ids[odd],ids[r]);
      face(own[odd],pts[odd],m,n);face(own[q],m,pts[q],pts[r],n);
      edge(own[odd],m,n);edge(own[q],n,m);part(m,n,own[odd],own[q]);return;
    }
    const m=[0,1,2].map(k=>partingOf(ids[k],ids[(k+1)%3])),mean=[0,1,2,3,4].map(k=>(m[0][k]+m[1][k]+m[2][k])/3),middle=[...flat(mean),mean[3],mean[4]];
    for(let k=0;k<3;k++){const before=m[(k+2)%3];face(own[k],pts[k],m[k],middle,before);edge(own[k],m[k],middle);edge(own[k],middle,before);part(m[k],middle,own[k],own[(k+1)%3]);}
  };
  for(let i=0;i<rows;i++){
    for(let j=0;j<turns;j++){
      const a=i*(turns+1)+j,b=a+1,c=a+turns+1,e=c+1;
      if(i>0)triangle(a,b,c);
      if(i<rows-1)triangle(b,e,c);
    }
    if(i%3===2)yield;
  }
  return seams;
}

// Slabs of crust torn loose at the edges, whose place follows from how far the pieces have gone, so that they rest in the field.
export const SLABS=150,SLAB_REST=1.62; // how many, and how far out one may come to rest
const add=(a,b,k=1)=>a.map((v,i)=>v+b[i]*k);
export const somewhere=random=>unit([random()-.5,random()-.5,random()-.5].map(v=>v||.01));
export const around=(random,axis,open)=>{const [a,b,n]=frameOf(axis),turn=random()*6.283,s=Math.sin(open),c=Math.cos(open);return n.map((v,i)=>v*c+a[i]*s*Math.cos(turn)+b[i]*s*Math.sin(turn));};
export const seamPoint=(seams,random)=>{const [m,n]=seams[Math.floor(random()*seams.length)%seams.length];return unit([0,1,2].map(i=>m[i]+n[i]));};
/** Slabs, the largest first: {from, way, far, size (half its length), axis, turn, seed}. */
export function layoutSlabs(seams,wound,count=SLABS,seed=2911){
  const random=seeded(seed),out=[];
  for(let i=0;i<count;i++){
    const size=.0085+.125*(1-i/count)**2.9*(.8+.4*random()),small=1-Math.min(1,size/.13),from=i%5===0?around(random,wound,.3+.35*random()):seamPoint(seams,random);
    const way=unit(add(from,somewhere(random),.55)),far=.17+.14*random()+.33*small*random();
    out.push({from:from.map(v=>v*(1-size*.35)),way,far:Math.min(far,SLAB_REST-1-size),size,axis:somewhere(random),turn:(random()<.5?-1:1)*(1.2+random()*(1.5+6*small)),seed:random()});
  }
  return out;
}
/** The shape of one slab, broken rock: a ball with planes cut off it and a rough skin, stretched along `axes` by `stretch` (planet radii). reach(p): how far
 * out its skin is in a direction of the ball. */
export function slabShape(slab){
  const s=slab.seed*50,[side,cross_,up]=frameOf(slab.from),long=.6+.35*Math.sin(s*3.1),flat=.3+.16*Math.sin(s*1.7);
  const cuts=[0,1,2,3,4,5,6].map(k=>({n:unit([Math.sin(s+k*2.4),.7*Math.sin(s*1.9+k*1.7),Math.cos(s*1.3+k*3.1)]),d:.55+.25*Math.abs(Math.sin(s*2.3+k))}));
  return {axes:[side,up,cross_],stretch:[slab.size,slab.size*flat,slab.size*long],reach(p){
    let r=1+.1*Math.sin(7*p[0]+s)*Math.sin(6*p[2]+2*s)+.06*Math.sin(15*p[1]+13*p[0]+s);
    for(const {n,d} of cuts){const k=p[0]*n[0]+p[1]*n[1]+p[2]*n[2];if(k*r>d)r=d/k;}
    return r;
  }};
}
/** A slab is drawn small at first and has its full size once the pieces have parted. */
export const slabScale=gone=>Math.min(1,.3+gone*9);

export const CHUNKS=300,HOT_CHUNKS=40,VARIANTS=3,CORE_END=.21;// CORE_END: core radius at the end, in planet radii
export const seeded=seed=>()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};

// {dx,dy,dz} unit direction, speed, shell (0.5..1), spin, size in metres, variant, hot.
export function layoutChunks(radius,{count=CHUNKS,hot=HOT_CHUNKS,variants=VARIANTS,seed=5150}={}){
  const rnd=seeded(seed),out=[];
  for(let i=0;i<count+hot;i++){
    const isHot=i>=count,u=rnd()*2-1,theta=rnd()*Math.PI*2,s=Math.sqrt(1-u*u);
    const size=isHot?radius*(.006+rnd()*.012):radius*(.005+.05*rnd()*rnd()*rnd());
    out.push({dx:s*Math.cos(theta),dy:u,dz:s*Math.sin(theta),speed:.5+rnd()*.5,shell:.5+rnd()*.5,spin:rnd()*6,size,variant:Math.floor(rnd()*variants)%variants,hot:isHot});
  }
  return out;
}
// Distance from the core centre, in metres, for shell progress `grown` (0..1, eased). Pieces start inside the core and end clear of it.
export function chunkDistance(chunk,grown,radius){
  if(chunk.hot)return radius*(CORE_END+.07+chunk.size/radius*1.5+.3*chunk.speed*grown);
  return radius*(.3+(.12+chunk.shell*.9)*chunk.speed*grown)+chunk.size;
}
export function chunkScale(chunk,grown){return chunk.size*(.6+.4*grown);}
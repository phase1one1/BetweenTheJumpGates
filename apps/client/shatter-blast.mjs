// What a breaking planet throws out, as numbers (no Babylon, so it runs in Node tests): vents along the partings and out of the wound, fans of glowing
// rock and fire from each vent, and slabs of crust torn loose at the edges. shatter-blast-view.js draws it. All lengths are planet radii.
// The fans live for seconds and follow from the age of the break; a slab's place follows from how far the pieces have gone, so it rests in the field.
import {seeded} from './body-strike-layout.js';
import {frameOf,unit} from './shatter-plan.mjs';

export const VENTS=72,EMBERS=16,FIRES=4,SLABS=150,SLAB_REST=1.62; // per break; per vent; per vent; per break; how far out a slab may come to rest
const add=(a,b,k=1)=>a.map((v,i)=>v+b[i]*k),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const somewhere=random=>unit([random()-.5,random()-.5,random()-.5].map(v=>v||.01));
const around=(random,axis,open)=>{const [a,b,n]=frameOf(axis),turn=random()*6.283,s=Math.sin(open),c=Math.cos(open);return n.map((v,i)=>v*c+a[i]*s*Math.cos(turn)+b[i]*s*Math.sin(turn));};
const seamPoint=(seams,random)=>{const [m,n]=seams[Math.floor(random()*seams.length)%seams.length];return unit([0,1,2].map(i=>m[i]+n[i]));};

/** Where the inside comes out: {from, way, power 0..1, spread}. Most of it leaves the wound; its far side and the partings share the rest. */
export function blastVents(seams,wound,count=VENTS,seed=60317){
  const random=seeded(seed),far=wound.map(v=>-v),out=[];
  for(let i=0;i<count;i++){
    const share=i/count,kind=share<.32?'wound':share<.46?'far':'seam';
    const from=kind==='wound'?around(random,wound,.42*random()**.6):kind==='far'?around(random,far,.4*random()**.6):seamPoint(seams,random);
    const middle=kind==='wound'?wound:far;
    // Out of the wound the fans open like a crown; elsewhere they lean a little to one side.
    const way=kind==='seam'?unit(add(from,somewhere(random),.42)):unit(add(add(from,from,.1),add(from,middle,-1),2.1));
    out.push({kind,from,way,power:kind==='wound'?.75+.25*random():kind==='far'?.6+.25*random():.34+.36*random(),spread:.1+.16*random()});
  }
  return out;
}
/** Glowing stones of the fans: {from, way, speed, size, delay, life, hot, seed}. */
export function layoutEmbers(vents,per=EMBERS,seed=8123){
  const random=seeded(seed),out=[];
  // Vent after vent in every round, so that a shorter list still has every fan.
  for(let k=0;k<per;k++)for(const vent of vents)out.push({from:unit(add(vent.from,somewhere(random),.03)),way:unit(add(vent.way,somewhere(random),vent.spread)),
    speed:vent.power*(.22+1.05*random()**1.4),size:.0014+.0072*random()**3.5,delay:.55*random()**2,life:4+7*random(),hot:random(),seed:random()});
  return out;
}
/** Rays of light along the partings: {from, way (unit), long, wide (half its width), seed}. They lean a little to either side. */
export function layoutRays(seams,per=2,seed=5521){
  const random=seeded(seed),out=[];
  for(const [m,n] of seams)for(let k=0;k<per;k++){
    const share=random(),from=unit([0,1,2].map(i=>m[i]+(n[i]-m[i])*share));
    out.push({from,way:unit(add(from,somewhere(random),.3*random())),long:.22+.62*random()**1.8,wide:.018+.034*random(),seed:random()});
  }
  return out;
}
/** Fire and smoke behind them, larger and slower. */
export function layoutFires(vents,per=FIRES,seed=4407){
  const random=seeded(seed),out=[];
  for(let k=0;k<per;k++)for(const vent of vents)out.push({from:unit(add(vent.from,somewhere(random),.05)),way:unit(add(vent.way,somewhere(random),vent.spread*1.2)),
    speed:vent.power*(.1+.62*random()),size:(.035+.085*random()**1.5)*(.7+.6*vent.power),delay:.8*random()**2,life:3.6+5.5*random(),hot:random(),seed:random()});
  return out;
}
/** Way made after `t` seconds by something thrown at `speed`: fast, then slower and slower. BRAKE is the shader's too. */
export const BRAKE=.6;
export const thrownFar=(speed,t)=>speed*(1-Math.exp(-BRAKE*Math.max(0,t)))/BRAKE;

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
const GOLD=(1+Math.sqrt(5))/2;
const CORNERS=[[-1,GOLD,0],[1,GOLD,0],[-1,-GOLD,0],[1,-GOLD,0],[0,-1,GOLD],[0,1,GOLD],[0,-1,-GOLD],[0,1,-GOLD],[GOLD,0,-1],[GOLD,0,1],[-GOLD,0,-1],[-GOLD,0,1]].map(unit);
const FACES=[[0,11,5],[0,5,1],[0,1,7],[0,7,10],[0,10,11],[1,5,9],[5,11,4],[11,10,2],[10,7,6],[7,1,8],[3,9,4],[3,4,2],[3,2,6],[3,6,8],[3,8,9],[4,9,5],[2,4,11],[6,2,10],[8,6,7],[9,8,1]];
/** The facets of one slab: triangles of three corners in planet radii round its own middle, lying in the crust as it did before the break. */
export function slabFacets(slab,detail){
  let faces=FACES.map(face=>face.map(i=>CORNERS[i]));
  for(let k=0;k<detail;k++)faces=faces.flatMap(([a,b,c])=>{const m=unit(add(a,b)),n=unit(add(b,c)),o=unit(add(c,a));return [[a,m,o],[m,b,n],[o,n,c],[m,n,o]];});
  const s=slab.seed*50,[side,cross_,up]=frameOf(slab.from),long=.6+.35*Math.sin(s*3.1),flat=.3+.16*Math.sin(s*1.7);
  // Broken rock: planes cut off the ball, then a rough skin.
  const cuts=[0,1,2,3,4,5,6].map(k=>({n:unit([Math.sin(s+k*2.4),.7*Math.sin(s*1.9+k*1.7),Math.cos(s*1.3+k*3.1)]),d:.55+.25*Math.abs(Math.sin(s*2.3+k))}));
  const shaped=p=>{
    let r=1+.1*Math.sin(7*p[0]+s)*Math.sin(6*p[2]+2*s)+.06*Math.sin(15*p[1]+13*p[0]+s);
    for(const {n,d} of cuts){const k=p[0]*n[0]+p[1]*n[1]+p[2]*n[2];if(k*r>d)r=d/k;}
    const x=p[0]*r*slab.size,y=p[1]*r*slab.size*flat,z=p[2]*r*slab.size*long;
    return side.map((v,i)=>v*x+up[i]*y+cross_[i]*z);
  };
  return faces.map(face=>{
    const [a,b,c]=face.map(shaped),n=unit(cross(add(b,a,-1),add(c,a,-1))),out=n[0]*a[0]+n[1]*a[1]+n[2]*a[2]<0;
    return out?{corners:[a,c,b],normal:n.map(v=>-v)}:{corners:[a,b,c],normal:n};
  });
}

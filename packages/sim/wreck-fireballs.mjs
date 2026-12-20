// Geometry and timing of the visible fireballs. Smoke, cold fragments and the
// expanding pressure front are separate from the lingering heat.
export const REACTOR_FIRE_LIFE=2;
export const CAPITAL_FIREBALL_LIFE=2.65;
export const CAPITAL_FIRE_LIFE=4.27;
export const REACTOR_SPARKS_PER_LOBE=8;
const DEBRIS_DRAW_COUNT=8;
const clamp=t=>Math.min(1,Math.max(0,t));
const easeOut=t=>1-Math.exp(-4.5*t);

export function wreckRandom(id){
  let state=(id|0)^0x6ac137;
  return ()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
}

export function reactorFireballs(boxes,blastClass,random){
  const count=({light:5,medium:7,heavy:9,capital:12})[blastClass]??6;
  return Array.from({length:count},(_,i)=>{
    const az=i*2.4+random()*.55,z=1-2*(i+.5)/count,s=Math.sqrt(1-z*z);
    const box=boxes[Math.floor((i+.5)/count*boxes.length)];
    const vent=[box.x+(random()-.5)*box.hx,box.y+box.hy,box.z+(random()-.5)*box.hz];
    return {vent,dir:[s*Math.cos(az),z,s*Math.sin(az)],angle:random()*6.28,
      delay:i===0?0:.04+random()*.53,travel:.075+random()*.22,size:.067+random()*.087,life:.86+random()*.74};
  });
}

export function capitalFireballs(boxes,random){
  const keel=[...boxes].sort((a,b)=>a.z-b.z),walkUp=random()<.5;
  const pops=Array.from({length:12},(_,i)=>{
    const at12=(walkUp?i:11-i)/11,box=keel[Math.min(keel.length-1,Math.floor(at12*keel.length))];
    const at=[box.x+(random()-.5)*box.hx*1.6,box.y+box.hy*(random()<.6?1:-.4),box.z+(random()-.5)*box.hz*1.6];
    return {at,delay:-2.9+i*.22+random()*.2,size:.14+random()*.20,angle:random()*6.3};
  });
  const lobes=Array.from({length:8},(_,i)=>{
    const z=random()*2-1,a=random()*6.28,s=Math.sqrt(1-z*z);
    return {dir:[s*Math.cos(a),z*.8,s*Math.sin(a)],origin:1+i*3%11,
      size:.42+random()*.43,reach:.65+random()*.85,delay:(i<4?0:.36*(i-3))+random()*.18,angle:random()*6.3};
  });
  return {pops,lobes,walkUp};
}

// A circular section approximates the bright part of each elongated flame
// billboard. Shrink with visible intensity so faint edges cannot burn ships.
export function hotWreckLobes(hit,boxes){
  const random=wreckRandom(hit.id),reactor=reactorFireballs(boxes,hit.blastClass,random);
  const capital=hit.blastClass==='capital';
  const flames=reactor.map(p=>({...p,limit:capital?p.delay+p.life:Math.min(REACTOR_FIRE_LIFE,p.delay+p.life)}));
  if(!capital)return flames;
  // The discharge spray consumes a fixed number of draws before capital
  // rupture placement. Match it even when simulating without any particles.
  const draws=reactor.length*REACTOR_SPARKS_PER_LOBE*DEBRIS_DRAW_COUNT;
  for(let i=0;i<draws;i++)random();
  const {pops,lobes}=capitalFireballs(boxes,random);
  return flames.concat(lobes.map(l=>({...l,vent:pops[l.origin].at,capital:true,life:CAPITAL_FIREBALL_LIFE,limit:l.delay+CAPITAL_FIREBALL_LIFE})));
}

export function flameBubble(hit,lobe,age){
  const t=clamp((age-lobe.delay)/lobe.life);
  if(lobe.capital){
    const burst=hit.radius*(hit.hullId==='vorlon-planet-killer'?1.18:1);
    const span=burst*lobe.size*(.12+1.34*easeOut(t*1.5));
    return {travel:burst*lobe.reach*easeOut(t),radius:span*Math.sqrt((1.31-.36*t)*(.61+.34*t))*.8*(1-t)**.62};
  }
  const span=hit.blastRadius*lobe.size*(.12+1.37*(1-Math.exp(-6*t)));
  return {travel:hit.blastRadius*lobe.travel*(1-Math.exp(-3*t)),radius:span*Math.sqrt((1.41-.51*t)*(.57+.55*t))*.8*(1-t)**.54};
}

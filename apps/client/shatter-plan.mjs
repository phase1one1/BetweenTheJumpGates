// The breaking of a planet (a `shatter` strike, packages/sim/body-strike.mjs) as numbers: when each stage runs, where the crust parts and where its
// pieces go. No Babylon, so it runs in Node tests. Everything follows from the strike's age and the direction the beam comes from, so that every
// pilot sees the same break, at whatever age they join. shatter-view.js draws it. Directions are unit vectors from the planet's centre.
import {SHATTER_SECONDS} from '../../packages/sim/body-strike.mjs';
import {seeded} from './body-strike-layout.js';

// Seconds after the charge. LINE: the beam is a thin line; COLUMN: it has its full width; FAIL: the cracks open; BREAK: the crust parts.
export const LINE=.2,COLUMN=.5,FAIL=1,BREAK=7,DRIFT=SHATTER_SECONDS-BREAK;
export const PIECES=16,THICKNESS=.27; // the crust's depth at its thickest, in planet radii
export const BEAM_RADIUS=300,SHOCK_SPEED=.3; // metres; planet radii a second
const KICK=DRIFT/.85; // the drift over the seconds in which the blast spends itself
const STILL=.9; // seconds of stillness before the shot
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v)),ease=v=>{v=clamp(v);return v*v*(3-2*v);};
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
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
  const t=cross([x,y,z],v).map(k=>2*k),u=cross([x,y,z],t);
  return v.map((k,i)=>k+w*t[i]+u[i]);
}

/**
 * Cuts the globe into its pieces, in steps. The globe is Babylon's own sphere (`grid` rows, the same turns and texture places), so a piece can wear
 * the planet's own material and lie exactly where the planet did.
 * Returns {outer:[{positions,normals,uvs,indices}], crust:{positions,normals,data,indices,outerIndices}} in planet radii: `outer` is each piece's
 * surface, `crust` all pieces in one: the walls and the undersides (indices) and the surface once more (outerIndices). data: piece, and depth 0..1 or, on the surface, the distance to the nearest parting.
 * ranges: where each piece's indices start and how many they are. `seams` are the partings, piece by piece of line: [[point, point],...].
 */
export function* cutCrust(wound,{grid=72,sites=pieceSites(wound)}={}){
  const rows=grid,turns=grid*2,outer=sites.map(()=>({positions:[],normals:[],uvs:[],indices:[],at:new Map()}));
  const crust={positions:[],normals:[],data:[],indices:[],outerIndices:[],ranges:[]},edges=sites.map(()=>[]),seams=[];
  const corners=[],owner=new Uint8Array((rows+1)*(turns+1));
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
  const put=(piece,p)=>{
    const o=outer[piece],key=p.map(v=>Math.round(v*1e5)).join();let index=o.at.get(key);
    if(index===undefined){index=o.positions.length/3;o.at.set(key,index);o.positions.push(p[0],p[1],p[2]);o.normals.push(p[0],p[1],p[2]);o.uvs.push(p[3],p[4]);}
    return index;
  };
  const face=(piece,...points)=>{for(let k=2;k<points.length;k++){const t=[put(piece,points[0]),put(piece,points[k-1]),put(piece,points[k])];if(t[0]!==t[1]&&t[1]!==t[2]&&t[0]!==t[2])outer[piece].indices.push(...t);}};
  // Every parting runs with the same piece on its left, so that what stands on it leans one way all along.
  const part=(a,b,p,q)=>{const s=sites[Math.min(p,q)],left=dot(cross(a.slice(0,3),b.slice(0,3)),s);seams.push(left>0?[a,b]:[b,a]);};
  const triangle=(a,b,c)=>{
    const ids=[a,b,c],own=ids.map(i=>owner[i]),pts=ids.map(i=>corners[i]);
    if(own[0]===own[1]&&own[1]===own[2]){face(own[0],...pts);return;}
    const odd=own[0]===own[1]?2:own[1]===own[2]?0:own[0]===own[2]?1:-1;
    if(odd>=0){
      const q=(odd+1)%3,r=(odd+2)%3,m=partingOf(ids[odd],ids[q]),n=partingOf(ids[odd],ids[r]);
      face(own[odd],pts[odd],m,n);face(own[q],m,pts[q],pts[r],n);
      edges[own[odd]].push([m,n]);edges[own[q]].push([n,m]);part(m,n,own[odd],own[q]);return;
    }
    const m=[0,1,2].map(k=>partingOf(ids[k],ids[(k+1)%3])),mean=[0,1,2,3,4].map(k=>(m[0][k]+m[1][k]+m[2][k])/3),middle=[...flat(mean),mean[3],mean[4]];
    for(let k=0;k<3;k++){const before=m[(k+2)%3];face(own[k],pts[k],m[k],middle,before);edges[own[k]].push([m[k],middle],[middle,before]);part(m[k],middle,own[k],own[(k+1)%3]);}
  };
  for(let i=0;i<rows;i++){
    for(let j=0;j<turns;j++){
      const a=i*(turns+1)+j,b=a+1,c=a+turns+1,e=c+1;
      if(i>0)triangle(a,b,c);
      if(i<rows-1)triangle(b,e,c);
    }
    if(i%3===2)yield;
  }
  // Thickness: walls down the partings, rough and leaning inward, and an uneven underside.
  const add=(p,n,piece,depth)=>{crust.positions.push(...p);crust.normals.push(...n);crust.data.push(piece,depth);return crust.positions.length/3-1;};
  const rough=(d,k)=>Math.sin(9*d[0]+4*d[1]+k)*Math.sin(8*d[1]-5*d[2]+2*k)+.5*Math.sin(23*d[2]+17*d[0]+3*k);
  const DEPTHS=[0,.1,.3,.62,1],deep=d=>1-THICKNESS*(.86+.14*rough(d,1.7));
  // A point of the piece at a depth: pulled toward the piece's middle, or the walls of two pieces would lie in one plane.
  const inside=(piece,d,depth)=>{
    const lean=depth?(.05+.05*rough(d,7*depth+piece))*Math.sin(depth*2.2):0,q=unit(d.slice(0,3).map((v,k)=>v+(sites[piece][k]-v)*lean));
    const r=1-(1-deep(d))*depth;return q.map(v=>v*r);
  };
  for(let piece=0;piece<sites.length;piece++){
    const first=crust.indices.length;
    for(const [m,n] of edges[piece]){
      if(Math.hypot(m[0]-n[0],m[1]-n[1],m[2]-n[2])<1e-5)continue;
      const row=DEPTHS.map(depth=>[inside(piece,m,depth),inside(piece,n,depth)]);
      for(let k=1;k<row.length;k++){
        const [a,b]=row[k-1],[c,d]=row[k],across=b.map((v,i)=>v-a[i]),down=c.map((v,i)=>v-a[i]);
        const normal=unit(cross(across,down)),out=dot(normal,a.map((v,i)=>v-sites[piece][i]))<0?normal.map(v=>-v):normal;
        const at=[add(a,out,piece,DEPTHS[k-1]),add(b,out,piece,DEPTHS[k-1]),add(c,out,piece,DEPTHS[k]),add(d,out,piece,DEPTHS[k])];
        crust.indices.push(at[0],at[1],at[2],at[1],at[3],at[2]);
      }
    }
    const {positions,indices}=outer[piece],below=[],above=[];
    for(let i=0;i<positions.length;i+=3){
      const d=[positions[i],positions[i+1],positions[i+2]];
      above.push(add(d,d,piece,crackDistance(sites,d)));below.push(add(inside(piece,d,1),d.map(v=>-v),piece,1));
      if(i%900===897)yield;
    }
    for(let i=0;i<indices.length;i+=3){
      crust.outerIndices.push(above[indices[i]],above[indices[i+1]],above[indices[i+2]]);
      crust.indices.push(below[indices[i]],below[indices[i+2]],below[indices[i+1]]);
    }
    crust.ranges.push([first,crust.indices.length-first]);
    delete outer[piece].at;
    yield;
  }
  return {outer,crust,sites,seams};
}

/** Rock and vapour thrown out: `count` puffs, {way, speed (radii a second), size (radii), delay, life (seconds), hot, seed}, from the wound or from the partings. */
export function layoutPuffs(wound,count,{wide=false,seed=771}={}){
  const random=seeded(seed),[a,b,n]=frameOf(wound),out=[];
  for(let i=0;i<count;i++){
    const around=random()*6.283,open=wide?Math.acos(1-2*random()):.16+.8*random()**.8,s=Math.sin(open),c=Math.cos(open);
    out.push({way:a.map((_,k)=>a[k]*s*Math.cos(around)+b[k]*s*Math.sin(around)+n[k]*c),speed:wide?.03+.11*random()**2:.05+.13*random()**1.6,
      size:wide?.12+.24*random():.045+.12*random()**1.6,delay:wide?random()*1.6:random()*5.6,life:wide?8+7*random():5+5*random(),hot:random(),seed:random()});
  }
  return out;
}

// The breaking of a planet as the client draws it: its layout in time and space is packages/sim/shatter-layout.mjs, shared with the sim; this file cuts the
// globe into the pieces and lays out what is thrown out. No Babylon, so it runs in Node tests. shatter-view.js draws it.
import {cross,crustDepth,dot,edgeLean,frameOf,pieceSites,seeded,crackDistance,unit,walkCrust} from '../../packages/sim/shatter-layout.mjs';
export * from '../../packages/sim/shatter-layout.mjs';

/**
 * Cuts the globe into its pieces, in steps. The globe is Babylon's own sphere (`grid` rows, the same turns and texture places), so a piece can wear
 * the planet's own material and lie exactly where the planet did.
 * Returns {outer:[{positions,normals,uvs,indices}], crust:{positions,normals,data,indices,outerIndices}} in planet radii: `outer` is each piece's
 * surface, `crust` all pieces in one: the walls and the undersides (indices) and the surface once more (outerIndices). data: piece, and depth 0..1 or, on the surface, the distance to the nearest parting.
 * ranges: where each piece's indices start and how many they are. `seams` are the partings, piece by piece of line: [[point, point],...].
 */
export function* cutCrust(wound,{grid=72,sites=pieceSites(wound)}={}){
  const outer=sites.map(()=>({positions:[],normals:[],uvs:[],indices:[],at:new Map()}));
  const crust={positions:[],normals:[],data:[],indices:[],outerIndices:[],ranges:[]},edges=sites.map(()=>[]);
  const put=(piece,p)=>{
    const o=outer[piece],key=p.map(v=>Math.round(v*1e5)).join();let index=o.at.get(key);
    if(index===undefined){index=o.positions.length/3;o.at.set(key,index);o.positions.push(p[0],p[1],p[2]);o.normals.push(p[0],p[1],p[2]);o.uvs.push(p[3],p[4]);}
    return index;
  };
  const face=(piece,...points)=>{for(let k=2;k<points.length;k++){const t=[put(piece,points[0]),put(piece,points[k-1]),put(piece,points[k])];if(t[0]!==t[1]&&t[1]!==t[2]&&t[0]!==t[2])outer[piece].indices.push(...t);}};
  const seams=yield* walkCrust(sites,{grid,face,edge:(piece,m,n)=>edges[piece].push([m,n])});
  // Thickness: walls down the partings, rough and leaning inward, and an uneven underside.
  const add=(p,n,piece,depth)=>{crust.positions.push(...p);crust.normals.push(...n);crust.data.push(piece,depth);return crust.positions.length/3-1;};
  const DEPTHS=[0,.1,.3,.62,1];
  // A point of the piece at a depth: pulled toward the piece's middle, or the walls of two pieces would lie in one plane.
  const inside=(piece,d,depth)=>{
    const lean=edgeLean(piece,d,depth),q=unit(d.slice(0,3).map((v,k)=>v+(sites[piece][k]-v)*lean));
    const r=1-crustDepth(d)*depth;return q.map(v=>v*r);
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

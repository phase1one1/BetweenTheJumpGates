const axes=['x','y','z'];
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const sub=(a,b)=>a.map((v,i)=>v-b[i]);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const position=p=>axes.map(k=>p[k]);
const angles=['yaw','pitch','roll'];
const wrapped=v=>Math.atan2(Math.sin(v),Math.cos(v));
function frame(p) {
  const [y,t,r]=angles.map(k=>p[k] || 0);
  const cy=Math.cos(y),sy=Math.sin(y),ct=Math.cos(t),st=Math.sin(t),cr=Math.cos(r),sr=Math.sin(r);
  return [[cy*cr+sy*st*sr,-ct*sr,-sy*cr+cy*st*sr],
    [cy*sr-sy*st*cr,ct*cr,-sy*sr-cy*st*cr],[sy*ct,st,cy*ct]];
}
const rotate=(v,basis)=>axes.map((_,i)=>v[0]*basis[0][i]+v[1]*basis[1][i]+v[2]*basis[2][i]);
export function localContactPoint(pose,point) {
  const delta=sub(position(point),position(pose));
  return frame(pose).map(axis=>dot(delta,axis));
}
export function hullDistance(ship,point,boxes){
  const position=localContactPoint(ship,point);
  return Math.min(...boxes.map(box=>{
    const delta=sub(position,[box.x,box.y,box.z]);
    const distances=frame(box).map((axis,i)=>Math.max(0,Math.abs(dot(delta,axis))-[box.hx,box.hy,box.hz][i]));
    return Math.hypot(...distances);
  }));
}
const radiusCache=new WeakMap();
export function hullBound(boxes) {
  if (!radiusCache.has(boxes)) radiusCache.set(boxes,Math.max(0,...boxes.map(b=>
    Math.hypot(b.x,b.y,b.z)+Math.hypot(b.hx,b.hy,b.hz))));
  return radiusCache.get(boxes);
}

const poseCache=new WeakMap();
function boxesAt(boxes,pose) {
  const cached=poseCache.get(boxes);
  if(cached && angles.every(k=>pose[k]===cached.pose[k])) return cached.oriented;
  const basis=frame(pose);
  const oriented=boxes.map(b=>{
    const axes=frame(b).map(v=>rotate(v,basis));
    const extent=i=>b.hx*Math.abs(axes[0][i])+b.hy*Math.abs(axes[1][i])+b.hz*Math.abs(axes[2][i]);
    return {center:rotate(position(b),basis),axes,half:[b.hx,b.hy,b.hz],radius:Math.hypot(b.hx,b.hy,b.hz),
      ex:extent(0),ey:extent(1),ez:extent(2)};
  });
  poseCache.set(boxes,{pose,oriented});
  return oriented;
}
function support(box,n) {
  return box.half.reduce((sum,h,i)=>sum+h*Math.abs(dot(box.axes[i],n)),0);
}
// Local envelopes include the orientation of each box. The radial maximum
// of a box is at a corner, including for long swept wings and angled fins.
const localExtents=new WeakMap();
export function hullExtents(boxes){
  let extents=localExtents.get(boxes);
  if(extents)return extents;
  let x=0,y=0,z=0,radius=0,transverse=0;
  for(const box of boxes){
    const basis=frame(box);
    for(let corner=0;corner<8;corner++){
      const [dx,dy,dz]=rotate([corner&1?box.hx:-box.hx,corner&2?box.hy:-box.hy,corner&4?box.hz:-box.hz],basis);
      const a=Math.abs(box.x+dx),b=Math.abs(box.y+dy),c=Math.abs(box.z+dz);
      x=Math.max(x,a);y=Math.max(y,b);z=Math.max(z,c);
      radius=Math.max(radius,Math.hypot(a,b,c));transverse=Math.max(transverse,Math.hypot(a,b));
    }
  }
  extents=Object.freeze({x,y,z,radius,transverse});
  localExtents.set(boxes,extents);
  return extents;
}
// Sweep all fifteen separating axes. The normal points out of B toward A.
// For initial overlap, use the shallowest separating plane.
function sweepBoxes(a,b,start,travel,pad) {
  // Reject distant pairs without allocating vectors. Keep the original
  // distance comparison near contact so grazing collisions resolve identically.
  const x=start[0]+a.center[0]-b.center[0],y=start[1]+a.center[1]-b.center[1],z=start[2]+a.center[2]-b.center[2];
  // Inflating all three local half-extents by pad covers the SAT margin on
  // every axis. The projection of that extra cube is at most sqrt(3)*pad.
  const margin=2*pad+1e-5;
  if(Math.abs(x)>a.ex+b.ex+Math.abs(travel[0])+margin ||
     Math.abs(y)>a.ey+b.ey+Math.abs(travel[1])+margin ||
     Math.abs(z)>a.ez+b.ez+Math.abs(travel[2])+margin)return null;
  const speedSq=dot(travel,travel);
  const nearest=speedSq ? Math.max(0,Math.min(1,-(x*travel[0]+y*travel[1]+z*travel[2])/speedSq)) : 0;
  const dx=x+nearest*travel[0],dy=y+nearest*travel[1],dz=z+nearest*travel[2],r=a.radius+b.radius+pad;
  if(dx*dx+dy*dy+dz*dz>r*r*1.000000000001||Math.hypot(dx,dy,dz)>r)return null;
  const center=[x,y,z];
  let enter=-Infinity,exit=1,entryNormal,overlap=Infinity,overlapNormal;
  const normals=[...a.axes,...b.axes];
  for (const x of a.axes) for (const y of b.axes) normals.push(cross(x,y));
  for (const axis of normals) {
    const magnitude=Math.hypot(...axis);
    if (magnitude<1e-8) continue;
    const n=axis.map(v=>v/magnitude),width=support(a,n)+support(b,n)+pad;
    const offset=dot(center,n),velocity=dot(travel,n);
    const depth=width-Math.abs(offset);
    if (depth<overlap) {
      overlap=depth;
      overlapNormal=n.map(v=>v*(Math.sign(offset) || -Math.sign(velocity) || 1));
    }
    if (Math.abs(velocity)<1e-10) {
      if(depth<0) return null;
      continue;
    }
    const t1=(-width-offset)/velocity,t2=(width-offset)/velocity;
    if (Math.min(t1,t2)>enter) {
      enter=Math.min(t1,t2);
      entryNormal=n.map(v=>-Math.sign(velocity)*v);
    }
    exit=Math.min(exit,Math.max(t1,t2));
    if (exit<Math.max(0,enter)) return null;
  }
  return enter<=0 ? {time:0,normal:overlapNormal,depth:Math.max(0,overlap)} :
    {time:enter,normal:entryNormal,depth:0};
}

// Avoid transient vector allocations for clearly separated swept envelopes.
function separated(a0,a1,b0,b1,r){
  return ((a0.x-b0.x>r && a1.x-b1.x>r)||(b0.x-a0.x>r && b1.x-a1.x>r)||
          (a0.y-b0.y>r && a1.y-b1.y>r)||(b0.y-a0.y>r && b1.y-a1.y>r)||
          (a0.z-b0.z>r && a1.z-b1.z>r)||(b0.z-a0.z>r && b1.z-a1.z>r));
}
export function compoundSweep(a0,a1,aBoxes,b0,b1,bBoxes) {
  const ra=hullBound(aBoxes),rb=hullBound(bBoxes);
  if(separated(a0,a1,b0,b1,ra+rb+1e-6))return null;
  const start=sub(position(a0),position(b0)),end=sub(position(a1),position(b1)),delta=sub(end,start);
  const lengthSq=dot(delta,delta),closest=lengthSq ? Math.max(0,Math.min(1,-dot(start,delta)/lengthSq)) : 0;
  if (Math.hypot(...start.map((v,i)=>v+closest*delta[i]))>ra+rb) return null;
  const turn=(p,q)=>angles.map(k=>wrapped((q[k] || 0)-(p[k] ?? 0)));
  const da=turn(a0,a1),db=turn(b0,b1);
  const arc=ds=>ds.reduce((sum,v)=>sum+Math.abs(v),0);
  // Midpoint boxes enclose the rotating boxes throughout each short interval
  // when expanded by the maximum angular displacement of any vertex.
  const motion=arc(da)*ra+arc(db)*rb;
  const count=Math.max(1,Math.min(64,Math.ceil(motion/.3))),pad=motion/(2*count);
  const pose=(q,ds,t)=>Object.fromEntries(angles.map((k,i)=>[k,(q[k] || 0)-ds[i]*(1-t)]));
  const travel=delta.map(v=>v/count);
  for (let step=0;step<count;step++) {
    const mid=(step+.5)/count;
    const aa=boxesAt(aBoxes,pose(a1,da,mid)),bb=boxesAt(bBoxes,pose(b1,db,mid));
    const relative=start.map((v,i)=>v+travel[i]*step);
    let first=null;
    for (const a of aa) for (const b of bb) {
      const hit=sweepBoxes(a,b,relative,travel,pad);
      if (hit && (!first || hit.time<first.time || (hit.time===first.time && hit.depth>first.depth))) first=hit;
    }
    if (first) return {...first,time:(step+first.time)/count};
  }
  return null;
}
// Exact entry of a segment into a box rounded by a projectile radius. Between
// slab boundaries the squared distance to the box is a single quadratic.
function roundedEntry(from,step,half,radius) {
  const cuts=[0,1];
  for (let i=0;i<3;i++) if (step[i]) for (const face of [-half[i],half[i]]) {
    const t=(face-from[i])/step[i];
    if (t>0 && t<1) cuts.push(t);
  }
  cuts.sort((a,b)=>a-b);
  for (let j=1;j<cuts.length;j++) {
    const lo=cuts[j-1],hi=cuts[j],mid=(lo+hi)/2;
    let a=0,b=0,c=-radius*radius;
    for (let i=0;i<3;i++) {
      const p=from[i]+step[i]*mid;
      if(Math.abs(p)<=half[i]) continue;
      const offset=from[i]+step[i]*lo-Math.sign(p)*half[i];
      a+=step[i]*step[i]; b+=offset*step[i]; c+=offset*offset;
    }
    if(c<=1e-10) return lo;
    if(a && b<0 && b*b>=a*c) {
      const t=c/(-b+Math.sqrt(b*b-a*c));
      if(lo+t<=hi+1e-12) return Math.min(1,lo+t);
    }
  }
  return Infinity;
}

export function projectileSweep(from,to,b0,b1,boxes,radius) {
  const r=hullBound(boxes);
  if(separated(from,to,b0,b1,r+radius+1e-6))return Infinity;
  const start=sub(position(from),position(b0)),end=sub(position(to),position(b1)),delta=sub(end,start);
  const lengthSq=dot(delta,delta),closest=lengthSq ? Math.max(0,Math.min(1,-dot(start,delta)/lengthSq)) : 0;
  if (Math.hypot(...start.map((v,i)=>v+delta[i]*closest))>r+radius) return Infinity;
  const turns=angles.map(k=>wrapped((b1[k] || 0)-(b0[k] ?? 0)));
  const motion=turns.reduce((s,v)=>s+Math.abs(v)*r,0);
  const count=Math.max(1,Math.min(64,Math.ceil(motion/.3)));
  const travel=delta.map(v=>v/count);
  for (let step=0;step<count;step++) {
    const mid=(step+.5)/count;
    const pose=Object.fromEntries(angles.map((k,i)=>[k,(b1[k] || 0)-turns[i]*(1-mid)]));
    const relative=start.map((v,i)=>v+travel[i]*step);
    let first=Infinity;
    for(const box of boxesAt(boxes,pose)) {
      const p=sub(relative,box.center);
      first=Math.min(first,roundedEntry(box.axes.map(n=>dot(n,p)),box.axes.map(n=>dot(n,travel)),box.half,radius+motion/(2*count)));
    }
    if(Number.isFinite(first)) return (step+first)/count;
  }
  return Infinity;
}

// Treat the rock as a moving sphere against the ship's actual compound hull.
// Recover the surface normal at entry, including corners and off-center wings.
export function asteroidSweep(ship0,ship,boxes,rock0,rock) {
  const time=projectileSweep(rock0,rock,ship0,ship,boxes,rock.radius);
  if (!Number.isFinite(time)) return null;
  const pose=Object.fromEntries(angles.map(k=>[k,(ship0[k] || 0)+time*wrapped((ship[k] || 0)-(ship0[k] || 0))]));
  const point=axes.map(k=>rock0[k]-ship0[k]+time*((rock[k]-rock0[k])-(ship[k]-ship0[k])));
  let closest=Infinity, normal;
  for (const box of boxesAt(boxes,pose)) {
    const local=box.axes.map(axis=>dot(sub(point,box.center),axis));
    const offset=local.map((value,i)=>Math.sign(value)*Math.max(0,Math.abs(value)-box.half[i]));
    let distance=Math.hypot(...offset);
    if (distance>0) {
      if (distance>=closest) continue;
      normal=rotate(offset.map(value=>-value/distance),box.axes);
    } else {
      const gaps=local.map((value,i)=>box.half[i]-Math.abs(value));
      const face=gaps.indexOf(Math.min(...gaps));
      distance=-gaps[face];
      if (distance>=closest) continue;
      normal=box.axes[face].map(value=>-value*(Math.sign(local[face]) || 1));
    }
    closest=distance;
  }
  return {time,normal,depth:Math.max(0,rock.radius-closest)};
}

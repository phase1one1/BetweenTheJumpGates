import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData.js';
import {finish} from './build-queue.js';

// Shared station kit (station models plan 2.1, showcase batch 2026-12-05). A merged-geometry builder and the parametric
// station parts every archetype and hero recipe is built from. Built in game metres; local +Z is the berth face (the
// port's departure side). Geometry goes straight into one vertex buffer per (frame, material), so a station costs one
// draw call per material per frame (static root, rotating drum or ring). Babylon 5 keeps its own builder in station.js
// (owner 2026-12-05: not touched); the builder below started as a copy of its makeBuilder, with a transform stack added
// so any part can be placed, turned and mirrored (vertical spires, angled spars, berth arms).

export const seeded=seed=>()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
export const vsub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
export const vadd=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
export const vscale=(a,s)=>[a[0]*s,a[1]*s,a[2]*s];
export const vcross=(u,w)=>[u[1]*w[2]-u[2]*w[1],u[2]*w[0]-u[0]*w[2],u[0]*w[1]-u[1]*w[0]];
export const vdot=(u,w)=>u[0]*w[0]+u[1]*w[1]+u[2]*w[2];
export const vunit=v=>{const l=Math.hypot(v[0],v[1],v[2])||1;return [v[0]/l,v[1]/l,v[2]/l];};

// 3x3 row-major rotations. basis(x,y,z) maps local axes to the given world axes (columns).
export const IDENT=[1,0,0,0,1,0,0,0,1];
export const rotX=a=>{const c=Math.cos(a),s=Math.sin(a);return [1,0,0,0,c,-s,0,s,c];};
export const rotY=a=>{const c=Math.cos(a),s=Math.sin(a);return [c,0,s,0,1,0,-s,0,c];};
export const rotZ=a=>{const c=Math.cos(a),s=Math.sin(a);return [c,-s,0,s,c,0,0,0,1];};
export const basis=(x,y,z)=>[x[0],y[0],z[0],x[1],y[1],z[1],x[2],y[2],z[2]];
export const mmul=(A,B)=>{const C=new Array(9);for(let r=0;r<3;r++)for(let c=0;c<3;c++)C[3*r+c]=A[3*r]*B[c]+A[3*r+1]*B[3+c]+A[3*r+2]*B[6+c];return C;};
// Local Z turned to world +Y (lathe about the vertical): x stays, local y goes to world -Z.
export const UPRIGHT=basis([1,0,0],[0,0,-1],[0,1,0]);
// A basis whose local Z runs along dir (for beams, tubes, tanks along any axis).
export function alongBasis(dir,upHint=[0,1,0]){
  const z=vunit(dir);let x=vcross(upHint,z);if(Math.hypot(...x)<1e-6)x=vcross([1,0,0],z);x=vunit(x);
  return basis(x,vcross(z,x),z);
}

export function makeStationBuilder(scene){
  const frames=new Map();
  let M=IDENT,T=[0,0,0],S=1;const stack=[];
  const P=p=>[(M[0]*p[0]+M[1]*p[1]+M[2]*p[2])*S+T[0],(M[3]*p[0]+M[4]*p[1]+M[5]*p[2])*S+T[1],(M[6]*p[0]+M[7]*p[1]+M[8]*p[2])*S+T[2]];
  const R=n=>[M[0]*n[0]+M[1]*n[1]+M[2]*n[2],M[3]*n[0]+M[4]*n[1]+M[5]*n[2],M[6]*n[0]+M[7]*n[1]+M[8]*n[2]];
  // Child placement: p -> parent(rot * p * s + t).
  function push(rot=IDENT,t=[0,0,0],s=1){stack.push([M,T,S]);const nt=P(t);M=mmul(M,rot);T=nt;S*=s;}
  function pop(){[M,T,S]=stack.pop();}
  function at(rot,t,s,fn){push(rot,t,s);try{fn();}finally{pop();}}
  const group=(frame,mat)=>{
    if(!frames.has(frame))frames.set(frame,new Map());
    const m=frames.get(frame);if(!m.has(mat))m.set(mat,{p:[],n:[],uv:[],i:[]});return m.get(mat);
  };
  const vert=(g,p,n,uv)=>{g.p.push(...P(p));const w=R(n);g.n.push(...w);g.uv.push(uv[0],uv[1]);return g.p.length/3-1;};
  // Babylon's face normal is (p1-p2) x (p3-p2); wind each triangle so it agrees with the wanted (local) outward normal.
  const faceN=(g,a,b,c)=>{const Q=g.p,ax=Q[3*a]-Q[3*b],ay=Q[3*a+1]-Q[3*b+1],az=Q[3*a+2]-Q[3*b+2],
    cx=Q[3*c]-Q[3*b],cy=Q[3*c+1]-Q[3*b+1],cz=Q[3*c+2]-Q[3*b+2];return [ay*cz-az*cy,az*cx-ax*cz,ax*cy-ay*cx];};
  function quadIdx(g,a,b,c,d,out){
    const o=R(out),n1=faceN(g,a,b,c),n2=faceN(g,a,c,d),n=vdot(n1,n1)>vdot(n2,n2)?n1:n2;
    if(vdot(n,o)>=0)g.i.push(a,b,c,a,c,d);else g.i.push(a,c,b,a,d,c);
  }
  // Six-faced solid from corner(sx,sy,sz); flat faces, UVs in local units / tile. open: no sy = -1 face.
  function hexa(frame,mat,corner,tile=4,open=false){
    const g=group(frame,mat),C={};let cx=0,cy=0,cz=0;
    for(const sx of [-1,1])for(const sy of [-1,1])for(const sz of [-1,1]){const v=corner(sx,sy,sz);C[sx+','+sy+','+sz]=v;cx+=v[0]/8;cy+=v[1]/8;cz+=v[2]/8;}
    for(const s of [-1,1])for(const f of [[[s,-1,-1],[s,1,-1],[s,1,1],[s,-1,1]],[[-1,s,-1],[1,s,-1],[1,s,1],[-1,s,1]],[[-1,-1,s],[1,-1,s],[1,1,s],[-1,1,s]]]){
      if(open&&f.every(k=>k[1]===-1))continue;
      const q=f.map(k=>C[k.join(',')]);
      const d1=vsub(q[2],q[0]),d2=vsub(q[3],q[1]);let n=vcross(d1,d2);
      const fc=[0,1,2].map(i=>(q[0][i]+q[1][i]+q[2][i]+q[3][i])/4),out=[fc[0]-cx,fc[1]-cy,fc[2]-cz];
      const l=Math.hypot(...n);if(l<1e-9)continue;n=n.map(v=>v/l*(vdot(n,out)<0?-1:1));
      const e1=Math.hypot(...vsub(q[1],q[0]))/tile,e2=Math.hypot(...vsub(q[3],q[0]))/tile;
      // Offset UVs by the face position so neighbouring blocks do not repeat the same texture corner.
      const u0=(fc[0]+fc[2]*.37)/tile,v0=(fc[1]+fc[2]*.61)/tile;
      const uv=[[u0,v0],[u0+e1,v0],[u0+e1,v0+e2],[u0,v0+e2]];
      const idx=q.map((p,k)=>vert(g,p,n,uv[k]));
      quadIdx(g,...idx,n);
    }
  }
  const box=(frame,mat,[x,y,z],[w,h,d],angle=0,tile)=>{const c=Math.cos(angle),s=Math.sin(angle);
    hexa(frame,mat,(sx,sy,sz)=>{const a=sx*w/2,b=sy*h/2;return [x+a*c-b*s,y+a*s+b*c,z+sz*d/2];},tile);};
  // Radial block about Z at angle a: radial span [r0,r1], tangential widths, axial span (outer end may differ).
  const radial=(frame,mat,a,[r0,r1],[w0,w1],[z0,z1],[z0b,z1b]=[z0,z1],off=0,open=false,tile=4)=>{const c=Math.cos(a),s=Math.sin(a);
    hexa(frame,mat,(sx,sy,sz)=>{const r=sy<0?r0:r1,t=off+sx*(sy<0?w0:w1)/2,z=sz<0?(sy<0?z0:z0b):(sy<0?z1:z1b);return [r*c-t*s,r*s+t*c,z];},tile,open);};
  // Beam between two points, cross-section w x h (h along the up hint's perpendicular).
  function beam(frame,mat,a,b,w,h=w,up=[0,1,0],tile=4){
    const d=vsub(b,a),z=vunit(d);let x=vcross(up,z);if(Math.hypot(...x)<1e-6)x=vcross([1,0,0],z);x=vunit(x);const y=vcross(z,x);
    hexa(frame,mat,(sx,sy,sz)=>{const o=sz<0?a:b;return [o[0]+x[0]*sx*w/2+y[0]*sy*h/2,o[1]+x[1]*sx*w/2+y[1]*sy*h/2,o[2]+x[2]*sx*w/2+y[2]*sy*h/2];},tile);
  }
  // Lathe about local Z from [z,r] points; each segment gets its own rings, smoothed across gentle bends.
  function lathe(frame,mat,prof,seg,{vOf,uRep=4,tile=4,arc=[0,2*Math.PI]}={}){
    const g=group(frame,mat),s=[0];
    for(let j=1;j<prof.length;j++)s.push(s[j-1]+Math.hypot(prof[j][0]-prof[j-1][0],prof[j][1]-prof[j-1][1]));
    const N=[];for(let j=0;j<prof.length-1;j++){const dz=prof[j+1][0]-prof[j][0],dr=prof[j+1][1]-prof[j][1],l=Math.hypot(dz,dr);N.push(l>1e-9?[-dr/l,dz/l]:null);}
    const blend=(a,b)=>{if(!a||!b||a[0]*b[0]+a[1]*b[1]<Math.cos(.62))return a;const n=[a[0]+b[0],a[1]+b[1]],l=Math.hypot(...n);return [n[0]/l,n[1]/l];};
    for(let j=0;j<N.length;j++){
      if(!N[j])continue;
      let pj=j-1;while(pj>=0&&!N[pj])pj--;let nj=j+1;while(nj<N.length&&!N[nj])nj++;
      const ends=[[j,blend(N[j],N[pj])],[j+1,blend(N[j],N[nj])]];
      const rMean=Math.max(.5,(prof[j][1]+prof[j+1][1])/2),uWrap=vOf?uRep:Math.max(1,Math.round((arc[1]-arc[0])*rMean/tile));
      const base=g.p.length/3;
      for(const [k,n] of ends)for(let i=0;i<=seg;i++){
        const a=arc[0]+(arc[1]-arc[0])*i/seg,c=Math.cos(a),si=Math.sin(a),[z,r]=prof[k];
        vert(g,[r*c,r*si,z],[n[1]*c,n[1]*si,n[0]],[i/seg*uWrap,vOf?vOf(s[k]):s[k]/tile]);
      }
      for(let i=0;i<seg;i++){
        const a=base+i,b=base+i+1,c=base+seg+2+i,d=base+seg+1+i,mid=arc[0]+(arc[1]-arc[0])*(i+.5)/seg;
        quadIdx(g,a,b,c,d,[N[j][1]*Math.cos(mid),N[j][1]*Math.sin(mid),N[j][0]]);
      }
    }
    return s;
  }
  // Flat polygon [[a,b],...] extruded by thickness; place(a,b,t) maps to local 3D. UV: (a,b) / size.
  function slab(frame,mat,poly,thick,place,[ua,ub]=[4,4]){
    const g=group(frame,mat),n=poly.length;
    let cx=0,cy=0;for(const [a,b] of poly){cx+=a/n;cy+=b/n;}
    for(const t of [-1,1]){
      const c=place(cx,cy,t*thick/2),o=place(cx,cy,0),nn=vunit(vsub(c,o));
      const ctr=vert(g,c,nn,[cx/ua,cy/ub]),ring=poly.map(([a,b])=>vert(g,place(a,b,t*thick/2),nn,[a/ua,b/ub]));
      for(let k=0;k<n;k++){const A=ring[k],B=ring[(k+1)%n];if(vdot(faceN(g,ctr,A,B),R(nn))>=0)g.i.push(ctr,A,B);else g.i.push(ctr,B,A);}
    }
    for(let k=0;k<n;k++){
      const [a0,b0]=poly[k],[a1,b1]=poly[(k+1)%n],q=[place(a0,b0,-thick/2),place(a1,b1,-thick/2),place(a1,b1,thick/2),place(a0,b0,thick/2)];
      const out=vsub(place((a0+a1)/2,(b0+b1)/2,0),place(cx,cy,0));
      let nrm=vcross(vsub(q[1],q[0]),vsub(q[3],q[0]));const l=Math.hypot(...nrm)||1;nrm=nrm.map(v=>v/l*(vdot(nrm,out)<0?-1:1));
      const len=Math.hypot(...vsub(q[1],q[0]));
      const idx=q.map((p,i)=>vert(g,p,nrm,[[a0/ua,0],[a0/ua+len/ua,0],[a0/ua+len/ua,thick/ub],[a0/ua,thick/ub]][i]));
      quadIdx(g,...idx,nrm);
    }
  }
  // Raw flat quad (4 local points, wound to face the local direction out) and a convex fan.
  function quad(frame,mat,q,out,uvs){
    const g=group(frame,mat);let n=vcross(vsub(q[2],q[0]),vsub(q[3],q[1]));const l=Math.hypot(...n);if(l<1e-9)return;
    n=n.map(v=>v/l*(vdot(n,out)<0?-1:1));const idx=q.map((p,k)=>vert(g,p,n,uvs[k]));quadIdx(g,...idx,n);
  }
  function fan(frame,mat,pts,out,tile=4){
    const g=group(frame,mat),n=vunit(out),c=pts.reduce((a,p)=>vadd(a,vscale(p,1/pts.length)),[0,0,0]);
    const uvOf=p=>[(p[0]+p[2]*.3)/tile,(p[1]+p[2]*.7)/tile],ci=vert(g,c,n,uvOf(c)),ring=pts.map(p=>vert(g,p,n,uvOf(p)));
    for(let k=0;k<ring.length;k++){const A=ring[k],Bq=ring[(k+1)%ring.length];if(vdot(faceN(g,ci,A,Bq),R(n))>=0)g.i.push(ci,A,Bq);else g.i.push(ci,Bq,A);}
  }
  // Flat-shaded triangle soup: pts [[x,y,z]], faces [[a,b,c]], wound outward from the centroid ctr (rocks, shards).
  function tris(frame,mat,pts,faces,ctr=[0,0,0],tile=6){
    const g=group(frame,mat);
    for(const f of faces){const q=f.map(i=>pts[i]);let n=vcross(vsub(q[1],q[0]),vsub(q[2],q[0]));const l=Math.hypot(...n);if(l<1e-9)continue;
      const fc=vscale(vadd(vadd(q[0],q[1]),q[2]),1/3);n=n.map(v=>v/l*(vdot(n,vsub(fc,ctr))<0?-1:1));
      const ax=Math.abs(n[0])>Math.abs(n[1])&&Math.abs(n[0])>Math.abs(n[2])?[1,2]:Math.abs(n[1])>Math.abs(n[2])?[0,2]:[0,1];
      const idx=q.map(p=>vert(g,p,n,[p[ax[0]]/tile,p[ax[1]]/tile]));
      if(vdot(faceN(g,idx[0],idx[1],idx[2]),R(n))>=0)g.i.push(...idx);else g.i.push(idx[0],idx[2],idx[1]);}
  }
  // Smooth surface from rows of points with per-vertex local normals: P[i][j], N[i][j], UV[i][j]; quads (i,j)..(i+1,j+1).
  function grid(frame,mat,P,N,UV){
    const g=group(frame,mat),idx=P.map((row,i)=>row.map((p,j)=>vert(g,p,N[i][j],UV[i][j])));
    for(let i=0;i<P.length-1;i++)for(let j=0;j<P[i].length-1;j++)
      quadIdx(g,idx[i][j],idx[i][j+1],idx[i+1][j+1],idx[i+1][j],vadd(vadd(N[i][j],N[i][j+1]),vadd(N[i+1][j],N[i+1][j+1])));
  }
  function stats(){let tris=0,groups=0;for(const byMat of frames.values())for(const g of byMat.values())if(g.i.length){tris+=g.i.length/3;groups++;}return {tris,groups};}
  // One mesh a step; build() makes them all at once.
  function* buildSteps(){
    const meshes=[];
    for(const [frame,byMat] of frames)for(const [mat,g] of byMat){
      if(!g.i.length)continue;
      const data=new VertexData();data.positions=g.p;data.normals=g.n;data.uvs=g.uv;data.indices=g.i;
      const mesh=new Mesh(mat.name,scene);data.applyToMesh(mesh);
      mesh.material=mat;mesh.parent=frame;mesh.isPickable=false;meshes.push(mesh);
      yield;
    }
    frames.clear();
    return meshes;
  }
  return {hexa,box,radial,beam,lathe,slab,quad,fan,tris,grid,push,pop,at,stats,build:()=>finish(buildSteps()),buildSteps};
}

// Icosphere (subdivided icosahedron) as {pts, faces}, unit radius.
export function icosphere(sub=2){
  const t=(1+Math.sqrt(5))/2;let pts=[[-1,t,0],[1,t,0],[-1,-t,0],[1,-t,0],[0,-1,t],[0,1,t],[0,-1,-t],[0,1,-t],[t,0,-1],[t,0,1],[-t,0,-1],[-t,0,1]].map(vunit);
  let faces=[[0,11,5],[0,5,1],[0,1,7],[0,7,10],[0,10,11],[1,5,9],[5,11,4],[11,10,2],[10,7,6],[7,1,8],[3,9,4],[3,4,2],[3,2,6],[3,6,8],[3,8,9],[4,9,5],[2,4,11],[6,2,10],[8,6,7],[9,8,1]];
  for(let s=0;s<sub;s++){const mid=new Map(),nf=[];
    const m=(a,b)=>{const k=a<b?a+','+b:b+','+a;if(!mid.has(k)){pts.push(vunit(vscale(vadd(pts[a],pts[b]),.5)));mid.set(k,pts.length-1);}return mid.get(k);};
    for(const [a,b,c] of faces){const ab=m(a,b),bc=m(b,c),ca=m(c,a);nf.push([a,ab,ca],[b,bc,ab],[c,ca,bc],[ab,bc,ca]);}
    faces=nf;}
  return {pts,faces};
}

// Asteroid anchor (mining, Mokafa): a seeded, noise-displaced icosphere with craters, flat-shaded. Returns the radius fn.
export function rockAnchor(K,frame,radius,seed,{mat,stretch=[1.15,.85,1]}={}){
  const {B,m}=K,r=seeded(seed),{pts,faces}=icosphere(3),bumps=[];
  for(let i=0;i<14;i++)bumps.push([vunit([r()-.5,r()-.5,r()-.5]),(r()-.4)*.32,.4+r()*.6]);
  const craters=[];for(let i=0;i<6;i++)craters.push([vunit([r()-.5,r()-.5,r()-.5]),.25+r()*.2]);
  const disp=p=>{let h=1;for(const [d,a,w] of bumps)h+=a*Math.max(0,vdot(p,d)-1+w)/w;
    for(const [d,w] of craters){const c=vdot(p,d);if(c>1-w*w*.5){const q=(c-(1-w*w*.5))/(w*w*.5);h-=.12*Math.sin(q*Math.PI)*(q<.75?1:-.4);}}
    return h*(1+(r()-.5)*.05);};
  const P=pts.map(p=>{const h=disp(p)*radius;return [p[0]*h*stretch[0],p[1]*h*stretch[1],p[2]*h*stretch[2]];});
  B.tris(frame,mat||m.rock||m.dark,P,faces,[0,0,0],10);
  return P;
}

// ---------------------------------------------------------------------------------------------------------------
// Parametric parts. Each takes the build context K = {B, m (kit materials), kit (palette and style), r (seeded rng)}
// and a frame (the static root or a rotating node). Positions are in the current builder transform.

// Chamfered rectangle (octagon) outline, for modules, heads and hubs.
export const chamferRect=(w,h,c)=>[[-w/2+c,-h/2],[w/2-c,-h/2],[w/2,-h/2+c],[w/2,h/2-c],[w/2-c,h/2],[-w/2+c,h/2],[-w/2,h/2-c],[-w/2,-h/2+c]];

// Pressurised module along local Z: chamfered block, a trim collar at each end, a window strip on both flanks and a hatch.
export function module(K,frame,[x,y,z],[w,h,d],{chamfer=.18,mat,windows=true,collars=true}={}){
  const {B,m}=K,c=Math.min(w,h)*chamfer;
  B.slab(frame,mat||m.hull,chamferRect(w,h,c),d,(a,b,t)=>[x+a,y+b,z+t],[4,4]);
  if(collars)for(const s of [-1,1])B.slab(frame,m.trim,chamferRect(w+.8,h+.8,c+.3),Math.min(1.6,d*.12),(a,b,t)=>[x+a,y+b,z+s*(d/2-Math.min(1.6,d*.12)/2-.4)+t],[4,4]);
  if(windows)for(const s of [-1,1])B.box(frame,m.glow,[x+s*(w/2+.05),y+h*.12,z],[.2,Math.max(.5,h*.07),d*.62]);
  B.box(frame,m.dark,[x,y+h/2+.1,z+d*.18],[w*.32,.4,d*.2]);
}

// Capsule tank along local Z (refinery, water, reaction mass) with trim bands.
export function tank(K,frame,r,len,{bands=3,mat}={}){
  const {B,m}=K,prof=[[-len/2-r*.75,0]];
  for(let i=1;i<=4;i++){const a=i/4*Math.PI/2;prof.push([-len/2-r*.75*Math.cos(a),r*Math.sin(a)]);}
  prof.push([len/2,r]);for(let i=1;i<=4;i++){const a=i/4*Math.PI/2;prof.push([len/2+r*.75*Math.sin(a),r*Math.cos(a)]);}
  B.lathe(frame,mat||m.hull,prof,20,{tile:6});
  for(let i=0;i<bands;i++){const z=-len/2+len*(i+.5)/bands;B.lathe(frame,m.trim,[[z-.7,r-.1],[z-.7,r+.35],[z+.7,r+.35],[z+.7,r-.1]],20,{tile:4});}
}

// Square lattice truss from a to b: four longerons, a frame ring each bay and one diagonal per face per bay.
export function truss(K,frame,a,b,width,bays,{bar=1.1,mat,ringMat}={}){
  const {B,m}=K,z=vunit(vsub(b,a)),bs=alongBasis(z),x=[bs[0],bs[3],bs[6]],y=[bs[1],bs[4],bs[7]],L=Math.hypot(...vsub(b,a)),h=width/2;
  const pt=(t,sx,sy)=>vadd(vadd(vadd(a,vscale(z,t)),vscale(x,sx*h)),vscale(y,sy*h));
  const C=[[-1,-1],[1,-1],[1,1],[-1,1]];
  for(const [sx,sy] of C)B.beam(frame,mat||m.trim,pt(0,sx,sy),pt(L,sx,sy),bar,bar,y);
  for(let k=0;k<=bays;k++){const t=L*k/bays;for(let i=0;i<4;i++){const [ax,ay]=C[i],[bx,by]=C[(i+1)%4];B.beam(frame,ringMat||m.dark,pt(t,ax,ay),pt(t,bx,by),bar*.8,bar*.8,z);}}
  for(let k=0;k<bays;k++){const t0=L*k/bays,t1=L*(k+1)/bays;for(let i=0;i<4;i++){const [ax,ay]=C[i],[bx,by]=C[(i+1)%4];
    if((k+i)%2)B.beam(frame,ringMat||m.dark,pt(t0,ax,ay),pt(t1,bx,by),bar*.6,bar*.6,z);else B.beam(frame,ringMat||m.dark,pt(t0,bx,by),pt(t1,ax,ay),bar*.6,bar*.6,z);}}
}

// Toothed (EarthForce) or bolted-plate (Drazi) rib ring about Z, proud of a skin of radius r.
export function ribRing(K,frame,z,r,{width=2.2,height=1.4,teeth=64,style='toothed',mat}={}){
  const {B,m}=K,M=mat||m.trim;
  B.lathe(frame,M,[[z-width/2,r-.3],[z-width/2,r+height*.6],[z+width/2,r+height*.6],[z+width/2,r-.3]],64,{tile:4});
  if(style==='toothed')for(let i=0;i<teeth;i++){const a=(i+.5)*2*Math.PI/teeth;B.radial(frame,M,a,[r+height*.55,r+height],[2*Math.PI*r/teeth*.55,2*Math.PI*r/teeth*.45],[z-width/2+.2,z+width/2-.2],undefined,0,true);}
  else for(let i=0;i<teeth/2;i++){const a=(i+.5)*4*Math.PI/teeth;B.radial(frame,m.dark,a,[r+height*.55,r+height*.85],[.9,.9],[z-width/2-.5,z+width/2+.5],undefined,0,true);}
}

// Collector or radiator fin: a framed panel from root (r0) to tip (r1) in the local XY plane at angle a about Z.
export function collectorFin(K,frame,a,[r0,r1],[z0,z1],{mat,thick=.8,taper=.55}={}){
  const {B,m}=K,len=r1-r0,ch=z1-z0,zc=(z0+z1)/2,poly=[[0,-ch/2],[len*.12,-ch/2],[len,-ch*taper/2],[len,ch*taper/2],[len*.12,ch/2],[0,ch/2]];
  B.at(rotZ(a),[0,0,0],1,()=>{
    B.slab(frame,mat||m.collector,poly,thick,(u,v,t)=>[r0+u,t,zc+v],[len,ch]);
    // Frame: edge beams and two cross ribs.
    const e=(p,q)=>B.beam(frame,m.trim,[r0+p[0],0,zc+p[1]],[r0+q[0],0,zc+q[1]],1.1,1.4);
    for(let i=0;i<poly.length;i++)if(i!==poly.length-1)e(poly[i],poly[i+1]);
    for(const f of [.4,.72])e([len*f,-ch/2*(1-(1-taper)*f)],[len*f,ch/2*(1-(1-taper)*f)]);
    B.box(frame,m.dark,[r0-1,0,zc],[4,3,ch*.7]);
  });
}

// Babylon 5 and 4 style heat radiator (B3, replaces blue solar-cell fins on EarthForce yards): a framed hull-plated
// panel with dark radiator slats on both faces, an accent spine stripe and an armoured root block.
export function radiatorFin(K,frame,a,[r0,r1],[z0,z1],{taper=.78,thick=1.4,mat}={}){
  const {B,m}=K,len=r1-r0,n=Math.max(3,Math.round(len/6)),zc=(z0+z1)/2;
  collectorFin(K,frame,a,[r0,r1],[z0,z1],{mat:mat||m.hull,taper,thick});
  B.at(rotZ(a),[0,0,0],1,()=>{
    for(let k=1;k<n;k++){const x=r0+k*len/n,hc=Math.max(1,(z1-z0)/2*(1-(1-taper)*k/n)-1.6);
      for(const y of [thick/2+.25,-thick/2-.25])B.beam(frame,m.dark,[x,y,zc-hc],[x,y,zc+hc],.8,.5);}
    B.box(frame,m.accent,[r0+len*.5,0,zc],[len*.86,thick+.5,1.6]);
    B.box(frame,m.trim,[r0+2,0,zc],[5,thick+3,(z1-z0)*.8]);
  });
}

// Smooth swept tube along a polyline (organic tendrils, Shadow spines): a ring of seg vertices per point with radius
// radii[i] (times flat along the normal), smooth normals; ends capped where the radius is above 0.3 m.
export function tube(K,frame,mat,pts,radii,{seg=10,side=[0,1,0],flat=1,tile=8,caps=true}={}){
  const {B}=K,n=pts.length,P=[],N=[],UV=[],wrap=Math.max(1,Math.round(2*Math.PI*Math.max(...radii)/tile));let s=0;
  for(let i=0;i<n;i++){
    const d=vunit(vsub(pts[Math.min(i+1,n-1)],pts[Math.max(i-1,0)]));
    let sd=vsub(side,vscale(d,vdot(side,d)));if(Math.hypot(...sd)<1e-6)sd=vcross(d,[1,0,0]);sd=vunit(sd);const nn=vcross(d,sd);
    if(i)s+=Math.hypot(...vsub(pts[i],pts[i-1]));
    const rr=radii[i],rx=Math.max(rr,1e-3),ry=Math.max(rr*flat,1e-3),row=[],nr=[],uv=[];
    for(let j=0;j<=seg;j++){const a=j/seg*2*Math.PI,c=Math.cos(a),si=Math.sin(a);
      row.push(vadd(pts[i],vadd(vscale(sd,c*rr),vscale(nn,si*rr*flat))));nr.push(vunit(vadd(vscale(sd,c/rx),vscale(nn,si/ry))));uv.push([j/seg*wrap,s/tile]);}
    P.push(row);N.push(nr);UV.push(uv);
  }
  B.grid(frame,mat,P,N,UV);
  if(caps){if(radii[0]>.3)B.fan(frame,mat,P[0].slice(0,seg),vsub(pts[0],pts[1]),tile);if(radii[n-1]>.3)B.fan(frame,mat,P[n-1].slice(0,seg),vsub(pts[n-1],pts[n-2]),tile);}
}

// Thick faceted blade (Minbari Sharlin and Yedor language): a hexagonal lens section swept along pts, width ws[i] along
// side and thickness ts[i], flat facets, root cap; glowing seams on both edges and the two upper ridge lines.
export function facetBlade(K,frame,pts,ws,ts,side,{mat,seamMat,seams=true,ridge=.45}={}){
  const {B,m}=K,M=mat||m.hull,n=pts.length,secs=[];
  for(let i=0;i<n;i++){const d=vunit(vsub(pts[Math.min(i+1,n-1)],pts[Math.max(i-1,0)])),s=vunit(vsub(side,vscale(d,vdot(side,d)))),nn=vcross(d,s),w=ws[i]/2,t=ts[i]/2,p=pts[i];
    const at=(u,v)=>vadd(p,vadd(vscale(s,u),vscale(nn,v)));secs.push([at(-w,0),at(-w*ridge,t),at(w*ridge,t),at(w,0),at(w*ridge,-t),at(-w*ridge,-t)]);}
  for(let i=0;i<n-1;i++){const a=secs[i],b=secs[i+1],c=vscale(vadd(vadd(a[0],a[3]),vadd(b[0],b[3])),.25);
    for(let k=0;k<6;k++){const q=[a[k],a[(k+1)%6],b[(k+1)%6],b[k]],mid=vscale(vadd(vadd(q[0],q[1]),vadd(q[2],q[3])),.25);
      B.quad(frame,M,q,vsub(mid,c),[[k*1.5,i*.5],[k*1.5+1.5,i*.5],[k*1.5+1.5,i*.5+.5],[k*1.5,i*.5+.5]]);}}
  B.fan(frame,M,secs[0],vsub(pts[0],pts[1]));
  if(seams)for(let i=0;i<n-1;i++)for(const k of [0,3,1,2])B.beam(frame,seamMat||m.glow,secs[i][k],secs[i+1][k],.32,.32);
  return secs;
}

// Beacon: a lamp on a short stub. Mast: a braced lattice pole with lamps and a small dish.
export function mast(K,frame,base,h,{dir=[0,1,0],lamp=true}={}){
  const {B,m}=K,u=vunit(dir),top=vadd(base,vscale(u,h));
  B.beam(frame,m.dark,base,top,.7,.7);
  for(let k=1;k<4;k++){const p=vadd(base,vscale(u,h*k/4));B.beam(frame,m.trim,vadd(p,vscale(alongArm(u),1.6)),vsub(p,vscale(alongArm(u),1.6)),.35,.35,u);}
  if(lamp)B.box(frame,m.beacon,top,[1.4,1.4,1.4]);
  return top;
}
const alongArm=u=>Math.abs(u[1])>.9?[1,0,0]:vunit(vcross(u,[0,1,0]));

// Parabolic dish facing local +Z at the current transform, on a short feed boom.
export function dish(K,frame,r,{mat}={}){
  const {B,m}=K,prof=[];for(let i=0;i<=5;i++){const t=i/5;prof.push([r*.35*t*t,r*t]);}
  B.lathe(frame,mat||m.hull,[[r*.35+.4,r],...prof.slice().reverse().map(([z,rr])=>[z+.4,rr]),[.4,0]],20,{tile:4});
  B.lathe(frame,m.dark,prof,20,{tile:4});
  B.beam(frame,m.dark,[0,0,0],[0,0,r*.8],.5,.5);B.box(frame,m.trim,[0,0,r*.85],[1.2,1.2,1.4]);
  B.lathe(frame,m.dark,[[-r*.3,r*.15],[0,r*.15]],8,{tile:4});
}

// Defense turret pod (EarthForce grid, Narn blister): a low turret on a base ring, twin barrels toward local +Z.
export function turretPod(K,frame,s=1){
  const {B,m}=K;
  B.at(UPRIGHT,[0,0,0],1,()=>B.lathe(frame,m.dark,[[-.4*s,3.6*s],[.4*s,3.6*s],[.6*s,2.6*s]],12,{tile:4}));
  B.at(UPRIGHT,[0,0,0],1,()=>B.lathe(frame,m.hull,[[.6*s,0],[.6*s,2.6*s],[1.6*s,2.4*s],[2.4*s,1.4*s],[2.6*s,0]],12,{tile:4}));
  for(const x of [-.6,.6])B.box(frame,m.dark,[x*s,1.6*s,2.2*s],[.45*s,.45*s,4.2*s]);
}

// Dock arm along local +X from the origin: box girder with a truss keel, approach lamps, and a clamp cradle at the tip
// opening toward local +Z (the berth side). Returns the cradle centre.
export function dockArm(K,frame,len,{w=5,h=4,cradle=14,mat,lampEvery=6}={}){
  const {B,m}=K;
  B.box(frame,mat||m.hull,[len/2,0,0],[len,h,w]);
  B.box(frame,m.dark,[len/2,-h/2-.3,0],[len-2,.6,w*.6]);
  truss(K,frame,[2,-h/2-4,0],[len-2,-h/2-4,0],3,Math.max(2,Math.round(len/10)),{bar:.55});
  for(let x=lampEvery/2;x<len;x+=lampEvery)for(const s of [-1,1])B.box(frame,m.glow,[x,h/2+.05,s*(w/2-.5)],[.8,.2,.5]);
  // Cradle: a U of clamp jaws around the berth, two lit guide rails and a tip lamp.
  const cx=len+cradle*.55;
  B.box(frame,mat||m.hull,[len+1,0,0],[3,h*1.5,cradle*.9]);
  for(const s of [-1,1]){
    B.box(frame,m.trim,[cx,0,s*cradle*.42],[cradle*1.1,h*.9,2]);
    B.box(frame,m.dark,[cx+cradle*.1,0,s*(cradle*.42-1.4)],[cradle*.7,h*.5,.8]);
    B.box(frame,m.beacon,[cx+cradle*.62,h*.6,s*cradle*.42],[1.2,1.2,1.2]);
    for(let k=0;k<4;k++)B.box(frame,m.glow,[cx-cradle*.4+k*cradle*.28,h*.47,s*cradle*.42],[.9,.2,2.1]);
  }
  return [cx,0,0];
}

// A spire about the vertical (local Y) from a [y,r] profile, with gold courses at the given heights.
export function spire(K,frame,prof,{mat,courses=[],seg=24,tile=6,courseMat}={}){
  const {B,m}=K,rAt=y=>{for(let i=1;i<prof.length;i++)if(prof[i][0]>=y){const [y0,r0]=prof[i-1],[y1,r1]=prof[i];return r0+(r1-r0)*(y-y0)/Math.max(1e-6,y1-y0);}return prof.at(-1)[1];};
  B.at(UPRIGHT,[0,0,0],1,()=>{
    B.lathe(frame,mat||m.hull,prof,seg,{tile});
    for(const y of courses){const r=rAt(y);B.lathe(frame,courseMat||m.trim,[[y-.9,r-.2],[y-.6,r+.7],[y+.6,r+.7],[y+.9,r-.2]],seg,{tile:4});}
  });
  return rAt;
}

// Crescent: a horn-shaped blade outline in (u,v), u from 0 (root) to 1 (tip); thickness tapers through the slab extrusion.
export function crescentOutline(span,rise,width,n=14){
  const outer=[],inner=[];
  for(let i=0;i<=n;i++){const t=i/n,ang=t*Math.PI*.62,x=span*Math.sin(ang)/Math.sin(Math.PI*.62),y=rise*(1-Math.cos(ang))/(1-Math.cos(Math.PI*.62));
    const w=width*Math.pow(1-t,.8)+width*.04;const nx=-Math.sin(ang)*.6,ny=Math.cos(ang);const l=Math.hypot(nx,ny);
    outer.push([x+nx/l*w*.5,y+ny/l*w*.5]);inner.push([x-nx/l*w*.5,y-ny/l*w*.5]);}
  return [...outer,...inner.reverse()];
}

// Engine and reactor end: a stepped cap with radiator vanes and thruster bells toward local -Z.
export function reactorEnd(K,frame,z0,r,{vanes=6}={}){
  const {B,m}=K;
  B.lathe(frame,m.hull,[[z0+30,r*.7],[z0+26,r],[z0+8,r],[z0+5,r*.82],[z0+2,r*.82],[z0,r*.6],[z0,0]],32,{tile:6});
  B.lathe(frame,m.trim,[[z0+19,r-.2],[z0+19,r+1.2],[z0+23,r+1.2],[z0+23,r-.2]],32,{tile:4});
  for(let i=0;i<vanes;i++){const a=i*2*Math.PI/vanes+Math.PI/vanes;
    B.radial(frame,m.dark,a,[r-1,r+r*.9],[1.2,.8],[z0+6,z0+18],[z0+9,z0+15]);
    B.radial(frame,m.trim,a,[r+r*.85,r+r*.95],[1.6,1.6],[z0+8.5,z0+15.5]);}
  for(let i=0;i<4;i++){const a=i*Math.PI/2+Math.PI/4,x=Math.cos(a)*r*.42,y=Math.sin(a)*r*.42;
    B.at(IDENT,[x,y,z0],1,()=>B.lathe(frame,m.dark,[[0,r*.18],[-4,r*.22],[-7,r*.3],[-7,r*.25],[-3.5,r*.15]],16,{tile:4}));}
}

// Docking head with a recessed, lit bay on its +Z face: a stepped chamfered body, a front collar framing the opening,
// a ribbed recess (side-wall ribs, ceiling lamps, lit deck centreline, dark back wall with bay bands), an outer trim
// frame, docking clamp jaws at the mouth corners, guide-lamp rows stepping out, side modules and recessed window bands.
// Returns {front, top}: the bay face z and the body's top y.
export function bayHead(K,frame,{z0,z1,W,H,bw,bh,by=0,depth=10,chamfer=.22,mat,frameMat,style='ef',sideModules=true,taper=0}){
  const {B,m}=K,M=mat||m.hull,F=frameMat||m.trim,c=Math.min(W,H)*2*chamfer,zb=z1-depth;
  // Stepped body: main block, a raised armour step, then the collar.
  if(taper>0){const sc=1+taper;loft(K,frame,M,[{z:z0,pts:chamferRect(2*W*sc,2*H*sc,c*sc*1.3)},{z:z0+(zb-3-z0)*.45,pts:chamferRect(2*W*(1+taper*.6),2*H*(1+taper*.6),c*1.2)},{z:zb-3,pts:chamferRect(2*W,2*H,c)}],{caps:[true,true]});}
  else B.slab(frame,M,chamferRect(2*W,2*H,c),zb-3-z0,(a,b,t)=>[a,b,(z0+zb-3)/2+t]);
  for(const z of [z0+2,zb-4])B.slab(frame,F,chamferRect(2*W+1.6,2*H+1.6,c+.5),1.4,(a,b,t)=>[a,b,z+t]);
  B.slab(frame,M,chamferRect(2*W-4,2*H-4,c-1.2),3,(a,b,t)=>[a,b,zb-1.5+t]);
  const CW=Math.min(W-1.5,bw+6),CH=Math.min(H-1.5,bh+5.5);
  for(const s of [-1,1]){
    const [ylo,yhi]=s>0?[by+bh,CH]:[-CH,by-bh],[xlo,xhi]=s>0?[bw,CW]:[-CW,-bw];
    const cc=Math.min(CW-bw,CH-bh)*.85,outerY=s>0?yhi:ylo;
    B.hexa(frame,M,(sx,sy,sz)=>{const y=sy<0?ylo:yhi,far=Math.abs(y-outerY)<1e-6;return [sx*(far?CW-cc:CW),y,sz<0?zb:z1];});
    B.hexa(frame,M,(sx,sy,sz)=>[sx<0?xlo:xhi,by+sy*bh,sz<0?zb:z1]);
    // Outer frame proud of the face, and a second inset frame step.
    B.box(frame,F,[0,by+s*(bh+.9),z1+.5],[2*bw+3.6,1.8,1]);B.box(frame,F,[s*(bw+.9),by,z1+.5],[1.8,2*bh,1]);
    B.box(frame,m.dark,[0,by+s*(bh+2.4),z1+.15],[2*bw+7,1.2,.3]);
    // Recess: wall ribs, ceiling lamps, wall lamps.
    for(let k=0;k<Math.floor(depth/2);k++){const z=zb+1+k*2;
      B.box(frame,F,[s*(bw-.35),by,z],[.7,2*bh,.6]);B.box(frame,m.dark,[0,by+bh-.35,z],[2*bw,.7,.6]);
      B.box(frame,m.bay,[s*(bw-.8),by+(k%2?2:-2),z+1],[.25,.7,.7]);}
    for(let k=0;k<4;k++)B.box(frame,m.glow,[s*bw*.45,by+bh-.8,zb+1.5+k*depth/4],[2,.2,1.2]);
    // Clamp jaws at the mouth corners.
    for(const u of [-1,1]){B.box(frame,F,[s*(bw+1.2),by+u*(bh+1.2),z1+1.8],[3.2,3.2,3.6]);B.box(frame,m.dark,[s*(bw-.2),by+u*(bh-.6),z1+2.6],[1.6,1,2]);}
    // Guide lamp rows stepping out from the mouth, both sides, and a row above.
    for(let k=0;k<4;k++)B.box(frame,m.bay,[s*(bw+2.4+k*1.1),by,z1+.3],[.8,.8,.6]);
    for(let k=0;k<4;k++)B.box(frame,m.beacon,[s*(bw+5.1),by+bh-1-k*((2*bh-2)/3),z1+.3],[.8,.8,.5]);
  }
  for(let k=-3;k<=3;k++)B.box(frame,m.glow,[k*bw/4,by+bh+3.8,z1+.3],[1,.5,.4]);
  // Stepped surround: a trim lip round the collar where it leaves the body face.
  for(const s of [-1,1]){B.box(frame,F,[0,by+s*(CH+.5),zb+1],[2*CW+2,1,2]);B.box(frame,F,[s*(CW+.5),by,zb+1],[1,2*CH,2]);}
  B.box(frame,m.dark,[0,by,zb+.2],[2*bw,2*bh,.4]);
  for(const y of [-.5,0,.5])B.box(frame,m.bay,[0,by+y*bh,zb+.5],[2*bw-3,.45,.2]);
  B.box(frame,m.dark,[0,by-bh+.4,zb+depth/2],[2*bw,.8,depth]);
  for(let k=0;k<Math.floor(depth/1.6);k++)B.box(frame,m.bay,[0,by-bh+.85,zb+.8+k*1.6],[.8,.1,.8]);
  // Recessed window bands on both flanks, and side modules.
  for(const s of [-1,1]){
    for(const y of [H*.35,-H*.1]){B.box(frame,m.dark,[s*(W-.2),y,(z0+zb)/2],[.8,1.6,(zb-z0)*.7]);B.box(frame,m.glow,[s*(W+.15),y,(z0+zb)/2],[.15,.5,(zb-z0)*.66]);}
    for(let k=0;k<5;k++)B.box(frame,F,[s*(W+.3),0,z0+4+k*(zb-z0-8)/4],[.6,2*H-c*1.6,.8]);
    if(sideModules){const d=(zb-z0)*.55;module(K,frame,[s*(W+4.5),-H*.45,(z0+zb)/2],[8,9,d],{chamfer:.25});
      B.box(frame,m.dark,[s*(W+1),-H*.45,(z0+zb)/2],[2.4,5,d*.5]);}
  }
  if(style==='centauri')for(const s of [-1,1])for(const x of [bw+6,W-3]){B.box(frame,F,[s*x,by,z1+.8],[2.4,2*H-4,1.6]);B.box(frame,F,[s*x,by+H-2,z1+1.4],[3.6,1.6,2.4]);}
  return {front:z1,top:H};
}

// Babylon 5 style collector fin: a pointed blade of dark blue cells on a centre spine, root clamp and a tip lamp,
// in the local XZ plane at angle a about Z, from r0 outward, chord centred on zc.
export function b5Fin(K,frame,a,r0,len,zc,chord){
  const {B,m}=K,w=chord/2,poly=[[0,-w*.55],[len*.12,-w*.75],[len*.35,-w],[len*.86,-w*.62],[len,-w*.12],[len,w*.12],[len*.86,w*.62],[len*.35,w],[len*.12,w*.75],[0,w*.55]];
  B.at(rotZ(a),[0,0,0],1,()=>{
    B.slab(frame,m.collector,poly,.7,(u,v,t)=>[r0+u,t,zc+v],[len,chord]);
    B.beam(frame,m.dark,[r0-2,0,zc],[r0+len*.96,0,zc],1,1.3);
    for(const f of [.35,.62])B.beam(frame,m.dark,[r0+len*f,0,zc-w*(f<.5?1:.8)],[r0+len*f,0,zc+w*(f<.5?1:.8)],.6,.9);
    B.box(frame,m.hull,[r0-1,0,zc],[5,3.4,chord*.7]);B.box(frame,m.trim,[r0-3.2,0,zc],[1.6,4.4,chord*.8]);
    B.box(frame,m.beacon,[r0+len+.6,0,zc],[1,1,1]);
  });
}

// Pipe run along a polyline with bracket collars every few metres.
export function conduit(K,frame,pts,{r=.6,mat,every=5}={}){
  const {B,m}=K;
  for(let i=0;i<pts.length-1;i++){const a=pts[i],b=pts[i+1],L=Math.hypot(...vsub(b,a));B.beam(frame,mat||m.trim,a,b,2*r,2*r);
    for(let d=every/2;d<L;d+=every){const p=vadd(a,vscale(vsub(b,a),d/L));B.beam(frame,m.dark,vsub(p,vscale(vunit(vsub(b,a)),.3)),vadd(p,vscale(vunit(vsub(b,a)),.3)),2*r+.7,2*r+.7);}}
}

// Antenna farm: a cluster of masts and small dishes on a plinth at the current transform (local +Y up).
export function antennaFarm(K,frame,n,spread,seed=1){
  const {B,m}=K,r=seeded(seed);
  B.box(frame,m.dark,[0,.6,0],[spread*2,1.2,spread*1.4]);
  for(let i=0;i<n;i++){const x=(r()-.5)*spread*1.8,z=(r()-.5)*spread*1.2,h=4+r()*10;
    B.beam(frame,m.dark,[x,1,z],[x,1+h,z],.35,.35);
    if(r()<.4)B.box(frame,m.trim,[x,1+h*.7,z],[2.4,.25,.25]);
    if(r()<.3)B.box(frame,m.beacon,[x,1+h+.3,z],[.6,.6,.6]);
    else if(r()<.4)B.at(basis([1,0,0],[0,0,-1],[0,1,0]),[x,1+h*.5,z],1,()=>dish(K,frame,1.6+r()*1.4));
  }
}

// Lofted hull through sections {z, pts:[[x,y],...]} (same point count each, convex, counter- or clockwise), flat faces,
// optional end caps. The general hull part for wedges and curved warship-language bodies.
export function loft(K,frame,mat,secs,{caps=[true,true],tile=4}={}){
  const {B}=K,n=secs[0].pts.length;
  const P=(s,k)=>[s.pts[k%n][0],s.pts[k%n][1],s.z];
  const ctr=s=>{let x=0,y=0;for(const [a,b] of s.pts){x+=a/n;y+=b/n;}return [x,y,s.z];};
  for(let i=0;i<secs.length-1;i++){
    const a=secs[i],b=secs[i+1];let u=0;
    for(let k=0;k<n;k++){
      const q=[P(a,k),P(a,k+1),P(b,k+1),P(b,k)],mid=vscale(vadd(vadd(q[0],q[1]),vadd(q[2],q[3])),.25),c=vscale(vadd(ctr(a),ctr(b)),.5);
      const out=vsub(mid,c);out[2]*=.2;
      const e=Math.hypot(...vsub(q[1],q[0]))/tile,v0=a.z/tile,v1=b.z/tile;
      B.quad(frame,mat,q,out,[[u,v0],[u+e,v0],[u+e,v1],[u,v1]]);u+=e;
    }
  }
  if(caps[0])B.fan(frame,mat,secs[0].pts.map((p,k)=>P(secs[0],k)),[0,0,-1],tile);
  if(caps[1]){const l=secs.at(-1);B.fan(frame,mat,l.pts.map((p,k)=>P(l,k)),[0,0,1],tile);}
}
// Superellipse-ish section outline: n points, half sizes w,h, squareness e (2 = ellipse, higher = boxier), y offset.
export function hullSection(w,h,n=12,e=2.6,y=0,topScale=1){
  const pts=[];for(let k=0;k<n;k++){const a=k*2*Math.PI/n+Math.PI/n,c=Math.cos(a),s=Math.sin(a);
    pts.push([Math.sign(c)*Math.pow(Math.abs(c),2/e)*w,y+Math.sign(s)*Math.pow(Math.abs(s),2/e)*h*(s>0?topScale:1)]);}
  return pts;
}

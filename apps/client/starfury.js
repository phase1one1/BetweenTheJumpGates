// Mitchell-Hyundyne SA-23E Starfury, rebuilt from references (2026-12-04). Game metres, nose toward +Z, +X starboard.
// The player's Aurora and every EarthForce patrol fighter use this hull, so the sim anchors stay where they were:
// engine pod axes at (+-5.25, +-4.55) with nozzles at z -3.29 and forward thrusters at z 1.7 (ship-effects.js),
// maneuvering banks on the wing arms at (+-4.05, +-3.52), cannon muzzles at (+-1.15, -0.9, 3.35) (civil-ships.mjs),
// and the collision boxes in packages/sim/ship-boxes.mjs (starfury).
//
// References (private study copies, never committed): Starship Modeler B5 gallery (starshipmodeler.com/b5): John Hayes'
// scratchbuilt kit top/front/three-quarter (jhs_top, jhs_frt, jhs_side), Joe Belding's kit head-on and wing truss close-up
// (jb_fguns_headon, jb_fguns_finalmandg), canon CGI frames (sincfire, fury_under, roll, black_o "Black Omega"); the owner's
// two livery frames (EarthForce crest, Psi Corps black) for shape and markings.
//
// Measurements (metres; px measured on the named image, scaled by the pod-axis spacing of 10.5 m):
//   part                          ours            reference
//   pod axis spacing, x           10.5            anchor (jhs_top pods 270 px apart = 10.5 m scale)
//   front-view X angle            41 deg          jhs_frt 29-33 deg, jb_fguns_headon root 17 deg (perspective). Held at
//                                                 41 deg on purpose: the engine sockets, maneuvering banks and collision
//                                                 boxes all sit on that line (coordinator review 2026-12-04)
//   fuselage length               6.7 (-3.1..3.6) jhs_top nose-to-tail 125 px of 270 = 4.9 m visible above the plate,
//                                                 the canopy nose and aft body add about 1.8 m (fury_under)
//   fuselage section (max)        2.4 w x 2.7 h   jb_fguns_headon: canopy cage ~1.1x the gun spacing wide, taller than wide
//   canopy front face             0.9 w x 0.85 h  jb_fguns_headon hexagonal front frame
//   wing plate chord root / tip   3.45 / 2.3      jhs_top 70 px / 55 px of 270 (2.7 / 2.1 m) plus the centre chevron
//   upper centre plate width      3.1             owner frames: the seal plate is about a quarter of the plate span
//   plate thickness / truss depth 0.16 / 0.46     jb_fguns_finalmandg: thin skin over a deeper slotted truss
//   pod casing diameter           1.92            owner frames: nacelle about as fat as the wing tip chord (old box 1.68)
//   pod length (bell to nozzle)   5.1 (+1.8..-3.3) anchors; jhs_top pod ~ 0.5 of the axis spacing with aft vanes
//   aft vanes                     to z -3.95      jhs_side long swept vanes behind each pod (shortened to the old box)
//   cannon housings               x +-1.15        jb_fguns_headon twin barrels (large over small) under the canopy
// Inferred: the fuselage underside and aft end (only fury_under and roll show them, dimly); the outboard knobs and side
// thruster blocks on the pods (owner frames); the panel layout of the plates (seams are generic plate columns).
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData.js';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {PLAN,planFront,planBack,skinUV,starfuryFinishes} from './starfury-livery.js';

const add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
const scale=(a,k)=>[a[0]*k,a[1]*k,a[2]*k];
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const norm=a=>{const l=Math.hypot(...a)||1;return scale(a,1/l);};
const cross=(u,w)=>[u[1]*w[2]-u[2]*w[1],u[2]*w[0]-u[0]*w[2],u[0]*w[1]-u[1]*w[0]];
const POD={x:5.25,y:4.55};

// createStarfury(scene, name, {livery:'earthforce'|'psi'}); default EarthForce.
export function createStarfury(scene,name='Starfury',{livery='earthforce'}={}){
  const F=starfuryFinishes(scene,livery);
  const root=new TransformNode(name,scene);
  const buckets=new Map();
  const bucket=key=>{if(!buckets.has(key))buckets.set(key,{p:[],uv:[],ix:[]});return buckets.get(key);};
  const vert=(b,p,uv)=>{b.p.push(p[0],p[1],p[2]);b.uv.push(uv[0],uv[1]);return b.p.length/3-1;};
  // A quad (a,b,c,d in order around) with per-corner uvs.
  function quad(key,pts,uvs){const b=bucket(key),i=pts.map((p,k)=>vert(b,p,uvs[k]));b.ix.push(i[0],i[1],i[2],i[0],i[2],i[3]);}
  function fan(key,pts,uvOf){const b=bucket(key),c=scale(pts.reduce((a,p)=>add(a,p),[0,0,0]),1/pts.length);
    const ci=vert(b,c,uvOf(c)),ids=pts.map(p=>vert(b,p,uvOf(p)));
    for(let k=0;k<ids.length;k++)b.ix.push(ci,ids[k],ids[(k+1)%ids.length]);}
  // Loft through closed rings (equal point counts); matOf(facet, segment) picks the finish, uvOf gives facet uvs.
  function loft(rings,matOf,uvOf){
    const n=rings[0].length;
    for(let s=0;s+1<rings.length;s++)for(let k=0;k<n;k++){
      const a=rings[s][k],b=rings[s][(k+1)%n],c=rings[s+1][(k+1)%n],d=rings[s+1][k];
      quad(matOf(k,s),[a,b,c,d],uvOf(k,s,[a,b,c,d]));
    }
  }
  // Lathe about an axis through (cx,cy) parallel to Z: profile [[z,r],...], sides segments around.
  // Consecutive segments with the same finish share their ring vertices (smooth shading, a quarter of the vertices).
  function lathe(key,cx,cy,profile,sides=20,uScale=2.2){
    const keyOf=s=>typeof key==='function'?key(s):key;
    const rMean=profile.reduce((a,[,r])=>a+r,0)/profile.length,u=Math.PI*2*rMean/uScale/sides;
    for(let s0=0;s0+1<profile.length;){
      let s1=s0+1;const k=keyOf(s0);while(s1+1<profile.length&&keyOf(s1)===k)s1++;
      const b=bucket(k),first=b.p.length/3;
      for(let s=s0;s<=s1;s++)for(let j=0;j<=sides;j++){const a=j/sides*Math.PI*2,[z,r]=profile[s];
        vert(b,[cx+Math.cos(a)*r,cy+Math.sin(a)*r,z],[j*u,z/uScale]);}
      for(let s=0;s<s1-s0;s++)for(let j=0;j<sides;j++){const i=first+s*(sides+1)+j,n=i+sides+1;b.ix.push(i,i+1,n+1,i,n+1,n);}
      s0=s1;
    }
  }
  // Flat disc facing +Z or -Z with a radial (planar) uv.
  function disc(key,c,r,sides=20){
    const pts=Array.from({length:sides},(_,j)=>{const a=j/sides*Math.PI*2;return [c[0]+Math.cos(a)*r,c[1]+Math.sin(a)*r,c[2]];});
    fan(key,pts,p=>[.5+(p[0]-c[0])/(2*r),.5+(p[1]-c[1])/(2*r)]);
  }
  // Oriented box from a centre and three half-axis vectors.
  function obox(key,c,ax,ay,az,uvk=1,ends=true){
    const P=(i,j,k)=>add(add(add(c,scale(ax,i)),scale(ay,j)),scale(az,k));
    const faces=[[[1,-1,-1],[1,1,-1],[1,1,1],[1,-1,1]],[[-1,-1,1],[-1,1,1],[-1,1,-1],[-1,-1,-1]],
      [[-1,1,-1],[-1,1,1],[1,1,1],[1,1,-1]],[[-1,-1,1],[-1,-1,-1],[1,-1,-1],[1,-1,1]],
      [[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]],[[1,-1,-1],[-1,-1,-1],[-1,1,-1],[1,1,-1]]];
    for(const f of ends?faces:faces.slice(0,4))quad(key,f.map(v=>P(...v)),[[0,0],[uvk,0],[uvk,uvk],[0,uvk]]);
  }
  // Flat plate from a planar outline, extruded by a thickness vector (top/bottom faces planar-mapped by uvOf).
  function slab(key,pts,thick,uvOf,edgeKey=key){
    const low=pts.map(p=>add(p,thick));
    fan(key,pts,uvOf);fan(key,low,uvOf);
    for(let k=0;k<pts.length;k++){const a=pts[k],b=pts[(k+1)%pts.length];
      quad(edgeKey,[a,b,low[(k+1)%pts.length],low[k]],[[0,0],[1,0],[1,.1],[0,.1]]);}
  }

  // ---- Fuselage: tall faceted sections (jb_fguns_headon: narrow top, widest just above the middle, narrow flat
  // bottom; about 1.25x taller than wide), the canopy cage over the front half ---------------------------------------
  // [z, top half width, shoulder half width, bottom half width, bottom y, shoulder y, top y]
  const STATIONS=[[-3.1,.4,.6,.4,-.75,0,.75],[-2.6,.55,.95,.6,-1.15,.1,1.15],[-1.2,.6,1.1,.65,-1.4,.15,1.38],
    [.7,.6,1.12,.65,-1.4,.15,1.38],[1.25,.55,1.05,.6,-1.38,.12,1.3],[2.3,.3,.6,.34,-1.15,.05,.82],
    [2.95,.2,.4,.22,-.92,-.05,.48],[3.15,.15,.3,.15,-.8,-.1,.28]];
  const ring=([z,wt,wm,wb,lo,sh,hi])=>{const ly=lo+(sh-lo)*.45,lw=(wm+wb)/2+.08;
    return [[wb,lo,z],[lw,ly,z],[wm,sh,z],[wt,hi,z],[-wt,hi,z],[-wm,sh,z],[-lw,ly,z],[-wb,lo,z]];};
  const rings=STATIONS.map(ring);
  const CANOPY=4;                                  // segments from station 4 forward are the canopy cage
  const pane=k=>k>=1&&k<=5;                      // side, shoulder and roof facets are glazed
  loft(rings,(k,s)=>s>=CANOPY&&pane(k)?'glass':'hull',(k,s,q)=>{
    if(s>=CANOPY&&pane(k))return [[0,0],[1,0],[1,1],[0,1]];
    return q.map(p=>[(Math.atan2(p[1],p[0])+Math.PI)*1.4/2.2,p[2]/2.2]);
  });
  fan('glass',rings.at(-1),p=>[.5+p[0]/.9,.5+(p[1]+.27)/1.15]);          // front window
  fan('dark',rings[0],p=>[0,0]);                                 // aft bulkhead
  // Open trapezoid nose frame (owner frames, jb_fguns_headon): a thin hull-grey bar ring ahead of and around the canopy,
  // tied back to the shoulders, so the small dark canopy sits recessed inside the bracket.
  const bar=(a,b,t=.04)=>{const d=sub(b,a),l=Math.hypot(...d),ax=scale(d,.5/l),side=norm(cross(ax,Math.abs(ax[1])>.9?[1,0,0]:[0,1,0])),up=norm(cross(side,ax));
    obox('frame',scale(side,1).map((_,i)=>(a[i]+b[i])/2),scale(side,t),scale(up,t),scale(ax,l+t),1,false);};
  const grow=(p,k,z)=>[p[0]*k,(p[1]-(-.25))*k-.25,z];
  const FZ=3.5,FK=1.55,fr=rings[7];
  for(let i=0;i<fr.length;i++)bar(grow(fr[i],FK,FZ),grow(fr[(i+1)%fr.length],FK,FZ));
  for(const i of [0,2,3,4,5,7])bar(grow(fr[i],FK,FZ),grow(rings[4][i],1,rings[4][2][2]));
  // Aft service block.
  obox('dark',[0,0,-3.25],[.45,0,0],[0,.45,0],[0,0,.18]);

  // ---- Wings: unfolded upper and lower skins over open trusses ----------------------------------------------------
  const {root:ROOT,plateY,armDx,armDy,armLen,smax,thick}=PLAN;
  const SPAN=[-smax,-(ROOT+(smax-ROOT)*.5),-ROOT,-.6,0,.6,ROOT,ROOT+(smax-ROOT)*.5,smax];
  for(const sy of [1,-1]){
    const at=s=>{const a=Math.abs(s),g=Math.sign(s)||1;
      if(a<=ROOT)return {p:[s,sy*plateY],n:[0,sy]};
      const t=(a-ROOT)/armLen,l=armLen;
      return {p:[g*(ROOT+t*armDx),sy*(plateY+t*armDy)],n:[-g*armDy/l,sy*armDx/l]};};
    // Normal at the kink: average of the centre and wing normals so the skin keeps its thickness across the bend.
    const col=s=>{const c=at(s);if(Math.abs(Math.abs(s)-ROOT)<1e-6){const w=at(Math.sign(s)*(ROOT+1e-3));c.n=norm([w.n[0],w.n[1]+sy,0]).slice(0,2);}
      return c;};
    const skin=sy>0?'upper':'lower';
    for(let j=0;j+1<SPAN.length;j++){
      const s0=SPAN[j],s1=SPAN[j+1],c0=col(s0),c1=col(s1);
      const P=(c,z,off=0)=>[c.p[0]-c.n[0]*off,c.p[1]-c.n[1]*off,z];
      const f0=planFront(s0),f1=planFront(s1),b0=planBack(s0),b1=planBack(s1);
      // Outer skin (livery atlas), inner skin (plating), leading and trailing edges.
      quad(skin,[P(c0,f0),P(c1,f1),P(c1,b1),P(c0,b0)],[skinUV(s0,f0),skinUV(s1,f1),skinUV(s1,b1),skinUV(s0,b0)]);
      quad('hull',[P(c0,f0,thick),P(c1,f1,thick),P(c1,b1,thick),P(c0,b0,thick)],[[s0/2.2,f0/2.2],[s1/2.2,f1/2.2],[s1/2.2,b1/2.2],[s0/2.2,b0/2.2]]);
      quad('hull',[P(c0,f0),P(c1,f1),P(c1,f1,thick),P(c0,f0,thick)],[[s0/2.2,0],[s1/2.2,0],[s1/2.2,.07],[s0/2.2,.07]]);
      quad('hull',[P(c0,b0),P(c1,b1),P(c1,b1,thick),P(c0,b0,thick)],[[s0/2.2,0],[s1/2.2,0],[s1/2.2,.07],[s0/2.2,.07]]);
    }
    // Plate tips (inside the pods) closed for the silhouette.
    for(const s of [-smax,smax]){const c=col(s),P=(z,off)=>[c.p[0]-c.n[0]*off,c.p[1]-c.n[1]*off,z];
      quad('hull',[P(planFront(s),0),P(planBack(s),0),P(planBack(s),thick),P(planFront(s),thick)],[[0,0],[1,0],[1,.1],[0,.1]]);}
    // Trusses: box beams under each wing plate, from inside the fuselage into the pod casing.
    for(const g of [1,-1]){
      const d=[g*armDx/armLen,sy*armDy/armLen,0],n=at(g*(ROOT+1)).n,nn=[n[0],n[1],0];
      const base=s=>{const c=at(g*s);return [c.p[0],c.p[1],0];};
      const r0=add(base(ROOT),scale(d,-.55)),r1=base(smax+.15);
      const TR=[[1.2,-1.7],[.15,-2.4]];          // truss chord front/back at root and tip
      const sec=(p,[zf,zb])=>{const top=sub(p,scale(nn,thick)),bot=sub(p,scale(nn,thick+.46));
        return [[...top.slice(0,2),zf],[...top.slice(0,2),zb],[...bot.slice(0,2),zb],[...bot.slice(0,2),zf]];};
      const A=sec(r0,TR[0]),B=sec(r1,TR[1]),L=Math.hypot(...sub(r1,r0))/1.1;
      for(let k=0;k<4;k++){const a=A[k],b=A[(k+1)%4],c=B[(k+1)%4],e=B[k];
        quad('girder',[a,b,c,e],[[0,0],[0,1],[L,1],[L,0]]);}
      // Maneuvering thruster bank on the arm (ship-effects banks at x 4.05: forward pair on top, aft pair below).
      const bx=4.05,t=(bx-ROOT)/armDx,bp=[g*bx,sy*(plateY+t*armDy),0],cz=sy>0?.62:-1.75;
      obox('dark',[bp[0]-nn[0]*(thick+.5),bp[1]-nn[1]*(thick+.5),cz],scale(d,.22),scale(nn,.14),[0,0,.24]);
    }
  }

  // ---- Engine pods ----------------------------------------------------------------------------------------------
  // Profile from the forward grille (z 1.8) to the aft nozzle (z -3.3): bulbous head, a waist, the main casing and a
  // tapered tail ring (owner frames, jhs_top). Both bells (1.6-1.7 across, owner frames) contain their thruster sockets (0.73 m forward, 1.1 m aft).
  const PROFILE=[[1.85,.84],[1.7,.92],[1.4,.96],[.95,.96],[.5,.92],[.3,.82],[.1,.74],[-.25,.74],[-.45,.88],
    [-1.9,.9],[-2.4,.88],[-2.8,.92],[-3.3,.88]];
  const PROFILE_DARK=new Set([5,6,7]);            // waist
  for(const sx of [-1,1])for(const sy of [-1,1]){
    const cx=sx*POD.x,cy=sy*POD.y;
    lathe(s=>PROFILE_DARK.has(s)?'dark':'hull',cx,cy,PROFILE,14);
    // Deep bells with dark ribbed throats at both ends (owner frames): forward braking bell, aft main nozzle.
    // Bell mouths about the nacelle's own diameter, each 0.7 m deep.
    lathe('throat',cx,cy,[[1.85,.8],[1.6,.62],[1.35,.46],[1.15,.36]],12,.3);
    disc('dark',[cx,cy,1.15],.36,10);
    lathe('throat',cx,cy,[[-3.3,.84],[-3.0,.66],[-2.75,.5],[-2.55,.4]],12,.3);
    disc('glow',[cx,cy,-2.55],.4,10);
    // Outboard knob over the head and a side thruster block (owner frames).
    const out=[sx,0,0];
    const radial=norm([sx*.62,sy*.78,0]);
    lathe('hull',cx+radial[0]*.88,cy+radial[1]*.88,[[1.15,.02],[1.05,.27],[.8,.33],[.5,.27],[.4,.02]],8,1.2);
    obox('dark',[cx+out[0]*.98,cy,-.95],[.16,0,0],[0,.32,0],[0,0,.5]);
    // Aft vanes: two thin swept blades splayed across the arm plane (jhs_side, jhs_top).
    const perp=norm([-armDy*sy,armDx*sx,0]);             // in the cross-section, perpendicular to the arm
    for(const e of [-1,1]){
      const dir=scale(perp,e);
      const pts=[[cx+dir[0]*.8,cy+dir[1]*.8,-1.55],[cx+dir[0]*.82,cy+dir[1]*.82,-2.75],
        [cx+dir[0]*1.45,cy+dir[1]*1.45,-3.95],[cx+dir[0]*1.45,cy+dir[1]*1.45,-3.45]];
      const off=scale(norm(cross(sub(pts[1],pts[0]),sub(pts[2],pts[0]))),.06);
      slab('hull',pts.map(p=>sub(p,off)),scale(off,2),p=>[p[2]/2.2,(Math.abs(p[0])+Math.abs(p[1]))/2.2],'dark');
    }
  }

  // ---- Cannons: twin barrels (large over small) in a housing under each side of the canopy ------------------------
  for(const sx of [-1,1]){
    const x=sx*1.15;
    obox('dark',[x,-1.0,2.05],[.26,0,0],[0,.3,0],[0,0,.55]);
    obox('hull',[sx*.95,-.95,1.6],[.3,0,0],[0,.2,0],[0,0,.35]);       // pylon into the fuselage
    lathe('dark',x,-.9,[[2.55,.15],[3.3,.13],[3.35,.11],[3.35,.07]],10,1);
    lathe('dark',x+sx*.02,-1.2,[[2.55,.11],[3.15,.09],[3.2,.07],[3.2,.05]],10,1);
  }

  // One mesh per finish.
  for(const [key,{p,uv,ix}] of buckets){
    const data=new VertexData();data.positions=p;data.uvs=uv;data.indices=ix;data.normals=[];
    VertexData.ComputeNormals(p,ix,data.normals);
    const mesh=new Mesh(name+' '+F[key].name,scene);data.applyToMesh(mesh);
    mesh.material=F[key];mesh.isPickable=false;mesh.parent=root;
  }
  root.metadata={livery:livery==='psi'?'psi':'earthforce'};
  return root;
}

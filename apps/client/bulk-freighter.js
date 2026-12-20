import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData.js';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
import {canvasTexture,scratchLayer,blurLayer} from './hull-canvas.js';
import {bulkFreighterLayout as G} from '../../packages/sim/bulk-freighter-layout.mjs';

// Bulk freighter: the canon "Achilles" type freighter (Luigi Mendoza et Cie; Achilles, Dionysus, Red Star 9, Valjean,
// cargo ship Epsilon), with its cargo section scaled up to eight long slabs (2026-12-04). Generic civilian hauler: no
// faction marks, so every merchant line flies it.
// References (private study copies, docs/reviews/evidence/ship-refs/bulk-freighter/, README there): all are canon CGI
// frames in perspective; there is no orthographic view, so ratios below are read off the frames and rounded.
//
//  feature                 reference      measured                                         model (game metres)
//  whole ship              3q-01          antenna tip x=330 .. cargo stack end x=1365;     131 m with the antenna, bow +Z;
//                                         cargo stack ~0.5 of the length                   slabs 88 m of it
//  bow disc                3q-01, 3q-04   disc ~0.9 x a module's length (3q-04 255/270 px) r 14, 4.6 m thick lens
//  disc top                3q-04          16 dark radial vanes to ~0.5 R, red ring ~0.5-0.75 R, atlas decal
//                                         wide pale grey rim ~0.75-1 R (0.25 R) with dark
//                                         notches, white light at the centre (polish 2026-12-04)
//  forward antenna         3q-01          thin mast ahead of the disc                      8 m rod
//  spine                   3q-01, 3q-02   banded cylinders, red ~1.5 and white ~0.6 spine  r 5.5, 20 m band period (62 %
//                                         diameters; dark collar joints; top shows above   red); collar at the bay gap
//                                         the cargo (3q-01)
//  cargo slabs             3q-01, 3q-02   long low flat plates, lengthwise channels,       8 = 2 bays x 2 tiers a side,
//                                         sloped ends; stern end a stack of channelled     20 x 8 x 43 m (about 5:1)
//                                         beams (3q-01); grey panel roofs (3q-02), rust
//                                         roofs (3q-04)
//  strips                  3q-02, 3q-03   thin hazard strips along edges; a red band       0.6 m strips, outer edges
//  clamp frame             3q-01, 3q-02   dense dark machinery between spine and cargo;    rails, posts, spine and keel
//                          3q-03          strut arms and a red ball joint                  arms, deck plate; red neck ball
//  drive                   rear-01        single bright pale glow at the spine end,        block r 5.2 between the aft
//                                         recessed between the aft modules                 slabs, one bell r 3.8
// Inferred: the slab count, tiering and section; the drive block's shape; the small bridge cab on the disc; the
// ventral strut cluster and frame layout (3q-01 is dark there). The boxed hull stays within +-64 m (layout file).
// Owner decision (2026-12-04): keep the bigger holds. Canon has a short neck between the disc and the cargo; adding it
// would cut the forward slabs from 43 to 35 m, so the slabs run up to the disc frame and there is no neck.
// Colour (3q-02 lit, 3q-01, owner review): weathered darker grey panels, muted rust roofs, spine red painted #743029 (polish: renders near the
// reference's muted ~#8e342c brick under the review lights), a matte dark red neck ball, and
// warm white ~#b8b2a6, yellow ~#c9a634 hazard strips; disc grey with a red-orange ring.

const TILE=8;                                  // plating texture repeat, metres
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const cross=(u,w)=>[u[1]*w[2]-u[2]*w[1],u[2]*w[0]-u[0]*w[2],u[0]*w[1]-u[1]*w[0]];
const dot=(u,w)=>u[0]*w[0]+u[1]*w[1]+u[2]*w[2];
const unit=v=>{const l=Math.hypot(...v)||1;return v.map(x=>x/l);};
function seeded(seed){return ()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);}

// Weathered plating: stacked plate columns broken at random into plates of one to three rows, thin low-contrast
// seams, fine low-contrast speckle (blurred once) and thin grime streaks along canvas x, which the planar UVs lay
// along the hull (the slabs' ribbing runs fore and aft). Everything is drawn wrapped so the tile stays seamless.
function plating([r0,g0,b0],seed,{grime=.08,columns=4}={}){
  return (ctx,W,H)=>{
    const r=seeded(seed),rgb=(f,a=1)=>'rgba('+[r0,g0,b0].map(c=>Math.round(Math.min(255,c*f))).join(',')+','+a+')';
    const cw=W/columns,row=cw/2,mott=scratchLayer(W,H),m=mott.ctx,seams=[];
    for(let x=0;x<W;x+=cw)for(let y=0;y<H;){
      const h=Math.min(H-y,row*(1+Math.floor(r()*3)));
      for(const [px,pw] of r()<.3?[[x,cw/2],[x+cw/2,cw/2]]:[[x,cw]]){
        const f=1+(r()-.5)*.1;ctx.fillStyle=rgb(f);ctx.fillRect(px,y,pw,h);
        for(let i=0;i<pw*h/220;i++){const s=1+r()*1.5;m.fillStyle=rgb(f*(1+(r()-.6)*.08),.25);m.fillRect(px+r()*pw,y+r()*h,s*1.4,s);}
        seams.push([px,y,pw,h,f]);
      }
      y+=h;
    }
    blurLayer(ctx,mott,2);
    for(const [px,y,pw,h,f] of seams){ctx.fillStyle=rgb(f*.7,.7);ctx.fillRect(px,y,pw,1.5);ctx.fillRect(px,y,1.5,h);}
    const fine=scratchLayer(W,H),q=fine.ctx;
    for(let i=0;i<W*H/90;i++){q.fillStyle='rgba(22,20,18,'+(.04+r()*.07)+')';q.fillRect(r()*W,r()*H,1+r()*2,1+r()*1.5);}
    blurLayer(ctx,fine,.7);
    for(let i=0;i<140;i++){
      const x=r()*W,y=r()*H,len=(30+r()*160)*W/512,th=1+r()*1.5,alpha=grime*(.35+r()*.5);
      for(const ox of [0,-W]){const g=ctx.createLinearGradient(x+ox,0,x+ox+len,0);
        g.addColorStop(0,'rgba(24,22,20,0)');g.addColorStop(.25,'rgba(24,22,20,'+alpha+')');g.addColorStop(1,'rgba(24,22,20,0)');
        ctx.fillStyle=g;ctx.fillRect(x+ox,y,len,th);}
    }
  };
}
// Spine bands along v (one 20 m period): red 62 %, warm white 38 % (3q-02), thin dark seams and light grime (3q-01, 3q-02).
function spineBands(ctx,W,H){
  const red=Math.round(H*.62);
  ctx.fillStyle='#743029';ctx.fillRect(0,0,W,red);ctx.fillStyle='#b8b2a6';ctx.fillRect(0,red,W,H-red);
  const r=seeded(91),mott=scratchLayer(W,H),m=mott.ctx;
  for(let i=0;i<500;i++){m.fillStyle='rgba(30,26,24,'+(.06+r()*.08)+')';m.fillRect(r()*W,r()*H,2+r()*5,1+r()*3);}
  blurLayer(ctx,mott,1.2);
  ctx.fillStyle='rgba(40,34,32,.4)';for(const y of [0,red-1,H-1])ctx.fillRect(0,y,W,1);
  ctx.fillStyle='rgba(40,34,32,.18)';for(const y of [Math.round(red/2),Math.round((red+H)/2)])ctx.fillRect(0,y,W,1);
}
// Atlas, 512 x 512 (canvas top is v=1): disc top, hazard strip, red band.
const ATLAS_DISC=[0,0,256,256],ATLAS_HAZARD=[256,0,256,64],ATLAS_RED=[256,64,256,32];
function paintAtlas(ctx){
  // Disc top seen from above (3q-04): 16 dark radial vanes round a bright white centre, a red-orange ring, and a wide
  // pale grey outer rim (about a quarter of the radius) cut by dark notches.
  const [dx,dy,dw]=ATLAS_DISC,c=[dx+dw/2,dy+dw/2],R=dw/2;
  plating([122,120,114],17,{grime:.1,columns:6})(ctx,dw,dw);
  ctx.save();ctx.globalCompositeOperation='destination-in';ctx.beginPath();ctx.arc(...c,R,0,2*Math.PI);ctx.fill();ctx.restore();
  const TAU=2*Math.PI,ring=(fill,r0,r1)=>{ctx.fillStyle=fill;ctx.beginPath();ctx.moveTo(c[0]+r1,c[1]);ctx.arc(...c,r1,0,TAU);
    if(r0>0){ctx.moveTo(c[0]+r0,c[1]);ctx.arc(...c,r0,0,TAU);}ctx.fill('evenodd');};
  ring('rgba(196,194,190,.26)',R*.75,R);ring('rgba(60,58,56,.3)',R*.97,R);ring('#93402d',R*.5,R*.75);ring('#5d5a56',0,R*.5);
  ctx.fillStyle='#2a2826';
  for(let k=0;k<16;k++){const a=k*Math.PI/8;ctx.save();ctx.translate(...c);ctx.rotate(a);
    ctx.beginPath();ctx.moveTo(R*.14,-3);ctx.lineTo(R*.48,-7);ctx.lineTo(R*.48,7);ctx.lineTo(R*.14,3);ctx.fill();ctx.restore();}
  for(const rr of [.75,.5])ring('rgba(40,38,36,.6)',R*rr-1.5,R*rr);
  // Rim notches (3q-04): 12 dark rectangular cuts from the outer edge, a few wider ones.
  for(let k=0;k<12;k++){const a=(k+.3)*Math.PI/6;ctx.save();ctx.translate(...c);ctx.rotate(a);
    ctx.fillStyle='rgba(42,40,38,.85)';const hw=k%4===1?7:4;ctx.fillRect(R*.86,-hw,R*.14+1,2*hw);ctx.restore();}
  ring('#4a4744',0,R*.15);
  // Hazard band (3q-02, 3q-03): yellow and black diagonal stripes between thin dark edges.
  const [hx,hy,hw,hh]=ATLAS_HAZARD;
  ctx.fillStyle='#c9a634';ctx.fillRect(hx,hy,hw,hh);ctx.fillStyle='#262321';
  for(let x=-hh;x<hw;x+=32){ctx.beginPath();ctx.moveTo(hx+x,hy+hh);ctx.lineTo(hx+x+16,hy+hh);ctx.lineTo(hx+x+16+hh,hy);ctx.lineTo(hx+x+hh,hy);ctx.fill();}
  ctx.fillRect(hx,hy,hw,3);ctx.fillRect(hx,hy+hh-3,hw,3);
  // Red band (3q-03).
  const [rx,ry,rw,rh]=ATLAS_RED;ctx.fillStyle='#9c3229';ctx.fillRect(rx,ry,rw,rh);
  ctx.fillStyle='rgba(30,20,18,.5)';ctx.fillRect(rx,ry,rw,2);ctx.fillRect(rx,ry+rh-2,rw,2);
}
const atlasUV=([rx,ry,rw,rh],s,t)=>[(rx+s*rw)/512,1-(ry+(1-t)*rh)/512];

const finishes=new WeakMap();
function freighterFinishes(scene){
  if(finishes.has(scene))return finishes.get(scene);
  const mat=(label,{tex,color,spec=.1,power=20,emissive}={})=>{
    const m=new StandardMaterial(label,scene);
    if(tex)m.diffuseTexture=tex;if(color)m.diffuseColor=Color3.FromHexString(color);
    m.specularColor=new Color3(spec,spec,spec);m.specularPower=power;
    if(emissive){m.emissiveColor=Color3.FromHexString(emissive);m.diffuseColor=Color3.Black();m.disableLighting=true;}
    return m;
  };
  const atlas=canvasTexture(scene,'Bulk freighter markings',512,512,paintAtlas,false);
  const materials={
    // Module sides: mid grey ribbed plating (3q-02 lit panels).
    grey:mat('Bulk freighter module plating',{tex:canvasTexture(scene,'Bulk freighter grey panels',512,512,plating([98,97,93],23,{grime:.14}),true)}),
    // Module roofs: rust-red (3q-04).
    rust:mat('Bulk freighter rust roofs',{tex:canvasTexture(scene,'Bulk freighter rust panels',512,512,plating([92,64,58],41,{grime:.14}),true)}),
    // Disc rim, drive block, bridge cab: lighter grey (3q-01 disc).
    hull:mat('Bulk freighter hull plating',{tex:canvasTexture(scene,'Bulk freighter hull panels',512,512,plating([112,110,105],7,{grime:.12}),true)}),
    bands:mat('Bulk freighter spine bands',{tex:canvasTexture(scene,'Bulk freighter spine bands',64,256,spineBands,true),spec:.15}),
    // Joints, collars, struts, ribs and recesses: dark gunmetal (3q-01 machinery).
    dark:mat('Bulk freighter dark structure',{color:'#242426',spec:.08}),
    ribs:mat('Bulk freighter module ribs',{color:'#353431',spec:.04}),
    // Matte (polish: the glossy ball read as an emissive orange light).
    red:mat('Bulk freighter red joints',{color:'#401814',spec:.02,power:8}),
    atlas:mat('Bulk freighter decals',{tex:atlas}),
    glow:mat('Bulk freighter drive glow',{emissive:'#cfe4ff'}),
    windows:mat('Bulk freighter windows',{emissive:'#e8e2c8'}),
  };
  finishes.set(scene,materials);return materials;
}

// Authored in game metres, bow toward +Z, spine on the Z axis (layout shared with the sim hit boxes).
export function createBulkFreighter(scene,name){
  const F=freighterFinishes(scene);
  const root=new TransformNode(name,scene);
  const buckets=new Map();
  // Freight pieces (the cargo modules and their bands) go to separate meshes so an emptied hull can hide them.
  let freight=false;
  const bucket=mat=>{const key=mat+(freight?' freight':'');
    if(!buckets.has(key))buckets.set(key,{mat,freight,p:[],uv:[],ix:[]});return buckets.get(key);};
  const planar=(v,n)=>{const ax=Math.abs(n[0]),ay=Math.abs(n[1]),az=Math.abs(n[2]);
    return ay>=ax&&ay>=az?[v[2]/TILE,v[0]/TILE]:ax>=az?[v[2]/TILE,v[1]/TILE]:[v[0]/TILE,v[1]/TILE];};
  // Flat convex polygon facing `out` (outward hint).
  function poly(mat,pts,out,uvf=planar){
    let n=[0,0,0];
    for(let i=0;i<pts.length;i++){const a=pts[i],c=pts[(i+1)%pts.length];
      n[0]+=(a[1]-c[1])*(a[2]+c[2]);n[1]+=(a[2]-c[2])*(a[0]+c[0]);n[2]+=(a[0]-c[0])*(a[1]+c[1]);}
    if(Math.hypot(...n)<1e-8)return;
    n=unit(n);const facing=dot(n,out)>=0,nOut=facing?n:n.map(x=>-x);
    const b=bucket(mat),base=b.p.length/3;
    for(const v of pts){b.p.push(...v);b.uv.push(...uvf(v,nOut));}
    for(let i=1;i<pts.length-1;i++)b.ix.push(...(facing?[base,base+i+1,base+i]:[base,base+i,base+i+1]));
  }
  // Axis-aligned box from metre ranges.
  function box(mat,[x0,x1],[y0,y1],[z0,z1],uvf){
    const c=[(x0+x1)/2,(y0+y1)/2,(z0+z1)/2],h=[(x1-x0)/2,(y1-y0)/2,(z1-z0)/2];
    for(const ax of [0,1,2])for(const s of [-1,1]){
      const u=(ax+1)%3,w=(ax+2)%3,pts=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>{const v=[...c];v[ax]+=s*h[ax];v[u]+=a*h[u];v[w]+=b*h[w];return v;});
      const out=[0,0,0];out[ax]=s;poly(mat,pts,out,uvf);
    }
  }
  // Square rod between two points, t metres thick.
  function rod(mat,A,B,t){
    const d=unit(sub(B,A)),ref=Math.abs(d[1])<.9?[0,1,0]:[1,0,0];
    const u=unit(cross(d,ref)).map(v=>v*t/2),w=unit(cross(d,u)).map(v=>v*t/2);
    const c=[[1,1],[-1,1],[-1,-1],[1,-1]].map(([i,j])=>[0,1,2].map(n=>u[n]*i+w[n]*j));
    for(let k=0;k<4;k++){const c0=c[k],c1=c[(k+1)%4];
      poly(mat,[A.map((v,n)=>v+c0[n]),A.map((v,n)=>v+c1[n]),B.map((v,n)=>v+c1[n]),B.map((v,n)=>v+c0[n])],c0.map((v,n)=>v+c1[n]));}
  }
  // Surface of revolution about the axis through A along dir: profile rows [t, r, mat?] in metres traced from the
  // start to the end over the outside; a row's mat finishes the segment that ends at it. Each segment has its own
  // rings (crisp profile edges, smooth round the axis) unless smooth is set. uvf(t, s, point) gives UVs.
  function lathe(mat,A,dir,profile,sides,{smooth=false,uvf=(t,s)=>[s*sides/8,t/TILE]}={}){
    const f=unit(dir),ref=Math.abs(f[1])<.9?[0,1,0]:[1,0,0],u=unit(cross(f,ref)),w=cross(f,u);
    const at=(t,r,k)=>{const th=k*2*Math.PI/sides;return A.map((v,n)=>v+f[n]*t+(u[n]*Math.cos(th)+w[n]*Math.sin(th))*r);};
    const ring=(b,t,r)=>{const base=b.p.length/3;
      if(r<.01){const v=at(t,0,0);b.p.push(...v);b.uv.push(...uvf(t,.5,v));return Array(sides+1).fill(base);}
      for(let k=0;k<=sides;k++){const v=at(t,r,k);b.p.push(...v);b.uv.push(...uvf(t,k/sides,v));}
      return Array.from({length:sides+1},(_,k)=>base+k);};
    let prev=null;
    for(let i=1;i<profile.length;i++){
      const [t0,r0]=profile[i-1],[t1,r1,m=mat]=profile[i],b=bucket(m);
      const R0=smooth&&prev&&prev.b===b?prev.ring:ring(b,t0,r0),R1=ring(b,t1,r1);prev={b,ring:R1};
      const dt=t1-t0,dr=r1-r0;
      for(let k=0;k<sides;k++){
        const th=(k+.5)*2*Math.PI/sides,radial=[0,1,2].map(n=>u[n]*Math.cos(th)+w[n]*Math.sin(th));
        const out=[0,1,2].map(n=>-dr*f[n]+dt*radial[n]);
        for(const [a,c,d] of [[R0[k],R0[k+1],R1[k+1]],[R0[k],R1[k+1],R1[k]]]){
          if(a===c||c===d||a===d)continue;
          const V=j=>b.p.slice(j*3,j*3+3),n=cross(sub(V(c),V(a)),sub(V(d),V(a)));
          b.ix.push(...(dot(n,out)>0?[a,d,c]:[a,c,d]));
        }
      }
    }
  }
  const Z=[0,0,1],S=[-1,1];

  // Bow disc (3q-01, 3q-04): a flat lens about the vertical axis; the top carries the atlas disc, the rim and
  // underside are plain hull plating.
  const D=G.disc,discUV=(t,s,v)=>atlasUV(ATLAS_DISC,.5+(v[0])/(2*D.r),.5+(v[2]-D.z)/(2*D.r));
  lathe('hull',[0,0,D.z],[0,1,0],[[-D.under,0],[-D.under,D.r*.4],[-1.1,D.r*.94],[0,D.r],[.9,D.r*.96,'hull'],
    [D.top-.35,D.r*.5,'atlas'],[D.top,D.r*.16,'atlas'],[D.top,0,'atlas']],32,{uvf:(t,s,v)=>t>.85?discUV(t,s,v):[s*4,(t+3)/TILE]});
  // Centre light dome and its dark collar (3q-04 white centre).
  lathe('dark',[0,D.top-.1,D.z],[0,1,0],[[0,D.r*.16],[.35,D.r*.15],[.35,1.6,'glow'],[.9,1.1,'glow'],[1.1,0,'glow']],16);
  // Under-disc hub where the spine meets it.
  lathe('dark',[0,0,D.z],[0,-1,0],[[0,6],[D.under+.8,5],[D.under+1.6,2.5],[D.under+1.8,0]],16);
  // Forward antenna (3q-01): a mast on a short socket.
  lathe('dark',[0,0,D.z+D.r-1],Z,[[0,1.3],[2.5,.9],[2.5,.3],[G.antennaTip-(D.z+D.r-1),.15],[G.antennaTip-(D.z+D.r-1),0]],8);
  // Bridge cab on the aft disc top (inferred): a low rounded block, small pale windows facing forward.
  const B=G.bridge;
  lathe('hull',[0,D.top-.4,B.z],[0,1,0],[[0,B.r],[B.h*.7,B.r*.92],[B.h,B.r*.7],[B.h,0]],16,{uvf:(t,s)=>[s*3,t/TILE]});
  for(let k=-3;k<=3;k++){const a=k*.16,x=Math.sin(a)*B.r*.93,z=B.z+Math.cos(a)*B.r*.93,y=D.top-.4+B.h*.45;
    poly('windows',[[x-.45*Math.cos(a),y-.35,z+.45*Math.sin(a)],[x+.45*Math.cos(a),y-.35,z-.45*Math.sin(a)],[x+.45*Math.cos(a),y+.35,z-.45*Math.sin(a)],[x-.45*Math.cos(a),y+.35,z+.45*Math.sin(a)]].map(p=>[p[0]*1.04,p[1],B.z+(p[2]-B.z)*1.04]),[Math.sin(a),0,Math.cos(a)]);}

  // Spine (3q-01, 3q-02): banded cylinders between dark collar joints; a red ball at the disc neck (3q-03).
  const P=G.spine,bandUV=(t,s,v)=>[s*2,v[2]/20];
  const joints=G.joints,stops=[P.aft,...[...joints].sort((a,b)=>a-b),P.fore];
  for(let i=1;i<stops.length;i++){
    const z0=stops[i-1],z1=stops[i];
    lathe('bands',[0,0,0],Z,[[z0+1.6,P.r-.6],[z0+1.6,P.r],[z1-1.6,P.r],[z1-1.6,P.r-.6]],20,{uvf:bandUV});
  }
  for(const z of joints)lathe('dark',[0,0,z],Z,[[-2.2,0],[-2.2,P.r+.4],[-1.4,P.r+.4],[-1.4,P.r*.62],[1.4,P.r*.62],[1.4,P.r+.4],[2.2,P.r+.4],[2.2,0]],20);
  lathe('dark',[0,0,P.fore],Z,[[-2.2,0],[-2.2,P.r+.4],[-1.4,P.r+.4],[-1.4,P.r*.62],[D.z-P.fore-D.r*.3,P.r*.62],[D.z-P.fore-D.r*.3,0]],20);
  lathe('red',[0,0,P.fore+.2],[0,1,0],[[-4,0],[-3.4,2.2],[-2,3.4],[0,4],[2,3.4],[3.4,2.2],[4,0]],18,{smooth:true});
  // Ventral strut cluster behind the disc (3q-01): a machinery box with four diagonal legs to the disc underside.
  box('dark',[-2.6,2.6],[-P.r-2.4,-P.r+.6],[P.fore-6,P.fore-1]);
  for(const s of S){rod('dark',[s*2,-P.r-1.8,P.fore-1.5],[s*6,-D.under+.2,D.z-D.r*.55],.8);
    rod('dark',[s*2,-P.r-1.8,P.fore-5.5],[s*8,-1.6,D.z-D.r*.7],.8);}

  // Drive block (rear-01): a rounded block on the spine end between the aft slabs, one main bell.
  const E=G.drive;
  lathe('hull',[0,0,0],Z,[[E.aft,0],[E.aft,E.r-1],[E.aft+1,E.r],[E.fore-1.2,E.r],[E.fore,E.r-1.4],[E.fore,0]],20,{uvf:(t,s)=>[s*5,t/TILE]});
  lathe('dark',[0,0,E.aft],[0,0,-1],[[0,E.bell+.5],[.6,E.bell+.4],[E.bellLen,E.bell+.2],[E.bellLen,E.bell-.3],[1.4,E.bell*.8],[1.4,E.bell*.55],[1.6,E.bell*.5,'glow'],[1.6,0,'glow']],20);
  for(const s of S)box('dark',[-1.2,1.2],[s*E.r-.8,s*E.r+.8].sort((a,b)=>a-b),[E.aft+1,E.fore-1]);
  // Spine to drive block sleeve.
  lathe('dark',[0,0,E.fore],Z,[[0,E.r-1.4],[0,P.r+.6],[P.aft-E.fore+1.6,P.r+.6],[P.aft-E.fore+1.6,0]],20);

  // Cargo slabs (3q-01, 3q-02): long, low plates, four to five times as long as tall, with lengthwise channels and
  // sloped ends, stacked two high in two bays a side. They hang from a dark clamp frame (3q-01, 3q-02 machinery):
  // rails and posts along the inner faces, arms from the spine and the ventral keel, and a deck plate beneath.
  // Only the slabs and their strips are freight; the frame stays on an emptied hull.
  const M=G.modules,KL=G.keel,c=M.chamfer,W=M.width;
  const zAft=M.bays[0][0],zFore=M.bays.at(-1)[1],yLow=M.tiers[0][0],yTop=M.tiers.at(-1)[1];
  box('dark',[-KL.half,KL.half],[KL.bottom,KL.top],[P.aft,P.fore-1]);
  box('dark',[-M.inner+.4,M.inner-.4],[KL.bottom-.6,KL.bottom],[zAft+2,zFore-2]);
  for(const s of S){
    const X=a=>s*(M.inner+a),xr=(a,b)=>[X(a),X(b)].sort((p,q)=>p-q);
    for(const [y0,y1] of M.tiers)box('dark',xr(-1.3,-.1),[(y0+y1)/2-.7,(y0+y1)/2+.7],[zAft+1,zFore-1]);
    const posts=Math.round((zFore-zAft)/7.5);
    for(let j=0;j<=posts;j++){
      const z=zAft+1.5+j*(zFore-zAft-3)/posts;
      box('dark',xr(-1.1,-.3),[yLow+.5,yTop-.5],[z-.45,z+.45]);
      if(j%2)continue;
      // Upper arm from the spine flank, lower arm from the keel, a diagonal brace between them.
      const yu=(M.tiers[1][0]+M.tiers[1][1])/2,yl=(M.tiers[0][0]+M.tiers[0][1])/2;
      rod('dark',[s*(Math.sqrt(P.r*P.r-yu*yu)-.3),yu,z],[X(-1),yu,z],1.1);
      rod('dark',[s*KL.half,yl,z],[X(-1),yl,z],1.1);
      rod('dark',[s*KL.half,KL.top-.5,z],[X(-1),yu-1,z],.7);
    }
  }
  const full=(y0,y1)=>[[0,y0],[0,y1-c],[c,y1],[W-c,y1],[W,y1-c],[W,y0+c],[W-c,y0]];
  for(const s of S)for(const [bay,[z0,z1]] of M.bays.entries())for(const [tier,[y0,y1]] of M.tiers.entries()){
    const X=a=>s*(M.inner+a),xr=(a,b)=>[X(a),X(b)].sort((p,q)=>p-q),h=y1-y0;
    freight=true;
    const sec=full(y0,y1),ca=W/2,cy=(y0+y1)/2;
    // Sloped end: the end face is the section pulled in to 55 % of the height and 90 % of the width.
    const endSec=sec.map(([a,y])=>[ca+(a-ca)*.9,cy+(y-cy)*.55]);
    const st=[[z0,endSec],[z0+M.slope,sec],[z1-M.slope,sec],[z1,endSec]];
    const roofMat=tier===1&&bay===0?'rust':'grey';
    for(let i=1;i<st.length;i++){
      const [za,A]=st[i-1],[zb,Bs]=st[i];
      for(let k=0;k<A.length;k++){
        const a=A[k],e=A[(k+1)%A.length],b0=Bs[k],b1=Bs[(k+1)%A.length];
        const q=[[X(a[0]),a[1],za],[X(e[0]),e[1],za],[X(b1[0]),b1[1],zb],[X(b0[0]),b0[1],zb]];
        const ma=(a[0]+e[0])/2-ca,my=(a[1]+e[1])/2-cy;
        let nl=unit([e[1]-a[1],-(e[0]-a[0])]);if(nl[0]*ma+nl[1]*my<0)nl=nl.map(v=>-v);
        const outward=[s*nl[0],nl[1],0],out=i===2?outward:unit([outward[0],outward[1],i===1?-1.4:1.4]);
        poly(nl[1]>.6?roofMat:'grey',q,out);
      }
    }
    for(const [zz,end] of [[z0,-1],[z1,1]])poly('grey',endSec.map(([a,y])=>[X(a),y,zz]),[0,0,end]);
    // Lengthwise channels: two ribs on the outer face, three on the roof (3q-01 channelled stack, 3q-02 roof grid).
    const za=z0+M.slope+.4,zb=z1-M.slope-.4;
    for(const f of [.36,.64])box('ribs',xr(W-.05,W+.45),[y0+h*f-.4,y0+h*f+.4],[za,zb]);
    for(const f of [.3,.5,.7])box('ribs',xr(W*f-.4,W*f+.4),[y1-.05,y1+.3],[za,zb]);
    // Thin hazard strips along the outer top edge and the roof's outer edge (3q-02); a thin red band (3q-03).
    const n=Math.max(1,Math.round((zb-za)/7)),dz=(zb-za)/n,xs=X(W)+s*.06;
    for(let j=0;j<n;j++){const a0=za+j*dz,a1=a0+dz,u=v=>(v[2]-a0)/dz;
      const side=(rect,ya,yb2)=>poly('atlas',[[xs,ya,a0],[xs,ya,a1],[xs,yb2,a1],[xs,yb2,a0]],[s,0,0],v=>atlasUV(rect,u(v),(v[1]-ya)/(yb2-ya)));
      side(ATLAS_HAZARD,y1-c-.65,y1-c-.05);
      if(tier===0)side(ATLAS_RED,y0+c+.1,y0+c+.6);
      const xa=X(W-c-1.3),xb=X(W-c-.6);
      poly('atlas',[[xa,y1+.04,a0],[xb,y1+.04,a0],[xb,y1+.04,a1],[xa,y1+.04,a1]],[0,1,0],v=>atlasUV(ATLAS_HAZARD,u(v),Math.abs(v[0]-xa)/.7));
    }
    freight=false;
  }

  // Sockets for the drive plume, bow braking jets and maneuvering banks (ship-effects.js), in root metres.
  const driveSockets=[[0,0,E.aft-E.bellLen-.2,E.bell*1.5]];
  const brakeSockets=S.map(s=>[s*3,0,D.z+D.r+.3,1.1]);
  const maneuverBanks=[];
  for(const s of S)maneuverBanks.push([s*(D.r+.3),0,D.z,1.4],[s*(E.r+.3),0,(E.aft+E.fore)/2-2.5,1.4]);
  for(const [x,y,z,d] of maneuverBanks)box('dark',[x-Math.sign(x)*1.6,x+Math.sign(x)*.2].sort((a,b)=>a-b),[y-d*.6,y+d*.6],[z-d,z+d]);

  const freightMeshes=[];
  for(const [,{mat,freight:load,p,uv,ix}] of buckets){
    const data=new VertexData();data.positions=p;data.uvs=uv;data.indices=ix;data.normals=[];
    VertexData.ComputeNormals(p,ix,data.normals);
    const mesh=new Mesh(name+' '+F[mat].name+(load?' freight':''),scene);data.applyToMesh(mesh);
    mesh.material=F[mat];mesh.isPickable=true;mesh.parent=root;
    if(load)freightMeshes.push(mesh);
  }
  root.metadata={driveSockets,maneuverBanks,brakeSockets,freightMeshes};
  return root;
}

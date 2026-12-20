import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData.js';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
import {canvasTexture,scratchLayer,blurLayer} from './hull-canvas.js';
import {paintEarthForceEmblem,paintNamePlate} from './earthforce-markings.js';
import {novaBow,novaKeelHalf,novaSpine,novaCollars,novaCollar,novaStern,novaDrives,novaSpike,novaTurrets,novaBowPods} from '../../packages/sim/nova-layout.mjs';

// EarthForce Nova-class dreadnought, built from the reference images (2026-12-04). The Nova had no hull in the game
// before this module. References (private study copies, docs/reviews/evidence/ship-refs/nova/): the canon CGI frame
// nova-3q-01.png (640x409, "SCHWARZKOPF") leads for shape and colour; the painted AoG miniatures give the profile
// (nova-mini-side-01.jpg, left ship), plan (nova-mini-top-01.jpg) and bow-on silhouette (nova-mini-front-01.jpg); the
// fan plan render nova-top-02.jpg is used for plan proportions only. Geometry lives in packages/sim/nova-layout.mjs
// (shared with the hit boxes). Measured in side-view pixels (px) of side-01: bow face x=64 .. nozzle ends x=508.
//
//  feature               reference            measured                                     ratio of hull (444 px = 264 m)
//  hull length           side-01              bow face x=64 .. nozzle ends x=508            1.000
//  bow block             side-01, 3q-01       x=64..123, top y=54, slab bottom y=123        0.133 long, 0.155 tall (slab)
//                                             top raised 11.1 m so the bow towers over the dorsal turrets (3q-01)
//    top-front chamfer   side-01, 3q-01       (76,54) -> (66,72)
//    aft-top chamfer     side-01              (111,54) -> (123,69)
//    V keel              side-01, front-01    front edge (64,123)->(83,163), aft (120,123)->(96,163); flat bottom 2.5 m
//    width               top-01, top-02       40 of 290 px (top-01), 105 of 871 px (top-02) -> +-17 m   0.129 wide
//  spine                 side-01, top-01/02   y 62..112; plan 23 of 290 px and 70 of 871 px -> +-10.5 m
//  gun collars (3)       side-01              turret bodies at x=188, 305, 395
//  turret barrels        side-01, 3q-01       dorsal A x=120..197 (muzzle just aft of the bow block), dark in 3q-01
//  bow guns (2 a side)   side-01, 3q-01       four barrels at y 80, 93, 103, 115, muzzles x=27..35 (20 m ahead)
//  stern block           side-01, top-02      x=395..455, y 53..117; flares in plan 70 -> 160 px of 871 (top-02); the
//                                             miniature's plan keeps it near the bow's width, so +-19 m
//  drives (2 x 2)        side-01, top-02      nozzles x=470..508, y 54..76 and 89..109 (12 m across); red band x=455..470
//  stern spike           side-01, top-02      x=470..520, y 80..88
//  bow masts             3q-01                two, at the front of the bow top, about 0.3 of the bow's height tall
//  forward boom          side-01, 3q-01       from the keel front at y=143 forward to x=33
//  ventral mast          3q-01                down from the keel bottom, about 12 m
// Inferred: the bow block's width (two plan views disagree, 32..36 m), the turret count per collar (the miniature
// shows a dorsal, a ventral and flank guns on each; the CGI is too dark to count), the drive colours (painted
// miniatures; the CGI frame does not show the stern), the hazard-framed marking content (3q-01 shows a hazard box
// with a ship letter; the canon EarthForce emblem replaces the letter), the light rows.
// Colour from 3q-01: neutral dark grey plating (lit ~#494849), dark gunmetal barrels, red-lit window groups on the
// spine flanks.
const TILE=16;                                  // plating texture repeat, metres (4 x 8 plates)

const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const cross=(u,w)=>[u[1]*w[2]-u[2]*w[1],u[2]*w[0]-u[0]*w[2],u[0]*w[1]-u[1]*w[0]];
const dot=(u,w)=>u[0]*w[0]+u[1]*w[1]+u[2]*w[2];
const unit=v=>{const l=Math.hypot(...v)||1;return v.map(x=>x/l);};
const lerp=(a,b,t)=>a+(b-a)*t;

const finishes=new WeakMap();
function seeded(seed){return ()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);}
// Weathered plating, painted on a CPU scratch canvas: stacked 128 px plate columns broken at random into plates one to
// three rows (64 px) tall, some columns split in two; tones +-7 %, thin seams, fine mottling blurred once as its own
// layer, the odd darker hatch, and soft wrapped grime (3q-01: an even, slightly dirty dark grey).
function plating([r0,g0,b0],seed,grime=.1){
  return (ctx,W,H)=>{
    const r=seeded(seed),rgb=(f,a=1)=>'rgba('+[r0,g0,b0].map(c=>Math.round(Math.min(255,c*f))).join(',')+','+a+')';
    const mott=scratchLayer(W,H),m=mott.ctx,marks=[];
    for(let x=0;x<W;x+=128)for(let y=0;y<H;){
      const h=64*Math.min((H-y)/64,1+Math.floor(r()*3)),split=r()<.3;
      for(const [px,pw] of split?[[x,64],[x+64,64]]:[[x,128]]){
        const f=1+(r()-.5)*.14;ctx.fillStyle=rgb(f);ctx.fillRect(px,y,pw,h);
        for(let i=0;i<pw*h/90;i++){const s=1+r()*4;m.fillStyle=rgb(f*(1+(r()-.6)*.16),.35);m.fillRect(px+r()*pw,y+r()*h,s*1.5,s);}
        marks.push([px,y,pw,h,f,r()<.12?[12+r()*(pw-44),14+r()*(pw-40)]:null]);
      }
      y+=h;
    }
    blurLayer(ctx,mott,1.5);
    for(const [px,y,pw,h,f,hatch] of marks){
      if(hatch){ctx.fillStyle=rgb(f*.86,.75);ctx.fillRect(px+hatch[0],y+12,hatch[1],h*.35);}
      ctx.fillStyle=rgb(f*.62);ctx.fillRect(px,y,pw,2);ctx.fillRect(px,y,2,h);
    }
    for(let i=0;i<80;i++){
      const cx=r()*W,cy=r()*H,rad=(22+r()*24)*W/512,sy=.45+r()*.4;
      for(const ox of [-W,0,W])for(const oy of [-H,0,H]){
        const g=ctx.createRadialGradient(cx+ox,cy+oy,0,cx+ox,cy+oy,rad);
        g.addColorStop(0,'rgba(18,18,18,'+grime+')');g.addColorStop(.6,'rgba(18,18,18,'+grime*.55+')');g.addColorStop(1,'rgba(18,18,18,0)');
        ctx.save();ctx.translate(cx+ox,cy+oy);ctx.scale(1,sy);ctx.translate(-cx-ox,-cy-oy);
        ctx.fillStyle=g;ctx.fillRect(cx+ox-rad,cy+oy-rad,2*rad,2*rad);ctx.restore();
      }
    }
  };
}
// Atlas cells (512 x 256 canvas px, alpha-tested decals; canvas top is v=1).
const AW=512,AH=256;
const ATLAS_PLATE=[256,0,256,64],ATLAS_HAZARD=[0,0,128,128],ATLAS_FACE=[128,0,128,128];
function paintAtlas(ctx){
  ctx.clearRect(0,0,AW,AH);
  // Shared blank plate, its pale outer rim overpainted dark grey so no light outline shows (brief lesson 5).
  paintNamePlate(ctx,ATLAS_PLATE);
  {const [px,py,pw,ph]=ATLAS_PLATE;ctx.strokeStyle='#38393c';ctx.lineWidth=10;ctx.strokeRect(px+5,py+5,pw-10,ph-10);}
  // Hazard-framed box on the keel flank (3q-01): yellow and black diagonal stripes round a dark field carrying the
  // EarthForce emblem.
  const [hx,hy,hw,hh]=ATLAS_HAZARD;
  ctx.save();ctx.beginPath();ctx.rect(hx,hy,hw,hh);ctx.clip();
  ctx.fillStyle='#1c1c1c';ctx.fillRect(hx,hy,hw,hh);ctx.fillStyle='#b89a2c';
  for(let k=-hh;k<hw;k+=16){ctx.beginPath();ctx.moveTo(hx+k,hy+hh);ctx.lineTo(hx+k+8,hy+hh);ctx.lineTo(hx+k+8+hh,hy);ctx.lineTo(hx+k+hh,hy);ctx.closePath();ctx.fill();}
  ctx.restore();
  ctx.fillStyle='#3a3b3e';ctx.fillRect(hx+16,hy+16,hw-32,hh-32);
  paintEarthForceEmblem(ctx,[hx+16,hy+16,hw-32,hh-32],38,40);
  // Bow front face (front-01: a dark recessed face): near-black panel with grey frames and window slots.
  const [fx,fy,fw,fh]=ATLAS_FACE;
  ctx.fillStyle='#3a3b3e';ctx.fillRect(fx,fy,fw,fh);
  ctx.fillStyle='#26272a';for(const [u,v,w,h] of [[.1,.12,.35,.3],[.55,.12,.35,.3],[.1,.55,.8,.3]])ctx.fillRect(fx+u*fw,fy+v*fh,w*fw,h*fh);
  ctx.fillStyle='#4c4d51';ctx.fillRect(fx+.47*fw,fy+.1*fh,.06*fw,.8*fh);
}
function novaFinishes(scene){
  if(finishes.has(scene))return finishes.get(scene);
  const mat=(label,{tex,color,spec=.1,power=24,emissive,alpha}={})=>{
    const m=new StandardMaterial(label,scene);
    if(tex)m.diffuseTexture=tex;if(color)m.diffuseColor=Color3.FromHexString(color);
    m.specularColor=new Color3(spec,spec,spec);m.specularPower=power;
    if(emissive){m.emissiveTexture=tex;m.diffuseColor=Color3.Black();m.disableLighting=true;}
    if(alpha)tex.hasAlpha=true;
    return m;
  };
  const materials={
    plating:mat('Nova grey plating',{tex:canvasTexture(scene,'Nova grey panels',512,512,plating([62,62,64],61,.08),true)}),
    // Turret mounts, collars, housings and stern ribs: a step darker so the gun clusters read (3q-01).
    mounts:mat('Nova turret mounts',{tex:canvasTexture(scene,'Nova mount panels',256,256,plating([47,47,50],17,.05),true),spec:.1,power:16}),
    // Barrels: dark gunmetal with a soft sheen (3q-01).
    barrels:mat('Nova gun barrels',{color:'#1c1d20',spec:.12,power:28}),
    dark:mat('Nova dark structure',{color:'#1b1c1e',spec:.06}),
    // Drives: the painted miniatures and top-02 show a red band and blue nozzles; the CGI frame does not show the stern,
    // so the paint is toned to the CGI gunmetal: a dull oxide band and blue-cast dark nozzles (inferred).
    band:mat('Nova drive band',{color:'#3a2a29',spec:.1}),
    nozzle:mat('Nova drive nozzles',{color:'#262a33',spec:.15,power:20}),
    // Left: pale blue drive glow (recessed in each nozzle); middle: red window light (3q-01); right: pale window light.
    lights:mat('Nova lights',{tex:canvasTexture(scene,'Nova glow and windows',192,64,(ctx)=>{
      const g=ctx.createRadialGradient(32,32,1,32,32,32);
      g.addColorStop(0,'#eef4ff');g.addColorStop(.4,'#bccff2');g.addColorStop(.8,'#8099cf');g.addColorStop(1,'#4c5f92');
      ctx.fillStyle=g;ctx.fillRect(0,0,64,64);ctx.fillStyle='#ff4a36';ctx.fillRect(64,0,64,64);ctx.fillStyle='#ece8dc';ctx.fillRect(128,0,64,64);
    },false),emissive:true}),
    atlas:mat('Nova markings',{tex:canvasTexture(scene,'Nova markings',AW,AH,paintAtlas,false),alpha:true}),
  };
  finishes.set(scene,materials);return materials;
}
const atlasUV=([rx,ry,rw,rh],s,t)=>[(rx+s*rw)/AW,1-(ry+(1-t)*rh)/AH];
const GLOW=(cx,cy,R)=>v=>[(1+(v[0]-cx)/R*.96)/6,.5+(v[1]-cy)/R*.48];
const RED=()=>[.5,.5],PALE=()=>[.83,.5];

// The model is authored in game metres (264 m hull), bow toward +Z, drive axis on the Z axis.
export function createNova(scene,name){
  const F=novaFinishes(scene);
  const root=new TransformNode(name,scene);
  const buckets=new Map();
  const bucket=mat=>{if(!buckets.has(mat))buckets.set(mat,{p:[],uv:[],ix:[]});return buckets.get(mat);};
  const planar=(v,n)=>{const ax=Math.abs(n[0]),ay=Math.abs(n[1]),az=Math.abs(n[2]);
    return ay>=ax&&ay>=az?[v[2]/TILE,v[0]/TILE]:ax>=az?[v[2]/TILE,v[1]/TILE]:[v[0]/TILE,v[1]/TILE];};
  // Flat convex polygon facing `out` (outward hint).
  function poly(mat,pts,out,uvf=planar){
    let n=[0,0,0];
    for(let i=0;i<pts.length;i++){const a=pts[i],c=pts[(i+1)%pts.length];
      n[0]+=(a[1]-c[1])*(a[2]+c[2]);n[1]+=(a[2]-c[2])*(a[0]+c[0]);n[2]+=(a[0]-c[0])*(a[1]+c[1]);}
    if(Math.hypot(...n)<1e-9)return;
    n=unit(n);const facing=dot(n,out)>=0,nOut=facing?n:n.map(x=>-x);
    const b=bucket(mat),base=b.p.length/3;
    for(const v of pts){b.p.push(...v);b.uv.push(...uvf(v,nOut));}
    for(let i=1;i<pts.length-1;i++)b.ix.push(...(facing?[base,base+i+1,base+i]:[base,base+i,base+i+1]));
  }
  // Lofted solid through rings of 3D points (same count); facets flat-shaded, faced away from the ring centres.
  function loft(mat,rings,{capStart,capEnd}={}){
    const centre=R=>R.reduce((s,v)=>s.map((x,j)=>x+v[j]/R.length),[0,0,0]);
    for(let i=1;i<rings.length;i++){
      const A=rings[i-1],B=rings[i],N=A.length,c=centre([...A,...B]);
      for(let k=0;k<N;k++){
        const q=[A[k],A[(k+1)%N],B[(k+1)%N],B[k]],mid=centre(q),o=sub(mid,c);
        poly(typeof mat==='function'?mat(mid):mat,q,[o[0],o[1],0]);
      }
    }
    if(capStart)poly(capStart,rings[0],sub(centre(rings[0]),centre(rings[1])));
    if(capEnd)poly(capEnd,rings.at(-1),sub(centre(rings.at(-1)),centre(rings.at(-2))));
  }
  // Chamfered rectangle section at z: half-width w, y from bot to top, corner chamfer c.
  const oct=(z,w,bot,top,c)=>[[w-c,top],[w,top-c],[w,bot+c],[w-c,bot],[-w+c,bot],[-w,bot+c],[-w,top-c],[-w+c,top]].map(([x,y])=>[x,y,z]);
  // Box with chamfered edges, centre c, size [w,h,l], chamfer e.
  function cbox(mat,[x,y,z],[w,h,l],e=.6){
    const s=(dz,i)=>oct(z+dz,w/2-i,y-h/2+i,y+h/2-i,Math.max(.05,e-i)).map(([px,py,pz])=>[px+x,py,pz]);
    loft(mat,[s(-l/2,e),s(-l/2+e,0),s(l/2-e,0),s(l/2,e)],{capStart:mat,capEnd:mat});
  }
  // Plain box from corner ranges.
  function box(mat,[x0,x1],[y0,y1],[z0,z1]){
    const c=[(x0+x1)/2,(y0+y1)/2,(z0+z1)/2],h=[(x1-x0)/2,(y1-y0)/2,(z1-z0)/2];
    for(const ax of [0,1,2])for(const s of [-1,1]){
      const u=(ax+1)%3,w=(ax+2)%3,pts=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>{const v=[...c];v[ax]+=s*h[ax];v[u]+=a*h[u];v[w]+=b*h[w];return v;});
      const out=[0,0,0];out[ax]=s;poly(mat,pts,out);
    }
  }
  // Smooth surface of revolution about the axis from point a along dir: profile rows [distance, radius]; a radius
  // under .01 is one pole vertex.
  function revolve(mat,a,dir,profile,sides,{inward=false,uvf=(t,s)=>[s*2,t*2]}={}){
    const f=unit(dir),ref=Math.abs(f[1])<.9?[0,1,0]:[1,0,0],u=unit(cross(f,ref)),w=cross(f,u),b=bucket(mat);
    const len=profile.at(-1)[0]-profile[0][0]||1;
    const rings=profile.map(([t,r])=>{const c=a.map((v,n)=>v+f[n]*t);
      const add=(v,s)=>{b.p.push(...v);b.uv.push(...uvf((t-profile[0][0])/len,s));return b.p.length/3-1;};
      return r<.01?[add(c,0)]:Array.from({length:sides},(_,k)=>{const th=k*2*Math.PI/sides;
        return add(c.map((v,n)=>v+(u[n]*Math.cos(th)+w[n]*Math.sin(th))*r),k/sides);});});
    const V=i=>b.p.slice(i*3,i*3+3);
    const tri=(i,j,k,c)=>{const n=cross(sub(V(j),V(i)),sub(V(k),V(i))),m=[0,1,2].map(q=>(V(i)[q]+V(j)[q]+V(k)[q])/3);
      b.ix.push(...((dot(n,sub(m,c))>0)!==inward?[i,k,j]:[i,j,k]));};
    for(let i=1;i<rings.length;i++){
      const R0=rings[i-1],R1=rings[i],c=a.map((v,n)=>v+f[n]*(profile[i-1][0]+profile[i][0])/2);
      for(let k=0;k<sides;k++){
        const a0=R0[k%R0.length],a1=R0[(k+1)%R0.length],b0=R1[k%R1.length],b1=R1[(k+1)%R1.length];
        if(a0!==a1)tri(a0,a1,b1,c);if(b0!==b1)tri(a0,b1,b0,c);
      }
    }
  }
  const disc=(mat,c,r,sides,out,uvf)=>{const f=unit(out),ref=Math.abs(f[1])<.9?[0,1,0]:[1,0,0],u=unit(cross(f,ref)),w=cross(f,u);
    poly(mat,Array.from({length:sides},(_,k)=>{const th=k*2*Math.PI/sides;return c.map((v,n)=>v+(u[n]*Math.cos(th)+w[n]*Math.sin(th))*r);}),f,uvf);};
  const rod=(mat,a,b,r,sides=8)=>{const d=sub(b,a),l=Math.hypot(...d);revolve(mat,a,d,[[0,r],[l,r]],sides);};
  const S=[-1,1];

  // Bow block: the measured side outline extruded +-17 m with 1.2 m bevels on every edge, over the V keel.
  {
    const {outline,half}=novaBow,bev=1.2,N=outline.length;
    let area=0;for(let i=0;i<N;i++){const [a,b]=outline[i],[c,d]=outline[(i+1)%N];area+=a*d-c*b;}
    const sg=Math.sign(area);
    // Inward offset of each edge (z,y plane), then the inset outline from adjacent edge intersections.
    const edges=outline.map((p,i)=>{const q=outline[(i+1)%N],d=unit([q[0]-p[0],q[1]-p[1],0]),n=[-d[1]*sg,d[0]*sg];
      return {p:[p[0]+n[0]*bev,p[1]+n[1]*bev],d};});
    const inset=outline.map((_,i)=>{const e0=edges[(i+N-1)%N],e1=edges[i];
      const det=e0.d[0]*(-e1.d[1])-e0.d[1]*(-e1.d[0]),dx=e1.p[0]-e0.p[0],dy=e1.p[1]-e0.p[1];
      const t=(dx*(-e1.d[1])-dy*(-e1.d[0]))/det;return [e0.p[0]+e0.d[0]*t,e0.p[1]+e0.d[1]*t];});
    const at=([z,y],x)=>[x,y,z];
    for(const s of S){
      poly('plating',inset.map(p=>at(p,s*half)),[s,0,0]);
      for(let i=0;i<N;i++){const j=(i+1)%N,mid=[(outline[i][0]+outline[j][0])/2,(outline[i][1]+outline[j][1])/2];
        const o=[s,mid[1]-inset.reduce((t,p)=>t+p[1]/N,0),mid[0]-inset.reduce((t,p)=>t+p[0]/N,0)];
        poly('plating',[at(inset[i],s*half),at(inset[j],s*half),at(outline[j],s*(half-bev)),at(outline[i],s*(half-bev))],[o[0]*.5,o[1],o[2]]);}
    }
    for(let i=0;i<N;i++){const j=(i+1)%N,mid=[(outline[i][0]+outline[j][0])/2,(outline[i][1]+outline[j][1])/2];
      const c=outline.reduce((t,p)=>[t[0]+p[0]/N,t[1]+p[1]/N],[0,0]);
      poly('plating',[at(outline[i],half-bev),at(outline[j],half-bev),at(outline[j],-half+bev),at(outline[i],-half+bev)],[0,mid[1]-c[1],mid[0]-c[0]]);}
    // V keel: sloped flanks from +-17 at the slab bottom to +-2.5 at the flat bottom (front-01, 3q-01).
    const K=novaBow.keel,T=(x,z)=>[x,K.top,z],Bt=(x,z)=>[x,K.bottom,z];
    for(const s of S)poly('plating',[T(s*half,K.aftTop),T(s*half,K.frontTop),Bt(s*K.half,K.frontBottom),Bt(s*K.half,K.aftBottom)],[s,-.6,0]);
    poly('plating',[T(half,K.frontTop),T(-half,K.frontTop),Bt(-K.half,K.frontBottom),Bt(K.half,K.frontBottom)],[0,-.5,1]);
    poly('plating',[T(half,K.aftTop),T(-half,K.aftTop),Bt(-K.half,K.aftBottom),Bt(K.half,K.aftBottom)],[0,-.5,-1]);
    poly('plating',[Bt(K.half,K.aftBottom),Bt(K.half,K.frontBottom),Bt(-K.half,K.frontBottom),Bt(-K.half,K.aftBottom)],[0,-1,0]);
    // Front face (front-01): dark recessed panel with window slots, between the chamfer and the keel.
    const fz=y=>lerp(outline[2][0],outline[1][0],(y-outline[2][1])/(outline[1][1]-outline[2][1]))+.15;
    poly('atlas',[[11,4,fz(4)],[-11,4,fz(4)],[-11,-17,fz(-17)],[11,-17,fz(-17)]],[0,0,1],v=>atlasUV(ATLAS_FACE,(11-v[0])/22,(v[1]+17)/21));
    // Name plate (blank) on the slab's upper flank and the hazard-framed emblem on the keel flank (3q-01).
    for(const s of S){
      const x=s*(half+.08),u=z=>s>0?(z-104)/16:(120-z)/16;
      poly('atlas',[[x,25,104],[x,25,120],[x,21,120],[x,21,104]],[s,0,0],v=>atlasUV(ATLAS_PLATE,u(v[2]),(v[1]-21)/4));
      const kx=y=>s*(novaKeelHalf(y)+.1),y0=-37,y1=-27,z0=107,z1=117,uk=z=>s>0?(z-z0)/(z1-z0):(z1-z)/(z1-z0);
      poly('atlas',[[kx(y1),y1,z0],[kx(y1),y1,z1],[kx(y0),y0,z1],[kx(y0),y0,z0]],[s,-.6,0],v=>atlasUV(ATLAS_HAZARD,uk(v[2]),(v[1]-y0)/(y1-y0)));
      // Pale lit windows along the slab flank.
      for(let z=103;z<=127;z+=4.8)poly('lights',[[x,8.9,z],[x,8.9,z+.7],[x,8.4,z+.7],[x,8.4,z]],[s,0,0],PALE);
      // Sensor pod under the slab on the keel's front slope, rounded nose forward (3q-01).
      const PD=novaBowPods;
      revolve('mounts',[s*PD.x,PD.y,PD.aft],[0,0,1],[[0,PD.r],[PD.fore-PD.aft-5,PD.r],[PD.fore-PD.aft-2.5,PD.r*.72],[PD.fore-PD.aft-.7,PD.r*.33],[PD.fore-PD.aft,.01]],12);
    }
    // Masts on the bow top near the front (3q-01), a ventral mast under the keel and the forward boom (side-01).
    const top=outline[0][1];
    rod('dark',[-5,top-.5,121],[-5,top+20,121],.45);rod('dark',[5,top-.5,113],[5,top+17,113],.45);
    rod('dark',[-5,top+12,121],[-1.5,top+12,121],.25,6);
    rod('dark',[0,K.bottom+.5,117],[0,K.bottom-11.5,117],.45);
    const zf=lerp(K.frontTop,K.frontBottom,(K.top+34.5)/(K.top-K.bottom));
    rod('dark',[0,-34.5,zf-1],[0,-34.5,150.4],.55);
    box('mounts',[-1.6,1.6],[-36,-33],[zf-.5,zf+2.5]);
  }

  // Spine: chamfered box beam from inside the bow to inside the stern block.
  const P=novaSpine;
  loft('plating',[oct(P.aft,P.half,P.bottom,P.top,1.5),oct(P.fore,P.half,P.bottom,P.top,1.5)]);
  // Conduits along both flanks and a dorsal walkway (side-01 shows the long runs between the gun collars).
  for(const s of S)for(const y of [8.5,-11])rod('mounts',[s*(P.half+.5),y,P.aft+2],[s*(P.half+.5),y,P.fore-3],.65,8);
  box('mounts',[-3,3],[P.top,P.top+1.2],[P.aft+6,P.fore-6]);
  // Greebles: seeded blocks on the spine flanks, top and bottom between the collars (side-01, 3q-01).
  {
    const r=seeded(911),C=novaCollar,spans=[[novaCollars[0]+C.length/2+1,P.fore-6],[novaCollars[1]+C.length/2+1,novaCollars[0]-C.length/2-1],
      [novaCollars[2]+C.length/2+1,novaCollars[1]-C.length/2-1]];
    for(const [z0,z1] of spans){
      for(let z=z0;z<z1-2;){
        const l=2+r()*6,zz=Math.min(z+l,z1);
        for(const s of S){
          if(r()<.9){const y=-13+r()*20,h=1.5+r()*4,d=.5+r()*1.1;box(r()<.3?'dark':'mounts',s>0?[P.half,P.half+d]:[-P.half-d,-P.half],[y,Math.min(y+h,P.top-1)],[z,zz]);}
          // A smaller second block stacked on about half of them (3q-01: dense, layered greebling).
          if(r()<.3){const y=-14+r()*22,h=.8+r()*2,d=1.2+r()*1.2,zc=z+r()*(zz-z)*.5;box('dark',s>0?[P.half,P.half+d]:[-P.half-d,-P.half],[y,Math.min(y+h,P.top-1)],[zc,Math.min(zc+1+r()*3,zz)]);}
        }
        if(r()<.5){const w=2+r()*5,x=(r()-.5)*(2*P.half-w-4);box('mounts',[x-w/2,x+w/2],[P.top,P.top+.6+r()*1.6],[z,zz]);}
        if(r()<.5){const w=2+r()*5,x=(r()-.5)*(2*P.half-w-4);box('mounts',[x-w/2,x+w/2],[P.bottom-.6-r()*1.6,P.bottom],[z,zz]);}
        z=zz+.6+r()*2.5;
      }
    }
  }
  // Per bay between the collars: four low blocks and a pair of conduit runs on the spine top, 2.6..5 m high, darker than
  // the plating (review round 4; 3q-01 shows the top crowded between the guns). Blocks sit outboard of the dorsal barrels.
  {const C=novaCollar,ends=[P.fore-6,...novaCollars.flatMap(cz=>[cz+C.length/2,cz-C.length/2]),novaStern.fore];
    for(let b=0;b+1<ends.length;b+=2){const z1=ends[b],z0=ends[b+1],len=z1-z0;if(len<12)continue;
      for(let k=0;k<4;k++){const s=k%2?-1:1,zc=z0+len*(k+.5)/4,h=2.6+((k*37+b*11)%10)/10*2.4,l=Math.min(7,len/4-1.5);
        box('mounts',[s>0?6.5:-11.5,s>0?11.5:-6.5],[P.top,P.top+h],[zc-l/2,zc+l/2]);}
      for(const s of S)rod('dark',[s*12,P.top+.9,z0+.5],[s*12,P.top+.9,z1-.5],.9,8);}}
  // Red-lit window groups on the spine flanks (3q-01: three groups of small red lights below the mid line).
  for(const s of S)for(const zc of [82,25,-36])for(let k=0;k<6;k++){
    const z=zc-6+k*2.4,x=s*(P.half+.06);poly('lights',[[x,-4.6,z],[x,-4.6,z+1.2],[x,-5.8,z+1.2],[x,-5.8,z]],[s,0,0],RED);
  }
  // Gun collars round the spine (side-01).
  for(const cz of novaCollars){
    const C=novaCollar,ring=(dz,i)=>oct(cz+dz,C.half-i,C.bottom+i,C.top-i,2-i*.5);
    loft('mounts',[ring(-C.length/2,1),ring(-C.length/2+1,0),ring(C.length/2-1,0),ring(C.length/2,1)],{capStart:'mounts',capEnd:'mounts'});
  }

  // Turrets: chamfered mount blocks, pedestals to the collar, and twin barrels lying forward (3q-01 dark gunmetal).
  for(const t of novaTurrets){
    const [x,y,z]=t.at,[w,h,l]=t.size;
    cbox('mounts',t.at,t.size,.7);
    if(t.id.startsWith('dorsal'))box('dark',[-2.5,2.5],[novaCollar.top-.2,y-h/2+.1],[z-3,z+3]);
    if(t.id.startsWith('ventral'))box('dark',[-2.5,2.5],[y+h/2-.1,novaCollar.bottom+.2],[z-3,z+3]);
    const L=t.length,R=t.r;
    for(const [dx,dy] of t.barrels){
      const a=[x+dx,y+dy,z+l/2-1];
      revolve('barrels',a,[0,0,1],[[0,R*1.3],[L*.24,R*1.3],[L*.24+.9,R],[L-1.6,R],[L-1.5,R*1.15],[L+1,R*1.15],[L+1.05,.01]],10);
      disc('dark',[a[0],a[1],a[2]+L+1.06],R*.7,8,[0,0,1]);
    }
    // Gun housing: one block round both barrels' shrouded roots, ahead of the mount (3q-01: boxy housings along the
    // bow guns), so each pair reads as one weapon.
    {const xs=t.barrels.map(b=>x+b[0]),ys=t.barrels.map(b=>y+b[1]),m=R*1.35;
      box('mounts',[Math.min(...xs)-m,Math.max(...xs)+m],[Math.min(...ys)-m,Math.max(...ys)+m],[z+l/2-.2,z+l/2+L*.2]);}
    // Breech housing at the back of the mount (3q-01: drums behind the bow guns).
    revolve('dark',[x,y,z-l/2+.2],[0,0,-1],[[0,Math.min(w,h)*.32],[1.6,Math.min(w,h)*.32],[2,Math.min(w,h)*.2],[2.1,.01]],10);
  }

  // Stern block: flares from the spine to +-19 m, then runs straight to the aft face (top-02, side-01), chamfered.
  const T=novaStern;
  loft('plating',[oct(T.fore,T.foreHalf,T.foreBottom,T.foreTop,2),oct(T.flareEnd,T.half,T.bottom,T.top,2.5),
    oct(T.aft+1.4,T.half,T.bottom,T.top,2.5),oct(T.aft,T.half-1.2,T.bottom+1.2,T.top-1.2,1.8)],{capStart:'plating',capEnd:'plating'});
  // Vertical rib slots along both flanks (3q-01, top-02), laid on the flared and the straight faces.
  {
    const flank=z=>z>=T.flareEnd?lerp(T.half,T.foreHalf,(z-T.flareEnd)/(T.fore-T.flareEnd)):T.half;
    const yb=z=>z>=T.flareEnd?lerp(T.bottom,T.foreBottom,(z-T.flareEnd)/(T.fore-T.flareEnd)):T.bottom;
    const yt=z=>z>=T.flareEnd?lerp(T.top,T.foreTop,(z-T.flareEnd)/(T.fore-T.flareEnd)):T.top;
    for(const s of S)for(let z=T.fore-4;z>T.aft+3;z-=4.2){
      const z0=z-1.3,q=(zz,y)=>[s*(flank(zz)+.08),y,zz];
      poly('dark',[q(z,yt(z)-4),q(z0,yt(z0)-4),q(z0,yb(z0)+4),q(z,yb(z)+4)],[s,0,0]);
    }
    // Top and bottom rib slots across the straight part.
    for(let z=T.flareEnd-2;z>T.aft+3;z-=4.2)for(const [y,o] of [[T.top+.08,1],[T.bottom-.08,-1]])
      poly('dark',[[-14,y,z],[14,y,z],[14,y,z-1.3],[-14,y,z-1.3]],[0,o,0]);
  }
  // Drives: grey collar, red band, blue nozzle with a lip and a recessed blue-white glow (painted miniatures, top-02).
  const D=novaDrives,driveSockets=[];
  for(const x of D.xs)for(const y of D.ys){
    revolve('mounts',[x,y,D.collar+.5],[0,0,-1],[[0,6.6],[D.collar-D.band+1,6.6]],20);
    revolve('band',[x,y,D.band],[0,0,-1],[[0,6.6],[.05,7],[.6,7.1],[D.band-D.nozzle-.6,7.1],[D.band-D.nozzle,6.8],[D.band-D.nozzle+.05,6.2]],20);
    revolve('nozzle',[x,y,D.nozzle],[0,0,-1],[[0,6.3],[(D.nozzle-D.end)-1.2,6.05],[(D.nozzle-D.end)-1,6.45],[D.nozzle-D.end,6.45],[D.nozzle-D.end+.05,5.4]],20);
    revolve('dark',[x,y,D.end],[0,0,1],[[0,5.4],[5,4.6]],20,{inward:true});
    disc('lights',[x,y,D.end+5],4.65,20,[0,0,-1],GLOW(x,y,4.65));
    driveSockets.push([x,y,D.end-.2,5.4]);
  }
  // Cruciform web tying the four drives into one assembly behind the stern block (side-01 and top-02 show them as a
  // packed rack, flush with the block's top, bottom and flanks).
  {const yc=(D.ys[0]+D.ys[1])/2,ext=D.r+.4;
    box('mounts',[-1.2,1.2],[D.ys[1]-ext,D.ys[0]+ext],[D.end+3,D.collar+.5]);
    box('mounts',[D.xs[0]-ext,D.xs[1]+ext],[yc-1.2,yc+1.2],[D.end+3,D.collar+.5]);}
  // Stern spike between the drives (side-01).
  revolve('mounts',[0,novaSpike.y,novaSpike.fore],[0,0,-1],[[0,novaSpike.r],[8,novaSpike.r*.9],[novaSpike.fore-novaSpike.tip,.15]],12);

  // Sockets for drive plumes, bow braking jets and maneuvering banks (ship-effects.js), in root metres.
  const brakeSockets=S.map(s=>[s*8,-20,novaBow.outline[2][0]+.3,2]);
  const maneuverBanks=[];
  for(const s of S)maneuverBanks.push([s*(novaBow.half+.4),10,99,2],[s*(T.half+.4),0,T.aft+6,2]);
  for(const [x,y,z] of maneuverBanks)box('dark',x>0?[x-1.5,x+.1]:[x-.1,x+1.5],[y-1.2,y+1.2],[z-1.8,z+1.8]);

  // One mesh per finish.
  for(const [mat,{p,uv,ix}] of buckets){
    const data=new VertexData();data.positions=p;data.uvs=uv;data.indices=ix;data.normals=[];
    VertexData.ComputeNormals(p,ix,data.normals);
    const mesh=new Mesh(name+' '+F[mat].name,scene);data.applyToMesh(mesh);
    mesh.material=F[mat];mesh.isPickable=false;mesh.parent=root;
  }
  root.metadata={driveSockets,maneuverBanks,brakeSockets};
  return root;
}

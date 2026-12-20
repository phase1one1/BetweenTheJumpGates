import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData.js';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
import {canvasTexture,scratchLayer,blurLayer} from './hull-canvas.js';
import {thunderboltFuselage,thunderboltPanes,thunderboltTail,thunderboltGun,thunderboltPod,thunderboltPodCentres,
  thunderboltKnuckle,thunderboltWings,thunderboltFin,thunderboltRods,thunderboltBlock} from '../../packages/sim/thunderbolt-layout.mjs';

// EarthForce SA-26 Thunderbolt, the two-seat atmospheric Starfury, built from the reference images (2026-12-04).
// NPC only (2026-12-04): EarthForce fighter wings from 2261 (npc-traffic.json); no player shop or ownership.
// References (private study copies, docs/reviews/evidence/ship-refs/thunderbolt/): canon CGI orthographic renders
// side-01 (profile, bow left), top-01 (plan, bow right), bottom-01, front-01, rear-01; canon CGI three-quarters 3q-01..03
// (blue-stripe livery) and the on-screen frame screencap-01 (red bands, warm engine glow). The fan ortho sheet
// (ortho-01) is used only for its 19.78 m beam (scale; see thunderbolt-layout.mjs). Silhouettes were measured per pixel
// column and row (non-white pixels). Scale: top-01 0.01976 m/px, side-01 0.0218 m/px, front-01 0.0262 m/px.
//
//  feature                 reference        measured (px)                                   game metres
//  overall                 top, side        chin gun x=864 .. fin tips x=7 (top); 8..785 (side) 17.0 long
//  span (fin tips)         top, front       rows 7..1008 (top); columns 24..780 (front)       19.8 (scale source)
//  forward fuselage        top              x=650..816 rows 482..545 (63 px)                 1.25 wide
//  fuselage height         side, front      side rows 126..255 at x=300; front rows 88..200    2.8 tall, roof +0.9
//  nose                    side             blunt face x=25..45, rows 175..259; top rises      -0.15 .. -1.98
//                                           y=175 (x=45) -> 126 (x=300)
//  cheek bulge             top              x=708 rows 476..551                               1.48 wide
//  canopy panes (3)        side, top        side x=115..182, 192..238, 250..290, rows 137..160  z 3.7..5.1, 2.5..3.5,
//                                                                                              1.3..2.2
//  chest / wing-root block top, front, rear top x=600 -> 480 widening to rows 439..588; block    2.96 wide, z -3.9..-0.1
//                                           x=300..480; front/rear an inverted trapezoid      3.8 wide top, 1.2 at y -0.7
//  tail housing            top, side        top x=228..288, 63 px wide; side x=525..590,       z -5.1..-3.9, y 0.4..1.15
//                                           rows 115..150
//  chin cannon             side, top        side x=8..45 rows 215..246; top x=816..864          r 0.30, y -1.36
//  pods (4, an X)          front, side      front columns 162/642, rows 42/229; side rows       x +-6.3, y +-2.45,
//                                           20..89 and 250..313 (66 px tall)                   1.4 wide, 1.48 tall
//  pod chisel nose         side, top        side: top slopes over x=330..450, bottom flat;      z +0.55 .. -2.3
//                                           top: red cone x=470..514
//  pod body, ring, nozzle  top              body x=215..470; red ring x=200..215; nozzle       z -0.3..-5.4; -5.65;
//                                           x=108..200 (45 px tapering to 26)                  bell end -7.47
//  knuckle blocks          top, front       top x=161..317 rows 265..320; front columns 228..252 x +-4.38, 0.85 x 0.7 x 3.1
//  inner wing              top, front       LE (y 336,x 344) .. (432,470); TE (336,215) .. (432,276); upper wing
//                                           rises 31 deg (front (336,95) -> (264,51)), lower falls 15 deg
//  outer wing              top              rows 256 / 240 / 224: LE x=373 / 423 / 462, TE 209 / 226 / 232
//  fins                    top, front       rows 160..16, chord 50 px, 0.72 aft per outboard; front a 3 px line
//  antenna rods            top              rows 165 / 231, x=36..160                          +-0.65 off the pod axis
// Inferred: the keel and the underside of the wing-root block (bottom-01 shows the same plan as top-01; no profile of
// the keel beyond side-01), the wing panel thickness (front-01 0.2..0.25 m), the nozzle throat depth and the hazard
// panels' exact size (side-01 squares at x=510..580). Left off on purpose: the squadron art (shark mouth, eagle head and
// the unit badge under the canopy) and the small stencils; no reference shows the EarthForce emblem or a name plate.
// Colour: light grey plating (side-01 / top-01 lit grey, screencap-01 pale grey) with dark navy trim: wing stripes,
// the band round the root block, pod noses and rings (the canon CGI three-quarters 3q-01..03, chosen by the
// coordinator in round 2; the orthographic renders and the on-screen frame show the same layout in red, the alternative
// scheme). Engine glow warm white-orange (screencap-01).
const TILE=2.4;                                 // plating texture repeat, metres
const RED_BAND=[-2.1,-1.3];                     // trim band round the wing-root block (top-01 x=380..420)

const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const cross=(u,w)=>[u[1]*w[2]-u[2]*w[1],u[2]*w[0]-u[0]*w[2],u[0]*w[1]-u[1]*w[0]];
const dot=(u,w)=>u[0]*w[0]+u[1]*w[1]+u[2]*w[2];
const unit=v=>{const l=Math.hypot(...v)||1;return v.map(x=>x/l);};
const lerp=(a,b,t)=>a+(b-a)*t;

const finishes=new WeakMap();
function seeded(seed){return ()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);}
// Weathered plating: stacked plate columns broken at random into plates of one to three rows, some columns split in
// two; tones +-6 %, thin low-contrast seams, fine mottling blurred once as a layer, soft wrapped grime.
function plating([r0,g0,b0],seed,grime=.08){
  return (ctx,W,H)=>{
    const r=seeded(seed),rgb=(f,a=1)=>'rgba('+[r0,g0,b0].map(c=>Math.round(Math.min(255,c*f))).join(',')+','+a+')';
    const mott=scratchLayer(W,H),m=mott.ctx,seams=[];
    for(let x=0;x<W;x+=128)for(let y=0;y<H;){
      const h=64*Math.min((H-y)/64,1+Math.floor(r()*3)),split=r()<.35;
      for(const [px,pw] of split?[[x,64],[x+64,64]]:[[x,128]]){
        const f=1+(r()-.5)*.12;ctx.fillStyle=rgb(f);ctx.fillRect(px,y,pw,h);
        for(let i=0;i<pw*h/90;i++){const sz=1+r()*4;m.fillStyle=rgb(f*(1+(r()-.6)*.14),.35);m.fillRect(px+r()*pw,y+r()*h,sz*1.5,sz);}
        if(r()<.18)seams.push([rgb(f*.86,.7),px+10+r()*(pw-40),y+10,12+r()*(pw-36),h*.3]);
        seams.push([rgb(f*.7),px,y,pw,2],[rgb(f*.7),px,y,2,h]);
      }
      y+=h;
    }
    blurLayer(ctx,mott,1.5);
    for(const [c,...rect] of seams){ctx.fillStyle=c;ctx.fillRect(...rect);}
    for(let i=0;i<60;i++){
      const cx=r()*W,cy=r()*H,rad=(20+r()*22)*W/512,sy=.45+r()*.4;
      for(const ox of [-W,0,W])for(const oy of [-H,0,H]){
        const g=ctx.createRadialGradient(cx+ox,cy+oy,0,cx+ox,cy+oy,rad);
        g.addColorStop(0,'rgba(24,24,23,'+grime+')');g.addColorStop(.6,'rgba(24,24,23,'+grime*.5+')');g.addColorStop(1,'rgba(24,24,23,0)');
        ctx.save();ctx.translate(cx+ox,cy+oy);ctx.scale(1,sy);ctx.translate(-cx-ox,-cy-oy);
        ctx.fillStyle=g;ctx.fillRect(cx+ox-rad,cy+oy-rad,2*rad,2*rad);ctx.restore();
      }
    }
  };
}
// Atlas cells (256 x 128 canvas, canvas top is v=1): hazard-framed panel (side-01 pod flanks) and a plain hatch
// (top-01 pod tops).
const ATLAS_HAZARD=[0,0,128,128],ATLAS_HATCH=[128,0,128,128];
function paintAtlas(ctx){
  ctx.clearRect(0,0,256,128);
  const [hx,hy,hw,hh]=ATLAS_HAZARD;
  ctx.fillStyle='#d8b030';ctx.fillRect(hx+4,hy+4,hw-8,hh-8);
  ctx.save();ctx.beginPath();ctx.rect(hx+4,hy+4,hw-8,hh-8);ctx.clip();ctx.fillStyle='#1c1c1c';
  for(let k=-hh;k<hw+hh;k+=22){ctx.beginPath();ctx.moveTo(hx+k,hy);ctx.lineTo(hx+k+11,hy);ctx.lineTo(hx+k+11-hh,hy+hh);ctx.lineTo(hx+k-hh,hy+hh);ctx.closePath();ctx.fill();}
  ctx.restore();
  ctx.fillStyle='#55575a';ctx.fillRect(hx+24,hy+24,hw-48,hh-48);ctx.fillStyle='#2a2b2d';ctx.fillRect(hx+44,hy+56,hw-88,16);
  const [cx,cy,cw,ch]=ATLAS_HATCH;
  ctx.fillStyle='#3a3b3d';ctx.fillRect(cx+6,cy+6,cw-12,ch-12);ctx.fillStyle='#8a8b8c';ctx.fillRect(cx+16,cy+16,cw-32,ch-32);
  ctx.fillStyle='#4a4b4d';ctx.fillRect(cx+40,cy+52,cw-80,24);
}
function thunderboltFinishes(scene){
  if(finishes.has(scene))return finishes.get(scene);
  const mat=(label,{tex,color,spec=.12,power=24,emissive,alpha}={})=>{
    const m=new StandardMaterial(label,scene);
    if(tex)m.diffuseTexture=tex;if(color)m.diffuseColor=Color3.FromHexString(color);
    m.specularColor=new Color3(spec,spec,spec);m.specularPower=power;
    if(emissive){m.emissiveTexture=tex;m.diffuseColor=Color3.Black();m.disableLighting=true;}
    if(alpha)tex.hasAlpha=true;
    return m;
  };
  const materials={
    plating:mat('Thunderbolt grey plating',{tex:canvasTexture(scene,'Thunderbolt grey panels',512,512,plating([138,139,140],83),true)}),
    // Trim: the dark navy stripe livery of the canon CGI three-quarters (3q-01..03; coordinator round 2). The red-band
    // scheme of the orthographic renders and screencap-01 is the alternative.
    trim:mat('Thunderbolt navy trim',{tex:canvasTexture(scene,'Thunderbolt navy panels',256,256,plating([36,44,88],17,.06),true)}),
    // Knuckle blocks and the tail housing: a step darker, panelled.
    fittings:mat('Thunderbolt fittings',{tex:canvasTexture(scene,'Thunderbolt fitting panels',256,256,plating([102,103,105],29,.06),true)}),
    // Wing leading edges: the dark edge outline of top-01.
    edge:mat('Thunderbolt wing edges',{color:'#4a4c50',spec:.15}),
    dark:mat('Thunderbolt dark structure',{color:'#2a2b2e',spec:.1}),
    glass:mat('Thunderbolt canopy glass',{color:'#14181c',spec:.18,power:48}),
    // Nozzles: dark ribbed metal (top-01 x=108..150).
    nozzle:mat('Thunderbolt nozzles',{tex:canvasTexture(scene,'Thunderbolt nozzle ribs',64,64,(ctx,W,H)=>{
      ctx.fillStyle='#3a3b3f';ctx.fillRect(0,0,W,H);
      for(let y=0;y<H;y+=8){ctx.fillStyle='#232427';ctx.fillRect(0,y,W,3);ctx.fillStyle='#55575c';ctx.fillRect(0,y+3,W,1);}
    },true),spec:.2}),
    // Engine glow: warm white core to orange rim (screencap-01).
    glow:mat('Thunderbolt engine glow',{tex:canvasTexture(scene,'Thunderbolt glow',64,64,(ctx)=>{
      const g=ctx.createRadialGradient(32,32,1,32,32,32);
      g.addColorStop(0,'#fffaf0');g.addColorStop(.6,'#ffe6bc');g.addColorStop(1,'#ffd9a0');
      ctx.fillStyle=g;ctx.fillRect(0,0,64,64);
    },false),emissive:true}),
    atlas:mat('Thunderbolt markings',{tex:canvasTexture(scene,'Thunderbolt markings',256,128,paintAtlas,false),alpha:true}),
  };
  finishes.set(scene,materials);return materials;
}
const atlasUV=([rx,ry,rw,rh],s,t)=>[(rx+s*rw)/256,1-(ry+(1-t)*rh)/128];

// The model is authored in game metres (17 m), bow toward +Z.
export function createThunderbolt(scene,name='Thunderbolt'){
  const F=thunderboltFinishes(scene);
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
  // Faceted loft through rings of equal point count (z decreasing or increasing); matOf(segment, mid, normal).
  function loft(rings,matOf,{capStart,capEnd}={}){
    for(let i=1;i<rings.length;i++){
      const A=rings[i-1],B=rings[i],N=A.length;
      const c=[0,1,2].map(j=>(A.reduce((s,v)=>s+v[j],0)+B.reduce((s,v)=>s+v[j],0))/(2*N));
      for(let k=0;k<N;k++){
        const q=[A[k],A[(k+1)%N],B[(k+1)%N],B[k]],mid=[0,1,2].map(j=>q.reduce((s,v)=>s+v[j],0)/4);
        const out=sub(mid,c);out[2]*=.2;
        poly(matOf(k,mid),q,out);
      }
    }
    const cz=r=>r.reduce((s,v)=>s+v[2],0)/r.length;
    const dir=Math.sign(cz(rings.at(-1))-cz(rings[0]));
    if(capStart)poly(capStart,rings[0],[0,0,-dir]);
    if(capEnd)poly(capEnd,rings.at(-1),[0,0,dir]);
  }
  // Smooth (shared-vertex) loft through closed rings of equal size (a ring of one point is a pole); the axis runs
  // through the ring centroids. u wraps once round the ring scaled by its perimeter, v runs along z.
  function smoothLoft(mat,rings,{inward=false,facing=null}={}){
    const b=bucket(mat),idx=[];
    for(const ring of rings){
      const n=ring.length,per=ring.reduce((s,v,i)=>s+Math.hypot(...sub(v,ring[(i+1)%n])),0),row=[];
      const pts=n===1?ring:[...ring,ring[0]];
      pts.forEach((v,i)=>{b.p.push(...v);b.uv.push(n===1?0:i/n*per/TILE,v[2]/TILE);row.push(b.p.length/3-1);});
      idx.push(row);
    }
    const V=i=>b.p.slice(i*3,i*3+3);
    const centroid=r=>[0,1,2].map(j=>r.reduce((s,v)=>s+v[j],0)/r.length);
    const tri=(i,j,k,c)=>{const n=cross(sub(V(j),V(i)),sub(V(k),V(i))),m=[0,1,2].map(q=>(V(i)[q]+V(j)[q]+V(k)[q])/3);
      const o=facing??sub(m,c);if(!facing)o[2]*=.05;
      if(Math.hypot(...n)<1e-12)return;
      b.ix.push(...((dot(n,o)>0)!==inward?[i,k,j]:[i,j,k]));};
    for(let r=1;r<rings.length;r++){
      const A=idx[r-1],B=idx[r],c=[0,1,2].map(j=>(centroid(rings[r-1])[j]+centroid(rings[r])[j])/2);
      if(A.length===1)for(let k=0;k<B.length-1;k++)tri(A[0],B[k],B[k+1],c);
      else if(B.length===1)for(let k=0;k<A.length-1;k++)tri(A[k],A[k+1],B[0],c);
      else for(let k=0;k<A.length-1;k++){tri(A[k],A[k+1],B[k+1],c);tri(A[k],B[k+1],B[k],c);}
    }
  }
  // Lathe about a z-parallel axis at (x, y): each profile band [z0, r0, z1, r1] is its own smooth band (hard edges
  // between bands). A flat band (z0 = z1) faces along the march when the radius shrinks, against it when it grows.
  function lathe(mat,x,y,bands,sides=12){
    const ring=(z,r)=>r<1e-4?[[x,y,z]]:Array.from({length:sides},(_,k)=>{const a=k*2*Math.PI/sides;return [x+Math.cos(a)*r,y+Math.sin(a)*r,z];});
    const march=Math.sign(bands.at(-1)[2]-bands[0][0])||1;
    for(const [z0,r0,z1,r1] of bands)smoothLoft(mat,[ring(z0,r0),ring(z1,r1)],z0===z1?{facing:[0,0,march*(r1<r0?1:-1)]}:{});
  }
  // Chamfered box: half sizes, chamfer c on every edge; matCap picks the end finishes.
  function chamferBox(mat,[cx,cy,cz],[hx,hy,hz],c,{fore=mat,aft=mat}={}){
    const sec=(ix,iy,z)=>[[hx-ix-c,hy-iy],[hx-ix,hy-iy-c],[hx-ix,-hy+iy+c],[hx-ix-c,-hy+iy],[-hx+ix+c,-hy+iy],[-hx+ix,-hy+iy+c],[-hx+ix,hy-iy-c],[-hx+ix+c,hy-iy]]
      .map(([x,y])=>[cx+x,cy+y,z]);
    loft([sec(c,c,cz+hz),sec(0,0,cz+hz-c),sec(0,0,cz-hz+c),sec(c,c,cz-hz)],()=>mat,{capStart:fore,capEnd:aft});
  }
  // Thin panel between two stations [x, y, leading-edge z, trailing-edge z] (port stations already mirrored), split
  // chordwise into strips [f0, f1, finish]; thickness t; leading and trailing edges closed, the ends left open
  // (buried in the hull, knuckle or pod) unless closeTip.
  function panel(a,b,strips,t,{closeTip=false}={}){
    const span=sub([b[0],b[1],0],[a[0],a[1],0]);
    const n=unit([-span[1],span[0],0]);if(n[1]<0)n.forEach((v,i)=>n[i]=-v);
    const at=(s,f)=>[s[0],s[1],lerp(s[2],s[3],f)];
    const off=(v,k)=>v.map((x,i)=>x+n[i]*k*t/2);
    for(const [f0,f1,mat] of strips){
      const q=[at(a,f0),at(a,f1),at(b,f1),at(b,f0)];
      poly(mat,q.map(v=>off(v,1)),n);poly(mat,q.map(v=>off(v,-1)),n.map(x=>-x));
    }
    const le=[at(a,0),at(b,0)],te=[at(a,1),at(b,1)];
    poly(strips[0][2],[off(le[0],1),off(le[1],1),off(le[1],-1),off(le[0],-1)],[0,0,1]);
    poly(strips.at(-1)[2],[off(te[0],1),off(te[1],1),off(te[1],-1),off(te[0],-1)],[0,0,-1]);
    if(closeTip){const o=[span[0],span[1],0];poly(strips[0][2],[off(at(b,0),1),off(at(b,1),1),off(at(b,1),-1),off(at(b,0),-1)],o);}
  }

  // Fuselage: stations from the layout plus extra stations at the canopy-pane and red-band edges.
  const ST=thunderboltFuselage;
  const stationAt=z=>{for(let i=1;i<ST.length;i++){const A=ST[i-1],B=ST[i];if(z<=A[0]&&z>=B[0]){const t=(A[0]-z)/(A[0]-B[0]);return A.map((v,j)=>lerp(v,B[j],t));}}return null;};
  const cuts=[...thunderboltPanes.flat(),...RED_BAND];
  const stations=[...ST.map(s=>[...s]),...cuts.map(stationAt).filter(Boolean)].sort((a,b)=>b[0]-a[0]);
  const ring=([z,tw,yt,sw,ys,ww,yw,bw,yb])=>[[tw,yt],[sw,ys],[ww,yw],[bw,yb],[-bw,yb],[-ww,yw],[-sw,ys],[-tw,yt]].map(([x,y])=>[x,y,z]);
  const inPane=z=>thunderboltPanes.some(([a,b])=>z>a&&z<b);
  const inBand=z=>z>RED_BAND[0]&&z<RED_BAND[1];
  loft(stations.map(ring),(k,mid)=>{
    if(inPane(mid[2])&&(k===0||k===6||k===7))return 'glass';
    return 'plating';
  },{capStart:'plating',capEnd:'dark'});
  // Wing-root block: inverted trapezoid, dark slanted front face, red band round it.
  const BL=thunderboltBlock,blockRing=z=>{const h=BL.section;return [...h,...h.slice().reverse().map(([x,y])=>[-x,y])].map(([x,y])=>[x,y,z]);};
  const lean=z=>blockRing(z).map(([x,y],i)=>[x,y,z+(y-BL.section[2][1])*.35]);
  loft([lean(BL.fore),blockRing(BL.fore-.45),blockRing(RED_BAND[1]),blockRing(RED_BAND[0]),blockRing(BL.aft)],(k,mid)=>inBand(mid[2])?'trim':'plating',{capStart:'dark',capEnd:'dark'});

  // Dorsal tail housing behind the wing-root block; dark vented stern face (rear-01).
  const T=thunderboltTail;
  chamferBox('fittings',[0,(T.top+T.bottom)/2,(T.fore+T.aft)/2],[T.half,(T.top-T.bottom)/2,(T.fore-T.aft)/2],.1,{aft:'dark'});
  for(const x of [-.3,0,.3])chamferBox('nozzle',[x,(T.top+T.bottom)/2,T.aft-.04],[.08,(T.top-T.bottom)/2-.14,.06],.02);

  // Chin cannon: barrel housing, collar, barrel, muzzle brake and bore tip.
  const G=thunderboltGun;
  lathe('dark',0,G.y,[[G.aft,G.r,G.aft+.7,G.r],[G.aft+.7,G.r,G.aft+.7,G.r+.04],[G.aft+.7,G.r+.04,G.aft+.85,G.r+.04],[G.aft+.85,G.r+.04,G.aft+.85,.2],
    [G.aft+.85,.2,G.fore-.3,.2],[G.fore-.3,.2,G.fore-.3,G.brake],[G.fore-.3,G.brake,G.fore-.06,G.brake],[G.fore-.06,G.brake,G.fore-.06,.13],
    [G.fore-.06,.13,G.tip,.13],[G.tip,.13,G.tip,0]],12);

  // Engine pods: chisel nose (red), rounded-octagon body, red ring, ribbed nozzle and a recessed glow.
  const P=thunderboltPod;
  // Rounded octagon (flats at 0, 45, 90 degrees reach the given extents; corners half-way to a true octagon's).
  const podRing=(x,y,z,hw,top,bottom)=>{const yc=(top-bottom)/2,hh=(top+bottom)/2;
    return Array.from({length:16},(_,k)=>{const a=k*Math.PI/8,rr=k%2?1+.5*(1/Math.cos(Math.PI/8)-1):1;
      return [x+hw*rr*Math.cos(a),y+yc+hh*rr*Math.sin(a),z];});};
  // Blunt chisel nose ending in a slanted navy face with a dark recessed opening (3q-02, 3q-03; side-01 the flat face).
  const cone=[[P.tip,.34,-.16,.64],[.3,.44,.02,.69],[.05,.52,.16,.72],[P.cone,.58,.3,.73]];
  const body=[[P.cone,.55,.3,.73],[-.9,.68,.52,.74],[-1.6,P.half,.64,.74],[-2.3,P.half,P.top,P.bottom],[P.aft+.06,P.half,P.top,P.bottom]];
  const ringRows=[[P.aft+.06,P.half,P.top,P.bottom],[P.aft-.08,.68,.72,.72],[P.ring,.6,.62,.62]];
  const nozzleRows=[[P.ring,.6,.62,.62],[P.nozzle,.52,.53,.53],[P.end+.25,.47,.47,.47],[P.end,.4,.4,.4]];
  for(const [px,py] of thunderboltPodCentres){
    const rows=list=>list.map(([z,hw,t,b])=>podRing(px,py,z,hw,t,b));
    smoothLoft('trim',rows(cone));
    const face=(z,k)=>podRing(px,py,z,.34*k,-.4+.24*k,.4+.24*k);
    smoothLoft('trim',[face(P.tip,1),face(P.tip,.72)],{facing:[0,0,1]});
    smoothLoft('dark',[face(P.tip,.72),face(P.tip-.18,.72)],{inward:true});
    smoothLoft('dark',[face(P.tip-.18,.72),[[px,py-.4,P.tip-.18]]],{facing:[0,0,1]});
    smoothLoft('plating',rows(body));
    smoothLoft('trim',rows(ringRows));
    smoothLoft('nozzle',rows(nozzleRows));
    // Bell lip and recessed throat, then the glow disc.
    smoothLoft('dark',[podRing(px,py,P.end,.4,.4,.4),podRing(px,py,P.end,.3,.3,.3)],{facing:[0,0,-1]});
    smoothLoft('dark',[podRing(px,py,P.end,.3,.3,.3),podRing(px,py,P.end+.22,.3,.3,.3)],{inward:true});
    smoothLoft('glow',[podRing(px,py,P.end+.22,.3,.3,.3),[[px,py,P.end+.22]]],{facing:[0,0,-1]});
    // Hazard panels on the outboard flank (side-01 x=510..535 and 545..575, rows 40..60) and hatches on the
    // outer face (top-01 x=230..300).
    const s=Math.sign(px),t=Math.sign(py),fx=px+s*(P.half+.012);
    for(const [z0,z1] of [[-4,-3.48],[-4.88,-4.23]]){
      poly('atlas',[[fx,py+.3,z0],[fx,py+.3,z1],[fx,py-.06,z1],[fx,py-.06,z0]],[s,0,0],v=>atlasUV(ATLAS_HAZARD,s>0?(v[2]-z0)/(z1-z0):(z1-v[2])/(z1-z0),(v[1]-py+.06)/.36));
      const fy=py+t*(P.top+.012);
      poly('atlas',[[px-.22,fy,z0],[px+.22,fy,z0],[px+.22,fy,z1],[px-.22,fy,z1]],[0,t,0],v=>atlasUV(ATLAS_HATCH,(v[0]-px+.22)/.44,(v[2]-z0)/(z1-z0)));
    }
    // Antenna rods aft of the nozzle, at the pod's flanks.
    const R=thunderboltRods;
    for(const d of [-1,1])lathe('dark',px+d*R.dx,py,[[R.fore,R.r,R.aft,R.r*.6],[R.aft,R.r*.6,R.aft,0]],6);
    // Fin: a flat blade out of the nozzle's outboard flank, grey with a red stripe (top-01).
    const fin=thunderboltFin.stations.map(([dx,le,te])=>[px+s*dx,py,le,te]);
    const finStrips=[[0,.55,'plating'],[.55,.8,'trim'],[.8,1,'plating']];
    panel(fin[0],fin[1],finStrips,thunderboltFin.thickness);
    panel(fin[1],fin[2],finStrips,thunderboltFin.thickness*.6,{closeTip:true});
  }

  // Wings and knuckle blocks: inner panel from the root to the knuckle, outer panel from the knuckle into the pod;
  // dark leading edge, a red band behind it (top-01, side-01).
  const Kn=thunderboltKnuckle,W=thunderboltWings;
  const wingStrips=[[0,.07,'edge'],[.07,.2,'plating'],[.2,.34,'trim'],[.34,1,'plating']];
  for(const s of [1,-1])panel(...W.strake.map(([x,y,le,te])=>[s*x,y,le,te]),[[0,.1,'edge'],[.1,1,'plating']],W.thickness);
  for(const s of [1,-1])for(const [wing,ky] of [[W.upper,Kn.yUpper],[W.lower,Kn.yLower]]){
    const m=([x,y,le,te])=>[s*x,y,le,te];
    panel(m(wing.inner[0]),m(wing.inner[1]),wingStrips,W.thickness);
    panel(m(wing.outer[0]),m(wing.outer[1]),wingStrips,W.thickness);
    chamferBox('fittings',[s*Kn.x,ky,(Kn.fore+Kn.aft)/2],[Kn.half,Kn.halfHeight,(Kn.fore-Kn.aft)/2],.12,{fore:'dark'});
  }

  // Sockets for drive plumes, braking jets and maneuvering banks (ship-effects.js), in root metres.
  const driveSockets=thunderboltPodCentres.map(([x,y])=>[x,y,P.end-.15,.6]);
  const brakeSockets=thunderboltPodCentres.map(([x,y])=>[x,y-.3,P.tip+.2,.35]);
  const maneuverBanks=[];
  for(const s of [1,-1])maneuverBanks.push([s*.66,-.6,5.2,.4],[s*1.5,.4,-3.2,.4]);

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

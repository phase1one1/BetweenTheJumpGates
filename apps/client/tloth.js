import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData.js';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
import {canvasTexture,scratchLayer,blurLayer} from './hull-canvas.js';
import {stepped} from './build-queue.js';

// Narn T'Loth-class assault cruiser, built from the reference images (2026-12-04).
// References (private study copies, docs/reviews/evidence/ship-refs/tloth/): side and top views from the scaled fan
// schematic tloth-ortho-01.jpg (1154x692, dave-llamaman/CanisD; side view rows 60..370, top view rows 385..690, bow
// to the right, one scale); blade cross-section and lateral spacing from the front view tloth-front-01.jpg (Mallacore);
// parts (pagoda tower, ridge greebles, bow cannons, inner-face drums, red louvred bays, pod antennas) from the CGI
// render tloth-3q-01.jpg; the unpainted miniature tloth-mini-02.jpg confirms two vertical blade hulls side by side.
// Silhouettes were measured per pixel column/row (.tmp/measure.mjs). Dimensions below are in ortho side-view pixels
// (px): x along the hull (stern left, bow right), y down the image, lateral from the top view's centre line (y=536.5).
//
//  feature               reference        measured (px)                                         note
//  scale                 side             blades x=15..585 (570 px = 100 m)                     K = 0.176 m/px
//  blade side wedge      side, review     tallest .22 L from the stern (x=160): .41 L = 270 px;    tip .08 L tall
//                                         straight top and bottom lines to the tip at .91 L (x=615)  (53 px)
//                                         the bow face x=585 (y 189..247); symmetric about y=218
//  blade plan width      top              +-17 at x=30..90, +-30 at 155, +-35 at 240, +-27 at 320, plan tapers to +-5 at the tip
//                                         +-19 at 430, +-13.5 at 500
//  blade section         front-01         pointed diamond, widest at mid height; half-width at   a narrow ridge top and
//                                         .45 / .75 / .98 of the half-height = .86 / .48 / .13   bottom (greeble line)
//  blade spacing         top / front-01   centres +-107.5 (ortho, .83 x height) / .99 x height   used front-01: +-128
//  blade tilt            front-01         column centre x=294 at the top (y=40) and bottom (y=600)  upright, no V
//  ribs (bands)          side             x=320..350 and x=470..478 (stretched with the blade), full height
//  rear frame / tail     side, top        x=97..155 frame; tail x=15..92, top y 155 -> 126
//  engine cans           side, top        two per blade, r=17, centres y=182 / 254, x=15..92
//  arms                  top, front-01    rear edge (255, blade) -> (310, core; polish: 327), front edge x=430; ~12 px thick,
//                                         drooping ~10 px to the core (front-01)
//  core lens hull        top, front-01    x=250..495, +-36 wide; ~50 px tall, centre y=226 (front-01)
//  pagoda tower          3q-01, front-01  four separate disc plates r 30 -> 15 on a stem, 28 px tall at x=394 (top
//                                         view's square hatch); twin spires to y=145; three plates below the core
//  spine                 top              x=480..630, +-14, green strip on top (top view x 410..575)
//  command pod           side, top, 3q-01 disc r=31 at x=610, y 201..223 (ortho); moved forward to x=640 and r=34 to
//                                         match 3q-01, where the spine runs well ahead of the blades; mast y 190..234,
//                                         eight rim spikes, five antennas forward to x=735 (3q-01)
//  polish 2026-12-04     review           bow intake housing 62 -> 36 px tall (.06 L), plan width bladeW+2.5 (was +-28);
//                                         grille glow #d8341c -> #46120a (about 30 %); pod wedge notch: apex 6 px ahead
//                                         of the centre, walls at +-32 deg; arm aft edge (252, blade) -> (327, core);
//                                         drum stacks' inward reach 25 -> 17.5 px (30 % shorter)
// Inferred (3q-01 only, no ortho view shows them): the bow guns (two twin-barrel guns per blade, muzzles at x=700), the
// hexagonal bow mouths (front-01 hexagon), the inner-face machinery drums above and below the arms, the spine fin and
// the ventral stack under the core (front-01). No rear view exists: the engine glow colour is inferred (warm orange).
// Colour (references win, coordinator 2026-12-04): dark navy blue-grey blade plating (3q-01 lit ~#1a232a..#232d34;
// ortho-01's #3c6f90 is a saturated fan tone), darker grey frames and ribs, near-black recesses, steel-grey arms
// (3q-01 ~#3c3d3d), a green-and-grey core, spine and bow pod (3q-01 ~#444947), pale grey pagoda tiers, red-lit ports.
const K=110/625;                                  // metres per side-view pixel
const ZC=344.5, YC=218, B=128;                    // hull mid, blade mid height, blade centre lateral (px)
const Z=px=>(px-ZC)*K, Y=py=>(YC-py)*K, L=px=>px*K;
const TILE=4;                                     // plating texture repeat, metres

const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const cross=(u,w)=>[u[1]*w[2]-u[2]*w[1],u[2]*w[0]-u[0]*w[2],u[0]*w[1]-u[1]*w[0]];
const dot=(u,w)=>u[0]*w[0]+u[1]*w[1]+u[2]*w[2];
const unit=v=>{const l=Math.hypot(...v)||1;return v.map(x=>x/l);};
const lerpTable=(table,x)=>{if(x<=table[0][0])return table[0][1];
  for(let i=1;i<table.length;i++)if(x<=table[i][0]){const [x0,y0]=table[i-1],[x1,y1]=table[i];return y0+(y1-y0)*(x-x0)/(x1-x0);}
  return table.at(-1)[1];};

// Blade: top line (side view) and plan half-width (top view), px.
const bladeTop=x=>lerpTable([[92,101.5],[100,99.4],[160,83],[615,191.6]],x);
const bladeW=x=>lerpTable([[92,19],[100,20],[160,30],[205,34],[245,35],[277,32],[330,27],[394,23],[448,19],[523,13.5],[615,4.5]],x);
// Section: fraction of the half-height above mid (f) and the half-width factor there (front-01).
const SEC=[[1,.13],[.75,.48],[.45,.86],[.04,1],[-.04,1],[-.45,.86],[-.75,.48],[-1,.13]];
function bladeSection(x){
  const hh=YC-bladeTop(x),w=bladeW(x),right=SEC.map(([f,k])=>[w*k,YC-f*hh]);
  return [...right,...right.slice().reverse().map(([l,y])=>[-l,y])];
}
// Lateral half-width of the blade surface at height y (px), for parts laid on the face.
function bladeX(x,y){
  const hh=YC-bladeTop(x),w=bladeW(x),f=Math.min(1,Math.abs(YC-y)/hh);
  const rows=SEC.slice(0,4).map(([g,k])=>[g,k]).reverse();      // f ascending
  return w*lerpTable(rows,f);
}
// Core lens hull and spine: octagonal section, half-width w, half-height h, centre y.
const octagon=(w,h,cy)=>[[-.55*w,cy-h],[.55*w,cy-h],[w,cy-.45*h],[w,cy+.45*h],[.55*w,cy+h],[-.55*w,cy+h],[-w,cy+.45*h],[-w,cy-.45*h]];

const finishes=new WeakMap();
function seeded(seed){return ()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);}
// Weathered plating: stacked 128 px plate columns broken at random into plates one to three rows (64 px) tall, some
// columns split in two; tones vary about +-5 %, thin seams at 70 % of the plate tone, fine mottling (painted on its own
// layer and blurred once), the odd darker hatch, and soft wrapped grime so the tile stays seamless.
function plating([r0,g0,b0],seed,grime=.12){
  return (ctx,W,H)=>{
    const r=seeded(seed),rgb=(f,a=1)=>'rgba('+[r0,g0,b0].map(c=>Math.round(Math.min(255,c*f))).join(',')+','+a+')';
    const layer=scratchLayer(W,H),mottle=layer.ctx,marks=[];
    for(let x=0;x<W;x+=128)for(let y=0;y<H;){
      const h=64*Math.min((H-y)/64,1+Math.floor(r()*3)),split=r()<.3;
      for(const [px,pw] of split?[[x,64],[x+64,64]]:[[x,128]]){
        const f=1+(r()-.5)*.1;ctx.fillStyle=rgb(f);ctx.fillRect(px,y,pw,h);
        for(let i=0;i<pw*h/90;i++){const s=1+r()*4;mottle.fillStyle=rgb(f*(1+(r()-.6)*.22),.4);mottle.fillRect(px+r()*pw,y+r()*h,s*1.5,s);}
        marks.push([px,y,pw,h,f,r()<.14?[12+r()*(pw-44),14+r()*(pw-40)]:null]);
      }
      y+=h;
    }
    blurLayer(ctx,layer,1.5);
    for(const [px,y,pw,h,f,hatch] of marks){
      if(hatch){ctx.fillStyle=rgb(f*.78,.8);ctx.fillRect(px+hatch[0],y+12,hatch[1],h*.35);}
      ctx.fillStyle=rgb(f*.7);ctx.fillRect(px,y,pw,2);ctx.fillRect(px,y,2,h);
    }
    for(let i=0;i<90;i++){
      const cx=r()*W,cy=r()*H,rad=(22+r()*24)*W/512,sy=.45+r()*.4;
      for(const ox of [-W,0,W])for(const oy of [-H,0,H]){
        const g=ctx.createRadialGradient(cx+ox,cy+oy,0,cx+ox,cy+oy,rad);
        g.addColorStop(0,'rgba(16,18,20,'+grime+')');g.addColorStop(.6,'rgba(16,18,20,'+grime*.55+')');g.addColorStop(1,'rgba(16,18,20,0)');
        ctx.save();ctx.translate(cx+ox,cy+oy);ctx.scale(1,sy);ctx.translate(-cx-ox,-cy-oy);
        ctx.fillStyle=g;ctx.fillRect(cx+ox-rad,cy+oy-rad,2*rad,2*rad);ctx.restore();
      }
    }
  };
}
function tlothFinishes(scene){
  if(finishes.has(scene))return finishes.get(scene);
  const mat=(label,{tex,color,spec=.1,power=20,emissive}={})=>{
    const m=new StandardMaterial(label,scene);
    if(tex)m.diffuseTexture=tex;if(color)m.diffuseColor=Color3.FromHexString(color);
    m.specularColor=new Color3(spec,spec,spec);m.specularPower=power;
    if(emissive){m.emissiveTexture=tex;m.diffuseColor=Color3.Black();m.disableLighting=true;}
    return m;
  };
  const materials={
    // Blade panels: dark navy blue-grey plating (3q-01, ortho-01).
    plating:mat("T'Loth navy plating",{tex:canvasTexture(scene,"T'Loth navy panels",512,512,plating([39,53,68],41),true)}),
    // Ribs, rear frames, tail and the mouth housings: darker neutral grey (3q-01 frame bands).
    frame:mat("T'Loth grey frame",{tex:canvasTexture(scene,"T'Loth frame panels",512,512,plating([60,62,64],67),true)}),
    // Arms: steel grey with a faint blue cast (3q-01 deck plates).
    deck:mat("T'Loth steel deck",{tex:canvasTexture(scene,"T'Loth deck panels",512,512,plating([86,90,94],23),true)}),
    // Core lens hull, spine and bow pod: green-grey (3q-01).
    spine:mat("T'Loth green-grey hull",{tex:canvasTexture(scene,"T'Loth green-grey panels",512,512,plating([72,86,74],29),true)}),
    // Pagoda tiers: pale grey (3q-01).
    tower:mat("T'Loth pale tower",{tex:canvasTexture(scene,"T'Loth tower panels",256,256,plating([132,134,132],31,.08),true)}),
    // Ridges, recesses, gun housings and hatches: near black.
    dark:mat("T'Loth dark recesses",{color:'#1d2023',spec:.08}),
    // Engine cans, ridge greebles, machinery and barrels: dark gunmetal.
    engine:mat("T'Loth gunmetal",{tex:canvasTexture(scene,"T'Loth gunmetal panels",256,256,plating([64,66,68],19,.08),true),spec:.18,power:24}),
    // Narn green accents: spine strip, pod rim, spine fin (ortho-01 top view, 3q-01).
    green:mat("T'Loth green trim",{color:'#2a4434',spec:.06}),
    // Red bands on the drums (3q-01).
    red:mat("T'Loth red bands",{color:'#4a1a15',spec:.1}),
    // Left: engine glow (warm orange, inferred); middle: pale window light; right: the bays' red glow (3q-01).
    lights:mat("T'Loth lights",{tex:canvasTexture(scene,"T'Loth glow and windows",192,64,(ctx)=>{
      const g=ctx.createRadialGradient(32,32,1,32,32,32);
      g.addColorStop(0,'#fff0c0');g.addColorStop(.4,'#ffb050');g.addColorStop(.8,'#f07020');g.addColorStop(1,'#a03810');
      ctx.fillStyle=g;ctx.fillRect(0,0,64,64);ctx.fillStyle='#efe6d2';ctx.fillRect(64,0,64,64);
      ctx.fillStyle='#46120a';ctx.fillRect(128,0,64,64);      // polish 2026-12-04: deep red at about 30 % (was #d8341c)
    },false),emissive:true}),
  };
  finishes.set(scene,materials);return materials;
}
const WINDOW=()=>[.5,.5],REDGLOW=()=>[.84,.5];

// The model is authored in game metres (110 m hull, engine cans to the command pod), bow toward +Z.
export const createTLoth=stepped(function*(scene,name){
  const F=tlothFinishes(scene);
  const root=new TransformNode(name,scene);
  const buckets=new Map();
  const bucket=mat=>{if(!buckets.has(mat))buckets.set(mat,{p:[],uv:[],ix:[]});return buckets.get(mat);};
  const P=(l,y,x)=>[L(l),Y(y),Z(x)];                       // px (lateral, y down, x along) -> metres
  const planar=(v,n)=>{const ax=Math.abs(n[0]),ay=Math.abs(n[1]),az=Math.abs(n[2]);
    return ay>=ax&&ay>=az?[v[2]/TILE,v[0]/TILE]:ax>=az?[v[2]/TILE,v[1]/TILE]:[v[0]/TILE,v[1]/TILE];};
  yield;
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
  yield;
  // End cap triangulated from its centre.
  function capFan(mat,pts,out){
    let n=[0,0,0];
    for(let i=0;i<pts.length;i++){const a=pts[i],c=pts[(i+1)%pts.length];
      n[0]+=(a[1]-c[1])*(a[2]+c[2]);n[1]+=(a[2]-c[2])*(a[0]+c[0]);n[2]+=(a[0]-c[0])*(a[1]+c[1]);}
    if(Math.hypot(...n)<1e-8)return;
    const facing=dot(n,out)>=0,nOut=unit(out),N=pts.length,c=pts.reduce((t,v)=>t.map((x,j)=>x+v[j]/N),[0,0,0]);
    const b=bucket(mat),base=b.p.length/3;
    for(const v of [c,...pts]){b.p.push(...v);b.uv.push(...planar(v,nOut));}
    for(let k=0;k<N;k++){const i=base+1+k,j=base+1+(k+1)%N;b.ix.push(...(facing?[base,j,i]:[base,i,j]));}
  }
  yield;
  // Lofted faceted solid through [x px, section [lateral, y] px] stations (x increasing). matOf(mid px [l,y,x],
  // outward normal) picks each facet's finish.
  function loft(stations,matOf,{capStart,capEnd}={}){
    const rings=stations.map(([x,pts])=>pts.map(([l,y])=>P(l,y,x)));
    for(let i=1;i<rings.length;i++){
      const A=rings[i-1],Bq=rings[i],N=A.length;
      const ca=A.reduce((s,v)=>[s[0]+v[0]/N,s[1]+v[1]/N],[0,0]),cb=Bq.reduce((s,v)=>[s[0]+v[0]/N,s[1]+v[1]/N],[0,0]);
      for(let k=0;k<N;k++){
        const q=[A[k],A[(k+1)%N],Bq[(k+1)%N],Bq[k]],mid=q.reduce((s,v)=>s.map((x,j)=>x+v[j]/4),[0,0,0]);
        const ra=Math.hypot((A[k][0]+A[(k+1)%N][0])/2-ca[0],(A[k][1]+A[(k+1)%N][1])/2-ca[1]);
        const rb=Math.hypot((Bq[k][0]+Bq[(k+1)%N][0])/2-cb[0],(Bq[k][1]+Bq[(k+1)%N][1])/2-cb[1]);
        const radial=unit([mid[0]-(ca[0]+cb[0])/2,mid[1]-(ca[1]+cb[1])/2,0]),dz=Math.abs(Bq[k][2]-A[k][2]);
        const out=[radial[0]*dz,radial[1]*dz,-(rb-ra)];
        let n=unit(cross(sub(q[1],q[0]),sub(q[3],q[0])));if(dot(n,out)<0)n=n.map(x=>-x);
        if(Math.hypot(...n)<.5)n=unit(out);
        poly(matOf([mid[0]/K,YC-mid[1]/K,mid[2]/K+ZC],n),q,out);
      }
    }
    if(capStart)capFan(capStart,rings[0],[0,0,-1]);
    if(capEnd)capFan(capEnd,rings.at(-1),[0,0,1]);
  }
  yield;
  // Box from px ranges (axis aligned): lateral, y, x.
  function box(mat,[l0,l1],[y0,y1],[x0,x1]){
    const c=P((l0+l1)/2,(y0+y1)/2,(x0+x1)/2),h=[L(Math.abs(l1-l0))/2,L(Math.abs(y1-y0))/2,L(Math.abs(x1-x0))/2];
    for(const ax of [0,1,2])for(const s of [-1,1]){
      const u=(ax+1)%3,w=(ax+2)%3,pts=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>{const v=[...c];v[ax]+=s*h[ax];v[u]+=a*h[u];v[w]+=b*h[w];return v;});
      const out=[0,0,0];out[ax]=s;poly(mat,pts,out);
    }
  }
  yield;
  // Square rod between two px points, `t` px thick.
  function rod(mat,a,b,t=3){
    const A=P(...a),Bp=P(...b),d=unit(sub(Bp,A)),ref=Math.abs(d[1])<.9?[0,1,0]:[1,0,0];
    const u=unit(cross(d,ref)).map(v=>v*L(t)/2),w=unit(cross(d,u)).map(v=>v*L(t)/2);
    const c=[[1,1],[-1,1],[-1,-1],[1,-1]].map(([i,j])=>[0,1,2].map(n=>u[n]*i+w[n]*j));
    for(let k=0;k<4;k++){const c0=c[k],c1=c[(k+1)%4];
      poly(mat,[A.map((v,n)=>v+c0[n]),A.map((v,n)=>v+c1[n]),Bp.map((v,n)=>v+c1[n]),Bp.map((v,n)=>v+c0[n])],c0.map((v,n)=>v+c1[n]));}
  }
  yield;
  // Smooth surface of revolution about the axis from px point `a` along unit metre-space `dir`: profile rows
  // [distance px, radius px]; a radius under .05 px is one pole vertex.
  function smooth(mat,a,dir,profile,sides,{uvf=(t,s)=>[s*3,t*1.5]}={}){
    const A=P(...a),f=unit(dir),ref=Math.abs(f[1])<.9?[0,1,0]:[1,0,0],u=unit(cross(f,ref)),w=cross(f,u),b=bucket(mat);
    const len=profile.at(-1)[0]-profile[0][0]||1;
    const rings=profile.map(([t,r])=>{const c=A.map((v,n)=>v+f[n]*L(t));
      const add=(v,s)=>{b.p.push(...v);b.uv.push(...uvf((t-profile[0][0])/len,s));return b.p.length/3-1;};
      return r<.05?[add(c,0)]:Array.from({length:sides},(_,k)=>{const th=k*2*Math.PI/sides;
        return add(c.map((v,n)=>v+(u[n]*Math.cos(th)+w[n]*Math.sin(th))*L(r)),k/sides);});});
    const V=i=>b.p.slice(i*3,i*3+3);
    const tri=(i,j,k,c)=>{const n=cross(sub(V(j),V(i)),sub(V(k),V(i))),m=[0,1,2].map(q=>(V(i)[q]+V(j)[q]+V(k)[q])/3);
      b.ix.push(...(dot(n,sub(m,c))>0?[i,k,j]:[i,j,k]));};
    for(let i=1;i<rings.length;i++){
      const R0=rings[i-1],R1=rings[i],c=A.map((v,n)=>v+f[n]*L((profile[i-1][0]+profile[i][0])/2));
      for(let k=0;k<sides;k++){
        const a0=R0[k%R0.length],a1=R0[(k+1)%R0.length],b0=R1[k%R1.length],b1=R1[(k+1)%R1.length];
        if(a0!==a1)tri(a0,a1,b1,c);if(b0!==b1)tri(a0,b1,b0,c);
      }
    }
  }
  yield;
  // Flat disc of radius r px centred on px point c, facing metre-space `out`.
  const disc=(mat,c,r,sides,out,uvf)=>{const C=P(...c),f=unit(out),ref=Math.abs(f[1])<.9?[0,1,0]:[1,0,0],u=unit(cross(f,ref)),w=cross(f,u);
    poly(mat,Array.from({length:sides},(_,k)=>{const th=k*2*Math.PI/sides;return C.map((v,n)=>v+(u[n]*Math.cos(th)+w[n]*Math.sin(th))*L(r));}),f,uvf);};
  yield;
  // Closed prism between a lower and an upper outline of the same point count (px points [l,y,x]).
  function prism(mat,lower,upper){
    const lo=lower.map(p=>P(...p)),up=upper.map(p=>P(...p)),N=lo.length;
    const mean=pts=>pts.reduce((t,v)=>t.map((x,j)=>x+v[j]/pts.length),[0,0,0]),c=mean([...lo,...up]);
    poly(mat,lo,sub(mean(lo),c));poly(mat,up,sub(mean(up),c));
    for(let k=0;k<N;k++){const q=[lo[k],lo[(k+1)%N],up[(k+1)%N],up[k]],m=q.reduce((t,v)=>t.map((x,j)=>x+v[j]/4),[0,0,0]);
      poly(mat,q,sub(m,c));}
  }
  yield;
  // Quad laid on a blade face (side s, outer o=+1 / inner o=-1) over x0..x1, y0..y1, lifted `lift` px.
  const faceQuad=(mat,s,o,[x0,x1],[y0,y1],uvf,lift=.4)=>{
    const at=(x,y)=>P(s*(B+o*(bladeX(x,y)+lift)),y,x);
    poly(mat,[at(x0,y0),at(x1,y0),at(x1,y1),at(x0,y1)],[s*o,0,0],uvf);
  };
  const S=[-1,1];

  yield;
  // Blades: two tall wedges side by side, a pointed diamond section with a narrow ridge top and bottom.
  const bx=[92,100,130,160,205,245,277,310,331.5,363.6,394,448,492,500,523,570,615];
  for(const s of S){
    loft(bx.map(x=>[x,bladeSection(x).map(([l,y])=>[s*B+l,y])]),([l,y,x],n)=>{
      if(Math.abs(n[0])<.2)return 'dark';                                 // ridge flats, top and bottom
      if(Math.abs(y-YC)<3)return 'dark';                                  // mid-height seam (ortho side line)
      if(x<160||(x>331.5&&x<363.6)||(x>492&&x<500))return 'frame';           // rear frame and ribs
      return 'plating';
    },{capStart:'frame',capEnd:'dark'});
    // Tail keel behind the blade (x 15..92) between the engine cans.
    const tailTop=x=>lerpTable([[15,155],[30,149],[60,138],[92,125]],x);
    loft([15,30,60,92].map(x=>{const t=tailTop(x),hh=YC-t;return [x,[[3,t],[7,YC-hh*.5],[7,YC+hh*.5],[3,436-t],[-3,436-t],[-7,YC+hh*.5],[-7,YC-hh*.5],[-3,t]].map(([l,y])=>[s*B+l,y])];}),
      ()=>'frame',{capStart:'frame'});
    // Engine cans: two per blade (side view y 165..200 / 236..270, top view +-17), glowing nozzles aft.
    for(const y of [182,254]){
      smooth('engine',[s*B,y,94],[0,0,-1],[[0,14],[6,17],[64,17],[70,15.5],[74,14]],20,{uvf:(t,q)=>[q*2,t*3]});
      smooth('dark',[s*B,y,20],[0,0,1],[[0,14],[3,11.5],[4,0]],20);
      disc('lights',[s*B,y,20.6],11.5,20,[0,0,-1],(v)=>{const C=P(s*B,y,20.6);return [(1+(v[0]-C[0])/L(11.5)*.96)/6,.5+(v[1]-C[1])/L(11.5)*.48];});
    }
    // Ridge greebles: a dense, jagged row of blocks and spikes along the top and bottom edges (3q-01).
    for(let x=165,i=0;x<604;x+=12,i++){
      const len=3+(i*7)%7,r=bladeW(x)*.13+.6,hgt=[2,5,3,8,2.5,4,6,2,3.5,7][i%10];
      const t=bladeTop(x+len/2),b=436-bladeTop(x+5+len/2),rr=i%4===3?r*.5:r;
      box('engine',[s*B-rr,s*B+rr],[t-hgt,t+1.5],[x,x+len]);
      box('engine',[s*B-rr,s*B+rr],[b-1.5,b+hgt*.8],[x+5,x+5+len]);
    }
    // Bow intake (front-01 hexagon, 3q-01 red-lit grille): a black hexagonal frame at mid height near the bow, .8 of
    // the blade's widest plan width (+-28 px) and .23 of its height (+-31 px), wider than the blade there; a red-lit
    // hexagonal grille with dark bars set into its front face.
    // Polish 2026-12-04: the housing is recessed into the blade taper: 36 px (.06 L) tall instead of 62, and its plan
    // half-width follows the blade (bladeW + 2.5) instead of standing out at +-28; the grille shrinks to match.
    {const hex=(w,h)=>[[-w/2,YC-h],[w/2,YC-h],[w,YC],[w/2,YC+h],[-w/2,YC+h],[-w,YC]].map(([l,y])=>[s*B+l,y]);
      loft([[505,hex(bladeW(505)*.8,12)],[524,hex(bladeW(524)+2.5,18)],[590,hex(bladeW(590)+2.5,18)],[598,hex(bladeW(598)+2.2,16.5)]],()=>'dark',{capEnd:'dark'});
      poly('lights',hex(bladeW(598)*.8,13).map(([l,y])=>P(l,y,598.3)),[0,0,1],REDGLOW);
      for(const y of [207,213,219,225])box('dark',[s*B-bladeW(598)*.8,s*B+bladeW(598)*.8],[y,y+1.6],[598.4,599.4]);
      box('dark',[s*B-.8,s*B+.8],[205,231],[598.4,599.4]);}
    // Inner-face drum stack toward the stern (3q-01): two large near-black cylinders (16 sides, r 27 = .2 of the blade
    // height across) on one lateral axis with a red ring between, above the arm. The base sits inside the narrowest
    // part of the face it covers, so it never floats.
    // A matching stack sits below the arm (3q-01 is shot from below), and a row of smaller ribbed cylinders runs
    // forward under the arm.
    // Polish 2026-12-04: the stack's inward reach is trimmed 30 % (drum 10 -> 7 px, red ring 4 -> 2.8, outer drum
    // 11 -> 7.7).
    for(const [x,y,r] of [[250,165,27],[250,271,27]]){const far=y<YC?y-r:y+r,fx=B-bladeX(x,far)+1,extra=bladeX(x,y)-bladeX(x,far);
      smooth('dark',[s*fx,y,x],[-s,0,0],[[0,r],[7+extra,r],[7.01+extra,0]],16);
      smooth('red',[s*(fx-7-extra),y,x],[-s,0,0],[[0,r-2],[2.8,r-2],[2.81,0]],16);
      smooth('dark',[s*(fx-9.8-extra),y,x],[-s,0,0],[[0,r-3],[7,r-3],[7.7,r-6],[7.71,0]],16);}
    for(const x of [322,362,402,442]){const y=252,r=9,far=y+r,fx=B-bladeX(x,far)+1,extra=bladeX(x,y)-bladeX(x,far);
      smooth('dark',[s*fx,y,x],[-s,0,0],[[0,r],[7+extra,r],[7.01+extra,0]],12);
      smooth('red',[s*(fx-3-extra),y,x],[-s,0,0],[[0,r+.4],[1.6,r+.4]],12);}
    // Bow guns (3q-01): two heavy guns per blade, above and below the intake, each a housing on the blade ridge and
    // twin barrels; the guns run .14 L (92 px) to muzzles at x=700, well ahead of the blade tip (x=615).
    for(const y of [182,254]){
      box('dark',[s*(B-11),s*(B+3)],[y-7,y+7],[540,610]);
      for(const o of [-3.5,3.5]){
        rod('engine',[s*(B-4+o),y,608],[s*(B-4+o),y,700],4);
        rod('dark',[s*(B-4+o),y,694],[s*(B-4+o),y,701],5.5);
      }
    }
    // Hatches and windows on the outer face (ortho side icons x=436..446, slots x 490..520).
    for(const y of [180,250])faceQuad('dark',s,1,[434,446],[y-6,y+6]);
    for(const y of [188,244])faceQuad('dark',s,1,[490,520],[y-3,y+3]);
    for(let x=180;x<300;x+=14)faceQuad('lights',s,1,[x,x+4],[150,152.5],WINDOW);
    // Arms: horizontal plates from the core to the blade, rear edge swept, drooping ~10 px to the core.
    // Polish 2026-12-04: swept trapezoids in plan; the aft edge runs from the blade root at x=252 (.38 L) to the core
    // at x=327 (.5 L), so the arm narrows toward the core.
    {const lin=28,lout=B-20,top=(yc)=>yc-6,bot=yc=>yc+6,AFT_CORE=327,AFT_BLADE=252;
      const outline=[[lin,AFT_CORE,228],[lin,430,228],[lout,433,218],[lout,AFT_BLADE,218]];
      prism('deck',outline.map(([l,x,yc])=>[s*l,bot(yc),x]),outline.map(([l,x,yc])=>[s*l,top(yc),x]));
      // A dark seam across each arm (top view's panel line) and a dark front edge strip.
      const yAt=l=>228-10*(l-lin)/(lout-lin)-6.2;
      poly('dark',[[lin+8,360],[lout-4,360],[lout-4,366],[lin+8,366]].map(([l,x])=>P(s*l,yAt(l),x)),[0,1,0]);
      // Ribbed frames under each arm (3q-01 underside), following the droop; each starts inboard where the swept
      // aft edge allows.
      const aftL=x=>lin+(lout-lin)*Math.min(1,Math.max(0,(AFT_CORE-x)/(AFT_CORE-AFT_BLADE)));
      const yUnder=l=>235-10*(l-lin)/(lout-lin);
      for(let x=312;x<=420;x+=18){const l0=Math.max(lin+4,aftL(x)+4);rod('engine',[s*l0,yUnder(l0),x],[s*(lout-4),225,x],3);}
      rod('engine',[s*(lin+4),235.5,AFT_CORE+4],[s*(lin+4),235.5,420],3);rod('engine',[s*(lout-6),225.5,312],[s*(lout-6),225.5,420],3);}
  }

  yield;
  // Core lens hull (top view x 250..495, +-36), octagonal, centre y=226.
  const cw=x=>lerpTable([[250,5],[260,8.5],[280,13.5],[300,23],[320,30],[360,36],[440,36],[460,30.5],[480,20.5],[495,14]],x);
  const ch=x=>lerpTable([[250,6],[280,14],[320,22],[360,25],[440,25],[470,20],[495,10]],x);
  loft([250,260,280,300,320,360,400,440,460,480,495].map(x=>[x,octagon(cw(x),ch(x),226)]),()=>'spine',{capEnd:'spine'});
  yield;
  // Lit windows along the core flanks.
  for(const s of S)for(let x=330;x<=430;x+=12)poly('lights',[[x,228],[x+4,228],[x+4,231],[x,231]].map(([xx,y])=>P(s*(cw(xx)+.3),y,xx)),[s,0,0],WINDOW);
  yield;
  // Pagoda tower on the core (x=394): four separate disc plates stepping in on a stem, a cap and twin spires; three
  // plates on a stem below the core (3q-01, front-01).
  const plate=(y,r,t,up=1)=>smooth('tower',[0,y,394],[0,up,0],[[0,0],[.01,r-1],[.6,r],[t-.6,r],[t,r-1],[t+.01,0]],16);
  smooth('dark',[0,203,394],[0,1,0],[[0,10],[27,8],[27.01,0]],12);
  for(const [y,r] of [[202,30],[195,26],[188,21],[182,15]])plate(y,r,3.2);
  smooth('tower',[0,179,394],[0,1,0],[[0,9],[3,8],[4,4],[4.01,0]],12);
  for(const x of [-3,3])rod('dark',[x,176,394],[x*.6,145,394],1.6);
  smooth('dark',[0,249,394],[0,-1,0],[[0,9],[37,7],[37.01,0]],12);
  for(const [y,r] of [[259,19],[269,23],[279,16]])plate(y,r,3.2,-1);
  yield;
  // Spine to the pod (top view x 480..600, +-14), green strip on top.
  loft([[480,octagon(14,7,218)],[630,octagon(12,7,218)]],()=>'spine');
  poly('green',[[-6,480],[6,480],[6,626],[-6,626]].map(([l,x])=>P(l,210.85,x)),[0,1,0]);
  yield;
  // Spine fin (3q-01): a thin raked green fin ahead of the core.
  prism('green',[[-1.2,211,560],[-1.2,211,610],[-1.2,190,592]],[[1.2,211,560],[1.2,211,610],[1.2,190,592]]);
  yield;
  // Command pod: disc r=31 at x=610, y 201..223, green rim band, vertical mast and three forward antennas.
  // Polish 2026-12-04: a wedge notch at the front of the disc (ortho top, 3q-01): two flat walls from an apex 6 px
  // ahead of the centre, opening at +-32 degrees; the rim band and spikes stop at the notch and the antennas leave
  // through it.
  const POD={x:640,y:225,a:6,beta:32*Math.PI/180};
  const podProfile=[[0,0],[.1,11],[3,26],[8,34],[15,34],[20,24],[24,11],[25,0]];
  const notchR=th=>Math.abs(th)<POD.beta?POD.a*Math.sin(POD.beta)/Math.sin(POD.beta-Math.abs(th)):Infinity;
  const notchEdge=POD.beta-Math.asin(POD.a*Math.sin(POD.beta)/34.4);
  notchedPod('spine','frame',podProfile,POD.y,0);
  notchedPod('green',null,[[9,34.4],[15,34.4]],POD.y,0,true);
  yield;
  // Notched surface of revolution about the pod's vertical axis: smooth outside the notch, flat walls inside it
  // (radius clamped to the wedge lines). band: an open band (no notch walls).
  function notchedPod(mat,wallMat,profile,y0,grow,band=false){
    const pt=(t,r,th)=>P(Math.sin(th)*r,y0-t,POD.x+Math.cos(th)*r);
    const centre=P(0,y0-12.5,POD.x),b=bucket(mat),arc=[];
    for(let k=0;k<=40;k++)arc.push(notchEdge+k*(2*Math.PI-2*notchEdge)/40);
    const rings=profile.map(([t,r])=>{const one=r<.05;return (one?[0]:arc).map((th,k)=>{b.p.push(...pt(t,r,th));
      b.uv.push(k/40*3,t/25*1.5);return b.p.length/3-1;});});
    const V=i=>b.p.slice(i*3,i*3+3);
    const tri=(i,j,k)=>{const n=cross(sub(V(j),V(i)),sub(V(k),V(i))),m=[0,1,2].map(q=>(V(i)[q]+V(j)[q]+V(k)[q])/3);
      b.ix.push(...(dot(n,sub(m,centre))>0?[i,k,j]:[i,j,k]));};
    for(let i=1;i<rings.length;i++){const R0=rings[i-1],R1=rings[i];
      for(let k=0;k<arc.length-1;k++){const a0=R0[k%R0.length],a1=R0[(k+1)%R0.length],b0=R1[k%R1.length],b1=R1[(k+1)%R1.length];
        if(a0!==a1)tri(a0,a1,b1);if(b0!==b1)tri(a0,b1,b0);}}
    if(band||!wallMat)return;
    const ths=[-1,-2/3,-1/3,0,1/3,2/3,1].map(f=>f*notchEdge);
    for(let i=1;i<profile.length;i++)for(let k=0;k<ths.length-1;k++){
      const q=[[i-1,k],[i-1,k+1],[i,k+1],[i,k]].map(([pi,ti])=>{const [t,r]=profile[pi],th=ths[ti];return pt(t,Math.min(r,notchR(th)+grow),th);});
      const m=q.reduce((s,v)=>s.map((x,j)=>x+v[j]/4),[0,0,0]);
      poly(Math.min(...[i-1,i].map(pi=>profile[pi][1]))>POD.a+1?wallMat:mat,q,sub(m,centre));
    }
  }
  box('dark',[-2.5,2.5],[210,218],[POD.x+POD.a-2,POD.x+POD.a+4]);
  for(let k=0;k<8;k++){const a=(k+.5)*Math.PI/4;if(Math.abs(a)<notchEdge+.12||Math.abs(a-2*Math.PI)<notchEdge+.12)continue;
    rod('dark',[Math.sin(a)*33,213,640+Math.cos(a)*33],[Math.sin(a)*41,213,640+Math.cos(a)*41],2);}
  rod('dark',[0,190,640],[0,234,640],2.5);
  yield;
  // Five antennas splaying forward and slightly down out of the notch (3q-01; ortho-01 top view shows three to x=690).
  for(const [l,y] of [[-14,216],[-6,221],[0,213],[6,221],[14,216]])rod('dark',[l*.15,213,POD.x+POD.a+3],[l,y,735],1.5);

  yield;
  // Sockets for drive plumes, bow braking jets and maneuvering banks (ship-effects.js), in root metres.
  const driveSockets=S.flatMap(s=>[182,254].map(y=>[L(s*B),Y(y),Z(20)-.2,L(17)]));
  const brakeSockets=S.map(s=>[L(s*B),Y(YC),Z(598)+.3,1.1]);
  const maneuverBanks=[];
  for(const s of S)for(const x of [200,520])maneuverBanks.push([s*(L(B+bladeX(x,YC))+.4),Y(YC),Z(x),1.1]);
  for(const [l,y,z,d] of maneuverBanks){const lp=l/K,zp=z/K+ZC,dp=d/K;
    box('dark',[lp-Math.sign(lp)*4,lp+Math.sign(lp)*.5].sort((a,b)=>a-b),[YC-dp*.6,YC+dp*.6],[zp-dp,zp+dp]);}

  yield;
  // One mesh per finish.
  for(const [mat,{p,uv,ix}] of buckets){
    const data=new VertexData();data.positions=p;data.uvs=uv;data.indices=ix;data.normals=[];
    VertexData.ComputeNormals(p,ix,data.normals);
    yield;
    const mesh=new Mesh(name+' '+F[mat].name,scene);data.applyToMesh(mesh);
    mesh.material=F[mat];mesh.isPickable=false;mesh.parent=root;
  }
  root.metadata={driveSockets,maneuverBanks,brakeSockets};
  return root;
});

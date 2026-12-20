import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData.js';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
import {canvasTexture,scratchLayer,blurLayer} from './hull-canvas.js';
import {paintEarthForceEmblem,paintNamePlate} from './earthforce-markings.js';

// EarthForce Hyperion-class heavy cruiser, built from the reference images (2026-12-04).
// References (private study copies, docs/reviews/evidence/ship-refs/hyperion/): proportions from the Craig Clark
// five-view hyperion-ortho-01.jpg (800x892; side view in rows 0..250 with the bow to the right, top view rows
// 228..425, front and rear views rows 639..887, all at one scale); cross-checked with hyperion-ortho-03.jpg and
// hyperion-ortho-02.png; parts read from hyperion-3q-01.jpg; colour from the on-screen frame hyperion-3q-02.jpg.
// Silhouettes were measured per pixel column/row (non-white pixels). Every dimension below is in side-view pixels
// (px): x along the hull (stern left, bow right), y down the image, lateral half-widths from the top view. The axis
// runs at side y=124 (engine block and bells centre).
//
//  feature                  reference           measured (px)                              ratio of hull (754 px)
//  hull length              side                bell lip x=3 .. bow face x=757             1.000 (= 104 m game length)
//  bow antennas             side, top           x=757..790, y 111..134, +-22 wide          +0.044 beyond the hull
//  drive bells (3, a row)   side, top, rear     x=3..62, lip r=24 -> r=16.5; centres +-54.5  bell dia 0.064
//                                               (outer y=119, centre y=129: the middle sits low; rear view)
//  engine block             side, top, front    x=62..108, +-98.5 wide, y 77..171 (94 tall)  0.061 long, 0.261 wide
//  blue tanks (4) + cage    side, top, 3q-01    x=108..152, r=11.5 at +-51.5, y 100 / 149; rails +-94, +-68
//  spine beam               side, top           x=108..436, y 92..114, +-13.5               0.029 tall, 0.036 wide
//  corner struts            side, top           cage corners (x=150) -> mid block (x=233): lower edge 160 -> 131
//  mid block                side, top           x=233..283, +-51, y 67..134; dome to y 62    0.066 long
//  spine roof box           side                x=293..420, y 81..92, sloped aft end
//  ventral truss            side, 3q-01         x=283..416, lower chord y 131 -> 168, ~22 px Warren bays
//  tower / keel plate       side, front         x=433..~530, +-24; top y=32 (cap to y=1), keel bottom y=223;
//                                               front edges raked (493,32)->(521,84) and (490,223)->(532,167)
  //  head (low sponsons)      top, 3q-01          x=454..528, +-72, y 108..172, rounded aft corners; the tower flank
//                                               (plate, emblem) shows above it, so its top sits below y=107
//  forward hull             side, top           x=528..757; +-51 to x=612, tapering to +-27 at the bow;
//                                               top y=82 -> 89 (x=660) -> 104 (x=724); keel y 166..176..167
//  bow face                 side                upper block y 104..139 to x=757, lower part ends at x=746
//  dorsal cap / dish        side, front         cap x=438..473 (+-12 wide); dish r=19 at x=510, y=22
//  ventral pods (2)         side, front         x=450 and 480, r=9.5, down to y=247
//  turret domes             side, top           x=590: top r=17, flanks r=15 (to +-66), keel r=12
//  blue bands               side, top, 3q-01    ring x=530..566; top-edge strips and a 3 px line at y 149..152 over x=566..667; flanks x=667..722;
//                                               tower y 32..47; keel y 170..197
// Colour: light/medium warm grey weathered plating (ortho-01 ~#726e6b lit, 3q-01 ~#8a8682) with saturated
// blue-violet bands (~#22106d .. #32207a); round red-glowing exhausts in a row (rear view).
const K=104/754;                               // metres per side-view pixel (hull 754 px = 104 m)
const Z=px=>(px-380)*K, Y=py=>(124-py)*K, L=px=>px*K;
const TILE=6;                                  // plating texture repeat, metres (4 x 4 plate columns)

const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const cross=(u,w)=>[u[1]*w[2]-u[2]*w[1],u[2]*w[0]-u[0]*w[2],u[0]*w[1]-u[1]*w[0]];
const dot=(u,w)=>u[0]*w[0]+u[1]*w[1]+u[2]*w[2];
const unit=v=>{const l=Math.hypot(...v)||1;return v.map(x=>x/l);};
const lerpTable=(table,x)=>{if(x<=table[0][0])return table[0][1];
  for(let i=1;i<table.length;i++)if(x<=table[i][0]){const [x0,y0]=table[i-1],[x1,y1]=table[i];return y0+(y1-y0)*(x-x0)/(x1-x0);}
  return table.at(-1)[1];};

const finishes=new WeakMap();
function seeded(seed){return ()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);}
// Weathered plating: stacked 128 px plate columns, each broken at random into plates one to three rows (64 px) tall,
// some columns split in two; tones vary about +-15 %, seams 2 px at 45 % of the plate tone, soft mottling, the odd
// darker hatch, and a large-scale grime layer: soft dark blotches over about a quarter of the tile (3q-01, ortho-01),
// drawn wrapped so the tile stays seamless; mottling and grime are blurred to soft, fine-grained grey weathering.
function plating([r0,g0,b0],seed){
  return (ctx,W,H)=>{
    const r=seeded(seed),rgb=(f,a=1)=>'rgba('+[r0,g0,b0].map(c=>Math.round(Math.min(255,c*f))).join(',')+','+a+')';
    const mott=scratchLayer(W,H),m=mott.ctx,marks=[];
    for(let x=0;x<W;x+=128)for(let y=0;y<H;){
      const h=64*Math.min((H-y)/64,1+Math.floor(r()*3)),split=r()<.3;
      for(const [px,pw] of split?[[x,64],[x+64,64]]:[[x,128]]){
        const f=1+(r()-.5)*.3;ctx.fillStyle=rgb(f);ctx.fillRect(px,y,pw,h);
        for(let i=0;i<pw*h/90;i++){const s=1+r()*4;m.fillStyle=rgb(f*(1+(r()-.6)*.22),.4);m.fillRect(px+r()*pw,y+r()*h,s*1.5,s);}
        marks.push([px,y,pw,h,f,r()<.14?[12+r()*(pw-44),14+r()*(pw-40)]:null]);
      }
      y+=h;
    }
    blurLayer(ctx,mott,1.5);
    for(const [px,y,pw,h,f,hatch] of marks){
      if(hatch){ctx.fillStyle=rgb(f*.8,.8);ctx.fillRect(px+hatch[0],y+12,hatch[1],h*.35);}
      ctx.fillStyle=rgb(f*.45);ctx.fillRect(px,y,pw,2);ctx.fillRect(px,y,2,h);
    }
    for(let i=0;i<90;i++){
      const cx=r()*W,cy=r()*H,rad=(22+r()*24)*W/512,sy=.45+r()*.4;
      for(const ox of [-W,0,W])for(const oy of [-H,0,H]){
        const g=ctx.createRadialGradient(cx+ox,cy+oy,0,cx+ox,cy+oy,rad);
        g.addColorStop(0,'rgba(20,20,19,.12)');g.addColorStop(.6,'rgba(20,20,19,.07)');g.addColorStop(1,'rgba(20,20,19,0)');
        ctx.save();ctx.translate(cx+ox,cy+oy);ctx.scale(1,sy);ctx.translate(-cx-ox,-cy-oy);
        ctx.fillStyle=g;ctx.fillRect(cx+ox-rad,cy+oy-rad,2*rad,2*rad);ctx.restore();
      }
    }
  };
}
// Atlas cells in canvas pixels (512 x 512, alpha-tested decals; canvas top is v=1).
const ATLAS_EMBLEM=[0,0,256,112],ATLAS_PLATE=[256,0,256,64],ATLAS_BOW=[0,128,256,128],ATLAS_DISH=[256,128,128,128];
function paintAtlas(ctx){
  ctx.clearRect(0,0,512,512);
  paintEarthForceEmblem(ctx,ATLAS_EMBLEM);
  paintNamePlate(ctx,ATLAS_PLATE);
  // Bow face (front view, 3q-01): blue frame round a grey panel with dark sensor bays and a centre slot.
  const [bx,by,bw,bh]=ATLAS_BOW;
  ctx.fillStyle='#24387a';ctx.fillRect(bx,by,bw,bh);
  ctx.fillStyle='#77746f';ctx.fillRect(bx+26,by+20,bw-52,bh-40);
  ctx.fillStyle='#2a2b2e';
  for(const [u,v,w,h] of [[.2,.28,.22,.18],[.58,.28,.22,.18],[.2,.56,.22,.18],[.58,.56,.22,.18],[.44,.4,.12,.24]])ctx.fillRect(bx+u*bw,by+v*bh,w*bw,h*bh);
  ctx.fillStyle='#4a4b4f';for(const u of [.24,.32,.62,.7])ctx.fillRect(bx+u*bw,by+.31*bh,6,.12*bh);
  // Dish face seen from above (3q-01): pale grey with a blue ring, dark centre and four radial spokes.
  const [dx,dy,dw]=ATLAS_DISH,c=[dx+dw/2,dy+dw/2];
  ctx.fillStyle='#a9aab0';ctx.beginPath();ctx.arc(...c,dw/2,0,7);ctx.fill();
  ctx.strokeStyle='#2e4a9e';ctx.lineWidth=10;ctx.beginPath();ctx.arc(...c,dw*.36,0,7);ctx.stroke();
  ctx.strokeStyle='#55565a';ctx.lineWidth=3;
  for(let k=0;k<4;k++){const a=k*Math.PI/2+.4;ctx.beginPath();ctx.moveTo(c[0]+Math.cos(a)*10,c[1]+Math.sin(a)*10);ctx.lineTo(c[0]+Math.cos(a)*dw*.46,c[1]+Math.sin(a)*dw*.46);ctx.stroke();}
  ctx.fillStyle='#202124';ctx.beginPath();ctx.arc(...c,9,0,7);ctx.fill();
}
function hyperionFinishes(scene){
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
    plating:mat('Hyperion grey plating',{tex:canvasTexture(scene,'Hyperion grey panels',512,512,plating([102,99,97],37),true)}),
    blue:mat('Hyperion blue bands',{tex:canvasTexture(scene,'Hyperion blue panels',512,512,plating([28,43,92],53),true)}),
    // Truss members, cage rails, recesses and slots: near-black gunmetal (ortho-01 truss).
    dark:mat('Hyperion dark structure',{color:'#2b2c30',spec:.1}),
    // Turret domes and the dorsal cap: smooth, a step darker than the plating so they read (3q-01).
    domes:mat('Hyperion turret domes',{tex:canvasTexture(scene,'Hyperion dome panels',256,256,plating([96,94,90],11),true),spec:.12,power:12}),
    // Blue tanks behind the engine block: glossy blue-violet (ortho-01, 3q-01).
    tanks:mat('Hyperion blue tanks',{color:'#0f1a46',spec:.25,power:16}),
    gold:mat('Hyperion dish rim',{color:'#d8b432',spec:.3}),
    // Drive bells: dark metal ringed with rust-red ribs (ortho-01 side and top views).
    bells:mat('Hyperion drive bells',{tex:canvasTexture(scene,'Hyperion bell ribs',256,64,(ctx,W,H)=>{
      ctx.fillStyle='#4e4442';ctx.fillRect(0,0,W,H);
      for(let x=4;x<W;x+=18){ctx.fillStyle='#7e4436';ctx.fillRect(x,0,8,H);ctx.fillStyle='#2a2422';ctx.fillRect(x+8,0,2,H);}
    },false),spec:.2}),
    // Left half: the red exhaust glow (bright centre, deep red rim; rear view); right half: warm window light.
    // Third: the copper-red ribbed bell throat lit by the glow (rear view).
    lights:mat('Hyperion lights',{tex:canvasTexture(scene,'Hyperion glow and windows',192,64,(ctx)=>{
      const g=ctx.createRadialGradient(32,32,1,32,32,32);
      g.addColorStop(0,'#ff8050');g.addColorStop(.45,'#f8502c');g.addColorStop(.8,'#e03a1e');g.addColorStop(1,'#a0200f');
      ctx.fillStyle=g;ctx.fillRect(0,0,64,64);ctx.fillStyle='#f3efe6';ctx.fillRect(64,0,64,64);
      ctx.fillStyle='#a2543f';ctx.fillRect(128,0,64,64);
      for(let x=130;x<192;x+=8){ctx.fillStyle='#5e2a1f';ctx.fillRect(x,0,3,64);}
    },false),emissive:true}),
    atlas:mat('Hyperion markings',{tex:canvasTexture(scene,'Hyperion markings',512,512,paintAtlas,false),alpha:true}),
  };
  finishes.set(scene,materials);return materials;
}
const atlasUV=([rx,ry,rw,rh],s,t)=>[(rx+s*rw)/512,1-(ry+(1-t)*rh)/512];
const WINDOW=()=>[.5,.5];

// The model is authored in game metres (104 m hull), bow toward +Z, drive axis on the Z axis.
export function createHyperion(scene,name){
  const F=hyperionFinishes(scene);
  const root=new TransformNode(name,scene);
  const buckets=new Map();
  const bucket=mat=>{if(!buckets.has(mat))buckets.set(mat,{p:[],uv:[],ix:[]});return buckets.get(mat);};
  const P=(x,y,z)=>[L(x),Y(y),Z(z)];                       // px -> metres
  const planar=(v,n)=>{const ax=Math.abs(n[0]),ay=Math.abs(n[1]),az=Math.abs(n[2]);
    return ay>=ax&&ay>=az?[v[2]/TILE,v[0]/TILE]:ax>=az?[v[2]/TILE,v[1]/TILE]:[v[0]/TILE,v[1]/TILE];};
  // Flat convex polygon facing `out` (outward hint); UVs from uvf(vertex, outward normal).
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
  // Rounded rectangle section in px [lateral, y-down]: half-width w, top and bottom edges, corner radius r with n
  // facets per corner; `splits` adds flank vertices at those y values (kept inside the straight flank).
  function rrect(w,top,bot,rt,rb=rt,n=1,splits=[],bulge=0){
    const pts=[],arc=(cx,cy,r,a0)=>{for(let i=0;i<=n;i++){const a=a0+i*Math.PI/2/n;pts.push([cx+Math.cos(a)*r,cy+Math.sin(a)*r]);}};
    // bulge: one mid-flank vertex pushed out by that many px (a convex, bowed flank).
    const flank=s=>(bulge?[(top+rt+bot-rb)/2]:splits).map(y=>Math.min(bot-rb-.05,Math.max(top+rt+.05,y))).sort((a,b)=>s*(a-b)).map(y=>[s*(w+bulge),y]);
    arc(w-rt,top+rt,rt,-Math.PI/2);pts.push(...flank(1));arc(w-rb,bot-rb,rb,0);
    arc(-w+rb,bot-rb,rb,Math.PI/2);pts.push(...flank(-1));arc(-w+rt,top+rt,rt,Math.PI);
    return pts;
  }
  // Lofted solid through [z px, section px] stations (same point count, z increasing). matOf(mid px [x,y,z],
  // outward normal) picks each facet's finish. Caps: capStart / capEnd give a finish (and optional UV function).
  function loft(stations,matOf,{capStart,capEnd,capUV}={}){
    const rings=stations.map(([z,pts])=>pts.map(([x,y])=>P(x,y,z)));
    for(let i=1;i<rings.length;i++){
      const A=rings[i-1],B=rings[i],N=A.length;
      const ca=A.reduce((s,v)=>[s[0]+v[0]/N,s[1]+v[1]/N],[0,0]),cb=B.reduce((s,v)=>[s[0]+v[0]/N,s[1]+v[1]/N],[0,0]);
      for(let k=0;k<N;k++){
        const q=[A[k],A[(k+1)%N],B[(k+1)%N],B[k]],mid=q.reduce((s,v)=>s.map((x,j)=>x+v[j]/4),[0,0,0]);
        const ra=Math.hypot((A[k][0]+A[(k+1)%N][0])/2-ca[0],(A[k][1]+A[(k+1)%N][1])/2-ca[1]);
        const rb=Math.hypot((B[k][0]+B[(k+1)%N][0])/2-cb[0],(B[k][1]+B[(k+1)%N][1])/2-cb[1]);
        const radial=unit([mid[0]-(ca[0]+cb[0])/2,mid[1]-(ca[1]+cb[1])/2,0]),dz=Math.abs(B[k][2]-A[k][2]);
        const out=[radial[0]*dz,radial[1]*dz,-(rb-ra)];
        let n=unit(cross(sub(q[1],q[0]),sub(q[3],q[0])));if(dot(n,out)<0)n=n.map(x=>-x);
        if(Math.hypot(...n)<.5)n=unit(out);
        poly(matOf([mid[0]/K,124-mid[1]/K,mid[2]/K+380],n),q,out);
      }
    }
    if(capStart)capFan(capStart,rings[0],[0,0,-1]);
    if(capEnd)capFan(capEnd,rings.at(-1),[0,0,1],capUV);
  }
  // End cap triangulated from its centre, so bowed (star-shaped, slightly non-convex) sections cap cleanly.
  function capFan(mat,pts,out,uvf=planar){
    let n=[0,0,0];
    for(let i=0;i<pts.length;i++){const a=pts[i],c=pts[(i+1)%pts.length];
      n[0]+=(a[1]-c[1])*(a[2]+c[2]);n[1]+=(a[2]-c[2])*(a[0]+c[0]);n[2]+=(a[0]-c[0])*(a[1]+c[1]);}
    if(Math.hypot(...n)<1e-8)return;
    const facing=dot(n,out)>=0,nOut=unit(out),N=pts.length,c=pts.reduce((t,v)=>t.map((x,j)=>x+v[j]/N),[0,0,0]);
    const b=bucket(mat),base=b.p.length/3;
    for(const v of [c,...pts]){b.p.push(...v);b.uv.push(...uvf(v,nOut));}
    for(let k=0;k<N;k++){const i=base+1+k,j=base+1+(k+1)%N;b.ix.push(...(facing?[base,j,i]:[base,i,j]));}
  }
  const grey=()=>'plating';
  // Pillow block from z0 to z1: rounded-rectangle section (4 facets a corner) whose cap edges are rounded too, a
  // quarter-round bevel of b px in 3 facets at each end.
  function pillow(z0,z1,w,top,bot,r,b){
    const sec=i=>rrect(w-i,top+i,bot-i,Math.max(1,r-i*.6),Math.max(1,r-i*.6),4);
    const bev=[0,1,2,3].map(k=>{const t=k*Math.PI/6;return [b*(1-Math.sin(t)),b*(1-Math.cos(t))];});
    loft([...bev.map(([i,dz])=>[z0+dz,sec(i)]),...bev.slice().reverse().map(([i,dz])=>[z1-dz,sec(i)])],grey,{capStart:'plating',capEnd:'plating'});
  }
  // Box from px corner ranges (axis aligned).
  function box(mat,[x0,x1],[y0,y1],[z0,z1],uvf){
    const c=P((x0+x1)/2,(y0+y1)/2,(z0+z1)/2),h=[L(x1-x0)/2,L(y1-y0)/2,L(z1-z0)/2];
    for(const ax of [0,1,2])for(const s of [-1,1]){
      const u=(ax+1)%3,w=(ax+2)%3,pts=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>{const v=[...c];v[ax]+=s*h[ax];v[u]+=a*h[u];v[w]+=b*h[w];return v;});
      const out=[0,0,0];out[ax]=s;poly(mat,pts,out,uvf);
    }
  }
  // Square rod between two px points, `t` px thick, open ends (structure members).
  function rod(mat,a,b,t=3){
    const A=P(...a),B=P(...b),d=unit(sub(B,A)),ref=Math.abs(d[1])<.9?[0,1,0]:[1,0,0];
    const u=unit(cross(d,ref)).map(v=>v*L(t)/2),w=unit(cross(d,u)).map(v=>v*L(t)/2);
    const c=[[1,1],[-1,1],[-1,-1],[1,-1]].map(([i,j])=>[0,1,2].map(n=>u[n]*i+w[n]*j));
    for(let k=0;k<4;k++){const c0=c[k],c1=c[(k+1)%4];
      poly(mat,[A.map((v,n)=>v+c0[n]),A.map((v,n)=>v+c1[n]),B.map((v,n)=>v+c1[n]),B.map((v,n)=>v+c0[n])],c0.map((v,n)=>v+c1[n]));}
  }
  // Smooth (shared-vertex) surface of revolution about the axis from px point `a` along unit `dir`: profile rows
  // [distance px, radius px]; a radius under .05 px is one pole vertex. squash scales the second cross axis.
  function smooth(mat,a,dir,profile,sides,{squash=1,uvf=(t,s)=>[s*3,t*1.5],inward=false}={}){
    const A=P(...a),f=unit(dir),ref=Math.abs(f[1])<.9?[0,1,0]:[1,0,0],u=unit(cross(f,ref)),w=cross(f,u),b=bucket(mat);
    const len=profile.at(-1)[0]-profile[0][0]||1;
    const rings=profile.map(([t,r])=>{const c=A.map((v,n)=>v+f[n]*L(t));
      const add=(v,s)=>{b.p.push(...v);b.uv.push(...uvf((t-profile[0][0])/len,s));return b.p.length/3-1;};
      return r<.05?[add(c,0)]:Array.from({length:sides},(_,k)=>{const th=k*2*Math.PI/sides;
        return add(c.map((v,n)=>v+(u[n]*Math.cos(th)+w[n]*Math.sin(th)*squash)*L(r)),k/sides);});});
    const V=i=>b.p.slice(i*3,i*3+3);
    const tri=(i,j,k,c)=>{const n=cross(sub(V(j),V(i)),sub(V(k),V(i))),m=[0,1,2].map(q=>(V(i)[q]+V(j)[q]+V(k)[q])/3);
      b.ix.push(...((dot(n,sub(m,c))>0)!==inward?[i,k,j]:[i,j,k]));};
    for(let i=1;i<rings.length;i++){
      const R0=rings[i-1],R1=rings[i],c=A.map((v,n)=>v+f[n]*L((profile[i-1][0]+profile[i][0])/2));
      for(let k=0;k<sides;k++){
        const a0=R0[k%R0.length],a1=R0[(k+1)%R0.length],b0=R1[k%R1.length],b1=R1[(k+1)%R1.length];
        if(a0!==a1)tri(a0,a1,b1,c);if(b0!==b1)tri(a0,b1,b0,c);
      }
    }
  }
  // Flat disc (polygon) of radius r px centred on px point c, facing `out`.
  const disc=(mat,c,r,sides,out,uvf)=>{const C=P(...c),f=unit(out),ref=Math.abs(f[1])<.9?[0,1,0]:[1,0,0],u=unit(cross(f,ref)),w=cross(f,u);
    poly(mat,Array.from({length:sides},(_,k)=>{const th=k*2*Math.PI/sides;return C.map((v,n)=>v+(u[n]*Math.cos(th)+w[n]*Math.sin(th))*L(r));}),f,uvf);};
  // Flat annulus r0..r1 px round px point c in a plane of constant z, facing out (+-1 along z).
  const ring=(mat,[x,y,z],r0,r1,sides,out)=>{for(let k=0;k<sides;k++){const a0=k*2*Math.PI/sides,a1=(k+1)*2*Math.PI/sides,at=(r,a)=>P(x+Math.cos(a)*r,y+Math.sin(a)*r,z);
    poly(mat,[at(r0,a0),at(r1,a0),at(r1,a1),at(r0,a1)],[0,0,out]);}};
  // Flat quad on a face of constant lateral |x| (px), z0..z1, y0..y1 (px), for both flanks.
  const flankQuad=(mat,x,[z0,z1],[y0,y1],uvf)=>{for(const s of [-1,1])
    poly(mat,[P(s*x,y0,z0),P(s*x,y0,z1),P(s*x,y1,z1),P(s*x,y1,z0)],[s,0,0],uvf);};
  const topQuad=(mat,y,[z0,z1],[x0,x1],out=1)=>poly(mat,[P(x0,y,z0),P(x1,y,z0),P(x1,y,z1),P(x0,y,z1)],[0,out,0]);
  const S=[-1,1];

  // Drive bells: three in a row (rear view), the middle one 10 px lower; ribbed dark metal, red glow inside.
  const bells=[[0,129],[-54.5,119],[54.5,119]];
  for(const [x,y] of bells){
    smooth('bells',[x,y,62],[0,0,-1],[[0,16.5],[10,17.5],[22,19],[36,21],[50,23.2],[59,24]],20,{uvf:(t,s)=>[1-t,s]});
    ring('bells',[x,y,3],21.5,24,20,-1);
    smooth('lights',[x,y,3],[0,0,1],[[0,21.5],[12,18],[27,13]],20,{inward:true,uvf:(t,s)=>[.68+t*.3,s]});
    disc('lights',[x,y,30],13.3,20,[0,0,-1],(v)=>{const C=P(x,y,30);return [(1+(v[0]-C[0])/L(13.3)*.96)/6,.5+(v[1]-C[1])/L(13.3)*.48];});
    // Dark collar where each bell meets the engine block (rear view housing).
    smooth('dark',[x,y,50],[0,0,1],[[0,22],[2,23.5],[12,23.5]],16);
  }
  // Rear face: dark recess round the bells and a pipe loop round the middle bell (rear view).
  poly('dark',[[-70,89],[70,89],[82,101],[82,147],[70,159],[-70,159],[-82,147],[-82,101]].map(([x,y])=>P(x,y,61.8)),[0,0,-1]);
  {const loop=[[-30,88],[30,88],[45,103],[45,141],[30,156],[-30,156],[-45,141],[-45,103]];
    for(let i=0;i<8;i++)rod('domes',[...loop[i],60.2],[...loop[(i+1)%8],60.2],3.5);}
  // Engine block: rounded slab, +-98.5 x 94 (front view corner radius ~12 px).
  pillow(62,108,98.5,77,171,12,10);
  // Slots: five dark bars on each flank, two slot columns per side on the top and bottom (ortho-01).
  for(const y of [88,102,116,130,144])flankQuad('dark',98.6,[74,96],[y,y+5]);
  for(const s of S)for(const x of [62,78])for(const [yy,o] of [[76.9,1],[171.1,-1]])topQuad('dark',yy,[74,96],[s*x-3,s*x+3],o);
  // Engine block dome (top view centre, side x=76..100 to y=62).
  smooth('domes',[0,78,88],[0,1,0],[[0,12],[3,12],[7,10.5],[11,7],[14,2.5],[15,0]],20);

  // Four blue tanks with bullet noses forward of the block, a pipe hooking out of each nose (top view).
  for(const s of S)for(const y of [100,149]){
    smooth('tanks',[s*51.5,y,107],[0,0,1],[[0,11.5],[32,11.5],[37,10.2],[41,7.6],[44,3.6],[45.5,0]],18);
    rod('dark',[s*51.5,y,150],[s*58,y-(y<124?6:-6),166],2);rod('dark',[s*58,y-(y<124?6:-6),166],[s*64,y-(y<124?4:-4),172],2);
  }
  // Tank cage: outer rails at +-94 to x=138, angled in to posts at +-68 on x=150 (top view, side view).
  for(const s of S){
    for(const y of [86,162]){rod('dark',[s*94,y,97],[s*94,y,138],4);rod('dark',[s*94,y,138],[s*68,y,150],4);rod('dark',[s*68,y,104],[s*68,y,150],3);}
    rod('dark',[s*68,86,150],[s*68,162,150],4);
    rod('dark',[s*94,86,138],[s*94,162,138],3);
  }
  // Spine: one box beam from the engine block to the tower plate (y 92..114, +-13.5).
  const spine=rrect(13.5,92,114,3,3,1);
  loft([[108,spine],[436,spine]],grey);
  // Corner struts from the cage to the mid block (side: lower edge 160 -> 131; top: +-60 -> +-14).
  for(const s of S){rod('dark',[s*66,88,150],[s*14,100,237],4);rod('dark',[s*66,160,150],[s*14,131,237],4);}
  // Mid block (x=233..283, +-51, y 67..134) with its dome, slots and a cage ahead of it.
  pillow(233,283,51,67,134,8,8);
  for(const y of [76,90,104,118])flankQuad('dark',51.1,[243,273],[y,y+5]);
  for(const s of S)for(const x of [28,38])topQuad('dark',66.9,[243,273],[s*x-2.5,s*x+2.5]);
  smooth('domes',[0,68,258],[0,1,0],[[0,11],[2,11],[6,9.5],[9,6.5],[11,2],[12,0]],20);
  for(const s of S){
    for(const y of [84,131])rod('dark',[s*44,y,278],[s*44,y,320],3);
    for(const z of [302,320])rod('dark',[s*44,84,z],[s*44,131,z],3);
    for(const y of [84,131])rod('dark',[s*44,y,320],[s*13,y,320],3);
  }
  // Spine roof beam (side x=285..420, y 82..100, top radius 6) whose rounded aft end slopes down to the mid block
  // (side-01, ortho-03 3q); lit windows along it.
  const roof=top=>rrect(12.5,top,100,Math.min(6,(100-top)/2.2),2,3);
  loft([[283,roof(97)],[287,roof(93)],[292,roof(88.5)],[298,roof(84.5)],[305,roof(82.5)],[312,roof(82)],[420,roof(82)]],grey,{capEnd:'plating'});
  for(let z=314;z<=404;z+=9)flankQuad('lights',12.6,[z,z+3],[90.5,92.5],WINDOW);
  // Ventral Warren truss in two planes (+-11): lower chord sloping from y=131 to 168, alternating diagonals.
  const chord=z=>131+(z-283)*37/133;
  for(const s of S){
    const x=s*11;rod('dark',[x,chord(283),278],[x,chord(416),416],4);
    for(let i=0;i<6;i++){const z0=283+i*22.2,z1=z0+11.1,z2=z0+22.2;
      rod('dark',[x,114,z0],[x,chord(z1),z1],3);rod('dark',[x,chord(z1),z1],[x,114,z2],3);}
  }
  for(let i=0;i<=6;i++){const z=283+i*22.2;rod('dark',[-11,chord(z),z],[11,chord(z),z],2.5);}
  // Yoke: a spine-wide plate where the truss meets the forward hull (side x=416..436, y 85..180 -> 70..195).
  loft([[416,rrect(13,85,180,4,4,1)],[434,rrect(13,70,195,4,4,1)]],grey,{capStart:'plating'});

  // Tower / keel plate: +-24, tower top y=37, keel bottom y=223, both front edges raked, the keel narrowing at the
  // bottom (rear view). Blue bands: tower y 57..78 and keel y 170..197 (side, front and rear views); the tower top's rounded rim is
  // blue too (the blue oval in the top view).
  const plate=(w,top,bot)=>rrect(w,top,bot,6,10,1,[57,78,170,197]);
  const rake=z=>[z,plate(24,37+(z-493)*47/28,223-(z-493)*41/28)];
  loft([[433,plate(18,37,223)],[438,plate(24,37,223)],rake(493),rake(504.9),rake(517.4),rake(521),[530,plate(24,90,167)]],
    ([,y],n)=>Math.abs(n[1])>.9?'plating':(y>57&&y<78||y>170&&y<197||y<45&&n[1]>.3)?'blue':'plating',{capStart:'plating',capEnd:'plating'});
  for(const [y0,y1] of [[57,78],[170,197]])poly('blue',[[-17.5,y0],[17.5,y0],[17.5,y1],[-17.5,y1]].map(([x,y])=>P(x,y,432.9)),[0,0,-1]);
  // Head: low sponsons, the widest part of the ship forward (top view +-72), rounded aft corners, narrowing to +-51.
  const head=(w,top,bot)=>rrect(w,top,bot,12,12,4);
  loft([[452,head(26,110,170)],[455,head(60,108,172)],[461,head(69,108,172)],[468,head(72,108,172)],[500,head(72,108,172)],
    [528,head(51,108,166)]],grey,{capStart:'plating'});
  // Forward hull: stations follow the measured top line, keel line and plan width; split at y=150 for the lower
  // flank stripe; rounded section (front view). Blue: ring 530..566, a strip on each top edge 566..667
  // (the top view's edge strips), the whole flank 667..722 (bow band); the top and keel stay grey (top view).
  // Section: broad rounded top edges (r 26 px), a convex belly (r 34 px), 5 facets a corner and flanks bowed out
  // 3 px at mid height (3q-01, ortho-03 3q, front-01); the radii shrink with the section toward the nose, a rounded
  // frustum whose keel curves up into the bow.
  const fz=[515,528,530,566,600,612,640,660,667,690,700,710,725,735,745,751,757];
  const ftop=z=>lerpTable([[640,82],[660,89],[710,96],[750,104]],z);
  const fbot=z=>lerpTable([[528,166],[548,167],[578,168],[600,170],[612,172],[640,176],[690,172],[725,160],[745,148],[757,141]],z);
  const fw=z=>lerpTable([[578,51],[600,50.5],[612,50],[640,48.5],[652,46.5],[660,45],[690,40],[700,38],[757,27]],z);
  const fRad=z=>{const h=fbot(z)-ftop(z),w=fw(z);return [Math.min(26,h*.42,w*.8),Math.min(34,h*.55,w*.9)];};
  // The bow fades out where the straight flank runs short toward the nose.
  const fBulge=z=>{const [rt,rb]=fRad(z);return Math.min(3,Math.max(0,fbot(z)-ftop(z)-rt-rb)*.12);};
  const fsec=z=>rrect(fw(z),ftop(z),fbot(z),...fRad(z),5,[],fBulge(z));
  // Lateral of the bowed flank at height y (px), for parts set on it.
  const flankX=(z,y)=>{const [rt,rb]=fRad(z),y0=ftop(z)+rt,y1=fbot(z)-rb,m=(y0+y1)/2;return fw(z)+fBulge(z)*Math.max(0,1-Math.abs(y-m)/((y1-y0)/2));};
  const fwd=fz.map(z=>[z,fsec(z)]);
  const bowFace=v=>atlasUV(ATLAS_BOW,(v[0]/L(fw(757)+fBulge(757))+1)/2,(v[1]-Y(fbot(757)))/(Y(ftop(757))-Y(fbot(757))));
  loft(fwd,([,y,z],n)=>{
    if(z<528)return 'plating';
    if(Math.abs(n[2])>.8)return 'plating';
    const top=n[1]>.85,bottom=n[1]<-.85;
    if(z>=530&&z<=566)return 'blue';
    if(z>566&&z<=722){
      if(top||bottom)return 'plating';
      // One mid-corner facet strip of blue along each top edge (top view), the flank grey above y=150 (side view).
      if(z<=667)return n[1]>.6&&n[1]<.8?'blue':'plating';
      return 'blue';
    }
    return 'plating';
  },{capStart:'plating',capEnd:'atlas',capUV:bowFace});
  // Thin blue line along the lower flank, y 149..152 from x=566 to the bow band at 667 (side-01, 3q-01), laid on
  // the lofted surface by interpolating each station's section at those heights.
  const secX=(z,y)=>{const pts=fsec(z).filter(p=>p[0]>0).sort((a,b)=>a[1]-b[1]);
    for(let i=1;i<pts.length;i++)if(y<=pts[i][1]){const [x0,y0]=pts[i-1],[x1,y1]=pts[i];return x0+(x1-x0)*(y-y0)/((y1-y0)||1);}return pts.at(-1)[0];};
  {const zs=[566,583,600,612,626,640,650,660,667];
    for(const s of S)for(let i=1;i<zs.length;i++){const [za,zb]=[zs[i-1],zs[i]],q=(z,y)=>P(s*(secX(z,y)+.35),y,z);
      poly('blue',[q(za,149),q(zb,149),q(zb,152),q(za,152)],[s,-.3,0]);}}
  // Dorsal cap: oblong (35 x 24 px) with a rounded top, on the tower's aft half (side x=438..473, y 2..37).
  smooth('domes',[0,38,455.5],[0,1,0],[[0,17.5],[24,17.5],[28,15.5],[32,10.5],[35,4],[36,0]],20,{squash:12/17.5});
  box('dark',[-12.4,12.4],[17,20],[446,465]);
  // Sensor dish: horizontal disc r=19 at x=510, y=22 on a mast from the tower's raked front; gold rim (side, front).
  rod('dark',[0,57,503],[0,24,510],3);
  smooth('gold',[0,24,510],[0,1,0],[[0,19],[2,19],[3,17]],24);
  disc('atlas',[0,21,510],17,24,[0,1,0],v=>{const C=P(0,21,510);return atlasUV(ATLAS_DISH,.5+(v[0]-C[0])/L(19)*.5,.5+(v[2]-C[2])/L(19)*.5);});
  disc('dark',[0,24.1,510],19,24,[0,-1,0]);
  rod('dark',[0,22,528],[0,26,540],1.5);
  // Ventral pods: two tandem capsules hanging from the keel (side x=440..490, to y=247; front view +-9.5).
  for(const z of [451,480])smooth('domes',[0,214,z],[0,-1,0],[[0,9.5],[24,9.5],[28,8],[31,5],[33,0]],16);
  // Turret domes on the forward hull at x=590: dorsal (twin barrels), both flanks (+-66), keel.
  smooth('domes',[0,83,590],[0,1,0],[[0,17],[4,16.5],[9,14],[13,9],[16,3],[17,0]],20);
  for(const s of S){
    smooth('domes',[s*49.5,132,590],[s,0,0],[[0,15],[4,14.5],[8,12],[11.5,8],[14,3],[15,0]],18);
    rod('dark',[s*57,128,592],[s*57,128,622],3);rod('dark',[s*57,136,592],[s*57,136,622],3);
    rod('dark',[s*4,73,594],[s*4,73,626],3);
  }
  smooth('domes',[0,169,590],[0,-1,0],[[0,12],[3,11.5],[7,9],[10,4],[11,0]],18);
  // Bow guns: dark housing on top at x=640..662, three barrels lying forward to x=720 (top view).
  box('dark',[-14,14],[80,88],[640,662]);
  for(const x of [-9,0,9])rod('dark',[x,85,662],[x,ftop(720)-1.5,720],3);
  // Bow antennas: six rods from the bow face to x=790 (side y 111..134, top +-22).
  for(const [x,y] of [[-18,112],[18,112],[-7,121],[7,121],[-18,132],[18,132]])rod('dark',[x,y,756],[x*1.15,y,790],1.6);

  // Head front faces: a dark recessed strip either side of the forward hull (3q-01, front view).
  // The face runs from +-72 at x=500 to +-51 at x=528; the panel sits .4 px proud of it.
  const headW=z=>72-(z-500)*21/28;
  for(const s of S)poly('dark',[[507,130],[521,130],[521,146],[507,146]].map(([z,y])=>P(s*(headW(z)+.3),y,z)),[s,0,.75]);
  // Lit windows: a row along each upper flank of the forward hull (ortho-01 side, x=598..650 y~97).
  for(let z=598;z<=646;z+=8)flankQuad('lights',flankX(z+1.5,113)+.1,[z,z+3],[112,114],WINDOW);
  // Dark recessed panel lines on the head flank and the forward hull (side view).
  flankQuad('dark',72.1,[470,498],[148,150]);
  for(const s of S)poly('dark',[P(s*(flankX(605,119)+.1),118,605),P(s*(flankX(650,119)+.1),118,650),P(s*(flankX(650,119)+.1),120,650),P(s*(flankX(605,119)+.1),120,605)],[s,0,0]);
  // Markings on the tower flank (side view: plate x=455..510 y 82..92, emblem below it, both above the head).
  const decal=(rect,x,[z0,z1],[y0,y1])=>{for(const s of S){const xs=s*x;
    poly('atlas',[P(xs,y1,z0),P(xs,y1,z1),P(xs,y0,z1),P(xs,y0,z0)],[s,0,0],v=>atlasUV(rect,s>0?(v[2]-Z(z0))/(Z(z1)-Z(z0)):(Z(z1)-v[2])/(Z(z1)-Z(z0)),(v[1]-Y(y1))/(Y(y0)-Y(y1))));}};
  decal(ATLAS_PLATE,24.1,[455,510],[82,92]);
  decal(ATLAS_EMBLEM,24.1,[466,494],[94.5,106.5]);

  // Sockets for drive plumes, bow braking jets and maneuvering banks (ship-effects.js), in root metres.
  const driveSockets=bells.map(([x,y])=>[L(x),Y(y),Z(3)-.2,L(24)]);
  const brakeSockets=S.map(s=>[L(s*14),Y(122),Z(757)+.3,1.1]);
  const maneuverBanks=[];
  for(const s of S)maneuverBanks.push([s*(L(flankX(640,124))+.4),Y(124),Z(640),1.1],[s*(L(98.5)+.4),Y(124),Z(85),1.1]);
  for(const [x,y,z,d] of maneuverBanks)box('dark',[x/K-Math.sign(x)*4,x/K+Math.sign(x)*.5].sort((a,b)=>a-b),[124-d/K*.6,124+d/K*.6],[z/K+380-d/K,z/K+380+d/K]);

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

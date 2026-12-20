import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData.js';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
import {canvasTexture,scratchLayer,blurLayer} from './hull-canvas.js';
import {paintEarthForceEmblem,paintNamePlate} from './earthforce-markings.js';
import {olympusPods,olympusHull,olympusPylons,olympusEngine,olympusCorners,olympusFins,olympusCannon,olympusBoom,
  olympusTower,olympusDome,olympusBarrels,olympusPodTurrets,olympusPodOutward,olympusClaw} from '../../packages/sim/olympus-layout.mjs';

// EarthForce Olympus-class corvette, built from the reference images (2026-12-04). The Olympus had no hull in the game
// before this module. References (private study copies, docs/reviews/evidence/ship-refs/olympus/): the licensed
// Fantastic Plastic kit leads for shape (parts plan detail-02; painted photos front-01, rear-01, top-01, bottom-01,
// detail-01; CGI composites 3q-02 and 3q-03), the fan ortho ortho-01 gives the side profile and length split, the AoG
// miniature mini-01 confirms the layout. No on-screen CGI frame exists. The measurement table and the size reasoning
// (56 m, sized against the Hyperion and the Artemis) are in packages/sim/olympus-layout.mjs, shared with the hit boxes.
//
// Parts, bow to stern: twin bow barrels under a dark machinery face with two prongs; a sloped bow deck with three
// ridge plates (front-01); four pods at the hull's corners, each with a yellow-tipped ogive nose, a turret ring, a
// missile-hatch grid and two round ports on its outer face (detail-02, bottom-01); a narrow forward body joined to
// the pods by pylons, flaring to the wide aft body the pods sink into; a dorsal tower with a mast and a dome on the
// aft deck (top-01, ortho side); a port side cannon standing out square (top-01, front-01, rear-01) and a thin
// starboard boom (detail-01); a ribbed engine block with a hexagonal aft plate and seven nozzles; four corner housings
// with glowing nozzles (3q-02) and eight claw fins sweeping aft and out along the diagonals (rear-01).
// Inferred: the greeble layout, the bow face detail, the side cannon's angled muzzle (left square), the window rows.
// Colour: EarthForce grey. The kit is painted dark gunmetal and the AoG miniature light grey; a mid grey sits between
// darkened to the Nova's grey (~#4a4a4c lit, review round 2), darker mounts and engine, muted yellow pod tips and a yellow-framed emblem box on the forward flank
// (ortho-01, bottom-01, detail-01), blue-white thruster glow (3q-02, 3q-03).
const TILE=7;                                   // plating texture repeat, metres (4 x 8 plates)

const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const cross=(u,w)=>[u[1]*w[2]-u[2]*w[1],u[2]*w[0]-u[0]*w[2],u[0]*w[1]-u[1]*w[0]];
const dot=(u,w)=>u[0]*w[0]+u[1]*w[1]+u[2]*w[2];
const unit=v=>{const l=Math.hypot(...v)||1;return v.map(x=>x/l);};
const lerp=(a,b,t)=>a+(b-a)*t;

const finishes=new WeakMap();
function seeded(seed){return ()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);}
// Weathered plating, painted on a CPU scratch canvas: stacked 128 px plate columns broken at random into plates one to
// three rows (64 px) tall, some columns split in two; tones +-5 %, thin seams, fine mottling blurred once as its own
// layer, the odd darker hatch, and soft wrapped grime (kit photos: an even, lightly weathered grey).
function plating([r0,g0,b0],seed,grime=.1){
  return (ctx,W,H)=>{
    const r=seeded(seed),rgb=(f,a=1)=>'rgba('+[r0,g0,b0].map(c=>Math.round(Math.min(255,c*f))).join(',')+','+a+')';
    const mott=scratchLayer(W,H),m=mott.ctx,marks=[];
    for(let x=0;x<W;x+=128)for(let y=0;y<H;){
      const h=64*Math.min((H-y)/64,1+Math.floor(r()*3)),split=r()<.3;
      for(const [px,pw] of split?[[x,64],[x+64,64]]:[[x,128]]){
        const f=1+(r()-.5)*.1;ctx.fillStyle=rgb(f);ctx.fillRect(px,y,pw,h);
        for(let i=0;i<pw*h/90;i++){const s=1+r()*4;m.fillStyle=rgb(f*(1+(r()-.6)*.16),.35);m.fillRect(px+r()*pw,y+r()*h,s*1.5,s);}
        marks.push([px,y,pw,h,f,r()<.12?[12+r()*(pw-44),14+r()*(pw-40)]:null]);
      }
      y+=h;
    }
    blurLayer(ctx,mott,1.5);
    for(const [px,y,pw,h,f,hatch] of marks){
      if(hatch){ctx.fillStyle=rgb(f*.86,.75);ctx.fillRect(px+hatch[0],y+12,hatch[1],h*.35);}
      ctx.fillStyle=rgb(f*.66);ctx.fillRect(px,y,pw,2);ctx.fillRect(px,y,2,h);
    }
    for(let i=0;i<70;i++){
      const cx=r()*W,cy=r()*H,rad=(22+r()*24)*W/512,sy=.45+r()*.4;
      for(const ox of [-W,0,W])for(const oy of [-H,0,H]){
        const g=ctx.createRadialGradient(cx+ox,cy+oy,0,cx+ox,cy+oy,rad);
        g.addColorStop(0,'rgba(20,20,22,'+grime+')');g.addColorStop(.6,'rgba(20,20,22,'+grime*.55+')');g.addColorStop(1,'rgba(20,20,22,0)');
        ctx.save();ctx.translate(cx+ox,cy+oy);ctx.scale(1,sy);ctx.translate(-cx-ox,-cy-oy);
        ctx.fillStyle=g;ctx.fillRect(cx+ox-rad,cy+oy-rad,2*rad,2*rad);ctx.restore();
      }
    }
  };
}
// Atlas cells (512 x 256 canvas px, alpha-tested decals; canvas top is v=1).
const AW=512,AH=256;
const ATLAS_PLATE=[256,0,256,64],ATLAS_EMBLEM=[0,0,128,128],ATLAS_FACE=[128,0,128,128];
function paintAtlas(ctx){
  ctx.clearRect(0,0,AW,AH);
  // Shared blank plate, its pale outer rim overpainted dark grey so no light outline shows (brief lesson 5).
  paintNamePlate(ctx,ATLAS_PLATE);
  // Toned to the darker hull: a mid-grey field with a dark border, never a pale frame (review round 2).
  {const [px,py,pw,ph]=ATLAS_PLATE;ctx.fillStyle='#5c5d60';ctx.fillRect(px+10,py+8,pw-20,ph-16);
    ctx.fillStyle='#2e2f32';ctx.fillRect(px+28,py+22,pw-56,20);ctx.strokeStyle='#252629';ctx.lineWidth=12;ctx.strokeRect(px+6,py+6,pw-12,ph-12);}
  // Yellow-framed box with the EarthForce emblem on a dark field (ortho-01 side: a yellow box carrying the emblem on
  // the forward flank; bottom-01 and detail-01: a yellow patch there on the kit), muted to the hull's light.
  const [ex,ey,ew,eh]=ATLAS_EMBLEM;
  ctx.fillStyle='#a8902e';ctx.fillRect(ex,ey,ew,eh);ctx.fillStyle='#1c1c1c';ctx.fillRect(ex+6,ey+6,ew-12,eh-12);
  ctx.fillStyle='#38393c';ctx.fillRect(ex+16,ey+16,ew-32,eh-32);
  paintEarthForceEmblem(ctx,[ex+16,ey+16,ew-32,eh-32],38,40);
  // Bow face (front-01, bottom-01: a dark machinery recess between the pods): near-black panel, grey frames, slots.
  const [fx,fy,fw,fh]=ATLAS_FACE;
  ctx.fillStyle='#34353a';ctx.fillRect(fx,fy,fw,fh);
  ctx.fillStyle='#1e1f22';for(const [u,v,w,h] of [[.06,.1,.4,.34],[.54,.1,.4,.34],[.06,.54,.25,.36],[.37,.54,.26,.36],[.69,.54,.25,.36]])ctx.fillRect(fx+u*fw,fy+v*fh,w*fw,h*fh);
  ctx.fillStyle='#4a4b50';for(const u of [.12,.2,.28,.36,.6,.68,.76,.84])ctx.fillRect(fx+u*fw,fy+.14*fh,.035*fw,.26*fh);
}
function olympusFinishes(scene){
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
    plating:mat('Olympus grey plating',{tex:canvasTexture(scene,'Olympus grey panels',512,512,plating([64,64,67],73,.08),true),spec:.12,power:26}),
    // Mounts, housings, engine block, turrets and greebles: a step darker so the parts read (kit photos).
    mounts:mat('Olympus mounts',{tex:canvasTexture(scene,'Olympus mount panels',256,256,plating([46,46,49],29,.05),true),spec:.1,power:18}),
    barrels:mat('Olympus gun barrels',{color:'#25262a',spec:.15,power:30}),
    dark:mat('Olympus dark structure',{color:'#1d1e21',spec:.05}),
    // Pod nose tips: muted ochre (front-01, bottom-01, 3q-03 show yellow tips).
    tips:mat('Olympus pod tips',{color:'#8a7637',spec:.12,power:20}),
    nozzle:mat('Olympus nozzles',{color:'#202329',spec:.12,power:20}),
    // Left: blue-white thruster glow (3q-02, 3q-03); right: pale window light.
    lights:mat('Olympus lights',{tex:canvasTexture(scene,'Olympus glow and windows',128,64,(ctx)=>{
      const g=ctx.createRadialGradient(32,32,1,32,32,32);
      g.addColorStop(0,'#f2f7ff');g.addColorStop(.45,'#c4d6f6');g.addColorStop(.8,'#86a0d4');g.addColorStop(1,'#4e6396');
      ctx.fillStyle=g;ctx.fillRect(0,0,64,64);ctx.fillStyle='#e6e2d6';ctx.fillRect(64,0,64,64);
    },false),emissive:true}),
    atlas:mat('Olympus markings',{tex:canvasTexture(scene,'Olympus markings',AW,AH,paintAtlas,false),alpha:true}),
  };
  finishes.set(scene,materials);return materials;
}
const atlasUV=([rx,ry,rw,rh],s,t)=>[(rx+s*rw)/AW,1-(ry+(1-t)*rh)/AH];
const GLOW=(c,u,w,R)=>v=>{const d=sub(v,c);return [(1+dot(d,u)/R*.96)/4,.5+dot(d,w)/R*.48];};
const PALE=()=>[.75,.5];

// The model is authored in game metres (56 m from the pod noses to the fin tips), bow toward +Z.
export function createOlympus(scene,name){
  const F=olympusFinishes(scene);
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
        poly(mat,q,[o[0],o[1],0]);
      }
    }
    if(capStart)poly(capStart,rings[0],sub(centre(rings[0]),centre(rings[1])));
    if(capEnd)poly(capEnd,rings.at(-1),sub(centre(rings.at(-1)),centre(rings.at(-2))));
  }
  // Chamfered rectangle section at z: half-width w, y from bot to top, corner chamfer c.
  const oct=(z,w,bot,top,c)=>[[w-c,top],[w,top-c],[w,bot+c],[w-c,bot],[-w+c,bot],[-w,bot+c],[-w,top-c],[-w+c,top]].map(([x,y])=>[x,y,z]);
  // Box with chamfered edges, centre c, size [w,h,l], chamfer e.
  function cbox(mat,[x,y,z],[w,h,l],e=.3){
    const s=(dz,i)=>oct(z+dz,w/2-i,y-h/2+i,y+h/2-i,Math.max(.03,e-i)).map(([px,py,pz])=>[px+x,py,pz]);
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
  // Prism: a flat convex outline (3D points) extruded +-t/2 along the unit normal n, with side walls.
  function prism(mat,pts,n,t){
    const A=pts.map(p=>p.map((v,i)=>v+n[i]*t/2)),B=pts.map(p=>p.map((v,i)=>v-n[i]*t/2)),N=pts.length;
    poly(mat,A,n);poly(mat,B,n.map(x=>-x));
    const c=pts.reduce((s,v)=>s.map((x,j)=>x+v[j]/N),[0,0,0]);
    for(let i=0;i<N;i++){const j=(i+1)%N,mid=pts[i].map((v,k)=>(v+pts[j][k])/2);poly(mat,[A[i],A[j],B[j],B[i]],sub(mid,c));}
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
    return {u,w};
  }
  // Constant panel scale on a cylinder of radius r and length len.
  const tube=(r,len)=>(t,s)=>[s*2*Math.PI*r/TILE,t*len/TILE];
  const disc=(mat,c,r,sides,out,uvf)=>{const f=unit(out),ref=Math.abs(f[1])<.9?[0,1,0]:[1,0,0],u=unit(cross(f,ref)),w=cross(f,u);
    poly(mat,Array.from({length:sides},(_,k)=>{const th=k*2*Math.PI/sides;return c.map((v,n)=>v+(u[n]*Math.cos(th)+w[n]*Math.sin(th))*r);}),f,uvf&&uvf(c,u,w,r));};
  const rod=(mat,a,b,r,sides=8)=>{const d=sub(b,a),l=Math.hypot(...d);revolve(mat,a,d,[[0,r],[l,r]],sides);};
  const S=[-1,1];
  const H=olympusHull,P=olympusPods,E=olympusEngine,C=olympusCorners,FN=olympusFins;
  // Hull half-width, bottom and top at z (linear between the measured sections).
  const hullAt=z=>{for(let i=1;i<H.length;i++)if(z>=H[i][0]){const t=(z-H[i][0])/(H[i-1][0]-H[i][0]);
    return [1,2,3].map(k=>lerp(H[i][k],H[i-1][k],t));}return H.at(-1).slice(1);};

  // Hull: chamfered sections from the bow face to the aft face (the aft face is mostly under the engine block).
  loft('plating',H.map(([z,w,b,t])=>oct(z,w,b,t,z>20?.7:1.1)),{capStart:'plating',capEnd:'mounts'});
  // Bow face (front-01): dark machinery panel, two prongs at its upper corners, the barrel housing low in the middle.
  {const [z,w,b,t]=H[0],fz=z+.02;
    poly('atlas',[[w-.9,t-.5,fz],[-w+.9,t-.5,fz],[-w+.9,b+.5,fz],[w-.9,b+.5,fz]],[0,0,1],v=>atlasUV(ATLAS_FACE,(w-.9-v[0])/(2*w-1.8),(v[1]-b-.5)/(t-b-1)));
    for(const s of S)box('mounts',s>0?[2,2.8]:[-2.8,-2],[-.1,1.1],[z-1.5,z+2.2]);
    const G=olympusBarrels;
    box('mounts',[-2.3,2.3],[G.y-.9,G.y+.9],[G.root,G.housing]);
    for(const x of G.xs){
      revolve('barrels',[x,G.y,G.housing],[0,0,1],[[0,G.r*1.8],[.8,G.r*1.8],[.9,G.r],[G.muzzle-G.housing-1.1,G.r],[G.muzzle-G.housing-1,G.r*1.35],[G.muzzle-G.housing,G.r*1.35],[G.muzzle-G.housing+.02,.01]],10);
    }
  }
  // Three ridge plates on the sloped bow deck (front-01), following the deck from the bow face back to the flat deck.
  for(const xc of [-1.85,0,1.85]){
    const ring=z=>{const [,,,t]=hullAt(z);return [[xc+.7,t+.4,z],[xc+.7,t-.1,z],[xc-.7,t-.1,z],[xc-.7,t+.4,z]];};
    loft('mounts',[ring(24.2),ring(H[1][0]),ring(7)],{capStart:'mounts',capEnd:'mounts'});
  }
  // Pylons from the narrow forward body out to the pods (front-01, bottom-01).
  for(const z of olympusPylons){const [w]=hullAt(z);
    for(const x of P.xs)for(const y of P.ys)cbox('mounts',[Math.sign(x)*(w+Math.abs(x))/2-Math.sign(x)*.4,y*.8,z],[Math.abs(x)-w+.8,2,2.4],.25);}

  // Pods: ogive nose with a yellow tip, a long body, a short tail taper and nipple (detail-02).
  for(const x of P.xs)for(const y of P.ys){
    const len=P.nose-P.end,b=P.body-P.end,tl=P.tail-P.end;
    revolve('plating',[x,y,P.end],[0,0,1],[[0,.01],[.02,.4],[.6,.5],[.7,1],[tl,P.r],[b,P.r],[b+1.4,P.r*.9],[b+2.5,P.r*.72],[b+3.3,P.r*.5],[len-.45,P.r*.3]],20,{uvf:tube(P.r,len)});
    revolve('tips',[x,y,P.nose-.45],[0,0,1],[[0,P.r*.3],[.25,P.r*.2],[.45,.01]],16);
    // Turret ring band and two thin bands near the tail.
    for(const [z0,w0] of [[19.2,1.6],[-1.2,.35],[-3.2,.35]])revolve('mounts',[x,y,z0],[0,0,1],[[0,P.r+.08],[w0,P.r+.08]],20);
    // Outer-face details: the missile-hatch grid and two round ports (detail-02), flat on the pod's tangent plane.
    const [ox,oy]=olympusPodOutward(x,y),o=unit([ox,oy,0]),t=[-o[1],o[0],0],at=(d,lat,z)=>[x+o[0]*d+t[0]*lat,y+o[1]*d+t[1]*lat,z];
    for(let k=0;k<6;k++)for(const lat of [-.45,.45]){const z=9+k*1.2,d=P.r-.03;
      poly('dark',[at(d,lat-.3,z),at(d,lat+.3,z),at(d,lat+.3,z+.8),at(d,lat-.3,z+.8)],o);}
    for(const z of [3.5,.9]){revolve('mounts',at(P.r-.2,0,z),o,[[0,.6],[.32,.6],[.33,.01]],12);disc('dark',at(P.r+.135,0,z),.38,12,o);}
  }
  // Pod turrets on the turret rings: a round base with a twin gun lying forward.
  for(const {at} of olympusPodTurrets){
    const o=unit([at[0]-Math.sign(at[0])*Math.abs(P.xs[0]),at[1]-Math.sign(at[1])*Math.abs(P.ys[0]),0]);
    const base=at.map((v,i)=>v-o[i]*.65);
    revolve('mounts',base,o,[[0,.95],[.75,.95],[1,.6],[1.05,.01]],14);
    const mid=base.map((v,i)=>v+o[i]*.55),t=[-o[1],o[0],0];
    for(const s of S){const a=mid.map((v,i)=>v+t[i]*s*.3);rod('barrels',[a[0],a[1],a[2]+.5],[a[0],a[1],a[2]+2.6],.12,6);}
  }

  // Dorsal tower with a cap, mast and crossbar (ortho side x=128..140, mini-01), and a gun on the cap's front.
  {const T=olympusTower,deck=H[3][3];
    cbox('plating',[0,(deck+T.top)/2-.1,T.z],[2*T.half,T.top-deck+.2,T.length],.4);
    cbox('mounts',[0,(T.top+T.capTop)/2-.05,T.z-.4],[2.8,T.capTop-T.top+.1,3.2],.3);
    rod('dark',[0,T.capTop-.1,T.z-1.4],[0,T.mastTop,T.z-1.4],.16,6);
    rod('dark',[-1.1,T.mastTop-.8,T.z-1.4],[1.1,T.mastTop-.8,T.z-1.4],.09,6);
    revolve('mounts',[0,T.capTop-.05,T.z+.6],[0,1,0],[[0,.7],[.35,.7],[.5,.45],[.52,.01]],12);
    for(const s of S)rod('barrels',[s*.22,T.capTop+.2,T.z+.6],[s*.22,T.capTop+.2,T.z+2.8],.09,6);
    // Pale windows round the tower's upper flanks.
    for(const s of S)for(let k=0;k<3;k++){const z=T.z+1.6-k*1.1,x=s*(T.half+.02);poly('lights',[[x,T.top-.4,z],[x,T.top-.4,z+.45],[x,T.top-.7,z+.45],[x,T.top-.7,z]],[s,0,0],PALE);}
  }
  // Dome on the aft deck (top-01, detail-02).
  {const D=olympusDome;revolve('mounts',[0,H[3][3]-.05,D.z],[0,1,0],[[0,D.r],[.5,D.r*.97],[1,D.r*.8],[1.4,D.r*.55],[D.h,.01]],18);}

  // Port side cannon, standing out square from the aft body (front-01, 3q-02, rear-01): a slim root between the pods,
  // a barrel about a pod's radius thick, a collar, and a sleeve whose muzzle is cut at 35 degrees (aft side short, the bore facing aft and out: rear-01).
  {const K=olympusCannon,a=[K.root,K.y,K.z],tc=Math.tan(K.cut*Math.PI/180),R=K.r,short=K.root-K.end-R*tc,sides=20;
    revolve('mounts',a,[-1,0,0],[[0,1.6],[1.4,1.6],[1.5,R*.9],[K.root-K.collar,R*.9],[K.root-K.collar+.05,R*1.08],[K.root-K.collar+1.1,R*1.08],[K.root-K.collar+1.2,R],[short,R]],sides,{uvf:tube(R,K.root-K.end)});
    // Angled band from the short side's ring to the cut, then the dark bore face on the cut.
    const ring=k=>{const th=k*2*Math.PI/sides,y=K.y+R*Math.cos(th),z=K.z+R*Math.sin(th);return [[K.root-short,y,z],[K.end-(z-K.z)*tc,y,z]];};
    for(let k=0;k<sides;k++){const [a0,b0]=ring(k),[a1,b1]=ring(k+1);
      poly('mounts',[a0,a1,b1,b0],[0,(a0[1]+a1[1])/2-K.y,(a0[2]+a1[2])/2-K.z]);}
    poly('mounts',Array.from({length:sides},(_,k)=>ring(k)[1]),[-1,0,-tc]);
    const nOut=unit([-1,0,-tc]),c=[K.end,K.y,K.z];
    poly('dark',Array.from({length:sides},(_,k)=>{const p=ring(k)[1];return p.map((v,n)=>c[n]+(v-c[n])*.7+nOut[n]*.03);}),nOut);
    // Housing block where the cannon meets the hull.
    box('mounts',[K.root-2.2,K.root],[-1.8,1.8],[K.z-2.4,K.z+2.4]);}
  // Starboard boom: thin rod with two collars and an end block (detail-01, ortho top).
  {const B=olympusBoom;rod('mounts',[B.root,B.y,B.z],[B.end-.6,B.y,B.z],B.r,8);
    for(const x of [10,12.8])rod('mounts',[x,B.y,B.z],[x+.5,B.y,B.z],B.r*1.8,10);
    cbox('mounts',[B.end-.6,B.y,B.z],[1.2,1,1],.15);
    box('mounts',[B.root-.4,B.root+1.4],[-1.2,1.2],[B.z-1.6,B.z+1.6]);}

  // Engine block: ribbed core (detail-02) and the hex plate on its aft face with seven dark nozzles (rear-01).
  {const yc=(E.bottom+E.top)/2;
    cbox('mounts',[0,yc,(E.fore+E.aft)/2],[2*E.half,E.top-E.bottom,E.fore-E.aft],.5);
    for(const s of S)for(let k=0;k<5;k++){const y=E.bottom+1+k*1.5;box('dark',s>0?[E.half,E.half+.6]:[-E.half-.6,-E.half],[y,y+.3],[E.aft+.3,E.fore-1.5]);}
    for(const yy of [E.top,E.bottom])for(let k=0;k<4;k++){const x=-3+k*2,o=Math.sign(yy-yc);box('dark',[x-.15,x+.15],o>0?[yy,yy+.6]:[yy-.6,yy],[E.aft+.3,E.fore-1.5]);}
    const hex=z=>Array.from({length:6},(_,k)=>{const a=k*Math.PI/3;return [E.hexR*Math.cos(a),yc+E.hexR*Math.sin(a),z];});
    loft('mounts',[hex(E.aft+.05),hex(E.hexAft+.15),hex(E.hexAft+.15).map(([x,y,z])=>[x*.93,yc+(y-yc)*.93,E.hexAft])],{capEnd:'mounts'});
    const nozzles=[[0,yc],...Array.from({length:6},(_,k)=>{const a=Math.PI/6+k*Math.PI/3;return [E.ring*Math.cos(a),yc+E.ring*Math.sin(a)];})];
    for(const [x,y] of nozzles){
      revolve('nozzle',[x,y,E.hexAft+.01],[0,0,-1],[[0,E.nozzleR+.22],[.4,E.nozzleR+.22],[.41,E.nozzleR]],14);
      revolve('dark',[x,y,E.hexAft-.4],[0,0,1],[[0,E.nozzleR],[.37,E.nozzleR*.9]],14,{inward:true});
      disc('dark',[x,y,E.hexAft-.04],E.nozzleR*.9,14,[0,0,-1]);
    }
  }
  // Corner housings with glowing thrusters (3q-02) and two claw fins each (rear-01).
  const driveSockets=[];
  for(const sx of S)for(const sy of S){
    const x=sx*C.x,y=sy*C.y,h=C.size;
    cbox('plating',[x,y,(C.fore+C.aft)/2],[h,h,C.fore-C.aft],.45);
    // Nozzle collar out of the housing's aft face, its dark socket and the glow just behind the face.
    const cl=C.aft-C.nozzleAft;
    revolve('mounts',[x,y,C.aft+.02],[0,0,-1],[[0,C.glowR+.4],[cl,C.glowR+.4],[cl+.02,C.glowR+.15]],18);
    revolve('nozzle',[x,y,C.nozzleAft-.02],[0,0,1],[[0,C.glowR+.15],[cl-.08,C.glowR]],18,{inward:true});
    {const n=[0,0,-1],ref=[0,1,0],u=unit(cross(n,ref)),w=cross(n,u),c=[x,y,C.aft-.12];
      poly('lights',Array.from({length:18},(_,k)=>{const th=k*2*Math.PI/18;return c.map((v,i)=>v+(u[i]*Math.cos(th)+w[i]*Math.sin(th))*C.glowR);}),n,GLOW(c,u,w,C.glowR));}
    driveSockets.push([x,y,C.nozzleAft-.2,C.glowR]);
    // Claw fins (rear-01, 3q-02): one out sideways and one up or down, each a root plate rooted in the housing clear of
    // the nozzle collar and three tapered prongs fanned 10 degrees apart.
    for(const [d,n,reach] of [[[sx,0,0],[0,1,0],FN.lateral],[[0,sy,0],[1,0,0],FN.vertical]]){
      const P2=([u,z])=>[x+d[0]*u,y+d[1]*u,z],claw=olympusClaw(reach);
      prism('dark',claw.root.map(P2),n,FN.thick*1.1);
      for(const pr of claw.prongs)prism('dark',pr.map(P2),n,FN.thick);
    }
  }

  // Greebles: seeded blocks on the aft deck (clear of the tower and dome), the underside and the aft flanks between
  // the pods (kit photos: dense raised panels and boxes).
  {const r=seeded(4411),deck=H[3][3],bot=H[3][2],T=olympusTower,D=olympusDome;
    for(let z=-13;z<1;){const l=1+r()*2.6,zz=Math.min(z+l,1);
      for(const s of S){
        const x0=2.3+r()*2.4,w=Math.min(.8+r()*1.2,6.2-x0);
        if(!(Math.abs(z-D.z)<D.r+.6&&x0<D.r+.2))box(r()<.35?'dark':'mounts',s>0?[x0,x0+w]:[-x0-w,-x0],[deck,deck+.3+r()*.8],[z,zz]);
        const xb=.8+r()*3.6,wb=.8+r()*1.2;box(r()<.3?'dark':'mounts',s>0?[xb,xb+wb]:[-xb-wb,-xb],[bot-.3-r()*.6,bot],[z,zz]);
        if(r()<.7&&Math.abs((z+zz)/2-olympusCannon.z)>3&&(zz<-12.9||z>-7.9)){const y=-1.6+r()*2.2;box('mounts',s>0?[H[3][1],H[3][1]+.3+r()*.4]:[-H[3][1]-.3-r()*.4,-H[3][1]],[y,y+.4+r()*.8],[z,zz]);}
      }
      if(r()<.5&&Math.abs((z+zz)/2-T.z)>T.length/2+.5&&Math.abs((z+zz)/2-D.z)>D.r+.5){const w=1+r()*1.6;box('mounts',[-w/2,w/2],[deck,deck+.3+r()*.5],[z,zz]);}
      z=zz+.3+r()*1.1;}
    // Forward underside between the lower pods.
    for(let z=6;z<16;){const l=1+r()*2,zz=Math.min(z+l,16.5);
      for(const s of S){const xb=.4+r()*1.6;box(r()<.3?'dark':'mounts',s>0?[xb,xb+.9]:[-xb-.9,-xb],[H[2][2]-.3-r()*.5,H[2][2]],[z,zz]);}
      z=zz+.4+r()*1.2;}
  }
  // Markings: the yellow-framed emblem box on the forward flank (ortho-01 side x=170..195) and a blank name plate on
  // the aft flank; pale windows in short rows on the forward flank.
  for(const s of S){
    const xf=s*(H[2][1]+.03),u=z=>s>0?(z-9)/4.5:(13.5-z)/4.5;
    poly('atlas',[[xf,1.6,9],[xf,1.6,13.5],[xf,-1.6,13.5],[xf,-1.6,9]],[s,0,0],v=>atlasUV(ATLAS_EMBLEM,u(v[2]),(v[1]+1.6)/3.2));
    const xa=s*(H[3][1]+.03),ua=z=>s>0?(z+12.6)/4.4:(-8.2-z)/4.4;
    poly('atlas',[[xa,.55,-12.6],[xa,.55,-8.2],[xa,-.55,-8.2],[xa,-.55,-12.6]],[s,0,0],v=>atlasUV(ATLAS_PLATE,ua(v[2]),(v[1]+.55)/1.1));
    for(const z0 of [6.2,14.4])for(let k=0;k<4;k++){const z=z0+k*.6;poly('lights',[[xf,.55,z],[xf,.55,z+.3],[xf,.3,z+.3],[xf,.3,z]],[s,0,0],PALE);}
  }

  // Sockets for drive plumes, bow braking jets and maneuvering banks (ship-effects.js), in root metres.
  const brakeSockets=S.map(s=>[s*2.4,.4,H[0][0]+.2,.7]);
  const maneuverBanks=[];
  for(const s of S)maneuverBanks.push([s*(H[2][1]+.2),-2.6,18,.8],[s*(H[3][1]+.2),-3.2,-11,.8]);
  for(const [x,y,z] of maneuverBanks)box('dark',x>0?[x-.6,x+.05]:[x-.05,x+.6],[y-.5,y+.5],[z-.8,z+.8]);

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

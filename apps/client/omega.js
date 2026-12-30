import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData.js';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
import {canvasTexture} from './hull-canvas.js';
import {paintEarthForceEmblem,paintNamePlate} from './earthforce-markings.js';

// EarthForce Omega-class destroyer, rebuilt from the canon PTEN/Warner CGI orthographic renders (2026-12-04).
// References (private study copies, docs/reviews/evidence/ship-refs/omega/): side = omega-side-01.jpg (800x270),
// top = omega-top-01.jpg, rear = omega-rear-01.jpg, front = omega-front-01.jpg, close detail = omega-detail-01/02.jpg,
// beauty = omega-3q-01.jpg / omega-3q-02.jpg. Silhouette runs were measured per pixel column/row (non-white pixels).
// Every dimension below is in side-view pixels (px) and converted with K, so each feature traces to a reference.
//
//  feature                     reference        measured (px)                         ratio of hull length (705 px)
//  hull length                 side             stern spike tip x=5 .. bow face x=700  1.000 (= 264 m game length)
//  forward booms               side, top        bow face .. x=775 (thin antennas)       +0.106 beyond the hull
//  stern spike                 side             x=5..120, half-height 5                 0.163 long
//  engines (4, 2x2 square)     side, top, rear  x=25..120, centres +-21/+-21, bell r=15.5 0.135 long; bell dia 0.044
//  aft engine block            side, top        x=120..235, max 100 x 100 at x=125..140 0.163 long; 0.142 square
//                                               tapers top/bottom to the spine by x=195, sides by x=235
//  spine                       side, top        53 tall (y 106..159) x 61 wide          0.075 tall, 0.087 wide
//  turret pairs on spine       side, top        x=253, 306, 563 (top/bottom); x=240 (sides)
//  red-lit window rows         side, detail-01  three 6x2 groups at x=220, 287, 545      windows 0.0054 square
//  drum collars                side, top        x=360..379 and 501..520, diameter 71     0.101 diameter
//  rotating drum               side, top, rear  x=379..501 (122 long), 205 tall, 76 wide 0.173 long, 0.291 tall, 0.108 wide
//    cross-section (rear view, scaled 3.37 rear px per side px): main body +-38 wide to 46 up, shoulder +-35.5 to 61,
//    waist +-14.5 at 63..68, ear band +-31 at 73..79, neck +-14.5 at 89..97, ridge +-6 at 102.5 (symmetric below)
//  drum crest teeth            side             12 teeth, 6 px wide at a 10 px pitch along both edges
//  bow block                   side, top        x=600..681, top y=88 from x=630, keel y=217 at x=645..667,
//                                               61 wide (same as the spine); chin to x=697 between y=145..195;
//                                               below y=192 only the two flank plates reach the keel (3q-02, front)
//  bow front                   front, 3q        3 spheres r=6.5 at y=151, 2 capsule tanks y=157..185
//  cheek twin gun              side, top, 3q    x=662..697, sticks out to +-39.5 wide
//  masts                       side             up: x=643.5 to y=38, x=658.5 to y=48; down: x=652 to y=240, x=658 to y=256
//  lateral antenna             top, front       x=608, spans +-50 at y=131
//  "A" and name plate          side, 3q         A at x=647..667 y=183..208; plate x=610..662 y=109..118
// Colour from the CGI: dark gunmetal panelled plating, red-lit window rows, blue-purple drive bells with a red band.
const K=264/705;                               // metres per side-view pixel (hull length 705 px = 264 m)
const SPINE_Y=132.5;                           // spine centre line in the side view
const Z=px=>(px-357.5)*K, Y=py=>(SPINE_Y-py)*K, L=px=>px*K;
const TILE=12;                                 // plating texture repeat, metres (4 x 8 panels of 1.5 x 3 m)

const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const cross=(u,w)=>[u[1]*w[2]-u[2]*w[1],u[2]*w[0]-u[0]*w[2],u[0]*w[1]-u[1]*w[0]];
const dot=(u,w)=>u[0]*w[0]+u[1]*w[1]+u[2]*w[2];
const unit=v=>{const l=Math.hypot(...v)||1;return v.map(x=>x/l);};

// Textures and materials are shared by every Omega in a scene.
const finishes=new WeakMap();
function seeded(seed){return ()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);}
// Dense rectangular greebling like the CGI hull: grey panels of varied tone with dark seams.
function panels(ctx,x0,y0,w,h,seed,base=72,spread=38){
  const r=seeded(seed);
  ctx.fillStyle='rgb(40,42,45)';ctx.fillRect(x0,y0,w,h);
  for(let i=0;i<w*h/90;i++){
    const pw=4+r()*r()*60,ph=3+r()*r()*28,x=x0+r()*w,y=y0+r()*h,t=base+r()*spread-spread/2;
    ctx.fillStyle='rgb('+t+','+t+','+(t+3)+')';ctx.fillRect(x,y,pw,ph);
    if(r()<.25){ctx.fillStyle='rgba(20,21,24,.7)';ctx.fillRect(x,y+ph-1,pw,1);}
  }
}
// Hull plating: a grid of 1.5 x 3 m plates (64 x 128 px) with stepped tones, dark seams and the odd inset or
// hatch, like the bow plate in omega-3q-01. Round 8 (side-01, front-01): mottled grey plates in stacked columns,
// no brick offset. Each 128 px column breaks at random into plates of 1-3 rows (64 px), some columns split in two;
// tones vary +-8 % and the 1-2 px seams are about 40 % darker than the plate, never black.
function platePanels(ctx,W,H){
  const r=seeded(71),tone=()=>Math.round(68*(1+(r()-.5)*.16)),grey=(t,a=1)=>'rgba('+t+','+t+','+(t+3)+','+a+')';
  for(let x=0;x<W;x+=128){
    for(let y=0;y<H;){
      const h=64*Math.min((H-y)/64,1+Math.floor(r()*3)),split=r()<.3;
      for(const [px,pw] of split?[[x,64],[x+64,64]]:[[x,128]]){
        const t=tone();ctx.fillStyle=grey(t);ctx.fillRect(px,y,pw,h);
        // Mottling: soft blotches a few tone steps either side of the plate.
        for(let i=0;i<pw*h/160;i++){const d=Math.round((r()-.5)*14),s=3+r()*9;
          ctx.fillStyle=grey(Math.max(0,t+d),.55);ctx.fillRect(px+r()*pw,y+r()*h,s*1.6,s);}
        const k=r();
        if(k<.16){ctx.fillStyle='rgba(0,0,0,.14)';ctx.fillRect(px+10+r()*(pw-40),y+10,20+r()*(pw-40),h*.4);}
        else if(k<.24){ctx.fillStyle='rgba(0,0,0,.2)';for(let i=0;i<4;i++)ctx.fillRect(px+12+i*(pw-24)/4,y+14,4,h-28);}
        ctx.fillStyle=grey(Math.round(t*.6));ctx.fillRect(px,y,pw,2);ctx.fillRect(px,y,2,h);
      }
      y+=h;
    }
  }
}
// Material study only: use the same painted atlas and mesh UVs as the regular Omega.
function hybridPaint(painter,seed){return function*(ctx,w,h){
  const steps=painter(ctx,w,h);
  if(steps)yield* steps;
  yield;
  ctx.fillStyle='rgba(6,5,9,.48)';ctx.fillRect(0,0,w,h);
  const r=seeded(seed);
  for(let i=0;i<w*h/1150;i++){
    const x=r()*w,y=r()*h,rx=12+r()*25,ry=7+r()*19;
    ctx.beginPath();ctx.ellipse(x,y,rx,ry,r()*Math.PI,0,Math.PI*2);
    ctx.fillStyle=r()<.56?'rgba(5,4,7,.42)':'rgba(117,105,119,.24)';ctx.fill();
  }
};}
function omegaFinishes(scene,hybrid=false){
  let cached=finishes.get(scene);if(cached?.[Number(hybrid)])return cached[Number(hybrid)];
  const mat=(label,tex,{spec=.12,emissive,alpha}={})=>{
    const m=new StandardMaterial(label,scene);
    m.diffuseTexture=tex;m.specularColor=new Color3(spec,spec,spec);m.specularPower=24;
    if(emissive){m.emissiveTexture=tex;m.diffuseColor=Color3.Black();m.disableLighting=true;}
    if(alpha)tex.hasAlpha=true;
    return m;
  };
  const plating=mat('Omega gunmetal plating',canvasTexture(scene,'Omega plating panels',512,512,hybrid?hybridPaint(platePanels,991):platePanels,true));
  // Drum atlas: side bands (top 3/4, painted from omega-detail-01), window slots seen from above, end caps.
  const drum=mat('Omega drum plating',canvasTexture(scene,'Omega drum bands',1024,1024,hybrid?hybridPaint(paintDrum,992):paintDrum,false));
  // Atlas: drive bell bands, the "A", the name plate and the EarthForce emblem (alpha-tested decals).
  const atlas=mat('Omega drives and markings',canvasTexture(scene,'Omega drives and markings',512,512,paintAtlas,false),{alpha:true});
  // Left half: a lit red dome (about #D01818) with a lighter centre (omega-3q-01, detail-01); right half: warm
  // white window strip.
  const lights=mat('Omega lit windows',canvasTexture(scene,'Omega window lights',64,64,(ctx)=>{
    ctx.fillStyle='#bc1414';ctx.fillRect(0,0,32,64);
    const g=ctx.createRadialGradient(15,30,1,16,32,24);
    g.addColorStop(0,'#ffa298');g.addColorStop(.3,'#f03030');g.addColorStop(.6,'#d01818');g.addColorStop(1,'#bc1414');
    ctx.fillStyle=g;ctx.fillRect(0,0,32,64);
    ctx.fillStyle='#d8d2bc';ctx.fillRect(32,0,32,64);
  },false),{emissive:true});
  const dark=new StandardMaterial('Omega recess black',scene);
  dark.diffuseColor=Color3.FromHexString('#2a2c30');dark.specularColor=new Color3(.1,.1,.1);
  // Bow tanks: smooth mid-grey metal, about 80 % of the plating's brightness, broad soft highlight (3q-01).
  const tanks=new StandardMaterial('Omega tank gunmetal',scene);
  tanks.diffuseColor=new Color3(.215,.22,.23);tanks.specularColor=new Color3(.2,.2,.2);tanks.specularPower=8;
  if(hybrid){dark.diffuseColor=Color3.FromHexString('#261015');tanks.diffuseColor=Color3.FromHexString('#252126');}
  const materials={plating,drum,atlas,lights,dark,tanks};
  if(!cached){cached=[];finishes.set(scene,cached);}cached[Number(hybrid)]=materials;return materials;
}
// Drum atlas regions in canvas pixels (canvas top is v=1).
const DRUM_SIDE=[0,0,1024,768],DRUM_TOP=[0,768,1024,80],SWATCH=[0,848,1024,16],DRUM_CAP=[0,864,1024,160];
// Vent patch in drum-side fractions [u0,v0,u1,v1]: 22 px of the 122 px drum, across the three centre bands.
const VENT=[.41,.345,.59,.655];
function* paintDrum(ctx){
  const [,,W,H]=DRUM_SIDE;
  panels(ctx,0,0,W,H,23,86,30);
  yield;
  const band=(f0,f1,fill)=>{for(const [a,b] of [[f0,f1],[1-f1,1-f0]]){ctx.fillStyle=fill;ctx.fillRect(0,a*H,W,(b-a)*H);}};
  const lattice=(f0,f1,color)=>{
    for(const [a,b] of [[f0,f1],[1-f1,1-f0]]){
      ctx.fillStyle='#68696c';ctx.fillRect(0,a*H,W,(b-a)*H);
      ctx.strokeStyle=color;ctx.lineWidth=3;
      for(let x=-40;x<W+40;x+=26){ctx.beginPath();ctx.moveTo(x,a*H);ctx.lineTo(x+22,b*H);ctx.moveTo(x+22,a*H);ctx.lineTo(x,b*H);ctx.stroke();}
      ctx.fillStyle='#2b2c2f';ctx.fillRect(0,a*H,W,2);ctx.fillRect(0,b*H-2,W,2);
    }
  };
  // Bands from the top edge of omega-detail-01 (fractions of the drum height), mirrored about the spine.
  // Under the teeth: a grey truss lattice, a black gap, then the framed brown truss bay (omega-detail-01).
  band(0,.04,'#6c6d70');
  for(let x=8;x<W;x+=1024/12){ctx.fillStyle='#3a3c40';ctx.fillRect(x+44,0,30,.035*H);ctx.fillRect(x+44,H-.035*H,30,.035*H);}
  lattice(.04,.09,'#4a4b4e');
  band(.09,.11,'#141517');
  band(.11,.16,'#58595c');band(.128,.142,'#808184');
  for(const [a,b] of [[.16,.27],[.73,.84]]){
    ctx.fillStyle='#727376';ctx.fillRect(.1*W,a*H,.82*W,(b-a)*H);
    ctx.fillStyle='#5a3d2c';ctx.fillRect(.13*W,a*H+10,.76*W,(b-a)*H-20);
    ctx.strokeStyle='#a07858';ctx.lineWidth=5;
    for(let x=.13*W;x<.89*W-1;x+=.76*W/9){
      ctx.beginPath();ctx.moveTo(x,a*H+10);ctx.lineTo(x+.76*W/9,b*H-10);ctx.moveTo(x+.76*W/9,a*H+10);ctx.lineTo(x,b*H-10);ctx.stroke();
    }
    ctx.fillStyle='#45464a';for(const x of [.03,.94])ctx.fillRect(x*W,a*H+12,.03*W,(b-a)*H-24);
  }
  lattice(.27,.32,'#4f4f52');
  band(.32,.345,'#1f2023');
  for(const [a,b] of [[.345,.44],[.56,.655]])for(const [u0,u1] of [[.04,.25],[.27,.47],[.53,.73],[.75,.96]]){
    ctx.fillStyle='#7a7b7e';ctx.fillRect(u0*W,a*H,(u1-u0)*W,(b-a)*H);
    ctx.fillStyle='#4a4b4e';ctx.fillRect(u0*W+8,(a+b)/2*H-3,(u1-u0)*W-16,6);
    for(let i=0;i<6;i++){ctx.fillStyle='#5b5c5f';ctx.fillRect(u0*W+10+i*((u1-u0)*W-20)/6,a*H+6,8,(b-a)*H*.3);}
  }
  band(.44,.46,'#1c1d20');
  ctx.fillStyle='#2a1f1a';ctx.fillRect(.06*W,.46*H,.32*W,.08*H);ctx.fillRect(.62*W,.46*H,.32*W,.08*H);
  ctx.strokeStyle='#6e4c38';ctx.lineWidth=4;
  for(const x0 of [.06,.62]){ctx.beginPath();ctx.moveTo(x0*W+20,.5*H);ctx.lineTo(x0*W+.32*W-20,.5*H);ctx.stroke();
    ctx.strokeRect(x0*W+.1*W,.475*H,.12*W,.05*H);}
  // Louvred vent block across the three centre bands (its raised box maps onto this patch).
  ctx.fillStyle='#6e6f72';ctx.fillRect(VENT[0]*W,VENT[1]*H,(VENT[2]-VENT[0])*W,(VENT[3]-VENT[1])*H);
  for(let y=VENT[1]*H+6;y<VENT[3]*H-6;y+=11){ctx.fillStyle='#2a2b2e';ctx.fillRect(VENT[0]*W+8,y,(VENT[2]-VENT[0])*W-16,5);
    ctx.fillStyle='#9a9b9e';ctx.fillRect(VENT[0]*W+8,y+5,(VENT[2]-VENT[0])*W-16,2);}
  ctx.fillStyle='#2d2e31';ctx.fillRect(0,0,6,H);ctx.fillRect(W-6,0,6,H);
  ctx.fillStyle='#8a8b8e';ctx.fillRect(SWATCH[0],SWATCH[1],SWATCH[2],SWATCH[3]);
  // Seen from above: rows of dark window slots with blue light (omega-top-01).
  yield;
  const [,ty,,th]=DRUM_TOP;
  panels(ctx,0,ty,W,th,5,70,28);
  for(let i=0;i<24;i++){
    const x=12+i*(W-24)/24;ctx.fillStyle='#202126';ctx.fillRect(x,ty+14,24,th-28);
    ctx.fillStyle='#3a4568';ctx.fillRect(x+8,ty+24,8,th-48);
  }
  // Drum end faces: panelling crossed by diagonal braces in square bays (omega-3q-01). The cap mapping spans
  // the drum width across u and its height down v, so 3 x 8 cells here are square on the hull.
  const [,cy,,ch]=DRUM_CAP;
  panels(ctx,0,cy,W,ch,9,70,34);
  ctx.strokeStyle='#5e5f62';ctx.lineWidth=2;
  for(let i=0;i<3;i++)for(let j=0;j<8;j++){
    const x=i*W/3,y=cy+j*ch/8,w=W/3,h=ch/8;
    ctx.strokeRect(x+3,y+1,w-6,h-2);
    // One diagonal per bay, alternating, so neighbouring bays form Warren triangles (3q-02).
    ctx.beginPath();if((i+j)%2){ctx.moveTo(x+6,y+2);ctx.lineTo(x+w-6,y+h-2);}else{ctx.moveTo(x+w-6,y+2);ctx.lineTo(x+6,y+h-2);}ctx.stroke();
  }
}
const ATLAS_ENGINE=[0,0,512,128],ATLAS_A=[0,128,128,128],ATLAS_PLATE=[128,128,384,64],ATLAS_EMBLEM=[128,192,256,112];
function paintAtlas(ctx){
  // Drive bell bands along the drive (u=0 at the aft rim, u=1 at the engine block face), from omega-detail-02.
  const [,,W,H]=ATLAS_ENGINE;
  const g=ctx.createLinearGradient(0,0,W,0);
  // Dark blue-violet bell aft, muted maroon over the forward 40 % of the drive (omega-detail-02).
  g.addColorStop(0,'#17182c');g.addColorStop(.3,'#24233f');g.addColorStop(.5,'#2e2440');g.addColorStop(.58,'#46282f');
  g.addColorStop(.62,'#5a2e33');g.addColorStop(1,'#4c2a2e');
  ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
  ctx.fillStyle='rgba(10,10,20,.55)';for(const u of [.05,.6,.75,.9])ctx.fillRect(u*W,0,5,H);
  // Everything else transparent unless painted.
  ctx.clearRect(0,128,512,384);
  const [ax,ay,aw,ah]=ATLAS_A;
  ctx.font='bold 118px Arial';ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.lineWidth=7;ctx.strokeStyle='#e6e6e2';ctx.fillStyle='#5a5c60';
  ctx.fillText('A',ax+aw/2,ay+ah/2+6);ctx.strokeText('A',ax+aw/2,ay+ah/2+6);
  // Blank name plate: mid grey with a 1 px (side view) dark frame and a dark band inside; never white.
  paintNamePlate(ctx,ATLAS_PLATE);
  // Solid swatches: red crescent, black recess, navy drive housing.
  ctx.fillStyle='#8c2a2a';ctx.fillRect(496,496,16,16);
  ctx.fillStyle='#08090a';ctx.fillRect(480,496,16,16);
  ctx.fillStyle='#1b1c1e';ctx.fillRect(448,496,16,16);
  ctx.fillStyle='#10142a';ctx.fillRect(464,496,16,16);
  // EarthForce emblem (Starfury schematic insignia, omega-3q-01, side-01), shared painter in earthforce-markings.js.
  paintEarthForceEmblem(ctx,ATLAS_EMBLEM);
}

const atlasUV=([rx,ry,rw,rh],s,t,size)=>[(rx+s*rw)/size,1-(ry+(1-t)*rh)/size];
// Drum and engine extents used by their texture mappings.
const DZ0=Z(379),DZ1=Z(501),DH=L(103.5),EZ0=Z(25),EZ1=Z(120);
// Drum cross-section, one quadrant (half-width, height above the spine) in px, from the rear view; mirrored 4 ways.
// Round 7 (review of rear-01/front-01): waist +-15 at 66..74, wings +-31 at 77..89, flat-topped cap +-13 at 91..103.
const DRUM_QUADRANT=[[38,0],[38,46],[35.5,49],[35.5,61],[15,64],[15,74],[31,77],[31,89],[13,91],[13,101],[11,103]];

function spinHabitat(root){
  const scene=root.getScene(),rotor=root.getChildTransformNodes(true).find(node=>node.name==='habitat axle');
  const observer=scene.onBeforeRenderObservable.add(()=>{if(root.isEnabled())rotor.rotation.z+=Math.min(100,scene.getEngine().getDeltaTime())*.00015;});
  root.onDisposeObservable.addOnce(()=>scene.onBeforeRenderObservable.remove(observer));
}

// The model is authored in game metres (264 m long), bow toward +Z, spine on the Z axis.
export function createOmega(scene,name,hybrid=false){
  const F=omegaFinishes(scene,hybrid);
  const root=new TransformNode(name,scene);
  const buckets=new Map();
  let spin=false;
  const bucket=mat=>{const key=mat+(spin?' rotating':'');
    if(!buckets.has(key))buckets.set(key,{mat,spin,p:[],uv:[],ix:[]});return buckets.get(key);};
  const planar=(v,n)=>{const ax=Math.abs(n[0]),ay=Math.abs(n[1]),az=Math.abs(n[2]);
    return ay>=ax&&ay>=az?[v[2]/TILE,v[0]/TILE]:ax>=az?[v[2]/TILE,v[1]/TILE]:[v[0]/TILE,v[1]/TILE];};
  const flat=uv=>()=>uv;
  // Convex polygon wound so its front faces `out` (the hull-kit convention: emitted cross product points inward).
  function poly(mat,pts,out,uvf=planar){
    let n=[0,0,0];
    for(let i=0;i<pts.length;i++){const a=pts[i],c=pts[(i+1)%pts.length];
      n[0]+=(a[1]-c[1])*(a[2]+c[2]);n[1]+=(a[2]-c[2])*(a[0]+c[0]);n[2]+=(a[0]-c[0])*(a[1]+c[1]);}
    if(Math.hypot(...n)<1e-7)return;
    n=unit(n);const facing=dot(n,out)>=0,nOut=facing?n:n.map(x=>-x);
    const b=bucket(mat),base=b.p.length/3;
    for(const v of pts){b.p.push(...v);b.uv.push(...uvf(v,nOut));}
    for(let i=1;i<pts.length-1;i++)b.ix.push(...(facing?[base,base+i+1,base+i]:[base,base+i,base+i+1]));
  }
  // Chamfered rectangle section [x,y] (8 points): half-width w, top/bottom edge, top/bottom chamfer.
  const crect=(w,top,bot,ct,cb=ct,cx=0)=>[[cx+w-ct,top],[cx+w,top-ct],[cx+w,bot+cb],[cx+w-cb,bot],
    [cx-w+cb,bot],[cx-w,bot+cb],[cx-w,top-ct],[cx-w+ct,top]];
  const circle=(r,n,cx=0,cy=0,phase=.5)=>Array.from({length:n},(_,k)=>{const a=(k+phase)*2*Math.PI/n;return [cx+Math.sin(a)*r,cy+Math.cos(a)*r];});
  const centre=pts=>[pts.reduce((s,p)=>s+p[0],0)/pts.length,pts.reduce((s,p)=>s+p[1],0)/pts.length];
  // Lofted solid through [z, section] stations; faces stay flat (faceted plating). Outward normals come from the
  // profile in (z, radius) space, so radius steps at one station face the right way. stripCaps: y-monotone sections.
  function loft(mat0,stations,{caps=true,stripCaps=false,uvf:uvf0=planar,inward=false,capMat}={}){
    let mat=mat0,uvf=uvf0;
    const turn=inward?-1:1;
    const dir=Math.sign(stations.at(-1)[0]-stations[0][0])||1;
    const rings=stations.map(([z,pts])=>pts.map(([x,y])=>[x,y,z]));
    for(let i=1;i<rings.length;i++){
      const A=rings[i-1],B=rings[i],ca=centre(stations[i-1][1]),cb=centre(stations[i][1]),N=A.length;
      for(let k=0;k<N;k++){
        const q=[A[k],A[(k+1)%N],B[(k+1)%N],B[k]];
        const ra=(Math.hypot(A[k][0]-ca[0],A[k][1]-ca[1])+Math.hypot(A[(k+1)%N][0]-ca[0],A[(k+1)%N][1]-ca[1]))/2;
        const rb=(Math.hypot(B[k][0]-cb[0],B[k][1]-cb[1])+Math.hypot(B[(k+1)%N][0]-cb[0],B[(k+1)%N][1]-cb[1]))/2;
        const mid=q.reduce((s,v)=>s.map((x,j)=>x+v[j]/4),[0,0,0]);
        const radial=unit([mid[0]-(ca[0]+cb[0])/2,mid[1]-(ca[1]+cb[1])/2,0]);
        const dz=Math.abs(B[k][2]-A[k][2]),dr=rb-ra;
        poly(mat,q,[turn*radial[0]*dz,turn*radial[1]*dz,-turn*dir*dr],uvf);
      }
    }
    if(!caps)return;
    // capMat: end faces in another finish, mapped at the hull's panel scale (planar UVs).
    if(capMat){mat=capMat;uvf=planar;}
    for(const [i,sign] of [[0,-dir],[rings.length-1,dir]]){
      const ring=rings[i],out=[0,0,sign];
      if(!stripCaps){poly(mat,ring,out,uvf);continue;}
      // Horizontal trapezoid strips between the left and right halves of a y-monotone section.
      const right=ring.filter(v=>v[0]>=-1e-6).sort((a,b)=>a[1]-b[1]);
      for(let k=1;k<right.length;k++){
        const a=right[k-1],b=right[k];if(Math.abs(b[1]-a[1])<1e-6)continue;
        poly(mat,[[-a[0],a[1],a[2]],a,b,[-b[0],b[1],b[2]]],out,uvf);
      }
    }
  }
  const lathe=(mat,cx,cy,profile,sides,opts)=>loft(mat,profile.map(([z,r])=>[z,circle(r,sides,cx,cy)]),opts);
  // Box of size w x h x d along the axes ax, ay, az (unit vectors) centred on [x,y,z].
  function obox(mat,[x,y,z],ax,ay,az,w,h,d,uvf=planar){
    const P=(i,j,k)=>[0,1,2].map(n=>[x,y,z][n]+ax[n]*i*w/2+ay[n]*j*h/2+az[n]*k*d/2);
    for(const [a,b,cc,dd] of [[[1,-1,-1],[1,1,-1],[1,1,1],[1,-1,1]],[[-1,-1,-1],[-1,1,-1],[-1,1,1],[-1,-1,1]],
      [[-1,1,-1],[1,1,-1],[1,1,1],[-1,1,1]],[[-1,-1,-1],[1,-1,-1],[1,-1,1],[-1,-1,1]],
      [[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]],[[-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1]]]){
      const q=[P(...a),P(...b),P(...cc),P(...dd)],m=q.reduce((t,v)=>t.map((u,j)=>u+v[j]/4),[0,0,0]);
      poly(mat,q,sub(m,[x,y,z]),uvf);
    }
  }
  const box=(mat,x,y,z,w,h,d,yaw=0,uvf=planar)=>
    obox(mat,[x,y,z],[Math.cos(yaw),0,-Math.sin(yaw)],[0,1,0],[Math.sin(yaw),0,Math.cos(yaw)],w,h,d,uvf);
  // Surface of revolution about the axis from `a` along `dir`: profile rows [distance along the axis, radius].
  function revolve(mat,a,dir,profile,sides,uvf=planar){
    const f=unit(dir),ref=Math.abs(f[1])<.9?[0,1,0]:[1,0,0],u=unit(cross(f,ref)),w=cross(f,u);
    const s=Math.sign(profile.at(-1)[0]-profile[0][0])||1;
    const rings=profile.map(([t,r])=>Array.from({length:sides},(_,k)=>{const th=(k+.5)*2*Math.PI/sides;
      return a.map((v,n)=>v+f[n]*t+(u[n]*Math.cos(th)+w[n]*Math.sin(th))*r);}));
    for(let i=1;i<rings.length;i++)for(let k=0;k<sides;k++){
      const q=[rings[i-1][k],rings[i-1][(k+1)%sides],rings[i][(k+1)%sides],rings[i][k]];
      const m=q.reduce((t,v)=>t.map((x,j)=>x+v[j]/4),[0,0,0]),c=a.map((v,n)=>v+f[n]*(profile[i-1][0]+profile[i][0])/2);
      const radial=unit(sub(m,c)),dt=Math.abs(profile[i][0]-profile[i-1][0]),dr=profile[i][1]-profile[i-1][1];
      poly(mat,q,radial.map((v,n)=>v*dt-f[n]*s*dr),uvf);
    }
    for(const [i,sign] of [[0,-s],[rings.length-1,s]])if(profile[i][1]>.05)poly(mat,rings[i],f.map(v=>v*sign),uvf);
  }
  const tube=(mat,a,b,r,sides=r<.6?4:6,uvf=planar)=>revolve(mat,a,sub(b,a),[[0,r],[Math.hypot(...sub(b,a)),r]],sides,uvf);
  // Flat quad on a hull face: centre c, half-extents along unit vectors e1 and e2, facing `out`.
  const quad=(mat,c,e1,e2,h1,h2,out,uvf=planar)=>poly(mat,[[-1,-1],[1,-1],[1,1],[-1,1]]
    .map(([i,j])=>c.map((v,n)=>v+e1[n]*i*h1+e2[n]*j*h2)),out,uvf);
  // Raised truss beam on a flat face: a triangular ridge from p to q, `width` wide, `rise` proud along `out`.
  function beam(mat,p,q,width,rise,out,uvf){
    const d=unit(sub(q,p)),side=unit(cross(d,out)).map(v=>v*width/2),up=out.map(v=>v*rise);
    const A=[p.map((v,n)=>v+side[n]),q.map((v,n)=>v+side[n])],B=[p.map((v,n)=>v-side[n]),q.map((v,n)=>v-side[n])];
    const T=[p.map((v,n)=>v+up[n]),q.map((v,n)=>v+up[n])];
    poly(mat,[A[0],A[1],T[1],T[0]],side.map((v,n)=>v+up[n]),uvf);poly(mat,[B[0],B[1],T[1],T[0]],side.map((v,n)=>-v+up[n]),uvf);
  }
  // Smooth (shared-vertex) surface of revolution for the polished bow tanks; a radius under 5 cm is one pole vertex.
  function smooth(mat,a,dir,profile,sides){
    const f=unit(dir),ref=Math.abs(f[1])<.9?[0,1,0]:[1,0,0],u=unit(cross(f,ref)),w=cross(f,u),b=bucket(mat);
    const rings=profile.map(([t,r])=>{const c=a.map((v,n)=>v+f[n]*t),add=v=>{b.p.push(...v);b.uv.push(.5,.5);return b.p.length/3-1;};
      return r<.05?[add(c)]:Array.from({length:sides},(_,k)=>{const th=k*2*Math.PI/sides;
        return add(c.map((v,n)=>v+(u[n]*Math.cos(th)+w[n]*Math.sin(th))*r));});});
    const P=i=>b.p.slice(i*3,i*3+3);
    const tri=(i,j,k,c)=>{const A=P(i),n=cross(sub(P(j),A),sub(P(k),A)),m=[0,1,2].map(q=>(A[q]+P(j)[q]+P(k)[q])/3);
      b.ix.push(...(dot(n,sub(m,c))>0?[i,k,j]:[i,j,k]));};
    for(let i=1;i<rings.length;i++){
      const A=rings[i-1],B=rings[i],c=a.map((v,n)=>v+f[n]*(profile[i-1][0]+profile[i][0])/2);
      for(let k=0;k<sides;k++){
        const a0=A[k%A.length],a1=A[(k+1)%A.length],b0=B[k%B.length],b1=B[(k+1)%B.length];
        if(a0!==a1)tri(a0,a1,b1,c);if(b0!==b1)tri(a0,b1,b0,c);
      }
    }
  }
  const ball=(R,rows)=>Array.from({length:rows+1},(_,i)=>[-R*Math.cos(i*Math.PI/rows),i%rows?R*Math.sin(i*Math.PI/rows):0]);
  const SWATCH_UV=x=>flat([(x+8)/512,1-504/512]),BLACK=SWATCH_UV(480),NAVY=SWATCH_UV(464),RECESS=SWATCH_UV(448);
  const engineUV=v=>[Math.min(.99,Math.max(.01,(v[2]-EZ0)/(EZ1-EZ0))),1-64/512];
  const drumUV=(v,n)=>{
    const ax=Math.abs(n[0]),ay=Math.abs(n[1]),az=Math.abs(n[2]),u=Math.min(1,Math.max(0,(v[2]-DZ0)/(DZ1-DZ0)));
    if(az>ax&&az>ay)return atlasUV(DRUM_CAP,v[0]/(2*L(38))+.5,v[1]/(2*DH)+.5,1024);
    if(ax>=ay)return atlasUV(DRUM_SIDE,u,1-(DH-v[1])/(2*DH),1024);
    return atlasUV(DRUM_TOP,u,Math.min(1,Math.abs(v[0])/L(38)),1024);
  };
  function decal(rect,side,z0,z1,y0,y1,x){
    const uvf=v=>atlasUV(rect,side>0?(v[2]-z0)/(z1-z0):(z1-v[2])/(z1-z0),(v[1]-y0)/(y1-y0),512);
    poly('atlas',[[x,y0,z0],[x,y0,z1],[x,y1,z1],[x,y1,z0]],[side,0,0],uvf);
  }
  const S=[-1,1];

  // Spine: one faceted beam through the drum, 61 px wide x 53 px tall (top and side views).
  const spine=crect(L(30.5),L(26.5),-L(26.5),L(7));
  loft('plating',[[Z(190),spine],[Z(605),spine]]);
  // Aft engine block, straight planar facets: width falls linearly from 50 at x=140 to the spine's 30.5 at x=235
  // (top-01), height from 47.5 to 27 by x=195 (side-01), with a low ridge along the top and keel (top-01).
  const wAt=zp=>zp<=140?50:zp>=235?30.5:50-(zp-140)*19.5/95;
  const ridged=(w,h,c,ridge)=>[[0,h+ridge],[w-c,h],[w,h-c],[w,-h+c],[w-c,-h],[0,-h-ridge],[-w+c,-h],[-w,-h+c],[-w,h-c],[-w+c,h]];
  // Round 8: the chamfer also shrinks linearly (12.8 -> 7.2 px over x=140..235), so every edge seen from above is a
  // straight line and the plan outline cannot read as a concave flare.
  const cAt=zp=>zp<=140?12.8:12.8-(Math.min(zp,235)-140)*5.6/95;
  loft('plating',[[120,44,50,3],[128,47,50,3],[140,50,47.5,3],[195,wAt(195),27,1.5],[235,30.5,26.5,0]]
    .map(([z,w,h,r])=>[Z(z),ridged(L(w),L(h),L(z<140?Math.min(w,h)*.27:cAt(z)),L(r))]));
  // The block's rim reaches aft to x=100 as an open frame; the drives sit in that cavity (rear-01, detail-02).
  for(const s of S){box('plating',s*L(41),0,Z(110),L(6),L(76),L(20));box('plating',0,s*L(47),Z(110),L(76),L(6),L(20));}
  // Faces on the tapering flank: unit tangent along the hull and outward normal at side s.
  const flank=(s,zp)=>{const k=zp>140&&zp<235?19.5/95:0;return [unit([-s*k,0,1]),unit([s,0,k]),s*(L(wAt(zp))+.03)];};
  // Recessed vertical ribs on the block's flanks (omega-detail-02).
  for(const s of S)for(const zp of [158,167,176,184])for(const [y0,y1] of [[1,20],[-4,-22]]){
    const [t,out,x]=flank(s,zp);quad('dark',[x,L((y0+y1)/2),Z(zp)],t,[0,1,0],L(1.1),L(Math.abs(y1-y0)/2),out);
  }
  // Four drives in a 2x2 square (rear view): blue-violet bells, maroon forward bodies, dark throats.
  for(const sx of S)for(const sy of S){
    const cx=sx*L(21),cy=sy*L(21);
    lathe('atlas',cx,cy,[[Z(25),L(15.5)],[Z(33),L(14.8)],[Z(46),L(13.3)],[Z(62),L(12)],[Z(62),L(13)],[Z(74),L(13)],
      [Z(74),L(12)],[Z(120),L(12)]],12,{caps:false,uvf:engineUV});
    lathe('atlas',cx,cy,[[Z(25),L(11.5)],[Z(36),L(9)]],12,{caps:false,inward:true,uvf:()=>[.2,1-64/512]});
    poly('dark',circle(L(9),12,cx,cy).map(([x,y])=>[x,y,Z(36)]),[0,0,-1]);
    // Thick black C-housing round each bell with red on its outer crescent (rear-01).
    // Near-black navy to the aft lip, with a black rim on the lip itself (side-01, detail-02).
    lathe('atlas',cx,cy,[[Z(23),L(11.5)],[Z(23),L(16.8)],[Z(44),L(16.8)],[Z(48),L(14)]],12,{caps:false,
      uvf:(v,n)=>Math.abs(n[2])>.9?BLACK():NAVY()});
    const ang=Math.atan2(sy,sx),P=(r,a)=>[cx+Math.cos(a)*r,cy+Math.sin(a)*r,Z(23)-.06];
    for(let k=0;k<4;k++){const a0=ang-Math.PI/3+k*Math.PI/6,a1=a0+Math.PI/6;
      poly('atlas',[P(L(14),a0),P(L(16.8),a0),P(L(16.8),a1),P(L(14),a1)],[0,0,-1],()=>[504/512,1-504/512]);}
    // Grey tank cylinder outboard of each drive, inside the rim (rear-01, detail-02).
    revolve('plating',[cx,sy*L(38.5),Z(50)],[0,0,1],[[0,.01],[L(3),L(4.2)],[L(5),L(5)],[L(56),L(5)],[L(58),L(4.2)],[L(60),.01]],8);
    tube('dark',[sx*L(46),cy,Z(118)],[sx*L(39),cy,Z(92)],L(1.6));
    tube('dark',[sx*L(39),cy,Z(92)],[sx*L(36),cy,Z(44)],L(1.6));
  }
  // Grey cross block between the four drives, standing aft of the housing lips so it reads from behind, with a
  // plated hub; a black trapezoid recess under the lower pair (rear-01).
  box('plating',0,0,Z(33),L(86),L(10),L(24));box('plating',0,0,Z(33),L(10),L(80),L(24));
  box('plating',0,0,Z(31),L(16),L(16),L(20));
  // Dark cavity floor on the stern face behind the drives, so the cross block reads light against it (rear-01).
  quad('dark',[0,0,Z(120)-.04],[1,0,0],[0,1,0],L(38),L(44),[0,0,-1]);
  loft('atlas',[[Z(99.5),[[-L(11),-L(36)],[L(11),-L(36)],[L(15),-L(49)],[-L(15),-L(49)]]],[Z(118),[[-L(11),-L(36)],[L(11),-L(36)],
    [L(15),-L(49)],[-L(15),-L(49)]]]],{uvf:BLACK});
  // Dark domes on the four corners of the stern face (rear view).
  for(const sx of S)for(const sy of S)lathe('dark',sx*L(37),sy*L(37),Array.from({length:5},(_,i)=>[Z(120)-L(4.5)*Math.sin(i*Math.PI/8),L(4.5)*Math.cos(i*Math.PI/8)+.01]),8);
  // Pointed stern spike between the drives with its toothed fin comb (side view x=5..120; omega-detail-02).
  loft('plating',[[Z(120),circle(L(5),8)],[Z(30),circle(L(5),8)],[Z(18),circle(L(3.2),8)],[Z(3),circle(L(.3),8)]]);
  for(const zp of [52,57,62,67,72])for(const s of S)box('dark',0,s*L(9),Z(zp),L(1.6),L(8),L(3));

  // Red-lit window rows: three 6x2 groups on each flank (side view, omega-detail-01). Each light is a low dome;
  // group 1 sits on the aft block's tapering flank, which still covers the spine there.
  function dome(c,t,out){
    const up=[0,1,0],h=L(1.8),corner=(i,j)=>c.map((v,n)=>v+t[n]*i*h+up[n]*j*h),apex=c.map((v,n)=>v+out[n]*L(1.1));
    for(const [[i0,j0],[i1,j1]] of [[[-1,-1],[1,-1]],[[1,-1],[1,1]],[[1,1],[-1,1]],[[-1,1],[-1,-1]]]){
      const uvs=[[.25+i0*.24,.5+j0*.45],[.25+i1*.24,.5+j1*.45],[.25,.5]];let k=0;
      const pts=[corner(i0,j0),corner(i1,j1),apex],m=pts.reduce((a,v)=>a.map((x,n)=>x+v[n]/3),[0,0,0]);
      poly('lights',pts,sub(m,c.map((v,n)=>v-out[n])),()=>uvs[k++]);
    }
  }
  for(const s of S){
    for(const g of [220,287,545])for(let i=0;i<6;i++)for(const yp of [129,136]){
      const zp=g+2+i*5.6,[t,out,x]=flank(s,zp);dome([x,Y(yp),Z(zp)],t,out);
    }
    for(const [z0,z1] of [[254,285],[321,358],[522,543],[580,598]]){
      const [t,out,x]=flank(s,(z0+z1)/2);quad('dark',[x,Y(136.5),Z((z0+z1)/2)],t,[0,1,0],L((z1-z0)/2),L(1.3),out);
    }
    for(const g of [220,287,545])for(const [dz,yp,w] of [[2,118,5],[11,117,7],[22,119,4],[29,118,5],[4,148,6],[16,147,8],[27,148,5]]){
      const [t,out,x]=flank(s,g+dz);quad('dark',[x,Y(yp),Z(g+dz)],t,[0,1,0],L(w/2),L(1.5),out);
    }
  }
  // Paired service conduits along the top and keel of the spine (top and bottom views).
  for(const sy of S)for(const sx of S)box('dark',sx*L(7),sy*L(26.6),Z(400),L(2.5),L(.6),L(400));
  // Gun turrets on the spine: box base, lathed dome (7 px across) and twin barrels (omega-detail-01). At x=247..260
  // they stand out above/below (side) and to the flanks (top view x=240), so they sit on the four chamfered
  // corners; at x=306 and 563 only above and below.
  function turret(zp,ux,uy,fwd,surface){
    // Round 9: scaled 1.6x so the dome stands ~12 px proud of the spine, as in side-01 (10-12 px).
    const T=d=>L(d*1.6),up=unit([ux,uy,0]),across=[up[1],-up[0],0],along=[0,0,1],at=d=>[up[0]*(L(surface)+T(d)),up[1]*(L(surface)+T(d)),Z(zp)];
    obox('plating',at(1.5),across,up,along,T(9),T(3),T(11));
    revolve('plating',at(3),up,[[0,T(3.6)],[T(2),T(3.5)],[T(3.4),T(2.6)],[T(4.4),.01]],8);
    const body=at(5.2);
    for(const off of [-1.4,1.4]){const b=body.map((v,n)=>v+across[n]*T(off));tube('dark',b,[b[0],b[1],b[2]+fwd*T(10)],T(.8));}
  }
  for(const sx of S)for(const sy of S)turret(252,sx,sy,-1,33);
  for(const [zp,fwd] of [[306,1],[563,1]])for(const s of S)turret(zp,0,s,fwd,26.5);
  // Bearing collars either side of the drum (side x=360..379, 501..520; 71 px diameter, rounded like tyres).
  for(const z0 of [360,501])lathe('plating',0,0,[[Z(z0),L(27)],[Z(z0+2),L(33)],[Z(z0+5),L(35.5)],[Z(z0+14),L(35.5)],
    [Z(z0+17),L(33)],[Z(z0+19),L(27)]],16);

  // Rotating drum: tall, flat-sided prism with the rear-view cross-section; teeth along the crest.
  spin=true;
  const q=DRUM_QUADRANT.map(([w,h])=>[L(w),L(h)]);
  const section=[...q,...q.slice().reverse().map(([x,y])=>[-x,y]),...q.map(([x,y])=>[-x,-y]),...q.slice().reverse().map(([x,y])=>[x,-y])]
    .filter((p,i,all)=>{const n=all[(i+1)%all.length];return Math.hypot(p[0]-n[0],p[1]-n[1])>1e-6;});
  // End faces (the towers seen from the bow and stern) use the hull plating at its panel scale: the drum atlas cell
  // stretched 2.3x along the height and read as wood grain.
  loft('drum',[[DZ0,section],[DZ1,section]],{stripCaps:true,uvf:drumUV,capMat:'plating'});
  for(let i=0;i<12;i++)for(const s of S)box('drum',0,s*L(104),Z(385+i*10),L(20),L(2),L(6),0,drumUV);
  const swatch=()=>atlasUV(SWATCH,.5,.5,1024),zMid=(DZ0+DZ1)/2;
  // Raised Warren truss on both drum end faces, above and below the collars: two chords, end posts and diagonals
  // alternating up and down in ~24 px bays, so the bays read as triangles (3q-02).
  for(const [z,dir] of [[DZ0,-1],[DZ1,1]])for(const sy of S){
    const out=[0,0,dir],P=(x,y)=>[L(x),sy*L(y),z+dir*.02],xs=[-36,-12,12,36],ys=[36,61];
    for(const y of ys)beam('drum',P(xs[0],y),P(xs[3],y),L(2.5),L(1.5),out,swatch);
    for(let c=0;c<3;c++)beam('drum',P(xs[c],ys[c%2]),P(xs[c+1],ys[1-c%2]),L(2.5),L(1.5),out,swatch);
    for(const x of [xs[0],xs[3]])beam('drum',P(x,ys[0]),P(x,ys[1]),L(2.5),L(1.5),out,swatch);
    // Upper (and lower) end bays on the wing tier: chords and alternating diagonals, Warren like the main truss.
    const wx=[-29,-9.7,9.7,29],wy=[78.5,87.5];
    for(const y of wy)beam('drum',P(wx[0],y),P(wx[3],y),L(2),L(1.2),out,swatch);
    for(let c=0;c<3;c++)beam('drum',P(wx[c],wy[c%2]),P(wx[c+1],wy[1-c%2]),L(2),L(1.2),out,swatch);
  }
  // Raised louvred vent block across the three centre side bands (omega-detail-01).
  for(const s of S)box('drum',s*L(39),0,zMid,L(2),L(64),L(22),0,drumUV);
  // Dark pods on the wing tips (rear-01 / front-01 lugs) and lit window strips along the wing faces (3q-01).
  for(const sx of S)for(const sy of S){
    for(const zp of [390,490])box('dark',sx*L(33.5),sy*L(83),Z(zp),L(5),L(10),L(10));
    for(let i=0;i<6;i++)quad('lights',[sx*(L(31)+.03),sy*L(80),Z(401+i*14)],[0,0,1],[0,1,0],L(5),L(1.2),[sx,0,0],()=>[.75,.5]);
  }
  spin=false;

  // Bow block: a tall slab-sided wedge (side profile), as wide as the spine, chamfered along its top and keel.
  // Below y=192 only the two flank plates carry on down to the keel line (the "A" fins; omega-3q-02 shows the gap).
  loft('plating',[[600,105,160],[625,90.8,192],[630,88,192],[681,88,192]]
    .map(([z,t,b])=>[Z(z),crect(L(30.5),Y(t),Y(b),L(7),L(9))]));
  for(const s of S)loft('plating',[[625,170,192],[645,170,217],[667,170,217],[678,170,199],[681,170,195]]
    .map(([z,t,b])=>[Z(z),crect(L(2.2),Y(t),Y(b),L(.8),L(.8),s*L(28.3))]));
  // Upper bow face: machinery bay of plating blocks at three depths between two ledges, framed by the chamfered top
  // (front-01, 3q-02).
  // Round 8 (front-01): the bay's blocks and ledges are dark greeble broken up by small plated details, so the front
  // face reads darker and finer than the plated flanks (a flat dark backing read as one dark rectangle).
  const face=Z(681);
  for(const yp of [99,137])box('dark',0,Y(yp),face+L(1),L(50),L(2.5),L(3));
  for(const xp of [-16,-5.5,5.5,16])box('dark',L(xp),Y(109),face+L(.75),L(9),L(16),L(1.5));
  for(const xp of [-11,11])box('dark',L(xp),Y(128),face+L(1.5),L(18),L(8),L(3));
  box('dark',0,Y(112),face+L(2.25),L(8),L(6),L(4.5));
  for(const xp of [-20,20])box('dark',L(xp),Y(127),face+L(1.5),L(4),L(10),L(4));
  for(const xp of [-21,-16,-10,-5,5,10,16,21])box('plating',L(xp),Y(120),face+L(.5),L(2.4),L(2),L(1));
  for(const xp of [-12,-6,0,6,12])box('plating',L(xp),Y(133.5),face+L(3.2),L(3),L(1.4),L(1.2));
  box('plating',0,Y(104),face+L(2.25),L(10),L(2),L(1.5));
  loft('plating',[[681,27,145,195],[686,27,152,193],[687,25,158,192]].map(([z,w,t,b])=>[Z(z),crect(L(w),Y(t),Y(b),L(4),L(6))]));
  // Tank cluster (front-01, 3q-01, 3q-02): three proud spheres on the chin ledge, two pill tanks standing in an
  // inverted-U frame in front of the chin face, and a small fourth sphere under them.
  // Round 9: smooth mid-grey metal tanks (own material, shared vertices) about 8 px proud of the flank-plate edge;
  // a dark grey backing (~40 % of hull) inside the frame sets the pills off against a recess.
  for(const xp of [-19,0,19])smooth('tanks',[L(xp),Y(151),Z(686)],[0,0,1],ball(L(7.5),10),20);
  for(const s of S)smooth('tanks',[s*L(9.5),Y(185),Z(693)],[0,1,0],[[0,0],[L(1.8),L(4.2)],[L(4),L(5.6)],[L(6),L(6)],
    [L(22),L(6)],[L(24),L(5.6)],[L(26.2),L(4.2)],[L(28),0]],16);
  box('atlas',0,Y(172.5),Z(687.3),L(32),L(31),L(2.4),0,RECESS);
  // Bow-front cheek walls either side of the cluster (3q-01), so no background shows beside it.
  for(const s of S)box('plating',s*L(29),Y(168),Z(689),L(3),L(52),L(16));
  for(const s of S)box('plating',s*L(17.5),Y(171),Z(692),L(3),L(32),L(4));
  box('plating',0,Y(155.5),Z(692),L(38),L(3),L(4));
  smooth('tanks',[0,Y(191),Z(690)],[0,0,1],ball(L(4),6),12);
  for(const s of S){
    // Twin cheek guns (side x=662..697, top view width +-39.5).
    box('plating',s*L(35),Y(132),Z(672),L(9),L(14),L(20));
    for(const yp of [128,136])tube('dark',[s*L(35),Y(yp),Z(682)],[s*L(35),Y(yp),Z(697)],L(1.3));
    // Recessed panel lines on the flank.
    quad('dark',[s*(L(30.5)+.03),Y(123),Z(630)],[0,0,1],[0,1,0],L(25),L(1.2),[s,0,0]);
    quad('dark',[s*(L(30.5)+.03),Y(176),Z(640)],[0,0,1],[0,1,0],L(15),L(1),[s,0,0]);
    // Markings: blank framed name plate, EarthForce emblem (25 x 10 px) and the large "A" (side view, omega-3q-01).
    const x=s*(L(30.5)+.06);
    decal(ATLAS_PLATE,s,Z(610),Z(662),Y(118),Y(109),x);
    decal(ATLAS_EMBLEM,s,Z(608),Z(633),Y(149),Y(139),x);
    decal(ATLAS_A,s,Z(645),Z(669),Y(209),Y(182),x);
  }
  // Masts, booms and antennas (side, top and front views). The chin boom is 4 px thick with three ring bulges over
  // its first 36 px, then a thin antenna (3q-01, side-01).
  for(const [zp,top] of [[643.5,38],[658.5,48]])tube('dark',[0,Y(89),Z(zp)],[0,Y(top),Z(zp)],L(.9));
  for(const [zp,bot,xp] of [[652,240,2],[658,256,-2]])tube('dark',[L(xp),Y(214),Z(zp)],[L(xp),Y(bot),Z(zp)],L(.9));
  tube('dark',[-L(50),Y(131),Z(608)],[L(50),Y(131),Z(608)],L(.7));
  revolve('dark',[-L(11),Y(186),Z(687)],[0,0,1],[[0,L(4)],...[8,18,28].flatMap(t=>[[L(t-1),L(4)],[L(t),L(5.5)],[L(t+3),L(5.5)],[L(t+4),L(4)]]),
    [L(36),L(3)],[L(38),L(1.5)]],8);
  tube('dark',[-L(11),Y(186),Z(725)],[-L(11),Y(186),Z(775)],L(.8));
  tube('dark',[L(12),Y(186),Z(687)],[L(12),Y(186),Z(735)],L(.8));
  tube('dark',[0,Y(214),Z(667)],[0,Y(214),Z(727)],L(.8));
  tube('dark',[0,Y(90),Z(680)],[0,Y(90),Z(709)],L(.8));
  box('dark',0,Y(90),Z(713.5),L(1.6),L(4),L(11));

  // Sockets for drive plumes, bow braking jets and maneuvering banks (ship-effects.js), in root metres.
  const driveSockets=[],brakeSockets=[],maneuverBanks=[];
  for(const sx of S)for(const sy of S)driveSockets.push([sx*L(21),sy*L(21),Z(25)-.2,5.5]);
  for(const s of S){
    brakeSockets.push([s*L(14),Y(115),Z(681)+.3,2.2]);
    maneuverBanks.push([s*(L(30.5)+.6),Y(150),Z(615),2],[s*(L(48)+.6),0,Z(150),2]);
  }
  for(const [x,y,z,d] of maneuverBanks)box('plating',x-Math.sign(x)*.5,y,z,1.2,d*1.4,d*2.2);

  // One mesh per finish; the drum's meshes hang under the rotor the scene spins.
  const rotor=new TransformNode('habitat axle',scene);rotor.parent=root;
  for(const {mat,spin:rotating,p,uv,ix} of buckets.values()){
    const data=new VertexData();data.positions=p;data.uvs=uv;data.indices=ix;data.normals=[];
    VertexData.ComputeNormals(p,ix,data.normals);
    const mesh=new Mesh(name+' '+F[mat].name+(rotating?' drum':''),scene);data.applyToMesh(mesh);
    mesh.material=F[mat];mesh.isPickable=false;mesh.parent=rotating?rotor:root;
  }
  spinHabitat(root);
  root.metadata={driveSockets,maneuverBanks,brakeSockets,animate:spinHabitat};
  return root;
}

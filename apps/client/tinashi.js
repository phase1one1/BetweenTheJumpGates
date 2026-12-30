import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData.js';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
import {FresnelParameters} from '@babylonjs/core/Materials/fresnelParameters.js';
import {canvasTexture,tileWave} from './hull-canvas.js';
import {stepped} from './build-queue.js';

// Minbari Tinashi-class war frigate, built from the reference images (2026-12-04).
// References (private study copies, docs/reviews/evidence/ship-refs/tinashi/):
//   3q-01   on-screen CGI frame ("War Without End", 420x285): flank seen slightly from below. Shape and colour authority.
//   3q-02   Tyrel Lohr 3D-print render (1280x760): bow prongs, dorsal ridge groove, fin roots, fin guns, intake ring.
//   mini-side-01  painted AoG miniature, clean side profile (320x309): hull height profile and fin stations.
//   mini-01 unpainted AoG miniatures (3q): fin crescents.
// No top, front or rear view exists. Silhouettes were measured per pixel column (cyan / non-black pixels).
// s = fraction of hull length from the bow tip (0) to the tail point (1); game length 110 m (the existing envelope).
//
//  feature                 reference            measured (px)                                   ratio / metres
//  hull length             mini-side, 3q-01     x=25..306 (281 px); CGI prong tip x=19 .. tail 355  1.000 = 110 m
//  body height (max)       mini-side, 3q-01     y 71..135 at x=160 (64 px); CGI 86 px of 335       0.23 L = 26 m
//  body height at s=.125   3q-01 (mini 38 px)   y 129..186 at x=60 (57 px of 335)                  0.17 L = 19.6 m
//  lobes / slot / lobe     3q-01 x=150          y 104..140 / 140..158 / 158..190                   .42 / .21 / .37 of H
//  ribs in the slot        3q-01                17-18 slats, x=45..280                             s .10 .. .77
//  lobes end, tail cone    3q-01, mini-side     cone x=283..355 (CGI), x=240..306 (mini)           s .80 .. 1.0
//  tail cone height        3q-01, mini-side     base y 95..167 (CGI), mini 24 px at s=.91          26 m -> point
//  dorsal root pylon       3q-01, mini-side     x=200..285 (CGI), x=172..230 (mini); 0.06 L tall    s .53 .. .81
//  dorsal fin height       3q-01                y 97 -> 12 over the body top (85 px, ~1 x H)       tip 0.25 L above the lobe top
//  ventral fins (2)        3q-01, 3q-02         root x 210..300 (CGI), hang ~19 deg off vertical   tip 0.21 L below
//  fin guns                3q-01, 3q-02         one block per ventral fin at ~57 % span, twin barrels  0.1 L, forward
//  bow prongs              3q-02, 3q-01         each lobe ends in two rounded tips, a stack between  4 tips at s=0
//  intake ring             3q-02 (3q-01: dark fringe at x=190,y=85)  at the dorsal fin's leading-edge root
// Inferred (no top/front view): lobe width. Each lobe is drawn as two merged tubes (3q-02 shows the top groove and the
// paired bow tips), which makes the body about 0.8 x its height wide (21 m). The ventral fins' 19 degree splay is fitted
// to 3q-01 (near tip about 0.23 L below the lobes) through the 3qflank camera, not measured. The cone's soft-diamond section follows the ridge lines in 3q-01.
// Colour (3q-01 samples): lobes lit #4790d3, mid #356e9e, shadow #254e74 with darker diagonal bands about 0.05 L
// apart; slot backing #2f3e65; ribs violet #59699a..#8a6c9c; fin blades lighter #5c9dce..#679fca; cone #4172a8;
// white Minbari script blocks on the fin roots; pale cyan gun barrels; ribs shadowed violet-grey.
const L=110, Z=s=>55-L*s, TILE=5.5;
const lerpTable=(table,x)=>{if(x<=table[0][0])return table[0][1];
  for(let i=1;i<table.length;i++)if(x<=table[i][0]){const [x0,y0]=table[i-1],[x1,y1]=table[i];return y0+(y1-y0)*(x-x0)/(x1-x0);}
  return table.at(-1)[1];};
// Lobe tube half-height (each lobe is a pair of tubes), slot half-gap, tube lateral centre.
const B=s=>lerpTable([[0,0],[.003,.35],[.01,.85],[.025,1.45],[.05,2.2],[.08,2.75],[.12,3.2],[.16,3.55],[.25,4.2],[.38,4.8],[.5,5.35],
  [.62,5.6],[.74,5.6],[.79,5.3],[.82,4.2],[.84,2.7],[.852,1.2],[.856,0]],s);
// The jaws open toward the bow: slot gap at the bow about 1.5 x the gap at the tail cone (3q-01).
const G=s=>lerpTable([[0,3.4],[.1,3.3],[.3,3],[.6,2.6],[.8,2.4]],s);
const C=s=>lerpTable([[0,3.4],[.05,3],[.125,3.1],[.25,3.8],[.5,4.8],[.74,5],[.856,4.1]],s);
const mouth=s=>s<.08?.7*(1-s/.08)**2:0;
// Each tube tapers over the last ~15 % to its own rounded, slightly drooping tip (3q-01).
const droop=s=>s<.15?1.3*(1-s/.15)**2:0;
// Tail cone: soft-diamond section (superellipse exponent 1.5), half-height and half-width.
const CONE=[[.775,12.9,10.8],[.8,13.7,11.6],[.84,11.8,10],[.9,7.2,6.1],[.95,3.6,3.05],[.985,1,.85],[1,0,0]];
const coneH=s=>lerpTable(CONE.map(r=>[r[0],r[1]]),s), coneW=s=>lerpTable(CONE.map(r=>[r[0],r[2]]),s);

const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const cross=(u,w)=>[u[1]*w[2]-u[2]*w[1],u[2]*w[0]-u[0]*w[2],u[0]*w[1]-u[1]*w[0]];
const dot=(u,w)=>u[0]*w[0]+u[1]*w[1]+u[2]*w[2];
const unit=v=>{const l=Math.hypot(...v)||1;return v.map(x=>x/l);};

const finishes=new WeakMap();
function seeded(seed){return ()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);}
// Smooth Minbari shell: no plate seams. Organic diagonal ribbing (3q-01 lobes): grooves whose phase wavers and whose
// depth varies, so they read as grown ridges rather than stripes, plus fine low-contrast mottling. The same height
// field drives the colour (grooves darker) and a normal map (the ridges catch the light). All terms wrap.
const FIELD=256;
function ribField(seed){
  const r=seeded(seed),waves=Array.from({length:5},()=>[1+Math.floor(r()*3),1+Math.floor(r()*4),tileWave(FIELD,r()*6.3),.03+r()*.03]);
  const deep=Array.from({length:3},()=>[1+Math.floor(r()*2),1+Math.floor(r()*3),tileWave(FIELD,r()*6.3)]);
  const fine=tileWave(FIELD,0),cross=tileWave(FIELD,1.3);
  const f=new Float32Array(FIELD*FIELD);
  for(let y=0;y<FIELD;y++)for(let x=0;x<FIELD;x++){
    const u=x/FIELD,v=y/FIELD;
    let ph=u+v;for(const [a,b,wave,k] of waves)ph+=k*wave(a*x+b*y);
    let depth=.75;for(const [a,b,wave] of deep)depth+=.12*wave(a*x+b*y);
    const groove=Math.pow(.5+.5*Math.cos(2*Math.PI*ph),1.6)*depth;
    f[y*FIELD+x]=groove+.035*fine(9*x+23*y)+.03*cross(17*x-11*y);
  }
  return f;
}
const fields=new Map();
const fieldFor=seed=>{if(!fields.has(seed))fields.set(seed,ribField(seed));return fields.get(seed);};
// Colour from the field; `edges` darkens the fin's leading and trailing edges (u = 0, .5, 1 round the lens section)
// toward a violet edge tone (3q-01 fins).
function striation([r0,g0,b0],depth,seed,edges){
  return (ctx,W,H)=>{
    const img=ctx.createImageData(W,H),f=fieldFor(seed);
    for(let y=0;y<H;y++)for(let x=0;x<W;x++){
      const g=f[(y%FIELD)*FIELD+(x%FIELD)],k=1-depth*g,i=(y*W+x)*4;
      let r=r0*k,g1=g0*k,b=b0*k;
      if(edges){const u=x/W,e=Math.max(0,1-Math.min(u,Math.abs(u-.5),1-u)/.07);
        r+=(edges[0]-r)*e*.85;g1+=(edges[1]-g1)*e*.85;b+=(edges[2]-b)*e*.85;}
      img.data[i]=Math.min(255,r);img.data[i+1]=Math.min(255,g1);img.data[i+2]=Math.min(255,b);img.data[i+3]=255;
    }
    ctx.putImageData(img,0,0);
  };
}
// Tangent-space normal map of the same field (grooves are low).
function ribNormals(seed,strength){
  return (ctx,W,H)=>{
    const img=ctx.createImageData(W,H),f=fieldFor(seed),at=(x,y)=>f[((y+FIELD)%FIELD)*FIELD+(x+FIELD)%FIELD];
    for(let y=0;y<H;y++)for(let x=0;x<W;x++){
      const dx=(at(x-1,y)-at(x+1,y))*strength,dy=(at(x,y+1)-at(x,y-1))*strength,l=Math.hypot(dx,dy,1),i=(y*W+x)*4;
      img.data[i]=128+127*dx/l;img.data[i+1]=128+127*dy/l;img.data[i+2]=128+127/l;img.data[i+3]=255;
    }
    ctx.putImageData(img,0,0);
  };
}
// Markings atlas (512 x 256): white Minbari script blocks (3q-01 fin roots) and a dark window strip (3q-02 fins).
const ATLAS_SCRIPT=[0,0,256,256],ATLAS_PORTS=[256,0,256,64];
function paintAtlas(ctx){
  ctx.clearRect(0,0,512,256);
  const r=seeded(91),[sx,sy,sw,sh]=ATLAS_SCRIPT;
  ctx.fillStyle='rgba(232,240,250,.95)';
  // Dense lines of short glyph dashes, so a ~0.05 L block reads as white script at fleet distance (3q-01).
  for(let row=0;row<9;row++){
    const y=sy+10+row*27;let x=sx+8+r()*10;
    while(x<sx+sw-24){const w=14+r()*40,h=10+r()*6;
      ctx.fillRect(x,y,w,h);
      if(r()<.35)ctx.fillRect(x+w*.4,y+h,6,8);
      x+=w+8+r()*10;}
  }
  const [px,py,pw,ph]=ATLAS_PORTS;
  ctx.fillStyle='#38407e';ctx.fillRect(px+4,py+10,pw-8,ph-20);
  ctx.fillStyle='#4450a0';
  for(let k=0;k<8;k++)ctx.fillRect(px+10+k*30,py+16,22,ph-32);
}
function tinashiFinishes(scene){
  if(finishes.has(scene))return finishes.get(scene);
  const mat=(label,{tex,bump,color,spec=.2,power=32,emissive,rim,alpha}={})=>{
    const m=new StandardMaterial(label,scene);
    if(tex)m.diffuseTexture=tex;if(color)m.diffuseColor=Color3.FromHexString(color);
    if(bump)m.bumpTexture=bump;
    m.specularColor=Color3.FromHexString('#8fa6d8').scale(spec);m.specularPower=power;
    if(emissive)m.emissiveColor=Color3.FromHexString(emissive);
    // Iridescent sheen: a violet-to-pale-blue rim at grazing angles (Minbari crystal look).
    if(rim){const f=new FresnelParameters();f.leftColor=Color3.FromHexString(rim);f.rightColor=Color3.Black();f.bias=.12;f.power=2.2;
      m.emissiveFresnelParameters=f;}
    if(alpha){tex.hasAlpha=true;m.useAlphaFromDiffuseTexture=true;}
    m.backFaceCulling=false;
    return m;
  };
  const bump=(seed,k)=>canvasTexture(scene,'Tinashi ribbing normals '+seed,256,256,ribNormals(seed,k),true);
  const materials={
    hull:mat('Tinashi blue shell',{tex:canvasTexture(scene,'Tinashi shell striations',256,256,striation([58,112,172],.36,17),true),
      bump:bump(17,3.2),spec:.4,power:36,emissive:'#040a1c',rim:'#3c3380'}),
    // Fin roots: the darker violet structure where the fins meet the body (3q-01), violet edges.
    root:mat('Tinashi fin roots',{tex:canvasTexture(scene,'Tinashi root striations',256,256,striation([66,82,168],.25,29,[52,38,104]),true),
      bump:bump(29,3),spec:.4,power:40,emissive:'#070820',rim:'#5a46a8'}),
    blade:mat('Tinashi fin blades',{tex:canvasTexture(scene,'Tinashi blade striations',256,256,striation([50,118,196],.22,29,[64,50,128]),true),
      bump:bump(29,3),spec:.45,power:40,emissive:'#06102a',rim:'#6f6fd0'}),
    backing:mat('Tinashi slot backing',{color:'#22304f',spec:.15,power:16}),
    // Lilac slats (3q-01 ribs #59699a .. #8a6c9c).
    ribs:mat('Tinashi violet-grey ribs',{color:'#5f6396',spec:.2,power:36,emissive:'#06060f',rim:'#423c74'}),
    guns:mat('Tinashi pale gun barrels',{color:'#5f9fc4',spec:.3,power:40}),
    vanes:mat('Tinashi intake vanes',{color:'#1b2238',spec:.2}),
    emitter:mat('Tinashi bow emitter',{color:'#5d6690',spec:.4,power:40,emissive:'#14183a',rim:'#8c94d8'}),
    atlas:mat('Tinashi markings',{tex:canvasTexture(scene,'Tinashi markings',512,256,paintAtlas,false),alpha:true,spec:0}),
  };
  materials.atlas.emissiveColor=Color3.FromHexString('#4a5468');
  finishes.set(scene,materials);return materials;
}
const atlasUV=([rx,ry,rw,rh],s,t)=>[(rx+s*rw)/512,1-(ry+(1-t)*rh)/256];

// The model is authored in game metres (110 m), bow toward +Z.
export const createTinashi=stepped(function*(scene,name){
  const F=tinashiFinishes(scene);
  const root=new TransformNode(name,scene);
  const buckets=new Map();
  const bucket=mat=>{if(!buckets.has(mat))buckets.set(mat,{p:[],uv:[],ix:[]});return buckets.get(mat);};
  yield;
  // Smooth surface through rings of points (each ring closed, same count); a seam column is duplicated for UVs.
  // uvf(ringIndex, k/N) -> [u,v]. Faces are wound outward from each ring's centroid axis.
  function surface(mat,rings,uvf,{capStart=false,capEnd=false}={}){
    const b=bucket(mat),base=b.p.length/3,N=rings[0].length;
    rings.forEach((ring,i)=>{for(let k=0;k<=N;k++){b.p.push(...ring[k%N]);b.uv.push(...uvf(i,k/N));}});
    const V=j=>b.p.slice(j*3,j*3+3);
    const centre=ring=>ring.reduce((t,v)=>t.map((x,j)=>x+v[j]/ring.length),[0,0,0]);
    for(let i=1;i<rings.length;i++){
      const c=centre([...rings[i-1],...rings[i]]);
      for(let k=0;k<N;k++){
        const a0=base+(i-1)*(N+1)+k,a1=a0+1,b0=base+i*(N+1)+k,b1=b0+1;
        for(const [p,q,r] of [[a0,a1,b1],[a0,b1,b0]]){
          const n=cross(sub(V(q),V(p)),sub(V(r),V(p))),m=[0,1,2].map(j=>(V(p)[j]+V(q)[j]+V(r)[j])/3);
          if(Math.hypot(...n)<1e-10)continue;
          // Outward from the local axis: compare with the radial direction in the ring plane.
          const radial=sub(m,c),along=sub(centre(rings[i]),centre(rings[i-1])),al=unit(along);
          const rad=sub(radial,al.map(x=>x*dot(radial,al)));
          b.ix.push(...(dot(n,rad)>0?[p,r,q]:[p,q,r]));
        }
      }
    }
    for(const [i,on,sign] of [[0,capStart,-1],[rings.length-1,capEnd,1]])if(on){
      const ring=rings[i],c=centre(ring),ci=b.p.length/3;b.p.push(...c);b.uv.push(.5,.5);
      const along=unit(sub(centre(rings.at(-1)),centre(rings[0]))).map(x=>x*sign);
      for(let k=0;k<N;k++){const p=base+i*(N+1)+k,q=p+1;const n=cross(sub(V(p),c),sub(V(q),c));
        b.ix.push(...(dot(n,along)>0?[ci,q,p]:[ci,p,q]));}
    }
  }
  yield;
  // Flat convex polygon facing `out`, planar UVs (metres / TILE).
  function poly(mat,pts,out,uvf){
    let n=[0,0,0];
    for(let i=0;i<pts.length;i++){const a=pts[i],c=pts[(i+1)%pts.length];
      n[0]+=(a[1]-c[1])*(a[2]+c[2]);n[1]+=(a[2]-c[2])*(a[0]+c[0]);n[2]+=(a[0]-c[0])*(a[1]+c[1]);}
    if(Math.hypot(...n)<1e-8)return;
    n=unit(n);const facing=dot(n,out)>=0;
    const b=bucket(mat),base=b.p.length/3;
    for(const v of pts){b.p.push(...v);b.uv.push(...(uvf?uvf(v):[v[2]/TILE,(v[0]+v[1])/TILE]));}
    for(let i=1;i<pts.length-1;i++)b.ix.push(...(facing?[base,base+i+1,base+i]:[base,base+i,base+i+1]));
  }
  yield;
  // Prism: convex outline (points) extruded along `axis` by +-half; flat faces.
  function prism(mat,outline,axis,half){
    const A=outline.map(p=>p.map((v,j)=>v-axis[j]*half)),Bp=outline.map(p=>p.map((v,j)=>v+axis[j]*half));
    const c=outline.reduce((t,v)=>t.map((x,j)=>x+v[j]/outline.length),[0,0,0]);
    poly(mat,A,axis.map(x=>-x));poly(mat,Bp,axis);
    for(let i=0;i<outline.length;i++){const j=(i+1)%outline.length,mid=outline[i].map((v,q)=>(v+outline[j][q])/2);
      poly(mat,[A[i],A[j],Bp[j],Bp[i]],sub(mid,c));}
  }
  yield;
  // Surface of revolution about the axis through `a` along unit `f`: profile rows [distance, radius].
  function lathe(mat,a,f,profile,sides,{caps=false}={}){
    f=unit(f);const ref=Math.abs(f[1])<.9?[0,1,0]:[1,0,0],u=unit(cross(f,ref)),w=cross(f,u);
    const rings=profile.map(([t,r])=>Array.from({length:sides},(_,k)=>{const th=k*2*Math.PI/sides;
      return a.map((v,n)=>v+f[n]*t+(u[n]*Math.cos(th)+w[n]*Math.sin(th))*Math.max(r,.001));}));
    surface(mat,rings,(i,q)=>[q*2,profile[i][0]/TILE],{capStart:caps,capEnd:caps});
  }
  const S=[-1,1];

  yield;
  // Body: four tubes (upper and lower lobe, each a merged port/starboard pair) with rounded bow prongs (3q-02, 3q-01).
  const tubeS=[0,.002,.006,.012,.02,.03,.045,.06,.08,.1,.125,.16,.2,.25,.3,.35,.4,.45,.5,.55,.6,.65,.7,.74,.77,.79,
    .81,.825,.84,.85,.856];
  const SEG=18;
  const tubeRing=(s,sx,sy)=>{const b=B(s),rx=1.12*b,cx=sx*C(s),cy=sy*(G(s)+b+mouth(s))-droop(s),z=Z(s);
    return Array.from({length:SEG},(_,k)=>{const th=k*2*Math.PI/SEG;return [cx+Math.cos(th)*Math.max(rx,.001),cy+Math.sin(th)*Math.max(b,.001),z];});};
  for(const sx of S)for(const sy of S)
    surface('hull',tubeS.map(s=>tubeRing(s,sx,sy)),(i,q)=>[q*2+(sx>0?0:.5),-Z(tubeS[i])/TILE]);

  yield;
  // Slot backing: a rounded core between the lobes, recessed about 0.65 tube radii from the lobes' flanks (3q-01).
  const coreS=[.07,.074,.082,.095,.12,.18,.3,.45,.6,.72,.8];
  const coreRing=s=>{const k=s<.082?Math.sqrt(Math.max(.05,(s-.07)/.012)):1,w=(C(s)+.34*1.12*B(s))*k,h=(G(s)+.6*B(s))*k;
    return Array.from({length:16},(_,j)=>{const th=j*2*Math.PI/16,c=Math.cos(th),d=Math.sin(th);
      return [w*Math.sign(c)*Math.abs(c)**.5,h*Math.sign(d)*Math.abs(d)**.5,Z(s)];});};
  surface('backing',coreS.map(coreRing),(i,q)=>[q,-Z(coreS[i])/TILE],{capStart:true});
  yield;
  // Ribs: 18 violet slats across each flank slot, s .10 .. .77; outer edge slightly convex, ends hidden in the tubes.
  const ribs=[];
  for(let i=0;i<18;i++)ribs.push(.1+i*(.77-.1)/17);
  for(const s of ribs)for(const sx of S){
    const b=B(s),rx=1.12*b,x0=C(s)+.3*rx,ym=G(s)+.72*b,z=Z(s);
    const outer=[];for(let k=0;k<=6;k++){const y=-ym+k*2*ym/6;outer.push([sx*(C(s)+rx*(.8+.07*(1-(y/ym)**2))),y,z]);}
    prism('ribs',[[sx*x0,-ym,z],...outer,[sx*x0,ym,z]],[0,0,1],.72);
  }
  yield;
  // Bow emitter: a stack of four rounded plates in the mouth, on the core's front (3q-02 bow).
  for(let i=0;i<4;i++){const y=-2.1+i*1.4;
    lathe('emitter',[0,y,Z(.072)-.6],[0,0,1],[[0,1.25],[1.4,1.35],[2.2,1.1],[2.45,.01]],12,{caps:true});}

  yield;
  // Tail cone: soft-diamond section from inside the lobes' ends to the point (3q-01 ridge lines, mini-side profile).
  const coneS=[.775,.79,.8,.82,.84,.87,.9,.93,.95,.97,.985,1];
  const coneRing=s=>Array.from({length:24},(_,k)=>{const th=k*2*Math.PI/24,c=Math.cos(th),d=Math.sin(th),e=2/1.5;
    return [Math.max(coneW(s),.001)*Math.sign(c)*Math.abs(c)**e,Math.max(coneH(s),.001)*Math.sign(d)*Math.abs(d)**e,Z(s)];});
  surface('hull',coneS.map(coneRing),(i,q)=>[q*2,-Z(coneS[i])/TILE],{capStart:true});

  yield;
  // Fins: crescent (sickle) blades whose tips hook aft (3q-01), each defined by a spine table [t, z, h, half-chord,
  // chord angle, half-thickness]; h is measured along the fin direction d from its base point. Lens (elliptic)
  // section; the root half in the darker violet structure finish, the outer blade near the lobe blue (3q-01).
  // Dorsal blade: rises from the root pylon, narrows to ~40 % of its root chord at mid-height, then hooks aft; the
  // tip stands 0.25 L above the lobe top (3q-01).
  const FIN_D=[[0,-20,7,12,0,1.5],[.2,-20.5,13,8.6,.2,1.15],[.4,-23,19.5,5.2,.5,.8],[.6,-26.5,24,4.2,.85,.6],
    [.8,-31,27.5,3.6,1.2,.42],[.92,-35.5,29,2.4,1.45,.28],[1,-40.5,29.3,.25,1.55,.08]];
  yield;
  // Ventral blades: broad roots; the tips sweep only a little aft, so the fins hang down under their guns (3q-01, 3q-02).
  const FIN_V=[[0,-18,-2.5,13.5,0,2.1],[.2,-18.5,5,10,.25,1.6],[.4,-20,12,7,.55,1.05],[.6,-23.5,18,5,.9,.65],
    [.8,-27,22.5,4,1.1,.45],[.92,-30,24.5,2.6,1.3,.3],[1,-33.5,25,.25,1.4,.08]];
  const finAt=(table,t,col)=>lerpTable(table.map(r=>[r[0],r[col]]),t);
  function finFrame(table,base,d,dz,dh){
    const n=[d[1],-d[0],0];
    return (t,u,w)=>{const z=finAt(table,t,1)+dz,h=finAt(table,t,2)+dh,half=finAt(table,t,3),th=finAt(table,t,4),thick=finAt(table,t,5);
      const cz=Math.cos(th),ch=Math.sin(th),lens=Math.sqrt(Math.max(0,1-u*u));
      return [0,1,2].map(j=>base[j]+d[j]*(h+ch*half*u)+n[j]*w*thick*lens+(j===2?z+cz*half*u:0));};
  }
  const FT=[0,.1,.2,.3,.4,.45,.5,.6,.7,.8,.86,.92,.96,1],FK=14;
  function fin(table,base,d,dz,dh,split){
    const at=finFrame(table,base,d,dz,dh);
    const ring=t=>Array.from({length:FK},(_,k)=>{const ph=k*2*Math.PI/FK;return at(t,Math.cos(ph),Math.sin(ph));});
    const uv=ts=>(i,q)=>[q,(finAt(table,ts[i],2)+dh)/TILE];
    const ts=[...new Set([...FT,split])].sort((a,b)=>a-b),rootT=ts.filter(t=>t<=split),bladeT=ts.filter(t=>t>=split);
    surface('root',rootT.map(ring),uv(rootT));
    surface('blade',bladeT.map(ring),uv(bladeT));
    return at;
  }
  yield;
  // Dorsal root pylon: a raised structure block on the upper lobe's top groove, s .53 .. .81 (0.25 L long), standing
  // 0.062 L (6.8 m) above the lobe top, flat-sided with rounded top edges; the blade rises out of it (3q-01).
  const pylonTop=z=>lerpTable([[-33.5,10.5],[-31.5,17],[-29.5,20],[-9,20],[-6,17.5],[-3.5,11]],z);
  const pylonW=z=>lerpTable([[-33.5,1.4],[-31,2.2],[-8,2.2],[-3.5,1.6]],z);
  const pylonZ=[-3.5,-4.5,-6,-7.5,-9,-14,-20,-26,-29.5,-30.5,-31.5,-32.5,-33.5];
  const pylonRing=z=>{const w=pylonW(z),top=pylonTop(z),r=Math.min(1.1,w*.5,(top-8.5)*.45),pts=[[w,8.5]];
    for(let k=0;k<=4;k++){const a=k*Math.PI/8;pts.push([w-r+Math.cos(a)*r,top-r+Math.sin(a)*r]);}
    for(let k=0;k<=4;k++){const a=Math.PI/2+k*Math.PI/8;pts.push([-w+r+Math.cos(a)*r,top-r+Math.sin(a)*r]);}
    pts.push([-w,8.5]);return pts.map(([x,y])=>[x,y,z]);};
  surface('root',pylonZ.map(pylonRing),(i,q)=>[q*2,-pylonZ[i]/TILE],{capStart:true,capEnd:true});
  const dorsal=fin(FIN_D,[0,11,0],[0,1,0],0,0,.4);
  yield;
  // Ventral fins: from the lower tubes, hanging 19 degrees off the vertical; the near tip falls 0.21 L below the lobe
  // underside (3q-01).
  const splay=19*Math.PI/180,ventral=[];
  for(const sx of S){
    const base=[sx*C(.68),-(G(.68)+B(.68)),0],d=[sx*Math.sin(splay),-Math.cos(splay),0];
    ventral.push({sx,base,d,at:fin(FIN_V,base,d,-1,6,.45)});
  }
  yield;
  // White Minbari script (about 0.05 L blocks) on all three fin roots (3q-01) and a faint window strip on the ventral
  // roots (3q-02, toned down).
  function decal(at,rect,[t0,t1],[u0,u1],side){
    const grid=[];for(let i=0;i<=3;i++)for(let j=0;j<=3;j++){const t=t0+(t1-t0)*i/3,u=u0+(u1-u0)*j/3;
      const p=at(t,u,side),q=at(t,u,side*1.6);grid.push(p.map((v,k)=>v+(q[k]-v)*.08));}
    const b=bucket('atlas'),base=b.p.length/3;
    grid.forEach((p,k)=>{const i=Math.floor(k/4),j=k%4;b.p.push(...p);b.uv.push(...atlasUV(rect,side>0?1-j/3:j/3,i/3));});
    const ref=at((t0+t1)/2,(u0+u1)/2,side),inner=at((t0+t1)/2,(u0+u1)/2,0),out=sub(ref,inner);
    for(let i=0;i<3;i++)for(let j=0;j<3;j++){const a=base+i*4+j,c=a+4;
      const n=cross(sub(b.p.slice((a+1)*3,(a+1)*3+3),b.p.slice(a*3,a*3+3)),sub(b.p.slice(c*3,c*3+3),b.p.slice(a*3,a*3+3)));
      b.ix.push(...(dot(n,out)>0?[a,c,a+1,a+1,c,c+1]:[a,a+1,c,a+1,c+1,c]));}
  }
  for(const side of S){
    // Pylon flank: script 5.5 m long x 5.5 m tall, above the lobe top.
    const x=side*(2.2+.03),zf=-11,za=-16.5,y0=13.8,y1=19.3;
    poly('atlas',[[x,y1,zf],[x,y1,za],[x,y0,za],[x,y0,zf]],[side,0,0],v=>atlasUV(ATLAS_SCRIPT,side>0?(zf-v[2])/(zf-za):(v[2]-za)/(zf-za),(v[1]-y0)/(y1-y0)));
    for(const {at} of ventral){decal(at,ATLAS_SCRIPT,[.2,.36],[-.15,.4],side);decal(at,ATLAS_PORTS,[.38,.43],[-.55,.15],side);}
  }
  yield;
  // Fin guns: one mount block per ventral fin at ~57 % span on the leading edge, two parallel barrels 1.5 m apart and
  // 0.1 L long pointing forward (3q-01, 3q-02).
  const muzzles=[];
  for(const {at,d} of ventral){
    const le=at(.47,1,0),n=[d[1],-d[0],0],c=[le[0],le[1],le[2]-.6];
    const oct=Array.from({length:8},(_,k)=>{const a=(k+.5)*Math.PI/4,r=1/Math.cos(Math.PI/8);
      const p=Math.cos(a)*r,q=Math.sin(a)*r;return [0,1,2].map(j=>c[j]+d[j]*p+n[j]*q);});
    prism('root',oct,[0,0,1],1.5);
    for(const o of [-.75,.75]){const p=[c[0]+d[0]*o,c[1]+d[1]*o,c[2]+1.2];
      lathe('guns',p,[0,0,1],[[0,.5],[.8,.5],[1,.34],[10.4,.3],[10.6,.42],[11,.42],[11.2,.01]],12);
      muzzles.push([p[0],p[1],p[2]+11]);}
  }
  yield;
  // Intake ring at the dorsal pylon's nose (3q-02 grey ring; 3q-01 dark fringe), vanes inside.
  {const c=[0,14.2,-4.8];
    lathe('hull',[c[0],c[1],c[2]-1],[0,0,1],[[0,2.2],[.2,2.75],[1.4,2.8],[2,2.5],[2.15,2.05],[1.8,1.95],[.3,1.95],[0,2.2]],20);
    lathe('vanes',[c[0],c[1],c[2]-.2],[0,0,1],[[0,1.96],[.05,.6],[.6,.01]],20);
    // Feathery dark fringe round the intake rim, the tuft at the pylon's nose in 3q-01 (about 0.03 L).
    for(let k=0;k<16;k++){const a=(k+.5)*Math.PI/8,ca=Math.cos(a),sa=Math.sin(a),p=(r,dz,da)=>[c[0]+Math.cos(a+da)*r,c[1]+Math.sin(a+da)*r,c[2]+dz];
      poly('vanes',[p(2.5,-.4,-.09),p(2.5,-.4,.09),p(3.6,1.4,.04),p(3.7,1.6,-.02)],[ca,sa,.3]);}
    for(let k=0;k<10;k++){const a=k*Math.PI/5,a2=a+.35,p=(r,an,z)=>[c[0]+Math.cos(an)*r,c[1]+Math.sin(an)*r,z];
      poly('vanes',[p(.5,a,c[2]+.2),p(1.95,a,c[2]+.2),p(1.95,a2,c[2]+1.2),p(.5,a2,c[2]+.7)],[Math.cos(a+1.7),Math.sin(a+1.7),.4]);}}

  yield;
  // Sockets for drive plumes, bow braking jets and maneuvering banks (ship-effects.js), in root metres.
  const driveSockets=[[0,0,Z(1)-.3,2.2]];
  const brakeSockets=S.map(sx=>[sx*C(0),0,Z(0)+.4,.9]);
  const maneuverBanks=[];
  for(const s of [.3,.7])for(const sx of S)maneuverBanks.push([sx*(C(s)+1.12*B(s)+.3),-(G(s)+B(s)),Z(s),1.1]);

  yield;
  // One mesh per finish.
  for(const [mat,{p,uv,ix}] of buckets){
    const data=new VertexData();data.positions=p;data.uvs=uv;data.indices=ix;data.normals=[];
    VertexData.ComputeNormals(p,ix,data.normals);
    const mesh=new Mesh(name+' '+F[mat].name,scene);data.applyToMesh(mesh);
    mesh.material=F[mat];mesh.isPickable=false;mesh.parent=root;
    yield;
  }
  root.metadata={driveSockets,maneuverBanks,brakeSockets,gunMuzzles:muzzles};
  return root;
});

import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData.js';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
import {canvasTexture,scratchLayer,blurLayer} from './hull-canvas.js';
import {paintEarthForceEmblem,paintNamePlate} from './earthforce-markings.js';

// EarthForce Artemis-class heavy frigate, built from the reference images (2026-12-04).
// References (private study copies, docs/reviews/evidence/ship-refs/artemis/): no canon CGI exists (the class comes
// from Agents of Gaming's Babylon 5 Wars line). Proportions from the dave-llamaman schematic artemis-ortho-01.png
// (1000x505; side view rows 88..212 with the bow to the right, top view rows 288..495, one scale), cross-checked
// with artemis-ortho-02.png (same layout); the stacked-slab build and the chamfered edges from the AoG miniatures
// artemis-mini-01.jpg (painted) and artemis-mini-02.jpg. Silhouettes were measured per pixel column (non-white
// pixels). Every dimension below is in ortho-01 pixels (px): x along the hull (stern left, bow right), y down the
// image (side view), lateral half-widths from the top view (centre line at row 392). Drive axis at side y=171.
//
//  feature                  reference           measured (px)                              ratio of hull (361 px)
//  hull length              side, top           bell lip x=16 .. bow face x=377            1.000 (= 76 m game length)
//  drive bells (2, abreast) side, top           x=16..37; lip r=20, neck r=15; centres +-30 0.058 long
//  bell brackets            side, top           x=31..37 above/below (y 144..152, 190..198) and outboard (+-50..56)
//  aft block                side, top           x=37..140, +-73, y 143..201 (58 tall)       0.285 long, 0.404 wide
//  aft block flank slots    side                5 columns x=42..87 (10 px pitch), rows y 147..167 and 177..197
//  twin mounts (8, x2 below) top, mini-01      boxes 12.6 px square, 5.4 tall, barrels 10.8 px: aft block x=112
//                                               +-30 (aft), plate corners x=111 +-85 and x=150 +-81, pods x=299 +-83
//                                               polish 2026-12-04: barrels 2.4 px thick, +-2.9 apart, gunmetal; a
//                                               9.2 x 8.4 px breech cap 1.2 px tall on each mount
//  bow pod lower lobe       side                polish 2026-12-04: pod bottom y=188 -> 184.4 (0.01 hull higher), so
//                                               the ventral pod mount ends on the bow keel line (y about 190)
//  wide plate (lower hull)  side, top           x=97..198, +-97 (rounded aft corners), y 158..195; widest part
//  plate taper / waist      top                 +-97 at x=198 -> +-56 at x=229; waist +-56 into the bow block
//  bow pods                 top, side           rounded lobes x=287..312 (0.75..0.82), lateral 74..92, y 160..188, on
//                                               a diagonal brace from the waist (x=252..270 at +-54 to x=289..301)
//  plate turret housings    side, top           x=140..165, lateral 70..92, dorsal (y 148..158) and ventral
//  deck box                 side, top           x=140..182, +-61, y 133..158 (rounded forward corners)
//  spine                    side, top           x=138..215, +-23, y 133..158 (rounded forward top)
//  vent deck                side, top           x=205..304, +-29, y 141..158, sloping to y=152 at x=298..304; grille
//                                               x=216..288, +-18
//  neck fittings            side, top           3 pairs x=233..280 (9 px), lateral 29..40, y 145..158
//  tower                    side, top           x=121..141 (0.29..0.345), +-14, top y=117, round forward end; windows
//                                               y 121..127; masts x=123 (to y=92) and x=128 (to y=102)
//  bow block                side, top           x=283..377, +-72 (0.40 wide) -> +-54 (0.30), top y 152 -> 155, keel
//                                               191 -> 188, lower chamfer to y=184; face leans 5.4 px forward at the top
//  rail slot                side                x=105..192, y 168..177 on the plate flank (two rails)
//  bow barrels (rail tips)  side, top           x=377..405, y 175 and 181, +-32 (top view +-28..37)
//  blue bands               side, top           x=170..196 round the plate, deck box and spine; x=342..362 on
//                                               the bow block
//  emblem / name plate      side                emblem moved to the waist flank x=236..266 (the ortho's pod spot is
//                                               too small on the lobe); plate on the
//                                               deck box flank x=143..167 (lettering left off: a class is not a name)
// Inferred (no front, rear, ventral or CGI view exists): flat underside with the plate housings mirrored below,
// the bow face plain plating, the bell glow (EarthForce red-orange, as hyperion.js), chamfered slab edges
// (miniatures), turret barrel directions where the top view is unclear (housings: forward).
// Colour: grey plating (miniature mid grey, the schematic's flat light grey toned down) with dark navy-blue bands
// (the miniature's band; the schematics' pure blue is a fan over-saturation).
const K=76/361;                                // metres per px (hull 361 px = 76 m)
const Z=px=>(px-196.5)*K, Y=py=>(171-py)*K, L=px=>px*K;
const TILE=7;                                  // plating texture repeat, metres
const BAND_EDGES=[170,196,342,362];
const inBand=z=>(z>170&&z<196)||(z>342&&z<362);
const bowW=z=>lerpTable([[283,72],[342,58.5],[362,58.5],[377,54]],z);   // bow block plan half-width, px

const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const cross=(u,w)=>[u[1]*w[2]-u[2]*w[1],u[2]*w[0]-u[0]*w[2],u[0]*w[1]-u[1]*w[0]];
const dot=(u,w)=>u[0]*w[0]+u[1]*w[1]+u[2]*w[2];
const unit=v=>{const l=Math.hypot(...v)||1;return v.map(x=>x/l);};
const lerpTable=(table,x)=>{if(x<=table[0][0])return table[0][1];
  for(let i=1;i<table.length;i++)if(x<=table[i][0]){const [x0,y0]=table[i-1],[x1,y1]=table[i];return y0+(y1-y0)*(x-x0)/(x1-x0);}
  return table.at(-1)[1];};

const finishes=new WeakMap();
function seeded(seed){return ()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);}
// Weathered plating: stacked 128 px plate columns broken at random into plates one to three rows (64 px) tall, some
// columns split in two; tones +-6 %, thin seams at two thirds of the plate tone, fine mottling blurred once as a layer, and
// soft wrapped grime (the painted miniature's even, lightly dirty grey).
function plating([r0,g0,b0],seed,grime=.1){
  return (ctx,W,H)=>{
    const r=seeded(seed),rgb=(f,a=1)=>'rgba('+[r0,g0,b0].map(c=>Math.round(Math.min(255,c*f))).join(',')+','+a+')';
    const mott=scratchLayer(W,H),m=mott.ctx;
    const seams=[];
    for(let x=0;x<W;x+=128)for(let y=0;y<H;){
      const h=64*Math.min((H-y)/64,1+Math.floor(r()*3)),split=r()<.3;
      for(const [px,pw] of split?[[x,64],[x+64,64]]:[[x,128]]){
        const f=1+(r()-.5)*.13;ctx.fillStyle=rgb(f);ctx.fillRect(px,y,pw,h);
        for(let i=0;i<pw*h/90;i++){const sz=1+r()*4;m.fillStyle=rgb(f*(1+(r()-.6)*.14),.35);m.fillRect(px+r()*pw,y+r()*h,sz*1.5,sz);}
        if(r()<.12)seams.push([rgb(f*.88,.7),px+12+r()*(pw-44),y+12,14+r()*(pw-40),h*.35]);
        seams.push([rgb(f*.66),px,y,pw,2],[rgb(f*.66),px,y,2,h]);
      }
      y+=h;
    }
    blurLayer(ctx,mott,1.5);
    for(const [c,...rect] of seams){ctx.fillStyle=c;ctx.fillRect(...rect);}
    for(let i=0;i<80;i++){
      const cx=r()*W,cy=r()*H,rad=(22+r()*24)*W/512,sy=.45+r()*.4;
      for(const ox of [-W,0,W])for(const oy of [-H,0,H]){
        const g=ctx.createRadialGradient(cx+ox,cy+oy,0,cx+ox,cy+oy,rad);
        g.addColorStop(0,'rgba(20,20,19,'+grime+')');g.addColorStop(.6,'rgba(20,20,19,'+grime*.55+')');g.addColorStop(1,'rgba(20,20,19,0)');
        ctx.save();ctx.translate(cx+ox,cy+oy);ctx.scale(1,sy);ctx.translate(-cx-ox,-cy-oy);
        ctx.fillStyle=g;ctx.fillRect(cx+ox-rad,cy+oy-rad,2*rad,2*rad);ctx.restore();
      }
    }
  };
}
// Atlas cells in canvas pixels (512 x 128, alpha-tested decals; canvas top is v=1).
const ATLAS_EMBLEM=[0,0,256,112],ATLAS_PLATE=[256,0,256,64];
function paintAtlas(ctx){ctx.clearRect(0,0,512,128);paintEarthForceEmblem(ctx,ATLAS_EMBLEM);paintNamePlate(ctx,ATLAS_PLATE);}
function artemisFinishes(scene){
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
    plating:mat('Artemis grey plating',{tex:canvasTexture(scene,'Artemis grey panels',512,512,plating([104,104,102],71),true)}),
    blue:mat('Artemis blue bands',{tex:canvasTexture(scene,'Artemis blue panels',512,512,plating([30,40,94],29,.08),true)}),
    // Recesses, slots, barrels and brackets: near-black gunmetal.
    dark:mat('Artemis dark structure',{color:'#2a2b2e',spec:.1}),
    // Deck fittings and turret housings: the schematics' mid-dark grey blocks, a step below the plating.
    fittings:mat('Artemis fittings',{tex:canvasTexture(scene,'Artemis fitting panels',256,256,plating([76,77,79],13,.06),true)}),
    // Twin mounts and the tower dish: darker panelled grey (flat colours take far more light than the plating here).
    domes:mat('Artemis turret mounts',{tex:canvasTexture(scene,'Artemis mount panels',128,128,plating([60,61,64],5,.05),true),spec:.08,power:16}),
    // Rail strips in the flank slot: bright bare metal.
    rail:mat('Artemis rails',{color:'#4c4e52',spec:.2,power:24}),
    // Vent grille on the vent deck: dark with lighter cross ribs (top view).
    grille:mat('Artemis vent grille',{tex:canvasTexture(scene,'Artemis grille',64,64,(ctx,W,H)=>{
      ctx.fillStyle='#2a2b2e';ctx.fillRect(0,0,W,H);ctx.fillStyle='#55575b';for(let x=0;x<W;x+=8)ctx.fillRect(x,0,3,H);
    },true),spec:.1}),
    // Drive bells: grey metal with darker ring ribs (side and top views).
    bells:mat('Artemis drive bells',{tex:canvasTexture(scene,'Artemis bell ribs',256,64,(ctx,W,H)=>{
      ctx.fillStyle='#6a6c72';ctx.fillRect(0,0,W,H);
      for(let x=6;x<W;x+=22){ctx.fillStyle='#4a4c52';ctx.fillRect(x,0,6,H);ctx.fillStyle='#808288';ctx.fillRect(x+6,0,2,H);}
    },false),spec:.2}),
    // Left third: exhaust glow; middle: pale window light; right: the ribbed bell throat lit by the glow.
    lights:mat('Artemis lights',{tex:canvasTexture(scene,'Artemis glow and windows',192,64,(ctx)=>{
      const g=ctx.createRadialGradient(32,32,1,32,32,32);
      g.addColorStop(0,'#ff8050');g.addColorStop(.45,'#f8502c');g.addColorStop(.8,'#e03a1e');g.addColorStop(1,'#a0200f');
      ctx.fillStyle=g;ctx.fillRect(0,0,64,64);ctx.fillStyle='#ece8de';ctx.fillRect(64,0,64,64);
      ctx.fillStyle='#a2543f';ctx.fillRect(128,0,64,64);
      for(let x=130;x<192;x+=8){ctx.fillStyle='#5e2a1f';ctx.fillRect(x,0,3,64);}
    },false),emissive:true}),
    atlas:mat('Artemis markings',{tex:canvasTexture(scene,'Artemis markings',512,128,paintAtlas,false),alpha:true}),
  };
  finishes.set(scene,materials);return materials;
}
const atlasUV=([rx,ry,rw,rh],s,t)=>[(rx+s*rw)/512,1-(ry+(1-t)*rh)/128];
const WINDOW=()=>[.5,.5];

// The model is authored in game metres (76 m hull), bow toward +Z, drive axis on the Z axis.
export function createArtemis(scene,name){
  const F=artemisFinishes(scene);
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
  // Rounded rectangle section in px [lateral, y-down]: half-width w, top and bottom edges, corner radii rt / rb with
  // n facets per corner.
  function rrect(w,top,bot,rt,rb=rt,n=2){
    const pts=[],arc=(cx,cy,r,a0)=>{for(let i=0;i<=n;i++){const a=a0+i*Math.PI/2/n;pts.push([cx+Math.cos(a)*r,cy+Math.sin(a)*r]);}};
    arc(w-rt,top+rt,rt,-Math.PI/2);arc(w-rb,bot-rb,rb,0);arc(-w+rb,bot-rb,rb,Math.PI/2);arc(-w+rt,top+rt,rt,Math.PI);
    return pts;
  }
  // Lofted solid through [z px, section px] stations (same point count, z increasing; a section point may carry its
  // own z as a third value). matOf(mid px [x,y,z],
  // outward normal) picks each facet's finish; capStart / capEnd give the end finishes.
  function loft(stations,matOf,{capStart,capEnd}={}){
    const rings=stations.map(([z,pts])=>pts.map(([x,y,zz])=>P(x,y,zz??z)));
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
        poly(matOf([mid[0]/K,171-mid[1]/K,mid[2]/K+196.5],n),q,out);
      }
    }
    if(capStart)poly(capStart,rings[0],[0,0,-1]);
    if(capEnd)poly(capEnd,rings.at(-1),[0,0,1]);
  }
  const banded=([,,z])=>inBand(z)?'blue':'plating';
  // Slab from z0 to z1: rounded-rectangle section whose end edges are rounded too (quarter-round bevel of b px in
  // 3 facets); stations are added at the blue band edges so the bands start and stop cleanly.
  function slab(z0,z1,w,top,bot,r,b,matOf=banded,cx=0){
    const sec=i=>rrect(w-i,top+i,bot-i,Math.max(.6,r-i*.6),Math.max(.6,r-i*.6)).map(([x,y])=>[x+cx,y]);
    const bev=[0,1,2,3].map(k=>{const t=k*Math.PI/6;return [b*(1-Math.sin(t)),b*(1-Math.cos(t))];});
    const mid=BAND_EDGES.filter(z=>z>z0+b&&z<z1-b).map(z=>[z,sec(0)]);
    loft([...bev.map(([i,dz])=>[z0+dz,sec(i)]),...mid,...bev.slice().reverse().map(([i,dz])=>[z1-dz,sec(i)])],matOf,{capStart:inBand(z0)?'blue':'plating',capEnd:inBand(z1)?'blue':'plating'});
  }
  // Box from px corner ranges (axis aligned).
  function box(mat,[x0,x1],[y0,y1],[z0,z1],uvf){
    const c=P((x0+x1)/2,(y0+y1)/2,(z0+z1)/2),h=[L(x1-x0)/2,L(y1-y0)/2,L(z1-z0)/2];
    for(const ax of [0,1,2])for(const s of [-1,1]){
      const u=(ax+1)%3,w=(ax+2)%3,pts=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>{const v=[...c];v[ax]+=s*h[ax];v[u]+=a*h[u];v[w]+=b*h[w];return v;});
      const out=[0,0,0];out[ax]=s;poly(mat,pts,out,uvf);
    }
  }
  const sideBox=(mat,[x0,x1],ys,zs)=>{for(const s of S)box(mat,[s*x0,s*x1].sort((a,b)=>a-b),ys,zs);};
  // Square rod between two px points, `t` px thick, open ends.
  function rod(mat,a,b,t=3){
    const A=P(...a),B=P(...b),d=unit(sub(B,A)),ref=Math.abs(d[1])<.9?[0,1,0]:[1,0,0];
    const u=unit(cross(d,ref)).map(v=>v*L(t)/2),w=unit(cross(d,u)).map(v=>v*L(t)/2);
    const c=[[1,1],[-1,1],[-1,-1],[1,-1]].map(([i,j])=>[0,1,2].map(n=>u[n]*i+w[n]*j));
    for(let k=0;k<4;k++){const c0=c[k],c1=c[(k+1)%4];
      poly(mat,[A.map((v,n)=>v+c0[n]),A.map((v,n)=>v+c1[n]),B.map((v,n)=>v+c1[n]),B.map((v,n)=>v+c0[n])],c0.map((v,n)=>v+c1[n]));}
  }
  // Smooth (shared-vertex) surface of revolution about the axis from px point `a` along unit `dir` (metre frame):
  // profile rows [distance px, radius px]; a radius under .05 px is one pole vertex.
  function smooth(mat,a,dir,profile,sides,{uvf=(t,s)=>[s*3,t*1.5],inward=false}={}){
    const A=P(...a),f=unit(dir),ref=Math.abs(f[1])<.9?[0,1,0]:[1,0,0],u=unit(cross(f,ref)),w=cross(f,u),b=bucket(mat);
    const len=profile.at(-1)[0]-profile[0][0]||1;
    const rings=profile.map(([t,r])=>{const c=A.map((v,n)=>v+f[n]*L(t));
      const add=(v,s)=>{b.p.push(...v);b.uv.push(...uvf((t-profile[0][0])/len,s));return b.p.length/3-1;};
      return r<.05?[add(c,0)]:Array.from({length:sides},(_,k)=>{const th=k*2*Math.PI/sides;
        return add(c.map((v,n)=>v+(u[n]*Math.cos(th)+w[n]*Math.sin(th))*L(r)),k/sides);});});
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
  const disc=(mat,c,r,sides,out,uvf)=>{const C=P(...c),f=unit(out),ref=Math.abs(f[1])<.9?[0,1,0]:[1,0,0],u=unit(cross(f,ref)),w=cross(f,u);
    poly(mat,Array.from({length:sides},(_,k)=>{const th=k*2*Math.PI/sides;return C.map((v,n)=>v+(u[n]*Math.cos(th)+w[n]*Math.sin(th))*L(r));}),f,uvf);};
  const ring=(mat,[x,y,z],r0,r1,sides,out)=>{for(let k=0;k<sides;k++){const a0=k*2*Math.PI/sides,a1=(k+1)*2*Math.PI/sides,at=(r,a)=>P(x+Math.cos(a)*r,y+Math.sin(a)*r,z);
    poly(mat,[at(r0,a0),at(r1,a0),at(r1,a1),at(r0,a1)],[0,0,out]);}};
  // Flat quad on a face of constant lateral |x| (px), z0..z1, y0..y1, both flanks.
  const flankQuad=(mat,x,[z0,z1],[y0,y1],uvf)=>{for(const s of S)
    poly(mat,[P(s*x,y0,z0),P(s*x,y0,z1),P(s*x,y1,z1),P(s*x,y1,z0)],[s,0,0],uvf);};
  const flatQuad=(mat,y,[z0,z1],[x0,x1],out=1,uvf)=>poly(mat,[P(x0,y,z0),P(x1,y,z0),P(x1,y,z1),P(x0,y,z1)],[0,out,0],uvf);
  const S=[-1,1];
  // Flat-topped prism: convex plan outline [lateral, z] px between px heights y0 (top) and y1 (bottom).
  function prism(mat,pts,[y0,y1]){
    poly(mat,pts.map(([x,z])=>P(x,y0,z)),[0,1,0]);poly(mat,pts.map(([x,z])=>P(x,y1,z)),[0,-1,0]);
    const c=pts.reduce((a,[x,z])=>[a[0]+x/pts.length,a[1]+z/pts.length],[0,0]);
    for(let i=0;i<pts.length;i++){const a=pts[i],b=pts[(i+1)%pts.length];
      poly(mat,[P(a[0],y0,a[1]),P(b[0],y0,b[1]),P(b[0],y1,b[1]),P(a[0],y1,a[1])],[(a[0]+b[0])/2-c[0],0,(a[1]+b[1])/2-c[1]]);}
  }

  // Drive bells: two abreast (top view centres +-30), flaring aft from a r=15 neck to a r=20 lip at x=16.
  const bells=[[-30,171],[30,171]];
  for(const [x,y] of bells){
    smooth('bells',[x,y,37],[0,0,-1],[[0,15],[6,15],[7,16.5],[9,18.5],[12,19.5],[21,20]],20,{uvf:(t,s)=>[1-t,s]});
    ring('bells',[x,y,16],17.5,20,20,-1);
    smooth('lights',[x,y,16],[0,0,1],[[0,17.5],[7,14],[15,10]],20,{inward:true,uvf:(t,s)=>[.68+t*.3,s]});
    disc('lights',[x,y,31],10.2,20,[0,0,-1],(v)=>{const C=P(x,y,31);return [(1+(v[0]-C[0])/L(10.2)*.96)/6,.5+(v[1]-C[1])/L(10.2)*.48];});
  }
  // Bell brackets: above and below each bell and outboard, on the aft block's rear face (side x=31..37).
  sideBox('dark',[25,35],[144,152],[31,37.5]);sideBox('dark',[25,35],[190,198],[31,37.5]);sideBox('dark',[49,55],[165,177],[31,37.5]);

  // Aft block: chamfered slab +-73 x 58 (side, top; slab edges from the miniatures).
  slab(37,140,73,143,201,4,4);
  // Flank slots: five columns in two rows on each flank (side view).
  for(let k=0;k<5;k++)for(const yy of [[147,167],[177,197]])flankQuad('dark',73.05,[42+k*10,47+k*10],yy);
  // Twin turret: a box mount 12.6 px square and 5.4 px tall (0.035 x 0.015 hull) standing on px height `base` (up=1
  // dorsal, -1 ventral), two barrels 10.8 px (0.03 hull) long from its face toward `face` (+1 bow, -1 stern); the
  // ortho top view and the miniature show boxy twin mounts. Every mount is mirrored below.
  // Polish 2026-12-04: the barrels are 2.4 px rods in the housing's gunmetal (the 1.5 px ones vanished from above), run from
  // inside the mount to 10.8 px clear of its face, and a raised breech cap on the mount top breaks the plain square.
  const turret=(z,x,base,up,face)=>{
    const y0=base-up*5.4;box('domes',[x-6.3,x+6.3],[Math.min(base,y0),Math.max(base,y0)],[z-6.3,z+6.3]);
    const y1=y0-up*1.2;box('fittings',[x-4.6,x+4.6],[Math.min(y0,y1),Math.max(y0,y1)],[z-4.2-face*1.2,z+4.2-face*1.2]);
    const yb=base-up*3.4;for(const o of [-2.9,2.9])rod('domes',[x+o,yb,z+face*4],[x+o,yb,z+face*17.1],2.4);
  };
  // Aft block mounts, barrels aft (side, top).
  for(const s of S){turret(112,s*30,143,1,-1);turret(112,s*30,201,-1,-1);}

  // Lower hull (the wide plate and the waist): top y=158; plan half-widths from the top view; rounded aft corners;
  // the keel steps up slightly forward. The waist runs into the bow block.
  const hullW=[[97,89],[98.5,94],[100.5,96.4],[104,97],[170,97],[196,97],[198,97],[229,56],[295,56]];
  const hullBot=z=>lerpTable([[97,195],[197,195],[201,193],[283,193],[295,191]],z);
  loft(hullW.map(([z,w])=>[z,rrect(w,158,hullBot(z),3,3)]),banded,{capStart:'plating',capEnd:'plating'});
  // Mounts at the plate's aft corners beside the aft block (top view x=105..118, lateral 77..93).
  for(const s of S){turret(111,s*85,158,1,1);turret(111,s*85,195,-1,1);}
  // Rail slot along each plate flank (side x=105..192, y 168..177) with two flat metal rails.
  flankQuad('dark',97.05,[105,192],[168,177]);
  for(const y of [170,174])flankQuad('rail',97.1,[107,190],[y,y+1.3]);
  // Plate turret housings near the outer edge, dorsal and ventral (x=140..165, lateral 70..92), each with a turret.
  sideBox('fittings',[70,92],[154,158.2],[140,165]);sideBox('fittings',[70,92],[194.8,199],[140,165]);
  for(const s of S){turret(150,s*81,154,1,1);turret(150,s*81,199,-1,1);}

  // Deck box (x=140..182, +-61, y 133..158) and spine (x=138..215, +-23), the mid band round both.
  slab(140,182,61,133,158.5,3,5);
  slab(138,215,23,133,158.5,3,6);
  // Vent deck (x=205..304, +-29, y 141..158) sloping into the bow block top; grille on top (x=216..288, +-18).
  {const vd=[[205,141],[208,141],[296,141],[300,147],[304,152]];
    const sec=(z,top)=>rrect(z<207?27.5:29,top,158.5,Math.min(4,(158.5-top)/2.2),1);
    loft(vd.map(([z,t])=>[z,sec(z,t)]),banded,{capStart:'plating'});
    flatQuad('grille',140.9,[216,288],[-18,18],1,v=>[v[2]/L(8),v[0]/L(8)]);}
  // Neck fittings: three pairs of blocks beside the vent deck (lateral 29..40, y 145..158), small blocks on the
  // plate edge (lateral 50..56), and dark panels low on the neck flank (side y 185..193).
  for(const z of [233,252,271])sideBox('fittings',[29,40],[145,158.5],[z,z+9]);
  for(const z of [184,201,214])sideBox('fittings',[50,56],[153,158.5],[z,z+7]);
  for(const z of [233,252,271])flankQuad('dark',56.05,[z,z+9],[183,192]);

  // Tower (x=121..141 = 0.29..0.345 hull, +-14, y 117..143) with a round (elliptic) forward end whose top is blue
  // (top view).
  {const tw=[[121,14],[131,14],[134,13.36],[136.5,11.7],[138.5,9.26],[140,6.1],[141,1.5]];
    loft(tw.map(([z,w])=>[z,rrect(w,117,143,Math.min(2.5,w*.8),.6)]),([,,z],n)=>z>131&&n[1]>.5?'blue':'plating',{capStart:'plating',capEnd:'plating'});
    // Bridge windows: a strip along each flank (side y 121..127).
    for(let z=122;z<=128;z+=3)flankQuad('lights',14.05,[z,z+1.6],[123,125],WINDOW);
    rod('dark',[0,118,123],[0,92,123],1.4);rod('dark',[0,118,128],[0,102,128],1.1);
    rod('dark',[0,118,135],[0,112,135],1.2);
    smooth('domes',[0,112,135],[0,1,0],[[0,5],[1,4.6],[2,3],[2.6,0]],16);}

  // Bow block: +-72 at x=283 (0.74 hull) tapering straight to +-54 at the bow; top y 152 -> 155, keel 191 -> 188
  // with a lower chamfer to y=184. The bow band x=342..362 keeps a constant width so it does not show as a frame
  // round the bow face from ahead. The bow face leans forward at the top (5.4 px = 0.015 hull overhang).
  {const zs=[283,300,320,342,362,370,373,377];
    const bt=z=>lerpTable([[283,152],[342,154],[362,154],[377,155]],z),bb=z=>lerpTable([[283,191],[342,189],[362,189],[370,188],[377,184]],z);
    const lean=y=>377+5.4*(184-y)/(184-155);
    loft(zs.map(z=>{const sec=rrect(bowW(z),bt(z),bb(z),3,3);return [z,z===377?sec.map(([x,y])=>[x,y,lean(y)]):sec];}),banded,{capStart:'plating',capEnd:'plating'});
    // Sensor box on each bow flank (side x=318..330, y 163..177).
    for(const s of S)box('fittings',[s*(bowW(330)-1),s*(bowW(318)+3)].sort((a,b)=>a-b),[163,177],[318,330]);
    // Rail muzzles: twin barrels each side out of the bow face (side y 175 and 181, top +-32) to x=405.
    for(const s of S)for(const y of [175,181])rod('dark',[s*32,y,376],[s*32,y,405],2.2);
    for(const s of S)box('fittings',[s*28,s*36].sort((a,b)=>a-b),[172,184],[377,381]);}
  // Bow pods: small rounded lobes outboard (x=287..312 = 0.75..0.82 hull, lateral 74..92, y 160..188) on a diagonal
  // brace from the waist (top view), each with a dorsal and a ventral mount, barrels forward.
  // Polish 2026-12-04: the lower lobe ends 3.6 px (0.01 hull) higher, at y=184.4, so its ventral mount sits on the
  // bow keel line in the side view instead of hanging below it.
  for(const s of S){
    slab(287,312,9,160,184.4,6,6,banded,s*83);
    prism('plating',[[s*54,252],[s*54,270],[s*76,301],[s*76,289]],[166,182]);
    turret(299,s*83,160,1,1);turret(299,s*83,184.4,-1,1);
  }

  // Markings: emblem on each waist flank (the ortho's emblem sits forward of it on the pod; the lobe is too small),
  // blank plate on the deck box flank.
  const decal=(rect,x,[z0,z1],[y0,y1])=>{for(const s of S){const xs=s*x;
    poly('atlas',[P(xs,y1,z0),P(xs,y1,z1),P(xs,y0,z1),P(xs,y0,z0)],[s,0,0],v=>atlasUV(rect,s>0?(v[2]-Z(z0))/(Z(z1)-Z(z0)):(Z(z1)-v[2])/(Z(z1)-Z(z0)),(v[1]-Y(y1))/(Y(y0)-Y(y1))));}};
  decal(ATLAS_EMBLEM,56.1,[236,266],[162,175]);
  decal(ATLAS_PLATE,61.1,[146,168],[137,142.5]);

  // Sockets for drive plumes, bow braking jets and maneuvering banks (ship-effects.js), in root metres.
  const driveSockets=bells.map(([x,y])=>[L(x),Y(y),Z(16)-.2,L(20)]);
  const brakeSockets=S.map(s=>[L(s*18),Y(165),Z(380)+.3,1.0]);
  const maneuverBanks=[];
  for(const s of S)maneuverBanks.push([s*(L(bowW(350))+.4),Y(170),Z(350),1.0],[s*(L(73)+.4),Y(172),Z(110),1.0]);
  for(const [x,y,z,d] of maneuverBanks)box('dark',[x/K-Math.sign(x)*4,x/K+Math.sign(x)*.5].sort((a,b)=>a-b),[171-y/K-d/K*.6,171-y/K+d/K*.6],[z/K+196.5-d/K,z/K+196.5+d/K]);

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

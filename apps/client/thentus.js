import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData.js';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
import {canvasTexture,scratchLayer,blurLayer} from './hull-canvas.js';

// Narn Thentus-class frigate, built from the reference images (2026-12-04).
// No CGI exists (a Babylon 5 Wars design). References (private study copies, docs/reviews/evidence/ship-refs/thentus/):
// plan from the painted miniature thentus-mini-top-01.jpg (236x177, bow left, near-overhead), cross-checked with
// thentus-mini-top-02.jpg (bow right, slightly oblique); profile from thentus-mini-side-01.jpg; blade faces, pylons
// and guns from thentus-mini-front-01.jpg; the engines from thentus-mini-rear-01.jpg. Measured on 4-5x zooms with a
// 10 px grid. Ratios are of the blade length (tip to rear corner), which is 60 m in game.
//
//  feature               reference          measured (px)                                        ratio      metres
//  blade length          top-01 / top-02    x=26..219 (193) / x=48..193 (145)                    1.000      60
//  blade inner edges     top-01 / top-02    straight, parallel to the axis: +-37.5 / +-28        .194/.187  +-11.4
//  blade plan width      top-01 / top-02    outer apex 37 px / 27 px outboard of the inner edge   .19/.18    11.1
//  outer apex            top-01 / top-02    73-75 % back from the tip (x=170 / x=88)             .73        z=-13.8
//  rear edge             top-01             apex (170,11) back in to the inner rear corner (219,45)           to +-13
//  overall width         top-01 / front-01  y=11..158 (147) / front x=79..264, inner gap .51 of it .76        45
//  blade thickness       side-01            21 px apparent at the deepest point, of which ~10 px is  ~.09     5.6 (polish: 7.2 at the apex)
//                                           the top face seen from ~24 deg above (hex-base ellipse)
//  blade section         front-01, rear-01  flat lozenge: a vertical inner face (green line, front-01), a ridge
//                                           on top and below, a sharp outer edge; two-tone facets (top-01)
//  central hull          top-01 / top-02    nose x=100 (39 % back) to x=218, flush with the blade rear .61     z=6.6..-30.2 (was -31.5)
//  hull width            top-01             +-7 px forward, +-11 px aft (x=150..210)              .057       +-3.4
//  cockpit cross         top-01, front-01   grey cross on the nose, x=103..133, fins +-17 px      .088       +-5.6
//  dorsal block          side-01            dark block x=93..109 (51..62 % back), above the hull               z=-0.6..-7.2
//  pylons                top-01             grey X: a forward strut from the blade (x=140) to the hull (x=180), a
//                                           rear plate blade x=165..205 to hull x=185..205, open triangle between
//  guns                  top-01 / top-02    two rods +-19 px / +-12.5 px, x=130..175 (54..77 % back)  .098      +-5.6, z=-2..-14.5
//  engines               rear-01            one large can on the hull's rear (r ~4 px), a dark opening at each blade's rear
//  polish 2026-12-04     review             stern: the hull narrows over its last 6 m (z -24.2..-30.2) to a r 1.5 m
//                                           can (was r 1.9, hull end -31.5, can to -33.6) whose face is flush with
//                                           the blade engines at z -31; blade depth at the apex 6.4 -> 7.2 m (side-01,
//                                           low confidence); rear pylon plate's forward edge bent forward to z -15.8
//                                           at mid-span (top-01 ">" chevron)
// Inferred: blade thickness (side-01 is a raised-angle photo; see above), the hull's height and hexagonal section
// (front-01 shows it only end-on and foreshortened), the blade engines (rear-01's far blade only), the small windows,
// the engine glow (warm orange, shared with the T'Loth) and the maneuvering banks.
// Colour: the miniatures are hobby schemes (two-tone blue, blue/white). Per the coordinator, the scheme matches the
// T'Loth rebuild so the two read as one Narn family: navy blades (T'Loth plating) with blue-grey alternate facets in
// the miniature's two-tone pattern (top-01), grey frames and pylons, a blue-grey hull with a green-grey spine strip
// and the green trim line on the blades' inner edges (side-01, top-02).
const TILE=4;                                     // plating texture repeat, metres
const XI=11.4, BW=11.1, TIP=30, APEX=-13.8, REAR=-30;  // blade inner edge, plan width, stations (metres)

const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const cross=(u,w)=>[u[1]*w[2]-u[2]*w[1],u[2]*w[0]-u[0]*w[2],u[0]*w[1]-u[1]*w[0]];
const dot=(u,w)=>u[0]*w[0]+u[1]*w[1]+u[2]*w[2];
const unit=v=>{const l=Math.hypot(...v)||1;return v.map(x=>x/l);};
const lerpTable=(table,x)=>{if(x>=table[0][0])return table[0][1];
  for(let i=1;i<table.length;i++)if(x>=table[i][0]){const [x0,y0]=table[i-1],[x1,y1]=table[i];return y0+(y1-y0)*(x-x0)/(x1-x0);}
  return table.at(-1)[1];};

const finishes=new WeakMap();
function seeded(seed){return ()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);}
// Weathered plating: stacked 128 px plate columns broken at random into plates one to three rows (64 px) tall, some
// columns split in two; tones +-6 %, thin seams, fine mottling drawn on its own canvas and blurred once, soft wrapped grime.
function plating([r0,g0,b0],seed,grime=.1){
  return (ctx,W,H)=>{
    const r=seeded(seed),rgb=(f,a=1)=>'rgba('+[r0,g0,b0].map(c=>Math.round(Math.min(255,c*f))).join(',')+','+a+')';
    const mott=scratchLayer(W,H),m=mott.ctx;
    const seams=[];
    for(let x=0;x<W;x+=128)for(let y=0;y<H;){
      const h=64*Math.min((H-y)/64,1+Math.floor(r()*3)),split=r()<.3;
      for(const [px,pw] of split?[[x,64],[x+64,64]]:[[x,128]]){
        const f=1+(r()-.5)*.12;ctx.fillStyle=rgb(f);ctx.fillRect(px,y,pw,h);
        for(let i=0;i<pw*h/90;i++){const sz=1+r()*4;m.fillStyle=rgb(f*(1+(r()-.6)*.14),.35);m.fillRect(px+r()*pw,y+r()*h,sz*1.5,sz);}
        if(r()<.12)seams.push([rgb(f*.88,.7),px+12+r()*(pw-44),y+12,14+r()*(pw-40),h*.35]);
        seams.push([rgb(f*.7),px,y,pw,2],[rgb(f*.7),px,y,2,h]);
      }
      y+=h;
    }
    blurLayer(ctx,mott,1.5);
    for(const [c,...rect] of seams){ctx.fillStyle=c;ctx.fillRect(...rect);}
    for(let i=0;i<80;i++){
      const cx=r()*W,cy=r()*H,rad=(22+r()*24)*W/512,sy=.45+r()*.4;
      for(const ox of [-W,0,W])for(const oy of [-H,0,H]){
        const g=ctx.createRadialGradient(cx+ox,cy+oy,0,cx+ox,cy+oy,rad);
        g.addColorStop(0,'rgba(14,16,18,'+grime+')');g.addColorStop(.6,'rgba(14,16,18,'+grime*.55+')');g.addColorStop(1,'rgba(14,16,18,0)');
        ctx.save();ctx.translate(cx+ox,cy+oy);ctx.scale(1,sy);ctx.translate(-cx-ox,-cy-oy);
        ctx.fillStyle=g;ctx.fillRect(cx+ox-rad,cy+oy-rad,2*rad,2*rad);ctx.restore();
      }
    }
  };
}
function thentusFinishes(scene){
  if(finishes.has(scene))return finishes.get(scene);
  const mat=(label,{tex,color,spec=.12,power=24,emissive}={})=>{
    const m=new StandardMaterial(label,scene);
    if(tex)m.diffuseTexture=tex;if(color)m.diffuseColor=Color3.FromHexString(color);
    m.specularColor=new Color3(spec,spec,spec);m.specularPower=power;
    if(emissive){m.emissiveTexture=tex;m.diffuseColor=Color3.Black();m.disableLighting=true;}
    return m;
  };
  const materials={
    // Blade facets in the miniature's two tones (top-01), in the T'Loth's navy family.
    navy:mat('Thentus navy plating',{tex:canvasTexture(scene,'Thentus navy panels',512,512,plating([39,53,68],41),true)}),
    blue:mat('Thentus blue-grey plating',{tex:canvasTexture(scene,'Thentus blue-grey panels',512,512,plating([80,98,118],57,.09),true)}),
    hull:mat('Thentus hull plating',{tex:canvasTexture(scene,'Thentus hull panels',512,512,plating([66,78,92],23),true)}),
    // Inner blade faces and pylons: the grey frame (top-01's grey pylons and inner edge strip).
    frame:mat('Thentus grey frame',{tex:canvasTexture(scene,'Thentus frame panels',512,512,plating([70,74,80],67,.08),true)}),
    // Cockpit cross: light steel, so it reads on the nose as the miniatures' pale cross does (top-01, front-01).
    steel:mat('Thentus steel cross',{tex:canvasTexture(scene,'Thentus steel panels',256,256,plating([104,108,114],83,.06),true)}),
    spine:mat('Thentus green-grey spine',{tex:canvasTexture(scene,'Thentus spine panels',256,256,plating([72,86,74],29,.08),true)}),
    green:mat('Thentus green trim',{color:'#2c4a37',spec:.08}),
    dark:mat('Thentus dark recesses',{color:'#1b1f23',spec:.08}),
    engine:mat('Thentus gunmetal',{tex:canvasTexture(scene,'Thentus gunmetal panels',256,256,plating([60,63,66],19,.08),true),spec:.18}),
    // Left: engine glow (warm orange, the T'Loth's); right: pale window light.
    lights:mat('Thentus lights',{tex:canvasTexture(scene,'Thentus glow and windows',128,64,(ctx)=>{
      const g=ctx.createRadialGradient(32,32,1,32,32,32);
      g.addColorStop(0,'#fff0c0');g.addColorStop(.4,'#ffb050');g.addColorStop(.8,'#f07020');g.addColorStop(1,'#a03810');
      ctx.fillStyle=g;ctx.fillRect(0,0,64,64);ctx.fillStyle='#e9e0cc';ctx.fillRect(64,0,64,64);
    },false),emissive:true}),
  };
  finishes.set(scene,materials);return materials;
}
const WINDOW=()=>[.75,.5];

// Blade plan offset outboard of the inner edge, and thickness, against z (metres).
const bladeW=z=>lerpTable([[TIP,.05],[APEX,BW],[REAR,1.6]],z);
const bladeT=z=>lerpTable([[TIP,.2],[0,5.6],[APEX,7.2],[REAR,4]],z);   // polish 2026-12-04: +.8 m at the apex
// Section centre height: the keel line runs flatter than the top line, so the bow tip sits low (side-01).
const bladeY=z=>(bladeT(z)/2-3.2)*.6;
// Facet tone pattern along the blade (top-01: light and dark facets alternate along each blade, inner and outer swapped).
const BLADE_Z=[TIP,24,18,12,6,1,-4,-9,APEX,-18,-22,-26,REAR];
const TONE_EDGES=[12,-1,APEX,-22];
// Central hull stations [z, half-width, top, bottom] (top-01 plan; height inferred).
// Polish 2026-12-04: the last 6 m (z -24.2..-30.2) narrow to the small stern can, ending flush with the blade corners.
const HULL=[[6.6,.15,.5,.1],[4,1.4,1.7,-1.2],[0,2.2,2.6,-2],[-6,2.6,3,-2.5],[-14,3.3,3.3,-2.9],[-24.2,3.4,3.3,-2.9],[-27.5,2.6,2.5,-2.1],[-30.2,1.75,1.75,-1.4]];
const hullAt=z=>[1,2,3].map(i=>lerpTable(HULL.map(r=>[r[0],r[i]]),z));

// The model is authored in game metres (60 m blades, 65 m overall), bow toward +Z.
export function createThentus(scene,name){
  const F=thentusFinishes(scene);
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
    if(Math.hypot(...n)<1e-8)return;
    n=unit(n);const facing=dot(n,out)>=0,nOut=facing?n:n.map(x=>-x);
    const b=bucket(mat),base=b.p.length/3;
    for(const v of pts){b.p.push(...v);b.uv.push(...uvf(v,nOut));}
    for(let i=1;i<pts.length-1;i++)b.ix.push(...(facing?[base,base+i+1,base+i]:[base,base+i,base+i+1]));
  }
  // Faceted solid through rings of 3D points (same count); matOf(ring index, edge index, normal, triangle) picks each
  // triangle's finish.
  function loft(rings,matOf,{capStart,capEnd}={}){
    for(let i=1;i<rings.length;i++){
      const A=rings[i-1],B=rings[i],N=A.length;
      const c=[...A,...B].reduce((s,v)=>s.map((x,j)=>x+v[j]/(2*N)),[0,0,0]);
      for(let k=0;k<N;k++){
        const q=[A[k],A[(k+1)%N],B[(k+1)%N],B[k]],mid=q.reduce((s,v)=>s.map((x,j)=>x+v[j]/4),[0,0,0]);
        const out=sub(mid,c);out[2]*=.2;
        let n=unit(cross(sub(q[2],q[0]),sub(q[3],q[1])));if(dot(n,out)<0)n=n.map(x=>-x);
        // Degenerate quads (a collapsed edge) split into triangles.
        const tris=[[q[0],q[1],q[2]],[q[0],q[2],q[3]]];
        for(const t of tris)poly(matOf(i,k,n,t),t,n);
      }
    }
    const cap=(mat,pts,out)=>{const N=pts.length,c=pts.reduce((s,v)=>s.map((x,j)=>x+v[j]/N),[0,0,0]);
      for(let k=0;k<N;k++)poly(mat,[c,pts[k],pts[(k+1)%N]],out);};
    if(capStart)cap(capStart,rings[0],[0,0,1]);
    if(capEnd)cap(capEnd,rings.at(-1),[0,0,-1]);
  }
  // Smooth surface of revolution about the axis from point `a` along `dir`: profile rows [distance, radius].
  function smooth(mat,a,dir,profile,sides,{uvf=(t,s)=>[s*3,t*1.5],inward=false}={}){
    const f=unit(dir),ref=Math.abs(f[1])<.9?[0,1,0]:[1,0,0],u=unit(cross(f,ref)),w=cross(f,u),b=bucket(mat);
    const len=profile.at(-1)[0]-profile[0][0]||1;
    const rings=profile.map(([t,r])=>{const c=a.map((v,n)=>v+f[n]*t);
      const add=(v,s)=>{b.p.push(...v);b.uv.push(...uvf((t-profile[0][0])/len,s));return b.p.length/3-1;};
      return r<.02?[add(c,0)]:Array.from({length:sides},(_,k)=>{const th=k*2*Math.PI/sides;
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
  // Slab between a top and a bottom outline (same point count, convex, listed in order): flat faces all round.
  function slab(mat,top,bot,sideMat=mat){
    const N=top.length,c=[...top,...bot].reduce((s,v)=>s.map((x,j)=>x+v[j]/(2*N)),[0,0,0]);
    const fan=(pts,out)=>{const c0=pts.reduce((t,v)=>t.map((x,j)=>x+v[j]/N),[0,0,0]);for(let k=0;k<N;k++)poly(mat,[c0,pts[k],pts[(k+1)%N]],out);};
    fan(top,[0,1,0]);fan(bot,[0,-1,0]);
    for(let k=0;k<N;k++){const q=[top[k],top[(k+1)%N],bot[(k+1)%N],bot[k]],m=q.reduce((s,v)=>s.map((x,j)=>x+v[j]/4),[0,0,0]);
      poly(sideMat,q,sub(m,c));}
  }
  const box=(mat,[x0,x1],[y0,y1],[z0,z1])=>slab(mat,[[x0,y1,z0],[x1,y1,z0],[x1,y1,z1],[x0,y1,z1]],[[x0,y0,z0],[x1,y0,z0],[x1,y0,z1],[x0,y0,z1]]);
  const S=[-1,1];

  // Blades: flat lozenge section (inner face, ridge top and bottom at 32 % of the plan width, sharp outer edge).
  // Edges: 0 inner-top facet, 1 outer-top, 2 outer-bottom, 3 inner-bottom, 4 inner face.
  const bladeSec=(z,s)=>{const w=bladeW(z),t=bladeT(z),yc=bladeY(z);
    return [[0,.45*t],[.32*w,.5*t],[w,0],[.32*w,-.5*t],[0,-.45*t]].map(([u,v])=>[s*(XI+u),yc+v,z]);};
  for(const s of S){
    const rings=BLADE_Z.map(z=>bladeSec(z,s));
    loft(rings,(i,k,n,tri)=>{
      if(k===4)return 'frame';
      // Tone boundaries run diagonally across the blade (top-01's triangular facets): classify each triangle by its centre.
      const z=tri.reduce((t,v)=>t+v[2]/3,0),u=tri.reduce((t,v)=>t+Math.abs(v[0])/3,0)-XI,seg=TONE_EDGES.filter(e=>z<e+.9*u-3).length;
      const outer=k===1||k===2;
      return (seg%2===0)===outer?'blue':'navy';
    },{capEnd:'dark'});
    // Green trim line along the top of the inner face, from mid-blade to near the tip (side-01, top-02).
    for(let i=1;i<BLADE_Z.length;i++){const z0=BLADE_Z[i-1],z1=BLADE_Z[i];if(z1<-6||z0>27)continue;
      const za=Math.min(z0,27),zb=Math.max(z1,-6),x=s*(XI-.04),y=z=>bladeY(z)+.45*bladeT(z);
      poly('green',[[x,y(za),za],[x,y(zb),zb],[x,y(zb)-.45,zb],[x,y(za)-.45,za]],[-s,0,0]);}
    // Blade engine: a short can in the rear face's inner corner, glowing aft (rear-01's dark opening; inferred).
    const ex=s*(XI+.8);
    smooth('engine',[ex,bladeY(REAR),REAR+.4],[0,0,-1],[[0,.8],[1.2,.8],[1.5,.72]],16);
    disc('lights',[ex,bladeY(REAR),REAR-.95],.62,16,[0,0,-1],(v)=>[(1+(v[0]-ex)/.62*.96)/4,.5+(v[1]-bladeY(REAR))/.62*.48]);
  }

  // Central hull: hexagonal section, pointed nose at 39 % of the blade length, blunt rear past the blades.
  const hullSec=z=>{const [w,t,b]=hullAt(z);return [[.55*w,t],[w,(t+b)*.45],[.6*w,b],[-.6*w,b],[-w,(t+b)*.45],[-.55*w,t]].map(([x,y])=>[x,y,z]);};
  const HZ=HULL.map(r=>r[0]);
  loft(HZ.map(hullSec),()=>'hull',{capStart:'hull',capEnd:'engine'});
  // Green-grey spine strip on the hull's top (the T'Loth's green spine; top-01's light dorsal stripe).
  {const zs=[-6,-14,-24.2,-27.5];
    loft(zs.map(z=>{const [w,t]=hullAt(z),h=.55*w*.75;return [[h,t-.05,z],[h*.8,t+.35,z],[-h*.8,t+.35,z],[-h,t-.05,z]];}),()=>'spine',{capStart:'spine',capEnd:'spine'});}
  // Cockpit cross: a steel-grey plate through the nose with swept side fins (top-01 x=103..133, front-01 "anchor").
  {const y0=-.95,y1=.35,pl=[[0,6.9],[2.2,3.4],[5.6,1.2],[5.3,.1],[2.6,-.4],[2.4,-1.6],[-2.4,-1.6],[-2.6,-.4],[-5.3,.1],[-5.6,1.2],[-2.2,3.4]];
    slab('steel',pl.map(([x,z])=>[x,y1,z]),pl.map(([x,z])=>[x*.96,y0,z]),'frame');}
  // Dorsal bridge block above the hull (side-01 dark block, 51..62 % back), raked front, a row of pale windows.
  {const z0=-7.2,z1=-.6,top=5.1,[,t0]=hullAt(z0),[,t1]=hullAt(z1);
    slab('navy',[[-1.5,top,z0],[1.5,top,z0],[1.5,top,z1-1.4],[-1.5,top,z1-1.4]],[[-1.9,t0-.2,z0],[1.9,t0-.2,z0],[1.9,t1-.2,z1],[-1.9,t1-.2,z1]],'navy');
    for(const s of S)for(let z=-6.3;z<-2.4;z+=.9){const x=s*1.68;
      poly('lights',[[x,4.3,z],[x,4.3,z+.4],[x,4.55,z+.4],[x,4.55,z]],[s,.2,0],WINDOW);}}
  // Small lit windows along the hull flanks (inferred).
  for(const s of S)for(let z=-24;z<=-10;z+=1.6){const [w,t,b]=hullAt(z),y=(t+b)*.45+.5,x=s*(w-(w-.55*w)*.5/(t-(t+b)*.45)+.03);
    poly('lights',[[x,y,z],[x,y,z+.5],[x,y+.25,z+.5],[x,y+.25,z]],[s,.3,0],WINDOW);}
  // Main engine: one can on the hull's rear (rear-01), glowing aft. Polish 2026-12-04: r 1.9 -> 1.5, its rear face
  // flush with the blade engines (z -31).
  const CY=.17;
  smooth('engine',[0,CY,-29.9],[0,0,-1],[[0,1.5],[.85,1.5],[1.1,1.38]],20);
  smooth('dark',[0,CY,-31],[0,0,1],[[0,1.38],[.45,1.18]],20,{inward:true});
  disc('lights',[0,CY,-30.55],1.18,20,[0,0,-1],(v)=>[(1+v[0]/1.18*.96)/4,.5+(v[1]-CY)/1.18*.48]);

  // Pylons (top-01 grey X): a forward strut from the blade's inner face (z -5..-8) to the hull side (z -15..-18),
  // and a rear plate from the blade (z -18..-27) to the hull (z -20..-27), an open triangle between.
  for(const s of S){
    const hx=z=>s*(hullAt(z)[0]-.2),bx=s*(XI+.2);
    const strut=[[bx,-5],[bx,-8.2],[hx(-18),-18],[hx(-15),-15]];
    slab('frame',strut.map(([x,z])=>[x,.7,z]),strut.map(([x,z])=>[x,-.8,z]));
    // Polish 2026-12-04: the rear plate's forward edge is bent forward at mid-span (to z -15.8), so each side reads
    // as a ">" chevron from above (top-01).
    const plate=[[bx,-18],[bx,-27],[hx(-27),-27],[hx(-20),-20],[(bx+hx(-17.5))/2,-15.8]];
    slab('frame',plate.map(([x,z])=>[x,.6,z]),plate.map(([x,z])=>[x,-.7,z]));
    // Gun: a barrel lying forward from a housing on the strut (top-01 rods +-19 px; front-01 hangs them low).
    const gx=s*5.6,gz=-15+(5.6-hullAt(-15)[0])/(XI-hullAt(-15)[0])*10;   // strut's forward edge at the gun
    box('engine',[gx-.65,gx+.65],[-1.55,-.25],[gz-3.4,gz+.6]);
    const lb=-2-(gz+.6);
    smooth('dark',[gx,-.9,gz+.6],[0,0,1],[[0,.34],[lb-.6,.34],[lb-.6,.5],[lb,.5],[lb,.2]],12);
  }

  // Sockets for drive plumes, bow braking jets and maneuvering banks (ship-effects.js), in root metres.
  const driveSockets=[[0,CY,-31.1,1.4],...S.map(s=>[s*(XI+.8),bladeY(REAR),REAR-1.3,.7])];
  const brakeSockets=S.map(s=>[s*1.9,.3,3.2,.7]);
  const maneuverBanks=[];
  for(const s of S)maneuverBanks.push([s*(hullAt(-24)[0]+.3),0,-24,.8],[s*(XI+bladeW(APEX)+.2),bladeY(APEX),APEX,.8],[s*(XI+bladeW(10)*.95+.1),bladeY(10),10,.6]);
  for(const [x,y,z,d] of maneuverBanks){const sx=Math.sign(x);box('dark',[x-sx*1.2,x+sx*.1].sort((a,b)=>a-b),[y-d*.5,y+d*.5],[z-d,z+d]);}

  for(const [mat,{p,uv,ix}] of buckets){
    const data=new VertexData();data.positions=p;data.uvs=uv;data.indices=ix;data.normals=[];
    VertexData.ComputeNormals(p,ix,data.normals);
    const mesh=new Mesh(name+' '+F[mat].name,scene);data.applyToMesh(mesh);
    mesh.material=F[mat];mesh.isPickable=false;mesh.parent=root;
  }
  root.metadata={driveSockets,maneuverBanks,brakeSockets};
  return root;
}

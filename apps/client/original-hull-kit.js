import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData.js';
import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
import {canvasTexture,scratchLayer,blurLayer} from './hull-canvas.js';

// Shared builder and finishes for the game's own player hulls (Meridian shuttle, Kestrel escort and its raider
// conversion, Frontier cargo lighter), polished 2026-12-04 to the B5 civilian look: built rather than styled, grey and
// grey-white plate columns, dark structure at the joints, muted accents, small pale windows, pale blue-white drives.
// Each hull module builds template meshes once per factory; createShuttleFactory clones them per pilot.

const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const cross=(u,w)=>[u[1]*w[2]-u[2]*w[1],u[2]*w[0]-u[0]*w[2],u[0]*w[1]-u[1]*w[0]];
const dot=(u,w)=>u[0]*w[0]+u[1]*w[1]+u[2]*w[2];
const unit=v=>{const l=Math.hypot(...v)||1;return v.map(x=>x/l);};
export function seeded(seed){return ()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);}

const TILE=4; // plating repeat in metres: four plate columns, so plates are about a metre wide on every hull

// Weathered plating (lessons 1 and 8): stacked plate columns broken at random into plates of one to three rows, thin
// low-contrast seams, fine speckle blurred once, faint grime streaks. Each plate takes its base tone from the palette
// (one entry for a plain finish; several mismatched paints for the raider conversion).
function plating(palette,seed,{grime=.08,columns=4,spread=.1}={}){
  return (ctx,W,H)=>{
    const r=seeded(seed),rgb=([r0,g0,b0],f,a=1)=>'rgba('+[r0,g0,b0].map(c=>Math.round(Math.min(255,c*f))).join(',')+','+a+')';
    const cw=W/columns,row=cw/2,mott=scratchLayer(W,H),m=mott.ctx,seams=[];
    for(let x=0;x<W;x+=cw)for(let y=0;y<H;){
      const h=Math.min(H-y,row*(1+Math.floor(r()*3)));
      for(const [px,pw] of r()<.3?[[x,cw/2],[x+cw/2,cw/2]]:[[x,cw]]){
        const base=palette[Math.floor(r()*palette.length)],f=1+(r()-.5)*spread;
        ctx.fillStyle=rgb(base,f);ctx.fillRect(px,y,pw,h);
        for(let i=0;i<pw*h/220;i++){const s=1+r()*1.5;m.fillStyle=rgb(base,f*(1+(r()-.6)*.08),.25);m.fillRect(px+r()*pw,y+r()*h,s*1.4,s);}
        seams.push([px,y,pw,h,f,base]);
      }
      y+=h;
    }
    blurLayer(ctx,mott,2);
    for(const [px,y,pw,h,f,base] of seams){ctx.fillStyle=rgb(base,f*.72,.7);ctx.fillRect(px,y,pw,1.5);ctx.fillRect(px,y,1.5,h);}
    const fine=scratchLayer(W,H),q=fine.ctx;
    for(let i=0;i<W*H/90;i++){q.fillStyle='rgba(22,20,18,'+(.04+r()*.07)+')';q.fillRect(r()*W,r()*H,1+r()*2,1+r()*1.5);}
    blurLayer(ctx,fine,.7);
    for(let i=0;i<90;i++){
      const x=r()*W,y=r()*H,len=(30+r()*140)*W/512,th=1+r()*1.5,alpha=grime*(.35+r()*.5);
      for(const ox of [0,-W]){const g=ctx.createLinearGradient(x+ox,0,x+ox+len,0);
        g.addColorStop(0,'rgba(24,22,20,0)');g.addColorStop(.25,'rgba(24,22,20,'+alpha+')');g.addColorStop(1,'rgba(24,22,20,0)');
        ctx.fillStyle=g;ctx.fillRect(x+ox,y,len,th);}
    }
  };
}

// Markings atlas, 512 x 256 (canvas top is v=1). Rects are [x, y, w, h] in pixels.
export const ATLAS={
  hazard:[0,0,256,32],        // yellow-black hazard strip
  grille:[256,0,128,64],      // dark slatted vent grille
  raiderTrim:[384,0,128,32],  // crude red trim with ragged edges
  regMeridian:[0,32,256,32],  // registry: faded blue line stripe and a small code
  regKestrel:[0,64,256,32],
  regFrontier:[0,96,256,32],
  cargoDoor:[256,64,128,128], // cargo door: plate with a hazard border and a centre seam
};
export const REGISTRY={regMeridian:'CV-1650',regKestrel:'ESC-418',regFrontier:'FCL-773'};
function paintAtlas(ctx){
  ctx.fillStyle='#8c8a84';ctx.fillRect(0,0,512,256);
  const stripes=([x,y,w,h],yellow='#b99a3a',ink='#2a2724',step=24)=>{
    ctx.save();ctx.beginPath();ctx.rect(x,y,w,h);ctx.clip();
    ctx.fillStyle=yellow;ctx.fillRect(x,y,w,h);ctx.fillStyle=ink;
    for(let s=-h;s<w;s+=step){ctx.beginPath();ctx.moveTo(x+s,y+h);ctx.lineTo(x+s+step/2,y+h);ctx.lineTo(x+s+step/2+h,y);ctx.lineTo(x+s+h,y);ctx.fill();}
    ctx.restore();
  };
  stripes(ATLAS.hazard);ctx.fillStyle='rgba(30,28,26,.8)';ctx.fillRect(0,0,256,2);ctx.fillRect(0,30,256,2);
  // Grille: dark recess with lighter slats.
  {const [x,y,w,h]=ATLAS.grille;ctx.fillStyle='#1d1e20';ctx.fillRect(x,y,w,h);
    for(let i=0;i<8;i++){ctx.fillStyle='#4a4b4c';ctx.fillRect(x+6+i*15.25,y+4,6,h-8);ctx.fillStyle='#5f5f5d';ctx.fillRect(x+6+i*15.25,y+4,2,h-8);}}
  // Raider trim: dull red with ragged, brushed edges (painted on by hand).
  {const [x,y,w,h]=ATLAS.raiderTrim,r=seeded(77);ctx.fillStyle='#6f2a22';ctx.fillRect(x,y+4,w,h-8);
    for(let i=0;i<w;i+=3){const a=r()*5,b=r()*5;ctx.fillRect(x+i,y+4-a,3,a);ctx.fillRect(x+i,y+h-4,3,b);}
    ctx.fillStyle='rgba(40,20,18,.35)';for(let i=0;i<40;i++)ctx.fillRect(x+r()*w,y+6+r()*(h-12),2+r()*8,1);}
  // Registries: plating-tone plate, a faded blue line stripe and a small muted dark code.
  for(const key of ['regMeridian','regKestrel','regFrontier']){
    const [x,y,w,h]=ATLAS[key];
    ctx.fillStyle='#6b7f8f';ctx.fillRect(x,y+4,w*.46,h-8);
    ctx.fillStyle='rgba(40,46,52,.55)';ctx.fillRect(x,y+4,w*.46,1);ctx.fillRect(x,y+h-5,w*.46,1);
    ctx.fillStyle='#3e3e3c';ctx.font='bold 18px sans-serif';ctx.textBaseline='middle';ctx.fillText(REGISTRY[key],x+w*.5,y+h/2+1);
  }
  // Cargo door: darker plate, centre seam, hinge line and a thin hazard border.
  {const [x,y,w,h]=ATLAS.cargoDoor;stripes([x,y,w,h],'#b99a3a','#2a2724',16);
    ctx.fillStyle='#6c6a65';ctx.fillRect(x+8,y+8,w-16,h-16);
    ctx.fillStyle='rgba(30,30,30,.7)';ctx.fillRect(x+w/2-1,y+8,2,h-16);ctx.fillRect(x+8,y+h/2-1,w-16,1);
    ctx.fillStyle='rgba(255,255,255,.12)';ctx.fillRect(x+8,y+8,w-16,1);
    for(const dx of [.25,.75])for(const dy of [.3,.7]){ctx.fillStyle='#4b4a46';ctx.fillRect(x+w*dx-5,y+h*dy-3,10,6);}}
}
export const atlasUV=([rx,ry,rw,rh],s,t)=>[(rx+s*rw)/512,1-(ry+(1-t)*rh)/256];

const finishCache=new WeakMap();
// Per-scene shared materials. Textures are painted on CPU scratch canvases (hull-canvas.js) and built lazily.
export function originalFinishes(scene){
  if(finishCache.has(scene))return finishCache.get(scene);
  const mat=(label,{tex,color,spec=.1,power=24,emissive}={})=>{
    const m=new StandardMaterial(label,scene);
    if(tex)m.diffuseTexture=tex;if(color)m.diffuseColor=Color3.FromHexString(color);
    m.specularColor=new Color3(spec,spec,spec);m.specularPower=power;
    if(emissive){m.emissiveColor=Color3.FromHexString(emissive);m.diffuseColor=Color3.Black();m.disableLighting=true;}
    return m;
  };
  const plate=(label,palette,seed,size=512,opts)=>mat(label,{tex:canvasTexture(scene,label+' panels',size,size,plating(palette,seed,opts),true)});
  const F={
    hull:plate('Civil hull plating',[[142,141,136]],11,512,{grime:.08,spread:.07}),
    grey:plate('Civil grey plating',[[114,113,109]],23,512,{grime:.1,spread:.07}),
    belly:plate('Civil belly plating',[[84,84,82]],5,256,{grime:.12,spread:.07}),
    blue:plate('Civil faded blue plating',[[86,100,114]],31,256,{grime:.1}),
    ochre:plate('Civil ochre plating',[[124,108,80]],37,256,{grime:.12}),
    rust:plate('Civil rust plating',[[108,84,72]],41,256,{grime:.14}),
    // Raider conversion: a grimy dark grey hull with mismatched salvaged panels (rust, primer olive, dull red, bare
    // plate) in big two-metre columns, so it reads as patched rather than camouflaged.
    patched:plate('Raider patched plating',[...Array(7).fill([98,98,94]),[108,80,66],[92,94,80],[104,60,52],[132,130,124]],53,512,{grime:.18,columns:2,spread:.08}),
    trim:mat('Raider red trim',{color:'#57201b',spec:.04}),
    dark:mat('Civil dark structure',{color:'#2b2c2e',spec:.06}),
    machinery:mat('Civil machinery',{color:'#45474a',spec:.15}),
    ceramic:mat('Civil drive bells',{color:'#8a8780',spec:.25,power:40}),
    glass:mat('Civil cockpit glazing',{color:'#142430',spec:.4,power:64}),
    atlas:mat('Civil markings',{tex:canvasTexture(scene,'Civil markings atlas',512,256,paintAtlas,false)}),
    windows:mat('Civil lit windows',{emissive:'#c9c4ae'}),
    glow:mat('Civil drive glow',{emissive:'#cfe4ff'}),
    navRed:mat('Civil nav red',{emissive:'#d8463a'}),
    navGreen:mat('Civil nav green',{emissive:'#4fd06a'}),
  };
  finishCache.set(scene,F);return F;
}

// Collects faces into one bucket per material; build() turns them into one mesh per material.
export function hullBuilder(){
  const buckets=new Map();
  const bucket=mat=>{if(!buckets.has(mat))buckets.set(mat,{p:[],uv:[],ix:[]});return buckets.get(mat);};
  const planar=(v,n)=>{const ax=Math.abs(n[0]),ay=Math.abs(n[1]),az=Math.abs(n[2]);
    return ay>=ax&&ay>=az?[v[0]/TILE,v[2]/TILE]:ax>=az?[v[2]/TILE,v[1]/TILE]:[v[0]/TILE,v[1]/TILE];};
  // Flat convex polygon whose front faces `out`; uvs optional (one [u,v] per point).
  function poly(mat,pts,out,uvs){
    let n=[0,0,0];
    for(let i=0;i<pts.length;i++){const a=pts[i],c=pts[(i+1)%pts.length];
      n[0]+=(a[1]-c[1])*(a[2]+c[2]);n[1]+=(a[2]-c[2])*(a[0]+c[0]);n[2]+=(a[0]-c[0])*(a[1]+c[1]);}
    if(Math.hypot(...n)<1e-9)return;
    n=unit(n);const facing=dot(n,out)>=0,nOut=facing?n:n.map(x=>-x);
    const b=bucket(mat),base=b.p.length/3;
    pts.forEach((v,i)=>{b.p.push(...v);b.uv.push(...(uvs?uvs[i]:planar(v,nOut)));});
    for(let i=1;i<pts.length-1;i++)b.ix.push(...(facing?[base,base+i+1,base+i]:[base,base+i,base+i+1]));
  }
  // Axis-aligned box from metre ranges; skip lists faces to leave open ('-x','+y', ...).
  function box(mat,[x0,x1],[y0,y1],[z0,z1],skip=[]){
    const c=[(x0+x1)/2,(y0+y1)/2,(z0+z1)/2],h=[(x1-x0)/2,(y1-y0)/2,(z1-z0)/2];
    for(const ax of [0,1,2])for(const s of [-1,1]){
      if(skip.includes((s<0?'-':'+')+'xyz'[ax]))continue;
      const u=(ax+1)%3,w=(ax+2)%3,pts=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>{const v=[...c];v[ax]+=s*h[ax];v[u]+=a*h[u];v[w]+=b*h[w];return v;});
      const out=[0,0,0];out[ax]=s;poly(mat,pts,out);
    }
  }
  // Chamfered prism lofted through sections [z, halfWidth, yBottom, yTop, chamfer, xCentre?]. Faces go round from the
  // top (0 top, 1 upper right chamfer, 2 right, 3 lower right, 4 bottom, 5 lower left, 6 left, 7 upper left); mats is
  // one material, an array of 8, or (face, segment) => material. caps: [aft, fore] materials or null to leave open.
  function octagon([z,w,b,t,c=.4,x0=0]){
    const cc=Math.min(c,w*.45,(t-b)*.45);
    return [[-w+cc,t],[w-cc,t],[w,t-cc],[w,b+cc],[w-cc,b],[-w+cc,b],[-w,b+cc],[-w,t-cc]].map(([x,y])=>[x+x0,y,z]);
  }
  function prism(mats,sections,{caps=[undefined,undefined]}={}){
    const pick=typeof mats==='function'?mats:Array.isArray(mats)?(k=>mats[k]):(()=>mats);
    const loops=sections.map(octagon);
    const centre=(s)=>[s[5]??0,(s[2]+s[3])/2,s[0]];
    for(let r=1;r<loops.length;r++)for(let k=0;k<8;k++){
      const j=(k+1)%8,q=[loops[r-1][k],loops[r-1][j],loops[r][j],loops[r][k]];
      const mid=q.reduce((a,v)=>a.map((x,i)=>x+v[i]/4),[0,0,0]),cA=centre(sections[r-1]),cB=centre(sections[r]);
      const axis=[(cA[0]+cB[0])/2,(cA[1]+cB[1])/2,mid[2]],out=sub(mid,axis);out[2]=0;
      poly(pick(k,r-1),q,out);
    }
    const [aft,fore]=caps,fallback=pick(0,0);
    if(aft!==null)poly(aft??fallback,loops[0],[0,0,-1]);
    if(fore!==null)poly(fore??fallback,loops.at(-1),[0,0,1]);
    return loops;
  }
  // Surface of revolution about the axis through A along dir: profile rows [t, r, mat?]; a row's mat finishes the
  // segment that ends at it.
  function lathe(mat,A,dir,profile,sides=16){
    const f=unit(dir),ref=Math.abs(f[1])<.9?[0,1,0]:[1,0,0],u=unit(cross(f,ref)),w=cross(f,u);
    const at=(t,r,k)=>{const th=k*2*Math.PI/sides;return A.map((v,n)=>v+f[n]*t+(u[n]*Math.cos(th)+w[n]*Math.sin(th))*r);};
    for(let i=1;i<profile.length;i++){
      const [t0,r0]=profile[i-1],[t1,r1,m=mat]=profile[i],b=bucket(m),base=b.p.length/3;
      if(Math.abs(t1-t0)<1e-6&&Math.abs(r1-r0)<1e-6)continue;
      for(const [t,r] of [[t0,r0],[t1,r1]])for(let k=0;k<=sides;k++){const v=at(t,r,k);b.p.push(...v);b.uv.push(k/sides*Math.max(1,r*6.28/TILE),t/TILE);}
      const dt=t1-t0,dr=r1-r0;
      for(let k=0;k<sides;k++){
        const th=(k+.5)*2*Math.PI/sides,radial=[0,1,2].map(n=>u[n]*Math.cos(th)+w[n]*Math.sin(th));
        const out=[0,1,2].map(n=>-dr*f[n]+dt*radial[n]);
        const a=base+k,c=base+k+1,d=base+sides+2+k,e=base+sides+1+k;
        for(const [p,q,s] of [[a,c,d],[a,d,e]]){
          const V=j=>b.p.slice(j*3,j*3+3),n=cross(sub(V(q),V(p)),sub(V(s),V(p)));
          if(Math.hypot(...n)<1e-12)continue;
          b.ix.push(...(dot(n,out)>0?[p,s,q]:[p,q,s]));
        }
      }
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
  // Atlas decal: four corners (s,t = 0,0 / 1,0 / 1,1 / 0,1 of rect), front facing out.
  function decal(rect,pts,out,mat='atlas'){poly(mat,pts,out,[[0,0],[1,0],[1,1],[0,1]].map(([s,t])=>atlasUV(rect,s,t)));}
  // A thin strip of decal lying on a flat face: centre c, along-axis vector a (half length), across vector b (half).
  function strip(rect,c,a,b,out,mat='atlas'){
    const P=(i,j)=>c.map((v,n)=>v+i*a[n]+j*b[n]);
    decal(rect,[P(-1,-1),P(1,-1),P(1,1),P(-1,1)],out,mat);
  }
  // Drive bell standing aft (-Z) from a face at zFace: a flared ceramic bell `len` long, a dark throat and a pale
  // glow disc deep inside it (lesson 6).
  function bell(x,y,zFace,r,{len=r*.9,sides=16,lip='ceramic',collar=r*.92}={}){
    lathe(lip,[x,y,zFace],[0,0,-1],[[0,collar],[len*.35,r*.94],[len,r*1.04],[len,r*.86],[len*.45,r*.62,'dark'],[len*.18,r*.5,'dark'],[len*.18,r*.48,'glow'],[len*.18,0,'glow']],sides);
  }
  // Planar convex polygon extruded t metres along its normal n (both faces in mat, rim in edgeMat).
  function slab(mat,pts,n,t,edgeMat=mat){
    const k=unit(n).map(v=>v*t/2),A=pts.map(p=>p.map((v,i)=>v+k[i])),Z=pts.map(p=>p.map((v,i)=>v-k[i]));
    const c=pts.reduce((a,p)=>a.map((v,i)=>v+p[i]/pts.length),[0,0,0]);
    poly(mat,A,k);poly(mat,Z,k.map(v=>-v));
    for(let i=0;i<pts.length;i++){const j=(i+1)%pts.length,mid=pts[i].map((v,n2)=>(v+pts[j][n2])/2);
      poly(edgeMat,[A[i],A[j],Z[j],Z[i]],sub(mid,c));}
  }
  // Flat quad on a ±x side face (s = side sign), reading nose-right from that side; decal or plain material.
  function sideQuad(mat,x,[z0,z1],[y0,y1],s,rect){
    const a=s>0?z0:z1,b=s>0?z1:z0,pts=[[x,y0,a],[x,y0,b],[x,y1,b],[x,y1,a]];
    if(rect)decal(rect,pts,[s,0,0],mat);else poly(mat,pts,[s,0,0]);
  }
  // Flat quad facing +y (dir 1) or -y.
  function topQuad(mat,[x0,x1],y,[z0,z1],rect,dir=1){
    const pts=[[x0,y,z0],[x1,y,z0],[x1,y,z1],[x0,y,z1]];
    if(rect)decal(rect,pts,[0,dir,0],mat);else poly(mat,pts,[0,dir,0]);
  }
  // Template meshes, one per material, disabled; returns them. Names keep render-only parts recognisable
  // (ship-effects.js hull contact skips 'thruster lamps').
  function build(scene,label,F){
    const meshes=[];
    for(const [key,{p,uv,ix}] of buckets){
      if(!ix.length)continue;
      const data=new VertexData();data.positions=p;data.uvs=uv;data.indices=ix;data.normals=[];
      VertexData.ComputeNormals(p,ix,data.normals);
      const glow=['glow','windows','navRed','navGreen'].includes(key);
      const mesh=new Mesh(label+' '+(key==='glow'?'thruster lamps':F[key].name)+' template',scene);data.applyToMesh(mesh);
      mesh.material=F[key];mesh.isPickable=false;mesh.setEnabled(false);
      if(glow)mesh.metadata={renderOnly:true};
      meshes.push(mesh);
    }
    return meshes;
  }
  return {poly,box,prism,lathe,rod,decal,strip,bell,build,octagon,sideQuad,topQuad,slab};
}

// Interpolated [halfWidth, yBottom, yTop] of prism sections at z (clamped to the ends).
export function sectionAt(sections,z){
  if(z<=sections[0][0])return sections[0].slice(1,4);
  for(let i=1;i<sections.length;i++){
    const a=sections[i-1],b=sections[i];
    if(z<=b[0]){const f=(z-a[0])/(b[0]-a[0]);return [1,2,3].map(k=>a[k]+(b[k]-a[k])*f);}
  }
  return sections.at(-1).slice(1,4);
}
export const SIDES=[-1,1];

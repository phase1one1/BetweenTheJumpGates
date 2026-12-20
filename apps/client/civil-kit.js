import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData.js';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
import {canvasTexture,scratchLayer,blurLayer} from './hull-canvas.js';

// Shared finishes and geometry kit for the game's own civilian and independent hulls (civil-ships.js: Swift, Gantry,
// Lantern; salt-jackal.js). B5 human civil craft are built, not styled: blocky chamfered modules joined by visible
// structure, grey and grey-white plate columns, muted rust, ochre, dull red and faded blue accents, small hazard
// strips at docking and cargo edges, grouped engine bells with a pale blue-white glow, small pale windows.
// Built in game metres, bow toward +Z. Geometry is flat-faced and merged into one mesh per material.

const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const cross=(u,w)=>[u[1]*w[2]-u[2]*w[1],u[2]*w[0]-u[0]*w[2],u[0]*w[1]-u[1]*w[0]];
const dot=(u,w)=>u[0]*w[0]+u[1]*w[1]+u[2]*w[2];
export const unit=v=>{const l=Math.hypot(...v)||1;return v.map(x=>x/l);};
export function seeded(seed){return ()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);}

// Weathered plating (the bulk freighter's painter): stacked plate columns broken at random into plates of one to
// three rows, thin low-contrast seams, fine speckle blurred once, soft grime streaks. `hues` makes each plate pick
// its own tone from the list (the raider's mismatched, re-painted panels).
function plating(rgb,seed,{grime=.1,columns=4,hues=null}={}){
  return (ctx,W,H)=>{
    const r=seeded(seed),tone=f=>{const c=hues?hues[Math.floor(r()*hues.length)]:rgb;return c.map(v=>Math.round(Math.min(255,v*f)));};
    const rgba=(c,a=1)=>'rgba('+c.join(',')+','+a+')';
    const cw=W/columns,row=cw/2,mott=scratchLayer(W,H),m=mott.ctx,seams=[];
    for(let x=0;x<W;x+=cw)for(let y=0;y<H;){
      const h=Math.min(H-y,row*(1+Math.floor(r()*3)));
      for(const [px,pw] of r()<.3?[[x,cw/2],[x+cw/2,cw/2]]:[[x,cw]]){
        const c=tone(1+(r()-.5)*.1);ctx.fillStyle=rgba(c);ctx.fillRect(px,y,pw,h);
        for(let i=0;i<pw*h/220;i++){const s=1+r()*1.5;m.fillStyle=rgba(c.map(v=>Math.round(v*(1+(r()-.6)*.08))),.25);m.fillRect(px+r()*pw,y+r()*h,s*1.4,s);}
        seams.push([px,y,pw,h,c]);
      }
      y+=h;
    }
    blurLayer(ctx,mott,2);
    for(const [px,y,pw,h,c] of seams){ctx.fillStyle=rgba(c.map(v=>Math.round(v*.7)),.7);ctx.fillRect(px,y,pw,1.5);ctx.fillRect(px,y,1.5,h);}
    const fine=scratchLayer(W,H),q=fine.ctx;
    for(let i=0;i<W*H/90;i++){q.fillStyle='rgba(22,20,18,'+(.04+r()*.07)+')';q.fillRect(r()*W,r()*H,1+r()*2,1+r()*1.5);}
    blurLayer(ctx,fine,.7);
    for(let i=0;i<120;i++){
      const x=r()*W,y=r()*H,len=(30+r()*160)*W/512,th=1+r()*1.5,alpha=grime*(.35+r()*.5);
      for(const ox of [0,-W]){const g=ctx.createLinearGradient(x+ox,0,x+ox+len,0);
        g.addColorStop(0,'rgba(24,22,20,0)');g.addColorStop(.25,'rgba(24,22,20,'+alpha+')');g.addColorStop(1,'rgba(24,22,20,0)');
        ctx.fillStyle=g;ctx.fillRect(x+ox,y,len,th);}
    }
  };
}

// Markings atlas, 512 x 256 (canvas top is v=1).
const AW=512,AH=256;
export const ATLAS={
  hazard:[0,0,256,32],          // yellow-black hazard strip
  raider:[0,32,256,32],         // chipped dull red trim (raider paint)
  blue:[256,0,256,16],red:[256,16,256,16],ochre:[256,32,256,16],   // muted line stripes
  swift:[0,64,256,48],gantry:[256,64,256,48],lantern:[0,112,256,48],  // small registry plates
};
const REGISTRY={swift:'DC-0417',gantry:'SV-208',lantern:'PL-1152'};
function paintAtlas(ctx){
  const [hx,hy,hw,hh]=ATLAS.hazard;
  ctx.fillStyle='#b59a3a';ctx.fillRect(hx,hy,hw,hh);ctx.fillStyle='#24211f';
  for(let x=-hh;x<hw;x+=32){ctx.beginPath();ctx.moveTo(hx+x,hy+hh);ctx.lineTo(hx+x+16,hy+hh);ctx.lineTo(hx+x+16+hh,hy);ctx.lineTo(hx+x+hh,hy);ctx.fill();}
  ctx.fillRect(hx,hy,hw,2);ctx.fillRect(hx,hy+hh-2,hw,2);
  const r=seeded(5);
  const [rx,ry,rw,rh]=ATLAS.raider;ctx.fillStyle='#74261f';ctx.fillRect(rx,ry,rw,rh);
  // Chipped, hand-painted edges: bare grey flecks and a ragged border.
  for(let i=0;i<90;i++){ctx.fillStyle='rgba(120,116,108,'+(.35+r()*.4)+')';ctx.fillRect(rx+r()*rw,ry+(r()<.5?r()*5:rh-r()*5),2+r()*7,1+r()*3);}
  for(const [key,col] of [['blue','#4f6678'],['red','#6f2c26'],['ochre','#8c7236']]){
    const [x,y,w,h]=ATLAS[key];ctx.fillStyle=col;ctx.fillRect(x,y,w,h);
    ctx.fillStyle='rgba(30,28,26,.35)';ctx.fillRect(x,y,w,2);ctx.fillRect(x,y+h-2,w,2);
  }
  for(const [key,text] of Object.entries(REGISTRY)){
    const [x,y,w,h]=ATLAS[key];ctx.fillStyle='#8d8c87';ctx.fillRect(x,y,w,h);
    ctx.fillStyle='rgba(40,38,36,.5)';ctx.fillRect(x,y,w,2);ctx.fillRect(x,y+h-2,w,2);
    ctx.fillStyle='#3a3936';ctx.font='bold 30px sans-serif';ctx.textBaseline='middle';ctx.fillText(text,x+14,y+h/2+1);
  }
}

const finishes=new WeakMap();
export function civilFinishes(scene){
  if(finishes.has(scene))return finishes.get(scene);
  const mat=(label,{tex,color,spec=.1,power=20,emissive}={})=>{
    const m=new StandardMaterial(label,scene);
    if(tex)m.diffuseTexture=tex;if(color)m.diffuseColor=Color3.FromHexString(color);
    m.specularColor=new Color3(spec,spec,spec);m.specularPower=power;
    if(emissive){m.emissiveColor=Color3.FromHexString(emissive);m.diffuseColor=Color3.Black();m.disableLighting=true;}
    return m;
  };
  const plates=(label,rgb,seed,opts)=>mat('Civil '+label,{tex:canvasTexture(scene,'Civil '+label+' panels',512,512,plating(rgb,seed,opts),true)});
  const F={
    plate:plates('grey-white plating',[150,149,144],11,{grime:.08}),
    hull:plates('grey plating',[116,115,111],23,{grime:.1}),
    deck:plates('dark grey plating',[88,87,84],31,{grime:.13}),
    ochre:plates('ochre plating',[132,106,58],43,{grime:.14}),
    blue:plates('faded blue plating',[80,96,110],53,{grime:.1}),
    rust:plates('rust plating',[110,70,52],61,{grime:.16}),
    red:plates('dull red plating',[104,42,36],71,{grime:.14}),
    patch:plates('patched plating',null,83,{grime:.16,hues:[[92,90,85],[96,94,89],[88,87,83],[92,90,85],[100,98,92],[112,86,64],[80,86,80],[110,104,88],[98,50,42]]}),
    // Low specular: flat dark faces otherwise take a full-face highlight and read pale from above.
    dark:mat('Civil dark structure',{color:'#2a2a2c',spec:.03}),
    machine:mat('Civil machinery',{color:'#33322f',spec:.03}),
    atlas:mat('Civil markings',{tex:canvasTexture(scene,'Civil markings',AW,AH,paintAtlas,false)}),
    glow:mat('Civil drive glow',{emissive:'#cfe0ff'}),
    window:mat('Civil windows',{emissive:'#d8d2b8'}),
    navRed:mat('Civil nav red',{emissive:'#c8402e'}),
    navGreen:mat('Civil nav green',{emissive:'#46b864'}),
    beacon:mat('Civil approach lamp',{emissive:'#91e9cc'}),
  };
  finishes.set(scene,F);return F;
}
const atlasUV=([rx,ry,rw,rh],s,t)=>[(rx+s*rw)/AW,1-(ry+(1-t)*rh)/AH];

// Geometry builder: every call adds flat faces to a per-material bucket; build() makes one mesh per material
// (freight pieces in their own meshes so an emptied hull can hide them).
export function hullKit(scene,name,{tile=4}={}){
  const F=civilFinishes(scene),buckets=new Map();
  const kit={freight:false};
  const bucket=mat=>{const key=mat+(kit.freight?' freight':'');
    if(!buckets.has(key))buckets.set(key,{mat,freight:kit.freight,p:[],uv:[],ix:[]});return buckets.get(key);};
  const planar=(v,n)=>{const ax=Math.abs(n[0]),ay=Math.abs(n[1]),az=Math.abs(n[2]);
    return ay>=ax&&ay>=az?[v[2]/tile,v[0]/tile]:ax>=az?[v[2]/tile,v[1]/tile]:[v[0]/tile,v[1]/tile];};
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
  // Axis-aligned box from metre ranges.
  function box(mat,[x0,x1],[y0,y1],[z0,z1],uvf){
    const c=[(x0+x1)/2,(y0+y1)/2,(z0+z1)/2],h=[(x1-x0)/2,(y1-y0)/2,(z1-z0)/2];
    for(const ax of [0,1,2])for(const s of [-1,1]){
      const u=(ax+1)%3,w=(ax+2)%3,pts=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>{const v=[...c];v[ax]+=s*h[ax];v[u]+=a*h[u];v[w]+=b*h[w];return v;});
      const out=[0,0,0];out[ax]=s;poly(mat,pts,out,uvf);
    }
  }
  // Rectangular beam from A to B: w across (horizontal where possible), h the other way.
  function beam(mat,A,B,w,h=w,caps=true){
    const d=unit(sub(B,A)),ref=Math.abs(d[1])<.9?[0,1,0]:[1,0,0];
    const u=unit(cross(ref,d)).map(v=>v*w/2),wv=unit(cross(d,u)).map(v=>v*h/2);
    const c=[[1,1],[-1,1],[-1,-1],[1,-1]].map(([i,j])=>[0,1,2].map(n=>u[n]*i+wv[n]*j));
    for(let k=0;k<4;k++){const c0=c[k],c1=c[(k+1)%4];
      poly(mat,[A.map((v,n)=>v+c0[n]),A.map((v,n)=>v+c1[n]),B.map((v,n)=>v+c1[n]),B.map((v,n)=>v+c0[n])],c0.map((v,n)=>v+c1[n]));}
    if(caps){poly(mat,c.map(o=>A.map((v,n)=>v+o[n])),d.map(x=>-x));poly(mat,c.map(o=>B.map((v,n)=>v+o[n])),d);}
  }
  const rod=(mat,A,B,t)=>beam(mat,A,B,t,t,false);
  // Chamfered octagon loft. Rows are [station, half-width, bottom, top, mat?]; a row's mat finishes the segment
  // ending at it. axis 'z' lofts along Z about x=at; axis 'x' lofts along X about z=at. ch is the chamfer fraction.
  function loft(mat,rows,{axis='z',at=0,ch=.38,caps=[true,true],inward=false}={}){
    const P=(t,a,b)=>axis==='z'?[at+a,b,t]:[t,b,at+a];
    const ring=([t,hw,yb,yt])=>{const c=Math.min(hw,(yt-yb)/2)*ch;
      return [[hw-c,yt],[hw,yt-c],[hw,yb+c],[hw-c,yb],[c-hw,yb],[-hw,yb+c],[-hw,yt-c],[c-hw,yt]].map(([a,b])=>P(t,a,b));};
    const rings=rows.map(ring);
    for(let i=1;i<rows.length;i++){
      const m=rows[i][4]??mat,R0=rings[i-1],R1=rings[i],mid=(rows[i][2]+rows[i][3]+rows[i-1][2]+rows[i-1][3])/4;
      for(let k=0;k<8;k++){const q=[R0[k],R0[(k+1)%8],R1[(k+1)%8],R1[k]];
        const cen=q.reduce((s,v)=>s.map((x,n)=>x+v[n]/4),[0,0,0]),axisPt=P((rows[i][0]+rows[i-1][0])/2,0,mid);
        let out=sub(cen,axisPt);if(axis==='z')out[2]=0;else out[0]=0;if(inward)out=out.map(x=>-x);
        poly(m,q,out);}
    }
    const dir=axis==='z'?[0,0,1]:[1,0,0];
    if(caps[0])poly(rows[0][4]??mat,rings[0],dir.map(x=>-x));
    if(caps[1])poly(rows.at(-1)[4]??mat,rings.at(-1),dir);
    return rings;
  }
  // Surface of revolution about the axis through A along dir: profile rows [t, r, mat?] (bulk freighter lathe).
  function lathe(mat,A,dir,profile,sides=16){
    const f=unit(dir),ref=Math.abs(f[1])<.9?[0,1,0]:[1,0,0],u=unit(cross(f,ref)),w=cross(f,u);
    const at=(t,r,k)=>{const th=k*2*Math.PI/sides;return A.map((v,n)=>v+f[n]*t+(u[n]*Math.cos(th)+w[n]*Math.sin(th))*r);};
    const ring=(b,t,r)=>{const base=b.p.length/3;
      if(r<.005){const v=at(t,0,0);b.p.push(...v);b.uv.push(.5,t/tile);return Array(sides+1).fill(base);}
      for(let k=0;k<=sides;k++){const v=at(t,r,k);b.p.push(...v);b.uv.push(k/sides*Math.max(1,Math.round(r*6/tile)),t/tile);}
      return Array.from({length:sides+1},(_,k)=>base+k);};
    for(let i=1;i<profile.length;i++){
      const [t0,r0]=profile[i-1],[t1,r1,m=mat]=profile[i],b=bucket(m);
      const R0=ring(b,t0,r0),R1=ring(b,t1,r1),dt=t1-t0,dr=r1-r0;
      for(let k=0;k<sides;k++){
        const th=(k+.5)*2*Math.PI/sides,radial=[0,1,2].map(n=>u[n]*Math.cos(th)+w[n]*Math.sin(th));
        const out=[0,1,2].map(n=>-dr*f[n]+dt*radial[n]);
        for(const [a,c,d] of [[R0[k],R0[k+1],R1[k+1]],[R0[k],R1[k+1],R1[k]]]){
          if(a===c||c===d||a===d)continue;
          const V=j=>b.p.slice(j*3,j*3+3),n=cross(sub(V(c),V(a)),sub(V(d),V(a)));
          b.ix.push(...(dot(n,out)>0?[a,d,c]:[a,c,d]));
        }
      }
    }
  }
  // A grouped drive: bells (lathed along -Z from z) with a glowing throat, each [x,y,r].
  function bells(z,list,len=.4){
    for(const [x,y,r] of list){
      lathe('dark',[x,y,z],[0,0,-1],[[0,r*.7],[len*.25,r*.82],[len,r],[len,r*.86],[len*.3,r*.62]],14);
      lathe('glow',[x,y,z],[0,0,-1],[[len*.3,r*.62],[len*.3,0]],14);
    }
  }
  // Quad centred on c spanning +-U and +-V, facing out.
  const quad=(mat,c,U,V,out,uvf)=>poly(mat,[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>c.map((v,n)=>v+a*U[n]+b*V[n])),out,uvf);
  // Atlas strip from A to B, `width` wide along wv (unit), facing out; split into segments at the decal's aspect.
  function strip(key,A,B,wv,width,out){
    const rect=ATLAS[key],len=Math.hypot(...sub(B,A)),aspect=rect[2]/rect[3];
    const n=Math.max(1,Math.round(len/(width*aspect))),W=wv.map(v=>v*width/2);
    for(let i=0;i<n;i++){
      const a=A.map((v,k)=>v+(B[k]-v)*i/n),b=A.map((v,k)=>v+(B[k]-v)*(i+1)/n);
      const pts=[a.map((v,k)=>v-W[k]),b.map((v,k)=>v-W[k]),b.map((v,k)=>v+W[k]),a.map((v,k)=>v+W[k])];
      const uv=[[0,0],[1,0],[1,1],[0,1]];let j=0;
      poly('atlas',pts,out,()=>atlasUV(rect,...uv[j++]));
    }
  }
  // One registry plate: centre c, U along the reading direction (half length), V up (half height).
  function plate(key,c,U,V,out){let j=0;const uv=[[0,0],[1,0],[1,1],[0,1]];quad('atlas',c,U,V,out,()=>atlasUV(ATLAS[key],...uv[j++]));}
  // Half-width of a z loft at z (linear between stations), and a stripe along that loft's flat side at height y.
  function hwAt(rows,z){
    for(let i=1;i<rows.length;i++){const [z0,h0]=rows[i-1],[z1,h1]=rows[i];if(z<=z1)return h0+(h1-h0)*Math.max(0,(z-z0)/(z1-z0));}
    return rows.at(-1)[1];
  }
  function sideStrip(key,rows,z0,z1,y,width,s,at=0){
    const zs=[z0,...rows.map(r=>r[0]).filter(z=>z>z0&&z<z1),z1];
    for(let i=1;i<zs.length;i++){const a=zs[i-1],b=zs[i];
      strip(key,[at+s*(hwAt(rows,a)+.012),y,a],[at+s*(hwAt(rows,b)+.012),y,b],[0,1,0],width,[s,0,0]);}
  }
  // Flat ring joining an outer and an inner loft ring (a recessed drive shroud's lip).
  function rim(mat,O,I,out){for(let k=0;k<8;k++)poly(mat,[O[k],O[(k+1)%8],I[(k+1)%8],I[k]],out);}
  // Small navigation light (or lamp).
  const light=(mat,[x,y,z],s=.09)=>box(mat,[x-s,x+s],[y-s,y+s],[z-s,z+s]);
  function build(metadata){
    const root=new TransformNode(name,scene),freightMeshes=[];
    for(const [,{mat,freight,p,uv,ix}] of buckets){
      const data=new VertexData();data.positions=p;data.uvs=uv;data.indices=ix;data.normals=[];
      VertexData.ComputeNormals(p,ix,data.normals);
      const mesh=new Mesh(name+' '+F[mat].name+(freight?' freight':''),scene);data.applyToMesh(mesh);
      mesh.material=F[mat];mesh.isPickable=true;mesh.parent=root;
      if(freight)freightMeshes.push(mesh);
    }
    if(metadata)root.metadata={...metadata,freightMeshes};
    return root;
  }
  return Object.assign(kit,{poly,box,beam,rod,loft,lathe,bells,quad,strip,plate,light,hwAt,sideStrip,rim,build});
}

import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData.js';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
import {canvasTexture} from './hull-canvas.js';

// Earth Alliance orbital defence satellite (Endgame, the grid that fires on Earth), built from the owner's two CGI
// stills (2026-12-05), described in docs/plans/chapters/ch4-civil-war.md item 8. Parts: a short fat gunmetal drum
// along Z; a gear ring of 24 launch-tube teeth round its forward end; the forward bell nozzle (the main gun, a pale
// inner ring that glows with the charge); two cube missile pods on opposite sides, each with a grid of round tube
// openings on its front face; three long cobalt solar blades in a Y behind the drum, swept back, on a partial ring
// frame; a dish on a strut, a whip mast, two sensor booms, a landing-strut cluster under the drum, amber lights.
// Stationary: no engines. Authored in game metres, the nozzle toward +Z; about 88 m long, 118 m across the blades,
// drum 28 m across (an Olympus corvette is 56 m long, 37 m wide).
// API (root.metadata): setCharge(f 0..1), chargeMaterial, beamMuzzle {node, position}, missileMuzzles [{pod, node,
// position}] (every tube, port pod then starboard pod), missilePods {port:[...], starboard:[...]} (positions only).
const R=14,TILE=8,POD_TILE=13;
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const cross=(u,w)=>[u[1]*w[2]-u[2]*w[1],u[2]*w[0]-u[0]*w[2],u[0]*w[1]-u[1]*w[0]];
const dot=(u,w)=>u[0]*w[0]+u[1]*w[1]+u[2]*w[2];
const unit=v=>{const l=Math.hypot(...v)||1;return v.map(x=>x/l);};
const add=(a,b,k=1)=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k];
const seeded=seed=>()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);

const finishes=new WeakMap();
// Weathered plating: stacked plate columns of random height, +-5 % tone, dark seams, odd hatches, soft grime.
function plating([r0,g0,b0],seed,grime=.1){
  return (ctx,W,H)=>{
    const r=seeded(seed),rgb=(f,a=1)=>'rgba('+[r0,g0,b0].map(c=>Math.round(Math.min(255,c*f))).join(',')+','+a+')';
    for(let x=0;x<W;x+=128)for(let y=0;y<H;){
      const h=64*Math.min((H-y)/64,1+Math.floor(r()*3)),f=1+(r()-.5)*.12;
      ctx.fillStyle=rgb(f);ctx.fillRect(x,y,128,h);
      for(let i=0;i<14;i++){ctx.fillStyle=rgb(f*(1+(r()-.5)*.2),.4);ctx.fillRect(x+r()*120,y+r()*h,2+r()*14,2+r()*6);}
      if(r()<.3){ctx.fillStyle=rgb(f*.8,.8);ctx.fillRect(x+14+r()*40,y+10,30+r()*40,h*.35);}
      ctx.fillStyle=rgb(f*.55);ctx.fillRect(x,y,128,2);ctx.fillRect(x,y,2,h);
      y+=h;
    }
    for(let i=0;i<50;i++){
      const cx=r()*W,cy=r()*H,rad=20+r()*26,g=ctx.createRadialGradient(cx,cy,0,cx,cy,rad);
      g.addColorStop(0,'rgba(15,15,18,'+grime+')');g.addColorStop(1,'rgba(15,15,18,0)');ctx.fillStyle=g;ctx.fillRect(cx-rad,cy-rad,2*rad,2*rad);
    }
  };
}
// Pod skin: dark grey with circuit-like panel lines (orthogonal traces and pads in a faint cool tone).
function circuits(ctx,W,H){
  const r=seeded(917);
  ctx.fillStyle='#2b2c31';ctx.fillRect(0,0,W,H);
  for(let x=0;x<W;x+=64)for(let y=0;y<H;y+=64){const f=1+(r()-.5)*.14;ctx.fillStyle='rgba('+[43*f,44*f,49*f].map(Math.round)+',1)';ctx.fillRect(x+1,y+1,62,62);}
  ctx.strokeStyle='rgba(130,170,200,.55)';ctx.lineWidth=2;
  for(let i=0;i<46;i++){
    let x=Math.round(r()*W/16)*16,y=Math.round(r()*H/16)*16;ctx.beginPath();ctx.moveTo(x,y);
    for(let k=0;k<2+Math.floor(r()*3);k++){if(k%2)y+=(r()<.5?-1:1)*16*(1+Math.floor(r()*5));else x+=(r()<.5?-1:1)*16*(1+Math.floor(r()*6));ctx.lineTo(x,y);}
    ctx.stroke();ctx.fillStyle='rgba(160,190,210,.65)';ctx.fillRect(x-3,y-3,6,6);
  }
  ctx.strokeStyle='rgba(10,10,12,.9)';ctx.lineWidth=3;
  for(let x=0;x<=W;x+=128){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,H);ctx.stroke();}
  for(let y=0;y<=H;y+=128){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(W,y);ctx.stroke();}
}
// Solar blade: deep cobalt cells (3 across, 12 along) with a lighter sheen and thin frame lines.
function cobalt(ctx,W,H){
  const r=seeded(331),cw=W/3,ch=H/12;
  ctx.fillStyle='#0b0d14';ctx.fillRect(0,0,W,H);
  for(let i=0;i<3;i++)for(let j=0;j<12;j++){
    const g=ctx.createLinearGradient(i*cw,j*ch,(i+1)*cw,(j+1)*ch),f=1+(r()-.5)*.14;
    g.addColorStop(0,'rgb('+[11*f,28*f,86*f].map(Math.round)+')');g.addColorStop(1,'rgb('+[6*f,15*f,56*f].map(Math.round)+')');
    ctx.fillStyle=g;ctx.fillRect(i*cw+1,j*ch+1,cw-2,ch-2);
    ctx.strokeStyle='rgba(120,150,210,.07)';ctx.lineWidth=1;
    for(let k=1;k<4;k++){const x=i*cw+3+k*(cw-6)/4;ctx.beginPath();ctx.moveTo(x,j*ch+3);ctx.lineTo(x,(j+1)*ch-3);ctx.stroke();}
  }
}
function finish(scene){
  if(finishes.has(scene))return finishes.get(scene);
  const mat=(label,{tex,color,spec=.1,power=24,emissive}={})=>{
    const m=new StandardMaterial(label,scene);
    if(tex)m.diffuseTexture=tex;if(color)m.diffuseColor=Color3.FromHexString(color);
    m.specularColor=new Color3(spec,spec,spec);m.specularPower=power;
    if(emissive){m.diffuseColor=Color3.Black();m.emissiveColor=Color3.FromHexString(emissive);m.disableLighting=true;}
    return m;
  };
  const F={
    hull:mat('Grid satellite hull',{tex:canvasTexture(scene,'Grid satellite plating',512,512,plating([62,63,68],11,.1),true),spec:.14,power:26}),
    mounts:mat('Grid satellite mounts',{tex:canvasTexture(scene,'Grid satellite mount panels',256,256,plating([44,45,50],23,.06),true),spec:.1,power:18}),
    pod:mat('Grid satellite pod',{tex:canvasTexture(scene,'Grid satellite pod circuits',512,512,circuits,true),spec:.12,power:22}),
    dark:mat('Grid satellite dark',{color:'#18191c',spec:.05}),
    nozzle:mat('Grid satellite nozzle',{color:'#4d5058',spec:.32,power:42}),
    rim:mat('Grid satellite nozzle rim',{color:'#2c2e34',spec:.2,power:30}),
    liner:mat('Grid satellite nozzle liner',{color:'#43454f',spec:.04,power:16}),
    dish:mat('Grid satellite dish',{color:'#666970',spec:.08,power:24}),
    blade:mat('Grid satellite solar blade',{tex:canvasTexture(scene,'Grid satellite cobalt cells',256,512,cobalt,false),spec:.22,power:40}),
    frame:mat('Grid satellite blade frame',{color:'#23252b',spec:.2,power:24}),
    amber:mat('Grid satellite lights',{emissive:'#ffb830'}),
  };
  finishes.set(scene,F);return F;
}

export function createGridSatellite(scene,name,opts={}){
  const F=finish(scene);
  const root=new TransformNode(name,scene);
  // Per-satellite glow materials (the charge differs per instance), disposed with the root.
  const chargeMat=new StandardMaterial(name+' charge glow',scene);
  chargeMat.diffuseColor=Color3.Black();chargeMat.specularColor=Color3.Black();chargeMat.disableLighting=true;
  const haloTex=canvasTexture(scene,name+' charge halo',128,128,(ctx,W)=>{
    const g=ctx.createRadialGradient(W/2,W/2,0,W/2,W/2,W/2);
    g.addColorStop(0,'rgb(255,240,180)');g.addColorStop(.25,'rgb(255,170,60)');g.addColorStop(.6,'rgb(120,50,20)');g.addColorStop(1,'rgb(0,0,0)');
    ctx.fillStyle='#000';ctx.fillRect(0,0,W,W);ctx.fillStyle=g;ctx.fillRect(0,0,W,W);
  },false);
  const haloMat=new StandardMaterial(name+' charge halo',scene);
  haloMat.diffuseColor=Color3.Black();haloMat.specularColor=Color3.Black();haloMat.disableLighting=true;haloMat.emissiveTexture=haloTex;
  haloMat.backFaceCulling=false;haloMat.alphaMode=Constants.ALPHA_ADD;haloMat.alpha=0;
  const mats={...F,charge:chargeMat,halo:haloMat};

  const buckets=new Map();
  const bucket=m=>{if(!buckets.has(m))buckets.set(m,{p:[],uv:[],ix:[]});return buckets.get(m);};
  const planar=(v,n,m)=>{const T=m==='pod'?POD_TILE:TILE,ax=Math.abs(n[0]),ay=Math.abs(n[1]),az=Math.abs(n[2]);
    return ay>=ax&&ay>=az?[v[2]/T,v[0]/T]:ax>=az?[v[2]/T,v[1]/T]:[v[0]/T,v[1]/T];};
  function poly(m,pts,out,uvf=planar){
    let n=[0,0,0];
    for(let i=0;i<pts.length;i++){const a=pts[i],c=pts[(i+1)%pts.length];
      n[0]+=(a[1]-c[1])*(a[2]+c[2]);n[1]+=(a[2]-c[2])*(a[0]+c[0]);n[2]+=(a[0]-c[0])*(a[1]+c[1]);}
    if(Math.hypot(...n)<1e-9)return;
    n=unit(n);const facing=dot(n,out)>=0,nOut=facing?n:n.map(x=>-x),b=bucket(m),base=b.p.length/3;
    for(const v of pts){b.p.push(...v);b.uv.push(...uvf(v,nOut,m));}
    for(let i=1;i<pts.length-1;i++)b.ix.push(...(facing?[base,base+i+1,base+i]:[base,base+i,base+i+1]));
  }
  // Oriented box: centre c, unit axes A (three), half sizes h.
  function obox(m,c,A,h,uvf){
    for(let ax=0;ax<3;ax++)for(const s of [-1,1]){
      const a1=(ax+1)%3,a2=(ax+2)%3,fc=add(c,A[ax],s*h[ax]);
      poly(m,[[-1,-1],[1,-1],[1,1],[-1,1]].map(([p,q])=>add(add(fc,A[a1],p*h[a1]),A[a2],q*h[a2])),A[ax].map(x=>x*s),uvf);
    }
  }
  const AX=[[1,0,0],[0,1,0],[0,0,1]];
  const box=(m,[x0,x1],[y0,y1],[z0,z1])=>obox(m,[(x0+x1)/2,(y0+y1)/2,(z0+z1)/2],AX,[(x1-x0)/2,(y1-y0)/2,(z1-z0)/2]);
  // Box on the drum at angle th (about Z): radial extent r0..r1, tangential half-width ht, z0..z1.
  const radial=(m,th,r0,r1,ht,z0,z1)=>{const rh=[Math.cos(th),Math.sin(th),0],t=[-Math.sin(th),Math.cos(th),0];
    obox(m,[rh[0]*(r0+r1)/2,rh[1]*(r0+r1)/2,(z0+z1)/2],[rh,t,[0,0,1]],[(r1-r0)/2,ht,(z1-z0)/2]);};
  // Surface of revolution about the axis from a along dir: rows [distance, radius]; radius under .01 is a pole.
  function revolve(m,a,dir,profile,sides,{inward=false,uvf=(t,s)=>[s*2,t*2]}={}){
    const f=unit(dir),ref=Math.abs(f[1])<.9?[0,1,0]:[1,0,0],u=unit(cross(f,ref)),w=cross(f,u),b=bucket(m);
    const len=profile.at(-1)[0]-profile[0][0]||1;
    const rings=profile.map(([t,r])=>{const c=add(a,f,t);
      const push=(v,s)=>{b.p.push(...v);b.uv.push(...uvf((t-profile[0][0])/len,s));return b.p.length/3-1;};
      return r<.01?[push(c,0)]:Array.from({length:sides},(_,k)=>{const th=k*2*Math.PI/sides;return push(add(add(c,u,Math.cos(th)*r),w,Math.sin(th)*r),k/sides);});});
    const V=i=>b.p.slice(i*3,i*3+3);
    const tri=(i,j,k,c)=>{const n=cross(sub(V(j),V(i)),sub(V(k),V(i))),mid=[0,1,2].map(q=>(V(i)[q]+V(j)[q]+V(k)[q])/3);
      b.ix.push(...((dot(n,sub(mid,c))>0)!==inward?[i,k,j]:[i,j,k]));};
    for(let i=1;i<rings.length;i++){
      const R0=rings[i-1],R1=rings[i],c=add(a,f,(profile[i-1][0]+profile[i][0])/2);
      for(let k=0;k<sides;k++){
        const a0=R0[k%R0.length],a1=R0[(k+1)%R0.length],b0=R1[k%R1.length],b1=R1[(k+1)%R1.length];
        if(a0!==a1)tri(a0,a1,b1,c);if(b0!==b1)tri(a0,b1,b0,c);
      }
    }
  }
  const tube=(r,len)=>(t,s)=>[s*2*Math.PI*r/TILE,t*len/TILE];
  const rod=(m,a,b,r,sides=8)=>{const d=sub(b,a);revolve(m,a,d,[[0,r],[Math.hypot(...d),r]],sides);};
  // Flat disc of radius r at c facing out; annulus between radii r0 and r1 at z, facing out (+-Z).
  const disc=(m,c,r,sides,out,uvf)=>{const f=unit(out),ref=Math.abs(f[1])<.9?[0,1,0]:[1,0,0],u=unit(cross(f,ref)),w=cross(f,u);
    poly(m,Array.from({length:sides},(_,k)=>{const th=k*2*Math.PI/sides;return add(add(c,u,Math.cos(th)*r),w,Math.sin(th)*r);}),f,uvf);};
  const annulus=(m,z,r0,r1,sides,out)=>{for(let k=0;k<sides;k++){const a=k*2*Math.PI/sides,b=(k+1)*2*Math.PI/sides,p=(r,t)=>[Math.cos(t)*r,Math.sin(t)*r,z];
    poly(m,[p(r1,a),p(r1,b),p(r0,b),p(r0,a)],out);}};
  const rng=seeded(4409);

  // Drum (Z from -14 to 13): chamfered ends, a raised front collar the nozzle grows from, ribbed with thin bands.
  const D0=-14,DL=27;
  revolve('hull',[0,0,D0],[0,0,1],[[0,.01],[.05,11],[1.2,13.3],[2,R],[DL-2.2,R],[DL-1.2,13.6],[DL-.6,11],[DL-.2,7],[DL,5.4],[DL+.05,.01]],32,{uvf:tube(R,DL)});
  for(const z of [-11.5,-7.5,-.5])revolve('dark',[0,0,z],[0,0,1],[[0,R+.18],[.5,R+.18]],32);
  // Gear ring (forward end): a band and 24 launch-tube teeth, each with a dark tube mouth and an amber light on some.
  const GZ0=6.5,GZ1=12;
  revolve('mounts',[0,0,GZ0],[0,0,1],[[0,R-.1],[.5,R+1.2],[GZ1-GZ0-.5,R+1.2],[GZ1-GZ0,R-.1]],32,{uvf:tube(R,GZ1-GZ0)});
  // Crown of 24 short cylinders, like a radial engine's, standing out and 18 degrees forward, each with a collar,
  // a dark mouth and (every third) an amber band.
  const TA=18*Math.PI/180;
  for(let i=0;i<24;i++){
    const th=i*Math.PI/12+Math.PI/24,rh=[Math.cos(th),Math.sin(th),0];
    if(Math.abs(rh[1])<.3)continue;                    // the pods sit here
    const d=[rh[0]*Math.cos(TA),rh[1]*Math.cos(TA),Math.sin(TA)],base=[rh[0]*(R+.2),rh[1]*(R+.2),GZ0+1.2],L=8;
    revolve(i%2?'hull':'mounts',base,d,[[0,1.95],[2,1.95],[2.05,1.55],[L-.4,1.55],[L-.3,1.7],[L,1.7]],10,{uvf:tube(1.6,L)});
    disc('dark',add(base,d,L+.03),1.2,10,d);
    if(i%4===1)revolve('amber',add(base,d,3.6),d,[[0,1.6],[.5,1.6]],10);
  }
  // Drum greebles: seeded raised plates and boxes, clear of the pods (x axis), mast, dish and struts.
  for(let i=0;i<70;i++){
    const th=rng()*Math.PI*2,z=-13+rng()*15,s=Math.sin(th),cs=Math.cos(th);
    if(Math.abs(s)<.9&&Math.abs(cs)>.4)continue;                // under the pod brackets
    if(z>GZ0-.5)continue;
    radial(rng()<.35?'dark':'mounts',th,R-.1,R+.35+rng()*.7,.5+rng()*1.6,z,z+.8+rng()*2.4);
  }

  // Nozzle (the main gun): bell widening forward, pale metal outside, a darker liner inside with a pale blue-purple
  // ring (the charge material) and a core disc at the throat; a thin glowing lip.
  const K=.85,N0=DL+D0-.1;                              // nozzle scale 85 %, base z 12.9
  // Recessed throat: a dark ring in the drum's front collar round the nozzle base.
  annulus('dark',N0+.02,K*4.6,K*7.3,28,[0,0,1]);
  revolve('nozzle',[0,0,N0],[0,0,1],[[0,K*5.2],[K*1.2,K*5.5],[K*3,K*6.6],[K*8,K*8.4],[K*10,K*9.1]],28,{uvf:tube(6,8.5)});
  const NZ=N0+K*2;                                      // liner starts 1.7 m in
  revolve('liner',[0,0,NZ],[0,0,1],[[0,K*3.2],[K*1.5,K*4.2],[K*7.5,K*7.9],[K*8.2,K*8.3]],28,{inward:true});
  annulus('rim',N0+K*10,K*8.3,K*9.1,28,[0,0,1]);
  const lr=t=>K*(4.2+(t/K-1.5)*(7.9-4.2)/6);
  revolve('charge',[0,0,NZ+K*5],[0,0,1],[[0,lr(K*5)-.05],[K*.9,lr(K*5.9)-.05]],28,{inward:true});
  revolve('charge',[0,0,NZ+K*7.2],[0,0,1],[[0,lr(K*7.2)-.05],[K*.5,lr(K*7.7)-.05]],28,{inward:true});
  disc('charge',[0,0,NZ+.15],K*3,20,[0,0,1]);
  const NM=N0+K*10.4;                                    // beam muzzle z
  {const h=22,z=0,b=bucket('halo');const base=b.p.length/3;
    b.p.push(-h/2,-h/2,z,h/2,-h/2,z,h/2,h/2,z,-h/2,h/2,z);b.uv.push(0,0,1,0,1,1,0,1);b.ix.push(base,base+2,base+1,base,base+3,base+2);}

  // Missile pods: cubes the drum's height, on short brackets; the +Z face carries a 5 x 6 grid of round tubes.
  const PX=R+2.7+9,PW=9,PH=13,PZ0=-12,PZ1=8,missilePods={port:[],starboard:[]};
  for(const s of [-1,1]){
    const x0=s*(PX-PW),x1=s*(PX+PW);
    box('pod',s>0?[x0,x1]:[x1,x0],[-PH,PH],[PZ0,PZ1]);
    // Corner frames and a raised front bezel.
    for(const yy of [-PH,PH])box('mounts',s>0?[x0-.2,x1+.2]:[x1-.2,x0+.2],yy>0?[yy-.4,yy+.5]:[yy-.5,yy+.4],[PZ0-.2,PZ1+.2]);
    box('mounts',s>0?[x0-.2,x1+.2]:[x1-.2,x0+.2],[-PH+.4,PH-.4],[PZ1,PZ1+.5]);
    // Brackets to the drum.
    box('mounts',s>0?[R-2,x0+.4]:[x0-.4,-R+2],[-6,6],[-8,-1]);
    box('dark',s>0?[R-1,x0+.5]:[x0-.5,-R+1],[-1.5,1.5],[-9,0]);
    // Tubes: dark openings with short rims; the muzzle positions are the tube mouths.
    const key=s<0?'port':'starboard';
    for(let col=0;col<5;col++)for(let row=0;row<6;row++){
      const x=s*PX+(col-2)*3.35*s,y=(row-2.5)*3.7,z=PZ1+.5;
      revolve('dark',[x,y,z],[0,0,1],[[0,1.75],[.35,1.75]],12);
      disc('dark',[x,y,z+.02],1.38,12,[0,0,1]);
      revolve('mounts',[x,y,z-.02],[0,0,1],[[0,1.55],[.01,1.9]],12);
      missilePods[key].push([x,y,z+.35]);
    }
    for(const [x,y] of [[-1,-1],[1,-1],[-1,1],[1,1]])box('amber',[s*PX+x*PW*.92-.4,s*PX+x*PW*.92+.4].sort((a,b)=>a-b),[y*PH*.88-.4,y*PH*.88+.4],[PZ1+.5,PZ1+.9]);
    // Side greebles and a vent grille on the outer face.
    for(let i=0;i<9;i++){const y=-PH+2+rng()*(2*PH-4),z=PZ0+2+rng()*(PZ1-PZ0-6);box(rng()<.4?'dark':'mounts',s>0?[x1,x1+.3+rng()*.6]:[x1-.9,x1],[y,y+.8+rng()*1.8],[z,z+1.5+rng()*4]);}
  }

  // Rear frame: a hub behind the drum, three arms and a partial ring (open below) where the blades attach.
  const RZ=-17,RR=11,BT=[Math.PI/2,Math.PI/2+2*Math.PI/3,Math.PI/2+4*Math.PI/3];
  revolve('mounts',[0,0,D0+.05],[0,0,-1],[[0,4.2],[3.4,4.2],[3.8,3.2],[5,3.2]],20,{uvf:tube(4,5)});
  disc('mounts',[0,0,D0-4.95],3.2,20,[0,0,-1]);
  for(const th of BT)radial('mounts',th,3,RR,.9,RZ-.7,RZ+.7);
  for(let i=0;i<24;i++){const th=i*Math.PI/12;if(Math.abs(Math.atan2(Math.sin(th-1.5*Math.PI),Math.cos(th-1.5*Math.PI)))<.72)continue;
    radial('mounts',th,RR-.9,RR+.9,.0+Math.PI*RR/24+.05,RZ-.9,RZ+.9);}
  // Three solar blades in a Y, swept back: a hinge boom, a thin cobalt panel on a dark frame, cross bars.
  const BL=60,BWd=10,SW=.6,SB=.8;                        // length, width; swept back so z falls as radius grows
  for(const th of BT){
    const rh=[Math.cos(th),Math.sin(th),0],t=[-Math.sin(th),Math.cos(th),0],dir=unit([rh[0]*.6,rh[1]*.6,-.8]),n=unit(cross(dir,t));
    const root=[rh[0]*RR,rh[1]*RR,RZ],c=add(root,dir,BL/2+3);
    rod('mounts',add(root,dir,-1),add(root,dir,4),.9,10);
    const uv=v=>{const d=sub(v,c);return [dot(d,t)/BWd+.5,dot(d,dir)/BL+.5];};
    const top=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([p,q])=>add(add(add(c,t,p*BWd/2),dir,q*BL/2),n,.15));
    poly('blade',top,n,uv);poly('blade',top.map(v=>add(v,n,-.3)),n.map(x=>-x),uv);
    for(const sx of [-1,1])obox('frame',add(c,t,sx*BWd/2),[t,n,dir],[SW/2,SB/2,BL/2+SW/2]);
    for(const q of [-1,1])obox('frame',add(c,dir,q*BL/2),[t,n,dir],[BWd/2+SW/2,SB/2,SW/2]);
    for(let k=1;k<4;k++)obox('frame',add(c,dir,-BL/2+k*BL/4),[t,n,dir],[BWd/2,SB/2,SW*.4]);
    obox('frame',c,[t,n,dir],[SW/2,SB/2,BL/2]);
    obox('amber',add(add(c,dir,BL/2+.5),n,.3),[t,n,dir],[.35,.35,.35]);
  }

  // Dish antenna on a strut off the upper rear, a whip mast on top, two sensor booms with small dishes.
  rod('mounts',[2,R-.5,-9],[4,R+7.5,-13],.4,8);
  {const dir=unit([.15,.45,.88]),a=[4,R+7.5,-13];
    revolve('dish',a,dir,[[0,.01],[.25,1.3],[.7,2.5],[1.2,3.5],[1.7,4.2]],24);
    revolve('dish',a,dir,[[0,.01],[.25,1.3],[.7,2.5],[1.2,3.5],[1.7,4.2]],24,{inward:true});
    rod('mounts',a,add(a,dir,3.4),.14,6);obox('dark',add(a,dir,3.5),[[1,0,0],[0,1,0],[0,0,1]],[.3,.3,.3]);}
  rod('dark',[0,R-.3,-2],[0,R+27,-2],.2,6);
  for(const y of [R+5,R+13,R+21])rod('mounts',[0,y,-2],[0,y+.5,-2],.5,8);
  obox('amber',[0,R+27.2,-2],AX,[.3,.3,.3]);
  for(const th of [Math.PI*.3,Math.PI*.7]){
    const rh=[Math.cos(th),Math.sin(th),0],a=[rh[0]*(R-.5),rh[1]*(R-.5),-6],b=[rh[0]*(R+9),rh[1]*(R+9),-6];
    rod('mounts',a,b,.35,8);
    revolve('dish',b,[0,0,1],[[0,.01],[.15,.8],[.5,1.5],[.9,1.9]],14);revolve('dish',b,[0,0,1],[[0,.01],[.15,.8],[.5,1.5],[.9,1.9]],14,{inward:true});
    obox('dark',add(b,rh,-.6),[rh,[-rh[1],rh[0],0],[0,0,1]],[.1,1.6,.8]);
    obox('dark',add(add(b,rh,-.8),[0,0,1],-1.5),[rh,[-rh[1],rh[0],0],[0,0,1]],[.7,.1,1.2]);
  }
  // Landing-strut cluster under the drum: a pad, four splayed legs with feet and a cross brace.
  box('mounts',[-5,5],[-R-1.6,-R+.4],[-10,-1]);
  for(const [x,z] of [[-1,-9],[1,-9],[-1,-2],[1,-2]]){
    const foot=[x*9,-R-9.5,z*1.4-3.5];rod('mounts',[x*4.5,-R-1,z*1.0-3.5],foot,.55,8);
    revolve('dark',[foot[0],foot[1]-.4,foot[2]],[0,1,0],[[0,2],[.5,2]],12);disc('dark',[foot[0],foot[1]+.1,foot[2]],2,12,[0,1,0]);
  }
  rod('dark',[-9,-R-6,-7.5],[9,-R-6,-7.5],.25,6);rod('dark',[-9,-R-6,-4.5],[9,-R-6,-4.5],.25,6);

  // Muzzle nodes.
  const beamNode=new TransformNode(name+' beam muzzle',scene);beamNode.parent=root;beamNode.position.set(0,0,NM);
  const missileMuzzles=[];
  for(const key of ['port','starboard'])missilePods[key].forEach((p,i)=>{
    const node=new TransformNode(name+' '+key+' missile '+i,scene);node.parent=root;node.position.set(...p);
    missileMuzzles.push({pod:key,node,position:p});});

  // One mesh per finish.
  const meshes=[];
  for(const [m,{p,uv,ix}] of buckets){
    const data=new VertexData();data.positions=p;data.uvs=uv;data.indices=ix;data.normals=[];
    VertexData.ComputeNormals(p,ix,data.normals);
    const mesh=new Mesh(name+' '+m,scene);data.applyToMesh(mesh);
    mesh.material=mats[m];mesh.isPickable=false;mesh.parent=root;meshes.push(mesh);
    if(m==='halo')mesh.metadata={halo:true};
  }
  const halo=meshes.find(m=>m.metadata?.halo);
  // Charge 0..1: the nozzle ring runs from a dim blue-purple to a hot orange-yellow, and a halo grows at the mouth.
  const lerp=(a,b,t)=>a+(b-a)*t;
  let charge=-1;
  function setCharge(f){
    f=Number.isFinite(f)?Math.max(0,Math.min(1,f)):0;if(f===charge)return;charge=f;
    const k=.5+.5*f;
    chargeMat.emissiveColor.set(lerp(.3,1,f)*k,lerp(.28,.72,f)*k,lerp(.62,.22,f)*k);
    haloMat.alpha=.7*f;halo.setEnabled(f>.02);const sc=.6+.55*f;halo.scaling.set(sc,sc,1);
  }
  halo.position.z=NM+.6;
  setCharge(opts.charge??0);
  root.onDisposeObservable.addOnce(()=>{chargeMat.dispose();haloMat.dispose();haloTex.dispose();});
  root.metadata={setCharge,chargeMaterial:chargeMat,beamMuzzle:{node:beamNode,position:[0,0,NM]},missileMuzzles,missilePods};
  return root;
}

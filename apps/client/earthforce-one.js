import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {canvasTexture} from './hull-canvas.js';
import {makeStationBuilder,basis} from './station-kit.js';
import {earthforceOne as S,earthforceOneArms as ARMS,earthforceOneDrives} from '../../packages/sim/earthforce-one.mjs';

// Earthforce One, the President's ship. Built from two frames of "Survivors" (the front three-quarter with Starfuries and the arrival
// at Babylon 5 from astern), one publicity render and a fan model's turnaround. What the frames show:
//   face    grey plating in segments inside a blue ring; a ring of lit cabin windows in blocks; a blue rim; the seal at 12 o'clock
//           with a pale line down to the hub; a blue bar at 3 and 9 o'clock; a dark hub well with pale spokes and cones between them
//   bow     a small blue-rimmed white saucer ahead of the hub on a copper truss, with a dish under it
//   back    a plain grey bowl, a ribbed trench, a smaller grey dome, white pods and copper gantries round the trench
//   stern   four blue-and-white tanks in copper clamps, a silver engine with long claws on each
//   blades  four long six-sided heat exchangers (not solar panels), dark blue cells in a bronze frame, red lights fore and at the tip
const TAU=2*Math.PI,FACE=2048;
const seeded=seed=>()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
const BLUE=[30,92,160],GREY=[139,136,130];
const rgb=(c,f=1,a=1)=>'rgba('+c.map(v=>Math.round(Math.min(255,v*f))).join(',')+','+a+')';

// Radii of the painted rings, as metres from the hub.
const RING={well:31,plate:54,blue:62.5,windows:73.5,rim:S.discRadius};
const WINDOW_BLOCKS=20,WINDOW_ROWS=3,WINDOW_COLUMNS=8;

function facePaint(ctx,W){
  const r=seeded(2258),c=W/2,m=W/2/S.discRadius;
  const ring=(r0,r1,style,a0=0,a1=TAU)=>{ctx.fillStyle=style;ctx.beginPath();ctx.arc(c,c,r1*m,a0,a1);ctx.arc(c,c,r0*m,a1,a0,true);ctx.closePath();ctx.fill();};
  ctx.fillStyle=rgb(BLUE);ctx.fillRect(0,0,W,W);
  // Rim and inner blue ring: faint panels, so the blue is painted plate and not a flat colour.
  for(const [r0,r1,n] of [[RING.windows,RING.rim,72],[RING.plate,RING.blue,48]])for(let i=0;i<n;i++)
    ring(r0,r1,rgb(BLUE,.9+r()*.2),i*TAU/n,(i+1)*TAU/n+.002);
  ring(RING.blue,RING.windows,'#17212e');
  ring(RING.blue-.5,RING.blue+.5,'#0b1018');ring(RING.windows-.4,RING.windows+.5,'#0b1018');
  // Grey plating: eight broad segments of slightly different tone, each of small plates.
  for(let s=0;s<16;s++){
    const a0=s*TAU/16,tone=.92+(s%2)*.1+r()*.05;
    for(let k=0;k<4;k++)for(let j=0;j<6;j++){
      const r0=RING.well+(RING.plate-RING.well)*j/6,r1=RING.well+(RING.plate-RING.well)*(j+1)/6;
      ring(r0,r1+.1,rgb(GREY,tone*(.95+r()*.1)),a0+k*TAU/64,a0+(k+1)*TAU/64+.002);
    }
    ctx.strokeStyle='rgba(40,38,36,.55)';ctx.lineWidth=s%2?2:5;
    ctx.beginPath();ctx.moveTo(c+Math.cos(a0)*RING.well*m,c+Math.sin(a0)*RING.well*m);ctx.lineTo(c+Math.cos(a0)*RING.plate*m,c+Math.sin(a0)*RING.plate*m);ctx.stroke();
  }
  // Blue bars at 3 and 9 o'clock, opening slightly toward the rim.
  for(const a of [0,Math.PI]){ctx.fillStyle=rgb(BLUE,.95);ctx.beginPath();
    for(const [q,h] of [[RING.well,2.6],[RING.plate+.5,5.4],[RING.plate+.5,-5.4],[RING.well,-2.6]])
      ctx.lineTo(c+(Math.cos(a)*q-Math.sin(a)*h)*m,c+(Math.sin(a)*q+Math.cos(a)*h)*m);
    ctx.closePath();ctx.fill();}
  ring(0,RING.well,'#2b2a29');
  // Soot toward the well, and fine streaks out from it.
  const g=ctx.createRadialGradient(c,c,RING.well*m,c,c,RING.plate*m);
  g.addColorStop(0,'rgba(30,24,18,.38)');g.addColorStop(.5,'rgba(30,24,18,.08)');g.addColorStop(1,'rgba(30,24,18,.2)');
  ring(RING.well,RING.plate,g);
  for(let i=0;i<170;i++){const a=r()*TAU,q0=RING.well+r()*16,q1=q0+2+r()*7;ctx.strokeStyle='rgba(50,42,34,'+(.05+r()*.12)+')';ctx.lineWidth=2+r()*3;
    ctx.beginPath();ctx.moveTo(c+Math.cos(a)*q0*m,c+Math.sin(a)*q0*m);ctx.lineTo(c+Math.cos(a)*q1*m,c+Math.sin(a)*q1*m);ctx.stroke();}
  // Dark window blocks (the lights themselves are separate, so they can go out).
  for(let b=0;b<WINDOW_BLOCKS;b++){const a=(b+.5)*TAU/WINDOW_BLOCKS;ring(RING.blue+1.6,RING.windows-1.6,'#0a0f17',a-.125,a+.125);}
  // The seal, upright at 12 o'clock (canvas up is ship up), and the pale line from it to the hub.
  ctx.fillStyle='#d9d6cc';ctx.fillRect(c-.5*m,c-38*m,1*m,7*m);
  const y=c-45.4*m,h=8*m;ctx.save();ctx.translate(c,y);ctx.scale(1.25,1.25);ctx.translate(-c,-y);
  ctx.fillStyle='#e6dfc6';ctx.beginPath();ctx.roundRect(c-h*.8,y-h*.8,1.6*h,1.6*h,1.3*m);ctx.fill();
  ctx.strokeStyle='#c99a2e';ctx.lineWidth=.7*m;ctx.stroke();
  ctx.fillStyle='#1b4f96';ctx.beginPath();ctx.arc(c,y,5.1*m,0,TAU);ctx.fill();ctx.strokeStyle='#e0b84a';ctx.lineWidth=.55*m;ctx.stroke();
  ctx.fillStyle='#4d86c4';ctx.beginPath();ctx.arc(c,y,3.1*m,0,TAU);ctx.fill();
  ctx.fillStyle='#d8c98c';ctx.beginPath();ctx.ellipse(c-.8*m,y-.7*m,1.3*m,1.7*m,.4,0,TAU);ctx.ellipse(c+1.2*m,y+.9*m,.9*m,1.3*m,-.3,0,TAU);ctx.fill();
  ctx.strokeStyle='#f0d37a';ctx.lineWidth=.35*m;for(const s of [-1,1]){ctx.beginPath();ctx.arc(c,y,4.1*m,s>0?-.9:Math.PI-.9,s>0?.9:Math.PI+.9);ctx.stroke();}
  ctx.restore();
}
// Plating for lathes and boxes: plate columns, seams, a little grime.
function plating(base,seed,{seam=.55,spread=.14}={}){
  return (ctx,W,H)=>{const r=seeded(seed);
    for(let x=0;x<W;x+=64)for(let y=0;y<H;){const h=32*(1+Math.floor(r()*4)),f=1+(r()-.5)*spread;
      ctx.fillStyle=rgb(base,f);ctx.fillRect(x,y,64,h);
      for(let i=0;i<5;i++){ctx.fillStyle=rgb(base,f*(1+(r()-.5)*.2),.5);ctx.fillRect(x+r()*50,y+r()*h,3+r()*12,2+r()*6);}
      ctx.fillStyle=rgb(base,seam);ctx.fillRect(x,y,64,1.5);ctx.fillRect(x,y,1.5,h);y+=h;}};
}
// A radiator face: rows of dark blue cells with fine vanes, some a shade off.
function cells(ctx,W,H){
  const r=seeded(741),nx=8,ny=8,cw=W/nx,ch=H/ny;
  ctx.fillStyle='#070b16';ctx.fillRect(0,0,W,H);
  for(let i=0;i<nx;i++)for(let j=0;j<ny;j++){const f=.82+r()*.36;
    ctx.fillStyle=rgb([23,68,134],f);ctx.fillRect(i*cw+1.5,j*ch+1.5,cw-3,ch-3);
    ctx.fillStyle='rgba(6,14,34,.4)';for(let k=1;k<6;k++)ctx.fillRect(i*cw+k*cw/6,j*ch+2,1.5,ch-4);}
}

// The plain plates: this ship's own, and those of any torn piece of an Earth ship (earth-wreck.js). One set per scene.
const kit=scene=>{
  const mat=(label,{tex,color='#ffffff',spec=.12,power=28,emissive}={})=>{
    const m=new StandardMaterial('Earthforce One '+label,scene);
    m.diffuseColor=Color3.FromHexString(color);if(tex)m.diffuseTexture=tex;
    m.specularColor=new Color3(spec,spec,spec);m.specularPower=power;
    if(emissive){m.diffuseColor=Color3.Black();m.emissiveColor=Color3.Black();m.emissiveTexture=emissive;m.disableLighting=true;}
    return m;
  };
  return {mat,tex:(label,w,h,paint,wrap=true)=>canvasTexture(scene,'Earthforce One '+label,w,h,paint,wrap)};
};
const plates=new WeakMap();
export function earthPlates(scene){
  if(plates.has(scene))return plates.get(scene);
  const {mat,tex}=kit(scene);
  const F={
    grey:mat('grey plate',{tex:tex('grey plates',256,256,plating([126,126,128],31)),spec:.16}),
    bowl:mat('bowl',{tex:tex('bowl plates',256,256,plating([112,113,117],41,{seam:.8,spread:.06})),spec:.22,power:22}),
    dark:mat('well',{tex:tex('dark plates',256,256,plating([48,46,45],57)),spec:.08}),
    blue:mat('blue plate',{tex:tex('blue plates',256,256,plating(BLUE,83,{spread:.1})),spec:.22,power:40}),
    white:mat('white plate',{tex:tex('white plates',256,256,plating([206,207,208],97,{spread:.07,seam:.7})),spec:.24,power:44}),
    silver:mat('engine metal',{tex:tex('engine plates',256,256,plating([158,162,168],113)),spec:.4,power:52}),
    copper:mat('gantry',{color:'#86664a',spec:.12}),
  };
  plates.set(scene,F);return F;
}
const finishes=new WeakMap();
function finish(scene){
  if(finishes.has(scene))return finishes.get(scene);
  const {mat,tex}=kit(scene);
  const glow=(label,...stops)=>tex(label,32,32,(ctx,W,H)=>{const n=stops.length;stops.forEach((c,i)=>{ctx.fillStyle=c;ctx.fillRect(i*W/n,0,W/n+1,H);});});
  const F={...earthPlates(scene),
    face:mat('face',{tex:tex('face paint',FACE,FACE,facePaint,false),spec:.16,power:34}),
    frame:mat('blade frame',{color:'#454140',spec:.16}),
    cell:mat('blade cells',{tex:tex('blade cells',512,512,cells),spec:.3,power:60}),
    window:mat('window lights',{emissive:glow('window glow','#a9dcff','#7cc4f6','#cfeaff','#5fb0ea')}),
    beacon:mat('beacons',{emissive:glow('beacon glow','#ff4a36')}),
  };
  finishes.set(scene,F);return F;
}

export function createEarthforceOne(scene,name){
  const F=finish(scene),root=new TransformNode(name,scene),B=makeStationBuilder(scene),r=seeded(1959);
  const R=S.discRadius,Z=S.discFront;
  const on=(a,q,z)=>[Math.cos(a)*q,Math.sin(a)*q,z];
  // A lathe shows its outside when the profile runs forward. These are written from bow to stern, as the ship reads, and turned here.
  const turned=(mat,profile,...rest)=>B.lathe(root,mat,[...profile].reverse(),...rest);

  // ---- The face: one painted sheet over a shallow profile, planar-mapped. ----
  const profile=[[RING.well,Z-1.4],[RING.well+.6,Z],[RING.plate,Z-.8],[RING.blue,Z-2],[RING.windows,Z-6],[R-1.4,Z-9.5],[R,Z-13]];
  const N=128,rows=[],norms=[],uvs=[];
  profile.forEach(([q,z],i)=>{
    const a=profile[Math.max(0,i-1)],b=profile[Math.min(profile.length-1,i+1)],dq=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dq,dz);
    const nr=i<=1?0:-dz/l,nz=i<=1?1:dq/l;
    const p=[],n=[],u=[];
    for(let k=0;k<=N;k++){const t=k*TAU/N,x=Math.cos(t),y=Math.sin(t);p.push([x*q,y*q,z]);n.push([x*nr,y*nr,nz]);u.push([.5-x*q/R/2*.998,.5+y*q/R/2*.998]);}
    rows.push(p);norms.push(n);uvs.push(u);
  });
  B.grid(root,F.face,rows,norms,uvs);
  // Cabin windows: blocks of three rows along the slanted band.
  const bandZ=q=>Z-2-4*(q-RING.blue)/(RING.windows-RING.blue)+.12;
  for(let b=0;b<WINDOW_BLOCKS;b++)for(let j=0;j<WINDOW_ROWS;j++)for(let k=0;k<WINDOW_COLUMNS;k++){
    if(r()<.05)continue;
    const a=(b+.5)*TAU/WINDOW_BLOCKS+(k-(WINDOW_COLUMNS-1)/2)*.0285,q=RING.blue+2.9+j*2.6,w=.0105,h=.85,u=.03+Math.floor(r()*4)/4;
    B.quad(root,F.window,[on(a-w,q-h,bandZ(q-h)),on(a+w,q-h,bandZ(q-h)),on(a+w,q+h,bandZ(q+h)),on(a-w,q+h,bandZ(q+h))],[0,0,1],[[u,.1],[u+.18,.1],[u+.18,.9],[u,.9]]);
  }
  // ---- Hub well: a sunk dark cone, eight pale spokes, cones between them. ----
  B.lathe(root,F.dark,[[Z-1.4,RING.well],[Z-5,29],[Z-6,12],[Z+1,9],[Z+3,6],[Z+3,0]],48);
  for(let i=0;i<8;i++){const a=(i+.5)*TAU/8;
    B.radial(root,F.grey,a,[8,RING.well+4],[3,2.4],[Z-5.5,Z+2.2],[Z-3,Z+.6]);
    const c=on(a+TAU/16,21,0);B.at(basis([1,0,0],[0,1,0],[0,0,1]),[c[0],c[1],0],1,()=>B.lathe(root,F.silver,[[Z-5.6,3],[Z-2.4,2.5],[Z+1.8,.5],[Z+1.8,0]],12));}

  // ---- Truss, command saucer and dish. ----
  const A=S.saucer;
  for(const [x,y] of [[-3,-3],[3,-3],[3,3],[-3,3]])B.beam(root,F.copper,[x*1.7,y*1.7,Z],[x,y*.6+1,A.z-6],1.1);
  for(let k=0;k<5;k++){const z=Z+3+k*5.2,s=1.6-k*.12,p=[[-3,-3],[3,-3],[3,3],[-3,3]].map(([x,y])=>[x*s,y*s*.8,z]);
    for(let i=0;i<4;i++)B.beam(root,F.copper,p[i],p[(i+1)%4],.7);
    B.beam(root,F.copper,p[k%4],[p[(k+1)%4][0],p[(k+1)%4][1],z+5],.6);
    if(k<4)B.box(root,k%2?F.copper:F.dark,[(k%2?1:-1)*(5+r()*2),-2+r()*5,z+1],[3+r()*3,2+r()*3,3+r()*2]);}
  // The saucer lies flat: its own axis is the ship's vertical.
  B.at(basis([1,0,0],[0,0,-1],[0,1,0]),[0,A.y,A.z],1,()=>{const q=A.radius,h=A.half;
    B.lathe(root,F.grey,[[-h,0],[-h,q*.45],[-h*.35,q*.9]],48);
    B.lathe(root,F.blue,[[-h*.35,q*.9],[-h*.15,q],[h*.3,q],[h*.55,q*.92]],48);
    B.lathe(root,F.white,[[h*.55,q*.92],[h*.85,q*.6],[h,q*.3]],48);
    B.lathe(root,F.blue,[[h,q*.3],[h*1.3,q*.24],[h*1.3,0]],32);
    for(let i=0;i<44;i++){const a=i*TAU/44;if(i%11===5)continue;B.radial(root,F.window,a,[q-.05,q+.12],[1.25,1.25],[-h*.05,h*.2],undefined,0,true);}
  });
  B.beam(root,F.copper,[0,A.y-A.half,A.z-4],[0,-13,A.z-1],1.1);
  B.at(basis([1,0,0],[0,1,0],[0,0,1]),[0,-15.5,A.z],1.4,()=>{
    B.lathe(root,F.grey,[[-1,0],[-.6,2.4],[1,4.8],[2.8,6]],28);B.lathe(root,F.white,[[2.8,6],[1.3,4.8],[-.2,2.4],[-.5,0]],28);
    B.beam(root,F.copper,[0,0,-.4],[0,0,4.6],.5);});

  // ---- The back of the disc: bowl, ribbed trench, dome. ----
  turned(F.blue,[[Z-13,R],[Z-16,R-.6]],N);
  turned(F.bowl,[[Z-16,R-.6],[Z-22,R-4.5],[Z-28,R-14],[Z-31,R-26]],N,{tile:26});
  turned(F.dark,[[Z-31,R-26],[Z-26,R-28],[Z-26,R-42]],96);
  for(let i=0;i<72;i++){const a=i*TAU/72;B.radial(root,i%2?F.grey:F.dark,a,[R-42,R-26.4],[1.3,2.1],[Z-33,Z-26],[Z-30.6,Z-26],0,false,6);}
  turned(F.bowl,[[Z-26,R-39],[Z-35,R-37.5],[Z-39.5,R-40.5],[Z-45.5,R-50],[Z-49,R-61],[Z-49.6,0]],72,{tile:24});
  for(let i=0;i<4;i++){const a=i*TAU/4;
    // A white pod on the bowl beside each blade, and copper gantries reaching from the trench to the dome.
    const c=on(a,56,0);B.at(basis([1,0,0],[0,1,0],[0,0,1]),[c[0],c[1],0],1,()=>turned(F.white,[[Z-27,7.6],[Z-31,7.2],[Z-34.5,4.6],[Z-36,0]],24));
    for(const d of [-.3,.3,.78]){const p=on(a+d,46+r()*4,Z-31),q=on(a+d*.8,31,Z-40);B.beam(root,F.copper,p,q,1.3);
      B.box(root,F.copper,[p[0],p[1],Z-33],[3+r()*2,3+r()*2,5],a);B.beam(root,F.copper,p,on(a+d+.1,58,Z-36),.8);}}

  // ---- Four tanks, clamps, engines and blades. ----
  const T=S.tank,E=S.engine;
  ARMS.forEach(([dx,dy],i)=>{
    const a=Math.atan2(dy,dx),cx=dx*T.offset,cy=dy*T.offset;
    B.at(basis([1,0,0],[0,1,0],[0,0,1]),[cx,cy,0],1,()=>{
      const q=T.radius,L=T.fore-T.aft,z=f=>T.fore-L*f;
      turned(F.silver,[[T.fore+3,0],[T.fore+2.6,q*.5],[z(0),q*.92]],36);
      turned(F.blue,[[z(0),q*.92],[z(.03),q],[z(.36),q]],36,{tile:8});
      turned(F.white,[[z(.36),q],[z(.62),q]],36,{tile:8});
      turned(F.blue,[[z(.62),q],[z(.86),q]],36,{tile:8});
      turned(F.silver,[[z(.86),q],[z(.95),q*.96],[z(1),q*.74],[z(1)-1.4,q*.4],[z(1)-1.6,0]],36,{tile:8});
      for(const f of [.12,.72]){turned(F.copper,[[z(f)+1.2,q],[z(f)+1.2,q+.9],[z(f)-1.2,q+.9],[z(f)-1.2,q]],28);}
      // Struts forward to the dome and aft to the engine, in a star.
      for(let k=0;k<6;k++){const t=k*TAU/6+.3;
        B.beam(root,F.copper,on(t,q*.6,T.fore+1),on(t,q*1.05,T.fore+8),1);
        B.beam(root,F.copper,on(t,q*.62,T.aft),on(t,E.radius*.8,E.fore),.8);}
      // Engine: a bulged silver can with a flared, open bell.
      const e=E.radius;
      turned(F.silver,[[E.fore+1,e*.5],[E.fore,e*.95],[E.fore-6,e*1.12],[E.fore-11,e],[E.aft+3,e*.9],[E.aft,e*1.08]],28);
      turned(F.dark,[[E.aft,e*1.08],[E.aft+.6,e*.86],[E.aft+6,e*.5],[E.aft+6,0]],28);
      for(let k=0;k<6;k++)B.radial(root,F.grey,k*TAU/6,[e*.9,e*1.35],[1.6,1],[E.fore-10,E.fore-2],[E.fore-8,E.fore-3]);
      // Two long claws past the bell, spread away from the keel, each with a hooked tip.
      for(const s of [-1,1]){
        const w=a+s*.62,out=q=>[Math.cos(w)*q,Math.sin(w)*q],side=[-Math.sin(w),Math.cos(w)];
        const place=(z0,q,t)=>{const o=out(q);return [o[0]+side[0]*t,o[1]+side[1]*t,z0];};
        B.slab(root,F.silver,[[E.fore-4,e*.9],[E.fore-6,e*1.9],[E.aft-8,e*2.1],[E.aft-12,e*1.5],[E.aft-4,e*1.15]],1.3,place,[8,8]);
        B.slab(root,F.silver,[[E.aft-8,e*2.1],[E.prongs+9,e*2.15],[E.prongs,e*1.65],[E.prongs+8,e*1.75],[E.aft-12,e*1.5]],.9,place,[8,8]);
      }
    });
    // Radiator blade: dark cells in a bronze frame, a notch at the tip, a plate that seats it on its tank.
    const [root0,wide,tip]=S.blade.outline,z0=S.blade.z;
    const place=(q,z,t)=>[dx*q-dy*t,dy*q+dx*t,z];
    const half=[root0,wide,tip],edge=k=>[...half.map(([q,h])=>[q,z0+h*k]),...half.map(([q,h])=>[q,z0-h*k]).reverse()];
    B.slab(root,F.cell,[[root0[0]+1.6,z0+root0[1]-1.4],[wide[0],z0+wide[1]-1.7],[tip[0]-4,z0+tip[1]-1.2],[tip[0]-4,z0-tip[1]+1.2],[wide[0],z0-wide[1]+1.7],[root0[0]+1.6,z0-root0[1]+1.4]],S.blade.thick*.7,place,[24,24]);
    const rim=edge(1);
    for(let k=0;k<rim.length;k++){if(k===2)continue;const p=rim[k],q=rim[(k+1)%rim.length];B.beam(root,F.frame,place(p[0],p[1],0),place(q[0],q[1],0),1.6,S.blade.thick+.6,[-dy,dx,0]);}
    for(const s of [-1,1])B.box(root,F.frame,place(tip[0]-1,z0+s*(tip[1]-1),0),dx?[8,2.6,3]:[2.6,8,3]);
    B.beam(root,F.frame,place(tip[0]-4.4,z0-tip[1],0),place(tip[0]-4.4,z0+tip[1],0),2,2.2,[-dy,dx,0]);
    B.box(root,F.grey,place(root0[0]+1,z0,0),dx?[9,5,11]:[5,9,11]);
    for(const [q,z] of [[wide[0]+24,z0+15.4],[tip[0]+1,z0]])B.box(root,F.beacon,place(q,z,0),[2,2,2]);
  });
  // The keel between the tanks, with cross clamps.
  turned(F.dark,[[14,6],[-50,6],[-54,3],[-54,0]],16);
  for(const z of [0,-35])for(let i=0;i<4;i++){const [ax,ay]=ARMS[i],[bx,by]=ARMS[(i+1)%4],q=T.offset;
    B.beam(root,F.copper,[ax*q+bx*6,ay*q+by*6,z],[bx*q+ax*6,by*q+ay*6,z],2.4,3.2,[0,0,1]);}

  for(const mesh of B.build())mesh.name=name+' '+mesh.material.name;
  root.metadata={driveSockets:earthforceOneDrives[0].map(s=>[...s]),brakeSockets:earthforceOneDrives[1].map(s=>[...s]),
    maneuverBanks:ARMS.map(([x,y])=>[x*(R+.4),y*(R+.4),Z-14,1.2])};
  return root;
}

import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
import {canvasTexture} from './hull-canvas.js';
import {IDENT,seeded,vadd,vscale,vsub,vunit,vcross,loft} from './station-kit.js';
import {hoopArc,hoopEnds,hoopPoint,hoopThick} from '../../packages/sim/gallery-ships.mjs';

// Shared parts of the three ships of "A View from the Gallery" (layout: packages/sim/gallery-ships.mjs). How these people build:
//   hoop    forged wedge blocks round an open ring, drawn together with bow-tie keys across every joint. The blocks are shrunk on hot,
//           so the metal keeps temper colours (straw, plum, blue) at both ends of each block
//   keel    overlapping vertebrae on a dark core, always above the hoops, which hang from it
//   eye     a lens cell under heavy armoured lids
//   shoe    a pod on each open end of a hoop: a gun forward, a drive aft, or a clamp
// Pale ceramic is only used where a part touches something or looks at it. Everything lit is the same coral.
const TAU=2*Math.PI;
const rgb=(c,f=1,a=1)=>'rgba('+c.map(v=>Math.round(Math.max(0,Math.min(255,v*f)))).join(',')+','+a+')';

// One block of a hoop: u runs along the hoop from joint to joint, v round the section.
function ironPaint(ctx,W,H){
  const r=seeded(505),base=[112,113,119];
  ctx.fillStyle=rgb(base);ctx.fillRect(0,0,W,H);
  // Forge scale in soft square patches, a machined band down the middle and fine scratches: metal, with no grain.
  for(let i=0;i<260;i++){const f=.86+r()*.26,w=10+r()*46;ctx.fillStyle=rgb(base,f,.22);ctx.fillRect(r()*W-20,r()*H,w,w*(.4+r()*.5));}
  for(let y=0;y<H;y+=H/8){ctx.fillStyle='rgba(26,26,30,.5)';ctx.fillRect(0,y,W,2);ctx.fillStyle='rgba(190,194,204,.22)';ctx.fillRect(0,y+2,W,1.5);}
  for(let i=0;i<90;i++){ctx.fillStyle='rgba(196,200,210,'+(.05+r()*.12)+')';ctx.fillRect(r()*W,r()*H,10+r()*30,1);}
  // Temper colours, hottest at the joint.
  for(const s of [0,1]){
    const g=ctx.createLinearGradient(s*W,0,s?W*.66:W*.34,0);
    g.addColorStop(0,'rgba(64,58,54,.9)');g.addColorStop(.16,'rgba(142,112,70,.7)');g.addColorStop(.36,'rgba(120,76,62,.66)');
    g.addColorStop(.58,'rgba(84,62,88,.56)');g.addColorStop(.78,'rgba(66,78,106,.36)');g.addColorStop(1,'rgba(66,78,106,0)');
    ctx.fillStyle=g;ctx.fillRect(s?W*.66:0,0,W*.34,H);
  }
  // A dark bead where it meets the next.
  ctx.fillStyle='rgba(14,13,14,.85)';ctx.fillRect(0,0,4,H);ctx.fillRect(W-4,0,4,H);
}
// Vertebrae and shells: dark slate plate with long seams, fasteners and worn edges.
function platePaint(ctx,W,H){
  const r=seeded(2262),base=[64,66,70];
  ctx.fillStyle=rgb(base);ctx.fillRect(0,0,W,H);
  for(let x=0;x<W;x+=W/4)for(let y=0;y<H;){
    const h=H/16*(5+Math.floor(r()*6)),f=.92+r()*.16;// long plates, laid along the ship
    ctx.fillStyle=rgb(base,f);ctx.fillRect(x,y,W/4,h);
    for(let i=0;i<16;i++){ctx.fillStyle=rgb(base,f*(.86+r()*.3),.4);ctx.fillRect(x+r()*W/4,y+r()*h,4+r()*40,1+r()*4);}
    ctx.fillStyle='rgba(18,18,20,.62)';ctx.fillRect(x,y,W/4,2);ctx.fillRect(x,y,2,h);
    ctx.fillStyle='rgba(150,148,140,.16)';ctx.fillRect(x+3,y+3,W/4-4,1.5);
    if(r()<.35)for(let k=0;k<5;k++){ctx.fillStyle='rgba(20,20,22,.9)';ctx.fillRect(x+14+k*9,y+h*.4,4,Math.min(16,h*.4));}
    y+=h;
  }
  for(let i=0;i<40;i++){ctx.fillStyle=rgb([112,74,58],1,.08+r()*.14);ctx.fillRect(r()*W,r()*H,2+r()*5,20+r()*60);}
}
// Ribbed ceramic: grip pads, lens rims.
function palePaint(ctx,W,H){
  const r=seeded(88);ctx.fillStyle='#8d9092';ctx.fillRect(0,0,W,H);
  for(let y=0;y<H;y+=16){ctx.fillStyle='rgba(30,31,34,.75)';ctx.fillRect(0,y,W,5);ctx.fillStyle='rgba(224,228,230,.35)';ctx.fillRect(0,y+5,W,2);}
  for(let i=0;i<50;i++){ctx.fillStyle=rgb([40,40,44],1,.06+r()*.14);ctx.fillRect(r()*W,r()*H,2+r()*14,2+r()*10);}
}
// The iris: the blades of a shutter with light in the gaps, and a bright ring at the pupil. v = 0 at the rim.
function irisPaint(ctx,W,H){
  const n=32,w=W/n,skew=w*1.6,g=ctx.createLinearGradient(0,H,0,0);
  g.addColorStop(0,'#1c0705');g.addColorStop(.5,'#5e1810');g.addColorStop(1,'#a83420');
  ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
  for(let i=-2;i<n;i++)for(const [o,t,c] of [[0,w*.5,'rgba(12,4,4,.55)'],[w*.5,w*.2,'#ff6a45'],[w*.57,w*.07,'#ffd2b0']]){
    ctx.fillStyle=c;ctx.beginPath();ctx.moveTo(i*w+o,H);ctx.lineTo(i*w+o+t,H);ctx.lineTo(i*w+o+t+skew,0);ctx.lineTo(i*w+o+skew,0);ctx.closePath();ctx.fill();}
  ctx.fillStyle='#ffd9bc';ctx.fillRect(0,0,W,H*.09);ctx.fillStyle='rgba(20,4,2,.9)';ctx.fillRect(0,H*.09,W,H*.05);
  ctx.fillStyle='rgba(16,4,2,.85)';ctx.fillRect(0,H*.88,W,H*.12);
}

const finishes=new WeakMap();
/** The family's paint, shared by every ship in a scene. */
export function galleryFinish(scene){
  if(finishes.has(scene))return finishes.get(scene);
  const mat=(label,{paint,size=[256,256],color='#ffffff',spec=.12,power=28,glow})=>{
    const m=new StandardMaterial('gallery '+label,scene);
    const tex=paint&&canvasTexture(scene,'gallery '+label,...size,paint,true);
    if(glow){m.diffuseColor=Color3.Black();m.specularColor=Color3.Black();m.disableLighting=true;
      if(tex){m.emissiveTexture=tex;m.emissiveColor=Color3.Black();}else m.emissiveColor=Color3.FromHexString(color);return m;}
    m.diffuseColor=Color3.FromHexString(color);if(tex)m.diffuseTexture=tex;
    m.specularColor=new Color3(spec,spec*.97,spec*.94);m.specularPower=power;return m;
  };
  const F={
    iron:mat('hoop iron',{paint:ironPaint,size:[512,256],spec:.2,power:30}),
    plate:mat('plate',{paint:platePaint,size:[512,512],spec:.16,power:24}),
    pale:mat('ceramic',{paint:palePaint,size:[128,128],spec:.1,power:20}),
    dark:mat('recess',{color:'#1b1b1e',spec:.07,power:16}),
    key:mat('keys',{color:'#45444a',spec:.34,power:40}),
    glass:mat('lens glass',{color:'#07070a',spec:.95,power:120}),
    iris:mat('iris glow',{paint:irisPaint,size:[512,64],glow:true}),
    glow:mat('lamp glow',{color:'#ff8160',glow:true}),
  };
  finishes.set(scene,F);return F;
}

/** A drawing kit over one station builder: `B` for primitives, plus the family's parts. `fine:false` leaves out the small fittings. */
export function galleryKit(B,root,F,{fine=true}={}){
  const K={B,m:{}};
  /** A part turned about local Z from [z,r] points, written so that z rises. Temper colours fade from the end named by `hot`. */
  function turn(mat,prof,seg,hot){
    const run=[0];for(let i=1;i<prof.length;i++)run.push(run[i-1]+Math.hypot(prof[i][0]-prof[i-1][0],prof[i][1]-prof[i-1][1]));
    const u=i=>{const f=run[i]/run.at(-1);return hot==='aft'?f*.5:hot==='fore'?.5+f*.5:.42+f*.16;};
    for(let i=1;i<prof.length;i++){
      const [[z0,r0],[z1,r1]]=[prof[i-1],prof[i]],l=Math.hypot(z1-z0,r1-r0)||1,nr=(z1-z0)/l,nz=-(r1-r0)/l,P=[[],[]],N=[[],[]],UV=[[],[]];
      for(let k=0;k<=seg;k++){const a=k*TAU/seg,c=Math.cos(a),s=Math.sin(a);
        for(const [row,z,r] of [[0,z0,r0],[1,z1,r1]]){P[row].push([r*c,r*s,z]);N[row].push([nr*c,nr*s,nz]);UV[row].push([u(i-1+row),k/seg*3]);}}
      B.grid(root,mat,P,N,UV);
    }
  }
  // ---- Hoops ----
  // Section of a hoop at angle a: a chamfered rectangle, grown by k. Eight points, inner aft edge first.
  function section(H,a,k=1){
    const t=hoopThick(H,a)*k/2,d=H.depth*k/2,c=Math.min(t,d)*.42,R=H.radius;
    return [[R-t,-d+c],[R-t,d-c],[R-t+c,d],[R+t-c,d],[R+t,d-c],[R+t,-d+c],[R+t-c,-d],[R-t+c,-d]].map(([r,w])=>hoopPoint(H,a,r,w));
  }
  function bar(H,a0,a1,mat,k=1,caps=true){
    const A=section(H,a0,k),Z=section(H,a1,k),mid=hoopPoint(H,(a0+a1)/2);
    for(let i=0;i<8;i++){
      const j=(i+1)%8,q=[A[i],Z[i],Z[j],A[j]],c=vscale(vadd(vadd(q[0],q[1]),vadd(q[2],q[3])),.25);
      B.quad(root,mat,q,vsub(c,mid),[[0,i/8],[1,i/8],[1,(i+1)/8],[0,(i+1)/8]]);
    }
    if(caps){B.fan(root,F.dark,A,vsub(hoopPoint(H,a0),hoopPoint(H,a1)));B.fan(root,F.dark,Z,vsub(hoopPoint(H,a1),hoopPoint(H,a0)));}
  }
  // Something flat on a face of a hoop: `poly` in metres along the hoop and outward from its middle radius, `w` its place on the axis.
  const facePlace=(H,a,w)=>(s,r,t)=>hoopPoint(H,a+s/H.radius,H.radius+r,w+t);
  const hex=(q,x=0,y=0)=>Array.from({length:6},(_,k)=>[x+q*Math.cos((k+.5)*TAU/6),y+q*Math.sin((k+.5)*TAU/6)]);
  function receptor(H,a,q,off=0){
    const face=H.depth/2;
    plaque(F.pale,H,a,hex(q,0,off),face,H.depth*.05);plaque(F.glass,H,a,hex(q*.68,0,off),face,H.depth*.08);
  }
  // Something let into a face: like B.slab, without the side nobody sees.
  function plaque(mat,H,a,poly,w,high){
    const s=Math.sign(w),place=facePlace(H,a,w),top=poly.map(([x,y])=>place(x,y,s*high)),foot=poly.map(([x,y])=>place(x,y,-s*.02*high)),n=poly.length,mid=place(0,poly.reduce((t,p)=>t+p[1],0)/n,0);
    const out=vsub(place(0,0,s),place(0,0,0));
    for(let k=1;k<n-1;k+=2)B.quad(root,mat,[top[0],top[k],top[k+1],top[k+2]],out,[[0,0],[1,0],[1,1],[0,1]]);// six-sided plates
    for(let k=0;k<n;k++){const j=(k+1)%n;B.quad(root,mat,[foot[k],foot[j],top[j],top[k]],vsub(vscale(vadd(foot[k],foot[j]),.5),mid),[[0,0],[.4,0],[.4,.2],[0,.2]]);}
  }
  /** The ring of blocks. receptors(i): block i carries a receptor on its forward face. */
  function hoop(H,{receptors=()=>false,covers=true}={}){
    if(!fine){const [from,to]=hoopArc(H),n=6;for(let i=0;i<n;i++)bar(H,from+(to-from)*i/n,from+(to-from)*(i+1)/n,F.iron,1,false);return;}
    const [from,to]=hoopArc(H),step=(to-from)/H.blocks,gap=.045*H.thick/H.radius;
    for(let i=0;i<H.blocks;i++)bar(H,from+i*step+.004,from+(i+1)*step-.004,F.dark,.84,false);
    for(let i=0;i<H.blocks;i++){
      const a0=from+i*step+gap,a1=from+(i+1)*step-gap,am=(a0+a1)/2,t=hoopThick(H,am),s=(a1-a0)*H.radius;
      bar(H,a0,a1,F.iron);
      // A wearing plate stands off the outer face, clear of both joints.
      if(covers&&Math.abs(am-Math.PI/2)>step*.6){
        const w=H.depth*.24,h=t*.09,l=s*.27/H.radius;
        B.hexa(root,F.plate,(x,y,z)=>hoopPoint(H,am+x*l*(y>0?.9:1),H.radius+t/2+(y>0?h:-h),z*w*(y>0?.82:1)),H.depth);
      }
      if(receptors(i))receptor(H,am,Math.min(t,s)*.27);
    }
    // Bow-tie keys across every joint, fore and aft.
    for(let i=1;i<H.blocks;i++){
      const a=from+i*step,t=hoopThick(H,a),l=t*.42,h=t*.17;
      for(const w of [-1,1])plaque(F.key,H,a,[[0,-h*.42],[l,-h],[l,h],[0,h*.42],[-l,h],[-l,-h]],w*H.depth/2,H.depth*.035);
    }
  }
  // ---- Keel and other lofted hull: stations [z, half width, bottom, top] ----
  const outline=([z,w,b,t],k=1)=>{const y=(b+t)/2,h=(t-b)/2*k,x=w*k;
    return {z,pts:[[-x*.5,y-h],[x*.5,y-h],[x,y-h*.4],[x*.94,y+h*.38],[x*.42,y+h],[-x*.42,y+h],[-x*.94,y+h*.38],[-x,y-h*.4]]};};
  function station(rows,z){
    for(let i=1;i<rows.length;i++){const [a,b]=[rows[i-1],rows[i]];if((z-a[0])*(z-b[0])<=0){const f=(z-a[0])/(b[0]-a[0]||1);return a.map((v,k)=>v+(b[k]-v)*f);}}
    return z>Math.max(rows[0][0],rows.at(-1)[0])===rows[0][0]>rows.at(-1)[0]?rows[0]:rows.at(-1);
  }
  const hull=(mat,rows,{k=1,tile=4,caps=[true,true]}={})=>loft(K,root,mat,[...rows].sort((a,b)=>a[0]-b[0]).map(r=>outline(r,k)),{tile,caps});
  /** Overlapping vertebrae on a dark core. `every` is their length; each one's forward lip stands over the one ahead. */
  function vertebrae(rows,every,{tile=4,mat=F.plate}={}){
    const top=rows[0][0],end=rows.at(-1)[0],n=Math.max(1,Math.round((top-end)/every)),l=(top-end)/n,past=l*.06;
    hull(F.dark,rows,{k:.9});
    for(let i=0;i<n;i++){
      const z1=top-i*l,z0=z1-l*.9,a=[...station(rows,z0)],b=[...station(rows,z1)],m=station(rows,(z0+z1)/2);
      if(!i)b[0]+=past;if(i===n-1)a[0]=end-past;// the first and last cover the ends of the core
      loft(K,root,mat,[outline(a,.955),outline(m,1),outline(b,i?1.035:1)],{tile});
    }
  }
  /** Point and outward direction on the flank of a lofted hull: f 0 at the lower corner, 1 at the shoulder. */
  function flank(rows,z,f,side){
    const [,w,b,t]=station(rows,z),y=(b+t)/2,h=(t-b)/2,x=w*(1-.06*f),v=y+h*(-.4+.78*f);
    return [[side*x,v,z],vunit([side*.78*h,.06*w,0])];
  }
  /** A lit slit lying on a flank, along the ship. */
  function slit(rows,z,f,side,l,h,k=1.03){
    const [p,n]=flank(rows,z,f,side),q=[p[0]*k,p[1],z];
    B.quad(root,F.glow,[[0,-h,-l],[0,-h,l],[0,h,l],[0,h,-l]].map(o=>vadd(q,vscale(o,.5))),n,[[0,0],[1,0],[1,1],[0,1]]);
  }
  // ---- Drives, guns, shoes ----
  /** A hooped nozzle facing aft at [x,y,z], opening radius r. */
  function nozzle([x,y,z],r,len=1.8){
    B.at(IDENT,[x,y,z],1,()=>{
      if(!fine){turn(F.iron,[[0,r],[r*len,r*.7]],8,'aft');B.fan(root,F.glow,hex(r*.8).map(([x,y])=>[x,y,r*.02]),[0,0,-1]);return;}
      turn(F.iron,[[0,r*1.02],[r*.35,r*1.06],[r*.36,r*.9],[r*len*.7,r*.82],[r*len,r*.6]],14,'aft');
      B.lathe(root,F.dark,[[r*.9,r*.42],[0,r*.86],[0,r*1.02]],14);
      B.lathe(root,F.glow,[[r*.55,r*.62],[r*.54,0]].reverse(),14);
      for(let k=0;k<3;k++)B.radial(root,F.key,Math.PI/2+k*TAU/3,[r*.86,r*1.2],[r*.42,r*.3],[r*.02,r*.62],[r*.1,r*.5]);
    });
  }
  /** A stepped barrel along +Z from z0 to its muzzle. */
  function barrel([x,y],z0,z1,r){
    const l=z1-z0;
    B.at(IDENT,[x,y,z0],1,()=>{
      turn(F.iron,[[0,r*1.35],[l*.42,r*1.35],[l*.44,r*.9],[l*.8,r*.8],[l*.82,r*1.15],[l,r*1.15]],10,'fore');
      B.lathe(root,F.dark,[[l,r*1.15],[l,r*.62],[l*.7,r*.55],[l*.7,0]],10);
    });
  }
  /** A pod on the open end of a hoop: faceted housing, a drive aft and, with `muzzle`, a gun forward. */
  function shoe(at,{fore,aft,radius:r,muzzle},{drive=0}={}){
    const l=fore-aft;
    B.at(IDENT,at,1,()=>{
      const rows=[[aft,.72],[aft+l*.14,.98],[aft+l*.62,1.06],[aft+l*.86,.86],[fore,.5]].map(([z,k])=>[z,r*k,-r*k,r*k]);
      if(!fine){loft(K,root,F.plate,[rows[0],rows[2],rows[4]].map(row=>outline(row)),{tile:r*3});nozzle([0,0,aft-drive*.9],drive);return;}
      loft(K,root,F.plate,rows.map(row=>outline(row)),{tile:r*3});
      loft(K,root,F.iron,[outline([-l*.2,r*1.12,-r*1.12,r*1.12]),outline([l*.12,r*1.16,-r*1.16,r*1.16])],{tile:r*3});
      for(const s of [-1,1])B.box(root,F.key,[s*r*1.12,0,-l*.04],[r*.16,r*.5,l*.18]);
      if(muzzle)barrel([0,0],fore-l*.06,muzzle,r*.34);
      if(drive)nozzle([0,0,aft-drive*.9],drive);
    });
  }
  // ---- The eye: looks along +Z ----
  // brow: how far the upper lid slopes down to the middle; upper, lower: how far each lid stands from it, in radii.
  function eye(at,R,{seg=28,lids=12,brow=.2,upper=.2,lower=.48}={}){
    B.at(IDENT,at,1,()=>{
      B.lathe(root,F.plate,[[-R*.94,R*.34],[-R*.7,R*.74],[-R*.2,R*.99],[R*.18,R]],seg,{tile:R*.9});
      turn(F.iron,[[R*.1,R*.98],[R*.1,R*1.07],[R*.36,R*1.05],[R*.5,R*.9]],seg);
      B.lathe(root,F.pale,[[R*.5,R*.9],[R*.56,R*.78]],seg,{tile:R*.5});
      B.lathe(root,F.dark,[[R*.56,R*.78],[R*.36,R*.7]],seg);
      B.lathe(root,F.iris,[[R*.36,R*.7],[R*.5,R*.33]],seg,{vOf:s=>.02+.96*s/(R*Math.hypot(.14,.37)+R*Math.hypot(.2,.08)),uRep:1});
      B.lathe(root,F.glass,[[R*.49,R*.35],[R*.62,R*.31],[R*.7,R*.2],[R*.74,0]],seg);
      // Lids: thick armour over the cell, cut straight across.
      const z=r=>R*(.37+.45*(1-(r/R/1.09)**2));
      const lid=(from,to,n,edge,mat)=>{
        const rows=[0,.35,.7,1],at=(k,f,t=0)=>{const a=from+(to-from)*k/n,r0=Math.min(R*1.08,edge(a)),r=r0+(R*1.09-r0)*f;return [r*Math.cos(a),r*Math.sin(a),z(r)+t];};
        const ks=Array.from({length:n+1},(_,k)=>k);
        B.grid(root,mat,rows.map(f=>ks.map(k=>at(k,f))),rows.map(f=>ks.map(k=>{const [x,y]=at(k,f);return vunit([x*.75,y*.75,R]);})),rows.map(f=>ks.map(k=>{const [x,y]=at(k,f);return [x/R/1.6,y/R/1.6];})));
        // The cut edge has thickness, and faces the pupil.
        const up=[0,-Math.sign(Math.sin((from+to)/2)),0];
        B.grid(root,F.dark,[-R*.1,0].map(t=>ks.map(k=>at(k,0,t))),[0,1].map(()=>ks.map(()=>up)),[0,1].map(v=>ks.map(k=>[k,v])));
      };
      lid(.1,Math.PI-.1,lids,a=>R*upper/Math.max(.05,Math.sin(a)-brow*Math.abs(Math.cos(a))),F.plate);
      lid(Math.PI+.3,TAU-.3,Math.round(lids*.8),a=>R*lower/Math.max(.05,-Math.sin(a)),F.plate);
    });
  }
  /** Closes the open end of a hoop past its shoe, so the hoop holds the pod instead of standing on it. */
  function grip(H,past){const [from,to]=hoopArc(H);for(const [e,s] of [[from,-1],[to,1]])bar(H,e,e+s*past/H.radius,F.iron,.86);}
  return {B,F,root,fine,turn,grip,hoop,bar,facePlace,hex,receptor,hull,vertebrae,station,flank,slit,nozzle,barrel,shoe,eye,outline,ends:hoopEnds};
}

/** Points the local +Z axis along `forward` with +Y near `up`: the turn for B.at. */
export function facing(forward,up){
  const z=vunit(forward),x=vunit(vcross(up,z)),y=vcross(z,x);
  return [x[0],y[0],z[0],x[1],y[1],z[1],x[2],y[2],z[2]];
}

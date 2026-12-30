import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {makeStationBuilder,IDENT,basis,module,truss,mast,dish,reactorEnd,bayHead,conduit,antennaFarm,radiatorFin} from './station-kit.js';
import {portMaterials,KITS} from './station-kit-paint.js';
import {onHull,seededPort} from './station-roles.js';
import {stepped} from './build-queue.js';

// Brakiri Clearing Station (brakir-port, plan 2.3; B3 2026-12-05). The League kit in a dark teal Brakiri variant
// (owner 2026-12-05: one League kit, varied per port). A corporate clearing house: a stacked-disc office tower along the
// axis banded with dense light banks, a big rotating trade ring on four thick spokes, its outer face lined with window
// banks and lit berth bays, a forward berth bank (two rows of recessed lit berths) round the docking head, and a service
// end aft with a reactor and hull-plated radiators.

const MIRROR_X=basis([-1,0,0],[0,1,0],[0,0,1]);

export const buildBrakirHero=stepped(function*(scene,root,material,{seed=2269}={}){
  const m=portMaterials(scene,material,'league',{tint:[.16,.38,.42]},.15),kit=KITS.league,r=seededPort(seed);
  const B=makeStationBuilder(scene),K={B,m,kit,r,kitId:'league'};
  const spin=new TransformNode('brakir trade ring',scene);spin.parent=root;

  yield;
  // ---- Corporate tower: stacked discs along Z with light banks. ----
  const discs=[[-84,24,8],[-70,34,10],[-52,30,8],[-36,40,12],[-14,46,12],[8,40,10],[26,34,10],[44,28,8]];
  B.lathe(root,m.dark,[[-96,14],[64,14]],24);
  for(const [z,R,h] of discs){B.lathe(root,m.hull,[[z-h/2,14],[z-h/2,R-3],[z-h/2+2,R],[z+h/2-2,R],[z+h/2,R-3],[z+h/2,14]],48,{tile:5});
    const rows=Math.max(2,Math.floor((h-3)/1.6));
    for(let k=0;k<rows;k++){const zz=z-h/2+2+k*(h-4)/(rows-1||1);B.lathe(root,k%2?m.glow:m.dark,[[zz-.25,R+.05],[zz+.25,R+.05]],48);}
    for(let i=0;i<24;i++){const a=i*Math.PI/12;B.radial(root,m.accent,a,[R-.2,R+.6],[1.4,1.4],[z-h/2+1,z+h/2-1],undefined,0,true);}}
  for(let i=0;i<8;i++){const a=(i+.5)*Math.PI/4;conduit(K,root,[[Math.cos(a)*15,Math.sin(a)*15,-90],[Math.cos(a)*15,Math.sin(a)*15,60]],{r:.6,every:6});}
  yield;
  // Ring bearing on the tower.
  B.lathe(root,m.trim,[[-8,46],[-8,52],[8,52],[8,46]],64);
  for(let i=0;i<48;i++){const a=i*Math.PI/24;B.radial(root,m.dark,a,[51.6,53.4],[2.6,2.2],[-6,6],undefined,0,true);}

  yield;
  // ---- Rotating trade ring. ----
  const R=150,HW=12,HH=16,seg=128;
  B.lathe(spin,m.hull,[[-HH,R-HW+3],[-HH,R+HW-3],[-HH+3,R+HW],[HH-3,R+HW],[HH,R+HW-3],[HH,R-HW+3],[HH-3,R-HW],[-HH+3,R-HW],[-HH,R-HW+3]],seg,{tile:5});
  for(const z of [-HH+4,-HH+8,HH-8,HH-4])B.lathe(spin,m.glow,[[z-.35,R+HW+.08],[z+.35,R+HW+.08]],seg);
  for(const z of [-HH+6,HH-6])B.lathe(spin,m.dark,[[z-1,R+HW+.05],[z+1,R+HW+.05]],seg);
  B.lathe(spin,m.accent,[[-2.6,R+HW+.1],[-2.6,R+HW+.6],[2.6,R+HW+.6],[2.6,R+HW+.1]],seg);
  yield;
  // Dense light banks on both ring faces: dark window bands, each with a lit strip, between plated courses.
  for(const s of [-1,1])for(let k=0;k<5;k++){const rr=R-HW+2.4+k*4.6;const o=(z,p,q)=>s>0?[[z,q],[z,p]]:[[z,p],[z,q]];B.lathe(spin,m.dark,o(s*(HH+.05),rr-1,rr+1),seg);B.lathe(spin,m.glow,o(s*(HH+.12),rr-.35,rr+.35),seg);}
  B.lathe(spin,m.glow,[[-HH*.5,R-HW-.1],[HH*.5,R-HW-.1]],seg);
  yield;
  // Lit berth bays and module blocks round the outer face; frame pairs at sector joints.
  const nb=20;for(let i=0;i<nb;i++){const a=(i+.5)*2*Math.PI/nb;
    B.radial(spin,m.dark,a,[R+HW-1.4,R+HW+.2],[12,12],[-5,5],undefined,0,true);B.radial(spin,m.glow,a,[R+HW-1.2,R+HW-1],[9,9],[-3.4,3.4],undefined,0,true);
    for(const s of [-1,1])B.radial(spin,m.dark,a+s*.032,[R+HW,R+HW+.8],[.8,.8],[-6,6],undefined,0,true);
    const b=a+Math.PI/nb;B.radial(spin,m.accent,b,[R+HW-.2,R+HW+3],[14,12],[-HH*.8,-6.5],undefined,0,true);B.radial(spin,m.accent,b,[R+HW-.2,R+HW+3],[14,12],[6.5,HH*.8],undefined,0,true);
    B.radial(spin,m.glow,b,[R+HW+2.9,R+HW+3.1],[10,10],[-HH*.6,-HH*.55],undefined,0,true);B.radial(spin,m.glow,b,[R+HW+2.9,R+HW+3.1],[10,10],[HH*.55,HH*.6],undefined,0,true);
    for(const s of [-1,1])B.radial(spin,m.dark,a+s*Math.PI/nb,[R-HW-.6,R+HW+.6],[1,1],[-HH-.5,HH+.5],undefined,0,true);}
  yield;
  // Four thick spokes with an elevator car and light banks; ring hub.
  for(let i=0;i<4;i++){const a=i*Math.PI/2+Math.PI/4,r0=54,r1=R-HW;
    B.radial(spin,m.hull,a,[r0,r1],[12,10],[-6,6],[-5,5],0,false);
    for(let k=0;k<14;k++){const rr=r0+4+k*(r1-r0-8)/13;B.radial(spin,k%2?m.glow:m.dark,a,[rr,rr+1.2],[12.4,12.4],[-1,1],undefined,0,true);}
    const ec=r0+(r1-r0)*(.3+r()*.4);B.radial(spin,m.accent,a,[ec,ec+10],[15,15],[-7.5,7.5],undefined,0,false);
    for(const off of [-9,9])B.beam(spin,m.dark,[Math.cos(a)*r0-Math.sin(a)*off,Math.sin(a)*r0+Math.cos(a)*off,0],[Math.cos(a)*r1-Math.sin(a)*off,Math.sin(a)*r1+Math.cos(a)*off,0],1,1,[0,0,1]);}
  B.lathe(spin,m.dark,[[-7,52],[-7,58],[7,58],[7,52]],48);

  yield;
  // ---- Forward berth bank and docking head. ----
  B.box(root,m.hull,[0,0,74],[96,40,20]);
  B.box(root,m.trim,[0,21,74],[98,2,21]);B.box(root,m.trim,[0,-21,74],[98,2,21]);
  for(const row of [1,-1])for(let k=0;k<4;k++){const x=(k<2?-1:1)*(28+(k%2)*16),y=row*11;
    B.box(root,m.dark,[x,y,84.2],[12,8,.6]);B.box(root,m.bay,[x,y-3.4,84.6],[10,.5,.3]);B.box(root,m.trim,[x,y,84.8],[13,.8,1]);
    for(const s of [-1,1])B.box(root,m.glow,[x+s*6.8,y,84.7],[.4,7,.3]);}
  for(let k=0;k<12;k++)B.box(root,m.glow,[-44+k*8,18,84.3],[5,.6,.3]);
  bayHead(K,root,{z0:64,z1:104,W:20,H:15,bw:10,bh:5.6,by:-1,depth:10,chamfer:.36,taper:.2,sideModules:false});
  for(const s of [-1,1])B.at(s>0?IDENT:MIRROR_X,[48,0,74],1,()=>{module(K,root,[8,0,0],[16,14,18],{chamfer:.3});B.box(root,m.bay,[8,0,9.2],[8,1.4,.3]);});
  yield;
  // Corporate berth pylons above and below the bank: tall lit billboard towers with berth pods (the Brakiri silhouette).
  for(const s of [-1,1]){B.box(root,m.hull,[0,s*72,74],[16,100,12]);B.box(root,m.accent,[0,s*72,80.4],[10,96,1]);
    for(const x of [-8.4,8.4])B.box(root,m.trim,[x,s*72,74],[1,100,12.6]);
    for(let k=0;k<22;k++){const y=s*(26+k*4.3);B.box(root,m.glow,[0,y,81.1],[8,.8,.3]);for(const x of [-8.6,8.6])B.box(root,m.glow,[x*1.02,y,74],[.3,.8,8]);}
    for(let k=0;k<3;k++){const y=s*(38+k*28);for(const x of [-1,1]){B.box(root,m.dark,[x*13,y,74],[10,9,10]);B.box(root,m.bay,[x*18.1,y,74],[.3,4,6]);B.box(root,m.trim,[x*13,y,79.2],[10.6,9.6,.6]);}}
    B.box(root,m.trim,[0,s*123,74],[20,3,14]);B.box(root,m.beacon,[0,s*126,74],[2,2,2]);}
  mast(K,root,[12,22,66],20);B.at(IDENT,[-20,22,70],1,()=>antennaFarm(K,root,8,6,seed+3));

  yield;
  // ---- Service end aft. ----
  reactorEnd(K,root,-126,20,{vanes:8});
  for(const a of [0,Math.PI,Math.PI/2,-Math.PI/2])radiatorFin(K,root,a,[24,a===0||a===Math.PI?78:62],[-118,-100],{taper:.75});
  B.at(onHull(Math.PI/2),[0,26,-60],1,()=>module(K,root,[0,4,0],[14,8,20],{chamfer:.3}));
  B.at(basis([0,0,-1],[0,1,0],[1,0,0]),[30,-4,-60],1,()=>dish(K,root,6));

  const meshes=yield* B.buildSteps(),turn=.035;
  return {meshes,rotating:[spin],animate(t){spin.rotation.z=turn*t;m.blink?.(t);},detail:{target:[0,-1,102],dir:[.45,.2,1],dist:85}};
});

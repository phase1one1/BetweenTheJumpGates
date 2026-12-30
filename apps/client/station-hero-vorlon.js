import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {makeStationBuilder,IDENT,UPRIGHT,rotY,vadd,vscale,tube} from './station-kit.js';
import {kitMaterials,KITS} from './station-kit-paint.js';
import {bez,seededPort} from './station-roles.js';
import {stepped} from './build-queue.js';

// Vorlon ports (plan 2.3; B3 2026-12-05), in the language of the Vorlon ships (apps/client/vorlon-ships.js): seamless
// organic green-gold forms with bronze striations, soft blue-green light and no plates, seams or machinery.
//   Envoy reception point (vorlon_homeworld-port): a long seamless body along the axis, a hooded head over a glowing
//     iris on the berth face (+Z), five flattened tendrils sweeping out from the flanks and forward round the approach,
//     a gold collar, a turning shell of petals round the waist, glow pores and a tapering tail with three soft fins.
//   Border signal station (vorlon_approach-port): a smaller upright seed pod with a crown of petals opening round a
//     glowing signal core, three trailing tendrils, a turning ring of petal arcs and a small iris berth on +Z.

const interp=(prof,z)=>{for(let i=1;i<prof.length;i++)if(prof[i][0]>=z){const [z0,r0]=prof[i-1],[z1,r1]=prof[i];return r0+(r1-r0)*(z-z0)/Math.max(1e-6,z1-z0);}return prof.at(-1)[1];};

export const buildVorlonHomeworldHero=stepped(function*(scene,root,material,{seed=2271}={}){
  const m=kitMaterials(scene,material,'vorlon'),kit=KITS.vorlon,r=seededPort(seed);
  const B=makeStationBuilder(scene),K={B,m,kit,r,kitId:'vorlon'};
  const spin=new TransformNode('vorlon petal shell',scene);spin.parent=root;
  const prof=[[-204,.5],[-176,6],[-128,16],[-80,28],[-36,40],[-4,46],[22,46],[42,40],[56,31],[65,21],[70,12],[71,9]];
  B.lathe(root,m.hull,prof,72,{tile:10});
  yield;
  // Hood ridges sweeping over the head (closed tubes, no cut edges), a gold collar, and the glowing iris berth.
  for(let i=0;i<3;i++){const a=Math.PI/2+(i-1)*.62,o=[Math.cos(a),Math.sin(a),0];
    const P=bez(vadd(vscale(o,40),[0,0,-30]),vadd(vscale(o,56),[0,0,24]),vadd(vscale(o,26),[0,0,78]),14);
    tube(K,root,i===1?m.accent:m.hull,P,P.map((_,k)=>Math.max(.5,(i===1?9:6)*Math.sin(Math.PI*(.1+.9*k/14)))),{seg:12,side:[-o[1],o[0],0],flat:.45,tile:10});}
  B.lathe(root,m.trim,[[4,46.2],[8,47.4],[16,47.4],[20,46.2]],72);
  B.lathe(root,m.accent,[[66,21.6],[69,17],[71.6,12.6],[71.8,10.4]],72,{tile:6});
  B.lathe(root,m.bay,[[71.6,10.6],[71.9,6],[71.4,3]],48);B.lathe(root,m.glow,[[71.4,3.2],[71.5,.1]],24);
  for(let i=0;i<12;i++){const a=i*Math.PI/6;B.box(root,m.glow,[Math.cos(a)*16,Math.sin(a)*16,68.6],[1.4,1.4,1.4]);}
  yield;
  // Reception pods round the waist: smooth blisters, each with a lit iris (berths for envoy craft).
  for(let i=0;i<6;i++){const a=(i+.5)*Math.PI/3,o=[Math.cos(a),Math.sin(a),0];
    const P=[vadd(vscale(o,38),[0,0,-22]),vadd(vscale(o,50),[0,0,-14]),vadd(vscale(o,56),[0,0,0]),vadd(vscale(o,54),[0,0,12]),vadd(vscale(o,48),[0,0,20])];
    tube(K,root,m.hull,P,[4,9,10,8,4.5],{seg:14,side:[-o[1],o[0],0],tile:8});
    B.box(root,m.bay,vadd(vscale(o,48.4),[0,0,21.6]),[3.4,3.4,.6]);B.box(root,m.glow,vadd(vscale(o,63.8),[0,0,0]),[1.2,1.2,1.2]);}
  yield;
  // Soft blue-green light lines along the body.
  for(let i=0;i<6;i++){const a=i*Math.PI/3,zs=[-120,-80,-40,-6,24,50];
    tube(K,root,m.glow,zs.map(z=>{const rr=interp(prof,z)+.45;return [Math.cos(a)*rr,Math.sin(a)*rr,z];}),zs.map((_,k)=>k===0||k===5?.1:.35),{seg:4,caps:false});}
  yield;
  // Bronze striations flowing along the body.
  for(let i=0;i<10;i++){const a=i*Math.PI/5+.15,c=Math.cos(a),s=Math.sin(a),zs=[-150,-110,-70,-30,4,30];
    tube(K,root,m.accent,zs.map((z,k)=>{const rr=interp(prof,z)+.35,tw=a+k*.05;return [Math.cos(tw)*rr,Math.sin(tw)*rr,z];}),zs.map((_,k)=>k===0||k===5?.2:1.1),{seg:6,side:[0,0,1],flat:.5});}
  yield;
  // Soft glow pores.
  for(let i=0;i<70;i++){const z=-150+r()*190,a=r()*2*Math.PI,rr=interp(prof,z)+.1;B.at(rotY(0),[0,0,0],1,()=>B.box(root,m.glow,[Math.cos(a)*rr,Math.sin(a)*rr,z],[1.3,1.3,1.3]));}
  yield;
  // Five flattened tendrils sweeping out and forward round the approach, each with a gold vein.
  for(let i=0;i<5;i++){const a=Math.PI/2+i*2*Math.PI/5,o=[Math.cos(a),Math.sin(a),0],t=[-Math.sin(a),Math.cos(a),0];
    const P=bez(vadd(vscale(o,34),[0,0,-50]),vadd(vscale(o,124),[0,0,-74]),vadd(vscale(o,128),[0,0,74]),18);
    tube(K,root,m.hull,P,P.map((_,k)=>Math.max(.4,11*Math.pow(1-k/18,.9))),{seg:12,side:t,flat:.42,tile:10});
    tube(K,root,m.trim,P.slice(1,16).map((p,k)=>vadd(p,vscale(o,4.4*Math.pow(1-(k+1)/18,.9)))),P.slice(1,16).map(()=>.5),{seg:5,caps:false});
    B.box(root,m.beacon,vadd(P[18],[0,0,1.2]),[1.4,1.4,1.4]);}
  yield;
  // Tail fins.
  for(let i=0;i<3;i++){const a=-Math.PI/2+i*2*Math.PI/3,o=[Math.cos(a),Math.sin(a),0],t=[-Math.sin(a),Math.cos(a),0];
    const P=bez(vadd(vscale(o,12),[0,0,-150]),vadd(vscale(o,40),[0,0,-176]),vadd(vscale(o,52),[0,0,-218]),10);
    tube(K,root,m.accent,P,P.map((_,k)=>Math.max(.3,8*(1-k/10))),{seg:10,side:t,flat:.35});}
  yield;
  // Turning shell of petals round the waist.
  for(let k=0;k<4;k++){const a=k*Math.PI/2+.7,o=[Math.cos(a),Math.sin(a),0],t=[-o[1],o[0],0];
    const P=bez(vadd(vscale(o,24),[0,0,-118]),vadd(vscale(o,74),[0,0,-96]),vadd(vscale(o,56),[0,0,-42]),14);
    tube(K,spin,m.hull,P,P.map((_,k2)=>Math.max(.5,16*Math.sin(Math.PI*(.08+.92*k2/14)))),{seg:14,side:t,flat:.3,tile:10});
    tube(K,spin,m.glow,P.slice(2,13).map((p,k2)=>vadd(p,vscale(o,16*.3*Math.sin(Math.PI*(.08+.92*(k2+2)/14))+.2))),P.slice(2,13).map(()=>.4),{seg:4,caps:false});}

  const meshes=yield* B.buildSteps();
  return {meshes,rotating:[spin],animate(t){spin.rotation.z=t*.03;m.blink?.(t);},detail:{target:[0,0,71],dir:[.45,.2,1],dist:90}};
});

export const buildVorlonApproachHero=stepped(function*(scene,root,material,{seed=1433}={}){
  const m=kitMaterials(scene,material,'vorlon'),kit=KITS.vorlon,r=seededPort(seed);
  const B=makeStationBuilder(scene),K={B,m,kit,r,kitId:'vorlon'};
  const spin=new TransformNode('vorlon signal ring',scene);spin.parent=root;
  const prof=[[-96,.5],[-74,8],[-44,20],[-12,28],[18,30],[42,25],[58,16],[64,8]];
  B.at(UPRIGHT,[0,0,0],1,()=>{
    B.lathe(root,m.hull,prof,48,{tile:10});
    B.lathe(root,m.trim,[[34,26.6],[38,28.4],[44,27],[46,25]],48);
    B.lathe(root,m.bay,[[56,.1],[62,8],[70,9],[76,5],[78,.1]],24);
  });
  yield;
  // Crown of petals opening round the signal core.
  for(let i=0;i<6;i++){const a=i*Math.PI/3,o=[Math.sin(a),0,Math.cos(a)],t=[Math.cos(a),0,-Math.sin(a)];
    const P=bez(vadd(vscale(o,18),[0,50,0]),vadd(vscale(o,40),[0,66,0]),vadd(vscale(o,48),[0,98,0]),10);
    tube(K,root,i%2?m.accent:m.hull,P,P.map((_,k)=>Math.max(.4,8*Math.sin(Math.PI*(.15+.85*k/10))*(1-k/14))),{seg:10,side:t,flat:.35});}
  yield;
  // Striations and pores.
  for(let i=0;i<8;i++){const a=i*Math.PI/4+.1,ys=[-70,-40,-10,20,40];
    tube(K,root,m.accent,ys.map((y,k)=>{const rr=interp(prof,y)+.3,tw=a+k*.06;return [Math.sin(tw)*rr,y,Math.cos(tw)*rr];}),ys.map((_,k)=>k===0||k===4?.2:.9),{seg:6,side:[0,1,0],flat:.5});}
  for(let i=0;i<36;i++){const y=-70+r()*120,a=r()*2*Math.PI,rr=interp(prof,y)+.1;B.box(root,m.glow,[Math.sin(a)*rr,y,Math.cos(a)*rr],[1.1,1.1,1.1]);}
  yield;
  // Three trailing tendrils.
  for(let i=0;i<3;i++){const a=i*2*Math.PI/3+Math.PI/3,o=[Math.sin(a),0,Math.cos(a)],t=[Math.cos(a),0,-Math.sin(a)];
    const P=bez(vadd(vscale(o,18),[0,-40,0]),vadd(vscale(o,66),[0,-56,0]),vadd(vscale(o,72),[0,-132,0]),14);
    tube(K,root,m.hull,P,P.map((_,k)=>Math.max(.3,7.5*(1-k/14))),{seg:10,side:t,flat:.45});
    B.box(root,m.beacon,P[14],[1.2,1.2,1.2]);}
  yield;
  // Small iris berth on the berth face.
  B.lathe(root,m.hull,[[20,16],[30,15],[38,11],[42,7],[42.5,5]],32,{tile:8});
  B.lathe(root,m.bay,[[42.6,5],[42.7,.1]],32);
  yield;
  // Turning ring of petal arcs at the waist.
  for(let k=0;k<3;k++){const a0=k*2*Math.PI/3+.2,n=14,P=Array.from({length:n+1},(_,j)=>{const a=a0+1.7*j/n;return [Math.sin(a)*44,0,Math.cos(a)*44];});
    tube(K,spin,m.hull,P,P.map((_,j)=>Math.max(.4,7*Math.sin(Math.PI*(.04+.92*j/n)))),{seg:12,side:[0,1,0],flat:.42,tile:8});
    tube(K,spin,m.glow,P.slice(2,n-1).map(p=>[p[0]*1.07,p[1],p[2]*1.07]),P.slice(2,n-1).map(()=>.35),{seg:4,caps:false});}
  spin.position.y=-30;

  const meshes=yield* B.buildSteps();
  return {meshes,rotating:[spin],animate(t){spin.rotation.y=-t*.05;m.blink?.(t);},detail:{target:[0,0,42],dir:[.45,.2,1],dist:60}};
});

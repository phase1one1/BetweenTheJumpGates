import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {makeStationBuilder,IDENT,UPRIGHT,vadd,vscale,loft,tube} from './station-kit.js';
import {kitMaterials,KITS} from './station-kit-paint.js';
import {factionHead,bez,seededPort} from './station-roles.js';
import {stepped} from './build-queue.js';

// Z'ha'dum outer landing beacon (zhadum-port, plan 2.3; B3 2026-12-05). Shadow vessel language: a black chitin body,
// almost light-absorbing, with a twisted star-section spire rising out of it; a crown of long thin curved spines splaying
// out and down from the waist like a Shadow battlecrab's legs, a second shorter crown above, claws below; overlapping
// chitin shells; dim purple veins down the spines; pod modules on stalks; a ribbed, spined docking maw on the berth face
// (+Z); a slowly turning beacon crown on the spire and the landing beacon at its tip.

export const buildZhadumHero=stepped(function*(scene,root,material,{seed=2273}={}){
  const m=kitMaterials(scene,material,'shadow'),kit=KITS.shadow,r=seededPort(seed);
  const B=makeStationBuilder(scene),K={B,m,kit,r,kitId:'shadow'};
  const crown=new TransformNode('zhadum beacon crown',scene);crown.parent=root;crown.position.y=128;

  yield;
  // ---- Body: a flattened chitin bulb and the twisted spire. ----
  B.at(UPRIGHT,[0,0,0],1,()=>{
    B.lathe(root,m.hull,[[-74,.5],[-60,8],[-40,20],[-18,32],[0,38],[16,36],[30,28],[44,17],[54,9]],40,{tile:10});
    const star=(s,tw)=>Array.from({length:12},(_,k)=>{const a=k*Math.PI/6+tw,rr=k%2?s*.5:s;return [Math.cos(a)*rr,Math.sin(a)*rr];});
    const secs=[[44,17,0],[70,14,.25],[100,11,.55],[130,8.5,.85],[160,6,1.15],[190,3.4,1.45],[214,1.2,1.7],[232,.2,1.9]].map(([z,s,tw])=>({z,pts:star(s,tw)}));
    loft(K,root,m.hull,secs);
    loft(K,root,m.collector,secs.slice(1,5).map(s=>({z:s.z,pts:s.pts.map(([x,y])=>[x*1.04,y*1.04])})),{caps:[false,false]});
    // Overlapping chitin shells round the bulb, each a lathe arc proud of the skin.
    for(let k=0;k<10;k++){const a0=k*Math.PI/5+(k%2)*.3,arc=[a0,a0+.75];
      B.lathe(root,m.accent,[[-34,26],[-16,36],[2,41],[16,39],[26,31]],10,{tile:10,arc});
      B.lathe(root,m.accent,[[-56,12],[-44,21],[-30,29]],8,{tile:10,arc:[a0+.3,a0+1]});}
    B.lathe(root,m.bay,[[53.6,3],[53.6,7.4]],24);
    // Third and fourth shell layers: overlapping plates up the spire root and under the belly.
    for(let k=0;k<8;k++){const a0=k*Math.PI/4+.2,arc=[a0,a0+.9];B.lathe(root,m.accent,[[30,30],[42,21],[56,15],[70,15.5]],8,{tile:10,arc});
      B.lathe(root,m.collector,[[-72,4],[-62,11],[-50,18],[-40,22]],8,{tile:10,arc:[a0+.4,a0+1.2]});}
  });

  yield;
  // ---- Spines: the great lower crown, the upper crown and claws. Veins glow faintly along the long ones. ----
  const spine=(a,y0,r0,ctrl,end,rad,n=10,vein=false)=>{const o=[Math.sin(a),0,Math.cos(a)];
    const P=bez(vadd(vscale(o,r0),[0,y0,0]),vadd(vscale(o,ctrl[0]),[0,ctrl[1],0]),vadd(vscale(o,end[0]),[0,end[1],0]),n);
    tube(K,root,m.hull,P,P.map((_,k)=>Math.max(.15,rad*Math.pow(1-k/n,1.25))),{seg:8,side:[Math.cos(a),0,-Math.sin(a)],flat:.75,tile:12});
    if(vein)tube(K,root,m.glow,P.slice(0,n-2).map((p,k)=>vadd(p,[0,rad*.74*Math.pow(1-k/n,1.25),0])),P.slice(0,n-2).map(()=>.2),{seg:4,caps:false});};
  for(let i=0;i<16;i++){const a=i*Math.PI/8+.1,long=i%2===0,j=r();
    spine(a,-6,32,[long?118:92,long?48:30],[long?178:130,long?-112:-70],long?4.2:3,12,long);}
  for(let i=0;i<10;i++){const a=i*Math.PI/5+.35;spine(a,30,24,[60,70],[96,48+r()*30],2.4,8,i%2===0);}
  for(let i=0;i<6;i++){const a=i*Math.PI/3+.5;spine(a,-50,14,[34,-80],[30,-126],3,8);}
  yield;
  // Small barbs up the spire.
  for(let i=0;i<22;i++){const y=60+r()*140,a=r()*2*Math.PI,rr=Math.max(2,15-(y-44)*.08),o=[Math.sin(a),0,Math.cos(a)],len=8+r()*18*(1-(y-60)/180);
    const base=vadd(vscale(o,rr*.8),[0,y,0]);tube(K,root,m.accent,[base,vadd(vadd(base,vscale(o,len*.8)),[0,len*.6,0])],[1.8,.12],{seg:6,side:[Math.cos(a),0,-Math.sin(a)]});}

  yield;
  // ---- The maw on the berth face. ----
  // Docking maw: a ribbed chitin throat out of the bulb, curved jaw spines round a dim purple-lit mouth.
  factionHead(K,root,{z0:26,z1:74,W:26,H:18});
  for(let k=0;k<5;k++){const z=36+k*8,sc=1-k*.05;tube(K,root,m.accent,Array.from({length:9},(_,j)=>{const a=j*Math.PI/4;return [Math.cos(a)*24*sc,Math.sin(a)*17*sc,z];}),Array.from({length:9},()=>1.4),{seg:6,side:[0,0,1],caps:false});}
  for(let i=0;i<12;i++){const a=i*Math.PI/6,c=Math.cos(a),s=Math.sin(a);
    tube(K,root,m.hull,[[c*15,s*10,72],[c*21,s*14,84],[c*16,s*11,96],[c*9,s*6,100]],[2.4,1.8,.9,.12],{seg:6,side:[0,0,1]});}
  B.box(root,m.bay,[0,0,73.8],[14,8,.4]);for(let k=0;k<4;k++)B.box(root,m.glow,[0,-9+k*.2,60+k*3.4],[8,.2,1]);
  yield;
  // Pod modules on stalks under the waist, each with a dim eye (berths for Shadow craft).
  for(let i=0;i<5;i++){const a=i*2*Math.PI/5+.6,o=[Math.sin(a),0,Math.cos(a)],base=vadd(vscale(o,26),[0,-30,0]),pod=vadd(vscale(o,58),[0,-62,0]);
    tube(K,root,m.hull,[base,vadd(vscale(o,44),[0,-40,0]),pod],[4,3,2.4],{seg:8,side:[o[2],0,-o[0]]});
    tube(K,root,m.accent,[vadd(pod,[0,8,0]),vadd(pod,[0,2,0]),vadd(pod,[0,-6,0]),vadd(pod,[0,-14,0])],[3,8,8,1],{seg:12,side:[o[2],0,-o[0]]});
    B.box(root,m.bay,vadd(pod,vscale(o,7.6)),[2,2,2]);}
  yield;
  // Turning beacon crown on the spire: curved spines with dim lamps; the landing beacon at the tip.
  for(let i=0;i<8;i++){const a=i*Math.PI/4,o=[Math.sin(a),0,Math.cos(a)];const P=bez(vscale(o,10),vadd(vscale(o,34),[0,10,0]),vadd(vscale(o,40),[0,-16,0]),8);
    tube(K,crown,m.hull,P,P.map((_,k)=>Math.max(.15,2.6*(1-k/8))),{seg:6,side:[o[2],0,-o[0]]});B.box(crown,m.glow,vadd(P[4],[0,2.2,0]),[1.2,1.2,1.2]);}
  tube(K,crown,m.hull,Array.from({length:9},(_,j)=>{const a=j*Math.PI/4;return [Math.sin(a)*11,0,Math.cos(a)*11];}),Array.from({length:9},()=>2.2),{seg:6,caps:false});
  B.box(root,m.bay,[0,234,0],[2.4,2.4,2.4]);

  const meshes=yield* B.buildSteps();
  return {meshes,rotating:[crown],animate(t){crown.rotation.y=t*.02;m.blink?.(t);},detail:{target:[0,0,80],dir:[.45,.25,1],dist:100}};
});

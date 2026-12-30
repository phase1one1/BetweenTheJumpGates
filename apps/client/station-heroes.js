import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {makeStationBuilder,seeded,basis,IDENT,vadd,vscale,spire,crescentOutline,mast,dish,module,loft,hullSection,bayHead,dockArm,conduit,antennaFarm} from './station-kit.js';
import {kitMaterials,KITS} from './station-kit-paint.js';
import {stepped} from './build-queue.js';

// Hero station recipes (station models plan 2.3), built from the station kit, in game metres, berth face toward +Z.
// The Narn hero lives in station-hero-narn.js.

const MIRROR_X=basis([-1,0,0],[0,1,0],[0,0,1]);
const bez=(a,c,b,t)=>vadd(vadd(vscale(a,(1-t)*(1-t)),vscale(c,2*t*(1-t))),vscale(b,t*t));
const HULL=[[-150,24,20],[-128,32,28],[-90,38,33],[-40,41,35],[10,40,34],[55,34,29],[86,27,23],[100,22,18]];
const lerpH=(z,k)=>{for(let i=1;i<HULL.length;i++)if(HULL[i][0]>=z){const a=HULL[i-1],b=HULL[i],t=(z-a[0])/(b[0]-a[0]);return a[k]+(b[k]-a[k])*t;}return HULL.at(-1)[k];};
const hw=z=>lerpH(z,1),hh=z=>lerpH(z,2),RZ0=4;

// Imperial Civil Arrivals (centauri_prime-port), reworked 2026-12-05 after owner review ("too much like a palace and
// not enough like a space station"): a working station in the Centauri warship hull language (Primus, Octurion,
// Vorchan). A long curved armoured hull carries a rotating habitat ring, two great swept crescent radiator fins aft and a
// dorsal crescent crest, flank berth pylons with cradles, side hangar slits, pressurised dorsal modules, sensor arrays
// and an engine cluster. The bow ends in the twin Primus prongs, each a lit berth, framing the main arrival bay. Spires
// are small accents and antennae on the dorsal ridge. Purple and violet-grey armour, gold belts and filigree trim,
// amber gallery windows.
export const buildCentauriPrimeHero=stepped(function*(scene,root,material,{seed=2257}={}){
  const m=kitMaterials(scene,material,'centauri'),kit=KITS.centauri,r=seeded(seed);
  const B=makeStationBuilder(scene),K={B,m,kit,r};
  const ring=new TransformNode('centauri habitat ring',scene);ring.parent=root;
  const sec=(z,grow=0)=>hullSection(hw(z)+grow,hh(z)+grow,16,2.5,0,1.08);

  yield;
  // ---- Hull: curved armour, gold belts, purple armour courses, gallery window bands, blisters and conduits. ----
  loft(K,root,m.hull,HULL.map(([z])=>({z,pts:sec(z)})),{caps:[true,false]});
  for(const [z0,z1] of [[-140,-128],[-60,-44],[34,44],[78,84]])loft(K,root,m.accent,[z0,(z0+z1)/2,z1].map(z=>({z,pts:sec(z,1.2)})));
  for(const z of [-141,-127,-61,-43,33,45,77,85])loft(K,root,m.trim,[z-.6,z+.6].map(zz=>({z:zz,pts:sec(zz,1.8)})));
  for(const s of [-1,1])for(const [z0,z1] of [[-120,-66],[-36,28],[48,74]]){
    for(const yf of [.18,-.12]){const z=(z0+z1)/2,x=s*(hw(z)*.985+.3);
      B.box(root,m.dark,[x,hh(z)*yf,z],[.8,2,z1-z0]);B.box(root,m.glass,[x+s*.3,hh(z)*yf,z],[.3,1,z1-z0-1]);}}
  yield;
  // Dorsal and ventral armour ridges with gold edges.
  for(const sd of [1,-1]){const zs=[-136,-100,-60,-20,20,60,84];loft(K,root,m.accent,zs.map(z=>{const y=sd*(hh(z)-2.5),w=Math.min(9,hw(z)*.25);return {z,pts:sd>0?[[-w,y-1],[w,y-1],[w*.7,y+5],[-w*.7,y+5]]:[[-w*.7,y-5],[w*.7,y-5],[w,y+1],[-w,y+1]]};}));
    for(let i=0;i<zs.length-1;i++)for(const x of [-1,1]){const za=zs[i],zb=zs[i+1],wa=Math.min(9,hw(za)*.25),wb=Math.min(9,hw(zb)*.25);B.beam(root,m.trim,[x*wa*.85,sd*(hh(za)+2.6),za],[x*wb*.85,sd*(hh(zb)+2.6),zb],.8,.8);}}
  for(let i=0;i<160;i++){const z=-130+r()*200,a=r()*2*Math.PI,c=Math.cos(a),s=Math.sin(a);
    B.box(root,r()<.5?m.dark:m.accent,[c*hw(z)*.97,s*hh(z)*.97,z],[2+r()*3,2+r()*3,3+r()*7]);}
  for(const s of [-1,1])conduit(K,root,[[s*30,-20,-130],[s*36,-25,-80],[s*38,-27,-20],[s*36,-26,40]],{r:.8,every:6});
  yield;
  // Gallery window rows along the upper hull, ordered.
  for(const s of [-1,1])for(const yf of [.55,.4])for(let z=-124;z<80;z+=3.2){if(Math.abs(z-RZ0)<12||(z>-64&&z<-40))continue;const a=Math.asin(yf);B.box(root,m.glass,[s*(hw(z)*Math.cos(a)+.2),hh(z)*yf,z],[1.2,1.2,1.8]);}
  yield;
  // Underside keel ribbing in gold (Octurion ribbed courses).
  for(let z=-130;z<80;z+=10)B.box(root,m.trim,[0,-hh(z)*1.01,z],[hw(z)*.7,1,1.6]);

  yield;
  // Crescent armour plates on the flanks (Primus side armour): curved purple plates edged in gold, two tiers.
  for(const s of [-1,1])for(const [z0,len,yf] of [[-120,50,.05],[-36,60,.05],[-100,40,-.42],[-30,52,-.42]]){
    const pts=[];for(let k=0;k<=10;k++){const t=k/10,z=z0+t*len,bulge=Math.sin(t*Math.PI);pts.push([z,hh(z)*yf+bulge*5,hw(z)+.6+bulge*1.6]);}
    for(let k=0;k<10;k++){const [za,ya,xa]=pts[k],[zb,yb,xb]=pts[k+1];
      B.hexa(root,m.accent,(sx,sy,sz)=>{const [z,y,x]=sz<0?[za,ya,xa]:[zb,yb,xb];return [s*(x+(sx>0?1.4:0)),y+sy*(4+Math.sin((k+(sz<0?0:1))/10*Math.PI)*4),z];});
      B.beam(root,m.trim,[s*(xa+1.5),ya+4+Math.sin(k/10*Math.PI)*4,za],[s*(xb+1.5),yb+4+Math.sin((k+1)/10*Math.PI)*4,zb],.8,.8);}
  }
  yield;
  // ---- Engine cluster aft. ----
  B.fan(root,m.dark,sec(-150).map(([x,y])=>[x,y,-150.5]),[0,0,-1]);
  for(const [x,y,rr] of [[0,0,10],[-15,-5,6.5],[15,-5,6.5],[-11,10,5.5],[11,10,5.5]]){
    B.at(IDENT,[x,y,-150],1,()=>{B.lathe(root,m.dark,[[0,rr*.8],[-6,rr],[-10,rr*1.15],[-10,rr*.95],[-4,rr*.7]],16);
      B.lathe(root,m.trim,[[-9.6,rr*1.17],[-10.4,rr*1.17],[-10.4,rr*1.05]],16);
      B.lathe(root,m.glow,[[-8.4,0],[-8.4,rr*.9]],16);});}

  yield;
  // ---- Great crescent radiator fins aft (swept outward and aft) and the dorsal crescent crest. ----
  for(const side of [1,-1])B.at(side>0?IDENT:MIRROR_X,[0,0,0],1,()=>{
    const fin=crescentOutline(150,-96,46,18),n=fin.length/2;
    B.slab(root,m.accent,fin,4.5,(u,v,t)=>[36+u,t,-74+v]);
    for(let i=0;i<n-1;i++){const a=fin[i],b=fin[i+1];B.beam(root,m.trim,[36+a[0],0,-74+a[1]],[36+b[0],0,-74+b[1]],2,6,[0,1,0]);}
    for(let i=1;i<n-2;i++){const a=fin[i],b=fin[2*n-1-i];for(const ys of [-1,1])B.beam(root,m.trim,[36+a[0],ys*2.6,-74+a[1]],[36+b[0],ys*2.6,-74+b[1]],1,.8,[0,1,0]);}
    const tip=fin[n-1];B.box(root,m.beacon,[36+tip[0]+1,0,-74+tip[1]],[2,2,2]);
    B.hexa(root,m.hull,(sx,sy,sz)=>[sx<0?30:48,sy*(sx<0?12:5),sz<0?-128:-66]); // fin root fairing
    // Lesser forward crescent canard at the bow quarter.
    const can=crescentOutline(44,30,16,10);
    B.slab(root,m.accent,can,2.5,(u,v,t)=>[hw(60)-2+u,t+8,52+v]);
    for(let i=0;i<can.length/2-1;i++){const a=can[i],b=can[i+1];B.beam(root,m.trim,[hw(60)-2+a[0],8,52+a[1]],[hw(60)-2+b[0],8,52+b[1]],1.2,3,[0,1,0]);}
  });
  {const crest=crescentOutline(72,-64,30,14),n=crest.length/2;
    B.slab(root,m.accent,crest,3.5,(u,v,t)=>[t,hh(-100)*1.02-6+u,-60+v]);
    for(let i=0;i<n-1;i++){const a=crest[i],b=crest[i+1];B.beam(root,m.trim,[0,hh(-100)-6+a[0],-60+a[1]],[0,hh(-100)-6+b[0],-60+b[1]],5,2,[1,0,0]);}
    const tip=crest[n-1];B.box(root,m.beacon,[0,hh(-100)-4+tip[0],-60+tip[1]],[1.6,1.6,1.6]);}
  for(const s of [-1,1])for(let k=0;k<5;k++){const z=-138+k*12; // radiator stacks under the fins
    B.box(root,m.accent,[s*(hw(z)+7),-hh(z)*.45,z],[12,.8,8]);B.box(root,m.trim,[s*(hw(z)+7),-hh(z)*.45+.6,z],[12.4,.4,1]);B.box(root,m.dark,[s*(hw(z)+1),-hh(z)*.45,z],[3,2,2]);}

  yield;
  // ---- Rotating habitat ring on six spokes, with its static bearing collar. ----
  const RZ=4,RR=82;
  B.lathe(ring,m.bronze,[[RZ+7,RR-6],[RZ-7,RR-6],[RZ-8,RR-3],[RZ-8,RR+4],[RZ-5,RR+7],[RZ+5,RR+7],[RZ+8,RR+4],[RZ+8,RR-3],[RZ+7,RR-6]],96);
  for(const z of [RZ-8.3,RZ+8.3])B.lathe(ring,m.trim,[[z-.5,RR+2.6],[z-.5,RR+4.6],[z+.5,RR+4.6],[z+.5,RR+2.6]],96);
  for(const z of [RZ-8.3,RZ+8.3])B.lathe(ring,m.trim,[[z-.5,RR-3.8],[z-.5,RR-2.6],[z+.5,RR-2.6],[z+.5,RR-3.8]],96);
  for(let i=0;i<24;i++){const a=(i+.5)*Math.PI/12;for(const z of [RZ-8.6,RZ+8.6])B.radial(ring,m.dark,a,[RR-1.5,RR+1.5],[3,3],[z-.4,z+.4]);}
  B.lathe(ring,m.glass,[[RZ-3,RR+7.2],[RZ+3,RR+7.2]],96);
  for(let i=0;i<48;i++){const a=i*Math.PI/24;
    B.radial(ring,i%4?m.trim:m.dark,a,[RR+6.6,RR+8.4],[1,1],[RZ-4.6,RZ+4.6],undefined,0,true);
    if(i%3===0)B.radial(ring,m.bronze,a+.06,[RR+6.5,RR+9.6],[5,4],[RZ+4.8,RZ+7.6],undefined,0,true);}
  for(let i=0;i<6;i++){const a=i*Math.PI/3+Math.PI/6,c=Math.cos(a),s=Math.sin(a);
    B.beam(ring,m.dark,[c*44,s*44,RZ],[c*(RR-5),s*(RR-5),RZ],4,3,[0,0,1]);
    B.beam(ring,m.trim,[c*44,s*44,RZ+2],[c*(RR-5),s*(RR-5),RZ+2],1.2,1.2,[0,0,1]);
    B.box(ring,m.glass,[c*(RR-6.5),s*(RR-6.5),RZ],[2,2,2]);}
  B.lathe(ring,m.dark,[[RZ-4,42],[RZ-4,46],[RZ+4,46],[RZ+4,42]],48);
  for(let i=0;i<72;i++){const a=i*Math.PI/36;B.radial(ring,i%6?m.dark:m.trim,a,[RR-6.4,RR-5.6],[1.2,1.2],[RZ-7.2,RZ+7.2]);B.radial(ring,m.dark,a+Math.PI/72,[RR+3.6,RR+7.4],[.6,.6],[RZ-8.4,RZ-5.4],[RZ-8.4,RZ-5.4]);B.radial(ring,m.dark,a+Math.PI/72,[RR+3.6,RR+7.4],[.6,.6],[RZ+5.4,RZ+8.4]);}
  B.lathe(root,m.trim,[[RZ-9,hw(RZ)-1],[RZ-9,44],[RZ-5,44],[RZ-5,41.6]],48);
  B.lathe(root,m.trim,[[RZ+5,41.6],[RZ+5,44],[RZ+9,44],[RZ+9,hw(RZ)-1]],48);

  yield;
  // ---- Flank berth pylons with cradles, and side hangar slits. ----
  for(const side of [1,-1])B.at(side>0?IDENT:MIRROR_X,[hw(64)-1,-6,64],1,()=>{
    dockArm(K,root,48,{w:6,h:5,cradle:20,mat:m.hull});
    B.box(root,m.trim,[24,2.8,0],[48,.8,6.4]);
    for(const x of [12,30])B.at(IDENT,[x,2.6,0],1,()=>spire(K,root,[[0,1.6],[3,1.2],[5,2],[6,.8],[12,0]],{mat:m.trim,seg:8}));
  });
  for(const s of [-1,1]){const z=-22,x=s*(hw(z)+.2);
    B.box(root,m.dark,[x,-6,z],[1,9,26]);
    for(const y of [-1,-11])B.box(root,m.trim,[x+s*.6,y,z],[1,1.2,28]);
    for(const dz of [-14,14])B.box(root,m.trim,[x+s*.6,-6,z+dz],[1,11,1.2]);
    for(let k=0;k<6;k++)B.box(root,m.bay,[x+s*.9,-10.2,z-10+k*4],[.4,.4,1.2]);}

  yield;
  // ---- Bow: twin Primus prongs (each a berth), framing the arrival bay. ----
  B.at(IDENT,[0,-2,0],1,()=>bayHead(K,root,{z0:92,z1:118,W:19,H:15,bw:11,bh:6.5,by:0,depth:9,chamfer:.32,mat:m.accent,frameMat:m.trim,style:'centauri',sideModules:false,taper:.12}));
  for(const side of [1,-1])B.at(side>0?IDENT:MIRROR_X,[0,0,0],1,()=>{
    const A=[24,-4,70],C=[40,-6,130],E=[22,-8,176];let prev=bez(A,C,E,0);
    for(let i=1;i<=10;i++){const t=i/10,p=bez(A,C,E,t),w=9-6*t,h=12-7*t;
      B.beam(root,m.hull,prev,p,w,h);B.beam(root,m.trim,vadd(prev,[w*.5,0,0]),vadd(p,[w*.5,0,0]),1,h*.5);
      if(i%3===0)B.box(root,m.glass,vadd(p,[-w*.5-.1,1,0]),[.3,1.2,5]);prev=p;}
    B.box(root,m.trim,[22,-8,178],[3,3,4]);B.box(root,m.beacon,[22,-8,181],[1.4,1.4,1.4]);
    for(let k=0;k<5;k++)B.box(root,m.bay,[28-k*.6,-6+k*.0,100+k*14],[.8,.8,.8]);
    // Berth cradle on the prong's inner face.
    for(const z of [126,144])B.box(root,m.trim,[25,-6,z],[2.4,14,2.4]);B.box(root,m.dark,[25.6,-6,135],[1.2,10,16]);
  });

  yield;
  // ---- Dorsal ridge: pressurised domed modules, sensor arrays, and small spires as antennae. ----
  for(const [z,w,h,d] of [[-108,16,8,18],[-30,18,9,22],[56,14,7,18]]){
    const y=hh(z)+h/2-1;module(K,root,[0,y,z],[w,h,d],{chamfer:.35,mat:m.hull});
    B.at(IDENT,[0,y+h/2,z],1,()=>spire(K,root,[[-.4,w*.36],[2,w*.34],[4.4,w*.22],[5.6,w*.06]],{mat:m.accent,seg:16,courses:[1]}));}
  for(const [z,h] of [[-74,42],[20,30],[38,22],[-4,26]]){const y=hh(z)-1;
    B.at(IDENT,[0,y,z],1,()=>{spire(K,root,[[0,4],[h*.4,2.6],[h*.46,4.2],[h*.52,4.2],[h*.58,2.2],[h,.2]],{mat:m.hull,seg:12,courses:[h*.2,h*.49]});
      spire(K,root,[[h*.62,2.2],[h*.66,3.6],[h*.72,3.2],[h*.78,1.2]],{mat:m.trim,seg:12});B.box(root,m.beacon,[0,h+.6,0],[1,1,1]);});}
  B.at(basis([1,0,0],[0,0,-1],[0,1,0]),[14,hh(-56)+4,-56],1,()=>dish(K,root,8));
  B.at(basis([-1,0,0],[0,0,-1],[0,-1,0]),[0,-hh(-90)-3,-90],1,()=>dish(K,root,7));
  B.at(IDENT,[-14,hh(70)-1,70],1,()=>antennaFarm(K,root,8,5,seed+3));
  mast(K,root,[10,hh(-130)-1,-130],22);
  for(const s of [-1,1])for(let z=-120;z<80;z+=24)B.box(root,m.glow,[s*hw(z)*.55,hh(z)*.94,z],[1.2,.5,1.2]); // uplights on the shoulders

  const meshes=yield* B.buildSteps();
  return {meshes,rotating:[ring],animate(t){ring.rotation.z=t*.04;m.blink(t);},
    detail:{target:[0,-2,118],dir:[.55,.25,1],dist:120}};
});

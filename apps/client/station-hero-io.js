import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {makeStationBuilder,seeded,IDENT,basis,rotZ,vunit,vcross,module,tank,truss,ribRing,mast,dish,turretPod,dockArm,reactorEnd,bayHead,conduit,antennaFarm,b5Fin} from './station-kit.js';
import {kitMaterials,KITS} from './station-kit-paint.js';
import {yardGantry,cargoRack} from './station-roles.js';
import {stepped} from './build-queue.js';

// Io Transfer Point (sol-port, plan 2.3; B3 2026-12-05): the EarthForce freight hub at Jupiter, built in Babylon 4 and
// Babylon 5 language. One long axial spine, berth face +Z: aft reactor and hull-plated heat radiators (no solar cells),
// a big rotating habitat drum between stepped Babylon 4 armour collars with turret pods, then the heavy cargo yards round
// the spine (a freight gantry with bonded drums, a shipyard gantry with a hull in its cradle, container stacks above and a
// tank farm below), a forward hub with cobra-bay cubes, and the docking head with a recessed lit bay, berth arms and a
// moored freighter. Four gate-traffic buoys on outrigger booms mark the approach lane in front of the bay.

const MIRROR_X=basis([-1,0,0],[0,1,0],[0,0,1]);
const onHull=a=>{const up=[Math.cos(a),Math.sin(a),0],z=[0,0,1];return basis(vunit(vcross(up,z)),up,z);};

export const buildIoHero=stepped(function*(scene,root,material,{seed=1151}={}){
  const m=kitMaterials(scene,material,'earthforce'),kit=KITS.earthforce,r=seeded(seed);
  const B=makeStationBuilder(scene),K={B,m,kit,r,kitId:'earthforce'};
  const drum=new TransformNode('io rotating drum',scene);drum.parent=root;

  yield;
  // Babylon 4 armour collar: a stepped ring carrying radial armour plates, and turret pods on the diagonals.
  const collar=(z,R,pods=true)=>{
    B.lathe(root,m.trim,[[z-4,R-4],[z-4,R+2],[z-2.5,R+4],[z+2.5,R+4],[z+4,R+2],[z+4,R-4]],40);
    for(let i=0;i<32;i++){const a=(i+.5)*Math.PI/16;B.radial(root,i%4?m.hull:m.dark,a,[R+3.6,R+5.4],[2*Math.PI*(R+4)/32*.86,2*Math.PI*(R+5)/32*.8],[z-3.4,z+3.4],[z-2.4,z+2.4],0,true);}
    for(let i=0;i<16;i++){const a=i*Math.PI/8;B.radial(root,m.glow,a,[R+2.1,R+2.3],[1.2,1.2],[z-4.2,z-4],undefined,0,true);}
    if(pods)for(let i=0;i<(pods===8?8:4);i++){const a=Math.PI/4+i*Math.PI/(pods===8?4:2);B.at(onHull(a),[Math.cos(a)*(R+5.2),Math.sin(a)*(R+5.2),z],1,()=>turretPod(K,root,1.9));}
  };

  yield;
  // ---- Aft: reactor, hub, radiators. ----
  reactorEnd(K,root,-236,26,{vanes:8});
  B.lathe(root,m.hull,[[-206,18],[-204,28],[-200,32],[-164,32],[-160,26]],24);
  for(const z of [-196,-170])B.lathe(root,m.trim,[[z-1,31.8],[z-1,33],[z+1,33],[z+1,31.8]],24);
  for(let i=0;i<24;i++){const a=(i+.5)*Math.PI/12;B.radial(root,i%3?m.dark:m.accent,a,[31.6,33.4],[5,4.4],[-192,-186],undefined,0,true);
    B.radial(root,m.glow,a,[32.1,32.3],[1.4,1.4],[-182,-174],undefined,0,true);}
  yield;
  // Babylon 5 collector blades: pointed dark-cell blades on spines, in two rows on the diagonals.
  for(let k=0;k<4;k++){const a=Math.PI/4+k*Math.PI/2;for(const zc of [-195,-173])b5Fin(K,root,a,33,72,zc,18);}
  for(let i=0;i<8;i++){const a=(i+.5)*Math.PI/4;conduit(K,root,[[Math.cos(a)*32.6,Math.sin(a)*32.6,-204],[Math.cos(a)*32.6,Math.sin(a)*32.6,-162]],{r:.6});}
  collar(-158,32);

  yield;
  // ---- Twin rotating habitat drums (one frame), split by a heavy static armour collar. ----
  const RD=54;
  for(const [Z0,Z1] of [[-152,-116],[-104,-68]]){const zc=(Z0+Z1)/2;
    B.lathe(drum,m.dark,[[Z0,30],[Z0,46]],48);
    B.lathe(drum,m.hull,[[Z0,46],[Z0+3,RD],[Z1-3,RD],[Z1,46]],96);
    B.lathe(drum,m.dark,[[Z1,46],[Z1,30]],48);
    B.lathe(drum,m.accent,[[zc-3,RD-.1],[zc-3,RD+.45],[zc+3,RD+.45],[zc+3,RD-.1]],64);
    for(const z of [Z0+5,Z1-5])ribRing(K,drum,z,RD,{teeth:96,width:2.6,height:1.6,mat:m.hull});
    for(let i=0;i<28;i++){const a=(i+.5)*2*Math.PI/28;
      for(const [z0,z1] of [[Z0+8,zc-4.5],[zc+4.5,Z1-8]]){B.radial(drum,m.dark,a,[RD-.1,RD+.5],[1.5,1.5],[z0,z1],undefined,0,true);B.radial(drum,m.glow,a,[RD+.45,RD+.6],[.45,.45],[z0+.4,z1-.4],undefined,0,true);}
      B.radial(drum,i%2?m.hull:m.dark,a+Math.PI/28,[RD-.1,RD+.9],[1,.7],[Z0+8,Z1-8],undefined,0,true);}
    for(let i=0;i<16;i++){const a=(i+.5)*Math.PI/8;B.radial(drum,m.hull,a,[RD+.3,RD+2.2],[6,5],[Z0+.5,Z0+3],undefined,0,true);B.radial(drum,m.hull,a,[RD+.3,RD+2.2],[6,5],[Z1-3,Z1-.5],undefined,0,true);}
    for(let i=0;i<120;i++){const a=i*Math.PI/60;B.radial(drum,m.glow,a,[RD+.1,RD+.4],[1.1,1.1],[zc-5.4,zc-4.6],undefined,0,true);B.radial(drum,m.glow,a,[RD+.1,RD+.4],[1.1,1.1],[zc+4.6,zc+5.4],undefined,0,true);}}
  collar(-110,44);collar(-64,32);

  yield;
  // ---- Core spine and the cargo yards (z -60 .. 76). ----
  B.lathe(root,m.dark,[[-162,9],[112,9]],16);
  truss(K,root,[0,0,-60],[0,0,78],26,12,{bar:1.4});
  for(const a of [.4,2.5,4.2])B.beam(root,m.trim,[Math.cos(a)*7,Math.sin(a)*7,-60],[Math.cos(a)*7,Math.sin(a)*7,78],1.3,1.3);
  B.at(onHull(0),[13,0,10],1,()=>yardGantry(K,root,{len:116,w:48,h:34,lift:7,freight:true}));
  B.at(onHull(Math.PI),[-13,0,10],1,()=>yardGantry(K,root,{len:116,w:48,h:34,lift:7}));
  for(const z of [-36,-12,12,36,60])B.at(onHull(Math.PI/2),[0,13,z],1,()=>cargoRack(K,root,{cols:5,rows:4,deep:3}));
  for(let i=0;i<8;i++){const x=i%2?11:-11,z=-38+Math.floor(i/2)*30;B.at(IDENT,[x,-24,z],1,()=>tank(K,root,7,18,{bands:3,mat:i%3===1?m.accent:m.hull}));
    B.beam(root,m.dark,[x*.4,-12,z],[x,-17,z],2,2);}
  yield;
  // Cargo-transfer frame: two great square portals round the yards, joined at the corners, with crane bridges and
  // slung container pods (the silhouette that tells Io from any spindle).
  const FS=78;
  for(const z of [-50,70]){for(const [a,b] of [[[-FS,-FS,z],[FS,-FS,z]],[[-FS,FS,z],[FS,FS,z]],[[-FS,-FS,z],[-FS,FS,z]],[[FS,-FS,z],[FS,FS,z]]]){B.beam(root,m.hull,a,b,7,7,[0,0,1]);B.beam(root,m.accent,a.map((v,i)=>i===2?v+3.6:v),b.map((v,i)=>i===2?v+3.6:v),4,4,[0,0,1]);}
    for(const [x,y] of [[-1,-1],[1,-1],[1,1],[-1,1]]){B.box(root,m.trim,[x*FS,y*FS,z],[11,11,9]);B.box(root,m.beacon,[x*(FS+6),y*(FS+6),z],[1.6,1.6,1.6]);}
    for(let k=0;k<4;k++){const a=Math.PI/4+k*Math.PI/2;B.beam(root,m.dark,[Math.cos(a)*30,Math.sin(a)*30,z],[Math.cos(a)*FS*1.38,Math.sin(a)*FS*1.38,z],3,3,[0,0,1]);}
    for(let k=0;k<12;k++){const t=-FS+6+k*(2*FS-12)/11;for(const s of [-1,1]){B.box(root,m.glow,[t,s*(FS+3.6),z],[1.6,.4,1.6]);B.box(root,m.glow,[s*(FS+3.6),t,z],[.4,1.6,1.6]);}}}
  for(const [x,y] of [[-1,-1],[1,-1],[1,1],[-1,1]])truss(K,root,[x*FS,y*FS,-46],[x*FS,y*FS,66],5,10,{bar:.9});
  for(const [y,z] of [[FS-4,-8],[-FS+4,28]]){B.box(root,m.accent,[0,y,z],[2*FS,4,6]);B.box(root,m.dark,[20,y-4*Math.sign(y),z],[8,5,8]);
    for(let k=0;k<3;k++)B.box(root,k%2?m.trim:m.hull,[20,y-(10+k*5)*Math.sign(y),z],[10,4.4,5]);}
  for(const s of [-1,1])for(let k=0;k<4;k++){const z=-34+k*28;B.box(root,k%2?m.accent:m.hull,[s*(FS-8),0,z],[8,22,12]);B.box(root,m.dark,[s*(FS-3.6),0,z],[2,14,8]);}
  B.box(root,m.dark,[0,-13.5,10],[10,2,130]);
  for(let z=-54;z<74;z+=8)B.box(root,m.glow,[0,-14.6,z],[1.6,.3,1.6]);
  collar(78,30,8);

  yield;
  // ---- Forward hub and neck. ----
  B.lathe(root,m.hull,[[82,28],[84,40],[86,46],[94,46],[106,32],[110,22]],64);
  B.lathe(root,m.trim,[[93.4,45.9],[93.4,46.8],[95,46.8],[95,42]],32);
  for(const z of [86,90.5,95])B.box(root,m.trim,[0,47.4,z],[5,4,3.4]);
  for(let i=0;i<16;i++){const a=(i+.5)*Math.PI/8;B.radial(root,i%2?m.hull:m.dark,a,[32.5,45.2],[4.8,7],[105.3,106.5],[94.3,95.5],0,true);
    B.radial(root,m.glow,a+Math.PI/16,[38,40],[.6,.6],[100.6,101],[99.2,99.6],0,true);}
  for(let i=0;i<12;i++){const a=r()*2*Math.PI;B.radial(root,r()<.5?m.dark:m.accent,a,[45.5,47+r()*1.5],[3+r()*3,3],[85.5,92],undefined,0,true);}

  yield;
  // ---- Docking head, bay, arms, freighter. ----
  const HZ0=110,HZ1=150,HW=34,HH=26,by=-3;
  bayHead(K,root,{z0:HZ0,z1:HZ1,W:HW,H:HH,bw:17,bh:8.5,by,depth:12,chamfer:.4,taper:.3});
  module(K,root,[0,HH+4,HZ0+13],[20,8,20],{chamfer:.3});
  for(const z of [HZ0+26,HZ0+31])B.box(root,m.trim,[0,HH+2,z],[5,4,3.4]);
  B.at(IDENT,[-14,HH,HZ0+28],1,()=>antennaFarm(K,root,10,6,seed+3));
  for(const s of [-1,1])B.at(IDENT,[s*24,HH,HZ0+6],1,()=>turretPod(K,root,1.5));
  const top=mast(K,root,[11,HH+8,HZ0+22],22);B.box(root,m.beacon,[top[0],top[1]-8,top[2]],[1,1,1]);
  B.at(basis([0,0,-1],[0,1,0],[1,0,0]),[HW+10,7,HZ0+10],1,()=>dish(K,root,6.5));
  for(const side of [1,-1])B.at(side>0?IDENT:MIRROR_X,[side*HW,-4,HZ0+14],1,()=>{
    const cr=dockArm(K,root,58,{w:6,h:4.8,cradle:20});
    if(side>0){module(K,root,[cr[0],0,cr[2]+8],[10,9,40],{chamfer:.3});B.box(root,m.accent,[cr[0],4.8,cr[2]+8],[4.4,.6,30]);B.box(root,m.dark,[cr[0],0,cr[2]-13],[7,7,4]);}
  });

  yield;
  // ---- Gate-traffic buoys on outrigger booms, marking the approach lane. ----
  for(let k=0;k<4;k++){const a=Math.PI/4+k*Math.PI/2,c=Math.cos(a),s=Math.sin(a),p0=[c*40,s*40,98],p1=[c*92,s*92,170];
    truss(K,root,p0,p1,4,8,{bar:.6});
    B.at(IDENT,p1,1,()=>{
      B.lathe(root,m.hull,[[-7,0],[-6,2.6],[-2,3.6],[3,3.6],[6,2.4],[7.5,0]],16);
      B.lathe(root,m.accent,[[-1.2,3.5],[-1.2,4],[1.2,4],[1.2,3.5]],16);
      B.lathe(root,k%2?m.bay:m.glow,[[4,2.9],[4,3.3],[4.8,3.1],[4.8,2.7]],16);
      B.box(root,m.beacon,[0,0,8.4],[1.6,1.6,1.6]);
      B.beam(root,m.dark,[0,3.4,0],[0,9,0],.4,.4);B.box(root,m.beacon,[0,9.4,0],[.8,.8,.8]);
    });}

  const meshes=yield* B.buildSteps();
  return {meshes,rotating:[drum],animate(t){drum.rotation.z=t*.05;m.blink(t);},
    detail:{target:[0,by,HZ1-2],dir:[.42,.18,1],dist:110}};
});

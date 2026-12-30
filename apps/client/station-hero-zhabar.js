import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {makeStationBuilder,seeded,IDENT,basis,rotZ,vadd,vsub,vscale,vunit,loft,hullSection,tank,truss,module,ribRing,mast,dish,reactorEnd,bayHead,conduit,antennaFarm,radiatorFin} from './station-kit.js';
import {kitMaterials,KITS} from './station-kit-paint.js';
import {stepped} from './build-queue.js';

// Freehold Freight Anchorage (zhabar-port, plan 2.3; B3 2026-12-05). Drazi, in Sunhawk hull language: an armoured
// bird-head hub whose hooked beak overhangs the docking bay on the berth face (+Z), a split dorsal crest, a rotating
// bolted hab drum round the hub, and two long paired berth spars a side, swept forward, carrying berth pods with docked
// Drazi freighters, stripe bands and running lights, and race-marker pylons with green lamps at the spar tips. Aft: a
// reactor end, reaction-mass tanks and hull-plated radiators.

const MIRROR_X=basis([-1,0,0],[0,1,0],[0,0,1]);
const SECS=[[-74,22,18],[-56,30,24],[-20,34,26],[10,34,25],[34,30,22],[50,24,20]];

export const buildZhabarHero=stepped(function*(scene,root,material,{seed=2267}={}){
  const m=kitMaterials(scene,material,'drazi'),kit=KITS.drazi,r=seeded(seed);
  const B=makeStationBuilder(scene),K={B,m,kit,r,kitId:'drazi'};
  const drum=new TransformNode('zhabar hab drum',scene);drum.parent=root;

  yield;
  // ---- Hub body and the bird head. ----
  loft(K,root,m.hull,SECS.map(([z,w,h])=>({z,pts:hullSection(w,h,12,3,0,1.1)})));
  for(const [z0,z1] of [[-60,-52],[26,32]])loft(K,root,m.accent,[z0,z1].map(z=>{const s=SECS.find(q=>q[0]>=z)||SECS.at(-1);return {z,pts:hullSection(s[1]+1.4,s[2]+1.4,12,3,0,1.1)};}));
  yield;
  // Bolted rib bands over the hub.
  for(let z=-70;z<48;z+=7){const s=SECS.find(q=>q[0]>=z)||SECS.at(-1);B.box(root,m.trim,[0,s[2]*1.1+.4,z],[s[1]*1.1,1,1.4]);for(const x of [-1,1])B.box(root,m.dark,[x*s[1]*.45,s[2]*1.1+1,z],[.8,.6,.8]);}
  yield;
  // Head: a raised brow block and the hooked beak overhanging the bay.
  B.hexa(root,m.hull,(sx,sy,sz)=>[sx*(sz<0?26:14),sz<0?(sy<0?2:24):(sy<0?6:20),sz<0?36:70]);
  B.hexa(root,m.accent,(sx,sy,sz)=>[sx*(sz<0?14:3),sz<0?(sy<0?6:20):(sy<0?-6:-1),sz<0?70:106]);
  B.hexa(root,m.dark,(sx,sy,sz)=>[sx*(sz<0?3:1),sz<0?(sy<0?19:21.2):(sy<0?-2:-.6),sz<0?70:106]);
  for(let k=0;k<6;k++){const z=40+k*5;B.box(root,m.trim,[0,2+(24-2)*(1-(z-36)/34*.18)+.6,z],[26-k*2.2,1,1.4]);}
  for(const s of [-1,1])for(let k=0;k<4;k++)B.box(root,m.glow,[s*(25-k*2.6),12,40+k*7],[.3,.6,4]);
  for(const s of [-1,1]){B.box(root,m.dark,[s*12,15,58],[3,3.4,8]);B.box(root,m.bay,[s*12,15,62.2],[2.2,1.4,.3]);} // eye floods
  B.box(root,m.beacon,[0,-6,107],[1.6,1.6,1.6]);
  bayHead(K,root,{z0:40,z1:78,W:24,H:14,bw:13,bh:6,by:-12,depth:10,chamfer:.34,sideModules:false});
  yield;
  // Split crest: two angular blades leaning out over the hub.
  for(const s of [-1,1])B.at(rotZ(Math.PI/2+s*.3),[0,0,0],1,()=>{
    B.slab(root,m.accent,[[0,-50],[14,-50],[64,6],[66,14],[0,30]],2.6,(u,v,t)=>[24+u,t,-10+v]);
    B.beam(root,m.trim,[24,0,-62],[90,0,4],1.4,3.4);B.box(root,m.beacon,[89,0,8],[1.6,1.6,1.6]);});

  yield;
  // ---- Rotating hab drum round the hub. ----
  const RD=40;
  B.lathe(drum,m.hull,[[-48,30],[-46,RD],[-16,RD],[-14,30]],64);
  for(const z of [-44,-31,-18])ribRing(K,drum,z,RD,{style:'bolted',teeth:72,width:2.4,height:1.6,mat:m.hull});
  B.lathe(drum,m.accent,[[-39,RD-.1],[-39,RD+.45],[-35,RD+.45],[-35,RD-.1]],64);
  for(let i=0;i<24;i++){const a=(i+.5)*Math.PI/12;B.radial(drum,m.dark,a,[RD-.1,RD+.5],[1.6,1.6],[-28,-21],undefined,0,true);B.radial(drum,m.glow,a,[RD+.45,RD+.6],[.5,.5],[-27.5,-21.5],undefined,0,true);}
  for(let i=0;i<12;i++){const a=i*Math.PI/6;B.radial(drum,m.hull,a,[RD,RD+2.4],[6,5],[-45,-40],undefined,0,true);}
  B.lathe(root,m.trim,[[-52,30],[-52,36],[-48.5,36],[-48.5,30]],32);B.lathe(root,m.trim,[[-13.5,30],[-13.5,36],[-10,36],[-10,30]],32);

  yield;
  // ---- Aft: reactor, tanks, radiators, antenna farm. ----
  reactorEnd(K,root,-110,20,{vanes:6});B.lathe(root,m.dark,[[-82,10],[-74,12]],16);
  for(let i=0;i<6;i++){const a=(i+.5)*Math.PI/3;B.at(IDENT,[Math.cos(a)*24,Math.sin(a)*20,-88],1,()=>tank(K,root,6,22,{bands:3,mat:i%2?m.accent:m.hull}));}
  for(const a of [Math.PI/2,-Math.PI/2])radiatorFin(K,root,a,[26,84],[-104,-86],{taper:.7});
  B.at(IDENT,[-10,26,-30],1,()=>antennaFarm(K,root,8,6,seed+5));
  mast(K,root,[8,24,20],20);

  yield;
  // ---- Paired berth spars, swept forward, with berth pods, docked freighters and race markers. ----
  const freighter=(p)=>{B.hexa(root,m.hull,(sx,sy,sz)=>[p[0]+sx*(sz<0?6:3),p[1]+sy*(sz<0?4:2.2),p[2]+(sz<0?-10:14)]);
    B.hexa(root,m.accent,(sx,sy,sz)=>[p[0]+sx*(sz<0?3:1),p[1]+(sy<0?2:3.4),p[2]+(sz<0?2:20)]);B.box(root,m.glow,[p[0],p[1],p[2]-10.2],[4,2,.3]);};
  for(const side of [1,-1])B.at(side>0?IDENT:MIRROR_X,[0,0,0],1,()=>{
    for(const [y,zr,len] of [[12,-6,196],[-16,4,176]]){
      const R=[28,y,zr],T=[len,y,zr+72],d=vunit(vsub(T,R)),at=t=>vadd(R,vscale(vsub(T,R),t));
      B.hexa(root,m.hull,(sx,sy,sz)=>{const p=sz<0?R:T;return [p[0],p[1]+sy*(sz<0?5:3),p[2]+sx*(sz<0?8:4)];});
      B.hexa(root,m.accent,(sx,sy,sz)=>{const p=sz<0?at(.02):at(.98);return [p[0],p[1]+(sz<0?5:3)+(sy<0?-.1:.7),p[2]+sx*(sz<0?5:2.6)];});
      truss(K,root,vadd(R,[6,-9,0]),vadd(T,[-4,-6,0]),3.4,14,{bar:.6});
      for(let k=1;k<10;k++){const p=at(k/10);B.box(root,k%3===0?m.trim:m.dark,p,[2,(8-k*.4)*1.25,(14-k*.8)*1.1]);}
      for(let k=0;k<22;k++){const p=at((k+.5)/22);for(const s of [-1,1])B.box(root,m.glow,vadd(p,[0,0,s*(7-k*.18)]),[1.6,.4,.3]);}
      for(const [t,docked] of [[.38,true],[.62,false],[.86,true]]){const p=at(t);
        module(K,root,[p[0],p[1]-9,p[2]+2],[9,7,16],{chamfer:.3});for(const s of [-1,1])B.box(root,m.trim,[p[0],p[1]-9,p[2]+2+s*5],[10.2,8.2,1.2]);
        B.box(root,m.bay,[p[0],p[1]-9,p[2]+10.2],[4,2.4,.3]);B.beam(root,m.dark,[p[0],p[1]-3,p[2]],[p[0],p[1]-5.5,p[2]],2,2);
        if(docked)freighter([p[0],p[1]-9,p[2]+24]);}
      // Race marker pylon at the tip: a striped fin and a green lamp.
      B.slab(root,m.trim,[[-6,0],[6,0],[3,22],[-1,24]],1.6,(u,v,t)=>[T[0]+t,T[1]+v,T[2]+u],[12,24]);
      B.box(root,m.beacon,[T[0],T[1]+25,T[2]],[2,2,2]);B.box(root,m.beacon,[T[0],T[1]-4,T[2]+5],[1.4,1.4,1.4]);
      conduit(K,root,[vadd(R,[0,-4,4]),vadd(at(.5),[0,-4,4])],{r:.6});
    }
    B.at(basis([0,0,-1],[0,1,0],[1,0,0]),[30,-2,10],1,()=>dish(K,root,5));
  });

  const meshes=yield* B.buildSteps();
  return {meshes,rotating:[drum],animate(t){drum.rotation.z=-t*.06;m.blink(t);},detail:{target:[0,-12,76],dir:[.45,.2,1],dist:85}};
});

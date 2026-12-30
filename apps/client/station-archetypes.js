import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {makeStationBuilder,seeded,basis,rotZ,IDENT,vunit,vcross,chamferRect,module,tank,truss,ribRing,collectorFin,mast,dish,turretPod,dockArm,reactorEnd,bayHead,b5Fin,conduit,antennaFarm} from './station-kit.js';
import {kitMaterials,portMaterials,rockMaterial,KITS} from './station-kit-paint.js';
import {buildRing} from './station-archetype-ring.js';
import {buildCluster} from './station-archetype-cluster.js';
import {buildYard} from './station-archetype-yard.js';
import {buildSpire} from './station-archetype-spire.js';
import {STATION_DESIGNS,stationDesignFor} from '../../packages/sim/station-designs.mjs';
import {buildCentauriPrimeHero} from './station-heroes.js';
import {buildNarnHero} from './station-hero-narn.js';
import {buildIoHero} from './station-hero-io.js';
import {buildMinbarHero} from './station-hero-minbar.js';
import {buildZhabarHero} from './station-hero-zhabar.js';
import {buildBrakirHero} from './station-hero-brakir.js';
import {buildVorlonHomeworldHero,buildVorlonApproachHero} from './station-hero-vorlon.js';
import {buildZhadumHero} from './station-hero-zhadum.js';
import {stepped} from './build-queue.js';

// Hero recipes by the design's heroBuilder id (packages/sim/station-designs.mjs). Babylon 5 keeps station.js.
export const HERO_BUILDERS={
  narn:buildNarnHero,centauri_prime:buildCentauriPrimeHero,io:buildIoHero,minbar:buildMinbarHero,zhabar:buildZhabarHero,
  brakir:buildBrakirHero,vorlon_homeworld:buildVorlonHomeworldHero,vorlon_approach:buildVorlonApproachHero,zhadum:buildZhadumHero,
};

// Archetype recipes (station models plan 2.2) built from the station kit, in game metres, berth face toward +Z.
// One recipe, many kits: the recipe places the same parts from the seed; the kit supplies materials and the style block
// (fin shape, rib style, head shape, greeble set, arm pairs), so an EarthForce and a Drazi spindle share their massing
// but read as different builders. Showcase batch 2026-12-05: standalone renders only, not wired into scene.js yet.

// Basis that stands a part on a cylinder of the Z axis at polar angle a (local Y outward, local Z along the axis).
const onHull=a=>{const up=[Math.cos(a),Math.sin(a),0],z=[0,0,1];return basis(vunit(vcross(up,z)),up,z);};
const MIRROR_X=basis([-1,0,0],[0,1,0],[0,0,1]);

// Spindle: aft reactor, lattice spine with tanks, a static rear hub carrying the fins, one rotating habitat drum, a
// forward hub, and a docking head with a recessed lit bay on the berth face, flanked by berth arms.
export const buildSpindle=stepped(function*(scene,root,material,kitId,{seed=1201,roles=['trade'],m:mOver=null}={}){
  const m=mOver||kitMaterials(scene,material,kitId),kit=KITS[kitId],st=kit.style,r=seeded(seed);
  const B=makeStationBuilder(scene),K={B,m,kit,r};
  const drum=new TransformNode('spindle rotating drum',scene);drum.parent=root;
  const RD=46,Z0=-12,Z1=72,bolted=st.rib!=='toothed';

  yield;
  // ---- Rotating drum. ----
  B.lathe(drum,m.dark,[[Z0,26],[Z0,40]],48);
  B.lathe(drum,m.hull,[[Z0,40],[Z0+3,RD],[Z1-3,RD],[Z1,40]],96);
  B.lathe(drum,m.dark,[[Z1,40],[Z1,26]],48);
  const bands=bolted?[[0,10],[40,47],[50,57]]:[[1,15],[44,58]];
  for(const [a,b] of bands)B.lathe(drum,m.accent,[[a,RD-.1],[a,RD+.45],[b,RD+.45],[b,RD-.1]],64);
  for(const z of [Z0+4.5,30,Z1-4.5])ribRing(K,drum,z,RD,{style:bolted?'bolted':'toothed',teeth:96,width:2.6,height:1.6,mat:m.hull});
  yield;
  // Window rails: dark channels with lit strips, 24 around, in the two habitat zones between the ribs.
  for(let i=0;i<24;i++){const a=(i+.5)*2*Math.PI/24;
    for(const [z0,z1] of [[17,28],[33,42]]){
      B.radial(drum,m.dark,a,[RD-.1,RD+.5],[1.5,1.5],[z0,z1],undefined,0,true);
      B.radial(drum,m.glow,a,[RD+.45,RD+.6],[.45,.45],[z0+.4,z1-.4],undefined,0,true);
    }}
  yield;
  // Hab blisters and service blocks, seeded (same seed family across kits: the same places, different faction parts).
  // Ordered hab modules: rings of blisters in the grey zones, regular spacing (no random scatter over the bands).
  for(const [z0,len,n] of [[Z0+16.5,5,16],[44.5,4,12],[60,6,16]])for(let i=0;i<n;i++){const a=(i+.5)*2*Math.PI/n;
    B.radial(drum,m.hull,a,[RD-.2,RD+1.8],[5,4.2],[z0,z0+len],undefined,0,true);B.radial(drum,m.dark,a,[RD+1.7,RD+2.1],[3.4,3],[z0+.6,z0+len-.6],undefined,0,true);
    B.radial(drum,m.glow,a,[RD+.8,RD+1.1],[.3,.3],[z0-.01,z0+len+.01].map((z,k)=>k?z:z),undefined,2.6,true);}
  for(let i=0;i<0;i++){
    const a=r()*2*Math.PI,len=2+r()*6,z=Z0+7+r()*(Z1-Z0-14-len);
    if((z<31.5&&z+len>28.5)||(Math.abs(z-16)<2))continue;
    const h=.8+r()*2.2,w=2+r()*4;
    B.radial(drum,r()<.55?m.dark:m.hull,a,[RD-.2,RD+h],[w,w*.8],[z,z+len],undefined,0,true);
  }
  yield;
  // Recessed window bands: raised lips with a dark channel and a lit strip between them.
  for(const z of [22.5,37.5,Z0+11,Z1-11]){for(const dz of [-1.6,1.6])B.lathe(drum,m.hull,[[z+dz-.4,RD-.1],[z+dz-.4,RD+1.1],[z+dz+.4,RD+1.1],[z+dz+.4,RD-.1]],96);
    B.lathe(drum,m.dark,[[z-1.2,RD+.15],[z+1.2,RD+.15]],96);for(let i=0;i<120;i++){const a=i*Math.PI/60;B.radial(drum,m.glow,a,[RD+.1,RD+.4],[1.1,1.1],[z-.45,z+.45],undefined,0,true);}}
  yield;
  // Longitudinal stringers between the window rails (relief on the drum skin).
  for(let i=0;i<24;i++){const a=i*2*Math.PI/24;for(const [z0,z1] of [[Z0+7,Z0+15.5],[17,28],[33,42],[Z1-15.5,Z1-7]])B.radial(drum,i%2?m.hull:m.dark,a,[RD-.1,RD+.9],[1,.7],[z0,z1],undefined,0,true);}
  if(!bolted)for(let i=0;i<8;i++){const a=i*Math.PI/4+.2;B.radial(drum,m.accent,a,[RD-.1,RD+2.6],[6,5],[48,55],undefined,0,true);}
  yield;
  // Static bearing collars at both drum ends.
  for(const [za,zb] of [[Z0-7,Z0-.4],[Z1+.4,Z1+7]]){
    B.lathe(root,m.trim,[[za,30],[za,36],[zb,36],[zb,30]],48);
    for(let i=0;i<36;i++){const a=i*Math.PI/18;B.radial(root,m.dark,a,[35.6,37.2],[2.2,1.8],[za+.8,zb-.8],undefined,0,true);}
  }

  yield;
  // ---- Rear hub (static), z -50 .. -19, faceted. ----
  B.lathe(root,m.hull,[[-64,12],[-62,20],[-58,30],[-24,30],[-21,28],[-19,22],[-19,14]],16);
  for(const z of [-56,-47])B.lathe(root,m.trim,[[z-.8,29.8],[z-.8,31],[z+.8,31],[z+.8,29.8]],16);
  B.lathe(root,m.trim,[[-37.2,29.8],[-37.2,31.2],[-34.8,31.2],[-34.8,29.8]],16);
  for(let i=0;i<16;i++){const a=(i+.5)*Math.PI/8;if(r()<.3)continue;
    B.radial(root,i%3?m.dark:m.accent,a,[29.6,31.4+r()*1.4],[4+r()*3,4],[-45+r()*4,-39+r()*2],undefined,0,true);
    B.radial(root,m.dark,a,[29.6,30.8],[2.4,2.4],[-32,-25],undefined,0,true);
    B.radial(root,m.glow,a,[30.7,30.9],[1.6,1.6],[-31.5,-25.5],undefined,0,true);}
  yield;
  // Fins: EarthForce collector pairs up and down (Babylon 5 and 4 language); Drazi forward-swept spars and a split crest.
  // Armour collars at both hub ends (Babylon 4 language): stepped rings carrying radial armour plates.
  for(const z of [-60,-40,-22,84]){B.lathe(root,m.trim,[[z-2,29.5],[z-2,32.5],[z-1,33.5],[z+1,33.5],[z+2,32.5],[z+2,29.5]],32);
    for(let i=0;i<24;i++){const a=(i+.5)*Math.PI/12;B.radial(root,i%4?m.hull:m.dark,a,[33.2,34.6],[7.4,7],[z-1.6,z+1.6],[z-1,z+1],0,true);}}
  for(let i=0;i<10;i++){const a=(i+.25)*Math.PI/5;conduit(K,root,[[Math.cos(a)*30.8,Math.sin(a)*30.8,-57],[Math.cos(a)*30.8,Math.sin(a)*30.8,-25]],{r:.55});}
  if(st.fin==='collector'){
    // Babylon 5 style: a boom pod up and down, three pointed collector blades on each, a lit tip lamp.
    for(const a of [Math.PI/2,-Math.PI/2]){
      B.at(rotZ(a),[0,0,0],1,()=>{B.box(root,m.hull,[35,0,-40],[8,9,46]);B.hexa(root,m.hull,(sx,sy,sz)=>[35+sx*(sz<0?4:1),sy*(sz<0?4.5:1),sz<0?-17:-11]);
        for(let z=-61;z<-19;z+=2.4)if(r()<.7)B.box(root,r()<.6?m.dark:m.trim,[39.2+(r()<.5?0:.05),(r()-.5)*6,z],[.4,1+r()*3,1.4+r()*1.2]);
        B.box(root,m.dark,[39.3,0,-40],[.1,.6,44]);});
      // Radiator fins (Babylon 5 and 4 heat radiators): framed ribbed panels in pairs, short and armoured at the root.
      for(const [z0,z1] of [[-60,-42],[-37,-19]]){collectorFin(K,root,a,[40,96],[z0,z1],{mat:m.hull,taper:.78,thick:1.4});
        B.at(rotZ(a),[0,0,0],1,()=>{for(let k=1;k<9;k++){const x=40+k*6;B.beam(root,m.dark,[x,.9,z0+1.5],[x,.9,z1-1.5],.8,.5);B.beam(root,m.dark,[x,-.9,z0+1.5],[x,-.9,z1-1.5],.8,.5);}
          B.box(root,m.accent,[68,0,(z0+z1)/2],[54,1.8,1.6]);});}
    }
  }else{
    for(const side of [1,-1])B.at(side>0?IDENT:MIRROR_X,[0,0,0],1,()=>{
      // Spar: a wedge girder sweeping forward to a berth pod, with plating on top and floods underneath.
      B.hexa(root,m.hull,(sx,sy,sz)=>{const t=sz<0?0:1,x=29+t*104,z=-40+t*58+sx*(sz<0?10:4),y=sy*(sz<0?5:2.4);return [x,y,z];});
      B.hexa(root,m.accent,(sx,sy,sz)=>{const t=sz<0?.05:.95,x=29+t*104,z=-40+t*58+sx*(sz<0?7:3),y=(sz<0?5:2.4)+(sy<0?-.1:.7);return [x,y,z];});
      truss(K,root,[34,-9,-38],[128,-7,16],4,9,{bar:.7});
      module(K,root,[142,0,22],[17,14,38],{chamfer:.25});
      for(const z of [8,16,24,32])B.box(root,m.trim,[142,0,z],[18.4,15.4,1.2]);
      B.box(root,m.dark,[142,0,42],[12,9,2]);B.box(root,m.bay,[142,0,43.1],[8,.6,.2]);
      for(const y of [-7.6,7.6])B.box(root,m.accent,[142,y,22],[10,1.2,34]);
      for(let k=0;k<5;k++){const t=.15+k*.17;B.box(root,m.dark,[29+t*104,-3.6,-40+t*58],[2.4,1.6,2.4]);B.box(root,m.glow,[29+t*104,-4.5,-40+t*58],[1.6,.3,1.6]);}
      B.box(root,m.beacon,[142,8.2,36],[1.4,1.4,1.4]);
    });
    for(const s of [-1,1])B.at(rotZ(Math.PI/2+s*.24),[0,0,0],1,()=>{ // split crest: two angular blades over the rear hub
      const poly=[[0,-14],[12,-14],[78,4],[80,10],[0,14]];
      B.slab(root,m.accent,poly,2.4,(u,v,t)=>[29+u,t,-34+v]);
      B.beam(root,m.trim,[29,0,-48],[109,0,-29],1.4,3.2);
      B.box(root,m.beacon,[108,0,-25],[1.6,1.6,1.6]);
    });
  }
  yield;
  // Turret pods (EarthForce grid) or work floods (Drazi) on the rear hub.
  for(let i=0;i<4;i++){const a=Math.PI/4+i*Math.PI/2;
    B.at(onHull(a),[Math.cos(a)*30,Math.sin(a)*30,-30],1,()=>{
      if(st.greebles.includes('turret'))turretPod(K,root,1.5);
      else{B.box(root,m.dark,[0,1.2,0],[4,2.4,4]);B.box(root,m.glow,[0,2.2,2.1],[3,1.2,.3]);}
    });}

  yield;
  // ---- Spine: lattice truss with a core, tanks and pipe runs, z -122 .. -50. ----
  B.lathe(root,m.dark,[[-124,6],[-50,6]],16);
  truss(K,root,[0,0,-122],[0,0,-51],22,8,{bar:1.3});
  const tanks=st.greebles.includes('tank')?6:4;
  for(let i=0;i<tanks;i++){const a=(i+.5)*2*Math.PI/tanks;B.at(IDENT,[Math.cos(a)*18.5,Math.sin(a)*18.5,-86],1,()=>tank(K,root,6,30,{mat:i%2&&bolted?m.accent:m.hull}));
    B.beam(root,m.trim,[Math.cos(a)*11,Math.sin(a)*11,-86],[Math.cos(a)*13,Math.sin(a)*13,-86],2,2,[0,0,1]);}
  for(const a of [.3,2.4,4.1])B.beam(root,m.trim,[Math.cos(a)*8,Math.sin(a)*8,-120],[Math.cos(a)*8,Math.sin(a)*8,-50],1.2,1.2);
  reactorEnd(K,root,-154,23);
  yield;
  // Radiator stacks along the spine (Babylon 4 and Omega industrial look) and an antenna farm on the rear hub.
  for(const s of [-1,1])for(let k=0;k<7;k++){const z=-116+k*9;B.box(root,k%2?m.dark:m.trim,[s*16.5,0,z],[9,.6,6.4]);B.box(root,m.dark,[s*12,0,z],[2,2,1.2]);
    if(!bolted)B.box(root,m.collector,[s*16.5,.4,z],[8.4,.2,5.8]);}
  B.at(onHull(Math.PI/2+.5),[Math.cos(Math.PI/2+.5)*30,Math.sin(Math.PI/2+.5)*30,-50],1,()=>antennaFarm(K,root,8,5,seed+11));
  B.at(onHull(-Math.PI/2+.5),[Math.cos(-Math.PI/2+.5)*30,Math.sin(-Math.PI/2+.5)*30,-28],1,()=>antennaFarm(K,root,6,4,seed+13));

  yield;
  // ---- Forward hub and neck (static), z 79 .. 110. ----
  B.lathe(root,m.hull,[[79,30],[80,40],[82,44],[90,44],[100,30],[104,22]],64);
  B.lathe(root,m.trim,[[89.6,43.9],[89.6,44.8],[91,44.8],[91,40]],32);
  B.lathe(root,m.dark,[[104,18],[111,18]],16);
  for(let i=0;i<8;i++){const a=i*Math.PI/4+Math.PI/8;B.radial(root,m.trim,a,[17.6,24],[2,1.4],[103,111],[104,107]);}
  if(st.greebles.includes('cube'))for(const z of [81,85.5,90])B.box(root,m.trim,[0,45.4,z],[5,4,3.4]); // cobra-bay launch cubes
  for(let i=0;i<10;i++){const a=r()*2*Math.PI;B.radial(root,r()<.5?m.dark:m.accent,a,[43.5,45+r()*1.5],[3+r()*3,3],[81.5,88],undefined,0,true);}
  yield;
  // Armour plates and a window ring on the forward cone.
  for(let i=0;i<16;i++){const a=(i+.5)*Math.PI/8;B.radial(root,i%2?m.hull:(bolted?m.accent:m.dark),a,[30.5,43.2],[4.6,6.8],[99.3,100.5],[90.3,91.5],0,true);
    B.radial(root,m.glow,a+Math.PI/16,[36.5,38.5],[.6,.6],[95.5,95.9],[94.1,94.5],0,true);}
  for(let i=0;i<6;i++){const a=(i+.5)*Math.PI/3;conduit(K,root,[[Math.cos(a)*7.5,Math.sin(a)*7.5,-122],[Math.cos(a)*7.5,Math.sin(a)*7.5,-52]],{r:.8,every:6});}

  yield;
  // ---- Docking head and the recessed bay on the berth face. ----
  const HZ0=111,HZ1=144,by=-3,wedge=st.head==='wedge',HW=wedge?28:30,HH=wedge?21:23;
  bayHead(K,root,{z0:HZ0,z1:HZ1,W:HW,H:HH,bw:wedge?12:15,bh:wedge?6.5:7.5,by,depth:10,chamfer:wedge?.34:.42,taper:wedge?0:.34});
  if(wedge){ // bird-head beak over the bay, exposed bolted ribs across the crown
    B.hexa(root,m.accent,(sx,sy,sz)=>[sx*(sz<0?22:5),sz<0?(sy<0?HH-9:HH+3):(sy<0?11:14),sz<0?HZ0+2:HZ1+18]);
    B.hexa(root,m.trim,(sx,sy,sz)=>[sx*(sz<0?22.5:5.4),sz<0?(sy<0?HH-10:HH-8.8):(sy<0?10:11.2),sz<0?HZ0+2:HZ1+18]);
    for(let k=0;k<7;k++){const z=HZ0+3+k*3.6;B.box(root,m.trim,[0,HH+.5,z],[2*HW-14,1,1.2]);for(const x of [-1,1])B.box(root,m.dark,[x*(HW-8),HH+1.1,z],[.8,.6,.8]);}
    B.box(root,m.beacon,[0,12.4,HZ1+18.5],[1.4,1.4,1.4]);
  }else{ // dorsal control block, cobra cubes and an antenna farm
    module(K,root,[0,HH+4,HZ0+12],[18,7,18],{chamfer:.3});
    for(const z of [HZ0+24,HZ0+29])B.box(root,m.trim,[0,HH+2,z],[5,4,3.4]);
    B.at(IDENT,[-12,HH,HZ0+27],1,()=>antennaFarm(K,root,9,6,seed+3));
    for(const s of [-1,1])B.at(IDENT,[s*22,HH,HZ0+6],1,()=>turretPod(K,root,1.3));
  }
  const mastTop=mast(K,root,[wedge?0:10,HH+(wedge?2:7.5),HZ0+(wedge?6:20)],wedge?24:18);
  B.box(root,m.beacon,[mastTop[0],mastTop[1]-7,mastTop[2]],[1,1,1]);
  if(st.greebles.includes('dish'))B.at(basis([0,0,-1],[0,1,0],[1,0,0]),[HW+9.5,6,HZ0+9],1,()=>dish(K,root,5.5));
  for(const sd of [-1,1])conduit(K,root,[[sd*20,18,104],[sd*24,HH-1,HZ0+1]],{r:.7});
  for(let i=0;i<8;i++){const a=i*Math.PI/4;conduit(K,root,[[Math.cos(a)*38,Math.sin(a)*38,96],[Math.cos(a)*24,Math.sin(a)*24,103.5]],{r:.5,every:4});}

  yield;
  // ---- Berth arms (trade role: liner moorings). EarthForce: one arm a side; Drazi: paired arms a side. ----
  const armYs=st.arms===2?[9,-12]:[-2];
  for(const side of [1,-1])for(const y of armYs)B.at(side>0?IDENT:MIRROR_X,[side*HW,y,HZ0+12],1,()=>{
    const cr=dockArm(K,root,st.arms===2?46:58,{w:st.arms===2?8:6,h:st.arms===2?6:4.6,cradle:st.arms===2?18:18});
    if(roles.includes('trade')&&side>0&&y===armYs[0]){ // a moored liner in one cradle
      module(K,root,[cr[0],0,cr[2]+8],[9,8,34],{chamfer:.3,mat:m.hull});
      B.box(root,m.accent,[cr[0],4.3,cr[2]+8],[4,.6,26]);
      B.box(root,m.dark,[cr[0],0,cr[2]-10],[6,6,3]);
    }
  });

  const meshes=yield* B.buildSteps();
  const turn=bolted?-1:1;
  return {meshes,rotating:[drum],animate(t){drum.rotation.z=turn*t*.06;m.blink(t);},
    detail:{target:[0,by,HZ1-2],dir:[.42,.18,1],dist:95},bounds:'see render stats'};
});

// Build one port from its station design (packages/sim/station-designs.mjs): archetype recipe, kit, per-port tint and
// weathering, roles, seed and form. Heroes with a builder use it; other heroes render on their fallback archetype.
const RECIPES={ring:buildRing,cluster:buildCluster,yard:buildYard,spire:buildSpire};
export const buildDesign=stepped(function*(scene,root,material,design){
  const {archetype,kit,variant,weathering,roles,seed,form,heroBuilder}=design;
  if(heroBuilder&&HERO_BUILDERS[heroBuilder])return yield* HERO_BUILDERS[heroBuilder].steps(scene,root,material);
  const m={...portMaterials(scene,material,kit,variant,weathering)};
  if(roles.includes('mining')){m.rock=rockMaterial(scene,material);m.collector=m.accent;}
  if(archetype==='spindle')return yield* buildSpindle.steps(scene,root,material,kit,{seed,roles,m});
  const fn=RECIPES[archetype];if(!fn)throw new Error('no archetype recipe for '+archetype);
  return yield* fn.steps(scene,root,{m,kit:KITS[kit],kitId:kit},{seed,roles,form});
});
export const buildPortDesign=stepped(function*(scene,root,material,portId){
  const d=stationDesignFor(portId);if(!d)throw new Error('unknown port '+portId);
  const s=STATION_DESIGNS[portId];return {...yield* buildDesign.steps(scene,root,material,d),port:portId,name:portId,design:s};
});

// Design registry for the render tool and the later wiring: '<archetype>:<kit>' or 'hero:<port>'.
export const KIT_DESIGNS={
  'spindle:earthforce':{port:'arcturus-port',name:'Deneb IV Passenger Transfer',build:(s,root,mat)=>buildSpindle(s,root,mat,'earthforce',{seed:1201,roles:['trade']})},
  'spindle:drazi':{port:'split_crest-port',name:'Krindar Carrier Hall',build:(s,root,mat)=>buildSpindle(s,root,mat,'drazi',{seed:1201,roles:['trade']})},
  'hero:narn':{port:'narn-port',name:'Narn Relief Anchorage',build:(s,root,mat)=>buildNarnHero(s,root,mat)},
  'hero:centauri_prime':{port:'centauri_prime-port',name:'Imperial Civil Arrivals',build:(s,root,mat)=>buildCentauriPrimeHero(s,root,mat)},
  'hero:io':{port:'sol-port',name:'Io Transfer Point',build:(s,root,mat)=>buildIoHero(s,root,mat)},
  'hero:minbar':{port:'minbar-port',name:'Yedor Delegation Anchorage',build:(s,root,mat)=>buildMinbarHero(s,root,mat)},
  'hero:zhabar':{port:'zhabar-port',name:'Freehold Freight Anchorage',build:(s,root,mat)=>buildZhabarHero(s,root,mat)},
  'hero:brakir':{port:'brakir-port',name:'Brakiri Clearing Station',build:(s,root,mat)=>buildBrakirHero(s,root,mat)},
  'hero:vorlon_homeworld':{port:'vorlon_homeworld-port',name:'Envoy reception point',build:(s,root,mat)=>buildVorlonHomeworldHero(s,root,mat)},
  'hero:vorlon_approach':{port:'vorlon_approach-port',name:'Border signal station',build:(s,root,mat)=>buildVorlonApproachHero(s,root,mat)},
  'hero:zhadum':{port:'zhadum-port',name:'Outer landing beacon',build:(s,root,mat)=>buildZhadumHero(s,root,mat)},
};
export function buildKitDesign(scene,root,material,id){
  let d=KIT_DESIGNS[id];
  if(!d&&/^(ring|cluster|yard|spire|spindle):[a-z]+(:[a-z]+)?$/.test(id)){ // '<archetype>:<kit>[:<form>]' with a demo seed and roles
    const [archetype,kit,form=null]=id.split(':'),roles={ring:['trade','science'],cluster:['rescue','science'],yard:['shipyard','refinery'],spire:['trade','science'],spindle:['trade']}[archetype];
    d={port:id,name:id,build:(s,root,mat)=>buildDesign(s,root,mat,{archetype,kit,form,roles,seed:4000+id.length*17,variant:{tint:kit==='league'?[.42,.78,.8]:[1,1,1]},weathering:.3})};}
  if(!d)throw new Error('unknown station design '+id);
  return {...d.build(scene,root,material),port:d.port,name:d.name};
}

import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {makeStationBuilder,seeded,IDENT,reactorEnd,vadd,vscale,radiatorFin} from './station-kit.js';
import {accentModule,crystalKeel,onHull,MIRROR_X,placeRoles,factionHead,formOf,module,mast,conduit,antennaFarm,dockArm,loft,collectorFin,sweep,bez,seededPort} from './station-roles.js';
import {stepped} from './build-queue.js';

// Ring archetype (plan 2.2: Stanford torus; Vree disc stack; Markab sphere hab; Minbari crystal arcs). A static axial hub
// along Z carries a rotating habitat ring on spokes, a docking head on the berth face (+Z), berth arms for trade, a
// service end aft and role modules on the aft hub. The seed sets ring radius, spoke count, section and greebles.
// K = {m: port materials, kit}. Rotating frame uses at most 4 materials (hull, accent, dark, glow).
export const buildRing=stepped(function*(scene,root,K0,{seed=1,roles=[],form=null}={}){
  const r=seededPort(seed),B=makeStationBuilder(scene),K={...K0,B,r},m=K.m,kf=formOf(K);
  const spin=new TransformNode('ring habitat (rotating)',scene);spin.parent=root;
  const crystal=kf==='crystal'||form==='crystal',disc=form==='disc',sphere=form==='sphere';
  const R=disc?70+r()*10:sphere?92+r()*8:100+r()*16,HW=disc?5:crystal?8:10+r()*3,HH=disc?6:crystal?11:11+r()*4,spokes=crystal?3:3+Math.floor(r()*3);
  const HUB=disc?18:26;

  yield;
  // ---- Static hub: stepped lathe with collars, plating, window bands. ----
  if(sphere){B.lathe(root,m.accent,Array.from({length:17},(_,i)=>{const a=-Math.PI/2+i*Math.PI/16;return [Math.sin(a)*46,Math.max(.01,Math.cos(a)*46)];}),48,{tile:6});
    for(const z of [-20,0,20])B.lathe(root,m.trim,[[z-1,Math.sqrt(46*46-z*z)-.3],[z-1,Math.sqrt(46*46-z*z)+.8],[z+1,Math.sqrt(46*46-z*z)+.8],[z+1,Math.sqrt(46*46-z*z)-.3]],48);
    for(let i=0;i<36;i++){const a=i*Math.PI/18;for(const z of [-26,-10,10,26])B.radial(root,m.glow,a,[Math.sqrt(46*46-z*z)-.2,Math.sqrt(46*46-z*z)+.25],[.8,.8],[z-2.4,z+2.4],undefined,0,true);}
    for(const z of [-34,-18,18,34]){const rr=Math.sqrt(46*46-z*z);B.lathe(root,m.trim,[[z-2.6,rr-.2],[z-2.6,rr+.9],[z+2.6,rr+.9],[z+2.6,rr-.2]],48);}
    for(let i=0;i<8;i++){const a=(i+.5)*Math.PI/4;B.radial(root,m.accent,a,[45,51],[9,8],[-5,5],undefined,0,true);B.radial(root,m.bay,a,[51,51.2],[5,5],[-1,1],undefined,0,true);B.radial(root,m.bay,a,[51,51.2],[1.6,1.6],[-3.4,3.4],undefined,0,true);}}
  const hubProf=crystal?null:[[-74,10],[-70,HUB*.8],[-66,HUB],[-24,HUB],[-20,HUB+4],[16,HUB+4],[20,HUB],[44,HUB*.8],[50,14]];
  if(hubProf){B.lathe(root,m.hull,hubProf,32,{tile:5});
    for(const z of [-60,-44,-28,-21,17,30])B.lathe(root,z>-25&&z<20?m.accent:m.trim,[[z-1.2,HUB-.2+(z>-21&&z<17?4:0)],[z-1.2,HUB+1.2+(z>-21&&z<17?4:0)],[z+1.2,HUB+1.2+(z>-21&&z<17?4:0)],[z+1.2,HUB-.2+(z>-21&&z<17?4:0)]],32);
    for(let i=0;i<24;i++){const a=(i+.5)*Math.PI/12;
      B.radial(root,i%3?m.hull:m.dark,a,[HUB-.2,HUB+1.4],[5,4.6],[-58,-46],undefined,0,true);
      B.radial(root,m.dark,a,[HUB-.1,HUB+.6],[1.6,1.6],[-40,-30],undefined,0,true);B.radial(root,m.glow,a,[HUB+.55,HUB+.7],[.6,.6],[-39.5,-30.5],undefined,0,true);
      B.radial(root,m.glow,a,[HUB+3.9,HUB+4.3],[.7,.7],[-14,10],undefined,0,true);}
    // Bearing race between the static hub and the ring hub.
    for(let i=0;i<48;i++){const a=i*Math.PI/24;B.radial(root,m.dark,a,[HUB+4,HUB+6],[2.4,2],[-6,6],undefined,0,true);}
  }else{ // Minbari crystal hub: a faceted hexagonal keel along Z
    crystalKeel(K,root,[[-124,1],[-100,9],[-70,18],[-40,25],[-10,30],[12,29],[30,24],[42,18],[50,12]],{n:12});
    for(let k=0;k<6;k++){const a=k*Math.PI/3,c=Math.cos(a),sn=Math.sin(a); // ridge fins along the keel
      sweep(B,root,m.accent,[[c*19,sn*19,-70],[c*31,sn*31,-30],[c*33,sn*33,-8],[c*27,sn*27,22]],[2,3.2,3,1],[6,9,8,2],[0,0,1]);
      sweep(B,root,m.glow,[[c*20.5,sn*20.5,-70],[c*35.6,sn*35.6,-30],[c*37.6,sn*37.6,-8],[c*28.8,sn*28.8,22]],[.4,.4,.4,.4],[.4,.4,.4,.4],[0,0,1]);}
  }

  if(hubProf){ // forward hub: berth-port collar, radial service modules, armour plates on the aft cone
    for(let i=0;i<4;i++){const a=(i+.5)*Math.PI/2;
      B.at(onHull(a),[Math.cos(a)*(HUB+3),Math.sin(a)*(HUB+3),-2],1,()=>{module(K,root,[0,4,0],[9,7,14],{chamfer:.3,mat:i%2?m.hull:m.accent});accentModule(K,root,[0,4,0],[9,7,14]);B.box(root,m.bay,[0,4,7.1],[4,2.4,.3]);});}
    for(let i=0;i<16;i++){const a=(i+.5)*Math.PI/8;B.radial(root,i%2?m.hull:m.dark,a,[12,HUB*.8-.5],[3.4,6],[-73,-73.6],[-69.8,-70.4],0,true);
      B.radial(root,m.trim,a,[HUB-.3,HUB+.9],[3,3],[-24,-20],undefined,0,true);}
    for(let i=0;i<12;i++){const a=i*Math.PI/6;conduit(K,root,[[Math.cos(a)*(HUB+.6),Math.sin(a)*(HUB+.6),-62],[Math.cos(a)*(HUB+.6),Math.sin(a)*(HUB+.6),-24]],{r:.45,every:6});}
  }else{ // crystal hub: three swept aft blades and a crown of shards
    for(let i=0;i<3;i++){const a=i*2*Math.PI/3+Math.PI/2,o=[Math.cos(a),Math.sin(a),0],side=[0,0,1];
      const P=bez(vadd(vscale(o,18),[0,0,-60]),vadd(vscale(o,60),[0,0,-80]),vadd(vscale(o,76),[0,0,-118]),9);
      sweep(B,root,m.hull,P,P.map((_,k)=>Math.max(1.5,16*(1-k/9))),P.map((_,k)=>Math.max(.6,5*(1-k/9))),side);
      sweep(B,root,m.glow,P.map(p=>vadd(p,vscale(o,.8))),P.map(()=>.4),P.map(()=>.4),side);}
    for(let i=0;i<9;i++){const a=i*2*Math.PI/9+.2,c=Math.cos(a),s=Math.sin(a),h=10+r()*14;
      B.hexa(root,m.collector,(sx,sy,sz)=>{const rr=sy<0?24:24+h,w=sy<0?3:.4;return [rr*c-sx*w*s,rr*s+sx*w*c,(sy<0?-12:-20)+sz*w];});}
  }

  yield;
  // ---- Rotating ring (or disc stack): torus section via lathe, frames, window rails, blisters, inner glazing. ----
  const arcs=crystal?[[0,2*Math.PI/3-.5],[2*Math.PI/3,4*Math.PI/3-.5],[4*Math.PI/3,2*Math.PI-.5]].map(([a,b])=>[a+.25,b+.25]):[[0,2*Math.PI]];
  for(const arc of arcs){const seg=crystal?64:96;
    if(disc){for(const [zc,rr] of [[-9,R],[9,R*.86]]){
        B.lathe(spin,zc>0?m.accent:m.hull,[[zc-HH,R*.35],[zc-HH,rr*.92],[zc-HH*.4,rr],[zc+HH*.4,rr],[zc+HH,rr*.9],[zc+HH,R*.35]],seg,{tile:6,arc});
        B.lathe(spin,m.glow,[[zc-.6,rr+.2],[zc+.6,rr+.2]],seg,{arc});
        for(let i=0;i<48;i++){const a=i*Math.PI/24;B.radial(spin,i%4?m.dark:m.accent,a,[rr*.5,rr*.9],[1.2,2.4],[zc+HH-.2,zc+HH+.6],undefined,0,true);}
        B.lathe(spin,m.accent,[[zc+HH+.1,rr*.74],[zc+HH+.1,rr*.62]],seg);B.lathe(spin,m.accent,[[zc-HH-.1,rr*.62],[zc-HH-.1,rr*.74]],seg);
        B.lathe(spin,m.glow,[[zc+HH+.2,rr*.8],[zc+HH+.2,rr*.78]],seg);B.lathe(spin,m.dark,[[zc-HH-.15,rr*.4],[zc-HH-.15,rr*.86]],seg);
        for(let i=0;i<16;i++){const a=(i+.5)*Math.PI/8;B.radial(spin,m.accent,a,[rr-1,rr+3.2],[7,6],[zc-HH*.5,zc+HH*.5],undefined,0,true);B.radial(spin,m.glow,a,[rr+3.1,rr+3.3],[4,4],[zc-1,zc+1],undefined,0,true);}}
      B.lathe(root,m.hull,[[24,14],[30,13],[35,9],[38,4],[39,.1]],32,{tile:6});B.lathe(root,m.glow,[[30.5,12.9],[31.5,12.5]],32);
      continue;}
    const prof=crystal?[[-HH,R-HW*.4],[0,R+HW*1.2],[HH,R-HW*.4],[0,R-HW*1.4],[-HH,R-HW*.4]]
      :[[-HH,R-HW+2],[-HH,R+HW-2],[-HH+2,R+HW],[HH-2,R+HW],[HH,R+HW-2],[HH,R-HW+2],[HH-2,R-HW],[-HH+2,R-HW],[-HH,R-HW+2]];
    B.lathe(spin,m.hull,prof,seg,{tile:5,arc});
    if(crystal){for(const p of prof.slice(0,4))B.lathe(spin,m.glow,[[p[0]-.35,p[1]+.25],[p[0]+.35,p[1]+.25]],seg,{arc});
      B.lathe(spin,m.accent,[[-HH*.5,R-HW*.9],[0,R-HW*1.45],[HH*.5,R-HW*.9]],seg,{arc});
      for(const sz of [-1,1]){const zc=sz*HH*1.25,pr=[[zc-sz*2,R-HW*.2],[zc+sz*1.5,R+HW*.55],[zc+sz*3,R-HW*.2],[zc+sz*.5,R-HW*.8],[zc-sz*2,R-HW*.2]]; // side ridges
        B.lathe(spin,m.hull,sz>0?pr:pr.slice().reverse(),seg,{tile:6,arc:[arc[0]+.06,arc[1]-.06]});B.lathe(spin,m.glow,[[zc+sz*1.5-.3,R+HW*.6],[zc+sz*1.5+.3,R+HW*.6]],seg,{arc:[arc[0]+.06,arc[1]-.06]});}
      B.lathe(spin,m.collector,[[-HH*.35,R+HW*.75],[0,R+HW*1.05],[HH*.35,R+HW*.75]],seg,{arc:[arc[0]+.1,arc[1]-.1]});continue;}
    B.lathe(spin,m.accent,[[-HH*.45,R+HW+.1],[-HH*.45,R+HW+.5],[HH*.45,R+HW+.5],[HH*.45,R+HW+.1]],seg);
    B.lathe(spin,m.glow,[[-HH*.3,R-HW-.1],[HH*.3,R-HW-.1]],seg); // inner glazing (agricultural windows)
  }
  if(crystal)for(const arc of arcs){ // inner accent arc joined by crystal ribs, pointed shard tips at the arc ends
    B.lathe(spin,m.accent,[[-3,R-HW*2.6],[0,R-HW*2.2],[3,R-HW*2.6],[0,R-HW*3],[-3,R-HW*2.6]],16,{tile:6,arc:[arc[0]+.12,arc[1]-.12]});
    B.lathe(spin,m.glow,[[-.3,R-HW*2.2+.2],[.3,R-HW*2.2+.2]],16,{arc:[arc[0]+.12,arc[1]-.12]});
    for(let k=1;k<16;k++){const a=arc[0]+(arc[1]-arc[0])*k/16,c=Math.cos(a),s=Math.sin(a);
      B.hexa(spin,m.hull,(sx,sy,sz)=>{const rr=sy<0?R-HW*2.4:R-HW*1.2,t=sx*(sy<0?1.6:2.4);return [rr*c-t*s,rr*s+t*c,sz*(sy<0?1.5:3)];});}
    // (arc ends stay blunt: pointed tip shards read as direction arrows)
  }
  if(!crystal&&!disc){
    const nF=12;for(let i=0;i<nF;i++){const a=i*2*Math.PI/nF;
      for(const o of [-.012,.012])B.radial(spin,m.dark,a+o,[R-HW-.2,R+HW+.3],[.9,.9],[-HH-.2,HH+.2],undefined,0,true); // paired sector frames
      for(const [z0,z1] of [[-HH*.8,-HH*.45],[HH*.45,HH*.8]])B.radial(spin,m.glow,a+Math.PI/nF,[R+HW+.45,R+HW+.6],[.45,.45],[z0,z1],undefined,0,true);}
    for(const s of [-1,1])for(let i=0;i<144;i++){const a=(i+.5)*2*Math.PI/144;if(i%4===0)continue;B.radial(spin,m.glow,a,[R-HW*.3,R+HW*.5],[.5,.5],s<0?[-HH-.12,-HH+.05]:[HH-.05,HH+.12],undefined,0,true);}
    // Habitat modules on the outer face, sector by sector, with window strips; docking ports under the ring.
    const nb=8+Math.floor(r()*5);for(let i=0;i<nb;i++){const a=(i+.5)*2*Math.PI/nb,w=10+r()*7;
      B.radial(spin,i%3===0?m.accent:m.hull,a,[R+HW-.2,R+HW+3.2],[w,w*.85],[-HH*.55,HH*.55],[-HH*.45,HH*.45],0,true);
      B.radial(spin,m.glow,a,[R+HW+3.1,R+HW+3.3],[w*.6,w*.6],[-.3,.3],undefined,0,true);
      B.radial(spin,m.dark,a+Math.PI/nb,[R-HW-3,R-HW+.2],[5,5],[-4,4],undefined,0,true);B.radial(spin,m.glow,a+Math.PI/nb,[R-HW-3.2,R-HW-2.9],[3,3],[-2,2],undefined,0,true);}
  }
  yield;
  // Spokes: tube with an elevator car and a truss alongside; Minbari: thick swept blade spokes.
  for(let i=0;i<spokes;i++){const a=i*2*Math.PI/spokes+(crystal?.25+Math.PI/3-.25:0),c=Math.cos(a),s=Math.sin(a),r0=(hubProf?HUB+6:28),r1=R-HW-(disc?R*.55-HW:0);
    if(crystal){const P=bez([c*r0,s*r0,-6],[c*(r0+r1)/2,s*(r0+r1)/2,10],[c*(r1+HW*.5),s*(r1+HW*.5),0],10),side=[-s,c,0];
      sweep(B,spin,m.hull,P,P.map((_,k)=>12-k*.7),P.map((_,k)=>5-k*.25),side);
      for(const o of [-1,1])sweep(B,spin,m.glow,P.map((p,k)=>[p[0]-s*o*(6-k*.35),p[1]+c*o*(6-k*.35),p[2]]),P.map(()=>.35),P.map(()=>.35),side);
      B.beam(spin,m.glow,[c*r0,s*r0,8.2],[c*(r1+HW*.5),s*(r1+HW*.5),3.2],.35,.35);continue;}
    if(disc)continue;
    B.radial(spin,m.hull,a,[r0,r1],[7,6],[-4,4],[-3.4,3.4],0,false);
    B.radial(spin,m.dark,a,[r0,r1],[1.6,1.6],[4,4.8],[3.4,4.2],0,true);
    for(let k=1;k<6;k++)B.radial(spin,m.dark,a,[r0+(r1-r0)*k/6-.6,r0+(r1-r0)*k/6+.6],[7.8,7.8],[-4.4,4.4],undefined,0,false);
    const ec=r0+(r1-r0)*(.3+r()*.4);B.radial(spin,m.accent,a,[ec,ec+8],[9,9],[-5.4,5.4],undefined,0,false);B.radial(spin,m.glow,a,[ec+2,ec+6],[9.1,9.1],[-.5,.5],undefined,0,true);
    for(const off of [-7,7])B.beam(spin,m.dark,[c*r0-s*off,s*r0+c*off,0],[c*r1-s*off,s*r1+c*off,0],.9,.9,[0,0,1]);
    for(let k=0;k<6;k++){const rr=r0+(r1-r0)*(k+.5)/6;B.beam(spin,m.dark,[c*rr-s*7,s*rr+c*7,0],[c*(rr+(r1-r0)/6)+s*7,s*(rr+(r1-r0)/6)-c*7,0],.6,.6,[0,0,1]);}
    B.radial(spin,m.glow,a,[r0+2,r1-2],[.4,.4],[-4.1,-4.3],undefined,0,true);
  }
  yield;
  // Ring hub (rotates with the ring).
  if(hubProf&&!disc)B.lathe(spin,m.dark,[[-6,HUB+6],[-6,HUB+10],[6,HUB+10],[6,HUB+6]],32);
  if(disc)B.lathe(spin,m.dark,[[-14,HUB+.5],[-14,R*.36],[14,R*.36],[14,HUB+.5]],32);

  yield;
  // ---- Service end aft (plated kits): reactor, radiators, antenna farm. ----
  if(!crystal){reactorEnd(K,root,-104,16,{vanes:6});
    B.lathe(root,m.dark,[[-76,8],[-104+30,8]],12);
    for(const a of [0,Math.PI])radiatorFin(K,root,a,[HUB+2,HUB+48],[-70,-56],{taper:.8});
    B.at(onHull(Math.PI/2),[0,HUB,-36],1,()=>antennaFarm(K,root,7,5,seed+3));}

  yield;
  // ---- Docking head and berth arms. ----
  const z0=crystal?44:46,z1=crystal?84:80;
  factionHead(K,root,{z0,z1,W:crystal?20:24,H:crystal?16:18});
  const armN=roles.includes('trade')?(crystal?0:2):0;
  for(let k=0;k<armN;k++)B.at(k?MIRROR_X:IDENT,[k?-24:24,-4,z0+14],1,()=>{const cr=dockArm(K,root,40,{w:6,h:4.6,cradle:16});
    if(k===0)module(K,root,[cr[0],0,cr[2]+6],[8,7,28],{chamfer:.3});});
  if(crystal&&roles.includes('trade'))for(const s of [-1,1]){ // crystal berth fingers
    B.hexa(root,m.hull,(sx,sy,sz)=>[s*(20+(sy<0?0:36)),sx*(sy<0?6:2),z0+20+sz*(sy<0?6:2.5)]);B.box(root,m.bay,[s*57,0,z0+20],[1,1.6,1.6]);}
  if(!crystal)mast(K,root,[8,18,z0+8],14);

  yield;
  // ---- Role modules on the aft hub (plated) or keel (crystal). ----
  const sites=[0,1,2].map(k=>{const a=-Math.PI/2+(k-1)*Math.PI*.6;return {rot:onHull(a),at:[Math.cos(a)*(hubProf?HUB:20),Math.sin(a)*(hubProf?HUB:20),crystal?-82:-46],scale:crystal?.8:.85};});
  placeRoles(K,root,roles,sites,{seed});

  const meshes=yield* B.buildSteps(),turn=(seed%2?1:-1)*.05;
  return {meshes,rotating:[spin],animate(t){spin.rotation.z=turn*t;m.blink?.(t);},detail:{target:[0,-2,z1-2],dir:[.42,.18,1],dist:80}};
});

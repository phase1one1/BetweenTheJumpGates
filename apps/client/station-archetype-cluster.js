import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {makeStationBuilder,seeded,IDENT,UPRIGHT,basis,rotZ,radiatorFin} from './station-kit.js';
import {accentModule,spineAccent,onHull,MIRROR_X,placeRoles,factionHead,module,tank,truss,mast,dish,conduit,antennaFarm,dockArm,collectorFin,turretPod,seededPort} from './station-roles.js';
import {stepped} from './build-queue.js';

// Cluster archetype (plan 2.2: modules and tanks on a truss frame; frontier pickets, relief posts, survey camps).
// A lattice spine along Z with seeded cross-truss nodes; pressurised modules hang on the node ends, tank packs and
// radiator wings aft, a small rotating hab ring, a docking head on the berth face (+Z) and role modules on the node tops.
// Forms: 'small' (pickets: fewer nodes, 0.75 scale), 'platform' (a broad deck under the modules), 'spar' (Drazi spar hub:
// two long berth spars). The haven kit grows pale crystal shards from the modules.
export const buildCluster=stepped(function*(scene,root,K0,{seed=1,roles=[],form=null}={}){
  const r=seededPort(seed),B=makeStationBuilder(scene),K={...K0,B,r},m=K.m,st=K.kit.style||{};
  const spin=new TransformNode('cluster hab ring (rotating)',scene);spin.parent=root;
  const S=form==='small'?.75:1,haven=st.fin==='crystal',drazi=st.rib==='bolted'&&st.arms===2,narn=st.rib==='armour';
  B.push(IDENT,[0,0,0],S);
  const Z0=-84-Math.round(r()*24),Z1=34+Math.round(r()*12),stack=r()<.55,nodes=form==='small'?[-56,0]:[-62,-18,22].slice(0,2+(r()<.6?1:0));

  yield;
  // ---- Spine: square truss with a core pipe and conduits. ----
  truss(K,root,[0,0,Z0],[0,0,Z1],14,Math.round((Z1-Z0)/10),{bar:1.1});
  B.lathe(root,m.dark,[[Z0,3.4],[Z1,3.4]],12);
  for(const a of [.6,2.2,3.9,5.4])conduit(K,root,[[Math.cos(a)*5.4,Math.sin(a)*5.4,Z0+4],[Math.cos(a)*5.4,Math.sin(a)*5.4,Z1-2]],{r:.55});

  yield;
  // ---- Nodes: hub block, cross trusses, modules on the ends (seeded size, accent bands), node-top role sites. ----
  const sites=[];
  nodes.forEach((z,ni)=>{
    B.slab(root,m.hull,[[-9,-6],[-6,-9],[6,-9],[9,-6],[9,6],[6,9],[-6,9],[-9,6]],14,(a,b,t)=>[a,b,z+t]);
    for(const zz of [z-7.4,z+7.4])B.slab(root,m.trim,[[-9.6,-6.4],[-6.4,-9.6],[6.4,-9.6],[9.6,-6.4],[9.6,6.4],[6.4,9.6],[-6.4,9.6],[-9.6,6.4]],1,(a,b,t)=>[a,b,zz+t]);
    for(let i=0;i<8;i++){const a=i*Math.PI/4+Math.PI/8;B.box(root,m.glow,[Math.cos(a)*9.1,Math.sin(a)*9.1,z],[.4,.4,10],a);}
    const armX=26+r()*20,armY=18+r()*12;
    for(const sx of [-1,1]){
      truss(K,root,[sx*9,0,z],[sx*armX,0,z],6,Math.max(2,Math.round(armX/9)),{bar:.8});
      const len=20+r()*16,w=11+r()*6,mat=(ni+(sx>0?1:0))%3===0?m.accent:m.hull;
      module(K,root,[sx*(armX+w/2),0,z],[w,w*.9,len],{chamfer:narn?.12:.26,mat});
      B.box(root,m.accent,[sx*(armX+w/2),w*.45+.3,z],[w*.5,.6,len*.7]);
      accentModule(K,root,[sx*(armX+w/2),0,z],[w,w*.9,len]);
      if(stack&&(ni+(sx>0?0:1))%2===0){const w2=w*.8,l2=len*.7;module(K,root,[sx*(armX+w/2),w*.45+w2*.45+1.2,z-len*.1],[w2,w2*.9,l2],{chamfer:.3,mat:m.hull});accentModule(K,root,[sx*(armX+w/2),w*.45+w2*.45+1.2,z-len*.1],[w2,w2*.9,l2]);}
      for(let k=0;k<3;k++)B.box(root,m.trim,[sx*(armX+w/2),0,z-len/2+len*(k+.5)/3],[w+.8,w*.9+.8,1.1]);
      if(r()<.6)B.at(IDENT,[sx*(armX+w/2),-w*.45,z],1,()=>tank(K,root,3.4,len*.6,{bands:2}));
      if(haven)for(let k=0;k<3;k++){const x=sx*(armX+w/2)+(r()-.5)*w,zz=z+(r()-.5)*len*.6,h=8+r()*14; // pale crystal shards
        B.hexa(root,m.collector,(px,py,pz)=>[x+px*(py<0?2.4:.3),w*.45+(py<0?0:h),zz+pz*(py<0?2:.3)]);}
    }
    for(const sy of [-1,1]){truss(K,root,[0,sy*9,z],[0,sy*armY,z],6,2,{bar:.8});
      B.slab(root,m.dark,[[-8,-8],[8,-8],[8,8],[-8,8]],2,(a,b,t)=>[a,sy*(armY+1)+t,z+b]);
      sites.push({rot:sy>0?IDENT:basis([1,0,0],[0,-1,0],[0,0,-1]),at:[0,sy*(armY+2),z],scale:.8});}
  });

  spineAccent(K,root,Z0+10,Z1-6,9);
  yield;
  // ---- Rotating hab ring on the spine (aft), four spokes. ----
  const RZ=nodes.length>2?-40:-28,RR=(form==='small'?24:30)+Math.round(r()*10);
  B.lathe(spin,m.hull,[[RZ-4,RR-3],[RZ-4,RR+3],[RZ+4,RR+3],[RZ+4,RR-3],[RZ-4,RR-3]],64,{tile:4});
  B.lathe(spin,m.accent,[[RZ-2,RR+3.1],[RZ-2,RR+3.5],[RZ+2,RR+3.5],[RZ+2,RR+3.1]],64);
  for(let i=0;i<48;i++){const a=i*Math.PI/24;if(i%4===0)B.radial(spin,m.dark,a,[RR-3.2,RR+3.4],[.7,.7],[RZ-4.3,RZ+4.3],undefined,0,true);
    if(i%2)B.radial(spin,m.glow,a+Math.PI/48,[RR+3.4,RR+3.6],[.4,.4],[RZ-1.4,RZ+1.4],undefined,0,true);}
  for(let i=0;i<4;i++){const a=i*Math.PI/2+Math.PI/4;B.radial(spin,m.hull,a,[9,RR-3],[2.4,2.4],[RZ-1.6,RZ+1.6]);B.radial(spin,m.dark,a,[9,RR-3],[.6,.6],[RZ+1.6,RZ+2.2],undefined,0,true);}
  B.lathe(spin,m.dark,[[RZ-3,9],[RZ-3,11],[RZ+3,11],[RZ+3,9]],24);

  yield;
  // ---- Aft: tank pack, radiator wings, power block, antenna farm. ----
  const tn=4+Math.floor(r()*3);for(let i=0;i<tn;i++){const a=(i+.5)*2*Math.PI/tn;B.at(IDENT,[Math.cos(a)*12,Math.sin(a)*12,Z0+18],1,()=>tank(K,root,5,18,{mat:i%2?m.accent:m.hull}));}
  B.lathe(root,m.hull,[[Z0-10,4],[Z0-8,12],[Z0+4,13],[Z0+7,9]],16,{tile:5});
  for(let k=0;k<4;k++)B.box(root,m.bay,[Math.cos(k*Math.PI/2)*6,Math.sin(k*Math.PI/2)*6,Z0-10.3],[2.4,2.4,.4]);
  if(!haven)for(const a of [0,Math.PI])radiatorFin(K,root,a,[14,form==='small'?52:74],[Z0+2,Z0+16],{taper:.85});
  B.at(onHull(Math.PI/2),[0,13,Z0+2],1,()=>antennaFarm(K,root,7,5,seed+9));

  yield;
  // ---- Form extras. ----
  if(form==='platform'){ // a broad armoured deck under the modules, landing lamps along its edge
    B.slab(root,m.accent,[[-80,-50],[80,-50],[92,-20],[92,20],[80,46],[-80,46],[-92,20],[-92,-20]],4,(a,b,t)=>[a,-24+t,b-20]);
    B.slab(root,m.dark,[[-76,-46],[76,-46],[86,-18],[86,18],[76,42],[-76,42],[-86,18],[-86,-18]],1.2,(a,b,t)=>[a,-21.6+t,b-20]);
    for(let k=0;k<12;k++)for(const s of [-1,1])B.box(root,m.beacon,[-70+k*12.7,-21,s*44-20+(s<0?-2:2)],[1,1,1]);
    for(const x of [-30,30])for(const z of [-50,10])B.beam(root,m.dark,[x,-22,z],[x*.4,0,z],2,2);
  }
  if(form==='spar'){ // Drazi spar hub: two long forward-swept spars with paired berth pods
    for(const side of [1,-1])B.at(side>0?IDENT:MIRROR_X,[0,0,0],1,()=>{
      B.hexa(root,m.hull,(sx,sy,sz)=>{const t=sz<0?0:1;return [12+t*110,sy*(sz<0?5:2.6),-30+t*40+sx*(sz<0?9:4)];});
      truss(K,root,[16,-8,-28],[118,-6,8],4,9,{bar:.7});
      for(const y of [8,-8]){module(K,root,[126,y,12],[14,10,30],{chamfer:.25});B.box(root,m.bay,[126,y,27.2],[7,.6,.3]);}
      B.box(root,m.beacon,[126,15,26],[1.2,1.2,1.2]);});
  }

  yield;
  // ---- Docking head and berth arms on the berth face. ----
  factionHead(K,root,{z0:Z1,z1:Z1+30,W:20,H:15,style:narn||drazi?'wedge':null});
  if(roles.includes('trade')||roles.includes('rescue'))B.at(IDENT,[20,-6,Z1+10],1,()=>{const cr=dockArm(K,root,form==='small'?24:34,{w:5,h:4,cradle:14});
    if(roles.includes('rescue'))module(K,root,[cr[0],0,cr[2]+5],[6,5,16],{chamfer:.3});});
  mast(K,root,[-8,15,Z1+10],form==='small'?18:14);
  B.at(basis([0,0,-1],[0,1,0],[1,0,0]),[-26,4,Z1+12],1,()=>dish(K,root,4.4));

  placeRoles(K,root,roles,sites.filter((s,i)=>i%2===0).concat(sites.filter((s,i)=>i%2===1)).map(s=>({...s,scale:1.05})),{seed});
  B.pop();
  const meshes=yield* B.buildSteps(),turn=(seed%2?1:-1)*.08;
  return {meshes,rotating:[spin],animate(t){spin.rotation.z=turn*t;m.blink?.(t);},detail:{target:[0,-2,(Z1+28)*S],dir:[.42,.18,1],dist:70}};
});

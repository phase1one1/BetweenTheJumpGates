import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {makeStationBuilder,seeded,IDENT,basis,radiatorFin} from './station-kit.js';
import {accentModule,spineAccent,onHull,MIRROR_X,placeRoles,factionHead,yardGantry,miningAnchor,module,tank,truss,mast,dish,conduit,antennaFarm,dockArm,collectorFin,seededPort} from './station-roles.js';
import {stepped} from './build-queue.js';

// Yard archetype (plan 2.2: Tycho construction frame, Mokafa industrial factory). A long open gantry on a keel spine:
// shipyards cradle a hull under construction, breakers a hull cut open, other yards (freight, foundry, mining) hold
// bonded drums or ore bins. Aft: control block and a rotating hab drum; mining yards anchor an asteroid behind it with
// drills and a conveyor. Radiators and a power spine under the keel, a docking head on the berth face (+Z).
export const buildYard=stepped(function*(scene,root,K0,{seed=1,roles=[],form=null}={}){
  const r=seededPort(seed),B=makeStationBuilder(scene),K={...K0,B,r},m=K.m,st=K.kit.style||{};
  const drum=new TransformNode('yard hab drum (rotating)',scene);drum.parent=root;
  const ship=roles.includes('shipyard'),brk=roles.includes('breakers'),mining=roles.includes('mining');
  const GL=124+Math.round(r()*26),GW=56+r()*10,GH=40+r()*8,KY=-34,ZG=10;

  yield;
  // ---- Keel spine and power run. ----
  B.box(root,m.hull,[0,KY,0],[14,10,GL+70]);
  B.box(root,m.accent,[0,KY+5.4,0],[8,1,GL+66]);
  for(let z=-GL/2-30;z<GL/2+34;z+=8)B.box(root,m.trim,[0,KY,z],[15,11,1.2]);
  for(const s of [-1,1]){B.box(root,m.glow,[s*7.05,KY+2,0],[.2,.6,GL+50]);conduit(K,root,[[s*5,KY-6,-GL/2-30],[s*5,KY-6,GL/2+30]],{r:.9,every:7});}
  yield;
  // Radiator fins under the keel, in pairs.
  for(let k=0;k<3;k++){const z=-GL/2+20+k*(GL-40)/2;for(const a of [-Math.PI/2-.5,-Math.PI/2+.5])B.at(IDENT,[0,KY-5,0],1,()=>radiatorFin(K,root,a,[2,44],[z-12,z+12],{taper:.75}));}

  yield;
  // ---- The gantry (core of the yard). ----
  B.at(IDENT,[0,KY+5,ZG],1,()=>yardGantry(K,root,{len:GL,w:GW,h:GH,lift:6,breakers:brk&&!ship,freight:!ship&&!brk}));
  yield;
  // Floodlight masts at the gantry corners and a control cab on the bridge end.
  for(const sx of [-1,1])for(const sz of [-1,1]){const p=[sx*(GW/2+2),KY+11+GH,ZG+sz*GL/2];B.beam(root,m.dark,p,[p[0],p[1]+12,p[2]],.8,.8);
    B.box(root,m.glow,[p[0]-sx*1.2,p[1]+12,p[2]],[2.4,1,2.4]);B.box(root,m.beacon,[p[0],p[1]+13.4,p[2]],[1,1,1]);}
  module(K,root,[GW/2+10,KY+11+GH*.6,ZG+GL/2-12],[14,10,22],{chamfer:.28});accentModule(K,root,[GW/2+10,KY+11+GH*.6,ZG+GL/2-12],[14,10,22]);
  accentModule(K,root,[0,KY+12,-GL/2-16],[44,44,24]);B.at(IDENT,[0,0,0],1,()=>{const sa=K.kitId==='narn'||K.kitId==='drazi'||K.kitId==='centauri'||K.kitId==='league';if(sa)B.at(basis([1,0,0],[0,-1,0],[0,0,-1]),[0,0,0],1,()=>spineAccent(K,root,-GL/2+10-ZG,GL/2-10-ZG,-KY+5));});
  B.box(root,m.glow,[GW/2+10,KY+11+GH*.6+1,ZG+GL/2-.6],[10,1.2,.2]);

  yield;
  // ---- Aft control block and rotating hab drum. ----
  const ZA=-GL/2-44,RD=24;
  B.slab(root,m.hull,[[-22,-14],[-14,-22],[14,-22],[22,-14],[22,14],[14,22],[-14,22],[-22,14]],24,(a,b,t)=>[a,KY+b+12,ZA+28+t]);
  for(const z of [ZA+17,ZA+39])B.slab(root,m.trim,[[-23,-15],[-15,-23],[15,-23],[23,-15],[23,15],[15,23],[-15,23],[-23,15]],1.4,(a,b,t)=>[a,KY+b+12,z+t]);
  for(const s of [-1,1])for(const y of [6,-4])B.box(root,m.glow,[s*22.1,KY+12+y,ZA+28],[.2,.6,18]);
  drum.position.y=KY+12; // the drum turns about its own axis: its geometry is built about the origin
  {
    B.lathe(drum,m.hull,[[ZA-30,12],[ZA-28,RD],[ZA-2,RD],[ZA,12]],48,{tile:5});
    B.lathe(drum,m.accent,[[ZA-20,RD+.1],[ZA-20,RD+.5],[ZA-12,RD+.5],[ZA-12,RD+.1]],48);
    for(let i=0;i<32;i++){const a=i*Math.PI/16;B.radial(drum,m.dark,a,[RD-.1,RD+1],[1,.8],[ZA-27,ZA-3],undefined,0,true);
      if(i%2)for(const [z0,z1] of [[ZA-26,ZA-21],[ZA-11,ZA-4]])B.radial(drum,m.glow,a+Math.PI/32,[RD+.1,RD+.3],[.5,.5],[z0,z1],undefined,0,true);}
  }
  B.at(IDENT,[0,KY+12,0],1,()=>{B.lathe(root,m.trim,[[ZA-33,9],[ZA-33,14],[ZA-31,14],[ZA-31,9]],24);B.lathe(root,m.trim,[[ZA+1,9],[ZA+1,14],[ZA+3,14],[ZA+3,9]],24);
    B.lathe(root,m.dark,[[ZA-30,8],[ZA,8]],16);});
  B.at(onHull(Math.PI/2),[0,KY+12+22,ZA+28],1,()=>antennaFarm(K,root,8,7,seed+3));
  mast(K,root,[10,KY+34,ZA+34],20);
  if(mining)B.at(IDENT,[0,KY+12,ZA-34],1,()=>miningAnchor(K,root,{R:34+r()*8,seed:seed+11,reach:14}));
  else{const tn=4;for(let i=0;i<tn;i++){const a=(i+.5)*2*Math.PI/tn;B.at(IDENT,[Math.cos(a)*11,KY+12+Math.sin(a)*11,ZA-48],1,()=>tank(K,root,6,22,{mat:i%2?m.accent:m.hull}));}
    B.lathe(root,m.hull,[[ZA-66,5],[ZA-62,14],[ZA-56,14],[ZA-54,8]],16);}

  yield;
  // ---- Docking head on the berth face, a berth arm for trade. ----
  const z0=GL/2+ZG+8,z1=z0+30;
  B.at(IDENT,[0,KY+2,0],1,()=>{factionHead(K,root,{z0,z1,W:20,H:15,style:st.head==='wedge'?'wedge':null});
    if(roles.includes('trade')||form==='freight')B.at(IDENT,[20,-4,z0+12],1,()=>{const cr=dockArm(K,root,34,{w:5,h:4,cradle:16});module(K,root,[cr[0],0,cr[2]+6],[8,7,24],{chamfer:.3});});});
  B.at(basis([0,0,-1],[0,1,0],[1,0,0]),[-24,KY+8,z0+6],1,()=>dish(K,root,5));

  yield;
  // ---- Role modules along the keel flanks (gantry and anchor already cover shipyard, breakers and mining). ----
  const rest=roles.filter(x=>!['shipyard','breakers','mining'].includes(x)&&!(x==='trade'&&form==='freight'));
  const sites=[[1,-GL*.3],[-1,-GL*.3],[1,GL*.15],[-1,GL*.15]].map(([s,z])=>({rot:basis([0,s,0],[s,0,0],[0,0,1]).map(v=>v),at:[s*8,KY,z],scale:.9}))
    .map(x=>({...x,rot:x.at[0]>0?basis([0,-1,0],[1,0,0],[0,0,1]):basis([0,1,0],[-1,0,0],[0,0,1])}));
  placeRoles(K,root,rest,sites,{seed});

  const meshes=yield* B.buildSteps(),turn=(seed%2?1:-1)*.07;
  return {meshes,rotating:[drum],animate(t){drum.rotation.z=turn*t;m.blink?.(t);},detail:{target:[0,KY,z1-2],dir:[.42,.18,1],dist:70}};
});

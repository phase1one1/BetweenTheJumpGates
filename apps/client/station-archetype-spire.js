import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {makeStationBuilder,seeded,IDENT,UPRIGHT,basis,rotY,rotZ,vadd,vsub,vscale,vunit,vcross,crescentOutline,spire,loft,loft as import_loft,facetBlade,reactorEnd,tank} from './station-kit.js';
import {onTower,onHull,placeRoles,factionHead,formOf,mast,dockArm,sweep,bez,crystalKeel,accentModule,seededPort} from './station-roles.js';
import {stepped} from './build-queue.js';

// Spire archetype (plan 2.2): a vertical keel with tiers, crowns and blades; berth face +Z at the podium.
// By kit form: plated (Centauri, B3: a horizontal station hull with a hab ring, crescent radiators, docking pylons and
// a short dorsal spire accent), crystal (Minbari: 'rising', 'lying' or 'crown' composition by port, thick faceted blades,
// cyan seams, crystal ring arcs), organic (Vorlon: seamless bulb and tail with turning petal shells and glow pores), chitin (Shadow: a twisted black spined spire on claw
// legs with faint purple veins). Forms: 'squat' (shorter, wider), 'small' (0.7 scale).

export const buildSpire=stepped(function*(scene,root,K0,{seed=1,roles=[],form=null}={}){
  const r=seededPort(seed),B=makeStationBuilder(scene),K={...K0,B,r},m=K.m,kf=formOf(K);
  const spin=new TransformNode('spire ring (rotating)',scene);spin.parent=root;
  const S=form==='small'?.72:1,squat=form==='squat';
  B.push(IDENT,[0,0,0],S);
  const up=(fn)=>B.at(UPRIGHT,[0,0,0],1,fn); // lathe and loft about world Y
  let dockY=-34,sitesR=46;

  let axis='y',ownHead=false,sites=null,headZ=0,layout=null;
  if(kf==='plated'){
    // Centauri station (B3 rework, after the approved Centauri Prime hero): a horizontal hull along the axis with gold
    // courses and amber window rails, a rotating hab ring forward, three crescent radiators sweeping aft (Vorchan horn
    // language, dark radiator slats), a short gilded spire only as a dorsal accent, docking pylons flanking the bay and a
    // reactor end aft. Squat (Ragesh): fatter and shorter, with granary tanks round the aft hull.
    ownHead=true;axis='z';
    const L=squat?.78:1,RR=squat?40:32,prof=[[-96,6],[-90,16],[-78,RR*.8],[-52,RR],[0,RR*1.06],[38,RR],[60,RR*.8],[70,RR*.6]].map(([z,rr])=>[z*L,rr]);
    const rAt=z=>{for(let i=1;i<prof.length;i++)if(prof[i][0]>=z){const [z0,r0]=prof[i-1],[z1,r1]=prof[i];return r0+(r1-r0)*(z-z0)/(z1-z0);}return prof.at(-1)[1];};
    B.lathe(root,m.hull,prof,40,{tile:5});
    for(const z of [-70,-44,-14,16,44].map(v=>v*L)){const rr=rAt(z);B.lathe(root,m.trim,[[z-1.2,rr-.2],[z-1.2,rr+.9],[z+1.2,rr+.9],[z+1.2,rr-.2]],40);}
    for(const [z0,z1] of [[-40,-18],[22,38]].map(p=>p.map(v=>v*L)))B.lathe(root,m.accent,[[z0,rAt(z0)+.1],[z0,rAt(z0)+.6],[z1,rAt(z1)+.6],[z1,rAt(z1)+.1]],40);
    for(let i=0;i<32;i++){const a=(i+.5)*Math.PI/16;for(const [z0,z1] of [[-12,14],[-50,-42]].map(p=>p.map(v=>v*L))){const rr=Math.max(rAt(z0),rAt(z1));
      B.radial(root,m.dark,a,[rr-.4,rr+.4],[1.4,1.4],[z0,z1],undefined,0,true);B.radial(root,m.glow,a,[rr+.35,rr+.5],[.5,.5],[z0+.6,z1-.6],undefined,0,true);}}
    // Dorsal spire accent, two small domes with finials, a mast.
    const SH=squat?34:56;B.at(IDENT,[0,RR*1.02,-8*L],1,()=>{spire(K,root,[[-6,12],[0,11],[SH*.35,7],[SH*.62,5],[SH*.7,7.5],[SH*.78,7.5],[SH*.84,3.4],[SH,.4]],{courses:[2,SH*.3,SH*.7,SH*.78],seg:24});
      for(let k=0;k<12;k++)B.at(rotY(k*Math.PI/6),[0,0,0],1,()=>B.box(root,m.glow,[0,SH*.18,9.6],[.8,3,.3]));});
    mast(K,root,[0,RR+SH+1,-8*L],8);
    for(const z of [-52*L,48*L])B.at(IDENT,[0,rAt(z)-1,z],1,()=>{spire(K,root,[[0,7],[3,6.6],[5.5,4.4],[6.6,0]],{mat:m.accent,courses:[.8]});mast(K,root,[0,6,0],8);});
    // Crescent radiators (port, starboard, ventral) with dark slats and a gilded edge.
    for(const a of [0,Math.PI,-Math.PI/2])B.at(rotZ(a),[0,0,0],1,()=>{const poly=crescentOutline(64*L,a===-Math.PI/2?40:58,15),pl=(u,v,t)=>[RR*.8+v,t,-6*L-u];
      B.slab(root,m.accent,poly,2.2,pl,[16,16]);
      const cu=poly.reduce((q,p)=>q+p[0],0)/poly.length,cv=poly.reduce((q,p)=>q+p[1],0)/poly.length;B.slab(root,m.trim,poly.map(([u,v])=>[cu+(u-cu)*1.035,cv+(v-cv)*1.035]),1.2,pl,[16,16]);
      for(let k=1;k<13;k++){const o=poly[k],i=poly[poly.length-1-k];for(const t of [-1.4,1.4])B.beam(root,m.dark,pl(o[0],o[1],t),pl(i[0],i[1],t),.7,.5);}
      B.box(root,m.trim,[RR*.8+2,0,-6*L],[6,5,16]);});
    // Rotating hab ring forward of the radiators.
    const RG=squat?76:66,zr=22*L,rh=rAt(zr);
    B.lathe(spin,m.hull,[[zr-6,RG-6],[zr-6,RG+4],[zr+6,RG+4],[zr+6,RG-6],[zr-6,RG-6]],72,{tile:4});
    B.lathe(spin,m.accent,[[zr-2,RG+4.1],[zr-2,RG+4.6],[zr+2,RG+4.6],[zr+2,RG+4.1]],72);
    for(let i=0;i<72;i++){const a=i*Math.PI/36;B.radial(spin,i%2?m.glow:m.dark,a,[RG+4,RG+4.5],[i%2?.6:1,i%2?.6:1],i%2?[zr-1.2,zr+1.2]:[zr-6.3,zr+6.3],undefined,0,true);}
    for(let i=0;i<4;i++){const a=i*Math.PI/2+.4;B.radial(spin,m.hull,a,[rh+2,RG-6],[5,4],[zr-2.4,zr+2.4]);B.radial(spin,m.dark,a,[rh+2,RG-6],[1,1],[zr+2.4,zr+3],undefined,0,true);}
    B.lathe(spin,m.dark,[[zr-4,rh],[zr-4,rh+3],[zr+4,rh+3],[zr+4,rh]],48);
    // Reactor end; granary tanks on the squat form.
    reactorEnd(K,root,-96*L-26,14,{vanes:6});
    if(squat)for(let i=0;i<6;i++){const a=(i+.5)*Math.PI/3;B.at(IDENT,[Math.cos(a)*(RR*.86+7),Math.sin(a)*(RR*.86+7),-66*L],1,()=>tank(K,root,6,20,{bands:3,mat:i%2?m.accent:m.hull}));}
    // Docking head with pylons flanking the bay, berth arms for trade.
    const z0=62*L,z1=z0+30;headZ=z1;dockY=0;
    factionHead(K,root,{z0,z1,W:22,H:17});
    for(const s of [-1,1]){B.box(root,m.hull,[s*16,-2,z1+14],[4,5,36]);B.box(root,m.trim,[s*16,1,z1+14],[4.6,1,36]);
      for(let k=0;k<6;k++)B.box(root,m.glow,[s*16,-4.8,z1+1+k*5.6],[1.4,.4,1.4]);B.box(root,m.trim,[s*16,-2,z1+33],[5.6,6.4,3]);B.box(root,m.beacon,[s*16,1.8,z1+34],[1.2,1.2,1.2]);}
    if(roles.includes('trade'))for(const s of [-1,1])B.at(s>0?IDENT:basis([-1,0,0],[0,1,0],[0,0,1]),[s*22,-3,z0+12],1,()=>dockArm(K,root,30,{w:5,h:4,cradle:14}));
    sites=[-Math.PI/4,-3*Math.PI/4,3*Math.PI/4].map(a=>({rot:onHull(a),at:[Math.cos(a)*RR*.98,Math.sin(a)*RR*.98,-40*L],scale:.8}));
  }else if(kf==='crystal'){
    // Minbari (B3): the composition varies by port: 'rising' (vertical keel, three rising great blades), 'lying' (a
    // Sharlin-like keel along the axis with a dorsal blade and two ventral blades) and 'crown' (a faceted crystal disc
    // with six tall shards round a short keel). Thick faceted blades, Sharlin flank vents, cyan seams.
    layout=form==='small'?'lying':seed%3===2?'crown':'rising';
    const fb=(P,wMax,tMax,side,mat,vents=false)=>{const n=P.length-1,ws=P.map((_,k)=>wMax*Math.sin(Math.PI*(.18+.82*k/n))*(1-.55*k/n)+1.6),ts=P.map((_,k)=>tMax*(1-.75*k/n)+1);
      const secs=facetBlade(K,root,P,ws,ts,side,{mat});
      for(let k=0;k<n;k++)B.beam(root,m.collector,vadd(vscale(secs[k][1],.5),vscale(secs[k][2],.5)),vadd(vscale(secs[k+1][1],.5),vscale(secs[k+1][2],.5)),ws[k]*.12,1);
      if(vents)for(let k=3;k<n-4;k++)for(const [u,v] of [[1,2],[5,4]])B.beam(root,m.accent,vadd(vscale(secs[k][0],.3),vscale(secs[k][u],.7)),vadd(vscale(secs[k][3],.3),vscale(secs[k][v],.7)),1.1,1.1);};
    const ringArcs=(R0,y)=>{B.at(UPRIGHT,[0,0,0],1,()=>{for(let k=0;k<3;k++){const arc=[k*2*Math.PI/3+.2,(k+1)*2*Math.PI/3-.2],arc2=[arc[0]+.12,arc[1]-.12];
      const pr=[[-6,R0],[0,R0+8],[6,R0],[0,R0-4],[-6,R0]];B.lathe(spin,m.hull,pr,64,{tile:6,arc});
      for(const p of pr.slice(0,4))B.lathe(spin,m.glow,[[p[0]-.3,p[1]+.25],[p[0]+.3,p[1]+.25]],40,{arc});
      B.lathe(spin,m.accent,[[-3.4,R0-10],[0,R0-6],[3.4,R0-10],[0,R0-13],[-3.4,R0-10]],40,{tile:6,arc:arc2});
      for(let j=1;j<6;j++){const t=arc[0]+(arc[1]-arc[0])*j/6;B.radial(spin,m.hull,t,[R0-11,R0-2],[2.4,1.6],[-2.2,2.2],undefined,0,false);}}});spin.position.y=y*S;};
    const keelVents=(rr,y0,n=10)=>{for(let i=0;i<3;i++){const a=i*2*Math.PI/3,o=[Math.sin(a),0,Math.cos(a)],t=[Math.cos(a),0,-Math.sin(a)];
      for(let k=0;k<n;k++){const y=y0+k*4;B.beam(root,m.dark,vadd(vscale(o,rr-.5),vadd(vscale(t,-6),[0,y,0])),vadd(vscale(o,rr-.5),vadd(vscale(t,6),[0,y,0])),2.4,1.4,o);
        B.beam(root,m.accent,vadd(vscale(o,rr+.4),vadd(vscale(t,-5),[0,y,0])),vadd(vscale(o,rr+.4),vadd(vscale(t,5),[0,y,0])),1.2,1,o);}}};
    if(layout==='rising'){
      const H=120+r()*40,W=22+r()*8,rise=44+r()*36,out=2.7+r()*1.2,tilt=r()*.5-.25;
      B.at(UPRIGHT,[0,0,0],1,()=>crystalKeel(K,root,[[-96,1],[-70,W*.45],[-40,W*.78],[-12,W*.95],[10,W],[40,W*.86],[70,W*.62],[100,W*.36],[H,1]],{n:12,flat:1}));
      keelVents(W*.96,-8,9);
      for(let i=0;i<3;i++){const a=i*2*Math.PI/3+Math.PI/3,o=[Math.sin(a),0,Math.cos(a)];
        fb(bez(vscale(o,W*.7),vadd(vscale(o,W*(out-.4)),[0,-30,0]),vadd(vscale(o,W*out),[0,rise,0]),30),30,12,[0,1,0],m.hull,true);
        const a2=a+tilt+Math.PI/3,o2=[Math.sin(a2),0,Math.cos(a2)];fb(bez(vadd(vscale(o2,W*.8),[0,40,0]),vadd(vscale(o2,W*1.9),[0,50,0]),vadd(vscale(o2,W*2.1),[0,rise+40,0]),20),14,6,[0,1,0],m.accent);
        const b=a+Math.PI/3,ob=[Math.sin(b),0,Math.cos(b)];fb(bez(vadd(vscale(ob,W*.5),[0,-46,0]),vadd(vscale(ob,W*2),[0,-74,0]),vadd(vscale(ob,W*2.3),[0,-112,0]),22),16,7,[0,1,0],m.accent);}
      ringArcs(62,-6);dockY=-30;sitesR=W;
    }else if(layout==='lying'){
      axis='z';
      crystalKeel(K,root,[[-120,1],[-92,12],[-52,22],[-12,26],[30,24],[70,17],[100,10],[118,4]],{n:12});
      fb(bez([0,20,-20],[0,72,-34],[0,98,-100],28),44,10,[0,0,1],m.hull,true);
      for(const b of [2*Math.PI/3,-2*Math.PI/3]){const o=[Math.sin(b),Math.cos(b),0];fb(bez(vadd(vscale(o,18),[0,0,-14]),vadd(vscale(o,62),[0,0,-26]),vadd(vscale(o,86),[0,0,-84]),24),30,8,[0,0,1],m.accent,true);}
      for(const s of [-1,1]){B.box(root,m.dark,[s*25.4,0,8],[1.4,12,84]);for(let z=-32;z<50;z+=3)B.beam(root,m.accent,[s*26.2,-6.4,z],[s*26.2,6.4,z],1.2,1.2,[0,0,1]);
        for(let z=-30;z<48;z+=9)B.box(root,m.glow,[s*26.1,7.4,z],[.3,.3,5]);}
      for(let k=0;k<3;k++){const arc=[k*2*Math.PI/3+.2+Math.PI/6,(k+1)*2*Math.PI/3-.2+Math.PI/6],pr=[[34,42],[40,50],[46,42],[40,38],[34,42]];
        B.lathe(spin,m.hull,pr,48,{tile:6,arc});for(const p of pr.slice(0,4))B.lathe(spin,m.glow,[[p[0]-.3,p[1]+.25],[p[0]+.3,p[1]+.25]],32,{arc});
        for(let j=1;j<5;j++){const t=arc[0]+(arc[1]-arc[0])*j/5;B.radial(spin,m.hull,t,[25,40],[2.2,1.4],[38,42],undefined,0,false);}}
      dockY=0;sitesR=24;sites=[null,null,{rot:onHull(-Math.PI/2),at:[0,-24,-56],scale:.8}];
    }else{
      B.at(UPRIGHT,[0,0,0],1,()=>crystalKeel(K,root,[[-76,1],[-52,13],[-22,22],[10,26],[34,22],[58,12],[80,1]],{n:12}));
      const poly=rr=>Array.from({length:12},(_,k)=>{const a=k*Math.PI/6+Math.PI/12;return [Math.cos(a)*rr,Math.sin(a)*rr];}),ds=[[-8,28],[0,58],[5,56],[11,30]];
      B.at(UPRIGHT,[0,0,0],1,()=>{loft(K,root,m.hull,ds.map(([z,rr])=>({z,pts:poly(rr)})),{caps:[false,false]});
        for(let i=0;i<ds.length-1;i++)for(let k=0;k<12;k++){const p=poly(ds[i][1])[k],q=poly(ds[i+1][1])[k];B.beam(root,m.glow,[p[0],p[1],ds[i][0]],[q[0],q[1],ds[i+1][0]],.3,.3);}});
      for(let k=0;k<6;k++){const a=k*Math.PI/3+Math.PI/6,o=[Math.sin(a),0,Math.cos(a)],t=[Math.cos(a),0,-Math.sin(a)];
        fb(bez(vadd(vscale(o,48),[0,4,0]),vadd(vscale(o,62),[0,52,0]),vadd(vscale(o,38),[0,k%2?96:124,0]),24),20,7,t,k%2?m.accent:m.hull,true);}
      keelVents(25,14,8);
      for(let i=0;i<3;i++){const b=i*2*Math.PI/3,ob=[Math.sin(b),0,Math.cos(b)];fb(bez(vadd(vscale(ob,18),[0,-30,0]),vadd(vscale(ob,52),[0,-50,0]),vadd(vscale(ob,64),[0,-104,0]),20),16,6,[0,1,0],m.accent);}
      ringArcs(70,-26);dockY=-12;sitesR=26;
    }
    for(let i=0;i<24;i++){if(layout==='lying')break;const a=i*Math.PI/12+.13,o=[Math.sin(a),0,Math.cos(a)],h=(i%2?8:14)+r()*14,y0=(i%2?-24:-18)+(layout==='crown'?-20:0),R0=layout==='crown'?22:sitesR*.92;
      B.hexa(root,m.collector,(sx,sy,sz)=>{const base=vadd(vscale(o,R0),[0,y0,0]),tip=vadd(vscale(o,R0+h*.45),[0,y0+h,0]),p=sy<0?base:tip,w=sy<0?2.6:.3;return [p[0]+sx*w*Math.cos(a),p[1],p[2]-sx*w*Math.sin(a)+sz*w];});}
  }else if(kf==='organic'){
    const H=form==='organic'&&seed%2?150:120;
    // Seamless body: a bulb crown over a long tapering tail, with a soft collar and an iris at the crown.
    spire(K,root,[[-H*.9,.4],[-H*.7,6],[-H*.4,14],[-H*.1,24],[H*.05,30],[H*.18,34],[H*.3,30],[H*.38,22],[H*.44,12],[H*.47,0]],{seg:48,tile:10});
    spire(K,root,[[H*.1,31.5],[H*.13,33],[H*.2,34.6],[H*.24,33.5]],{mat:m.trim,seg:48});
    up(()=>{B.lathe(root,m.bay,[[H*.465,4],[H*.465,8]],32);B.lathe(root,m.accent,[[-H*.5,11.2],[-H*.45,13.3],[-H*.4,14.4],[-H*.35,15]],32,{tile:10});});
    for(let i=0;i<40;i++){const a=r()*2*Math.PI,y=-H*.3+r()*H*.6,rr=y>H*.05?30:24+y/H*30;B.at(rotY(a),[0,0,0],1,()=>B.box(root,m.glow,[0,y,Math.max(4,rr)+.2],[1.4,1.4,.4]));}
    // Turning petal shells (rotating): curved lathe arcs around the body, swept down like Vorlon hull fins.
    B.at(UPRIGHT,[0,0,0],1,()=>{for(let k=0;k<4;k++){const a0=k*Math.PI/2+.25,arc=[a0,a0+.9];
      B.lathe(spin,m.hull,[[-H*.55,10],[-H*.35,44],[-H*.1,58],[H*.08,50],[H*.12,40]],12,{tile:10,arc});
      B.lathe(spin,m.accent,[[-H*.35,44.6],[-H*.1,58.6],[H*.08,50.6]],12,{tile:10,arc:[a0+.4,a0+.5]});}});
    for(let i=0;i<3;i++){const a=i*2*Math.PI/3,o=[Math.sin(a),0,Math.cos(a)];
      const P=bez(vadd(vscale(o,20),[0,-H*.2,0]),vadd(vscale(o,60),[0,-H*.35,0]),vadd(vscale(o,70),[0,-H*.7,0]),8);
      sweep(B,root,m.accent,P,P.map((_,k)=>Math.max(1,14*(1-k/8))),P.map((_,k)=>Math.max(.6,5*(1-k/8))),[Math.cos(a),0,-Math.sin(a)]);}
    dockY=-H*.15;sitesR=24;
  }else{ // chitin: Shadow spined spire
    const H=170;
    B.at(UPRIGHT,[0,0,0],1,()=>{const star=(s,tw)=>Array.from({length:10},(_,k)=>{const a=k*Math.PI/5+tw,rr=k%2?s*.55:s;return [Math.cos(a)*rr,Math.sin(a)*rr];});
      const secs=[[-70,2,0],[-40,16,.2],[-10,24,.45],[20,22,.7],[60,14,1],[100,8,1.3],[140,3,1.6],[H,.4,1.8]].map(([z,s,tw])=>({z,pts:star(s,tw)}));
      import_loft(K,root,m.hull,secs);
      import_loft(K,root,m.collector,secs.slice(1,4).map(s=>({z:s.z,pts:s.pts.map(([x,y])=>[x*1.03,y*1.03])})),{caps:[false,false]});});
    // Spines: thin cones radiating up and out along the body; claw legs below.
    for(let i=0;i<34;i++){const y=-30+r()*170,a=r()*2*Math.PI,rr=Math.max(3,24-(Math.abs(y+10))*.12),o=[Math.sin(a),0,Math.cos(a)],len=10+r()*26*(1-(y+30)/220);
      const base=vadd(vscale(o,rr*.8),[0,y,0]),tip=vadd(vadd(base,vscale(o,len*.8)),[0,len*.6,0]);
      sweep(B,root,m.accent,[base,tip],[2.6,.15],[2.6,.15],[Math.cos(a),0,-Math.sin(a)]);}
    for(let i=0;i<4;i++){const a=i*Math.PI/2+Math.PI/4,o=[Math.sin(a),0,Math.cos(a)];
      const P=bez(vadd(vscale(o,14),[0,-30,0]),vadd(vscale(o,70),[0,-20,0]),vadd(vscale(o,74),[0,-90,0]),9);
      sweep(B,root,m.hull,P,P.map((_,k)=>Math.max(.6,12*(1-k/9))),P.map((_,k)=>Math.max(.6,9*(1-k/9))),[Math.cos(a),0,-Math.sin(a)]);
      sweep(B,root,m.collector,P.map(p=>vadd(p,[0,4,0])),P.map(()=>.5),P.map(()=>.5),[Math.cos(a),0,-Math.sin(a)]);}
    dockY=-20;sitesR=20;
  }

  yield;
  // ---- Docking head on the keel (crystal, organic, chitin; the Centauri hull builds its own) and role modules. ----
  if(!ownHead){const z0=kf==='crystal'?(layout==='lying'?112:16):kf==='organic'?18:14,z1=z0+30;headZ=z1;
    B.at(IDENT,[0,dockY,0],1,()=>factionHead(K,root,{z0,z1,W:18,H:14}));}
  if(!sites)sites=[Math.PI*.62,Math.PI*1.38,Math.PI].map(a=>({rot:onTower(a),at:[Math.sin(a)*sitesR,dockY,Math.cos(a)*sitesR],scale:.8}));
  if(kf==='plated')placeRoles(K,root,roles,sites,{seed});
  else if(kf==='crystal')placeRoles(K,root,roles.filter(x=>x!=='trade'),sites.slice(2),{seed});
  B.pop();
  const meshes=yield* B.buildSteps(),turn=(seed%2?1:-1)*.05;
  return {meshes,rotating:[spin],animate(t){spin.rotation[axis]=turn*t;m.blink?.(t);},detail:{target:[0,dockY*S,headZ*S-2],dir:[.42,.18,1],dist:70}};
});

import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {canvasTexture} from './hull-canvas.js';
import {makeStationBuilder} from './station-kit.js';
import {earthPlates} from './earthforce-one.js';
import {earthWrecks} from '../../packages/sim/earth-wreck.mjs';

// Torn pieces of an Earth ship (packages/sim/earth-wreck.mjs), in the plates Earthforce One wears. Each is a sheet of hull plating with a
// ragged outline: plate outside, burnt black inside, a band of dying embers along the tear, and the frames that held it standing out of it.
const TAU=2*Math.PI;
const seeded=seed=>()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));

const finishes=new WeakMap();
function finish(scene){
  if(finishes.has(scene))return finishes.get(scene);
  // Embers: v runs from the tear (0) inward. Patches of dull orange that die out within a few metres, on soot.
  const embers=canvasTexture(scene,'Earth wreck embers',256,64,(ctx,W,H)=>{
    const r=seeded(1259);ctx.fillStyle='#000';ctx.fillRect(0,0,W,H);
    for(let i=0;i<46;i++){const x=r()*W,h=H*(.12+r()*r()*.75),w=3+r()*15,g=ctx.createLinearGradient(0,0,0,h),hot=.25+r()*.75;
      g.addColorStop(0,'rgba('+Math.round(235*hot)+','+Math.round(96*hot*hot)+','+Math.round(24*hot*hot)+',.9)');g.addColorStop(1,'rgba(60,10,0,0)');
      for(const wrap of [0,-W]){ctx.fillStyle=g;ctx.beginPath();ctx.moveTo(x+wrap,0);ctx.lineTo(x+w+wrap,0);ctx.lineTo(x+w*.6+wrap,h);ctx.lineTo(x+w*.3+wrap,h);ctx.closePath();ctx.fill();}}
  },true,false);
  const mat=(label,color,spec)=>{const m=new StandardMaterial('Earth wreck '+label,scene);m.diffuseColor=Color3.FromHexString(color);m.specularColor=new Color3(spec,spec,spec);return m;};
  const F={...earthPlates(scene),char:mat('soot','#1b1a1a',.04),rib:mat('frames','#4a4541',.16),glass:mat('dead windows','#333f49',.5),copper:mat('burnt pipes','#5b4431',.12),ember:mat('embers','#1b1a1a',.04)};
  F.ember.emissiveTexture=embers;F.ember.emissiveColor=Color3.Black();
  finishes.set(scene,F);return F;
}

// A torn sheet. `at(u,v,d)` maps a column u (0..n, fractions allowed), metres v across it and metres d under the skin to the hull. Column u's
// plating runs from lo[u] to hi[u]. `bands` are [from, to, material] in v; `ripped(i)` says which of the two outlines is a tear at column i.
function sheet(B,root,F,{n,at,lo,hi,bands,thick,out,ripped=()=>[true,true],glow=5,tile=8,size,holes=()=>false}){
  const plate=(mat,i,a,b,d,flip,uv)=>{// columns i..i+1, from a(u) to b(u)
    if(Math.max(b[0]-a[0],b[1]-a[1])<.05)return;
    const q=[at(i,a[0],d),at(i+1,a[1],d),at(i+1,b[1],d),at(i,b[0],d)],o=out(i+.5).map(v=>flip?-v:v);
    B.quad(root,mat,q,o,uv??[[i*size/tile,a[0]/tile],[(i+1)*size/tile,a[1]/tile],[(i+1)*size/tile,b[1]/tile],[i*size/tile,b[0]/tile]]);
  };
  const soot=seeded(n*31+thick*100|0);
  for(let i=0;i<n;i++){
    const rips=ripped(i),g=rips.map(rip=>rip?glow:0),L=[lo[i],lo[i+1]],U=[hi[i],hi[i+1]],fit=(v,k)=>clamp(v,L[k],U[k]);
    for(const [from,to,mat] of bands){
      if(holes(i,(from+to)/2))continue;
      plate(mat,i,[fit(from,0),fit(from,1)],[fit(to,0),fit(to,1)],0,false);
    }
    // Soot streaks on the outside, away from the tear.
    for(const [edge,rip,s] of [[L,rips[0],1],[U,rips[1],-1]])if(rip&&soot()<.42){
      const far=clamp((edge[0]+edge[1])/2+s*(2+soot()*8),Math.max(...L),Math.min(...U)),k=.25+soot()*.5;
      if(!holes(i,far)&&Math.abs(far-edge[0])>1)B.quad(root,F.char,[at(i,edge[0],-.05),at(i+1,edge[1],-.05),at(i+k+.12,far,-.05),at(i+k-.12,far,-.05)],out(i+.5),[[0,0],[1,0],[1,1],[0,1]]);
    }
    const inL=[0,1].map(k=>Math.min(L[k]+g[0],U[k])),inU=[0,1].map(k=>Math.max(U[k]-g[1],inL[k])),e=size*i/22,f=size*(i+1)/22;
    if(g[0])plate(F.ember,i,L,inL,thick,true,[[e,0],[f,0],[f,1],[e,1]]);
    plate(F.char,i,inL,inU,thick,true);
    if(g[1])plate(F.ember,i,inU,U,thick,true,[[e,1],[f,1],[f,0],[e,0]]);
    // The torn section through the plate.
    for(const [edge,rip,s] of [[L,rips[0],-1],[U,rips[1],1]]){
      const p=at(i,edge[0],0),q=at(i+1,edge[1],0),q1=at(i+1,edge[1],thick),p1=at(i,edge[0],thick),far=at(i+.5,(edge[0]+edge[1])/2+s,0),near=at(i+.5,(edge[0]+edge[1])/2,0);
      B.quad(root,rip?F.ember:F.char,[p,q,q1,p1],far.map((v,k)=>v-near[k]),[[e,.02],[f,.02],[f,.3],[e,.3]]);
    }
  }
  for(const [i,s] of [[0,-1],[n,1]])if(hi[i]-lo[i]>.05){
    const a=at(i,lo[i],0),b=at(i,hi[i],0),near=at(i,(lo[i]+hi[i])/2,0),far=at(i+s*.1,(lo[i]+hi[i])/2,0);
    B.quad(root,F.ember,[a,b,at(i,hi[i],thick),at(i,lo[i],thick)],far.map((v,k)=>v-near[k]),[[0,.02],[(hi[i]-lo[i])/22,.02],[(hi[i]-lo[i])/22,.3],[0,.3]]);
  }
}
// A frame that follows the sheet at v, from column a to column b, bent outward where it stands clear of the plating.
function frame(B,root,F,at,v,a,b,d,[w,h],bend=()=>0){
  const steps=Math.max(1,Math.ceil(Math.abs(b-a)/1.5));
  for(let k=0;k<steps;k++){const p=a+(b-a)*k/steps,q=a+(b-a)*(k+1)/steps;B.beam(root,F.rib,at(p,v,d+bend(p)),at(q,v,d+bend(q)),w,h);}
}
const finished=(B,root,name)=>{for(const mesh of B.build())mesh.name=name+' '+mesh.material.name;return root;};

function createDisc(scene,name){
  const F=finish(scene),root=new TransformNode(name,scene),B=makeStationBuilder(scene),r=seeded(1959),D=earthWrecks.disc,n=24;
  const angle=u=>(u/n*2-1)*D.arc,span=2*D.arc*66/n;
  // Both ends are torn too: there the plating stands out by a different amount at every seam.
  const seam=v=>[.035,.004,.05][Math.round(v)%3],turn=(u,v)=>angle(u)+(u===n?seam(v):u===0?-seam(v+1):0);
  const place=depth=>(u,v,d)=>[Math.sin(turn(u,v))*v,Math.cos(turn(u,v))*v-D.drop,depth(v)+(depth===face?-d:d)];
  // Earthforce One's own profile: flat plate, then falling away to the rim.
  const face=v=>D.front-(v<62.5?(v-D.inner)*.06:1.1+(v-62.5)*.55),back=v=>D.back+Math.max(0,v-70)*.32;
  const front=place(face),rear=place(back);
  // Torn along the inside and up both ends; the rim keeps its curve but for one bite.
  const tear=(deep,wild)=>Array.from({length:n+1},(_,u)=>{const e=Math.abs(u/n*2-1);return D.inner+deep+wild*(r()+(u%2)*.6)+22*Math.max(0,e-.62)**1.4*2.4;});
  const lo=tear(0,5),bite=u=>Math.max(0,1-Math.abs(u-17)/2.6),hi=Array.from({length:n+1},(_,u)=>D.radius-bite(u)*(9+r()*3)-(u===0||u===n?6+r()*4:0));
  for(const k of [0,n])lo[k]=Math.min(lo[k],hi[k]-4);
  const ripped=i=>[true,bite(i+.5)>0];
  sheet(B,root,F,{n,at:front,lo,hi,thick:.9,size:span,out:()=>[0,.3,1],glow:6,ripped,
    bands:[[0,54,F.grey],[54,62.5,F.blue],[62.5,73.5,F.dark],[73.5,99,F.blue]],holes:(i,v)=>i===6&&v>62&&v<73||i===7&&v>62&&v<73||i===14&&v<54});
  const low=lo.map((v,u)=>clamp(v+3+r()*5-(u%3)*2,D.inner,hi[u]-2));
  sheet(B,root,F,{n,at:rear,lo:low,hi:hi.map(v=>v-.6),thick:.9,size:span,out:()=>[0,.2,-1],glow:5,ripped,bands:[[0,70,F.bowl],[70,99,F.bowl]]});
  // The rim wall, and the windows: three rows of dead glass in blocks, as she carried them.
  for(let u=0;u<n;u++){if(bite(u+.5)>0)continue;
    B.quad(root,F.blue,[front(u,hi[u],0),front(u+1,hi[u+1],0),rear(u+1,hi[u+1]-.6,0),rear(u,hi[u]-.6,0)],[Math.sin(angle(u+.5)),Math.cos(angle(u+.5)),0],[[u*span/8,0],[(u+1)*span/8,0],[(u+1)*span/8,1],[u*span/8,1]]);}
  for(let k=0;k<30;k++)for(let j=0;j<3;j++){
    const u=1.2+k*(n-2.4)/30,v=65.2+j*2.9,i=Math.floor(u);
    if(k%8===7||i===6||i===7||r()<.14||v<Math.max(lo[i],lo[i+1])+1||v>Math.min(hi[i],hi[i+1])-2)continue;
    B.quad(root,F.glass,[front(u,v-.8,-.12),front(u+.34,v-.8,-.12),front(u+.34,v+.8,-.12),front(u,v+.8,-.12)],[0,.3,1],[[0,0],[1,0],[1,1],[0,1]]);}
  // Decks between the two sheets, each torn in its own line, and the bulkheads across them.
  for(const [v0,d,m] of [[59,0,F.dark],[70,0,F.dark],[51.5,1,F.grey]]){const z0=face(v0)-1,z1=back(v0)+1;
    for(let u=1;u<n-1;u++){if(v0<Math.max(lo[u],lo[u+1])-3||r()<.1)continue;const cut=d?z1+(z0-z1)*(.35+r()*.5):z1;
      const p=q=>[Math.sin(angle(q))*v0,Math.cos(angle(q))*v0-D.drop];
      B.hexa(root,m,(sx,sy,sz)=>{const [x,y]=p(sx<0?u:u+1);return [x,y+sy*.3,sz<0?cut:z0];},8);}}
  for(const u of [2.5,7,11.5,16,20.5]){const a=Math.max(lo[Math.floor(u)],lo[Math.ceil(u)])-2.5-r()*4;
    B.beam(root,F.rib,front(u,a,1.4),front(u,D.radius-10,1.4),1,1.3);B.beam(root,F.rib,rear(u,a+3+r()*3,1.4),rear(u,D.radius-9,1.4),.9,1.2);
    B.beam(root,F.copper,front(u,a+6,1.6),rear(u+.6,a+13,1.6),.7);}
  // Hoop frames stand out of both ends.
  frame(B,root,F,front,61,-1.6,n+1.1,1.5,[1.1,1.5],u=>u<0?u*u*.9:0);frame(B,root,F,rear,68,-.7,n+2,1.5,[1,1.4],u=>u>n?-.7*(u-n)**2:0);
  frame(B,root,F,front,74.5,-.9,n+.5,1.5,[1.1,1.4]);
  return finished(B,root,name);
}

function createHull(scene,name){
  const F=finish(scene),root=new TransformNode(name,scene),B=makeStationBuilder(scene),r=seeded(2281),H=earthWrecks.hull,n=22,R=H.radius;
  const a0=Math.PI/2+H.gap,sweep=TAU-2*H.gap,angle=u=>a0+sweep*u/n;
  const at=(u,v,d)=>[Math.cos(angle(u))*(R-d),Math.sin(angle(u))*(R-d),v];
  const out=u=>[Math.cos(angle(u)),Math.sin(angle(u)),0],end=u=>16*Math.max(0,Math.abs(u/n*2-1)-.55)**1.2;
  const hi=Array.from({length:n+1},(_,u)=>H.half-end(u)-r()*4-(u%2)*3.2),lo=Array.from({length:n+1},(_,u)=>-H.half+end(u)*1.5+r()*5+((u+1)%2)*2.8);
  sheet(B,root,F,{n,at,lo,hi,thick:.8,out,size:sweep*R/n,glow:6,
    bands:[[-99,-15,F.white],[-15,-13.6,F.dark],[-13.6,-2,F.blue],[-2,4,F.white],[4,16,F.blue],[16,99,F.grey]],holes:(i,v)=>(i===5||i===6)&&v>4&&v<16||i===15&&v<-13});
  // Ring frames inside, some carried past the torn edge at the top; stringers past the ends, bent.
  [-19,-11,-3,5,13,20].forEach((v,k)=>frame(B,root,F,at,v,[.5,-1.8,-3.4,0,-1.4,1][k],n+[-.5,2.6,1,3.2,.2,-1][k],1.5,[1,1.5],u=>u<0?u*u*.25:u>n?(u-n)**2*.2:0));
  for(const u of [2,5.5,9,12.5,16,19.5]){const i=Math.round(u),fore=hi[i]+2+r()*6,aft=lo[i]-2-r()*6;
    B.beam(root,F.rib,at(u,lo[i],1.3),at(u,hi[i],1.3),.8,1.1);B.beam(root,F.rib,at(u,hi[i]-.4,1.3),at(u+(r()-.5)*1.2,fore,1.3+r()*2.6),.7,1);B.beam(root,F.rib,at(u,lo[i]+.4,1.3),at(u+(r()-.5)*1.2,aft,1.3+r()*2.6),.7,1);}
  // A deck across it, with its own torn front edge, and what stood on it.
  const wide=Math.sqrt((R-1.4)**2-16)-.2,m=9,fore=Array.from({length:m+1},()=>13+r()*7),aft=Array.from({length:m+1},()=>-17+r()*7);
  for(let k=0;k<m;k++)B.hexa(root,k%3===1?F.grey:F.dark,(sx,sy,sz)=>{const c=k+(sx>0);return [(c/m*2-1)*wide,-4+sy*.3,sz>0?fore[c]:aft[c]];},8);
  for(const [x,z,w,h,d,mat] of [[-6,3,3,3.6,7,F.grey],[5.4,-6,3.6,2.6,5,F.copper],[2,6.5,2,4.4,2.4,F.dark],[-3.4,-9,2.6,2,3.4,F.white]])B.box(root,mat,[x,-3.7+h/2,z],[w,h,d]);
  for(const x of [-3.6,3.6])B.beam(root,F.copper,[x,-R+1.6,lo[11]+3],[x+.6,-R+1.9,hi[11]+3],1.1);
  return finished(B,root,name);
}

function createEngine(scene,name){
  const F=finish(scene),root=new TransformNode(name,scene),B=makeStationBuilder(scene),r=seeded(708),E=earthWrecks.engine,n=26,R=E.tank;
  const angle=u=>TAU*u/n,at=(u,v,d)=>[Math.cos(angle(u))*(R-d),Math.sin(angle(u))*(R-d),v],out=u=>[Math.cos(angle(u)),Math.sin(angle(u)),0];
  // The tank is torn off at a slant: long along the keel, short on top.
  const hi=Array.from({length:n+1},(_,u)=>E.fore-6-7*Math.sin(angle(u))-r()*4-(u%2)*3);hi[n]=hi[0];
  const lo=hi.map(()=>E.aft);
  sheet(B,root,F,{n,at,lo,hi,thick:.7,out,size:TAU*R/n,glow:7,ripped:()=>[false,true],bands:[[-99,7,F.silver],[7,14,F.blue],[14,20,F.white],[20,99,F.blue]],holes:(i,v)=>i===3&&v>7&&v<14});
  // As on the whole ship: profiles run forward, so a lathe shows its outside.
  const turned=(mat,profile,seg=26)=>B.lathe(root,mat,[...profile].reverse(),seg);
  B.lathe(root,F.char,[[E.aft+1,R-.8],[E.aft+1.2,0]],26);turned(F.silver,[[E.aft,R],[E.aft-1.4,R*.74],[E.aft-2.4,R*.4],[E.aft-2.4,0]]);
  turned(F.copper,[[E.aft+3.6,R],[E.aft+3.6,R+.9],[E.aft+1.2,R+.9],[E.aft+1.2,R]]);
  for(const v of [10,16]){const steps=n;for(let u=0;u<steps;u++)if(hi[u]>v+1)B.beam(root,F.rib,at(u,v,1.4),at(u+1,v,1.4),.9,1.4);}
  for(let k=0;k<7;k++){const u=k*n/7+.5,i=Math.round(u)%n;B.beam(root,F.rib,at(u,E.aft+1,1.2),at(u,hi[i],1.2),.8,1);
    B.beam(root,F.rib,at(u,hi[i]-.4,1.2),at(u+(r()-.5),hi[i]+2+r()*5.5,1.2+(r()-.3)*3),.7,.9);}
  // Pipes that fed it, snapped short.
  for(const [x,y,z] of [[-3,-2.5,18],[2.4,-4.4,21],[3.2,2,12]])B.beam(root,F.copper,[x*.7,y*.7,E.aft+1],[x,y,z],1.3);
  const e=E.radius,z0=E.can,z1=E.bell;
  turned(F.silver,[[z0+1,e*.5],[z0,e*.95],[z0-6,e*1.12],[z0-11,e],[z1+3,e*.9],[z1,e*1.08]]);
  turned(F.dark,[[z1,e*1.08],[z1+.6,e*.86],[z1+6,e*.5],[z1+6,0]]);
  for(let k=0;k<6;k++)B.radial(root,F.grey,k*TAU/6,[e*.9,e*1.35],[1.6,1],[z0-10,z0-2],[z0-8,z0-3]);
  for(let k=0;k<6;k++){const a=k*TAU/6+.3,c=Math.cos(a),s=Math.sin(a);if(k!==4)B.beam(root,F.copper,[c*R*.62,s*R*.62,E.aft-1],[c*e*.8,s*e*.8,z0-1],.8);}
  // One claw whole, one broken off half way.
  for(const [a,whole] of [[Math.PI/2,true],[-.5,false]]){const place=(z,q,t)=>[Math.cos(a)*q-Math.sin(a)*t,Math.sin(a)*q+Math.cos(a)*t,z];
    B.slab(root,F.silver,whole?[[z0-4,e*.9],[z0-6,e*1.9],[z1-5,e*2.1],[z1-8,e*1.5],[z1-2,e*1.15]]:[[z0-4,e*.9],[z0-6,e*1.9],[z1+6,e*2.05],[z1+8.5,e*1.7],[z1+5,e*1.5],[z1+7,e*1.05]],1.3,place,[8,8]);
    if(whole)B.slab(root,F.silver,[[z1-5,e*2.1],[E.claw+4,e*2.1],[E.claw,e*1.65],[E.claw+5,e*1.75],[z1-8,e*1.5]],.9,place,[8,8]);}
  return finished(B,root,name);
}

export const earthWreckBuilders={'earth-wreck-disc':createDisc,'earth-wreck-hull':createHull,'earth-wreck-engine':createEngine};

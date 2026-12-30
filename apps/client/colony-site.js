import {seeded} from './body-strike-layout.js';
import {layoutHouses,roadDistance} from './site-houses.mjs';
import {kept} from './steps.mjs';
import {cellAt as cell,cellSheet,line,spot} from './site-kit.js';
import {farmLayout,seaLayout,surveyLayout} from '../../packages/sim/site-layouts.mjs';
import {siteDistricts} from '../../packages/sim/ground-districts.mjs';

// Prefabricated colonies, all made from one set of parts (domes, vaults, tanks, masts, huts, decks) and one painted sheet in three sets of colours:
// the farming settlement on Coriana VI, the sea platform of New Harbor and the abandoned survey camp on Vega VII. Drawn by city-site.js; layouts and
// collision: packages/sim/site-layouts.mjs.
const cells={shell:cell(0,0),hut:cell(1,0),glass:cell(2,0),dead:cell(3,0),dome:cell(0,1),domeDead:cell(1,1),roof:cell(2,1),mended:cell(3,1),rubble:cell(0,2),inside:cell(1,2),solar:cell(2,2),crate:cell(3,2),
  lamp:cell(0,3),water:cell(1,3),deck:cell(2,3),earth:cell(3,3)};
const rgb=(base,v)=>`rgb(${base.map(b=>Math.max(0,Math.min(255,Math.round(b+v)))).join()})`;
const sheetOf=(name,{shell,hut,accent,deck,rubble,dark=false})=>scene=>({cells,...cellSheet(scene,name,71,({c,g,random,inCell,back})=>{
  const plates=(base,w,h,spread)=>{for(let y=0;y<256;y+=h)for(let x=0;x<256;x+=w){c.fillStyle=rgb(base,(random()-.5)*spread);c.fillRect(x+1,y+1,w-2,h-2);}};
  const pane=(x,y,w,h,odds)=>{c.fillStyle='#10161c';c.fillRect(x-2,y-2,w+4,h+4);if(dark||random()>odds)return;const v=.55+.45*random();c.fillStyle='#ffe0a4';c.fillRect(x,y,w,h);g.fillStyle=`rgb(${255*v|0},${206*v|0},${132*v|0})`;g.fillRect(x,y,w,h);};
  const wall=(base,odds)=>()=>{back(rgb(base,-60));plates(base,64,64,18);c.fillStyle=rgb(accent,0);c.fillRect(0,14,256,12);for(let i=0;i<4;i++)pane(16+i*64,96,32,38,odds);c.fillStyle='rgba(0,0,0,.28)';c.fillRect(0,214,256,42);};
  inCell(0,0,wall(shell,.72));
  inCell(1,0,()=>{back(rgb(hut,0));for(let x=0;x<256;x+=16){c.fillStyle='rgba(0,0,0,.18)';c.fillRect(x,0,6,256);c.fillStyle='rgba(255,255,255,.10)';c.fillRect(x+8,0,4,256);}c.fillStyle='#1b2126';c.fillRect(28,120,48,136);pane(116,112,40,44,.7);pane(188,112,40,44,.7);c.fillStyle=rgb(accent,0);c.fillRect(0,0,256,12);});
  inCell(2,0,()=>{back('#4f7d4a');for(let i=0;i<150;i++){c.fillStyle=['#7fae58','#5b9050','#a3bf62','#3e6b41'][i%4];c.fillRect(random()*256,random()*256,10+26*random(),5+8*random());}c.fillStyle='rgba(214,240,246,.30)';c.fillRect(0,0,256,256);c.fillStyle='#e6ecec';for(let x=0;x<256;x+=43)c.fillRect(x,0,5,256);for(let y=0;y<256;y+=64)c.fillRect(0,y,256,4);if(!dark){g.fillStyle='#23381f';g.fillRect(0,0,256,256);}});
  const burnt=()=>{for(let i=0;i<26;i++){c.fillStyle=`rgba(14,12,12,${.12+.3*random()})`;c.beginPath();c.ellipse(random()*256,random()*256,14+50*random(),10+36*random(),random()*3,0,7);c.fill();}};
  inCell(3,0,()=>{back(rgb(shell,-110));plates(shell.map(v=>v*.62),64,64,26);for(let i=0;i<4;i++){c.fillStyle='#0c0d0f';c.fillRect(14+i*64,94,36,42);}burnt();});
  const domed=(base,odds)=>()=>{back(rgb(base,-46));plates(base,51,42,20);for(let y=0;y<2;y++)for(let i=0;i<5;i++)pane(14+i*51,172+y*-84,22,20,odds-y*.3);};
  inCell(0,1,domed(shell,.8));inCell(1,1,()=>{back(rgb(shell,-120));plates(shell.map(v=>v*.6),51,42,30);burnt();});
  const top=base=>()=>{back(rgb(base,-40));plates(base,86,64,16);c.fillStyle='rgba(0,0,0,.34)';for(const [x,y] of [[30,40],[150,150],[180,46]])c.fillRect(x,y,44,30);c.strokeStyle=rgb(accent,0);c.lineWidth=7;c.strokeRect(8,8,240,240);};
  inCell(2,1,top(shell.map(v=>v*.84)));inCell(3,1,top([246,246,240]));
  inCell(0,2,()=>{back(rgb(rubble,-26));for(let i=0;i<420;i++){const s=5+17*random();c.fillStyle=rgb(rubble,(random()-.45)*90);c.save();c.translate(random()*256,random()*256);c.rotate(random()*3);c.fillRect(-s/2,-s/2.6,s,s/1.3);c.restore();}});
  inCell(1,2,()=>{back('#20242a');plates([40,44,50],32,64,12);});
  inCell(2,2,()=>{back('#c3ccd2');for(let i=0;i<4;i++)for(let j=0;j<4;j++){c.fillStyle=rgb([32,58,110],(random()-.5)*26);c.fillRect(5+i*63,5+j*63,56,56);c.fillStyle='rgba(180,210,255,.16)';c.fillRect(5+i*63,5+j*63,56,16);}});
  inCell(3,2,()=>{const paints=[accent,[176,68,48],[62,112,140],[196,160,72]];for(let i=0;i<4;i++){c.fillStyle=rgb(paints[i],-10);c.fillRect(i*64,0,64,256);c.fillStyle='rgba(0,0,0,.25)';for(let y=0;y<256;y+=18)c.fillRect(i*64,y,64,5);c.fillRect(i*64,0,4,256);}});
  inCell(0,3,()=>{back('#ffe9c6');g.fillStyle='#ffd08a';g.fillRect(0,0,256,256);});
  inCell(1,3,()=>{back('#22505c');for(let i=0;i<70;i++){c.fillStyle='rgba(170,220,230,.13)';c.fillRect(random()*256,random()*256,30+40*random(),2);}});
  inCell(2,3,()=>{back(rgb(deck,-34));plates(deck,64,64,14);c.fillStyle='rgba(0,0,0,.16)';for(let y=0;y<256;y+=8)c.fillRect(0,y,256,2);});
  inCell(3,3,()=>{back(rgb(rubble,0));for(let i=0;i<500;i++){c.fillStyle=random()>.5?'rgba(255,240,220,.07)':'rgba(0,0,0,.08)';c.fillRect(random()*256,random()*256,3+12*random(),3+8*random());}});
})});

// ---------- parts ----------
const arc=(n,r,h,y)=>Array.from({length:n+1},(_,i)=>{const a=i/n*Math.PI/2;return [r*Math.cos(a),y+h*Math.sin(a)];});
const lamp=(M,C,x,y,z,size=1.2)=>M.move(x,y,z,()=>M.block(size,size,0,size*1.2,{wall:C.lamp,roof:C.lamp}));
function dome(M,C,{x,z,radius:r,height:h},shape,random,y=0){
  M.stand(x,z,0,()=>M.move(0,y,0,()=>{
    const dead=shape==='ruined',skin=dead?C.domeDead:shape==='repaired'?C.mended:C.dome;
    M.drum([[r+1.6,0],[r+1.6,2.6],[r,2.8]],dead?C.dead:C.shell,{seg:22,wrap:11});
    if(dead){const from=random()*.4;M.drum(arc(5,r,h-2.8,2.8).slice(0,4),skin,{seg:22,wrap:7,from,to:from+.5});M.drum(arc(5,r,h-2.8,2.8).slice(0,2),skin,{seg:22,wrap:7,from:0,to:1});M.drum([[r*.97,h*.34],[r*.96,2]],C.inside,{seg:22,wrap:7});M.heap(r*1.5,r*1.5,h*.34,random,C.rubble,1,1);return;}
    M.drum(arc(6,r,h-2.8,2.8),skin,{seg:22,wrap:7});M.drum([[r*.16,h-.2],[r*.12,h+2.2],[.01,h+2.3]],C.roof,{seg:10,wrap:2});lamp(M,C,0,h+2.3,0);
    for(let i=0;i<4;i++){const a=(i+.5)*Math.PI/2;M.move((r+2)*Math.sin(a),0,(r+2)*Math.cos(a),()=>{M.block(6,5,0,4.6,{wall:C.hut,roof:C.roof});lamp(M,C,0,4.6,1.8,.8);},a);}
  }));
}
// A half-round tunnel along its own z: a greenhouse, or the way from one dome to the next.
function vault(M,w,d,h,skin,ends,n=6,ribs=1){
  const p=(i,z)=>{const a=i/n*Math.PI;return [w/2*Math.cos(a),h*Math.sin(a),z];};
  for(let k=0;k<ribs;k++)for(let i=0;i<n;i++){const z0=d/2-k*d/ribs,z1=z0-d/ribs,a=(i+.5)/n*Math.PI;M.quad([p(i,z0),p(i,z1),p(i+1,z1),p(i+1,z0)],[Math.cos(a),Math.sin(a),0],skin,.8+.2*Math.sin(a));}
  for(const s of [-1,1])for(let i=0;i<n;i++)M.quad([[0,0,s*d/2],p(i,s*d/2),p(i+1,s*d/2),[0,0,s*d/2]],[0,0,s],ends);
}
const link=(M,C,a,b,r=4)=>{const dx=b.x-a.x,dz=b.z-a.z,l=Math.hypot(dx,dz),gap=l-a.radius-b.radius+4;if(gap<3)return;const t=(a.radius-2+gap/2)/l;M.stand(a.x+dx*t,a.z+dz*t,Math.atan2(dx,dz),()=>vault(M,r*2,gap,r,C.shell,C.shell,5,Math.max(1,Math.round(gap/12))));};
function tank(M,C,{x,z,radius:r,height:h},dead,random){
  M.stand(x,z,0,()=>{
    if(dead){M.drum([[r,0],[r,h*.5]],C.domeDead,{seg:18,wrap:6});M.drum([[r,h*.5],[r*.98,h*.9]],C.domeDead,{seg:18,wrap:6,from:.1,to:.45});M.drum([[r*.96,h*.5],[r*.96,1]],C.inside,{seg:18,wrap:6});M.heap(r*1.4,r*1.4,3,random,C.rubble);return;}
    M.drum([[r+1,0],[r+1,1.4],[r,1.5],[r,h-2],[r*.8,h-.4],[.01,h]],C.shell,{seg:18,wrap:5});M.block(2.4,2.4,h-1,h+2,{wall:C.hut,roof:C.roof});lamp(M,C,0,h+2,0,.9);
  });
}
// A lattice mast: four leaning legs, rings of braces, dishes and a lamp.
function mast(M,C,{x,z,height:h,width:w},skin,dish=true,lit=true){
  M.stand(x,z,0,()=>{
    const k=y=>1-.72*y/h;
    for(const sx of [-1,1])for(const sz of [-1,1]){const foot=[sx*w/2,0,sz*w/2],top=[sx*w/2*k(h),h,sz*w/2*k(h)],t=.45;for(const [ax,az] of [[t,0],[0,t]])for(const s of [-1,1])M.quad([[foot[0]-ax,0,foot[2]-az],[foot[0]+ax,0,foot[2]+az],[top[0]+ax*.6,h,top[2]+az*.6],[top[0]-ax*.6,h,top[2]-az*.6]],[az?s:0,0,ax?s:0],skin);}
    for(let y=6;y<h;y+=7){const q=w/2*k(y),r=w/2*k(y+7);for(let i=0;i<4;i++)M.move(0,0,0,()=>{for(const s of [-1,1]){M.quad([[-q,y,q],[-q,y+.8,q],[r,y+7.6,r],[r,y+6.8,r]].map(([a,b,c])=>[a,b,c]),[0,0,s],skin);M.quad([[-q,y,q],[q,y,q],[q,y+.7,q],[-q,y+.7,q]],[0,0,s],skin);}},i*Math.PI/2);}
    if(dish)for(const [y,turn,r] of [[h*.72,.4,6],[h*.5,2.6,4.4]])M.move(0,y,0,()=>M.move(0,0,w/2*k(y)+1.6,()=>M.drum([[.5,-1],[r*.7,.4],[r,2.2],[r*.7,.8],[.01,.3]],C.shell,{seg:14,wrap:3})),turn);
    if(lit)lamp(M,C,0,h,0,1.6);
  });
}
const crates=(M,C,random,rows)=>{for(const [x,y,z,turn] of rows)M.move(x,y,z,()=>{for(let i=0;i<3;i++)for(let k=0;k<1+(random()>.5);k++)M.block(3.1,7.4,k*3,k*3+2.9,{wall:C.crate,roof:C.crate});M.move(3.6,0,random()*2,()=>M.block(3.1,7.4,0,2.9,{wall:C.crate,roof:C.crate}));},turn);};
// The landing pad: a deck on a low drum with lamps round it and steps down.
function padDeck(M,C,{pad},legs=false){
  M.stand(pad.x,pad.z,0,()=>{
    const r=pad.radius,h=pad.deck+1;
    if(legs){M.drum([[r-1,h-3],[r+1.5,h-2.4],[r+1.5,h-.5],[.01,h-.4]],C.deck,{seg:24,wrap:8});for(let i=0;i<8;i++){const a=(i+.5)*Math.PI/4;M.move((r-5)*Math.sin(a),-4,(r-5)*Math.cos(a),()=>M.drum([[2.4,0],[2,h+1.4]],C.shell,{seg:8,wrap:2}));}}
    else M.drum([[r+7,0],[r+1.5,h-2.4],[r+1.5,h-.6],[r,h-.4],[.01,h-.4]],C.deck,{seg:24,wrap:8});
    M.paint(1.2,.95,.45);M.drum([[r-5,h-.34],[r-7,h-.33]],C.mended,{seg:24,wrap:3});M.drum([[10,h-.33],[8,h-.32]],C.mended,{seg:20,wrap:2});M.paint(1);
    for(let i=0;i<8;i++){const a=(i+.5)*Math.PI/4;M.move((r+.4)*Math.sin(a),h-.6,(r+.4)*Math.cos(a),()=>{M.block(1.5,1.5,0,3.4,{wall:C.hut,roof:C.roof});lamp(M,C,0,3.4,0);},a);}
    if(!legs)for(let k=0;k<4;k++)M.move((r+8)*Math.sin(k*Math.PI/2),0,(r+8)*Math.cos(k*Math.PI/2),()=>{for(let s=0;s<6;s++)M.move(0,0,6-s*2.4,()=>M.block(11,2.6,0,(s+1)*h/6-.4,{wall:C.deck,roof:C.deck}));},k*Math.PI/2);
  });
}
const lampPosts=(M,C,points,height=7)=>{for(const [x,z] of points)M.stand(x,z,0,()=>{M.block(.7,.7,0,height,{wall:C.hut});lamp(M,C,0,height,0,1.1);});};
const padLamps=(g,glow,pad)=>{for(let i=0;i<8;i++){const a=(i+.5)*Math.PI/4;spot(g,glow,pad.x+(pad.radius+6)*Math.sin(a),pad.z+(pad.radius+6)*Math.cos(a),13,.6);}};
const roadLamps=(g,glow,roads,gap=22)=>{for(const [half,points] of roads)for(let i=1;i<points.length;i++){const [a,b]=[points[i-1],points[i]],l=Math.hypot(b[0]-a[0],b[1]-a[1]);for(let t=gap/2;t<l;t+=gap)spot(g,glow,a[0]+(b[0]-a[0])*t/l+half,a[1]+(b[1]-a[1])*t/l,7,.7);}};
const dirtRoads=(c,roads,edge,middle)=>{for(const [half,points] of roads){c.strokeStyle=edge;c.lineWidth=half*2+3;line(c,points);c.strokeStyle=middle;c.lineWidth=half*2-1;line(c,points);}};

// ---------- Coriana VI ----------
export const farmStyle=(()=>{
  const L=farmLayout,{pad}=L,districts=siteDistricts('coriana-surface'),area={x:0,z:0,span:1100};
  const roads=[[4,[[12,44],[12,170],[40,300]]],[4,[[54,0],[118,-20],[270,-30]]],[3.4,[[-30,0],[-100,20],[-260,30],[-380,-20]]],[3.4,[[12,-38],[14,-190],[-20,-330]]],[3,[[-60,12],[-90,-60],[-140,-116]]],[3,[[188,-20],[196,60],[150,150],[60,214]]]];
  // Fields west and south of the pad, as strips: [x, z, width, depth, turn].
  const fields=[[-190,236,170,110,.06],[-330,130,120,150,.06],[-30,300,130,100,-.1],[120,280,120,130,-.32],[-330,-60,110,120,.16],[250,190,110,110,-.5]];
  const inField=(x,z,half)=>fields.some(([fx,fz,w,d,t])=>{const s=Math.sin(t),k=Math.cos(t),u=(x-fx)*k-(z-fz)*s,v=(x-fx)*s+(z-fz)*k;return Math.abs(u)<w/2+half&&Math.abs(v)<d/2+half;});
  const block=(rows,extra)=>rows.map(r=>[r.x,r.z,(r.width??r.radius*2)+extra,(r.depth??r.width??r.radius*2)+extra]);
  const rects=[...block([...L.domes,...L.tanks,...L.greenhouses],10),...block([L.pumps,L.relay,L.mast],14)];
  const taken=(x,z,half)=>Math.hypot(x-pad.x,z-pad.z)<pad.radius+22+half||rects.some(([rx,rz,w,d])=>Math.abs(x-rx)<w/2+half&&Math.abs(z-rz)<d/2+half)||roadDistance(roads,x,z)<half+1||inField(x,z,half);
  const density=(x,z)=>Math.hypot(x,z)>350?0:.9*Math.max(0,1-roadDistance(roads,x,z)/62);
  const huts={lot:[9,17],deep:[8,11],tall:[3.4,5.6],block:44,gap:5,fill:.8,kinds:{hut:.56,vault:.26,store:.18}};
  const houses=kept(()=>layoutHouses.steps({seed:2262,density,taken,reach:360,street:12,quarters:[{x:190,z:10,turn:.2,district:'homes',...huts},{x:110,z:170,turn:-.3,district:'homes',...huts},{x:-180,z:60,turn:.06,district:'fields',...huts},{x:-160,z:-140,turn:.4,district:'water',...huts},{x:60,z:-230,turn:-.1,district:'relay',...huts}]}));
  function house(M,h,broken,mended,C){
    const {width:w,depth:d,height:t,kind,tone}=h,random=seeded(Math.floor((h.x*31+h.z*17)*10)>>>0||1),wall=tone>.5?C.hut:C.shell,roof=mended?C.mended:C.roof;
    M.stand(h.x,h.z,h.turn,()=>{
      if(broken>.24){if(broken<.6)M.ruin(w,d,0,t+1,random,{wall:C.dead,inside:C.inside,rubble:C.rubble,keep:.6,cut:4});else M.heap(w,d,2,random,C.rubble);return;}
      if(kind==='vault'){M.move(0,1,0,()=>vault(M,d,w,d*.42,mended?C.mended:C.shell,C.hut,5,2),Math.PI/2);return;}
      M.block(w,d,0,t+1,{wall,roof});if(kind==='store'){M.block(w*.4,d*.6,t+1,t+2.6,{wall:C.hut,roof:C.roof});M.move(w*.62,0,0,()=>M.block(3,6,0,3.2,{wall:C.crate,roof:C.crate}));}else if(tone>.4)M.move(-w*.2,t+1.1,0,()=>M.quad([[-2.6,0,2],[2.6,0,2],[2.6,1.5,-2],[-2.6,1.5,-2]],[0,1,.5],C.solar));
    });
  }
  function landmarks(M,id,shape,C){
    const random=seeded(id.length*977+id.charCodeAt(0)),dead=shape==='ruined',fresh=shape==='repaired',of=rows=>rows.filter(row=>row.district===id);
    of(L.domes).forEach((d,i,all)=>{dome(M,C,d,dead&&i===1?'whole-dark':shape,random);if(i&&!(dead&&i>1))link(M,C,all[i===3?2:0],d);});
    for(const g of of(L.greenhouses))M.stand(g.x,g.z,0,()=>{M.block(g.width,g.depth,0,2,{wall:C.shell,roof:C.earth});if(dead){for(let i=0;i<4;i++)if(random()>.35)M.move(0,1.9,g.depth*(.375-i*.25),()=>vault(M,g.width,g.depth*.2,g.height-3,C.domeDead,C.inside,6,1));M.heap(g.width*.8,g.depth*.9,1.4,random,C.rubble,1,1.8);return;}M.move(0,1.9,0,()=>vault(M,g.width,g.depth,g.height-2,C.glass,C.glass,8,6));M.block(4,5,0,4,{wall:C.hut,roof:C.roof});});
    if(id==='fields')for(let i=0;i<4;i++)for(let j=0;j<3;j++)M.stand(-206+i*20,-6+j*15,0,()=>{if(dead&&random()<.6){M.heap(12,5,1,random,C.rubble);return;}M.block(.8,.8,0,2.4,{wall:C.hut});M.quad([[-8,1.6,4],[8,1.6,4],[8,5.4,-4],[-8,5.4,-4]],[0,1,.5],C.solar,1.2);M.quad([[-8,1.6,4],[8,1.6,4],[8,5.4,-4],[-8,5.4,-4]],[0,-1,-.5],C.roof,.6);});
    of(L.tanks).forEach((t,i)=>tank(M,C,t,dead&&i!==1,random));
    for(const b of of([L.pumps,L.relay]))M.stand(b.x,b.z,0,()=>{if(dead){M.ruin(b.width,b.depth,0,b.height,random,{wall:C.dead,inside:C.inside,rubble:C.rubble,keep:.6,cut:6});return;}M.block(b.width,b.depth,0,b.height*.7,{wall:C.shell,roof:fresh?C.mended:C.roof,bay:14});M.block(b.width*.5,b.depth*.6,b.height*.7,b.height,{wall:C.hut,roof:fresh?C.mended:C.roof,bay:14});});
    if(id==='relay'){if(dead){mast(M,C,{...L.mast,height:L.mast.height*.36},C.dead,false,false);M.stand(L.mast.x-22,L.mast.z+14,.9,()=>{M.block(6,38,0,2.4,{wall:C.dead,roof:C.dead,bay:8});M.heap(18,14,3,random,C.rubble);});}else mast(M,C,L.mast,C.shell);}
    if(!dead)for(const [half,points] of roads)points.slice(1).forEach(([x,z],i)=>{const [a,b]=points[i];for(let t=.2;t<1;t+=.3){const px=a+(x-a)*t+half+1.4,pz=b+(z-b)*t,near=districts.reduce((best,row)=>Math.hypot(px-row.x,pz-row.z)<Math.hypot(px-best.x,pz-best.z)?row:best);if(near.id===id)lampPosts(M,C,[[px,pz]],5);}});
  }
  function paintGround(c){
    const random=seeded(31);c.fillStyle='#6d7a44';c.fillRect(-700,-700,1400,1400);
    for(let i=0;i<2600;i++){c.fillStyle=['rgba(130,142,78,.16)','rgba(66,84,44,.16)','rgba(150,124,80,.10)'][i%3];const s=5+32*random();c.beginPath();c.ellipse((random()-.5)*1200,(random()-.5)*1200,s,s*.5,random()*3,0,7);c.fill();}
    c.fillStyle='#a08a5f';c.beginPath();c.ellipse(pad.x,pad.z,pad.radius+30,pad.radius+24,0,0,7);c.fill();c.fillStyle='rgba(160,138,96,.55)';for(const [x,z,w,d] of rects)c.fillRect(x-w/2-4,z-d/2-4,w+8,d+8);
    // From 2262 the strips are sown (ground-looks.json: farmed); before that they are only marked out.
  }
  const crops=[['#8fa83e','#a9b84c'],['#c9a94a','#b99638'],['#4f8a45','#69a052'],['#7a5b3c','#8a6a47'],['#b8be58','#9cab4a']];
  function paintFields(c,look,states){
    const sown=look==='farmed',burnt=states.fields==='ruined'||states.fields==='burning';
    fields.forEach(([x,z,w,d,turn],f)=>{c.save();c.translate(x,z);c.rotate(-turn);const n=6;for(let i=0;i<n;i++){const [a,b]=sown&&!burnt?crops[(i*2+f)%crops.length]:burnt?['#3c3024','#4a3a2a']:['#80714b','#8a7a52'],x0=-w/2+i*w/n;c.fillStyle=a;c.fillRect(x0+1,-d/2,w/n-2,d);c.fillStyle=b;for(let y=-d/2;y<d/2;y+=5)c.fillRect(x0+1,y,w/n-2,2);}c.strokeStyle='rgba(60,50,30,.6)';c.lineWidth=2;c.strokeRect(-w/2,-d/2,w,d);c.restore();});
  }
  return {name:'Coriana settlement',area,districts,houses,haze:0,fade:[300,500],shade:'#ece8e0',fill:'#3c3e3c',colors:{street:'#96845c',dust:'150,132,92',lamp:'255,206,130'},sheet:sheetOf('Coriana colony',{shell:[214,214,202],hut:[150,158,140],accent:[198,112,48],deck:[150,146,134],rubble:[136,120,92]}),house,landmarks,
    always:(M,C)=>{padDeck(M,C,L);const random=seeded(5);M.stand(pad.x-52,pad.z+34,0,()=>{M.block(1.2,1.2,0,17,{wall:C.hut,lean:.5});M.paint(1.3,.5,.3);lamp(M,C,0,17,0,2);M.paint(1);crates(M,C,random,[[10,0,6,.3],[-9,0,9,1.2]]);});},
    paintGround,paintRoads:(c,look,states)=>{paintFields(c,look,states);dirtRoads(c,roads,'#5f5636','#b09a6b');},paintLamps:(g,glow,lit)=>{padLamps(g,glow,pad);roadLamps(g,glow,roads.filter((_,i)=>lit(['homes','homes','fields','relay','water','homes'][i])));}};
})();

// ---------- New Harbor ----------
const one=[{id:'all',x:0,z:0,radius:100}];
export const seaStyle=(()=>{
  const L=seaLayout,{pad,deck}=L,area={x:0,z:0,span:700},random=()=>seeded(61);
  const table=(M,C,{x,z,width:w,depth:d},legs=true)=>M.stand(x,z,0,()=>{
    M.block(w,d,deck-2.6,deck,{wall:C.shell,roof:C.deck,bay:18});M.paint(1.15,.8,.35);for(const [bw,bd,bx,bz] of [[w,1.2,0,d/2-.7],[w,1.2,0,-d/2+.7],[1.2,d,w/2-.7,0],[1.2,d,-w/2+.7,0]])M.move(bx,0,bz,()=>M.flat(bw,bd,deck+.08,C.mended));M.paint(1);
    if(legs)for(let i=0;i<=Math.round(w/30);i++)for(let j=0;j<=Math.round(d/30);j++)M.move((i/Math.round(w/30)-.5)*(w-8),-4,(j/Math.round(d/30)-.5)*(d-8),()=>M.drum([[2.2,0],[1.8,deck+2]],C.shell,{seg:8,wrap:2}));
  },0);
  function always(M,C){
    const roll=random();padDeck(M,C,L,true);for(const p of L.platforms)table(M,C,p);for(const b of L.bridges)table(M,C,b,false);
    for(const d of L.domes)dome(M,C,d,'whole',roll,deck);
    M.stand(L.store.x,L.store.z,0,()=>{const s=L.store;M.block(s.width,s.depth,deck,deck+s.height,{wall:C.hut,roof:C.roof,bay:12});});
    // The quay crane, its boom out over the water, and an empty berth.
    M.stand(L.crane.x,L.crane.z,.5,()=>{const {width:w,height:h}=L.crane;M.move(0,deck,0,()=>{M.block(w,w,0,5,{wall:C.shell,roof:C.roof});for(const sx of [-1,1])for(const sz of [-1,1])M.move(sx*w*.32,5,sz*w*.32,()=>M.block(1.2,1.2,0,h-12,{wall:C.crate}));M.block(7,9,h-9,h-4,{wall:C.shell,roof:C.mended});M.paint(1.2,.85,.4);M.move(0,0,20,()=>M.block(2.2,56,h-4,h-2,{wall:C.mended,roof:C.mended}));M.paint(1);M.move(0,0,40,()=>M.block(.4,.4,h-24,h-4,{wall:C.inside}));lamp(M,C,0,h-2,46,1.6);lamp(M,C,0,h-2,-6,1.4);});});
    M.stand(118,2,0,()=>M.move(0,deck,0,()=>crates(M,C,roll,[[-26,0,0,1.5],[24,0,-2,1.6]])));
    M.stand(140,-50,0,()=>M.move(0,deck,0,()=>{for(let i=0;i<3;i++)M.move(-i*11,0,0,()=>M.drum([[4,0],[4,7],[2.4,8.6],[.01,8.8]],C.shell,{seg:12,wrap:3}));}));
    for(const [x,z] of [[30,-72],[-6,-72],[30,-158],[-6,-158],[62,4],[146,4],[62,-56],[146,-56]])M.stand(x,z,0,()=>M.move(0,deck,0,()=>{M.block(.7,.7,0,7,{wall:C.hut});lamp(M,C,0,7,0,1.2);}));
    for(const [x,z] of L.buoys)M.stand(x,z,0,()=>{M.paint(1.25,.5,.3);M.drum([[4.2,0],[4.4,2.4],[1.2,3.4],[.8,8]],C.mended,{seg:10,wrap:2});lamp(M,C,0,8,0,1.8);M.paint(1);});
  }
  const foam=(c,x,z,r)=>{for(let i=0;i<3;i++){c.strokeStyle=`rgba(214,238,240,${.34-.1*i})`;c.lineWidth=2.2-.5*i;c.beginPath();c.ellipse(x+i*2,z+i,r+i*3.4,r*.8+i*2.8,.4,0,7);c.stroke();}};
  function paintGround(c){
    // No land here: only the shadow of the decks on the water and foam round the legs.
    c.fillStyle='rgba(3,16,26,.55)';for(const {x,z,width:w,depth:d} of [...L.platforms,...L.bridges])c.fillRect(x-w/2+5,z-d/2+7,w,d);c.beginPath();c.arc(pad.x+5,pad.z+7,pad.radius,0,7);c.fill();
    for(const {x,z,width:w,depth:d} of L.platforms)for(let i=0;i<=Math.round(w/30);i++)for(let j=0;j<=Math.round(d/30);j++)foam(c,x+(i/Math.round(w/30)-.5)*(w-8),z+(j/Math.round(d/30)-.5)*(d-8),3.4);
    for(let i=0;i<8;i++){const a=(i+.5)*Math.PI/4;foam(c,pad.x+(pad.radius-5)*Math.sin(a),pad.z+(pad.radius-5)*Math.cos(a),3.8);}for(const [x,z] of L.buoys)foam(c,x,z,6);
    const roll=random();for(let i=0;i<520;i++){c.strokeStyle=`rgba(190,226,236,${.05+.12*roll()})`;c.lineWidth=1+roll();const x=(roll()-.5)*620,z=(roll()-.5)*620,l=8+24*roll();c.beginPath();c.moveTo(x,z);c.quadraticCurveTo(x+l/2,z-3,x+l,z+2);c.stroke();}
  }
  return {name:'New Harbor platform',area,districts:one,houses:()=>[],haze:0,fade:[150,330],shade:'#e6eaec',fill:'#3a4348',colors:{street:'#000',dust:'0,0,0',lamp:'255,206,130'},sheet:sheetOf('New Harbor colony',{shell:[206,214,216],hut:[96,132,146],accent:[214,142,46],deck:[122,132,138],rubble:[96,104,106]}),house(){},landmarks(){},always,paintGround,paintRoads(){},
    paintLamps(g,glow){padLamps(g,glow,pad);for(const {x,z,width:w,depth:d} of L.platforms)for(const sx of [-1,1])for(const sz of [-1,1])spot(g,glow,x+sx*w*.5,z+sz*d*.5,26,.35);for(const [x,z] of L.buoys)spot(g,glow,x,z,22,.6);}};
})();

// ---------- Vega VII ----------
export const surveyStyle=(()=>{
  const L=surveyLayout,{pad,trench,derrick}=L,area={x:0,z:0,span:900},roads=[[3.4,[[52,0],[96,-36],[122,-60]]],[3.4,[[-26,0],[-60,20],[-92,30]]],[3,[[-60,18],[-92,-40],[-112,-72]]]];
  const along=t=>[trench.x+Math.sin(trench.turn)*trench.length*t,trench.z+Math.cos(trench.turn)*trench.length*t],beside=(t,s)=>{const [x,z]=along(t);return [x+Math.cos(trench.turn)*s,z-Math.sin(trench.turn)*s];};
  function always(M,C){
    const random=seeded(83);padDeck(M,C,L);
    // Ridges of dark rock, each a line of overlapping mounds.
    for(const [x,z,w,d,h,turn] of L.ridges){const long=w>d,length=Math.max(w,d),wide=Math.min(w,d),n=Math.round(length/38);for(let i=0;i<n;i++){const t=(i+.5)/n-.5,bell=Math.cos(t*Math.PI*.92),a=turn+(long?Math.PI/2:0),px=x+Math.sin(a)*t*length+(random()-.5)*16,pz=z+Math.cos(a)*t*length+(random()-.5)*16;M.stand(px,pz,random()*3,()=>{const s=wide*(.5+.55*random())*bell+16;M.drum([[s*.62,0],[s*.5,h*bell*.42],[s*.27,h*bell*(.7+.2*random())],[.01,h*bell]],C.rubble,{seg:7,wrap:2,k:.72+.3*random()});M.heap(s*1.5,s*1.2,h*bell*.42,random,C.rubble,.8);},3);}}
    for(const h of L.huts)M.stand(h.x,h.z,.2,()=>{M.block(h.width,h.depth,0,h.height*.75,{wall:C.hut,roof:C.roof,bay:14});M.block(h.width*.4,h.depth*.7,h.height*.75,h.height,{wall:C.dead,roof:C.roof});});
    mast(M,C,derrick,C.dead,false,true);M.stand(derrick.x,derrick.z,0,()=>{M.block(24,20,0,3,{wall:C.dead,roof:C.deck});M.drum([[1.2,3],[1.2,40]],C.inside,{seg:8});M.move(16,0,4,()=>M.block(8,12,0,6,{wall:C.hut,roof:C.roof}));});
    // Core samples left in racks, spoil beside the trench, survey lamps along it.
    for(let i=0;i<3;i++)M.stand(70,-34-i*9,.2,()=>{for(let k=0;k<7;k++)M.move(k*2.2-6,0,0,()=>M.drum([[.8,0],[.8,5]],k%2?C.rubble:C.shell,{seg:7}));M.block(17,2.6,0,.8,{wall:C.hut,roof:C.hut});});
    for(let i=0;i<9;i++){const [x,z]=beside(i/8-.5,-trench.width*.95);M.stand(x,z,random()*3,()=>M.heap(26+10*random(),20,5+5*random(),random,C.rubble,.9));}
    for(let i=0;i<9;i++)lampPosts(M,C,[beside(i/8-.5,trench.width*.66)],6);
    M.stand(...beside(.12,0),trench.turn+Math.PI/2,()=>{M.block(3,trench.width*1.5,3,5,{wall:C.crate,roof:C.deck,bay:12});});
  }
  function paintGround(c){
    const random=seeded(9);c.fillStyle='#4b423d';c.fillRect(-500,-500,1000,1000);
    for(let i=0;i<5200;i++){c.fillStyle=['rgba(98,84,74,.10)','rgba(20,16,16,.09)','rgba(120,92,70,.06)'][i%3];const s=2+13*random();c.beginPath();c.ellipse((random()-.5)*900,(random()-.5)*900,s,s*.45,random()*3,0,7);c.fill();}
    c.fillStyle='#6b5f56';c.beginPath();c.arc(pad.x,pad.z,pad.radius+22,0,7);c.fill();
    // The trench: terraces going down into the dark.
    c.save();c.translate(trench.x,trench.z);c.rotate(-trench.turn);['#7a6c60','#574c45','#3a322e','#211c1b','#0d0b0b'].forEach((color,i)=>{const w=trench.width+10-i*8,d=trench.length+10-i*12;c.fillStyle=color;c.beginPath();c.roundRect(-w/2,-d/2,w,d,8);c.fill();c.fillStyle='rgba(255,226,190,.10)';c.fillRect(-w/2,-d/2,2,d);});c.restore();
  }
  return {name:'Vega survey camp',area,districts:one,houses:()=>[],haze:0,fade:[270,430],shade:'#dcd6d0',fill:'#38342f',colors:{street:'#000',dust:'0,0,0',lamp:'255,196,120'},sheet:sheetOf('Vega colony',{shell:[168,158,146],hut:[132,110,84],accent:[196,136,40],deck:[112,104,98],rubble:[82,74,70],dark:true}),house(){},landmarks(){},always,paintGround,
    paintRoads(c){dirtRoads(c,roads,'#2c2624','#7d6f63');},paintLamps(g,glow){padLamps(g,glow,pad);for(let i=0;i<9;i++)spot(g,glow,...beside(i/8-.5,trench.width*.66),16,.75);}};
})();

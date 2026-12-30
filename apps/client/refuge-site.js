import {seeded} from './body-strike-layout.js';
import {cellAt as cell,cellSheet,line,spot} from './site-kit.js';
import {circleLayout} from '../../packages/sim/site-layouts.mjs';

// The Veiled Refuge: what the technomages show of it. A ring of black glass stones round the pad, a tower of turned slabs with light between them,
// shards that hang in the air, and a figure of light drawn on the ice. Drawn by city-site.js; layout and collision: packages/sim/site-layouts.mjs.
const L=circleLayout,{pad,tower,stones}=L,area={x:0,z:-20,span:640};
const cells={glass:cell(0,0),rune:cell(1,0),slab:cell(2,0),edge:cell(3,0),deck:cell(0,1),glow:cell(1,1),violet:cell(2,1),dark:cell(3,1)};
const glyph=(c,random,x,y,s)=>{c.beginPath();c.arc(x,y,s,random()*6.28,random()*3+3.4);for(let i=0;i<3;i++){const a=random()*6.28,b=random()*6.28;c.moveTo(x+s*Math.cos(a),y+s*Math.sin(a));c.lineTo(x+s*Math.cos(b)*1.2,y+s*Math.sin(b)*1.2);}c.stroke();};
const sheet=scene=>({cells,...cellSheet(scene,'Veiled Refuge',19,({c,g,random,inCell,back})=>{
  const glass=()=>{back('#12141f');for(let i=0;i<70;i++){c.fillStyle=`rgba(${random()>.5?'120,150,210':'150,110,200'},${.03+.1*random()})`;c.beginPath();const x=random()*256,y=random()*256;c.moveTo(x,y);c.lineTo(x+70*random(),y+120*random()-60);c.lineTo(x+90*random()-45,y+110*random());c.fill();}};
  inCell(0,0,glass);
  inCell(1,0,()=>{glass();g.lineCap=c.lineCap='round';for(const [ctx,color,w] of [[g,'rgba(60,190,255,.30)',14],[g,'#9fe8ff',5],[c,'#bff2ff',5]]){const same=seeded(4);ctx.strokeStyle=color;ctx.lineWidth=w;for(let y=30;y<256;y+=48)glyph(ctx,same,128,y,15);ctx.beginPath();ctx.moveTo(40,0);ctx.lineTo(40,256);ctx.moveTo(216,0);ctx.lineTo(216,256);ctx.stroke();}});
  inCell(2,0,()=>{glass();c.fillStyle='rgba(190,210,255,.16)';c.fillRect(0,0,256,14);c.fillRect(0,242,256,14);});
  inCell(3,0,()=>{back('#a7d8f0');g.fillStyle='#4fc4f0';g.fillRect(0,0,256,256);});
  inCell(0,1,()=>{back('#1c2030');for(let i=0;i<9;i++){c.strokeStyle='rgba(150,175,220,.28)';c.lineWidth=2;c.strokeRect(i*14,i*14,256-i*28,256-i*28);}});
  inCell(1,1,()=>{back('#d8f6ff');g.fillStyle='#8fe2ff';g.fillRect(0,0,256,256);});inCell(2,1,()=>{back('#dcc4ff');g.fillStyle='#a06cff';g.fillRect(0,0,256,256);});inCell(3,1,()=>back('#0a0b12'));
})});
// A long shard with a point at each end.
const shard=(M,skin,r,h,seg=5)=>M.drum([[.01,0],[r,h*.32],[r*.8,h*.6],[.01,h]],skin,{seg,wrap:3});
function always(M,C){
  const random=seeded(23);
  M.stand(pad.x,pad.z,0,()=>{
    const r=pad.radius,h=pad.deck+1;M.drum([[r+9,0],[r+8,2],[r+4,2.02],[r+3,4.4],[r+.6,4.42],[r,h-.4],[.01,h-.4]],C.deck,{seg:12,wrap:6});
    for(const [a,b] of [[r-2,r-3.2],[r*.62,r*.6],[9,8]])M.drum([[a,h-.34],[b,h-.33]],C.glow,{seg:36,wrap:1});
    for(let i=0;i<12;i++){const a=i*Math.PI/6;M.move((r+6)*Math.sin(a),2,(r+6)*Math.cos(a),()=>M.block(1.2,1.2,0,3.2,{wall:C.glow,roof:C.glow,lean:.2}),a);}
  });
  for(const s of stones)M.stand(s.x,s.z,s.turn,()=>{
    const {width:w,height:h}=s;
    // Leaning blades, sharp on the inner side, with writing up the face.
    const face=[[-w/2,0,3],[w/2,0,3],[w*.32,h*.94,-3.4],[-w*.12,h,-4]],rear=[[-w/2,0,-3],[w/2,0,-3],[w*.32,h*.94,-6],[-w*.12,h,-6]];
    M.quad(face,[0,.1,1],C.rune);M.quad(rear,[0,0,-1],C.glass);M.quad([face[1],rear[1],rear[2],face[2]],[1,0,0],C.slab);M.quad([face[0],rear[0],rear[3],face[3]],[-1,0,0],C.slab);M.quad([face[3],face[2],rear[2],rear[3]],[0,1,0],C.edge);
  });
  M.stand(tower.x,tower.z,0,()=>{
    const {radius:r,height:h}=tower,n=11;M.drum([[r+16,0],[r+14,2.4],[r+8,2.42],[r+7,4.6],[.01,4.62]],C.deck,{seg:9,wrap:6});
    M.drum([[3.4,4],[3.4,h-6]],C.violet,{seg:10,wrap:2});
    for(let i=0;i<n;i++){const y=6+i*(h-18)/n,k=1-.62*(i/n)**1.2,t=(h-18)/n*.68;M.move(0,y,0,()=>{M.block(r*1.7*k,r*1.15*k,0,t,{wall:i%3===1?C.rune:C.slab,roof:C.glass,lean:.97});M.flat(r*1.74*k,r*1.19*k,-.05,C.edge);},i*.24);}
    M.move(0,h-13,0,()=>shard(M,C.glass,4.6,13,4),.5);for(const s of [-1,1])M.move(s*7,h-17,0,()=>shard(M,C.glow,1.1,11,4),s*.4);
  });
  // Shards hanging in a rising spiral round the tower.
  for(let i=0;i<22;i++){const a=i*.62,r=tower.radius+18+9*Math.sin(i*1.7),y=12+i*2.1,s=3+4.4*random();M.stand(tower.x+r*Math.sin(a),tower.z+r*Math.cos(a),a,()=>{M.move(0,y,0,()=>shard(M,i%4?C.glass:C.violet,s*.3,s*2.1),random()*3);});}
  // A way of low stones from the pad to the tower, and lone ones out on the ice.
  for(let i=0;i<9;i++)for(const s of [-1,1])M.stand(pad.x+s*(9-i*.3),pad.z-pad.radius-12-i*9.5,0,()=>{M.block(2,2,0,2.4+i*.5,{wall:C.glass,roof:C.edge,lean:.7});});
  for(let i=0;i<26;i++){const a=random()*6.283,r=165+95*random(),h=3+11*random();M.stand(r*Math.sin(a),r*Math.cos(a),random()*3,()=>M.drum([[h*.24,0],[h*.2,h*.6],[.01,h]],C.glass,{seg:5,wrap:3}));}
}
const figure=(c,draw)=>{// the lines of the figure, for the ice and for its light
  const {x,z}=pad,ring=(r,w)=>draw(()=>{c.beginPath();c.arc(x,z,r,0,7);},w);
  ring(62,2.4);ring(66,1);ring(112,3);ring(118,1);ring(150,1.6);
  for(let i=0;i<9;i++){const a=i*2*Math.PI/9,b=a+4*2*Math.PI/9;draw(()=>{c.beginPath();c.moveTo(x+112*Math.sin(a),z+112*Math.cos(a));c.lineTo(x+112*Math.sin(b),z+112*Math.cos(b));},1.5);}
  const same=seeded(31);for(let i=0;i<27;i++){const a=i*2*Math.PI/27;draw(()=>{c.beginPath();const gx=x+134*Math.sin(a),gz=z+134*Math.cos(a);c.arc(gx,gz,5,same()*6,same()*3+7);for(let k=0;k<2;k++){const p=same()*6.28,q=same()*6.28;c.moveTo(gx+5*Math.cos(p),gz+5*Math.sin(p));c.lineTo(gx+7*Math.cos(q),gz+7*Math.sin(q));}},1.2);}
  draw(()=>{c.beginPath();c.arc(tower.x,tower.z,tower.radius+22,0,7);},2);draw(()=>{c.beginPath();c.arc(tower.x,tower.z,tower.radius+27,0,7);},1);
};
function paintGround(c){
  const random=seeded(3);for(let i=0;i<900;i++){const a=random()*6.283,r=190*Math.sqrt(random());c.fillStyle=`rgba(36,48,78,${.03+.05*random()})`;c.beginPath();c.ellipse(pad.x+r*Math.sin(a),pad.z+r*Math.cos(a),6+22*random(),4+14*random(),random()*3,0,7);c.fill();}
  c.fillStyle='rgba(12,16,34,.55)';c.beginPath();c.arc(pad.x,pad.z,62,0,7);c.fill();c.beginPath();c.arc(tower.x,tower.z,tower.radius+22,0,7);c.fill();
  figure(c,(path,w)=>{path();c.strokeStyle='rgba(14,24,56,.55)';c.lineWidth=w+3.4;c.stroke();});
}
export const refugeStyle={name:'Veiled Refuge',area,districts:[{id:'all',x:0,z:0,radius:100}],houses:()=>[],haze:0,fade:[200,300],shade:'#d6daea',fill:'#262a3c',colors:{street:'#000',dust:'0,0,0',lamp:'120,214,255'},sheet,house(){},landmarks(){},always,paintGround,paintRoads(){},
  paintLamps(g,glow){
    figure(g,(path,w)=>{path();g.strokeStyle='rgba(40,150,255,.28)';g.lineWidth=w+6;g.stroke();path();g.strokeStyle='#8fe0ff';g.lineWidth=w*.8;g.stroke();});
    for(const s of stones)spot(g,glow,s.x,s.z,20,.5);spot(g,glow,tower.x,tower.z,62,.6);
  }};

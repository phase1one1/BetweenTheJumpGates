import {seeded} from './body-strike-layout.js';
import {layoutHouses,roadDistance} from './site-houses.mjs';
import {kept} from './steps.mjs';
import {cellAt as cell,cellSheet,line,spot} from './site-kit.js';
import {crystalCityLayout} from '../../packages/sim/site-layouts.mjs';
import {fin,folds,hallBlock,mesa,temple,terrace,tower} from './minbar-shapes.js';
import {siteDistricts} from '../../packages/sim/ground-districts.mjs';

// Yedor on Minbar: towers of blue and silver crystal on folded slabs, sandstone terraces between them, a river in a rock bed and water falling
// from the cliffs, flagstone streets with bright blue edges. Drawn by city-site.js; layout and collision: packages/sim/site-layouts.mjs.
const L=crystalCityLayout,{pad,healing,river}=L,area={x:0,z:0,span:1500},districts=siteDistricts('minbar-surface');
const roads=[[6,[[12,62],[12,190],[30,330],[60,520]]],[6,[[12,-56],[12,-150]]],[5,[[-46,-10],[-130,-90],[-215,-150]]],[5,[[70,0],[170,-20],[300,30],[470,20]]],[5,[[-44,36],[-150,110],[-300,140],[-480,120]]],[4.4,[[12,190],[-150,110]]],[4.4,[[12,190],[190,190],[170,-20]]],[4.4,[[170,-20],[130,-200],[44,-250]]],[4.4,[[-215,-150],[-90,-300],[12,-290]]]];
const curve=river.points;
// Rock that stands over the river, with the water coming down; a spire at its middle stands on top.
const cliffs=[{x:-262,z:92,radius:25,height:20,falls:[{turn:2.75,width:15},{turn:1.7,width:9}]},{x:112,z:28,radius:20,height:15,falls:[{turn:.15,width:14}]},{x:-20,z:206,radius:19,height:14,falls:[{turn:2.9,width:12}]}];
const riverAt=(x,z)=>roadDistance([[river.half,curve]],x,z);
const rects=L.halls.map(h=>[h.x,h.z,h.width+18,h.depth+18]),circles=[[pad.x,pad.z,66],...L.spires.map(s=>[s.x,s.z,s.radius*1.5+8]),...cliffs.map(m=>[m.x,m.z,m.radius*1.4+4])];
const taken=(x,z,half)=>circles.some(([cx,cz,r])=>Math.hypot(x-cx,z-cz)<r+half)||rects.some(([rx,rz,w,d])=>Math.abs(x-rx)<w/2+half&&Math.abs(z-rz)<d/2+half)||roadDistance(roads,x,z)<half*.8+1||riverAt(x,z)<half+7;
const near=({x,z})=>districts.reduce((best,row)=>Math.hypot(x-row.x,z-row.z)<Math.hypot(x-best.x,z-best.z)?row:best).id;
const density=(x,z)=>{const r=Math.hypot(x,z);return r>560?0:r<400?.92:.92*(1-(r-400)/160);};
const tall={lot:[19,31],deep:[18,27],tall:[16,50],block:84,gap:7,fill:.9,kinds:{tower:.58,folded:.22,terrace:.12,hall:.08}},low={lot:[15,26],deep:[14,21],tall:[9,26],block:70,gap:5,fill:.9,kinds:{hall:.22,terrace:.24,folded:.3,tower:.24}};
const bank=[];{let left=6;for(let i=1;i<curve.length;i++)for(let k=0;k<12;k++){const at=t=>{const a=curve[Math.max(0,i-2)],b=curve[i-1],c=curve[i],d=curve[Math.min(curve.length-1,i+1)];const m=(p,q)=>[(p[0]+q[0])/2,(p[1]+q[1])/2],from=i===1?b:m(b,c),mid=c,to=i>=curve.length-2?curve.at(-1):m(c,d);return [0,1].map(n=>(1-t)*(1-t)*from[n]+2*t*(1-t)*mid[n]+t*t*to[n]);};if(i>curve.length-2)break;const [a,b]=[at(k/12),at((k+1)/12)],l=Math.hypot(b[0]-a[0],b[1]-a[1]);for(;left<l;left+=15){const x=a[0]+(b[0]-a[0])*left/l,z=a[1]+(b[1]-a[1])*left/l,nx=-(b[1]-a[1])/l,nz=(b[0]-a[0])/l;if(Math.hypot(x,z)<540)for(const s of [-1,1]){const p=[x+nx*s*(river.half+4),z+nz*s*(river.half+4)];if(L.bridges.every(q=>Math.hypot(q.x-p[0],q.z-p[1])>30)&&roadDistance(roads,...p)>7)bank.push([...p,Math.atan2(b[0]-a[0],b[1]-a[1])]);}}left-=l;}}
const houses=kept(()=>layoutHouses.steps({seed:2261,density,taken,reach:570,street:10,quarters:[
  {x:-240,z:-190,turn:.5,district:'temple',...tall},{x:-120,z:-380,turn:.2,district:'temple',...tall},{x:40,z:-250,turn:0,district:'healing',...tall},{x:210,z:-260,turn:-.4,district:'healing',...tall},
  {x:270,z:60,turn:.2,district:'workers',...low},{x:400,z:-60,turn:-.2,district:'workers',...low},{x:210,z:290,turn:-.5,district:'workers',...low},{x:-250,z:120,turn:-.2,district:'river',...low},{x:-90,z:290,turn:.3,district:'river',...tall},{x:-400,z:10,turn:.4,district:'river',...tall}]}));

// Two cells hold two things each, side by side.
const part=([u0,v0,u1,v1],a,b)=>[u0+(u1-u0)*a,v0,u0+(u1-u0)*b,v1];
const cells={crystals:[cell(0,0),cell(1,0),cell(2,0)],dead:cell(3,0),stone:cell(0,1),stoneDead:cell(1,1),roof:cell(2,1),mended:cell(3,1),rubble:cell(0,2),inside:part(cell(1,2),.03,.45),bronze:part(cell(2,2),.03,.45),glass:cell(3,2),rock:cell(0,3),water:cell(1,3),garden:cell(2,3),paving:cell(3,3),falls:part(cell(1,2),.5,.97),wood:part(cell(2,2),.5,.97)};
const sheet=scene=>({cells,...cellSheet(scene,'Minbar city',57,({c,g,random,inCell,back})=>{
  // Crystal cut in large smooth faces: pale at the head, deep at the foot, with long cuts down it and a few lit slits.
  const crystal=(deep,mid,pale,slits)=>()=>{const f=c.createLinearGradient(0,0,0,256);f.addColorStop(0,pale);f.addColorStop(.38,mid);f.addColorStop(1,deep);c.fillStyle=f;c.fillRect(0,0,256,256);
    for(let i=0;i<26;i++){const x=random()*256,w=4+26*random(),y=random()*200;c.fillStyle=random()>.45?`rgba(236,244,255,${.04+.12*random()})`:`rgba(20,26,62,${.04+.13*random()})`;c.beginPath();c.moveTo(x,y);c.lineTo(x+w,y+20*random());c.lineTo(x+w*.7,y+90+160*random());c.lineTo(x,y+70+90*random());c.fill();}
    for(let i=0;i<4;i++){c.fillStyle='rgba(255,255,255,.4)';c.fillRect(i*64,0,1.5,256);}
    for(let i=0;i<slits;i++){const x=8+random()*236,y=70+random()*150,h=8+26*random();c.fillStyle='#d8f4ff';c.fillRect(x,y,2.4,h);g.fillStyle=i%3?'#8fd8f0':'#f0cf96';g.fillRect(x,y,2.4,h);}};
  inCell(0,0,crystal('#2f5596','#6296d6','#c4defa',15));inCell(1,0,crystal('#46466a','#8286ab','#cdcde2',13));inCell(2,0,crystal('#6e7c9c','#b4c1d6','#f6f8fd',13));
  inCell(3,0,()=>{crystal('#191d2b','#373e52','#6c7486',0)();for(let i=0;i<12;i++){c.strokeStyle='rgba(6,6,14,.6)';c.lineWidth=1.5+2*random();c.beginPath();let x=random()*256,y=random()*256;c.moveTo(x,y);for(let k=0;k<4;k++)c.lineTo(x+=(random()-.5)*70,y+=(random()-.5)*70);c.stroke();}});
  // Smooth sandstone in broad bands, with narrow pointed windows.
  const banded=(base,lit)=>()=>{back(base);for(let y=0;y<256;y+=64){c.fillStyle='rgba(255,240,214,.16)';c.fillRect(0,y,256,16);c.fillStyle='rgba(60,42,34,.3)';c.fillRect(0,y+58,256,6);}
    for(let i=0;i<200;i++){c.fillStyle=random()>.5?'rgba(255,244,224,.07)':'rgba(70,50,40,.07)';c.fillRect(random()*256,random()*256,34*random(),5);}
    for(let i=0;i<6;i++){const x=21+i*42.6,shape=ctx=>{ctx.beginPath();ctx.moveTo(x-6,196);ctx.lineTo(x-7,104);ctx.lineTo(x,74);ctx.lineTo(x+7,104);ctx.lineTo(x+6,196);ctx.fill();};c.fillStyle=lit?'#cfeaf2':'#14151f';shape(c);if(lit&&random()>.2){g.fillStyle=i%3?'#6fb4c8':'#c89a5c';shape(g);}}};
  inCell(0,1,banded('#b7a28c',true));inCell(1,1,banded('#5f564f',false));
  // Tiled roofs, with a carpet of turquoise and violet in the tiles.
  const tiled=(base,seam)=>()=>{back(base);c.strokeStyle=seam;c.lineWidth=2.5;for(let i=0;i<=256;i+=16){c.beginPath();c.moveTo(i,0);c.lineTo(i,256);c.stroke();}c.fillStyle='rgba(60,44,40,.22)';for(let y=0;y<256;y+=32)c.fillRect(0,y,256,3);
    for(const [x,y,w,h,color] of [[40,46,80,18,'#6fb8b4'],[64,58,66,16,'#77609c'],[140,170,78,18,'#6fb8b4'],[128,186,60,15,'#77609c']]){c.fillStyle=color;c.beginPath();c.moveTo(x,y+h/2);c.lineTo(x+w/2,y);c.lineTo(x+w,y+h/2);c.lineTo(x+w/2,y+h);c.fill();}c.strokeStyle='rgba(240,226,200,.75)';c.lineWidth=8;c.strokeRect(4,4,248,248);};
  inCell(2,1,tiled('#a08c72','rgba(214,178,104,.55)'));inCell(3,1,tiled('#d9cbb4','rgba(240,214,150,.7)'));
  inCell(0,2,()=>{back('#59607a');for(let i=0;i<420;i++){const s=5+17*random();c.fillStyle=['#7f8ba8','#565c74','#a8b2c8','#6d6258'][i%4];c.save();c.translate(random()*256,random()*256);c.rotate(random()*3);c.beginPath();c.moveTo(-s/2,s/3);c.lineTo(0,-s/2);c.lineTo(s/2,s/3);c.fill();c.restore();}});
  inCell(1,2,()=>{back('#1c1e2e');const f=c.createLinearGradient(0,0,0,256);f.addColorStop(0,'#7fa6ba');f.addColorStop(.35,'#a9c4d2');f.addColorStop(1,'#dcebf2');c.fillStyle=f;c.fillRect(126,0,130,256);for(let i=0;i<90;i++){c.fillStyle=random()>.4?'rgba(255,255,255,.4)':'rgba(70,112,138,.4)';c.fillRect(126+random()*130,random()*256,1+3*random(),40+130*random());}});
  inCell(2,2,()=>{back('#66705f');for(let i=0;i<16;i++){c.fillStyle=i%2?'rgba(30,34,32,.3)':'rgba(170,186,160,.16)';c.fillRect(i*8,0,3,256);}for(let i=0;i<128;i+=8){c.fillStyle=['#6b4c36','#7d5b41','#5a3f2d','#84624a'][(i/8*7)%4];c.fillRect(126+i,0,8,256);c.fillStyle='rgba(20,10,6,.4)';c.fillRect(126+i,0,1.5,256);}});
  // Coloured glass: long diamonds one inside the other.
  inCell(3,2,()=>{for(const [ctx,k] of [[c,1],[g,.8]]){ctx.globalAlpha=1;ctx.fillStyle='#2a1c30';ctx.fillRect(0,0,256,256);const colors=['#6fd8d2','#d86aa8','#f2f2fa','#7c6ce0','#f0b264','#58b0e8'];ctx.globalAlpha=k;
    const gem=(y,w,h,color)=>{ctx.fillStyle=color;ctx.beginPath();ctx.moveTo(128,y-h);ctx.lineTo(128+w,y);ctx.lineTo(128,y+h);ctx.lineTo(128-w,y);ctx.fill();ctx.strokeStyle='#1a1018';ctx.lineWidth=3;ctx.stroke();};
    for(let i=0;i<8;i++){ctx.fillStyle=colors[(i*5+1)%6];ctx.fillRect((i%2)*128,(i>>1)*64,128,64);}for(let i=0;i<4;i++)gem(20+i*72,150-i*6,104,colors[(i+3)%6]);for(let i=0;i<4;i++)gem(26+i*70,84,72,colors[(i*2)%6]);for(let i=0;i<4;i++)gem(30+i*68,44,46,colors[(i*2+1)%6]);for(let i=0;i<4;i++)gem(32+i*66,18,24,'#f6f4ff');
    ctx.globalAlpha=1;ctx.strokeStyle='#1a1018';ctx.lineWidth=4;ctx.strokeRect(2,2,252,252);}});
  inCell(0,3,()=>{back('#6f5f55');for(let i=0;i<170;i++){c.fillStyle=['rgba(44,34,32,.4)','rgba(160,138,120,.3)','rgba(92,76,70,.4)','rgba(120,112,120,.25)'][i%4];c.beginPath();const x=random()*256,y=random()*256,w=4+18*random(),h=20+80*random();c.moveTo(x,y);c.lineTo(x+w,y+h*.2);c.lineTo(x+w*.7,y+h);c.lineTo(x-w*.3,y+h*.8);c.fill();}});
inCell(1,3,()=>{back('#2f7f95');for(let i=0;i<60;i++){c.fillStyle='rgba(190,236,244,.18)';c.fillRect(random()*256,random()*256,40*random(),2);}g.fillStyle='#0a2a34';g.fillRect(0,0,256,256);});
  inCell(2,3,()=>{back('#4c7550');for(let i=0;i<200;i++){c.fillStyle=['#5f8a5c','#3f6644','#8a78a8','#7a9c62'][i%4];c.beginPath();c.arc(random()*256,random()*256,3+9*random(),0,7);c.fill();}});
  // Flagstones, every one cut differently.
  inCell(3,3,()=>{back('#8d857c');flags(c,random,[0,0,256,256],26);});
})});

const styles=['chisel','chisel','crown','chisel','crown','blade'];
function stump(M,C,r,h,random){tower(M,C.dead,r,h,random,{cut:.24+.34*random(),inside:C.inside});folds(M,C.dead,r*1.9,h*.18,random,3);M.heap(r*2.8,r*2.4,h*.1+1,random,C.rubble);}
function house(M,h,broken,mended,C){
  const {width:w,depth:d,height:t,kind,tone}=h,random=seeded(Math.floor((h.x*31+h.z*17)*10)>>>0||1),skin=mended?C.crystals[2]:C.crystals[tone<.5?0:tone<.72?1:2],r=Math.min(w,d)/2,opt={fresh:mended};
  M.stand(h.x,h.z,h.turn+(kind==='hall'?0:tone*2),()=>{
    if(broken>.24){if(kind==='hall'||kind==='terrace')broken<.65?M.ruin(w,d,0,t*.6,random,{wall:C.stoneDead,inside:C.inside,rubble:C.rubble,keep:.6}):M.heap(w,d,2.4,random,C.rubble);else stump(M,C,r*.8,t,random);return;}
    if(kind==='tower'){folds(M,tone*31%1<.6?C.crystals[2]:skin,r*1.75,Math.min(17,t*.3+5),random,5);tower(M,skin,r*(.36+.16*(tone*13%1)),t*1.2+8,random,{style:styles[Math.floor(tone*97)%6]});if(tone>.66)M.move(r*.6,0,-r*.4,()=>tower(M,C.crystals[0],r*.3,t*.7+3,random));}
    else if(kind==='folded'){folds(M,tone*31%1<.55?C.crystals[2]:skin,r*1.6,t*.32+5,random,5);if(tone*17%1<.4)tower(M,C.crystals[(tone*50|0)%3],r*.26,t*.8+8,random,{style:'crown'});}
    else if(kind==='terrace')terrace(M,C,r,t*.7+2,random);
    else hallBlock(M,C,w,d,t*.6+2,random,opt);
  });
}
// The same house from orbit: a foot and a column, or a drum, or a box.
function distant(M,h,broken,mended,C){
  const {width:w,depth:d,height:t,kind,tone}=h,down=broken>.24,r=Math.min(w,d)/2,skin=down?C.dead:mended?C.crystals[2]:C.crystals[tone<.5?0:tone<.72?1:2],foot=down?C.dead:tone*31%1<.6?C.crystals[2]:skin;
  M.stand(h.x,h.z,h.turn+(kind==='hall'?0:tone*2),()=>{
    if(kind==='tower'||kind==='folded'){const high=kind==='tower'?t*1.2+8:t*.5+5;M.drum([[r*1.5,0],[r*.4,t*.2]],foot,{seg:4});M.drum([[r*.4,t*.2],[r*.42,down?high*.4:high*.95],[.01,down?high*.4+.1:high]],skin,{seg:4});}
    else if(kind==='terrace')M.drum([[r,0],[r*.85,down?1.5:Math.min(t*.7+2,r*.95)*.8],[.01,down?1.6:Math.min(t*.7+2,r*.95)*.9]],down?C.stoneDead:C.stone,{seg:6});
    else M.block(w,d,0,down?2:t*.5+2,{wall:down?C.stoneDead:C.stone,roof:down?C.rubble:C.roof});
  });
}
function landmarks(M,id,shape,C){
  const random=seeded(id.length*977+id.charCodeAt(0)),dead=shape==='ruined',fresh=shape==='repaired',roof=fresh?C.mended:C.roof;
  for(const m of cliffs)if(near(m)===id)M.stand(m.x,m.z,0,()=>{mesa(M,C,m.radius,m.height,Math.round(m.x+m.z*3)>>>0,m.falls);if(!L.spires.some(s=>s.x===m.x&&s.z===m.z))M.move(0,m.height,0,()=>{terrace(M,C,m.radius*.6,9,random,{dead});M.move(0,8,0,()=>tower(M,dead?C.dead:C.crystals[0],5,24,random,dead?{cut:.4,inside:C.inside}:{}));});});
  L.spires.forEach((s,i)=>{if(s.district!==id)return;const cliff=cliffs.find(m=>m.x===s.x&&m.z===s.z),foot=cliff?.height??0,h=s.height-foot,skin=dead?C.dead:fresh&&i%2?C.crystals[2]:C.crystals[[0,1,2][s.hue]];M.stand(s.x,s.z,i?0:Math.atan2(pad.x-s.x,pad.z-s.z),()=>M.move(0,foot,0,()=>{
    if(dead&&i%3!==1){stump(M,C,s.radius,h*.9,random);return;}
    if(i===0){temple(M,C,s.radius,h,random,{skin:C.crystals[0],fresh});return;}
    folds(M,dead?skin:C.crystals[2],s.radius*2.2,h*.27,random,6);tower(M,skin,s.radius*.78,h,random,{style:i%4===3?'crown':'chisel',seg:7});if(i%2&&!dead)M.move(s.radius*.7,0,-s.radius*.4,()=>tower(M,C.crystals[2],s.radius*.36,h*.62,random,{style:'crown'}));
  }));});
  for(const h of L.halls)if(h.district===id)M.stand(h.x,h.z,0,()=>{
    const {width:w,depth:d,height:t}=h;if(dead&&h!==healing){M.ruin(w,d,0,t,random,{wall:C.stoneDead,inside:C.inside,rubble:C.rubble,keep:.55,cut:7});return;}
    const wall=dead&&h!==healing?C.stoneDead:C.stone;M.block(w+8,d+8,0,2.4,{wall:C.stoneDead,roof:C.paving});M.block(w,d,2.4,t,{wall,roof:dead?C.paving:roof,lean:.97,bay:16,floor:14});
    const skin=dead?C.dead:fresh?C.crystals[2]:C.crystals[0];
    for(const sx of [-1,1])for(const sz of [-1,1])fin(M,skin,sx*(w/2+5),sz*(d/2+4),t*.75,random);
    if(h===healing){// Its broad flat roof is where people gather when they cannot use the stairs.
      M.paint(1,.95,.8);M.drum([[11,t+.1],[9.6,t+.12]],C.stone,{seg:24});M.paint(1);
      if(dead)M.move(w*.28,t-.5,-d*.1,()=>M.heap(w*.3,d*.5,2.6,random,C.rubble));return;}
    // Three spires over a terrace, the middle one tallest, as on the government palace.
    for(let i=-1;i<=1;i++)M.move(i*w*.28,t,0,()=>{folds(M,skin,d*.3,7,random,3);tower(M,skin,d*.19,i?t*1.5:t*2.3,random,{style:i?'chisel':'crown'});});
  });
  if(id==='river'&&!dead)for(const b of L.bridges)M.stand(b.x,b.z,b.turn,()=>{const n=8,l=b.length;for(let i=0;i<n;i++){const z0=l/2-i*l/n,z1=z0-l/n,y=z=>1.6+4.6*Math.cos(z/l*Math.PI);M.quad([[-4,y(z0),z0],[4,y(z0),z0],[4,y(z1),z1],[-4,y(z1),z1]],[0,1,0],C.paving);for(const s of [-1,1])M.side([[s*4,y(z0)-1.4,z0],[s*4,y(z1)-1.4,z1],[s*4,y(z1)+1.4,z1],[s*4,y(z0)+1.4,z0]],[s,0,0],C.stone);}for(const s of [-1,1])for(const e of [-1,1])fin(M,C.crystals[0],s*5,e*l*.5,9,random);});
  // Broken rock along both banks of the river.
  bank.forEach(([x,z,turn],i)=>{if(near({x,z})===id)M.stand(x,z,turn,()=>M.heap(11,17,1.6+3.6*random(),random,C.rock,.95));});
}
function always(M,C){
  const random=seeded(5);
  M.stand(pad.x,pad.z,0,()=>{
    const r=pad.radius,h=pad.deck+1;M.drum([[r+8,0],[r+7,2.4],[r+3,2.42],[r+1.4,h-.6],[r,h-.4],[.01,h-.4]],C.paving,{seg:18,wrap:9});
    M.drum([[r-3,h-.34],[r-4.4,h-.33]],C.glass,{seg:36,wrap:1});M.drum([[9,h-.33],[7.6,h-.32]],C.glass,{seg:24,wrap:1});
    for(let i=0;i<9;i++){const a=(i+.5)*2*Math.PI/9;fin(M,C.crystals[i%3?0:2],(r+4.6)*Math.sin(a),(r+4.6)*Math.cos(a),i%3?8:13,random);}
  });
}
function flags(c,random,[x0,z0,w,d],step){// stones of every shape, their joints dark
  const n=Math.ceil(w/step),m=Math.ceil(d/step),at=[];for(let j=0;j<=m;j++){at.push([]);for(let i=0;i<=n;i++)at[j].push([x0+i*step+(i%n?(random()-.5)*step*.8:0),z0+j*step+(j%m?(random()-.5)*step*.8:0)]);}
  c.lineWidth=step*.05;c.strokeStyle='rgba(40,34,34,.7)';for(let j=0;j<m;j++)for(let i=0;i<n;i++){const q=[at[j][i],at[j][i+1],at[j+1][i+1],at[j+1][i]];if(random()<.3)q.splice(Math.floor(random()*4),1);c.fillStyle=random()>.5?`rgba(255,246,232,${.16*random()})`:`rgba(40,34,44,${.2*random()})`;c.beginPath();q.forEach((p,k)=>k?c.lineTo(...p):c.moveTo(...p));c.closePath();c.fill();c.stroke();}
}
function paintGround(c){
  const random=seeded(12);c.fillStyle='#8a8288';c.fillRect(-800,-800,1600,1600);for(let i=0;i<2600;i++){c.fillStyle=['rgba(190,184,190,.12)','rgba(74,62,62,.12)','rgba(84,112,78,.13)','rgba(120,104,96,.14)'][i%4];const s=5+30*random();c.beginPath();c.ellipse((random()-.5)*1500,(random()-.5)*1500,s,s*.45,random()*3,0,7);c.fill();}
  for(let i=0;i<44;i++){const a=random()*6.28,q=70+430*Math.sqrt(random()),x=q*Math.cos(a),z=q*Math.sin(a),s=9+20*random();c.fillStyle='rgba(72,104,66,.62)';c.beginPath();c.ellipse(x,z,s,s*.6,random()*3,0,7);c.fill();for(let k=0;k<26;k++){c.fillStyle=['rgba(44,74,44,.75)','rgba(98,132,78,.7)','rgba(122,100,150,.6)'][k%3];c.beginPath();c.arc(x+(random()-.5)*s*1.7,z+(random()-.5)*s*1.1,1+2.2*random(),0,7);c.fill();}}
}
const smooth=(c,points)=>{c.beginPath();c.moveTo(...points[0]);for(let i=1;i<points.length-1;i++)c.quadraticCurveTo(...points[i],(points[i][0]+points[i+1][0])/2,(points[i][1]+points[i+1][1])/2);c.lineTo(...points.at(-1));c.stroke();};
function paintRoads(c){
  c.save();c.globalAlpha=.62;c.beginPath();c.arc(0,0,520,0,7);c.clip();flags(c,seeded(77),[-530,-530,1060,1060],30);c.restore();
  for(const [w,color] of [[26,'rgba(74,62,58,.55)'],[15,'#54463f'],[5,'#2f4a52'],[0,'#2f7486']]){c.strokeStyle=color;c.lineWidth=river.half*2+w;smooth(c,curve);}c.strokeStyle='rgba(190,236,244,.28)';c.lineWidth=2;for(const o of [-7,4,10]){c.save();c.translate(o,o*.6);smooth(c,curve);c.restore();}
  for(const [half,points] of roads){c.strokeStyle='#4a4446';c.lineWidth=half*2+3;line(c,points);c.strokeStyle='#8fe4f4';c.lineWidth=half*2+1.4;line(c,points);c.strokeStyle='#96908a';c.lineWidth=half*2-1.2;line(c,points);}
  for(const [q,color] of [[62,'#4a4446'],[60.6,'#8fe4f4'],[58.6,'#8d857c']]){c.fillStyle=color;c.beginPath();c.arc(pad.x,pad.z,q,0,7);c.fill();}
  c.save();c.beginPath();c.arc(pad.x,pad.z,58.6,0,7);c.clip();flags(c,seeded(31),[pad.x-60,pad.z-60,120,120],12);c.restore();
  for(const [x,z,w,d] of rects){c.fillStyle='#8d857c';c.fillRect(x-w/2-4,z-d/2-4,w+8,d+8);flags(c,seeded(Math.round(x*x+z)),[x-w/2-4,z-d/2-4,w+8,d+8],11);}
}
export const minbarStyle={name:'Yedor',area,districts,houses,haze:.12,fade:[520,735],shadow:'rgba(34,28,44,.3)',shade:'#ece8ea',fill:'#4a4c5c',colors:{street:'#8f8983',dust:'142,134,138',lamp:'150,226,246'},sheet,house,distant,landmarks,always,paintGround,paintRoads,
  paintLamps(g,glow,lit){
    for(const [half,points] of roads)for(let i=1;i<points.length;i++){const [a,b]=[points[i-1],points[i]],l=Math.hypot(b[0]-a[0],b[1]-a[1]),nx=-(b[1]-a[1])/l*half,nz=(b[0]-a[0])/l*half;for(let t=0;t<l;t+=8){const p=q=>[a[0]+(b[0]-a[0])*q/l,a[1]+(b[1]-a[1])*q/l],[x,z]=p(t),[u,v]=p(Math.min(l,t+7));if(!lit(near({x,z})))continue;g.strokeStyle='rgba(70,196,222,.85)';g.lineWidth=1.3;for(const s of [-1,1])line(g,[[x+nx*s,z+nz*s],[u+nx*s,v+nz*s]]);}}
    g.strokeStyle='rgba(70,196,222,.85)';g.lineWidth=1.6;g.beginPath();g.arc(pad.x,pad.z,59.6,0,7);g.stroke();
    for(const [half,points] of roads)for(let i=1;i<points.length;i++){const [a,b]=[points[i-1],points[i]],l=Math.hypot(b[0]-a[0],b[1]-a[1]);for(let t=9;t<l;t+=18){const x=a[0]+(b[0]-a[0])*t/l,z=a[1]+(b[1]-a[1])*t/l,here=near({x,z});if(lit(here))for(const s of [-1,1])spot(g,glow,x-(b[1]-a[1])/l*s*half,z+(b[0]-a[0])/l*s*half,3.8,.65);}}for(let i=0;i<9;i++){const a=(i+.5)*2*Math.PI/9;spot(g,glow,pad.x+42*Math.sin(a),pad.z+42*Math.cos(a),12,.5);}}};

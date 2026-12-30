import {seeded} from './body-strike-layout.js';
import {layoutHouses,roadDistance} from './site-houses.mjs';
import {kept} from './steps.mjs';
import {cellAt as cell,cellSheet,line,spot} from './site-kit.js';
import {oldCityLayout} from '../../packages/sim/site-layouts.mjs';
import {siteDistricts} from '../../packages/sim/ground-districts.mjs';

// The old city on Narn: heavy red stone that leans in as it rises, stepped roofs, horned towers, inside a round wall. The council's stepped hall
// stands behind the pad, the market square before it, the water works to the west, the temple of G'Quan beyond them, the lower town to the east.
// Drawn by city-site.js; layout and collision: packages/sim/site-layouts.mjs.
const L=oldCityLayout,{pad,council,temple,wall,square,kitchen,arcade,aqueduct}=L,area={x:0,z:0,span:1500},districts=siteDistricts('narn-surface');
const mid=pad.x,ringRoad=wall.radius-34,round=(r,n=40)=>Array.from({length:n+1},(_,i)=>[r*Math.sin(i/n*2*Math.PI),r*Math.cos(i/n*2*Math.PI)]);
const roads=[
  [7,[[mid,66],[mid,140]]],[7,[[mid,300],[mid,470],[mid+30,640]]],[6,[[mid,-60],[mid,-158]]],[5,[[mid,-275],[mid,-470],[-30,-640]]],
  [6,[[-50,10],[-150,24],[-262,50],[-470,20],[-650,40]]],[6,[[74,10],[180,40],[320,30],[470,10],[650,-30]]],
  [5,[[-50,-30],[-150,-130],[-222,-215]]],[5,[[70,50],[170,140],[300,215],[330,300]]],[4.5,round(ringRoad)],[4.5,[[-262,110],[-170,215],[-45,250]]],[4.5,[[180,40],[170,-120],[80,-222]]],
];
const rects=[[mid,-222,146,104],[mid,196,150,150],[arcade.x,arcade.z,140,26],[kitchen.x,kitchen.z,60,44]];
const circles=[[pad.x,pad.z,L.plaza+4],[temple.x,temple.z,temple.radius+22],...L.cisterns.map(c=>[c.x,c.z,c.radius+8]),...L.pylons.map(p=>[p.x,p.z,9])];
const alongDuct=(x,z)=>{const [[ax,az],[bx,bz]]=[aqueduct.from,aqueduct.to],dx=bx-ax,dz=bz-az,t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz)));return Math.hypot(x-ax-t*dx,z-az-t*dz);};
const taken=(x,z,half)=>rects.some(([rx,rz,w,d])=>Math.abs(x-rx)<w/2+half&&Math.abs(z-rz)<d/2+half)||circles.some(([cx,cz,r])=>Math.hypot(x-cx,z-cz)<r+half)
  ||roadDistance(roads,x,z)<half*.9+1.5||Math.abs(Math.hypot(x,z)-wall.radius)<half+6||alongDuct(x,z)<half+5;
// Full inside the wall; outside it a few farms along the roads.
const density=(x,z)=>{const r=Math.hypot(x,z);return r<wall.radius?1:r>650?0:.62*Math.max(0,1-roadDistance(roads,x,z)/70);};
const old={lot:[11,18],deep:[11,15],tall:[6,13],block:58,gap:1.2,fill:.95,kinds:{block:.38,step:.3,court:.2,tower:.12}};
const poor={lot:[8,13],deep:[8,11],tall:[4,8],block:48,gap:.6,fill:.93,kinds:{block:.62,step:.22,court:.16}};
const houses=kept(()=>layoutHouses.steps({seed:2259,density,taken,reach:520,quarters:[
  {x:-275,z:40,turn:.16,district:'water',...poor},{x:-430,z:-90,turn:-.35,district:'water',...poor},{x:-250,z:290,turn:.62,district:'water',...old},
  {x:20,z:230,turn:0,district:'market',...old},{x:120,z:400,turn:.12,district:'market',...poor},
  {x:270,z:110,turn:-.2,district:'homes',...poor},{x:390,z:-40,turn:.32,district:'homes',...poor},{x:320,z:290,turn:-.62,district:'homes',...poor},
  {x:12,z:-230,turn:0,district:'council',...old},{x:200,z:-250,turn:.4,district:'council',...old},{x:40,z:-400,turn:.08,district:'council',...old},
  {x:-250,z:-235,turn:-.42,district:'temple',...old},{x:-190,z:-400,turn:-.2,district:'temple',...old},
]}));

// ---------- the painted sheet: sixteen cells ----------
const cells={walls:[cell(0,0),cell(1,0),cell(2,0)],dead:cell(3,0),stone:cell(0,1),stoneDead:cell(1,1),roof:cell(2,1),mended:cell(3,1),rubble:cell(0,2),inside:cell(1,2),cloth:cell(2,2),tent:cell(3,2),
  lamp:cell(0,3),water:cell(1,3),panel:cell(2,3),paving:cell(3,3)};
const sheet=scene=>({cells,...cellSheet(scene,'Narn city',43,({c,g,random,inCell,back})=>{
  // Coursed red stone, each block its own shade.
  const courses=(base,spread,h=22,w=44)=>{for(let y=0;y<256;y+=h)for(let x=-w;x<256+w;x+=w){const v=(random()-.5)*spread;c.fillStyle=`rgb(${base.map(b=>Math.round(b+v*(b/110))).join()})`;c.fillRect(x+(y/h%2)*w/2,y,w-1.5,h-1.5);}};
  const slit=(x,y,w,h,lit)=>{c.fillStyle='#1b0f0c';c.beginPath();c.moveTo(x-w/2,y+h);c.lineTo(x-w*.34,y);c.lineTo(x+w*.34,y);c.lineTo(x+w/2,y+h);c.fill();
    if(lit){const v=.6+.4*random();for(const [ctx,color] of [[c,'#f0b468'],[g,`rgb(${255*v|0},${158*v|0},${66*v|0})`]]){ctx.fillStyle=color;ctx.beginPath();ctx.moveTo(x-w*.4,y+h-2);ctx.lineTo(x-w*.26,y+3);ctx.lineTo(x+w*.26,y+3);ctx.lineTo(x+w*.4,y+h-2);ctx.fill();}}};
  const front=(across,floors,odds,base)=>()=>{back('#3b2119');courses(base,34);const h=226/floors;
    for(let f=0;f<floors;f++){c.fillStyle='rgba(30,12,8,.5)';c.fillRect(0,18+f*h,256,5);for(let i=0;i<across;i++)slit((i+.5)*256/across,34+f*h,256/across*.4,h*.58,random()<odds);}
    c.fillStyle='#8f5a43';c.fillRect(0,0,256,14);};
  inCell(0,0,front(4,2,.62,[164,98,72]));inCell(1,0,front(5,2,.5,[150,88,66]));inCell(2,0,front(3,1,.55,[176,112,80]));inCell(3,0,front(4,2,0,[136,94,76]));
  // Great walls: ribs with tall lit slots between them.
  const great=lit=>()=>{back('#3b2119');courses(lit?[172,104,76]:[134,90,72],26,32,64);for(const x of [0,128,256]){c.fillStyle='rgba(28,12,9,.55)';c.fillRect(x+14,0,7,256);c.fillStyle='#c5866a';c.fillRect(x-14,0,28,256);c.fillStyle='rgba(255,220,190,.14)';c.fillRect(x-14,0,5,256);}
    for(const x of [64,192])slit(x,70,34,150,lit);c.fillStyle=lit?'#a26a3a':'#6a4a36';c.fillRect(0,0,256,20);c.fillStyle='rgba(20,8,6,.5)';for(let x=8;x<256;x+=32)c.fillRect(x,6,14,8);};
  inCell(0,1,great(true));inCell(1,1,great(false));
  const roof=(base,edge)=>()=>{back(edge);c.save();c.beginPath();c.rect(20,20,216,216);c.clip();courses(base,22,36,54);c.restore();c.fillStyle='rgba(20,9,7,.5)';c.fillRect(20,20,216,12);c.fillRect(20,20,12,216);c.fillStyle='rgba(20,9,7,.55)';c.fillRect(150,150,46,40);};
  inCell(2,1,roof([178,112,82],'#d08a66'));inCell(3,1,roof([244,212,176],'#fff0d6'));
  inCell(0,2,()=>{back('#7d5342');for(let i=0;i<420;i++){const v=.45+.75*random(),s=5+17*random();c.fillStyle=`rgb(${196*v|0},${138*v|0},${108*v|0})`;c.save();c.translate(random()*256,random()*256);c.rotate(random()*3);c.fillRect(-s/2,-s/2.6,s,s/1.3);c.restore();}});
  inCell(1,2,()=>{back('#3c2620');courses([78,52,44],16);});
  inCell(2,2,()=>{for(let i=0;i<8;i++){c.fillStyle=['#c8432f','#f0b84a','#8c4058','#e08040'][i%4];c.fillRect(i*32,0,32,256);}c.fillStyle='rgba(0,0,0,.2)';c.fillRect(0,0,256,18);});
  inCell(3,2,()=>{back('#cfc3ae');for(let i=0;i<9;i++){c.fillStyle=i%2?'rgba(120,96,74,.35)':'rgba(255,255,255,.22)';c.fillRect(i*30,0,9,256);}});
  inCell(0,3,()=>{back('#ffe2b4');g.fillStyle='#ffb45e';g.fillRect(0,0,256,256);});
  inCell(1,3,()=>{back('#1d3e48');for(let i=0;i<60;i++){c.fillStyle='rgba(150,205,215,.13)';c.fillRect(random()*256,random()*256,30+40*random(),2);}g.fillStyle='#04141a';g.fillRect(0,0,256,256);});
  inCell(2,3,()=>{back('#b9b2c4');c.fillStyle='#8a7bb0';c.fillRect(0,100,256,26);c.fillStyle='#c79a3c';c.fillRect(0,0,256,18);c.fillRect(0,238,256,18);for(let i=0;i<4;i++){c.fillStyle='#2a2438';c.fillRect(22+i*60,40,30,40);g.fillStyle='#a99cff';g.fillRect(24+i*60,42,26,36);}});
  inCell(3,3,()=>{back('#8a5b46');courses([186,132,102],24,32,32);});
})});

// ---------- buildings ----------
function house(M,h,broken,mended,C){
  const {width:w,depth:d,kind,tone}=h,top=h.height+1,random=seeded(Math.floor((h.x*31+h.z*17)*10)>>>0||1),down=broken>.24,wallCell=broken?C.dead:C.walls[Math.floor(tone*3)],roof=mended?C.mended:C.roof;
  M.stand(h.x,h.z,h.turn,()=>{
    if(down){if(broken<.68)M.ruin(w,d,0,top*(kind==='tower'?1.5:1),random,{wall:C.dead,inside:C.inside,rubble:C.rubble,lean:.92,keep:.5});else M.heap(w*1.05,d*1.05,1.6+top*.12,random,C.rubble);return;}
    const lean=.9,upper=(k,from,to)=>M.block(w*k,d*k,from,to,{wall:wallCell,roof,lean});
    if(kind==='tower'){upper(1,0,top*.9);M.block(w*.62,d*.62,top*.9,top*1.7,{wall:wallCell,roof,lean:.82});for(const sx of [-1,1])for(const sz of [-1,1])M.move(sx*w*.22,top*1.7,sz*d*.22,()=>M.block(1.5,1.5,0,3.4,{wall:C.dead,lean:.25}));}
    else if(kind==='step'){upper(1,0,top*.62);upper(.68,top*.62,top*1.08);}
    else if(kind==='court'){upper(1,0,top*.8);M.flat(w*.42,d*.42,top*.8+.08,C.inside,.8);if(tone>.6)M.move(0,top*.8+1.7,0,()=>M.quad([[-w*.24,0,d*.24],[w*.24,0,d*.24],[w*.24,.9,-d*.24],[-w*.24,.9,-d*.24]],[0,1,.2],C.cloth));}
    else{upper(1,0,top);if(tone>.45)M.move(w*.16*(tone>.7?1:-1),0,-d*.12,()=>M.block(w*.44,d*.44,top,top+2.8,{wall:wallCell,roof,lean:.88}));}
  });
}
// The same house from orbit: one leaning block.
function distant(M,h,broken,mended,C){
  const top=(h.height+1)*(h.kind==='tower'?1.6:1);
  M.stand(h.x,h.z,h.turn,()=>M.block(h.width,h.depth,0,broken>.24?top*.35:top,{wall:broken?C.dead:C.walls[Math.floor(h.tone*3)],roof:broken>.24?C.rubble:mended?C.mended:C.roof,lean:.9}));
}
// A tower of leaning stone with a horned head and a lamp between the horns.
function pylon(M,C,{x,z,height},shape,random){
  const w=height*.15,dead=shape==='ruined',cut=dead?.35+.35*random():1,stone=dead?C.stoneDead:C.stone;
  M.stand(x,z,0,()=>{
    if(dead){M.ruin(w*1.5,w*1.5,0,height*cut,random,{wall:C.stoneDead,inside:C.inside,rubble:C.rubble,lean:.8,keep:.85,cut:4});M.move(w*1.6,0,w,()=>M.heap(w*2.6,w*1.7,3.5,random,C.rubble),.6);return;}
    M.block(w*1.9,w*1.9,0,height*.1,{wall:C.stoneDead,roof:C.roof,lean:.86});M.block(w*1.3,w*1.3,height*.1,height*.84,{wall:stone,roof:C.roof,lean:.58,floor:14,bay:9});
    M.block(w*1.05,w*1.05,height*.84,height*.88,{wall:C.stoneDead,roof:C.roof,lean:1.1});
    for(const s of [-1,1])M.move(s*w*.42,height*.88,0,()=>M.block(w*.3,w*.7,0,height*.12,{wall:C.stoneDead,lean:.2}));
    M.move(0,height*.88,0,()=>M.block(w*.36,w*.36,0,height*.05,{wall:C.lamp,roof:C.lamp,lean:.7}));
  });
}
const fire=(M,C,x,y,z,size)=>{for(let i=0;i<3;i++)M.move(x,y,z,()=>{const s=size*(.62-.1*i);M.paint(1.1,.86,.5);M.quad([[-s*.5,0,0],[s*.5,0,0],[s*.16,s*1.2,0],[-s*.16,s*1.2,0]],[0,0,1],C.lamp);M.quad([[-s*.5,0,-.05],[s*.5,0,-.05],[s*.16,s*1.2,-.05],[-s*.16,s*1.2,-.05]],[0,0,-1],C.lamp);M.paint(1);},i*Math.PI/3);};

function landmarks(M,id,shape,C){
  const random=seeded(id.length*977+id.charCodeAt(0)),dead=shape==='ruined',fresh=shape==='repaired',stone=dead?C.stoneDead:C.stone,roof=fresh?C.mended:C.roof;
  // The city wall, each length of it in the state of the district it shelters.
  for(let i=0;i<wall.towers;i++){
    const a=i/wall.towers*2*Math.PI,b=(i+1)/wall.towers*2*Math.PI,m=(a+b)/2,at=(t,r=wall.radius)=>[r*Math.sin(t),r*Math.cos(t)],[x,z]=at(m);
    const near=districts.reduce((best,row)=>Math.hypot(x-row.x,z-row.z)<Math.hypot(x-best.x,z-best.z)?row:best);if(near.id!==id)continue;
    const length=2*wall.radius*Math.sin((b-a)/2),gate=wall.gates.some(g=>Math.abs(Math.atan2(Math.sin(m-g),Math.cos(m-g)))<.1),gone=dead&&random()<.42;
    if(!gate)M.stand(x,z,m,()=>gone?M.heap(length,11,4,random,C.rubble):dead&&random()<.5?M.ruin(length,8,0,wall.height,random,{wall:C.stoneDead,inside:C.inside,rubble:C.rubble,keep:.7,cut:9}):M.block(length,8,0,wall.height,{wall:C.stoneDead,roof,lean:.94,bay:16}));
    const [tx,tz]=at(a);M.stand(tx,tz,a,()=>dead&&random()<.45?M.ruin(13,13,0,wall.tower*.8,random,{wall:C.stoneDead,inside:C.inside,rubble:C.rubble,lean:.86,keep:.5}):(M.block(13,13,0,wall.tower,{wall:stone,roof,lean:.82}),!dead&&M.move(0,wall.tower,0,()=>M.block(2.6,2.6,0,2.2,{wall:C.lamp,roof:C.lamp}))));
  }
  for(const p of [...L.pylons,...L.gates])if(p.district===id)pylon(M,C,p,shape,random);
  if(id==='council')M.stand(council.x,council.z,0,()=>{
    council.tiers.forEach(([w,d,low,high],i)=>{
      // The top tiers fell in, and one corner of the lower ones with them.
      if(dead&&i>1){if(i===2)M.ruin(w,d,low,high+4,random,{wall:C.stoneDead,inside:C.inside,rubble:C.rubble,lean:.93,keep:.5,cut:7});return;}
      M.block(w,d,low?low:-2,high,{wall:stone,roof:i===3?roof:fresh&&i>0?C.mended:C.paving,lean:.95,bay:15});
      if(dead&&i===1)M.move(w*.3,high-.4,d*.1,()=>M.heap(w*.4,d*.7,4,random,C.rubble));
      for(let k=0;k<=Math.round(w/22);k++)for(const s of [-1,1])M.move(-w/2+k*w/Math.round(w/22),low,s*d/2,()=>{if(!dead||random()>.35)M.block(3.2,5,0,high-low+3.4,{wall:C.stoneDead,roof,lean:.62});});
      if(!dead&&i<3)for(let k=0;k<Math.round(w/12);k++)M.move(-w*.45+k*12,high+.1,d*.46,()=>M.block(.9,.9,0,1.3,{wall:C.lamp,roof:C.lamp}));
    });
    // One stair climbs the whole front.
    const front=council.tiers;for(let i=0;i<(dead?1:3);i++){const [,d,low,high]=front[i],z0=d/2+(high-low)*1.05,z1=d/2-1,n=8,w=26-i*5;
      for(let s=0;s<n;s++){const za=z0+(z1-z0)*s/n,zb=z0+(z1-z0)*(s+1)/n,ya=low+(high-low)*s/n,yb=low+(high-low)*(s+1)/n;M.quad([[-w/2,ya,za],[w/2,ya,za],[w/2,yb,za],[-w/2,yb,za]],[0,0,1],C.paving,.6);M.quad([[-w/2,yb,za],[w/2,yb,za],[w/2,yb,zb],[-w/2,yb,zb]],[0,1,0],C.paving,1.15);}
      for(const s of [-1,1])M.side([[s*w/2,low,z0],[s*w/2,low,z1],[s*w/2,high,z1],[s*w/2,low+.1,z0]],[s,0,0],C.stoneDead);}
    if(!dead){fire(M,C,0,47,0,5);for(const s of [-1,1])M.move(s*13,37,0,()=>M.quad([[-3,-20,22.6],[3,-20,22.6],[3,-1,21.4],[-3,-1,21.4]],[0,.1,1],C.cloth));}
  });
  if(id==='temple'){
    const r=temple.radius,h=temple.height;
    M.stand(temple.x,temple.z,0,()=>{
      M.drum([[r+6,0],[r+4,3],[r-4,3.02],[r-6,6],[.01,6.02]],C.paving,{seg:20,wrap:10,k:dead?.75:1});
      if(dead){M.drum([[15,6],[11.4,h*.46]],C.stoneDead,{seg:16,wrap:5});M.drum([[11.4,h*.46],[10.4,h*.58]],C.stoneDead,{seg:16,wrap:5,from:.2,to:.62});M.drum([[10,h*.56],[13,8]],C.inside,{seg:16,wrap:5});M.move(20,3,16,()=>{M.heap(30,14,6,random,C.rubble);},.8);}
      else{M.drum([[15,6],[7.4,h*.82],[7,h*.86],[12,h*.95],[12.4,h]],C.stone,{seg:16,wrap:6});M.drum([[12.4,h],[10,h-.6],[.01,h-1.4]],C.inside,{seg:16,wrap:4});fire(M,C,0,h-1.5,0,9);
        for(let i=0;i<8;i++){const a=i*Math.PI/4;M.move(14*Math.sin(a),6,14*Math.cos(a),()=>M.block(2.6,5,0,h*.44,{wall:C.stoneDead,lean:.3}),a);}}
    });
    for(let i=0;i<temple.stones;i++){const a=(i+.5)/temple.stones*2*Math.PI;if(dead&&random()<.5)continue;M.stand(temple.x+(r+13)*Math.sin(a),temple.z+(r+13)*Math.cos(a),a,()=>{M.block(4.4,3,0,dead?5+6*random():15,{wall:C.stoneDead,roof:C.roof,lean:.7});if(!dead)M.move(0,15,0,()=>M.block(1.4,1.4,0,1.6,{wall:C.lamp,roof:C.lamp}));});}
  }
  if(id==='water'){
    L.cisterns.forEach((c,i)=>M.stand(c.x,c.z,0,()=>{
      const {radius:r,height:h}=c;M.drum([[r+2.5,0],[r+2,2],[r,2.02],[r*.96,h]],stone,{seg:20,wrap:8});
      if(dead&&!i){M.drum([[r*.96,h],[r*.8,h+3]],C.stoneDead,{seg:20,wrap:8,from:.1,to:.55});M.drum([[r*.94,h],[r*.9,3]],C.inside,{seg:20,wrap:8});M.heap(r*1.5,r*1.5,6,random,C.rubble,1,3);}
      else{M.drum([[r*.96,h],[r*.9,h+1]],roof,{seg:20,wrap:8});if(dead)M.flat(r*1.25,r*1.25,h-.6,C.inside);else{M.drum([[r*.9,h+.6],[.01,h+.62]],C.water,{seg:20,wrap:2});M.drum([[3.4,h],[2.2,h+7],[3.6,h+8.4],[.01,h+9]],C.stoneDead,{seg:8,wrap:2});}}
      for(let k=0;k<10;k++){const a=k*.6283;M.move((r+1.4)*Math.sin(a),0,(r+1.4)*Math.cos(a),()=>M.block(2.6,4,0,h+2,{wall:C.stoneDead,roof,lean:.6}),a);}
    }));
    const [[ax,az],[bx,bz]]=[aqueduct.from,aqueduct.to],length=Math.hypot(bx-ax,bz-az),turn=Math.atan2(bx-ax,bz-az),n=Math.round(length/17),span=length/n,h=aqueduct.height;
    for(let i=0;i<n;i++){const t=(i+.5)/n,x=ax+(bx-ax)*t,z=az+(bz-az)*t,down=dead&&(i%5===2||random()<.3);
      M.stand(x,z,turn,()=>{M.move(0,0,-span/2,()=>M.block(4.4,4,0,down?h*(.3+.4*random()):h-2,{wall:C.stoneDead,roof:C.roof,lean:.8}));if(down){M.heap(12,span*.8,2.4,random,C.rubble);return;}
        M.move(0,0,0,()=>{for(const s of [-1,1])M.side([[s*2.2,h-3.6,-span/2],[s*2.2,h-3.6,span/2],[s*2.2,h,span/2],[s*2.2,h,-span/2]],[s,0,0],C.stoneDead,2);M.quad([[-2.2,h,span/2],[2.2,h,span/2],[2.2,h,-span/2],[-2.2,h,-span/2]],[0,1,0],C.paving);if(!dead)M.quad([[-1.3,h+.1,span/2],[1.3,h+.1,span/2],[1.3,h+.1,-span/2],[-1.3,h+.1,-span/2]],[0,1,0],C.water,1.4);});});}
  }
  if(id==='market'){
    const {x,z,width:w,depth:d}=square;
    M.stand(arcade.x,arcade.z,0,()=>{const {width:aw,depth:ad,height:ah}=arcade;if(dead)M.ruin(aw,ad,0,ah,random,{wall:C.stoneDead,inside:C.inside,rubble:C.rubble,keep:.6,cut:9});else{M.block(aw,ad,0,ah,{wall:C.stone,roof,lean:.96,bay:14});for(let i=-3;i<=3;i++)M.move(i*17,ah,0,()=>M.block(7,8,0,4,{wall:C.stoneDead,roof,lean:.7}));}});
    M.stand(x,z,0,()=>{M.drum([[9,0],[8.4,2.2],[6.6,2.2],[6.4,1.4],[.01,1.4]],dead?C.rubble:C.paving,{seg:14,wrap:6});if(!dead){M.drum([[6.4,1.6],[.01,1.61]],C.water,{seg:14,wrap:2,k:1.3});M.block(3,3,1,10,{wall:C.stoneDead,roof:C.roof,lean:.5});}});
    // Stalls in rows, each under its own cloth. After the raid a few poles and burnt cloth.
    for(let i=0;i<9;i++)for(let j=0;j<11;j++){const sx=x-w*.45+i*w*.1125,sz=z-d*.45+j*d*.09,roll=random(),tone=.75+.5*random(),r1=random(),r2=random();if(Math.hypot(sx-x,sz-z)<16||Math.abs(sx-x)<6||roll>(dead?.4:.9))continue;
      M.stand(sx,sz,(r1-.5)*.24,()=>{const sw=7+4*r2,sd=6,y=3.6;if(dead){M.heap(sw,sd,1.3,random,C.rubble);return;}
        M.paint(tone,tone*.95,tone*.9);const cloth=fresh&&r1>.55?C.tent:C.cloth;M.quad([[-sw/2,y,sd/2],[sw/2,y,sd/2],[sw/2,y+1.5,0],[-sw/2,y+1.5,0]],[0,1,.5],cloth);M.quad([[-sw/2,y,-sd/2],[sw/2,y,-sd/2],[sw/2,y+1.5,0],[-sw/2,y+1.5,0]],[0,1,-.5],cloth,.8);M.paint(1);
        M.block(sw*.8,sd*.5,0,1.8,{wall:C.inside,roof:C.paving});if(r2>.4)M.move(sw/2,y,sd/2,()=>M.block(.7,.7,-.6,.4,{wall:C.lamp,roof:C.lamp}));});}
  }
  if(id==='homes')M.stand(kitchen.x,kitchen.z,-.2,()=>{
    const {width:w,depth:d,height:h}=kitchen;
    if(dead){M.ruin(w,d,0,h,random,{wall:C.stoneDead,inside:C.inside,rubble:C.rubble,keep:.55});return;}
    M.block(w,d,0,h,{wall:C.stone,roof,lean:.94,bay:12});M.block(w*.5,d*.6,h,h+5,{wall:C.walls[2],roof,lean:.9});for(const s of [-1,1])M.move(s*w*.34,h,0,()=>M.drum([[1.8,0],[1.4,7]],C.stoneDead,{seg:8}));
    M.move(0,0,d/2+9,()=>{for(let i=-2;i<=2;i++){M.quad([[i*9-4,4.4,7],[i*9+4,4.4,7],[i*9+4,6.6,-7],[i*9-4,6.6,-7]],[0,1,.3],i%2?C.cloth:C.tent);M.move(i*9,0,6,()=>M.block(.8,.8,3.4,4.3,{wall:C.lamp,roof:C.lamp}));}});
  });
}
// The pad on its stone drum, with the plaza's low wall round it.
function always(M,C){
  M.stand(pad.x,pad.z,0,()=>{
    const r=pad.radius,h=pad.deck+1;M.drum([[r+5,0],[r+1.5,h-2.4],[r+1.5,h-.6],[r,h-.4],[.01,h-.4]],C.paving,{seg:24,wrap:12});
    M.drum([[r-6,h-.34],[r-7.4,h-.33]],C.panel,{seg:24,wrap:1,k:.55});M.drum([[8,h-.33],[6.8,h-.32]],C.panel,{seg:20,wrap:1,k:.55});
    for(let i=0;i<8;i++){const a=(i+.5)*Math.PI/4;M.move((r+3)*Math.sin(a),0,(r+3)*Math.cos(a),()=>{M.block(5,7,0,h+3,{wall:C.stoneDead,roof:C.roof,lean:.55});M.move(0,h+3,0,()=>M.block(1.1,1.1,0,1.5,{wall:C.lamp,roof:C.lamp}));},a);}
    for(let k=0;k<4;k++)M.move((r+9)*Math.sin(k*Math.PI/2),0,(r+9)*Math.cos(k*Math.PI/2),()=>{for(let s=0;s<6;s++)M.move(0,0,6-s*2.4,()=>M.block(16,2.6,0,(s+1)*h/6-.4,{wall:C.paving,roof:C.paving}));},k*Math.PI/2);
  });
}
// Centauri guard posts, lamp masts and barracks round the pad while they hold the city.
function occupied(M,C){
  for(let i=0;i<6;i++){const a=(i+.5)*Math.PI/3,x=pad.x+58*Math.sin(a),z=pad.z+58*Math.cos(a);
    M.stand(x,z,a,()=>{M.drum([[5.4,0],[4.6,9]],C.panel,{seg:12,wrap:2});M.paint(1,.78,.3);M.drum([[5.2,9],[5.4,10.4],[4,13.4],[1.4,15],[.01,17]],C.lamp,{seg:12,k:.42});M.paint(1);});
    const b=a+Math.PI/6;M.stand(pad.x+62*Math.sin(b),pad.z+62*Math.cos(b),b,()=>{M.block(1.3,1.3,0,25,{wall:C.inside,lean:.6});M.paint(.8,.78,1.25);M.block(6.5,2,25,27.2,{wall:C.lamp,roof:C.lamp});M.paint(1);});}
  for(let i=0;i<4;i++)for(const s of [-1,1])M.stand(square.x+s*24,square.z-44+i*28,0,()=>{M.block(34,11,0,5.4,{wall:C.panel,roof:C.panel,lean:.96,bay:11});M.paint(.75,.6,.95);M.block(33,5,5.4,7.4,{wall:C.panel,roof:C.panel,lean:.9});M.paint(1);});
}

// ---------- the ground ----------
function paintGround(c){
  c.fillStyle='#865640';c.fillRect(-800,-800,1600,1600);const random=seeded(88);
  for(let i=0;i<2600;i++){c.fillStyle=random()>.5?'rgba(120,78,56,.10)':'rgba(30,14,10,.12)';const s=6+40*random();c.beginPath();c.ellipse((random()-.5)*1500,(random()-.5)*1500,s,s*.35,random()*3,0,7);c.fill();}
  c.fillStyle='rgba(74,44,33,.4)';c.beginPath();c.arc(0,0,wall.radius,0,7);c.fill();
}
function paintRoads(c){
  for(const [half,points] of roads){c.strokeStyle='#2c1a14';c.lineWidth=half*2+3;line(c,points);c.strokeStyle='#bd8566';c.lineWidth=half*2-1;line(c,points);}
  const disc=(x,z,r,color)=>{c.fillStyle=color;c.beginPath();c.arc(x,z,r,0,7);c.fill();};
  disc(pad.x,pad.z,L.plaza+2,'#2c1a14');disc(pad.x,pad.z,L.plaza,'#c89270');for(let i=0;i<24;i++){c.fillStyle=i%2?'rgba(60,30,22,.35)':'rgba(220,170,130,.10)';c.beginPath();c.moveTo(pad.x,pad.z);c.arc(pad.x,pad.z,L.plaza-3,i*Math.PI/12,(i+1)*Math.PI/12);c.fill();}
  for(const r of [48,56]){c.strokeStyle='#4a2a20';c.lineWidth=1.6;c.beginPath();c.arc(pad.x,pad.z,r,0,7);c.stroke();}
  const {x,z,width:w,depth:d}=square;c.fillStyle='#2c1a14';c.fillRect(x-w/2-9,z-d/2-9,w+18,d+18);c.fillStyle='#c08a68';c.fillRect(x-w/2-6,z-d/2-6,w+12,d+12);
  for(let i=0;i<14;i++)for(let j=0;j<15;j++)if((i+j)%2){c.fillStyle='rgba(50,26,18,.07)';c.fillRect(x-w/2+i*w/14,z-d/2+j*d/15,w/14,d/15);}
  c.fillStyle='#b58262';c.fillRect(council.x-74,council.z-52,148,118);disc(temple.x,temple.z,temple.radius+19,'#ad7a5c');
}
function paintLamps(g,lamp,lit){
  for(const [half,points] of roads)for(let i=1;i<points.length;i++){const [a,b]=[points[i-1],points[i]],length=Math.hypot(b[0]-a[0],b[1]-a[1]);
    for(let t=7;t<length;t+=15){const x=a[0]+(b[0]-a[0])*t/length,z=a[1]+(b[1]-a[1])*t/length,near=districts.reduce((best,row)=>Math.hypot(x-row.x,z-row.z)<Math.hypot(x-best.x,z-best.z)?row:best);if(lit(near.id))for(const s of [-1,1])spot(g,lamp,x-(b[1]-a[1])/length*s*half,z+(b[0]-a[0])/length*s*half,3.6,.8);}}
  for(let i=0;i<8;i++){const a=(i+.5)*Math.PI/4;spot(g,lamp,pad.x+44*Math.sin(a),pad.z+44*Math.cos(a),12,.55);}
}
export const narnStyle={name:'Narn old city',area,districts,houses,haze:.3,fade:[520,735],shade:'#e2dad4',fill:'#4a423c',colors:{street:'#a87356',dust:'128,84,62',lamp:'255,166,84'},sheet,house,distant,landmarks,always,occupied,paintGround,paintRoads,paintLamps};

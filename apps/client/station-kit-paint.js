import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {canvasTexture as hullCanvas,scratchLayer,blurLayer} from './hull-canvas.js';
import {seeded} from './station-kit.js';

// Faction kits for the station kit (station models plan 2.4; showcase batch: earthforce, drazi, centauri).
// Each kit is a palette, a panel language and a style block the archetype recipes read (fin shape, rib style, head
// shape, greeble set). Materials are painted once per scene and kit with the shared hull-canvas painter (CPU scratch
// canvas, one copy into the texture; no ctx.filter in loops) and cached, as createStationFinishes does.
//
// Materials per kit (the draw-call bound): hull (plate atlas with a lit-window emissive map), accent (faction band
// plating), trim (bearings, markings, gilding), dark (machinery), collector (fin cells or spar plating), glow (warm
// window and flood lamps), beacon (signal lamps and bay guides). Centauri adds bronze, glass and banner for its hero.

export const KITS={
  earthforce:{
    plate:[166,166,172],accent:[126,130,200],trim:[148,112,80],dark:[66,68,76],collector:[22,62,118],
    window:[255,228,176],glowEm:'#ffd9a0',beaconEm:'#ff3a2a',bayEm:'#f09aa8',
    panel:{pw:56,ph:28,seam:'rgba(120,122,132,.6)',accentSeam:'rgba(232,232,255,.5)',grime:.06,style:'ef',windows:.1},
    style:{fin:'collector',rib:'toothed',head:'box',greebles:['turret','cube','dish'],arms:1,finAxis:'y'},
  },
  drazi:{
    plate:[118,126,104],accent:[72,118,58],trim:[178,160,112],dark:[50,52,48],collector:[88,112,66],
    window:[255,236,150],glowEm:'#ffe9a0',beaconEm:'#3cff7a',bayEm:'#ffd75a',
    panel:{pw:44,ph:44,seam:'rgba(58,62,52,.75)',accentSeam:'rgba(30,48,24,.8)',grime:.1,style:'drazi',windows:.08},
    style:{fin:'spar',rib:'bolted',head:'wedge',greebles:['flood','stripe','tank'],arms:2,finAxis:'x'},
  },
  narn:{
    plate:[112,40,34],accent:[78,30,30],trim:[128,104,58],dark:[40,36,34],collector:[88,30,32],
    window:[255,186,90],glowEm:'#ffb050',beaconEm:'#ff4020',bayEm:'#f4f0e0',
    panel:{pw:80,ph:48,seam:'rgba(40,14,12,.85)',accentSeam:'rgba(24,10,10,.85)',grime:.12,style:'narn',windows:.06},
    style:{fin:'wing',rib:'armour',head:'wedge',greebles:['blister','flood','tank'],arms:2,finAxis:'x'},
  },
  centauri:{
    plate:[118,98,140],accent:[92,50,118],trim:[214,172,84],dark:[46,38,56],collector:[92,50,118],
    window:[255,198,112],glowEm:'#ffc070',beaconEm:'#d8ff70',bayEm:'#ffcf8a',bronze:[122,88,58],banner:[120,22,40],
    panel:{pw:96,ph:64,seam:'rgba(218,176,92,.85)',accentSeam:'rgba(230,186,96,.9)',grime:.035,style:'centauri',windows:.3},
    style:{fin:'crescent',rib:'gilded',head:'arch',greebles:['finial','banner'],arms:1,finAxis:'x'},
  },
  // B1 kits (2026-12-05). pack: 4 canvases (hull diffuse + window emissive, trim, machinery); accent and collector reuse
  // the hull texture under a tint, so a kit costs 4 canvases instead of 6 to 8.
  civil:{pack:true,form:'plated',
    plate:[150,150,148],accent:[176,132,62],trim:[124,118,104],dark:[60,62,64],collector:[74,96,126],
    window:[226,236,244],glowEm:'#dfeaf2',beaconEm:'#ffb030',bayEm:'#7ee8ff',patchColors:[[168,132,72],[96,118,146],[132,72,60],[176,176,170]],
    panel:{pw:48,ph:32,seam:'rgba(90,92,96,.7)',grime:.09,style:'ef',windows:.09},
    style:{fin:'collector',rib:'bolted',head:'box',greebles:['hazard','cargo','dish'],arms:1},
  },
  frontier:{pack:true,form:'plated',
    plate:[128,126,120],accent:[148,84,52],trim:[110,100,86],dark:[52,52,50],collector:[86,80,70],
    window:[240,220,180],glowEm:'#e8d0a0',beaconEm:'#ff6020',bayEm:'#ffc070',patchColors:[[146,88,56],[110,112,104],[160,150,124]],
    panel:{pw:40,ph:40,seam:'rgba(60,58,54,.8)',grime:.16,style:'drazi',windows:.04},
    style:{fin:'collector',rib:'bolted',head:'box',greebles:['dish','mast'],arms:1},
  },
  league:{pack:true,form:'plated', // painted light and neutral; each League port tints it (variant) to its species colours
    plate:[178,172,162],accent:[196,200,204],trim:[214,206,180],dark:[58,62,66],collector:[120,160,176],
    window:[200,240,255],glowEm:'#c0f0ff',beaconEm:'#40ffd0',bayEm:'#60f0ff',
    panel:{pw:64,ph:24,seam:'rgba(120,124,128,.6)',grime:.05,style:'league',windows:.32},
    style:{fin:'collector',rib:'smooth',head:'box',greebles:['lightbank','dish'],arms:1},
  },
  haven:{pack:true,form:'plated',
    plate:[112,110,106],accent:[176,196,210],trim:[140,134,120],dark:[50,48,46],collector:[170,200,220],
    window:[255,210,150],glowEm:'#ffcf90',beaconEm:'#b0d8ff',bayEm:'#ffd8a0',
    panel:{pw:36,ph:22,seam:'rgba(40,38,36,.8)',grime:.12,style:'stone',windows:.03},
    style:{fin:'crystal',rib:'smooth',head:'box',greebles:['crystal'],arms:0},
  },
  minbari:{pack:true,form:'crystal',
    plate:[150,170,186],accent:[132,120,176],trim:[188,206,222],dark:[60,72,96],collector:[120,150,190],
    window:[150,240,255],glowEm:'#7ff0ff',beaconEm:'#c8f8ff',bayEm:'#9ff6ff',
    panel:{style:'crystal',grime:0},
    style:{fin:'blade',rib:'none',head:'crystal',greebles:[],arms:0},
  },
  vorlon:{pack:true,form:'organic',
    plate:[132,138,70],accent:[150,104,52],trim:[196,164,86],dark:[54,60,40],collector:[104,128,80],
    window:[150,255,220],glowEm:'#8cffd8',beaconEm:'#b8ffe8',bayEm:'#a0ffe0',
    panel:{style:'organic',grime:0},
    style:{fin:'petal',rib:'none',head:'organic',greebles:[],arms:0},
  },
  shadow:{pack:true,form:'chitin',
    plate:[26,24,30],accent:[40,34,46],trim:[56,48,64],dark:[12,12,16],collector:[34,28,42],
    window:[170,60,210],glowEm:'#9a3cd0',beaconEm:'#c03060',bayEm:'#b040e0',
    panel:{style:'chitin',grime:0},
    style:{fin:'spine',rib:'none',head:'chitin',greebles:[],arms:0},
  },
};

const css=([r,g,b],f=1,a=1)=>'rgba('+[r,g,b].map(c=>Math.round(Math.max(0,Math.min(255,c*f)))).join(',')+','+a+')';
const layer=(W,H)=>scratchLayer(W,H).ctx;

// Deterministic plate layout shared by the diffuse and the emissive painter (windows sit in the same places).
function plateLayout(W,H,seed,pw,ph,windowRate){
  const r=seeded(seed),plates=[],windows=[];
  for(let x=0;x<W;x+=pw)for(let y=0;y<H;){
    const rows=1+Math.floor(r()*3),ch=Math.min(ph*rows,H-y),split=r()<.3;
    for(const [px,cw] of split?[[x,pw/2],[x+pw/2,pw/2]]:[[x,pw]]){
      const p={x:px,y,w:cw,h:ch,f:1+(r()-.5)*.06,patch:r()<.07,detail:r()};plates.push(p);
      if(r()<windowRate&&ch>=ph){const wy=y+Math.round(ch*(.3+r()*.4)),n=Math.floor((cw-6)/9);
        for(let k=0;k<n;k++)windows.push({x:px+4+k*9,y:wy,lit:r()<.72,tone:.75+r()*.25});}
    }
    y+=ch;
  }
  return {plates,windows};
}

// Plate atlas painter for a faction panel language. Returns {diffuse, emissive} painters over one layout.
export function plateAtlas(rgb,seed,{pw,ph,seam,grime,style,windows=0,windowRgb=[255,220,170],patchRgb,patchColors}){
  let L=null;const lay=(W,H)=>L||(L=plateLayout(W,H,seed,pw,ph,windows));
  const winW=style==='centauri'?4:style==='narn'?12:style==='league'?7:5,winH=style==='centauri'?8:style==='narn'||style==='league'?2:3;
  const diffuse=function*(ctx,W,H){
    const {plates,windows:wins}=lay(W,H),r=seeded(seed+7),mott=layer(W,H),seams=[];
    let laid=0;
    for(const p of plates){
      if(laid++%64===0)yield;
      const base=p.patch?(patchColors?patchColors[Math.floor(p.detail*patchColors.length)%patchColors.length]:patchRgb||rgb.map(v=>v*.84)):rgb;
      if(style==='stone'&&p.detail<.5)for(let i=0;i<p.w*p.h/40;i++){mott.fillStyle=css(base,.8+r()*.4,.25);mott.fillRect(p.x+r()*p.w,p.y+r()*p.h,1+r()*3,1+r()*3);}
      if(style==='league'&&p.detail<.2)seams.push(['rgba(255,255,255,.18)',p.x+2,p.y+p.h-6,p.w-4,3]);
      if(style==='centauri'){ // smooth big panels with a soft vertical sheen
        const g=ctx.createLinearGradient(p.x,p.y,p.x+p.w,p.y+p.h);g.addColorStop(0,css(base,p.f*1.05));g.addColorStop(1,css(base,p.f*.92));
        ctx.fillStyle=g;ctx.fillRect(p.x,p.y,p.w,p.h);
      }else{ctx.fillStyle=css(base,p.f);ctx.fillRect(p.x,p.y,p.w,p.h);}
      if(style==='centauri')for(let i=0;i<p.w*p.h/90;i++){const s=1+r()*2.4;mott.fillStyle=css(base,p.f*(1+(r()-.55)*.08),.06);mott.fillRect(p.x+r()*p.w,p.y+r()*p.h,s*1.4,s);}
      else for(let i=0;i<p.h/2;i++){mott.fillStyle=css(base,p.f*(1+(r()-.5)*.06),.35);mott.fillRect(p.x+1,p.y+r()*p.h,p.w-2,1);} // fine brushed grain along the plate
      seams.push([seam,p.x,p.y,p.w,style==='centauri'?2:1],[seam,p.x,p.y,style==='centauri'?2:1,p.h]);
      if(style!=='centauri')seams.push([css(base,p.f*1.18,.55),p.x+1,p.y+1,p.w-1,1],[css(base,p.f*1.12,.4),p.x+1,p.y+1,1,p.h-1],[css(base,p.f*.86,.5),p.x+1,p.y+p.h-2,p.w-1,1]);
      if(style==='drazi'){ // rivet rows along the seams, a weld line on some plates
        for(let x=p.x+4;x<p.x+p.w-2;x+=7)seams.push(['rgba(34,36,30,.55)',x,p.y+3,2,2],['rgba(34,36,30,.55)',x,p.y+p.h-4,2,2]);
        if(p.detail<.25)seams.push(['rgba(200,196,170,.25)',p.x+2,p.y+p.h*.5,p.w-4,1]);
      }
      if(style==='ef'){for(let x=p.x+5;x<p.x+p.w-3;x+=11)seams.push(['rgba(70,72,82,.45)',x,p.y+3,1.5,1.5]);for(let y=p.y+6;y<p.y+p.h-3;y+=11)seams.push(['rgba(70,72,82,.4)',p.x+3,y,1.5,1.5]);}
      if(style==='ef'&&p.detail<.14){ // fine dark detail blocks (Babylon 5 drum look)
        for(let k=0;k<2;k++)seams.push(['rgba(96,98,110,.35)',p.x+r()*p.w*.8,p.y+r()*p.h*.8,4+r()*10,3+r()*6]);
      }
      if(style==='centauri'&&p.detail<.3){ // engraved diamond at the panel centre, gold
        const cx=p.x+p.w/2,cy=p.y+p.h/2,s=Math.min(p.w,p.h)*.16;
        seams.push(['diamond',cx,cy,s]);
      }
    }
    ctx.save();ctx.globalAlpha=style==='centauri'?.6:.8;if(style==='centauri')blurLayer(ctx,mott,1);else ctx.drawImage(mott.canvas,0,0);ctx.restore();
    for(const [c,...a] of seams){
      if(c==='diamond'){const [cx,cy,s]=a;ctx.strokeStyle='rgba(222,180,96,.75)';ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(cx,cy-s);ctx.lineTo(cx+s,cy);ctx.lineTo(cx,cy+s);ctx.lineTo(cx-s,cy);ctx.closePath();ctx.stroke();continue;}
      ctx.fillStyle=c;ctx.fillRect(...a);
    }
    if(style==='narn'){ // bevelled plate edges, then G'Quan fractured black fields with ivory borders, chips and scorch
      for(const p of plates){ctx.fillStyle='rgba(255,170,150,.18)';ctx.fillRect(p.x+2,p.y+2,p.w-4,2);ctx.fillRect(p.x+2,p.y+2,2,p.h-4);ctx.fillStyle='rgba(30,8,6,.35)';ctx.fillRect(p.x+2,p.y+p.h-4,p.w-4,2);ctx.fillRect(p.x+p.w-4,p.y+2,2,p.h-4);}
      for(let i=0;i<0;i++){const cx=r()*W,cy=r()*H,sz=40+r()*70,rot=(r()-.5)*1.2,pts=[];
        for(let k=0;k<6;k++){const a=k/6*Math.PI*2+(r()-.5)*.5,rr=sz*(.35+r()*.75)*(k%2?.45:1);pts.push([cx+Math.cos(a+rot)*rr*1.6,cy+Math.sin(a+rot)*rr]);}
        ctx.beginPath();pts.forEach(([x,y],k)=>k?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();
        ctx.fillStyle='rgba(18,12,10,.92)';ctx.fill();ctx.strokeStyle='rgba(226,214,184,.85)';ctx.lineWidth=2.5;ctx.stroke();}
      for(let i=0;i<W*H/2400;i++){ctx.fillStyle=r()<.5?'rgba(170,140,90,.35)':'rgba(30,20,16,.35)';ctx.fillRect(r()*W,r()*H,1+r()*3,1+r()*2);}
      for(let i=0;i<W*H/260000;i++){const cx=r()*W,cy=r()*H,rad=20+r()*50,g=ctx.createRadialGradient(cx,cy,0,cx,cy,rad);
        g.addColorStop(0,'rgba(10,8,8,.85)');g.addColorStop(.35,'rgba(30,18,12,.55)');g.addColorStop(1,'rgba(30,18,12,0)');ctx.fillStyle=g;ctx.fillRect(cx-rad,cy-rad,2*rad,2*rad);}
    }
    if(style==='centauri')for(let y=0;y<H;y+=128){ctx.fillStyle='rgba(40,28,52,.35)';for(let k=0;k<4;k++)ctx.fillRect(0,y+50+k*7,W,2);ctx.fillStyle='rgba(226,184,100,.55)';ctx.fillRect(0,y+48,W,1);ctx.fillRect(0,y+79,W,1);}
    for(const w of wins){ctx.fillStyle='rgba(20,20,26,.9)';ctx.fillRect(w.x-1,w.y-1,winW+2,winH+2);ctx.fillStyle=w.lit?css(windowRgb,.7):'rgba(40,44,52,1)';ctx.fillRect(w.x,w.y,winW,winH);}
    for(let i=0;i<W*H/(style==='centauri'?9000:30000);i++){const cx=r()*W,cy=r()*H,rad=10+r()*30,g=ctx.createRadialGradient(cx,cy,0,cx,cy,rad);
      g.addColorStop(0,'rgba(28,26,30,'+grime+')');g.addColorStop(1,'rgba(28,26,30,0)');ctx.fillStyle=g;ctx.fillRect(cx-rad,cy-rad,2*rad,2*rad);}
    if(style!=='centauri')for(let i=0;i<W*H/90000;i++){const x=r()*W,y=r()*H,len=20+r()*60; // vertical grime streaks
      const g=ctx.createLinearGradient(x,y,x,y+len);g.addColorStop(0,'rgba(30,28,24,'+grime*1.6+')');g.addColorStop(1,'rgba(30,28,24,0)');ctx.fillStyle=g;ctx.fillRect(x,y,2+r()*3,len);}
  };
  const emissive=(ctx,W,H)=>{
    const {windows:wins}=lay(W,H);ctx.fillStyle='#000';ctx.fillRect(0,0,W,H);
    for(const w of wins)if(w.lit){ctx.fillStyle=css(windowRgb,w.tone);ctx.fillRect(w.x,w.y,winW,winH);}
  };
  return {diffuse,emissive};
}

// EarthForce accent: Babylon 5 lavender panel grid with crenellated edges and blue-violet detail blocks.
function efAccent(rgb,seed){return (ctx,W,H)=>{
  const r=seeded(seed);ctx.fillStyle=css(rgb);ctx.fillRect(0,0,W,H);
  const a=24,b=16;
  for(let y=0;y<H;y+=b)for(let x=0;x<W;x+=a){ctx.fillStyle=css(rgb,1+(r()-.5)*.08);ctx.fillRect(x,y,a,b);}
  ctx.fillStyle='rgba(150,152,170,.6)';for(let x=a-1;x<W;x+=a)ctx.fillRect(x,0,1,H);for(let y=b-1;y<H;y+=b)ctx.fillRect(0,y,W,1);
  for(let i=0;i<W*H/4000;i++){ctx.fillStyle='rgba(96,98,170,.4)';ctx.fillRect(r()*W,r()*H,4+r()*10,3+r()*5);}
  for(let y=0;y<H;y+=b*4)for(let x=0;x<W;x+=a*2)if(r()<.08){ctx.fillStyle=css([170,172,214],1+(r()-.5)*.04);ctx.fillRect(x+1,y+1,a-2,b-2);}
};}

// Trim and marking atlases.
function trimPainter(kitId,rgb,seed){return (ctx,W,H)=>{
  const r=seeded(seed);
  if(kitId==='centauri'){ // brushed gold with engraved scroll filigree
    const g=ctx.createLinearGradient(0,0,0,H);for(let i=0;i<=8;i++)g.addColorStop(i/8,css(rgb,i%2?1.08:.86));ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
    for(let i=0;i<H*2;i++){ctx.fillStyle='rgba(255,236,170,'+(r()*.12)+')';ctx.fillRect(0,r()*H,W,1);}
    ctx.strokeStyle='rgba(110,70,24,.55)';ctx.lineWidth=2;
    for(let y=16;y<H;y+=64)for(let x=0;x<W;x+=64){ctx.beginPath();ctx.arc(x+16,y+16,12,Math.PI,2*Math.PI);ctx.arc(x+40,y+16,12,Math.PI,0,true);ctx.stroke();
      ctx.beginPath();ctx.arc(x+28,y+36,5,0,2*Math.PI);ctx.stroke();ctx.fillStyle='rgba(110,70,24,.5)';ctx.fillRect(x,y+48,64,2);}
    return;
  }
  ctx.fillStyle=css(rgb);ctx.fillRect(0,0,W,H);
  for(let y=0;y<H;y+=32)for(let x=0;x<W;x+=48){ctx.fillStyle=css(rgb,1+(r()-.5)*.14);ctx.fillRect(x,y,48,32);ctx.fillStyle=css(rgb,.7,.7);ctx.fillRect(x,y,48,1);ctx.fillRect(x,y,1,32);}
  if(kitId==='narn'){ // ochre chevron bands on olive-brown armour
    for(const y0 of [H*.2,H*.62]){ctx.fillStyle='rgba(30,22,16,.9)';ctx.fillRect(0,y0,W,44);ctx.fillStyle='rgba(214,160,52,.95)';
      for(let x=-30;x<W;x+=44){ctx.beginPath();ctx.moveTo(x,y0+6);ctx.lineTo(x+18,y0+22);ctx.lineTo(x,y0+38);ctx.lineTo(x+10,y0+38);ctx.lineTo(x+28,y0+22);ctx.lineTo(x+10,y0+6);ctx.fill();}}
    for(let i=0;i<W*H/2500;i++){ctx.fillStyle='rgba(40,28,18,.4)';ctx.fillRect(r()*W,r()*H,2+r()*4,1+r()*3);}
  }else if(kitId==='drazi'){ // hazard bands and bold green race stripes
    for(const y0 of [H*.18,H*.68]){ctx.fillStyle='#202018';ctx.fillRect(0,y0,W,40);ctx.fillStyle='rgba(236,196,40,.95)';
      for(let x=-40;x<W;x+=28){ctx.beginPath();ctx.moveTo(x,y0+40);ctx.lineTo(x+14,y0+40);ctx.lineTo(x+54,y0);ctx.lineTo(x+40,y0);ctx.fill();}}
    ctx.fillStyle='rgba(56,132,52,.95)';ctx.fillRect(0,H*.42,W,26);ctx.fillStyle='rgba(236,236,220,.9)';ctx.fillRect(0,H*.42+30,W,6);
  }else{ // EarthForce bearings: rust streaks, registry plate blocks
    for(let i=0;i<W*H/2500;i++){const x=r()*W,y=r()*H,g=ctx.createLinearGradient(x,y,x,y+30);g.addColorStop(0,'rgba(110,52,24,.35)');g.addColorStop(1,'rgba(110,52,24,0)');ctx.fillStyle=g;ctx.fillRect(x,y,3,30);}
    ctx.fillStyle='rgba(236,232,220,.8)';for(let x=10;x<W;x+=128)ctx.fillRect(x,H*.5,40,10);
  }
};}

function darkPainter(rgb,seed){return (ctx,W,H)=>{
  const r=seeded(seed);ctx.fillStyle=css(rgb);ctx.fillRect(0,0,W,H);
  for(let y=0;y<H;y+=32)for(let x=0;x<W;x+=32){ctx.fillStyle=css(rgb,1+(r()-.5)*.2);ctx.fillRect(x,y,32,32);}
  for(let i=0;i<40;i++){const y=r()*H,h=3+r()*5;ctx.fillStyle=css(rgb,1.35);ctx.fillRect(0,y,W,h);ctx.fillStyle=css(rgb,.6);ctx.fillRect(0,y+h,W,1);} // pipe runs
  for(let i=0;i<30;i++){const x=r()*W,y=r()*H;ctx.fillStyle=css(rgb,.55);for(let k=0;k<6;k++)ctx.fillRect(x,y+k*4,22,2);} // vent grilles
  for(let i=0;i<W*H/1200;i++){ctx.fillStyle=css(rgb,1.5+r(),.5);ctx.fillRect(r()*W,r()*H,2+r()*6,2+r()*4);}
};}

function collectorPainter(rgb,seed){return (ctx,W,H)=>{
  const r=seeded(seed);ctx.fillStyle=css(rgb,.55);ctx.fillRect(0,0,W,H);
  const cw=W/8,chh=H/16;
  for(let y=2;y<H-2;y+=chh)for(let x=2;x<W-2;x+=cw){const t=r();ctx.fillStyle=css(rgb,.85+t*.4);ctx.fillRect(x+1,y+1,cw-2,chh-2);
    for(let k=0;k<4;k++){ctx.fillStyle=css(rgb,1.6,.3);ctx.fillRect(x+r()*cw,y+r()*chh,2,2);}}
};}

// Seamless skins for the non-plated kits (no plate seams): Minbari pearl crystal with cyan facet seams, Vorlon green-gold
// organic skin with soft glow pores, Shadow black chitin with faint purple veins. {diffuse, emissive}.
function organicAtlas(kitId,k,seed){
  const rgb=k.plate,r0=seed;
  const diffuse=(ctx,W,H)=>{
    const r=seeded(r0);ctx.fillStyle=css(rgb);ctx.fillRect(0,0,W,H);
    // Large soft mottling, then fine grain: wraps seamlessly because blobs are drawn at x and x-W.
    for(let i=0;i<70;i++){const cx=r()*W,cy=r()*H,rad=60+r()*200,f=kitId==='shadow'?.7+r()*.8:.86+r()*.28;
      for(const ox of [0,-W,W])for(const oy of [0,-H,H]){const g=ctx.createRadialGradient(cx+ox,cy+oy,0,cx+ox,cy+oy,rad);
        g.addColorStop(0,css(kitId==='vorlon'&&i%3===0?k.accent:rgb,f,.35));g.addColorStop(1,css(rgb,f,0));ctx.fillStyle=g;ctx.fillRect(cx+ox-rad,cy+oy-rad,2*rad,2*rad);}}
    if(kitId==='minbari'){ // faint facet lines and an iridescent violet sheen band
      ctx.strokeStyle='rgba(230,240,255,.18)';ctx.lineWidth=1.5;
      for(let i=0;i<14;i++){const x=r()*W;ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x+(r()-.5)*W*.5,H);ctx.stroke();}
      for(let i=0;i<6;i++){const y=r()*H,g=ctx.createLinearGradient(0,y-40,0,y+40);g.addColorStop(0,'rgba(150,130,200,0)');g.addColorStop(.5,'rgba(150,130,200,.22)');g.addColorStop(1,'rgba(150,130,200,0)');ctx.fillStyle=g;ctx.fillRect(0,y-40,W,80);}
    }else if(kitId==='vorlon'){ // flowing bronze striations, no seams
      for(let i=0;i<120;i++){let x=r()*W,y=r()*H;ctx.strokeStyle=css(k.trim,.9+r()*.3,.12);ctx.lineWidth=1+r()*3;ctx.beginPath();ctx.moveTo(x,y);
        for(let s=0;s<8;s++){x+=8+r()*14;y+=(r()-.5)*10;ctx.lineTo(x,y);}ctx.stroke();}
    }else{ // chitin: overlapping curved plates, lighter ridge edges
      for(let i=0;i<260;i++){const x=r()*W,y=r()*H,w=20+r()*60;ctx.strokeStyle='rgba(90,80,104,'+(.18+r()*.2)+')';ctx.lineWidth=1+r()*1.5;
        ctx.beginPath();ctx.arc(x,y,w,Math.PI*1.1,Math.PI*1.9);ctx.stroke();ctx.strokeStyle='rgba(0,0,0,.35)';ctx.beginPath();ctx.arc(x,y+2,w,Math.PI*1.15,Math.PI*1.85);ctx.stroke();}
    }
  };
  const emissive=(ctx,W,H)=>{
    const r=seeded(r0+3);ctx.fillStyle='#000';ctx.fillRect(0,0,W,H);
    if(kitId==='minbari'){ctx.strokeStyle=css(k.window,.85);ctx.lineWidth=2; // sparse continuous seam lines
      for(let i=0;i<5;i++){const y=(i+.5)*H/5+(r()-.5)*20;ctx.fillStyle=css(k.window,.8);ctx.fillRect(0,y,W,2);}
      for(let i=0;i<4;i++){const x=(i+.5)*W/4;ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x+W*.12,H);ctx.stroke();}
    }else if(kitId==='vorlon'){for(let i=0;i<26;i++){const cx=r()*W,cy=r()*H,rad=6+r()*16,g=ctx.createRadialGradient(cx,cy,0,cx,cy,rad);
      g.addColorStop(0,css(k.window,.7));g.addColorStop(1,'rgba(0,0,0,0)');ctx.fillStyle=g;ctx.fillRect(cx-rad,cy-rad,2*rad,2*rad);}
    }else{ctx.lineWidth=1.2; // branching veins
      for(let i=0;i<22;i++){let x=r()*W,y=r()*H,a=r()*Math.PI*2;ctx.strokeStyle=css(k.window,.35+r()*.25);ctx.beginPath();ctx.moveTo(x,y);
        for(let s=0;s<30;s++){a+=(r()-.5)*.8;x+=Math.cos(a)*6;y+=Math.sin(a)*6;ctx.lineTo(x,y);}ctx.stroke();}}
  };
  return {diffuse,emissive};
}

// Packed trim atlas for the B1 kits: markings band (hazard for civil and frontier, light strips for the League, gold
// courses for Vorlon, crystal veins for Minbari and Haven, ridge lines for Shadow) over the kit trim colour.
function packedTrim(kitId,rgb,seed){return (ctx,W,H)=>{
  const r=seeded(seed);ctx.fillStyle=css(rgb);ctx.fillRect(0,0,W,H);
  if(['minbari','vorlon','shadow'].includes(kitId)){
    for(let i=0;i<60;i++){const cx=r()*W,cy=r()*H,rad=30+r()*90,g=ctx.createRadialGradient(cx,cy,0,cx,cy,rad);g.addColorStop(0,css(rgb,1.12,.4));g.addColorStop(1,css(rgb,1,0));ctx.fillStyle=g;ctx.fillRect(cx-rad,cy-rad,2*rad,2*rad);}
    return;
  }
  for(let y=0;y<H;y+=32)for(let x=0;x<W;x+=48){ctx.fillStyle=css(rgb,1+(r()-.5)*.14);ctx.fillRect(x,y,48,32);ctx.fillStyle=css(rgb,.7,.7);ctx.fillRect(x,y,48,1);ctx.fillRect(x,y,1,32);}
  if(kitId==='civil'||kitId==='frontier'){for(const y0 of [H*.2,H*.7]){ctx.fillStyle='#1c1c1a';ctx.fillRect(0,y0,W,36);ctx.fillStyle='rgba(226,180,40,.92)';
    for(let x=-40;x<W;x+=26){ctx.beginPath();ctx.moveTo(x,y0+36);ctx.lineTo(x+13,y0+36);ctx.lineTo(x+49,y0);ctx.lineTo(x+36,y0);ctx.fill();}}
    ctx.fillStyle='rgba(236,232,220,.85)';for(let x=12;x<W;x+=96)ctx.fillRect(x,H*.47,36,9);}
  else if(kitId==='league'){ctx.fillStyle='rgba(30,34,40,.9)';ctx.fillRect(0,H*.4,W,40);ctx.fillStyle='rgba(255,255,255,.9)';ctx.fillRect(0,H*.4+6,W,4);ctx.fillRect(0,H*.4+30,W,4);
    for(let x=0;x<W;x+=64){ctx.fillStyle='rgba(255,255,255,.7)';ctx.fillRect(x+8,H*.4+14,40,12);}}
  else if(kitId==='haven'){for(let i=0;i<30;i++){ctx.strokeStyle='rgba(200,224,240,.35)';ctx.lineWidth=1;const x=r()*W,y=r()*H;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+(r()-.5)*60,y+(r()-.5)*60);ctx.stroke();}}
  for(let i=0;i<W*H/3000;i++){ctx.fillStyle='rgba(40,30,20,.3)';ctx.fillRect(r()*W,r()*H,2+r()*4,1+r()*3);}
};}

// Kit materials, cached per scene and kit. material(name, diffuse, emissive, specular) is the caller's factory.
const cache=new WeakMap();
const ratio=(a,b)=>new Color3(...a.map((v,i)=>Math.min(2,v/Math.max(1,b[i]))));
function packedKit(scene,material,kitId,k){
  const aniso=Math.min(8,scene.getEngine().getCaps().maxAnisotropy||1),seed=kitId.length*7919+kitId.charCodeAt(0)*31;
  const tex=(label,w,h,paint,metres)=>{const t=hullCanvas(scene,kitId+' '+label,w,h,paint,true);t.anisotropicFilteringLevel=aniso;t.uScale=t.vScale=4/metres;return t;};
  const organic=k.form!=='plated',P=k.panel;
  const atlas=organic?organicAtlas(kitId,k,seed):plateAtlas(k.plate,seed,{...P,windowRgb:k.window,patchColors:k.patchColors});
  const metres=organic?(kitId==='shadow'?60:110):40;
  const hullTex=tex('hull atlas',1024,1024,atlas.diffuse,metres),winTex=tex('hull emissive',1024,1024,atlas.emissive,metres);
  const spec=kitId==='minbari'?'#8090a8':kitId==='vorlon'?'#6a6030':kitId==='shadow'?'#302838':'#26282c';
  const mk=(name,t,em,tint,sp=spec)=>{const m=material(kitId+' '+name,'#ffffff','#000000',sp);m.diffuseTexture=t;if(em)m.emissiveTexture=em;if(tint)m.diffuseColor=tint;return m;};
  const hull=mk('hull',hullTex,winTex);
  const accent=mk('accent',hullTex,null,ratio(k.accent,k.plate));
  const collector=mk('collector',hullTex,kitId==='minbari'||kitId==='shadow'?winTex:null,ratio(k.collector,k.plate));
  const trim=mk('trim',tex('trim atlas',512,512,packedTrim(kitId,k.trim,seed+9),16),null,null,kitId==='vorlon'||kitId==='minbari'?'#a09060':'#303030');
  const dark=mk('machinery',organic?hullTex:tex('machinery',512,512,darkPainter(k.dark,seed+13),14),null,organic?ratio(k.dark,k.plate):null,'#18181c');
  if(kitId==='minbari'){hull.specularPower=collector.specularPower=64;}
  if(kitId==='shadow'){hull.specularPower=96;}
  const lamp=(name,em)=>{const m=material(kitId+' '+name,'#000000',em,'#000000');m.disableLighting=true;return m;};
  return {hull,accent,trim,dark,collector,glow:lamp('window lamps',k.glowEm),beacon:lamp('signal lamps',k.beaconEm),bay:lamp('berth glow',k.bayEm)};
}

// Asteroid rock for mining anchors: one canvas per scene, shared by every kit.
export function rockMaterial(scene,material){
  if(!cache.has(scene))cache.set(scene,new Map());const per=cache.get(scene);if(per.has('#rock'))return per.get('#rock');
  const t=hullCanvas(scene,'asteroid rock',512,512,(ctx,W,H)=>{const r=seeded(4242);ctx.fillStyle='rgb(92,84,76)';ctx.fillRect(0,0,W,H);
    for(let i=0;i<900;i++){const cx=r()*W,cy=r()*H,rad=4+r()*40,f=.7+r()*.6;const g=ctx.createRadialGradient(cx,cy,0,cx,cy,rad);
      g.addColorStop(0,css([92,84,76],f,.5));g.addColorStop(1,css([92,84,76],f,0));ctx.fillStyle=g;ctx.fillRect(cx-rad,cy-rad,2*rad,2*rad);}
    for(let i=0;i<W*H/60;i++){ctx.fillStyle=r()<.5?'rgba(150,140,120,.25)':'rgba(30,26,24,.3)';ctx.fillRect(r()*W,r()*H,1+r()*2,1+r()*2);}
    for(let i=0;i<40;i++){ctx.fillStyle='rgba(150,110,70,.18)';ctx.fillRect(r()*W,r()*H,10+r()*40,2+r()*5);}},true);
  t.uScale=t.vScale=.4;
  const m=material('asteroid rock','#ffffff','#000000','#101010');m.diffuseTexture=t;per.set('#rock',m);return m;
}

// Per-port materials: the kit's textured materials re-made under the port's tint and weathering (same textures, no new
// canvases; a StandardMaterial clone would copy its DynamicTextures). Emissive lamps are shared with the kit.
export function portMaterials(scene,material,kitId,variant={},weathering=0){
  const base=kitMaterials(scene,material,kitId),tint=variant.tint||[1,1,1],w=Math.max(0,Math.min(1,weathering||0));
  const t=[tint[0]*(1-.1*w),tint[1]*(1-.13*w),tint[2]*(1-.17*w)];
  if(t.every(v=>Math.abs(v-1)<1e-3))return base;
  const per=cache.get(scene),key=kitId+'|'+t.map(v=>v.toFixed(3)).join(',');
  if(per.has(key))return per.get(key);
  const out={...base};
  // League: one shared kit, two-tone per port. The hull takes a soft wash of the species colour, the accent bands and
  // collector a strong one, the markings trim in between (owner 2026-12-05: one League kit, varied per port).
  const pw=e=>t.map(v=>Math.pow(v,e)),league=kitId==='league';
  const tintOf={hull:league?pw(.5):t,accent:league?pw(3):t,collector:league?pw(3):t,trim:league?pw(1.5):t,dark:league?pw(.3):t};
  for(const n of ['hull','accent','trim','dark','collector']){const src=base[n];if(!src)continue;
    const c=material(src.name+' '+key,'#ffffff','#000000','#000000');c.diffuseTexture=src.diffuseTexture;c.emissiveTexture=src.emissiveTexture;
    c.diffuseColor=src.diffuseColor.multiply(new Color3(...tintOf[n]));c.specularColor=src.specularColor.clone();c.specularPower=src.specularPower;out[n]=c;}
  per.set(key,out);return out;
}
export function kitMaterials(scene,material,kitId){
  if(!cache.has(scene))cache.set(scene,new Map());
  const per=cache.get(scene);if(per.has(kitId))return per.get(kitId);
  const k=KITS[kitId];if(!k)throw new Error('unknown station kit '+kitId);
  if(k.pack){const m=packedKit(scene,material,kitId,k);
    m.blink=t=>{const on=(Math.sin(t*2.4)>.2);m.beacon.emissiveColor=Color3.FromHexString(k.beaconEm).scale(on?1:.18);};
    per.set(kitId,m);return m;}
  const aniso=Math.min(8,scene.getEngine().getCaps().maxAnisotropy||1);
  // Parts write UVs at 1 per 4 m; metres sets how many metres one copy of the texture covers.
  const tex=(label,w,h,paint,metres=4)=>{const t=hullCanvas(scene,kitId+' '+label,w,h,paint,true);t.anisotropicFilteringLevel=aniso;t.uScale=t.vScale=4/metres;return t;};
  const textured=(name,t,spec='#26282c',em)=>{const m=material(kitId+' '+name,'#ffffff','#000000',spec);m.diffuseTexture=t;if(em)m.emissiveTexture=em;return m;};
  const P=k.panel,seed=kitId.length*7919+311;
  const hullA=plateAtlas(k.plate,seed,{...P,windowRgb:k.window,patchRgb:kitId==='drazi'?[132,120,92]:kitId==='earthforce'?[150,150,158]:kitId==='narn'?[118,40,34]:null,windows:P.windows});
  const hull=textured('hull plating',tex('hull plate atlas',1024,1024,hullA.diffuse,kitId==='centauri'?26:44),kitId==='centauri'?'#3a3040':'#26282c',tex('hull windows',1024,1024,hullA.emissive,kitId==='centauri'?26:44));
  let accent;
  if(kitId==='earthforce')accent=textured('accent bands',tex('accent grid',512,512,efAccent(k.accent,seed+5),30),'#22242c');
  else{const a=plateAtlas(k.accent,seed+5,{...P,pw:P.pw,ph:P.ph,seam:P.accentSeam,windows:0,patchRgb:kitId==='drazi'?[96,104,64]:null});accent=textured('accent plating',tex('accent plate atlas',512,512,a.diffuse,24),kitId==='centauri'?'#4a3050':'#22242c');}
  const trim=textured('trim',tex('trim atlas',512,512,trimPainter(kitId,k.trim,seed+9),16),kitId==='centauri'?'#c09040':'#303030');
  if(kitId==='centauri')trim.specularPower=48;
  const dark=textured('machinery',tex('machinery',512,512,darkPainter(k.dark,seed+13),14),'#18181c');
  const collector=kitId==='earthforce'?textured('collector cells',tex('collector cells',256,512,collectorPainter(k.collector,seed+17)),'#202a3c'):accent;
  const glow=material(kitId+' window lamps','#000000',k.glowEm,'#000000');glow.disableLighting=true;
  const beacon=material(kitId+' signal lamps','#000000',k.beaconEm,'#000000');beacon.disableLighting=true;
  const bay=material(kitId+' berth glow','#000000',k.bayEm,'#000000');bay.disableLighting=true;
  const m={hull,accent,trim,dark,collector,glow,beacon,bay};
  if(kitId==='centauri'){
    const b=plateAtlas(k.bronze,seed+21,{...P,pw:64,ph:32,seam:'rgba(90,60,30,.7)',windows:0});
    m.bronze=textured('bronze reception plating',tex('bronze atlas',512,512,b.diffuse,20),'#806040');
    m.glass=material(kitId+' amber gallery glass','#3a2410','#a86a28','#ffffff');
    m.banner=material(kitId+' house banners','#78182a','#1a0306','#202020');
  }
  // Beacons blink slowly (plan 2.5); the caller's animate() drives it.
  m.blink=t=>{const on=(Math.sin(t*2.4)>.2);beacon.emissiveColor=Color3.FromHexString(k.beaconEm).scale(on?1:.18);};
  per.set(kitId,m);
  return m;
}

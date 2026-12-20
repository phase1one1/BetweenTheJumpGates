// Starfury (SA-23E) liveries: materials and texture painters for apps/client/starfury.js.
//   earthforce  light grey hull, blue band edging on the wing/spine plates, the EarthForce seal on the upper centre plate
//               (owner's crested reference frame).
//   psi         Psi Corps special operations: near-black hull, thin silver-white plate outlines, the white Psi Corps symbol
//               on the upper centre plate, a small registry ("X-0083") on the port upper wing, a faint gold-green insignia
//               on the starboard upper wing (owner's black reference frame).
// The wing skins are mapped "unfolded": u runs along the span (s, metres from the centreline, measured along the wing
// plates past the root kink), v runs along the hull (z, metres). PLAN describes that planform and is shared by the
// geometry and the painters, so painted plate edges land on the modelled plate edges.
import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
import {canvasTexture,scratchLayer,blurLayer} from './hull-canvas.js';
import {paintEarthForceEmblem} from './earthforce-markings.js';

// Planform (metres). Upper and lower wings are mirror images. The centre plate spans |s| <= ROOT; each wing plate runs
// from the root kink to SMAX, just inside the engine pod casing.
const ARM_DX=3.7,ARM_DY=3.1,ARM_LEN=Math.hypot(ARM_DX,ARM_DY);
export const PLAN=Object.freeze({
  root:1.55,plateY:1.45,armDx:ARM_DX,armDy:ARM_DY,armLen:ARM_LEN,smax:1.55+ARM_LEN-.65,thick:.16,
});
const lerp=(a,b,t)=>a+(b-a)*t;
// One continuous chevron over centre plate and wings (both owner frames): leading edge 2.25 on the centreline to 0.5 at
// the tips, trailing edge -1.7 to -2.85 (jhs_top, pod length 118 px = 5.1 m, gives 0.5 and -2.8 at the tips).
export function planFront(s){return 2.25-1.75*Math.min(Math.abs(s),PLAN.smax)/PLAN.smax;}
export function planBack(s){return -1.7-1.15*Math.min(Math.abs(s),PLAN.smax)/PLAN.smax;}

// Skin atlas: 1024 x 512 px over s in [-SA, SA] and z in [ZMIN, ZMAX], the same 88 px per metre both ways.
export const SKIN={sa:5.8,zmin:-3.4,zmax:2.4,w:1024,h:512};
export const skinUV=(s,z)=>[(s+SKIN.sa)/(2*SKIN.sa),(z-SKIN.zmin)/(SKIN.zmax-SKIN.zmin)];
const PX=SKIN.w/(2*SKIN.sa);
const X=s=>(s+SKIN.sa)*PX,Y=z=>(SKIN.zmax-z)*PX;   // canvas top is v=1 (forward)

function seeded(seed){return ()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);}
const rgbOf=([r,g,b],f,a=1)=>'rgba('+[r,g,b].map(c=>Math.round(Math.max(0,Math.min(255,c*f)))).join(',')+','+a+')';

// Weathered plating in a rectangle: stacked plate columns broken at random into plates of one to three rows, thin
// low-contrast seams, fine mottling blurred once as a layer, and soft grime (lesson 1 of the ship brief).
function plating(ctx,[x0,y0,W,H],rgb,seed,col=64,grime=.08,wrap=false){
  const r=seeded(seed),row=col/2,mott=scratchLayer(ctx.canvas.width,ctx.canvas.height),m=mott.ctx,seams=[];
  for(let x=x0;x<x0+W;x+=col)for(let y=y0;y<y0+H;){
    const h=Math.min(y0+H-y,row*(1+Math.floor(r()*3))),split=r()<.3,half=col/2;
    for(const [px,pw] of split?[[x,half],[x+half,half]]:[[x,col]]){
      const f=1+(r()-.5)*.09;ctx.fillStyle=rgbOf(rgb,f);ctx.fillRect(px,y,pw,h);
      for(let i=0;i<pw*h/60;i++){const sz=1+r()*2.5;m.fillStyle=rgbOf(rgb,f*(1+(r()-.6)*.16),.35);m.fillRect(px+r()*pw,y+r()*h,sz*1.4,sz);}
      seams.push([rgbOf(rgb,f*.72),px,y,pw,1.5],[rgbOf(rgb,f*.72),px,y,1.5,h]);
      if(r()<.15)seams.push([rgbOf(rgb,f*.86,.8),px+5+r()*(pw-14),y+4,3+r()*5,2]);   // small hatch or fastener
    }
    y+=h;
  }
  blurLayer(ctx,mott,1.2);
  for(const [c,...rect] of seams){ctx.fillStyle=c;ctx.fillRect(...rect);}
  for(let i=0;i<W*H/2600;i++){
    const cx=x0+r()*W,cy=y0+r()*H,rad=(10+r()*20),sy=.45+r()*.4;
    for(const ox of wrap?[-W,0,W]:[0])for(const oy of wrap?[-H,0,H]:[0]){
      const g=ctx.createRadialGradient(cx+ox,cy+oy,0,cx+ox,cy+oy,rad);
      g.addColorStop(0,'rgba(18,18,18,'+grime+')');g.addColorStop(1,'rgba(18,18,18,0)');
      ctx.save();ctx.translate(cx+ox,cy+oy);ctx.scale(1,sy);ctx.translate(-cx-ox,-cy-oy);
      ctx.fillStyle=g;ctx.fillRect(cx+ox-rad,cy+oy-rad,2*rad,2*rad);ctx.restore();
    }
  }
}

// Plate outlines in canvas pixels (convex polygons).
const R=PLAN.root,SM=PLAN.smax,zb=planBack;
const PANELS=[
  [[-R,planFront(R)],[0,planFront(0)],[R,planFront(R)],[R,zb(R)],[0,zb(0)],[-R,zb(R)]],
  [[R,planFront(R)],[SM,planFront(SM)],[SM,zb(SM)],[R,zb(R)]],
  [[-SM,planFront(SM)],[-R,planFront(R)],[-R,zb(R)],[-SM,zb(SM)]],
].map(poly=>poly.map(([s,z])=>[X(s),Y(z)]));
// The whole chevron, for the EarthForce edge bands.
const CHEVRON=[[-SM,planFront(SM)],[0,planFront(0)],[SM,planFront(SM)],[SM,zb(SM)],[0,zb(0)],[-SM,zb(SM)]].map(([s,z])=>[X(s),Y(z)]);
// Inward offset of a simple polygon by d pixels (edge lines moved in, neighbours intersected at mitres).
function inset(pts,d){
  const n=pts.length,area=pts.reduce((a,p,i)=>{const q=pts[(i+1)%n];return a+p[0]*q[1]-q[0]*p[1];},0),sg=area>0?1:-1;
  const lines=pts.map((p,i)=>{const q=pts[(i+1)%n],dx=q[0]-p[0],dy=q[1]-p[1],l=Math.hypot(dx,dy),nx=-dy/l*sg,ny=dx/l*sg;
    return [[p[0]+nx*d,p[1]+ny*d],[dx,dy]];});
  return lines.map((L1,i)=>{const L0=lines[(i+n-1)%n],[p,u]=L0,[q,w]=L1,den=u[0]*w[1]-u[1]*w[0];
    const t=((q[0]-p[0])*w[1]-(q[1]-p[1])*w[0])/den;return [p[0]+u[0]*t,p[1]+u[1]*t];});
}
const trace=(ctx,pts)=>{pts.forEach(([x,y],i)=>ctx[i?'lineTo':'moveTo'](x,y));ctx.closePath();};
function band(ctx,poly,from,to,color){
  ctx.beginPath();trace(ctx,inset(poly,from));trace(ctx,inset(poly,to).reverse());ctx.fillStyle=color;ctx.fill('evenodd');
}
// Dark slots along the leading edge of each wing plate (owner frames: a row of black dashes behind the edge).
function slots(ctx,color){
  ctx.fillStyle=color;
  for(const sg of [-1,1])for(let s=R+.45;s<SM-.5;s+=.62){
    const z=planFront(s)-.32;ctx.fillRect(Math.min(X(sg*s),X(sg*(s+.42))),Y(z),Math.abs(.42*PX),.07*PX);
  }
}

// EarthForce seal (owner frame): gold rim, white lettering band, gold ring, blue field with the EarthForce emblem.
function seal(ctx,cx,cy,r){
  const ring=(rad,c)=>{ctx.beginPath();ctx.arc(cx,cy,rad,0,Math.PI*2);ctx.fillStyle=c;ctx.fill();};
  ring(r,'#c9a640');ring(r*.93,'#e6e8ea');
  ctx.fillStyle='#2a3550';for(let a=0;a<Math.PI*2;a+=.16){if(Math.abs(a-Math.PI*1.5)<.5)continue;
    ctx.fillRect(cx+Math.cos(a)*r*.8-1.5,cy+Math.sin(a)*r*.8-1.5,3,3);}            // lettering, too small to read
  ring(r*.7,'#c9a640');ring(r*.65,'#3a68b4');
  ctx.save();ctx.translate(cx,cy);const k=r*1.1/220;ctx.scale(k,k);paintEarthForceEmblem(ctx,[-110,-60,220,120]);ctx.restore();
}
// Psi Corps symbol: the stylised psi as the owner's frame shows it, a closed loop toward the nose whose two ends run aft
// and flare outward into feet. White with a thin grey edge.
function psiSymbol(ctx,cx,cy,r){
  ctx.save();ctx.translate(cx,cy);
  const R0=r*.6,c=-r*.2,a0=Math.PI*2/3,ex=R0*Math.cos(Math.PI/3),ey=c+R0*Math.sin(Math.PI/3);
  const path=()=>{ctx.beginPath();ctx.moveTo(-r*.8,r*.5);ctx.quadraticCurveTo(-ex,r*.62,-ex,ey);
    ctx.arc(0,c,R0,a0,a0+Math.PI*5/3);ctx.quadraticCurveTo(ex,r*.62,r*.8,r*.5);};
  ctx.lineCap='round';ctx.lineJoin='round';
  path();ctx.strokeStyle='#6f7377';ctx.lineWidth=r*.36;ctx.stroke();
  path();ctx.strokeStyle='#eef0f2';ctx.lineWidth=r*.27;ctx.stroke();
  ctx.restore();
}
function insignia(ctx,cx,cy,w){
  ctx.save();ctx.translate(cx,cy);ctx.strokeStyle='rgba(150,160,70,.75)';ctx.lineWidth=2;ctx.lineJoin='round';
  ctx.beginPath();ctx.moveTo(-w*.5,w*.12);ctx.lineTo(-w*.2,-w*.16);ctx.lineTo(w*.5,-w*.16);ctx.lineTo(w*.22,w*.12);ctx.closePath();ctx.stroke();
  ctx.beginPath();ctx.moveTo(-w*.3,w*.06);ctx.lineTo(-w*.1,-w*.08);ctx.lineTo(w*.3,-w*.08);ctx.stroke();
  ctx.restore();
}

const LIVERIES={
  earthforce:{hull:[170,173,175],dark:'#3b3f43',frame:'#2e3134',
    skin(ctx,upper){
      plating(ctx,[0,0,SKIN.w,SKIN.h],[176,179,181],upper?11:23,40,.07);
      band(ctx,CHEVRON,0,.26*PX,'#2f5fb4');band(ctx,CHEVRON,.26*PX,.3*PX,'#e2e5e8');
      for(const p of PANELS)band(ctx,p,0,.05*PX,'#2f5fb4');            // thin blue lines along the kinks
      slots(ctx,'#202326');
      if(upper)seal(ctx,X(0),Y(.1),1.5*PX);
    }},
  psi:{hull:[46,48,51],dark:'#1c1d1f',frame:'#26282a',
    skin(ctx,upper){
      plating(ctx,[0,0,SKIN.w,SKIN.h],[40,42,45],upper?31:43,40,.1);
      for(const p of PANELS)band(ctx,p,.08*PX,.13*PX,'#d4d8dc');
      slots(ctx,'#0e0f10');
      if(!upper)return;
      psiSymbol(ctx,X(0),Y(.15),1.05*PX);
      // Registry on the port (-X) upper wing, reading from behind (text up = forward).
      ctx.save();ctx.translate(X(-3.55),Y(-.55));ctx.fillStyle='#e4e7ea';ctx.font='bold '+Math.round(.36*PX)+'px sans-serif';
      ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('X-0083',0,0);ctx.restore();
      insignia(ctx,X(2.9),Y(-.15),1.25*PX);
    }},
};
export const LIVERY_IDS=Object.freeze(Object.keys(LIVERIES));

const finishes=new WeakMap();
// Materials for one livery, cached per scene (shared by every Starfury of that livery; never disposed with a hull).
export function starfuryFinishes(scene,livery){
  const id=Object.hasOwn(LIVERIES,livery)?livery:'earthforce',L=LIVERIES[id];
  if(!finishes.has(scene))finishes.set(scene,new Map());
  const cache=finishes.get(scene);if(cache.has(id))return cache.get(id);
  const tag='Starfury '+id+' ';
  const mat=(label,{tex,color,spec=.12,power=24,emissive}={})=>{
    const m=new StandardMaterial(tag+label,scene);
    if(tex)m.diffuseTexture=tex;if(color)m.diffuseColor=Color3.FromHexString(color);
    m.specularColor=new Color3(spec,spec,spec);m.specularPower=power;
    m.backFaceCulling=false;m.twoSidedLighting=true;
    if(emissive){m.emissiveColor=Color3.FromHexString(emissive);m.diffuseColor=Color3.Black();m.disableLighting=true;}
    return m;
  };
  const tex=(label,w,h,paint,wrap=true)=>canvasTexture(scene,tag+label,w,h,paint,wrap);
  const materials={
    hull:mat('hull plating',{tex:tex('hull panels',512,512,(ctx,W,H)=>plating(ctx,[0,0,W,H],L.hull,7,64,.08,true))}),
    upper:mat('upper wing skin',{tex:tex('upper skin',SKIN.w,SKIN.h,ctx=>L.skin(ctx,true),false)}),
    lower:mat('lower wing skin',{tex:tex('lower skin',SKIN.w,SKIN.h,ctx=>L.skin(ctx,false),false)}),
    // Wing girders: open box trusses under each plate, dark slots between lighter ribs (kit photos jb_fguns, jhs_frt).
    // Wing undersides and spars: plated, a step darker than the hull, with a few recessed panels.
    girder:mat('wing spar plating',{tex:tex('spar plates',256,128,(ctx,W,H)=>{
      plating(ctx,[0,0,W,H],L.hull.map(c=>c*.78),17,64,.06,true);
      for(const x of [30,150]){ctx.fillStyle=rgbOf(L.hull,.5);ctx.fillRect(x,40,70,48);ctx.fillStyle=rgbOf(L.hull,.92);ctx.fillRect(x,88,70,2);}
    })}),
    dark:mat('dark metal',{color:L.dark,spec:.18,power:32}),
    // Bell throats: dark metal with lighter ring ribs (the lathe maps v along the bell, a few ribs per bell).
    throat:mat('bell throat',{tex:tex('throat ribs',32,64,(ctx,W,H)=>{
      ctx.fillStyle='#1a1b1d';ctx.fillRect(0,0,W,H);ctx.fillStyle='#4a4d51';for(let y=0;y<H;y+=16)ctx.fillRect(0,y,W,4);
    }),spec:.25,power:32}),
    // Nose frame bars: hull tone, a little darker.
    frame:mat('nose frame',{color:'#'+L.hull.map(c=>Math.round(c*.62).toString(16).padStart(2,'0')).join('')}),
    // Canopy: dark glass panes in a faceted frame (each facet quad maps the whole texture).
    glass:mat('canopy',{tex:tex('canopy panes',64,64,(ctx,W,H)=>{
      ctx.fillStyle=L.frame;ctx.fillRect(0,0,W,H);
      const g=ctx.createLinearGradient(0,0,W,H);g.addColorStop(0,'#141a1f');g.addColorStop(1,'#07090b');
      ctx.fillStyle=g;ctx.fillRect(2,2,W-4,H-4);
    },false),spec:.35,power:64}),
    glow:mat('engine glow',{emissive:'#a8dcff'}),
  };
  cache.set(id,materials);return materials;
}

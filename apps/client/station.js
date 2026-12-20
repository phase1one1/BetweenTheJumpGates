import {babylonBow,babylonDeck,babylonKeel,babylonProng} from '../../packages/sim/station-bodies.mjs';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData.js';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {CreateCylinder} from '@babylonjs/core/Meshes/Builders/cylinderBuilder.js';
import {CreateSphere} from '@babylonjs/core/Meshes/Builders/sphereBuilder.js';
import {civilExterior} from './civil-ships.js';
import {blurLayer,canvasTexture as hullCanvas,scratchLayer} from './hull-canvas.js';

// Babylon 5, rebuilt 2026-12-04 from the owner-approved canon references only: babylon5-side-01 (PTEN/Warner CGI
// orthographic, the master for layout), babylon5-3q-01 (drum surface, colours, bay end) and the approved bay, arm and
// 3q close-ups (hatch cross, saw-tooth arm edge, sphere checker, plan widths). Units are the sim's station units
// (the caller scales by babylonScale = 12); local +Z runs to the docking aperture, the drum node spins about Z.
//
// Measured on side-01 (1000 x 340, bay end right). The station runs from x = 12 (tail cap) to x = 935 (bay face),
// 923 px = 196.4 units (sim -108 .. 88.4), so 0.2128 u/px and z = -108 + (x - 12) * 0.2128. Radii are half the
// silhouette height about the axis row y = 174.5. Drum radii are scaled by K = 1.08 so the drum fills the sim's
// collision envelope (the sim drum is about 8 % fatter than side-01); tail radii match the sim as measured.
//
// | part                     | side-01 x px     | z (units)        | radius / height px -> units     | sim body        |
// | tail end cap             | 12-20            | -108 .. -106.4   | 16.5 -> 3.5                      | r 5.8 envelope  |
// | tail cylinder            | 20-55            | -106.4 .. -99.1  | 26.5 -> 5.65                     | r 5.8           |
// | machinery section        | 55-135           | -99.1 .. -82     | 19.5 -> 4.15                     | r 4.5           |
// | rust ring (tan rim)      | 138-152          | -80.6 .. -77.7   | 41.5 -> 8.85                     | r 8.6           |
// | ring hub (grey)          | 152-180          | -77.7 .. -71.4   | 35 -> 7.4                        | r 8.6           |
// | lattice spine            | 180-308          | -71.4 .. -45     | 22.5 -> 4.8 (bars), core 3.4     | r 4.8           |
// | neck collar and cone     | 308-372          | -45 .. -31.4     | lower edge 23 -> 47 px: 5.0-8.8  | r 6.6 / 9       |
// | dorsal neck hood         | 330-400          | -40.3 .. -28.6   | top 42 -> 75 px: 9.0-16.1        | strut y 6-15    |
// | rust band                | 372-385          | -31.4 .. -28.6   | 49 -> 10.4                       | r 9 / 11.4      |
// | rear section (static)    | 385-545          | -28.6 .. 5.4     | 47 -> 10.1 (x K 10.9)            | r 11.4 / 10.7   |
// | fins, 3 a side, up+down  | 416-439/459-478/502-520 | -19.6/-10.9/-1.8 | tip 150 px -> 32; width 30 px (6.4) at 16.7 up, 11 px (2.3) at 31 | x 12, z -19/-9.8/-.6 |
// | fin boom (pod)           | 370-545          | -31.8 .. 6.8     | +-17 px -> +-3.6 high            | 3.4 x 7 x 37    |
// | drum, mid (rotating)     | 545-722          | 5.4 .. 42.5      | 46.5 -> 9.9 (x K 10.7)           | 11.8 / 11.1     |
// | rib rings                | 582, 632, 722-740| 13.3, 23.9, 42-45| +3 px proud                      |                 |
// | broad lavender band      | 590-632          | 13.3 .. 23.9     |                                  |                 |
// | forward wide section     | 740-790          | 45 .. 57         | 53.5 -> 11.4 (x K 12.3)          | r 12.3          |
// | toothed gap ring         | 790-800          | 57 .. 59.2       |                                  | r 11            |
// | front dome (rotating)    | 800-844          | 59.2 .. 68.4     | 44.5 -> 23.5 px: 10.2-5.4 (x K)  | babylonBow.dome |
// | dome checker band        | (polish review)  | 60.5 .. 64.8     | 3 rows over 4.5 u arc, 40 around (about 1.5 u) | |
// | neck                     | 844-860          | 68.4 .. 72.6     | 20 px -> 4.4                     | babylonBow.neck |
// | command sphere           | 860-924          | 72.6 .. 83.3     | 32.5 px -> 6.9 (sim 7.2)         | babylonBow.sphere |
// | gear rim and bay face    | 924-935          | 83.3 .. 88.4     | rim 6.2; wide chamfered hatch   | rim, disc, hub  |
// | six red cobra bays       | 546-558 ... 660-672 | 6.9 .. 31.1, pitch 4.9, 2.9 long | y 55.5-73.5 px -> 12.8-16.9 (x K) | strut y 13.8-15.8 |
// | dorsal spine top         | y 101 px         | -28.6 .. 57      | 73.5 -> 15.6 (x K 16.9)          | strut top 15.8  |
// | docking arm and prongs   | 700-975          | 38 .. 97         | 15.8 at the spine to 8 at the tip| babylonDeck/Prong |
// | arm keel wall (pylon)    | (approved-bay-01)| 70 .. 78         | y 4 .. 11.2 (7.2 tall), 2.4 wide | babylonKeel     |
//
// The sim bodies (station-bodies.mjs) were moved to these canon numbers on 2026-12-04 (owner): bow dome, neck,
// sphere, arm and prongs. The rendered hatch sits within the sim's hub and front plane. The lining and docking
// approach use the sim dimensions, as do the fin booms at x 12 (approved-3q-02 suggests about 14).
// Inferred: plan widths (cobra cubes 3.2 wide, arm 6-13 wide, hood 3.2-7.6, boom 3.4) from approved-3q-02; the rear-section lavender bands (hidden behind the booms in side-01) from 3q-01; the hatch cross,
// gear rim and arm saw-tooth from approved-bay-01 and arm-01. Colours: side-01 and 3q-01 only.
const K=1.08;
const seeded=seed=>()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);

// Shared hull-canvas painter (CPU scratch canvas, one copy into the texture), wrapped, with the station's anisotropy.
function canvasTexture(scene,label,w,h,paint){
  const tex=hullCanvas(scene,label,w,h,paint,true);
  tex.anisotropicFilteringLevel=Math.min(8,scene.getEngine().getCaps().maxAnisotropy||1);
  return tex;
}
const css=([r,g,b],f=1,a=1)=>'rgba('+[r,g,b].map(c=>Math.round(Math.max(0,Math.min(255,c*f)))).join(',')+','+a+')';
// Stacked plate columns with random breaks (no brick rows), tones +-5 %, fine mottling on its own layer, thin seams.
function plates(ctx,mott,seams,r,[x0,y0,w,h],rgb,pw,ph,seam){
  for(let x=x0;x<x0+w;x+=pw)for(let y=y0;y<y0+h;){
    const rows=1+Math.floor(r()*3),ch=Math.min(ph*rows,y0+h-y),split=r()<.3;
    for(const [px,cw] of split?[[x,pw/2],[x+pw/2,pw/2]]:[[x,pw]]){
      const f=1+(r()-.5)*.1;ctx.fillStyle=css(rgb,f);ctx.fillRect(px,y,cw,ch);
      for(let i=0;i<cw*ch/70;i++){const s=1+r()*2.5;mott.fillStyle=css(rgb,f*(1+(r()-.55)*.12),.12);mott.fillRect(px+r()*cw,y+r()*ch,s*1.4,s);}
      if(r()<.1)seams.push([css(rgb,f*.9,.6),px+3+r()*cw*.5,y+3,cw*.3,Math.max(2,ch*.3)]);
      seams.push([seam,px,y,cw,1],[seam,px,y,1,ch]);
    }
    y+=ch;
  }
}
function finish(ctx,mott,seams,W,H,r,grime){
  ctx.save();ctx.globalAlpha=.6;blurLayer(ctx,mott,1);ctx.restore();
  for(const [c,...rect] of seams){ctx.fillStyle=c;ctx.fillRect(...rect);}
  for(let i=0;i<W*H/9000;i++){
    const cx=r()*W,cy=r()*H,rad=10+r()*26,g=ctx.createRadialGradient(cx,cy,0,cx,cy,rad);
    g.addColorStop(0,'rgba(30,30,34,'+grime+')');g.addColorStop(1,'rgba(30,30,34,0)');
    ctx.fillStyle=g;ctx.fillRect(cx-rad,cy-rad,2*rad,2*rad);
  }
}
const layer=(W,H)=>scratchLayer(W,H).ctx;
function plating(rgb,seed,{pw=64,ph=32,seam,grime=.05}={}){
  return (ctx,W,H)=>{
    const r=seeded(seed),mott=layer(W,H),seams=[];
    plates(ctx,mott,seams,r,[0,0,W,H],rgb,pw,ph,seam??css(rgb,.72));
    finish(ctx,mott,seams,W,H,r,grime);
  };
}
// Canon colours, sampled on side-01 and checked against 3q-01 (lit faces).
const GREY=[174,174,178],LAV=[128,130,204],DARK=[64,66,72],PALE=[150,160,188],WHITE=[206,206,214];
const LINE='rgba(236,238,246,.42)',LAVLINE='rgba(232,232,255,.45)';
// Drum atlas: rows follow arc length along the lathe profile; each zone has a tag:
// g grey, s grey with lavender strips and window rails, L lavender, M grey with a crenellated lavender belt,
// c lavender/white checker, d dark machinery, P pale blue-grey. One quarter turn per 512 px (uRep 4).
function atlasPainter(zones,pxU,pxV,seed){
  return (ctx,W,H)=>{
    const r=seeded(seed),mott=layer(W,H),seams=[];
    const LAVS='LcFkmGB',fine=t=>LAVS.includes(t)?[Math.round(.85*pxU),Math.round(.55*pxV)]:[Math.round(1.2*pxU),Math.round(.8*pxV)];
    const base={g:GREY,s:GREY,M:GREY,R:GREY,L:LAV,c:LAV,F:LAV,k:LAV,B:LAV,m:LAV,G:LAV,d:DARK,P:PALE};
    for(const z of zones)plates(ctx,mott,seams,r,[0,z.y0,W,z.y1-z.y0],base[z.tag],...fine(z.tag),z.tag==='F'?'rgba(238,240,252,.9)':LAVS.includes(z.tag)?'rgba(150,152,166,.9)':z.tag==='d'?'rgba(30,32,36,.6)':'rgba(132,134,142,.55)');
    // Each lavender panel gets a grey seam on its far edges too (3q-01: a crisp grid of small panels).
    for(const z of zones)if(LAVS.includes(z.tag)){const [a,b]=fine(z.tag);ctx.fillStyle=z.tag==='F'?'rgba(238,240,252,.7)':'rgba(150,152,166,.55)';
      for(let x=a-1;x<W;x+=a)ctx.fillRect(x,z.y0,1,z.y1-z.y0);for(let y=z.y0+b-1;y<z.y1;y+=b)ctx.fillRect(0,y,W,1);}
    const crenel=(y,dir,depth)=>{ // lavender steps into a grey zone from edge y, growing in direction dir
      for(let x=0;x<W;){const w=Math.round((.8+r()*1.8)*pxU),d=[0,.5,1,1.5][Math.floor(r()*4)]*depth;
        if(d>0){ctx.fillStyle=css(LAV,1+(r()-.5)*.08);ctx.fillRect(x,dir>0?y:y-d,w,d);seams.push([LAVLINE,x,dir>0?y+d:y-d,w,1]);}x+=w;}
    };
    for(const z of zones){
      const h=z.y1-z.y0;
      if(z.tag==='G'){ // even lavender panel grid, no light/dark plate variation (dome outside the checker band)
        const [a,b]=fine('G');ctx.fillStyle=css(LAV);ctx.fillRect(0,z.y0,W,h);ctx.fillStyle='rgba(150,152,166,.55)';
        for(let x=a-1;x<W;x+=a)ctx.fillRect(x,z.y0,1,h);for(let y=z.y0+b-1;y<z.y1;y+=b)ctx.fillRect(0,y,W,1);
      }
      // Fine darker detailing (approved-bay-01: small blue-violet blocks on the lavender, a few dark plates on grey).
      const dots='LFkGB'.includes(z.tag)?W*h/1400:'gsMR'.includes(z.tag)?W*h/2200:0;
      for(let i=0;i<dots;i++){const w=(.25+r()*.7)*pxU,hh=(.2+r()*.5)*pxV;
        ctx.fillStyle=z.tag==='L'||z.tag==='c'?'rgba(84,86,170,.55)':'rgba(96,98,108,.5)';ctx.fillRect(r()*W,z.y0+r()*(h-hh),w,hh);}
      if(z.tag==='s'){
        for(const q of [.1]){ // one narrow longitudinal lavender strip a quarter turn (side-01 mid drum is mostly grey)
          const sw=Math.round(.8*pxU),x=Math.round(q*W);
          ctx.fillStyle=css(LAV);ctx.fillRect(x,z.y0,sw,h);
          seams.push([LAVLINE,x,z.y0,1,h],[LAVLINE,x+sw,z.y0,1,h]);
        }
        const rail=Math.round(.38*W); // dark window rail with small pale windows
        ctx.fillStyle='rgba(38,40,46,.9)';ctx.fillRect(rail,z.y0,5,h);
        ctx.fillStyle='rgba(236,232,206,.85)';for(let y=z.y0+3;y<z.y1-3;y+=9)if(r()<.7)ctx.fillRect(rail+1.5,y,2,3);
      }
      if(z.tag==='M'){
        const mid=z.y0+h*.5,half=h*.22;ctx.fillStyle=css(LAV);ctx.fillRect(0,mid-half,W,2*half);
        crenel(mid-half,-1,.9*pxV);crenel(mid+half,1,.9*pxV);
      }
      if(z.tag==='R'){ // grey with scattered framed lavender blocks, about 15 % (round-8 review: canon drum is mostly grey)
        const cw=W/5,chh=Math.round(2.8*pxV),inset=.45;
        for(let y=z.y0;y<z.y1;y+=chh)for(let x=0;x<W;x+=cw){if(r()>.24)continue;
          const x0=x+inset*pxU,y0=y+inset*pxV,w=cw-2*inset*pxU,hh=Math.min(chh,z.y1-y)-2*inset*pxV;if(hh<4)continue;
          ctx.fillStyle=css(LAV,1+(r()-.5)*.06);ctx.fillRect(x0,y0,w,hh);ctx.fillStyle='rgba(150,152,166,.6)';
          for(let gx=x0;gx<x0+w;gx+=.85*pxU)ctx.fillRect(gx,y0,1,hh);for(let gy=y0;gy<y0+hh;gy+=.55*pxV)ctx.fillRect(x0,gy,w,1);}
      }
      if(z.tag==='k'){ // low-contrast checker: pale lavender squares on lavender, about 1.6 u (command sphere band)
        const sq=Math.round(1.8*pxU),sv=Math.round(1.8*pxV);
        for(let y=z.y0,row=0;y<z.y1;y+=sv,row++)for(let x=0,col=0;x<W;x+=sq,col++)if((row+col)%2){
          ctx.fillStyle=css([170,172,224],1+(r()-.5)*.05);ctx.fillRect(x,y,sq,Math.min(sv,z.y1-y));}
      }
      if(z.tag==='B'){ // dome checker band, same colours: 3 rows tall, 10 squares a quarter turn (40 around, about
        // 1.5 u at the band's mean radius of 9.7; an even count keeps the checker unbroken at the atlas wrap, uRep 4).
        const cols=10,rows=3;
        for(let row=0;row<rows;row++)for(let col=0;col<cols;col++)if((row+col)%2){
          const x0=Math.round(col*W/cols),x1=Math.round((col+1)*W/cols),y0=z.y0+Math.round(row*h/rows),y1=z.y0+Math.round((row+1)*h/rows);
          ctx.fillStyle=css([170,172,224],1+(r()-.5)*.05);ctx.fillRect(x0,y0,x1-x0,y1-y0);}
      }
      if(z.tag==='m'){ // fine maze texture (approved-bay-01)
        ctx.fillStyle='rgba(84,86,166,.75)';
        for(let i=0;i<W*h/700;i++){const x=r()*W,y=z.y0+r()*h,l=(.4+r()*1.2)*pxU;if(r()<.5)ctx.fillRect(x,y,l,2);else ctx.fillRect(x,y,2,Math.min(l*pxV/pxU,z.y1-y));}
      }
      if(z.tag==='c'){
        const sq=Math.round(1.05*pxU),sv=Math.round(1.05*pxV);
        for(let y=z.y0,row=0;y<z.y1;y+=sv,row++)for(let x=0,col=0;x<W;x+=sq,col++)if((row+col)%2){
          ctx.fillStyle=css(WHITE,1+(r()-.5)*.06);ctx.fillRect(x,y,sq,Math.min(sv,z.y1-y));
          seams.push(['rgba(120,122,160,.45)',x,y,sq,1]);
        }
      }
    }
    // Stepped lavender edges where a lavender band meets grey (3q-01 shows these on every band).
    for(let i=1;i<zones.length;i++){
      const a=zones[i-1],b=zones[i],grey=t=>'gsMR'.includes(t);
      if(a.tag==='L'&&grey(b.tag))crenel(b.y0,1,.8*pxV);
      if(b.tag==='L'&&grey(a.tag))crenel(a.y1,-1,.8*pxV);
    }
    finish(ctx,mott,seams,W,H,r,.045);
  };
}
function finPainter(ctx,W,H){
  // Dark blue collector panel with a darker frame and lighter mottled cells (side-01 fins: 20,65,114 to 28,72,128).
  const r=seeded(611);
  ctx.fillStyle='rgb(14,30,58)';ctx.fillRect(0,0,W,H);
  const cw=W/4,chh=H/40;
  for(let y=4;y<H-4;y+=chh)for(let x=6;x<W-6;x+=cw){
    const t=r();ctx.fillStyle='rgb('+Math.round(22+t*16)+','+Math.round(62+t*30)+','+Math.round(116+t*36)+')';
    ctx.fillRect(x+1,y+1,cw-2,chh-2);
    for(let k=0;k<6;k++){ctx.fillStyle='rgba(70,120,180,.35)';ctx.fillRect(x+r()*cw,y+r()*chh,2,2);}
  }
}

// Geometry is accumulated straight into one vertex buffer per (frame, material).
function makeBuilder(scene){
  const frames=new Map();
  const group=(frame,mat)=>{
    if(!frames.has(frame))frames.set(frame,new Map());
    const m=frames.get(frame);if(!m.has(mat))m.set(mat,{p:[],n:[],uv:[],i:[]});return m.get(mat);
  };
  const vert=(g,p,n,uv)=>{g.p.push(...p);g.n.push(...n);g.uv.push(...uv);return g.p.length/3-1;};
  // Babylon's face normal is (p1-p2) x (p3-p2); wind each triangle so it agrees with the wanted outward normal.
  const faceN=(g,a,b,c)=>{const P=g.p,ax=P[3*a]-P[3*b],ay=P[3*a+1]-P[3*b+1],az=P[3*a+2]-P[3*b+2],
    cx=P[3*c]-P[3*b],cy=P[3*c+1]-P[3*b+1],cz=P[3*c+2]-P[3*b+2];return [ay*cz-az*cy,az*cx-ax*cz,ax*cy-ay*cx];};
  const dot=(u,v)=>u[0]*v[0]+u[1]*v[1]+u[2]*v[2];
  function quadIdx(g,a,b,c,d,out){
    const n1=faceN(g,a,b,c),n2=faceN(g,a,c,d),n=dot(n1,n1)>dot(n2,n2)?n1:n2;
    if(dot(n,out)>=0)g.i.push(a,b,c,a,c,d);else g.i.push(a,c,b,a,d,c);
  }
  // Bow-facing plate with flat lighting and the same world-space UV scale as the box plating.
  function frontPlate(frame,mat,[a,b,c,d]){
    const u=b.map((v,i)=>v-a[i]),v=d.map((v,i)=>v-a[i]);
    const cross=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
    const length=Math.hypot(...cross),n=cross.map(v=>v/length*(cross[2]<0?-1:1));
    const s=Math.hypot(...u)/2,t=Math.hypot(...v)/2;
    const uv=[[0,0],[s,0],[s,t],[0,t]],g=group(frame,mat);
    const indices=[a,b,c,d].map((point,i)=>vert(g,point,n,uv[i]));
    quadIdx(g,...indices,n);
  }
  // Six-faced solid from corner(sx,sy,sz) (signs +-1); flat-shaded faces, UVs in world units / tile.
  // open: leave out the sy = -1 face (a radial block's inner end, when it is buried in the hull).
  function hexa(frame,mat,corner,tile=2,open=false){
    const g=group(frame,mat),C={};let cx=0,cy=0,cz=0;
    for(const sx of [-1,1])for(const sy of [-1,1])for(const sz of [-1,1]){const v=corner(sx,sy,sz);C[sx+','+sy+','+sz]=v;cx+=v[0]/8;cy+=v[1]/8;cz+=v[2]/8;}
    const faces=[];
    for(const s of [-1,1]){
      faces.push([[s,-1,-1],[s,1,-1],[s,1,1],[s,-1,1]],[[-1,s,-1],[1,s,-1],[1,s,1],[-1,s,1]],[[-1,-1,s],[1,-1,s],[1,1,s],[-1,1,s]]);
    }
    for(const f of faces){
      if(open&&f.every(k=>k[1]===-1))continue;
      const q=f.map(k=>C[k.join(',')]);
      const d1=q[2].map((v,i)=>v-q[0][i]),d2=q[3].map((v,i)=>v-q[1][i]);
      let n=[d1[1]*d2[2]-d1[2]*d2[1],d1[2]*d2[0]-d1[0]*d2[2],d1[0]*d2[1]-d1[1]*d2[0]];
      const fc=[0,1,2].map(i=>(q[0][i]+q[1][i]+q[2][i]+q[3][i])/4),out=[fc[0]-cx,fc[1]-cy,fc[2]-cz];
      const l=Math.hypot(...n);if(l<1e-9)continue;n=n.map(v=>v/l*(dot(n,out)<0?-1:1));
      const e1=Math.hypot(...q[1].map((v,i)=>v-q[0][i]))/tile,e2=Math.hypot(...q[3].map((v,i)=>v-q[0][i]))/tile;
      const uv=[[0,0],[e1,0],[e1,e2],[0,e2]];
      const idx=q.map((p,k)=>vert(g,p,n,uv[k]));
      quadIdx(g,...idx,n);
    }
  }
  // Box with centre, size and a turn about Z (angle) or a full basis.
  const box=(frame,mat,[x,y,z],[w,h,d],angle=0,tile)=>{const c=Math.cos(angle),s=Math.sin(angle);
    hexa(frame,mat,(sx,sy,sz)=>{const a=sx*w/2,b=sy*h/2;return [x+a*c-b*s,y+a*s+b*c,z+sz*d/2];},tile);};
  // Radial block at polar angle a: radial span [r0,r1], tangential width, axial span; the outer end may be narrower.
  // open: r0 lies inside the hull, so the inner end face is never seen and is left out (4 vertices a block).
  const radial=(frame,mat,a,[r0,r1],[w0,w1],[z0,z1],[z0b,z1b]=[z0,z1],off=0,open=false)=>{const c=Math.cos(a),s=Math.sin(a);
    hexa(frame,mat,(sx,sy,sz)=>{const r=sy<0?r0:r1,t=off+sx*(sy<0?w0:w1)/2,z=sz<0?(sy<0?z0:z0b):(sy<0?z1:z1b);return [r*c-t*s,r*s+t*c,z];},2,open);};
  // Lathe about Z from [z,r] points; each segment gets its own rings (crisp steps), smoothed across gentle bends.
  // uv: atlas mode (vOf(s) and uRep) or world mode (tile units).
  function lathe(frame,mat,prof,seg,{vOf,uRep=4,tile=2,arc=[0,2*Math.PI],off=[0,0]}={}){
    const g=group(frame,mat),s=[0];
    for(let j=1;j<prof.length;j++)s.push(s[j-1]+Math.hypot(prof[j][0]-prof[j-1][0],prof[j][1]-prof[j-1][1]));
    const N=[];for(let j=0;j<prof.length-1;j++){const dz=prof[j+1][0]-prof[j][0],dr=prof[j+1][1]-prof[j][1],l=Math.hypot(dz,dr);N.push(l>1e-9?[-dr/l,dz/l]:null);}
    const blend=(a,b)=>{if(!a||!b||a[0]*b[0]+a[1]*b[1]<Math.cos(.62))return a;const n=[a[0]+b[0],a[1]+b[1]],l=Math.hypot(...n);return [n[0]/l,n[1]/l];};
    for(let j=0;j<N.length;j++){
      if(!N[j])continue;
      let pj=j-1;while(pj>=0&&!N[pj])pj--;let nj=j+1;while(nj<N.length&&!N[nj])nj++;
      const ends=[[j,blend(N[j],N[pj])],[j+1,blend(N[j],N[nj])]];
      const rMean=(prof[j][1]+prof[j+1][1])/2,uWrap=vOf?uRep:Math.max(1,Math.round((arc[1]-arc[0])*rMean/tile));
      const base=g.p.length/3;
      for(const [k,n] of ends)for(let i=0;i<=seg;i++){
        const a=arc[0]+(arc[1]-arc[0])*i/seg,c=Math.cos(a),si=Math.sin(a),[z,r]=prof[k];
        vert(g,[r*c+off[0],r*si+off[1],z],[n[1]*c,n[1]*si,n[0]],[i/seg*uWrap,vOf?vOf(s[k]):s[k]/tile]);
      }
      for(let i=0;i<seg;i++){
        const a=base+i,b=base+i+1,c=base+seg+2+i,d=base+seg+1+i,mid=arc[0]+(arc[1]-arc[0])*(i+.5)/seg;
        quadIdx(g,a,b,c,d,[N[j][1]*Math.cos(mid),N[j][1]*Math.sin(mid),N[j][0]]);
      }
    }
    return s;
  }
  // Flat polygon [[a,b],...] extruded by thickness along `across`; place(a,b,t) maps to 3D. UV: (a,b) / size.
  function slab(frame,mat,poly,thick,place,[ua,ub]){
    const g=group(frame,mat),n=poly.length;
    let cx=0,cy=0;for(const [a,b] of poly){cx+=a/n;cy+=b/n;}
    for(const t of [-1,1]){
      const c=place(cx,cy,t*thick/2),o=place(cx,cy,0),out=[c[0]-o[0],c[1]-o[1],c[2]-o[2]];
      const l=Math.hypot(...out),nn=out.map(v=>v/l);
      const ctr=vert(g,c,nn,[cx/ua,cy/ub]);
      const ring=poly.map(([a,b])=>vert(g,place(a,b,t*thick/2),nn,[a/ua,b/ub]));
      for(let k=0;k<n;k++){const A=ring[k],B=ring[(k+1)%n],nrm=faceN(g,ctr,A,B);
        if(dot(nrm,nn)>=0)g.i.push(ctr,A,B);else g.i.push(ctr,B,A);}
    }
    for(let k=0;k<n;k++){
      const [a0,b0]=poly[k],[a1,b1]=poly[(k+1)%n],q=[place(a0,b0,-thick/2),place(a1,b1,-thick/2),place(a1,b1,thick/2),place(a0,b0,thick/2)];
      const em=place((a0+a1)/2,(b0+b1)/2,0),cm=place(cx,cy,0),out=[em[0]-cm[0],em[1]-cm[1],em[2]-cm[2]];
      const d1=q[1].map((v,i)=>v-q[0][i]),d2=q[3].map((v,i)=>v-q[0][i]);
      let nrm=[d1[1]*d2[2]-d1[2]*d2[1],d1[2]*d2[0]-d1[0]*d2[2],d1[0]*d2[1]-d1[1]*d2[0]];const l=Math.hypot(...nrm)||1;
      nrm=nrm.map(v=>v/l*(dot(nrm,out)<0?-1:1));
      const len=Math.hypot(...d1);
      const idx=q.map((p,i)=>vert(g,p,nrm,[[0,0],[len/ua,0],[len/ua,thick/ub],[0,thick/ub]][i]));
      quadIdx(g,...idx,nrm);
    }
  }
  function build(){
    const meshes=[];
    for(const [frame,byMat] of frames)for(const [mat,g] of byMat){
      if(!g.i.length)continue;
      const data=new VertexData();data.positions=g.p;data.normals=g.n;data.uvs=g.uv;data.indices=g.i;
      const mesh=new Mesh(mat.name,scene);data.applyToMesh(mesh);
      mesh.material=mat;mesh.parent=frame;mesh.isPickable=false;meshes.push(mesh);
    }
    return meshes;
  }
  return {hexa,box,radial,lathe,slab,frontPlate,build};
}

function buildDockFace(B,root,material,{ribMetal,hatchMetal,darkMetal}){
  const {rim,disc,hub,doors}=babylonBow;
  const hatchScale=.72;

  // Continuous pressure bulkhead behind the separated quadrant plates and their seams.
  B.lathe(root,darkMetal,[[disc,rim.inner],[disc,0]],48,{tile:3});
  const quadrant=Math.PI/2;
  for(let k=0;k<4;k++){
    const a=k*quadrant;
    B.lathe(root,hatchMetal,[[disc+.05,4.92],[disc+.15,4.68],[disc+.15,1.2]],12,{
      arc:[a+.14,a+quadrant-.14],tile:2.5,
    });
    B.lathe(root,darkMetal,[[disc+.16,3.25],[disc+.16,3.18]],12,{
      arc:[a+.27,a+quadrant-.27],tile:2.5,
    });
  }
  B.lathe(root,darkMetal,[[disc,5.16],[disc+.31,5.16],[disc+.31,4.83],[disc+.11,4.83]],48,{tile:2});
  for(let i=0;i<48;i++){
    const a=(i+.5)*Math.PI/24;
    B.radial(root,i%3===0?hatchMetal:darkMetal,a,[4.56,5.18],[.27,.32],
      [disc+.08,disc+.34],[disc+.09,rim.front-.03]);
  }

  // Each spoke houses a dark actuator channel, raised rails, and alternating bridge clamps.
  for(let k=0;k<4;k++){
    const a=k*quadrant,vertical=k%2===1;
    const start=(vertical?hub.halfY*.44:hub.halfX*.88)*hatchScale,end=rim.inner+.04;
    B.radial(root,darkMetal,a,[start,end],[1.88,1.5],[disc+.03,disc+.47]);
    B.radial(root,hatchMetal,a,[start,end],[1.56,1.18],[disc+.42,disc+.66],[disc+.39,disc+.82]);
    B.radial(root,darkMetal,a,[start+.12,end-.18],[.86,.65],[disc+.65,disc+.72],[disc+.78,disc+.86]);
    for(const side of [-1,1]){
      B.radial(root,ribMetal,a,[start+.09,end-.35],[.14,.12],
        [disc+.66,disc+.84],[disc+.8,disc+.91],side*.53);
      B.radial(root,hatchMetal,a,[end-.53,end],[.35,.28],[disc+.55,disc+.96],undefined,side*.47);
    }
    const clamps=vertical?5:2;
    for(let i=0;i<clamps;i++){
      const r=start+.36+(end-start-.79)*(i+.5)/clamps;
      B.radial(root,hatchMetal,a,[r-.14,r+.14],[.77,.72],
        [disc+.68,disc+.92],[disc+.8,disc+.99]);
    }
  }

  const octagon=(x,y,corner,z)=>[
    [-x+corner,y,z],[x-corner,y,z],[x,y-corner,z],[x,-y+corner,z],
    [x-corner,-y,z],[-x+corner,-y,z],[-x,-y+corner,z],[-x,y-corner,z],
  ].map(([x,y,z])=>[x*hatchScale,y*hatchScale,z]);
  const rimOuter=octagon(hub.halfX,hub.halfY*.58,.55,disc+.28);
  const shoulder=octagon(hub.halfX-.17,hub.halfY*.54,.48,hub.top-.29);
  const lip=octagon(doors.halfWidth-.14,doors.halfHeight*.54,.41,hub.top);
  const jamb=octagon(doors.halfWidth-.38,doors.halfHeight*.45,.32,hub.top-.38);
  const doorZ=hub.top-.82;
  const seat=octagon(doors.halfWidth-.42,doors.halfHeight*.43,.29,doorZ-.02);
  const trim=(outside,inside,mat)=>{
    for(let i=0;i<outside.length;i++){
      const next=(i+1)%outside.length;
      B.frontPlate(root,mat,[outside[i],outside[next],inside[next],inside[i]]);
    }
  };
  trim(rimOuter,shoulder,darkMetal);
  trim(shoulder,lip,hatchMetal);
  trim(lip,jamb,ribMetal);
  trim(jamb,seat,darkMetal);

  // Silver cheek guards bridge the spoke ends; the opening remains a recessed pocket.
  for(const side of [-1,1]){
    const cheekOffset=hub.halfX*(1-hatchScale);
    const cheek=[[2.97,.58],[3.22,.86],[3.86,.71],[3.98,.27],[3.88,-.54],
      [3.32,-.8],[2.97,-.55]].map(([x,y])=>[(x-cheekOffset)*side,y*hatchScale]);
    B.slab(root,ribMetal,cheek,.16,(x,y,t)=>[x,y,hub.top-.48+t],[2,2]);
    B.box(root,darkMetal,[side*(3.51-cheekOffset),-.03,hub.top-.38],[.25,.41,.05]);
    B.box(root,hatchMetal,[side*(3.51-cheekOffset),-.03,hub.top-.34],[.1,.29,.05]);
  }

  // Each leaf spans the whole opening. Their stepped horizontal gap shows the unlit backing.
  const upper=material('upper docking shutter','#b84c49','#f79e93');
  const lower=material('lower docking shutter','#873537','#c75753');
  B.slab(root,darkMetal,seat,.05,(x,y,t)=>[x,y,doorZ-.05+t],[2,2]);
  const width=doors.halfWidth-.47,height=doors.halfHeight*.415,cut=.29;
  const edges=[
    [-width,height-cut,-.21],[-width+cut,height,-.21],[-.91,height,-.21],[-.8,height,.04],
    [.7,height,.04],[.8,height,.25],[width-cut,height,.25],[width,height-cut,.25],
  ].map(edge=>edge.map(value=>value*hatchScale));
  for(let i=1;i<edges.length;i++){
    const [x0,y0,gap0]=edges[i-1],[x1,y1,gap1]=edges[i];
    B.frontPlate(root,upper,[[x0,y0,doorZ],[x1,y1,doorZ],
      [x1,gap1+.05,doorZ],[x0,gap0+.05,doorZ]]);
    B.frontPlate(root,lower,[[x0,gap0-.05,doorZ],[x1,gap1-.05,doorZ],
      [x1,-y1,doorZ],[x0,-y0,doorZ]]);
  }
}

// Exported contract: called from scene.js and title-scene.js; returns the rotating drum node the callers spin.
export function buildBabylonStation(scene, root, material, stationFinish) {
  void stationFinish; // kept in the signature; the station paints its own canon finishes
  const drum=new TransformNode('rotating habitation drums',scene);drum.parent=root;
  const B=makeBuilder(scene);
  const textured=(name,color,tex,spec='#1e2228')=>{const m=material(name,color,'#000000',spec);m.diffuseTexture=tex;return m;};
  const tile=(name,rgb,seed,opts)=>textured(name,'#ffffff',canvasTexture(scene,name+' panels',256,256,plating(rgb,seed,opts)));
  const ribMetal=tile('station rib alloy',[200,201,206],41,{seam:'rgba(120,122,130,.55)'});
  const boomMetal=tile('collector boom plating',[146,147,152],83,{seam:'rgba(80,82,90,.6)',grime:.07});
  const hatchMetal=tile('bay hatch plating',[122,124,131],43);
  const darkMetal=tile('station recess machinery',[70,72,78],47,{grime:.03});
  const spineMetal=tile('dorsal spine plating',[104,100,96],53);
  const armMetal=tile('docking arm weathered plating',[82,76,68],59,{grime:.1});
  const tailMetal=tile('aft machinery plating',[96,90,82],61,{grime:.08});
  const rust=tile('rust ring plating',[142,110,78],67,{grime:.07});
  const lattice=tile('lattice spine core',[66,66,86],71);
  const lavender=tile('lavender hood plating',LAV,73,{seam:LAVLINE});
  const red=tile('cobra bay red',[152,58,55],79,{seam:'rgba(70,24,24,.7)'});
  const blade=textured('collector cells','#ffffff',canvasTexture(scene,'collector photovoltaic grid',128,512,finPainter),'#141a24');
  const lamp=material('station marker lamps','#fff1cc','#e9dcb0');
  const beacon=material('arm mast beacon','#3a0505','#ff3a2a');

  // ---- Rotating drum with its front dome (one atlas, rows by arc length). ----
  const {dome,neck,sphere,rim,disc}=babylonBow;
  const RM=9.9*K,RF=11.4*K;
  // Dome: lavender panel grid ('G') with a checker band ('k') of 3 rows over 4.5 u of arc across its widest part,
  // starting one ring forward of the base (polish review). A profile point is added where the band ends.
  const domeProf=[];{
    const s0=Math.hypot(dome[1][0]-dome[0][0],dome[1][1]-dome[0][1]),end=s0+4.5;let s=0;
    for(let i=0;i<dome.length;i++){
      if(i>0){const [z0,r0]=dome[i-1],[z1,r1]=dome[i],l=Math.hypot(z1-z0,r1-r0);
        if(s<end-1e-6&&s+l>end+1e-6){const f=(end-s)/l;domeProf.push([z0+(z1-z0)*f,r0+(r1-r0)*f,'G']);}
        s+=l;}
      domeProf.push([...dome[i],s>s0-1e-6&&s<end-1e-6?'B':'G']);
    }
  }
  const drumProf=[[5.6,9.6,'d'],[5.6,RM,'R'],[13.3,RM,'L'],[23.9,RM,'g'],[25.8,RM,'R'],[29,RM,'s'],[35,RM,'R'],[42.5,RM,'g'],[42.5,RF,'g'],[45,RF,'F'],
    [50.5,RF,'F'],[57,RF,'d'],[57,11,'d'],[58.6,11,'d'],...domeProf,[dome.at(-1)[0],neck.radius-.4,'d']];
  // Profile [z,r,tag] -> lathe points, arc lengths and atlas zones (canvas rows; canvas top is v = 1).
  function atlas(prof,H){
    const pts=prof.map(([z,r])=>[z,r]),s=[0];
    for(let j=1;j<pts.length;j++)s.push(s[j-1]+Math.hypot(pts[j][0]-pts[j-1][0],pts[j][1]-pts[j-1][1]));
    const S=s.at(-1),zones=[];
    for(let j=0;j<pts.length-1;j++){if(s[j+1]-s[j]<1e-6)continue;const y0=Math.round((1-s[j+1]/S)*H),y1=Math.round((1-s[j]/S)*H),
      tag=prof[j][2],last=zones.at(-1);if(last&&last.tag===tag&&last.y0===y1)last.y0=y0;else zones.push({y0,y1,tag});}
    zones.sort((a,b)=>a.y0-b.y0);
    return {pts,S,zones};
  }
  const D=atlas(drumProf,2048);
  const drumSkin=textured('drum hull plating','#ffffff',canvasTexture(scene,'drum lavender band atlas',512,2048,atlasPainter(D.zones,512/(Math.PI/2*RM),2048/D.S,2258)));
  B.lathe(drum,drumSkin,D.pts,48,{vOf:s=>s/D.S,uRep:4});
  // Toothed rib rings (3q-01: castellated rings proud of the skin at every band edge).
  const ribRing=(z0,z1,r0,r1,teeth,tr,mat=ribMetal,tw=.75)=>{
    B.lathe(drum,mat,[[z0,r0-.3],[z0,r1],[z1,r1],[z1,r0-.3]],48,{tile:3});
    for(let i=0;i<teeth;i++){const a=(i+.5)*2*Math.PI/teeth;B.radial(drum,mat,a,[r1-.05,tr],[tw,tw*.8],[z0+.12,z1-.12],undefined,0,true);}
  };
  ribRing(5.5,7.2,RM,RM+.9,72,RM+1.35,ribMetal,.5);
  ribRing(12.4,14.2,RM,RM+.9,72,RM+1.35,ribMetal,.5);
  ribRing(23.0,24.8,RM,RM+.9,72,RM+1.35,ribMetal,.5);
  B.lathe(drum,ribMetal,[[42,RM-.2],[42,RM+.6],[42.6,RF+.35],[44.8,RF+.35],[45.2,RF],[45.2,RF-.3]],48,{tile:3});
  for(let i=0;i<80;i++){const a=(i+.5)*Math.PI/40;B.radial(drum,ribMetal,a,[RF+.3,RF+.8],[.5,.4],[42.7,44.7],undefined,0,true);}
  for(let i=0;i<40;i++){const a=i*Math.PI/20;B.radial(drum,darkMetal,a,[10.9,11.75],[.7,.55],[57.15,58.5],undefined,0,true);}
  // Ends at r = RF: its front wall would otherwise sit exactly on the skin's step wall at z 57 (z-fighting at range).
  B.lathe(drum,ribMetal,[[55.9,RF-.2],[55.9,RF+.4],[57,RF+.4],[57,RF]],48,{tile:3});

  // ---- Static bow: neck, checkered command sphere, gear rim, hatch cross and the open bay. ----
  B.lathe(root,darkMetal,[[neck.back-.2,neck.radius-.6],[neck.back,neck.radius],[neck.front,neck.radius],[neck.front,neck.radius-.4]],32,{tile:2});
  // Red-orange service piping and grey boxes around the neck (3q-01, approved-bay-01).
  for(let i=0;i<8;i++){const a=(i+.25)*Math.PI/4;
    B.radial(root,red,a,[neck.radius-.1,neck.radius+.35],[.3,.3],[neck.back-.6,neck.front+.3]);
    B.radial(root,i%2?ribMetal:hatchMetal,a+Math.PI/8,[neck.radius-.1,neck.radius+.7],[1.1,.9],[neck.back+.8,neck.back+2.6]);}
  const sphereProf=sphere.map(([z,r])=>[z,r,z<76?'m':z<78?'k':'m']);
  sphereProf.unshift([sphere[0][0],neck.radius-.4,'d']);
  const P=atlas(sphereProf,512);
  const sphereSkin=textured('command sphere plating','#ffffff',canvasTexture(scene,'command sphere atlas',512,512,atlasPainter(P.zones,512/(Math.PI/2*7),512/P.S,1987)));
  B.lathe(root,sphereSkin,P.pts,48,{vOf:s=>s/P.S,uRep:4});
  B.lathe(root,ribMetal,[[rim.back,sphere.at(-1)[1]-.2],[rim.back+.25,rim.outer],[rim.front-.5,rim.outer],[rim.front,rim.outer-.35],
    [rim.front,rim.inner+.3],[rim.front-.3,rim.inner],[disc,rim.inner]],48,{tile:3});
  for(let i=0;i<32;i++){const a=(i+.5)*Math.PI/16;B.radial(root,i%4?ribMetal:darkMetal,a,[rim.outer-.05,rim.outer+.4],[.7,.55],[rim.back+.6,rim.front-.35]);}
  buildDockFace(B,root,material,{ribMetal,hatchMetal,darkMetal});

  // ---- Static aft: tail, rust ring, lattice spine, neck, rear section. ----
  B.lathe(root,tailMetal,[[-108,0],[-108,3.2],[-107.8,3.5],[-106.4,3.5],[-106.4,5.4],[-106.1,5.65],[-103.2,5.65],[-103.2,5.4],[-102.8,5.4],[-102.8,5.65],
    [-99.4,5.65],[-99.1,5.4],[-99.1,4.15],[-82,4.15]],32,{tile:2});
  B.lathe(root,darkMetal,[[-108.02,0],[-108.02,2.6]],24,{tile:2});
  B.lathe(root,rust,[[-82,4.15],[-80.6,8.6],[-80.4,8.85],[-77.9,8.85],[-77.7,8.5],[-77.7,7.4]],40,{tile:2});
  B.lathe(root,tailMetal,[[-77.7,7.4],[-73,7.4],[-72.2,6.9],[-71.4,5.0],[-71.4,3.4]],40,{tile:2});
  for(let i=0;i<12;i++){const a=i*Math.PI/6;
    B.radial(root,darkMetal,a,[5.2,7.6],[1.3,1.6],[-81.4,-80.3],[-80.9,-80.2]);
    B.radial(root,i%2?ribMetal:darkMetal,a+Math.PI/12,[7.2,7.7],[1.4,1.2],[-77.2,-73.6]);
  }
  const rr=seeded(907);
  for(let i=0;i<18;i++){const a=rr()*2*Math.PI,z=-98+rr()*15,l=.8+rr()*2.2;B.radial(root,i%3?darkMetal:tailMetal,a,[4,4.4+rr()*.6],[.7+rr()*1.2,.6+rr()],[z,z+l]);}
  B.lathe(root,lattice,[[-71.4,3.4],[-45,3.4]],24,{tile:2});
  for(let i=0;i<12;i++){const a=i*Math.PI/6;B.radial(root,ribMetal,a,[3.3,4.75],[.5,.5],[-71.4,-45]);}
  for(const z of [-66,-60,-54,-48.5])B.lathe(root,ribMetal,[[z-.3,4.4],[z-.3,4.9],[z+.3,4.9],[z+.3,4.4]],32,{tile:2});
  // Neck: pale collar, cone, rust band; rear section with its own atlas.
  const rearProf=[[-45,3.4,'P'],[-45,5.0,'P'],[-42,5.2,'g'],[-38,5.8,'g'],[-34,6.8,'g'],[-31.4,8.8,'g'],[-28.6,10.1*K,'s'],[-25,10.1*K,'R'],
    [-15,10.1*K,'s'],[-11.5,10.1*K,'g'],[5.4,10.1*K,'d'],[5.4,9.6,'d']];
  const rp=rearProf.map(([z,r])=>[z,r]),rs=[0];for(let j=1;j<rp.length;j++)rs.push(rs[j-1]+Math.hypot(rp[j][0]-rp[j-1][0],rp[j][1]-rp[j-1][1]));
  const RS=rs.at(-1),RH=1024,rzones=[];
  for(let j=0;j<rp.length-1;j++){if(rs[j+1]-rs[j]<1e-6)continue;rzones.push({y0:Math.round((1-rs[j+1]/RS)*RH),y1:Math.round((1-rs[j]/RS)*RH),tag:rearProf[j][2]});}
  rzones.sort((a,b)=>a.y0-b.y0);
  const rearSkin=textured('rear section plating','#ffffff',canvasTexture(scene,'rear section atlas',512,RH,atlasPainter(rzones,512/(Math.PI/2*10.9),RH/RS,3301)));
  B.lathe(root,rearSkin,rp,48,{vOf:s=>s/RS,uRep:4});
  B.lathe(root,rust,[[-31.6,8.6],[-31.6,10.5],[-31.2,10.75],[-28.9,10.75],[-28.6,10.5],[-28.6,10.2]],48,{tile:2});
  B.lathe(root,darkMetal,[[5.35,10.1*K],[5.35,10.1*K+.35],[5.65,10.1*K+.35],[5.65,9.4]],48,{tile:2});
  // Dorsal hood over the neck, rising into the dorsal spine (side-01 hood line; width inferred from approved-3q-02).
  B.hexa(root,lavender,(sx,sy,sz)=>[sx*(sz<0?1.6:3.8),sz<0?(sy<0?4.2:6.4):(sy<0?9.6:16.0),sz<0?-44:-28.6],2);
  B.hexa(root,darkMetal,(sx,sy,sz)=>[sx*(sz<0?.5:1.4),sz<0?(sy<0?6.3:6.6):(sy<0?15.9:16.25),sz<0?-43:-29.4],2);

  // ---- Dorsal spine, cobra bays and the docking arm (static; sim strut, deck and prongs). ----
  B.hexa(root,spineMetal,(sx,sy,sz)=>[sx*2.6,sy<0?10.4:14.0,sz<0?-28.6:5.5],2);
  B.box(root,darkMetal,[0,12.89,19],[5.16,2.18,29]); // a hair inside the spine block: no shared top or side plane over the 1 u overlap
  B.box(root,spineMetal,[0,12.9,38],[5.8,2.2,9]);
  B.box(root,spineMetal,[0,13.6,50],[4.6,1.0,14.4]);
  B.box(root,spineMetal,[0,14.9,-12.05],[2.6,1.8,33.1]);
  B.box(root,spineMetal,[0,14.9,45.25],[2.6,1.8,23.5]);
  // Six distinct red cubes standing on the dark base block (side-01 x 546-672), each with a dark hatch slot.
  for(const z of [6.9,12.0,16.5,21.6,26.0,31.1]){
    B.box(root,red,[0,15.5,z],[3.2,3.0,2.9],0,1.5);
    B.box(root,darkMetal,[0,15.3,z+1.46],[2.2,1.6,.06]);
    B.box(root,darkMetal,[0,14.2,z],[3.6,.4,3.2]);
  }
  for(const [z,w,h,d,m] of [[-25,3.4,1.6,2.6,darkMetal],[-19,2.2,1.0,3.2,ribMetal],[-12,3,1.4,2.4,darkMetal],[-4,2.4,1.2,4,ribMetal],[2,3.6,1.6,2.2,darkMetal],
    [35.5,3.8,1.4,2.6,ribMetal]])B.box(root,m,[0,14+h/2,z],[w,h,d]);
  B.lathe(root,darkMetal,[[44.6,0],[44.6,.8],[45.2,.95],[49.4,.95],[50,.8],[50,0]],16,{tile:1,off:[0,15.1]});
  // The arm: one flat plate falling from the spine to the bow, saw-tooth edges, spear prongs past the bay face.
  const {thick:deckThick,outline}=babylonDeck;
  const deckAt=(z,k)=>{const i=Math.min(outline.length-1,Math.max(1,outline.findIndex(([at])=>at>=z)));const a=outline[i-1],b=outline[i];
    return a[k]+(b[k]-a[k])*Math.min(1,Math.max(0,(z-a[0])/(b[0]-a[0])));};
  for(let i=1;i<outline.length;i++){
    const [z0,h0,y0]=outline[i-1],[z1,h1,y1]=outline[i];
    B.hexa(root,armMetal,(sx,sy,sz)=>[sx*(sz<0?h0:h1),(sz<0?y0:y1)+(sy<0?0:deckThick),sz<0?z0:z1],3);
    B.hexa(root,spineMetal,(sx,sy,sz)=>[sx*Math.max(.6,(sz<0?h0:h1)-1.2),(sz<0?y0:y1)+deckThick+(sy<0?-.05:.3),sz<0?z0+.4:z1-.4],3);
  }
  // Comb teeth along both side faces (approved-arm-01, bay-01): 1 u pitch, 0.5 u deep, over a dark recess strip.
  for(let i=1;i<outline.length;i++){const [z0,h0,y0]=outline[i-1],[z1,h1,y1]=outline[i];
    for(const s of [-1,1])B.hexa(root,darkMetal,(sx,sy,sz)=>[s*((sz<0?h0:h1)+.02)+sx*.03,(sz<0?y0:y1)+(sy<0?.25:deckThick-.25),sz<0?z0:z1],2);}
  for(let z=outline[0][0]+.3;z<outline.at(-1)[0]-.5;z+=1){
    const h=deckAt(z+.25,1),y=deckAt(z+.25,2);
    for(const s of [-1,1])B.box(root,spineMetal,[s*(h+.25),y+deckThick/2,z+.25],[.5,deckThick-.6,.5],0,1);
  }
  // Keel wall (pylon) from inside the arm down into the neck and sphere: a dark panelled wall (approved-bay-01),
  // fine plate seams from the recess plating and thin dark vertical ribs on both faces.
  const keel=babylonKeel;
  B.box(root,darkMetal,[0,(keel.bottom+keel.top)/2,keel.z],[keel.width,keel.top-keel.bottom,keel.length],0,1);
  for(const s of [-1,1])for(let z=keel.z-keel.length/2+.8;z<keel.z+keel.length/2-.5;z+=1.6)
    B.box(root,armMetal,[s*(keel.width/2+.04),7.4,z],[.08,6.4,.22]);
  const deckTop=z=>deckAt(z,2)+deckThick;
  B.box(root,ribMetal,[0,deckTop(42)+.55,42],[5,1.2,5.4]);
  for(const x of [-1.6,0,1.6])B.box(root,darkMetal,[x,deckTop(42)+1.2,42],[.8,.12,4.6]);
  // Mast with a red beacon on the arm (approved-arm-01), braced to the plate.
  const mz=60,my=deckTop(mz);
  B.hexa(root,armMetal,(sx,sy,sz)=>[sx*(sy<0?1.3:.45),sy<0?my-.1:my+2,mz+sz*(sy<0?2:.55)+(sy<0?0:.7)],1);
  B.box(root,ribMetal,[0,my+2.8,mz+.7],[.28,1.7,.28]);
  B.box(root,beacon,[0,my+3.8,mz+.7],[.45,.38,.45]);
  for(const side of [-1,1]){
    const st=babylonProng(side),at=(t,k)=>{const f=t*(st.length-1),i=Math.min(st.length-2,Math.floor(f)),u=f-i;return st[i][k]+(st[i+1][k]-st[i][k])*u;};
    for(let i=0;i<st.length-1;i++){
      const [x0,y0,z0,w0,h0]=st[i],[x1,y1,z1,w1,h1]=st[i+1];
      B.hexa(root,armMetal,(sx,sy,sz)=>sz<0?[x0+sx*w0/2,y0+sy*h0/2,z0]:[x1+sx*w1/2,y1+sy*h1/2,z1],3);
      if(i<st.length-2)B.hexa(root,spineMetal,(sx,sy,sz)=>sz<0?[x0+sx*w0*.3,y0+h0/2+(sy<0?-.05:.3),z0+.3]:[x1+sx*w1*.3,y1+h1/2+(sy<0?-.05:.3),z1-.3],3);
    }
    for(let t=.02;t<.9;t+=1/23)for(const f of [-1,1]){
      const x=at(t,0),y=at(t,1),z=at(t,2),w=at(t,3),h=at(t,4);
      B.box(root,spineMetal,[x+f*(w/2+.25),y,z+.25],[.5,h*.7,.5],0,1);
    }
  }

  // ---- Collector booms and the six solar collectors a side (static; sim boxes at x +-12). ----
  for(const side of [-1,1]){
    const x=side*12;
    // Greebled grey pod along the neck (side-01 x 370-545, +-3.6 high) with a pointed nose.
    B.hexa(root,boomMetal,(sx,sy,sz)=>[x+sx*1.7,sy*3.5,sz<0?-29:3.5],2);
    B.hexa(root,boomMetal,(sx,sy,sz)=>[x+sx*(sz<0?1.7:.35),sy*(sz<0?3.5:.6),sz<0?3.5:6.8],2);
    B.hexa(root,hatchMetal,(sx,sy,sz)=>[x+sx*(sz<0?1.0:1.7),sy*(sz<0?2.0:3.5),sz<0?-31:-29],2);
    for(const z of [-24,-15,-5.4,1.8])B.box(root,hatchMetal,[x,0,z],[3.7,7.3,.5]);
    const g=seeded(side>0?331:337);
    let k=0;
    for(let z=-28;z<3;z+=1.2){
      if(g()<.3)continue;
      const w=.8+g()*1.1,h=.6+g()*1.8,y=(g()-.5)*(6.6-h);
      B.box(root,g()<.7?darkMetal:hatchMetal,[x+side*(1.8+(k++%3)*.02),y,z+.6],[.3,h,w]); // stepped outer faces: overlapping greebles never share a plane
    }
    B.box(root,darkMetal,[x+side*1.8,0,-12.5],[.08,.5,30]);
    for(const z of [-19,-9.8,-.6])for(const dir of [-1,1]){
      B.box(root,darkMetal,[x,dir*4,z],[.9,1.4,.9]);
      B.box(root,ribMetal,[x,dir*4.6,z],[.7,.5,3.3]);
      const poly=[[-2.4,4.4],[-3.2,6.6],[-3.2,17],[-1.2,30.5],[-.25,32],[.25,32],[1.2,30.5],[3.2,17],[3.2,6.6],[2.4,4.4]];
      B.slab(root,blade,poly,.28,(a,b,t)=>[x+t,dir*b,z+a],[6.4,32]);
      B.box(root,darkMetal,[x,dir*17,z],[.36,.35,6.5]);
    }
  }

  // ---- Gantry salvage tender (spec scenery): the game's own Gantry hull doing maintenance along the starboard side. ----
  // Client-side only, no sim entity, never pickable. It cycles through four work stops (rust ring, lattice spine,
  // boom pod, drum side), hovers at each with its crane booms toward the hull, a work lamp on and a faint weld flicker,
  // then flies to the next. The route keeps outside the fin booms and never goes near the bow, the dock approach or the gate lane.
  const TENDER_SCALE=.16; // the hull is 16 m long: about 2.6 station units
  const tender=new TransformNode('B5 maintenance tender',scene);tender.parent=root;
  const tenderHull=civilExterior(scene,'gantry','B5 maintenance tender hull');
  tenderHull.parent=tender;tenderHull.scaling.setAll(TENDER_SCALE);
  const tenderMeshes=[tenderHull,...tenderHull.getChildMeshes()];
  for(const m of tenderMeshes)m.isPickable=false;
  const workLampMat=material('tender work lamp','#fff4d8','#fff0c0');
  const weldMat=material('tender weld flicker','#cfe6ff','#bfe0ff');
  workLampMat.disableLighting=true;weldMat.disableLighting=true;
  const mastMat=material('tender lamp mast','#3c4048');
  const mast=CreateCylinder('tender lamp mast',{height:1.1,diameter:.14,tessellation:6},scene);
  mast.material=mastMat;mast.parent=tenderHull;mast.position.set(0,2.35,2.2);mast.isPickable=false;
  const tenderLamp=CreateSphere('tender work lamp',{diameter:.55,segments:6},scene);
  tenderLamp.material=workLampMat;tenderLamp.parent=tenderHull;tenderLamp.position.set(0,2.95,2.2);tenderLamp.isPickable=false;
  const weld=CreateSphere('tender weld flicker',{diameter:.7,segments:6},scene);
  weld.material=weldMat;weld.parent=tenderHull;weld.position.set(0,.2,11.2);weld.isPickable=false;weld.setEnabled(false);
  tenderMeshes.push(mast,tenderLamp,weld);
  // Stops: p is the hover point, n the nose direction (booms toward the hull), c a slow crawl along the hull while working.
  const stops=[
    {p:[11.1,1.5,-79],n:[-1,-.1,0],c:[0,0,2.2]},   // rust ring
    {p:[7.4,2.4,-58],n:[-1,-.2,0],c:[0,0,2.6]},    // lattice spine
    {p:[16,0,-12],n:[-1,0,0],c:[0,0,3]},            // outside the collector boom pod
    {p:[13.6,-1,24],n:[-1,.05,0],c:[0,0,2.8]},      // drum side
  ];
  const vias={'1-2':[[16,1,-36]]};
  const order=[0,1,2,3,2,1];
  const unitV=v=>{const l=Math.hypot(...v)||1;return v.map(c=>c/l);};
  const lerpV=(a,b,t)=>a.map((c,i)=>c+(b[i]-c)*t);
  const ease=(a,b,t)=>{const x=Math.max(0,Math.min(1,(t-a)/(b-a)));return x*x*(3-2*x);};
  const HOLD=11,SPEED=2.4;
  const plan=[];let planTotal=0;
  order.forEach((si,k)=>{
    plan.push({hold:true,stop:stops[si],dur:HOLD+(k%2)*4});
    const nx=order[(k+1)%order.length];
    const via=vias[si+'-'+nx]||(vias[nx+'-'+si]||[]).slice().reverse();
    const pts=[stops[si].p.map((c,i)=>c+stops[si].c[i]/2),...via,stops[nx].p.map((c,i)=>c-stops[nx].c[i]/2)];
    let len=0;const cum=[0];for(let i=1;i<pts.length;i++){len+=Math.hypot(...pts[i].map((c,j)=>c-pts[i-1][j]));cum.push(len);}
    plan.push({hold:false,from:stops[si],to:stops[nx],pts,cum,len,dur:Math.max(6,len/SPEED)});
  });
  for(const s of plan)planTotal+=s.dur;
  const pointAlong=(seg,u)=>{const d=u*seg.len;let i=1;while(i<seg.cum.length-1&&seg.cum[i]<d)i++;
    const f=(d-seg.cum[i-1])/Math.max(1e-6,seg.cum[i]-seg.cum[i-1]);return {pos:lerpV(seg.pts[i-1],seg.pts[i],f),dir:unitV(seg.pts[i].map((c,j)=>c-seg.pts[i-1][j]))};};
  function animateTender(seconds){
    let s=seconds%planTotal,seg=plan[0];
    for(const q of plan){seg=q;if(s<q.dur)break;s-=q.dur;}
    const u=Math.min(1,s/seg.dur);let pos,dir,working=false;
    if(seg.hold){
      const c=seg.stop.c,k=ease(0,1,u)-.5;working=true;
      pos=seg.stop.p.map((v,i)=>v+c[i]*k);
      pos[1]+=Math.sin(seconds*.9)*.05;pos[0]+=Math.sin(seconds*.55+1)*.04;
      dir=unitV(seg.stop.n.map((v,i)=>v+(i===1?Math.sin(seconds*.7)*.03:0)));
    }else{
      const e=ease(0,1,u),moved=pointAlong(seg,e);pos=moved.pos;
      dir=unitV(lerpV(lerpV(seg.from.n,moved.dir,ease(0,.22,u)),seg.to.n,ease(.78,1,u)));
    }
    tender.position.set(pos[0],pos[1],pos[2]);
    tender.rotation.set(-Math.asin(Math.max(-1,Math.min(1,dir[1]))),Math.atan2(dir[0],dir[2]),0);
    // Weld flicker only while it works, in short irregular bursts.
    const burst=Math.sin(seconds*1.7)*Math.sin(seconds*.63+2)>.15,spark=Math.abs(Math.sin(seconds*37)*Math.sin(seconds*91));
    const on=working&&burst&&spark>.25;
    weld.setEnabled(on);if(on)weld.scaling.setAll(.5+spark);
    tenderLamp.scaling.setAll(working?1:.7);
  }
  animateTender(0);

  const meshes=B.build();
  drum.metadata={...(drum.metadata||{}),meshes:meshes.length,animate:animateTender,disposeTender(){
    tender.dispose(false,true); // hull, lamp and weld meshes with their materials
    workLampMat.dispose();weldMat.dispose();mastMat.dispose();
  }};
  return drum;
}

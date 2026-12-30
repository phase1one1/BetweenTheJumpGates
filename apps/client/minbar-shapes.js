import {seeded} from './body-strike-layout.js';

// What Minbari buildings are made of, after the city shots of the series: tall waisted columns of blue and silver crystal with a chiselled head,
// standing on wide folded slabs whose points turn up like fins; sandstone drums and terraces with pools between them; rock with falling water.
// M is a masonry builder (site-masonry.js); `C` are the cells of Yedor's sheet (minbar-site.js). Metres, standing on y = 0.
const mid=(a,b)=>a.map((v,i)=>(v+b[i])/2),middle=points=>points[0].map((_,axis)=>points.reduce((sum,p)=>sum+p[axis],0)/points.length);
const part=([u0,v0,u1,v1],i,n,from,to)=>[u0+(u1-u0)*(i%n)/n,v0+(v1-v0)*from,u0+(u1-u0)*((i%n)+1)/n,v0+(v1-v0)*to];
export const tri=(M,a,b,c,out,cell,k)=>M.quad([a,b,c,mid(c,a)],out,cell,k);
/** A skin over rings of points, bottom to top; every facet takes the light a little differently. */
export function loft(M,rings,cell,{tone=()=>1,cap,capTone=1.12}={}){
  const n=rings[0].length,last=rings.length-1;
  for(let j=0;j<last;j++){const core=mid(middle(rings[j]),middle(rings[j+1]));
    for(let i=0;i<n;i++){const k=(i+1)%n,q=[rings[j][i],rings[j][k],rings[j+1][k],rings[j+1][i]],c=middle(q);M.quad(q,c.map((v,axis)=>v-core[axis]),part(cell,i,4,j/last,(j+1)/last),tone(i,j));}}
  if(cap){const top=rings[last],c=middle(top);for(let i=0;i<n;i++)tri(M,c,top[i],top[(i+1)%n],[0,1,0],cap,capTone);}
}
const facets=(random,n)=>{const row=Array.from({length:n},(_,i)=>(i%2?.72:1.04)+.16*(random()-.5));return (i,j)=>row[i]*(j%2?.93:1.03);};
// Width and height of each ring as shares of the tower's own; the last one is cut at a slant.
const profiles={
  chisel:[[1.05,0],[.7,.09],[.54,.28],[.56,.56],[.8,.66],[.78,.86],[.5,1]],
  crown:[[.95,0],[.56,.14],[.47,.6],[.66,.68],[.52,.77],[.6,.9],[.42,1]],
  blade:[[.8,0],[.72,.22],[.52,.55],[.26,.84],[.02,1]],
};
/** A crystal column. `cut` breaks it off at that share of its height. */
export function tower(M,cell,r,h,random,{style='chisel',cut,inside,seg=6}={}){
  const turn=random()*6.28,flat=.66+.2*random(),lean=turn+random()*3,angles=Array.from({length:seg},(_,i)=>(i+.4*random())/seg*2*Math.PI),wide=angles.map(()=>.86+.28*random()),bend=style==='blade'?r*.7:r*.12;
  const ring=(size,y,slant=0)=>angles.map((a,i)=>{const s=r*size*wide[i],x=s*Math.sin(a),z=s*flat*Math.cos(a),off=bend*(y/h)**2;return [x*Math.cos(turn)+z*Math.sin(turn)+off*Math.sin(lean),y+slant*Math.cos(a-1),z*Math.cos(turn)-x*Math.sin(turn)+off*Math.cos(lean)];});
  let rows=profiles[style];
  if(cut){rows=rows.filter(([,y])=>y<cut);const rings=rows.map(([s,y])=>ring(s,y*h));rings.push(ring(rows.at(-1)[0]*.96,cut*h).map(([x,y,z])=>[x,y+(random()-.45)*r*1.3,z]));loft(M,rings,cell,{tone:facets(random,seg),cap:inside,capTone:.6});return;}
  loft(M,rows.map(([s,y],i)=>ring(s,y*h*(i===rows.length-1&&style!=='blade'?.95:1),i===rows.length-1&&style!=='blade'?h*.05:0)),cell,{tone:facets(random,seg),cap:cell,capTone:1.2});
}
/** One folded slab: a ridge from the tower down to its point, which may turn up again. */
function wing(M,cell,angle,length,width,high,up,bright){
  M.move(0,0,0,()=>{const top=[0,high,0],bendPoint=[width*.12,high*.34,length*.6],tip=[-width*.2,up,length],l=[-width,0,length*.5],r=[width*.85,0,length*.36];
    for(const [side,s,k] of [[l,-1,bright],[r,1,bright*.66]]){tri(M,top,side,bendPoint,[s,.8,.2],cell,k);tri(M,bendPoint,side,tip,[s,.7,.5],cell,k*1.1);tri(M,bendPoint,side,tip,[-s,-.7,-.3],cell,k*.5);}
  },angle);
}
export function folds(M,cell,reach,high,random,n=4){const start=random()*6.28;for(let i=0;i<n;i++)wing(M,cell,start+(i+.5*random())*2*Math.PI/n,reach*(.75+.5*random()),reach*(.42+.2*random()),high*(.6+.5*random()),random()<.24?high*(.5+.4*random()):.2,.98+.2*random());}
/** A free fin, bent outward and up, as they stand round the temples. */
export function fin(M,cell,x,z,h,random){M.move(x,0,z,()=>{const w=h*.24,ring=(s,y,out)=>[[-w*s,y,out],[0,y,out+w*.6*s],[w*s,y,out],[0,y,out-w*.5*s]];loft(M,[ring(1.5,0,0),ring(1.2,h*.3,h*.24),ring(.6,h*.68,h*.3),ring(.03,h,h*.12)],cell,{tone:i=>i%2?.68:1.08});},Math.atan2(x,z)+(random()-.5)*.5);}
/** Sandstone in rings, with a pool or a garden on top, or a low dome of old bronze. */
export function terrace(M,C,r,h,random,{dead}={}){
  h=Math.min(h,r*.95);const wall=dead?C.stoneDead:C.stone,dome=random()<.4;
  M.drum([[r,0],[r,h*.42]],wall,{seg:12,wrap:3});M.drum([[r,h*.42],[r*.8,h*.43]],C.roof,{seg:12,wrap:3});M.drum([[r*.8,h*.43],[r*.8,h*.8]],wall,{seg:12,wrap:3});
  if(dome)M.drum([[r*.88,h*.8],[r*.7,h*1.02],[r*.38,h*1.16],[.01,h*1.2]],C.bronze,{seg:12,wrap:3});
  else{M.drum([[r*.8,h*.8],[r*.6,h*.81]],C.roof,{seg:12,wrap:3});M.drum([[r*.6,h*.78],[.01,h*.785]],dead?C.rubble:random()<.6?C.water:C.garden,{seg:12,wrap:1});}
}
/** Flat roofs at several heights, tiled, with pools let into them. */
export function hallBlock(M,C,w,d,h,random,{fresh}={}){
  const roof=fresh?C.mended:C.roof;M.block(w,d,0,h*.62,{wall:C.stone,roof,lean:.97,bay:14});
  M.move(w*.16*(random()<.5?1:-1),0,-d*.12,()=>M.block(w*.56,d*.6,h*.62,h,{wall:C.stone,roof,lean:.95,bay:14}));
  if(random()<.6)M.move(w*.28*(random()<.5?1:-1),h*.63,d*.3,()=>M.flat(w*.26,d*.24,0,C.water,1.1));
}
/** A block of rock with a level top; `falls` {turn, width} are where water comes down its side. */
export function mesa(M,C,radius,height,seed,falls=[]){
  const random=seeded(seed),n=16,ring=(s,y,rough)=>Array.from({length:n},(_,i)=>{const a=i/n*2*Math.PI,q=radius*s*(1+rough*(random()-.5));return [q*Math.sin(a),y+(y?rough*4*(random()-.5):0),q*Math.cos(a)];});
  loft(M,[ring(1.32,0,.2),ring(1.12,height*.4,.18),ring(1.05,height*.82,.1),ring(1,height,.02)],C.rock,{tone:i=>.7+.4*((i*7)%5)/5,cap:C.paving,capTone:.95});
  for(const {turn,width} of falls)M.move(0,0,0,()=>{const x=width/2,at=(y,z)=>[[-x,y,z],[x,y,z]];const [a,b]=at(height+.3,radius*.9),[c,d]=at(height,radius*1.12),[e,f]=at(.8,radius*1.36);M.quad([c,d,b,a],[0,1,.1],C.water);const n=5,on=(q,p,i)=>q.map((v,axis)=>v+(p[axis]-v)*i/n+(axis===2?Math.sin(i*2.4)*width*.045:0));for(let i=0;i<n;i++)M.quad([on(e,f,i),on(e,f,i+1),on(c,d,i+1),on(c,d,i)],[0,.2,1],C.falls,i%2?.98:.8);M.drum([[width*.9,.7],[.01,.75]],C.water,{seg:12});},turn);
}
/** A temple: two blue towers over a brown front that comes to a point, with a tall window of coloured glass, and fins round its foot. */
export function temple(M,C,r,h,random,{skin,fresh}={}){
  const w=r*.62,deep=r*.62,front=h*.52;
  const wall=[[-w,0,deep],[w,0,deep],[w,0,-deep],[-w,0,-deep]],high=[[-w,front*.78,deep*.92],[w,front*.78,deep*.92],[w,front*.78,-deep*.92],[-w,front*.78,-deep*.92]];
  loft(M,[wall,high],C.wood,{tone:i=>i%2?.7:1});for(const s of [1,-1])tri(M,high[s>0?0:2],high[s>0?1:3],[0,front,s*deep*.8],[0,.1,s],C.wood,1);
  for(const s of [-1,1])M.quad([[s*w,front*.78,deep*.92],[s*w,front*.78,-deep*.92],[0,front,-deep*.8],[0,front,deep*.8]],[s,1,0],skin,s>0?.75:1.08);
  for(const s of [1,-1]){const z=s*(deep+.35);M.quad([[-w*.32,1.2,z],[w*.32,1.2,z],[w*.32,front*.66,z],[-w*.32,front*.66,z]],[0,0,s],C.glass,1.25);tri(M,[-w*.32,front*.66,z],[w*.32,front*.66,z],[0,front*.9,z*.97],[0,0,s],C.glass,1.25);}
  for(const s of [-1,1]){M.move(s*r*.72,0,0,()=>tower(M,skin,r*.46,h*(s>0?.94:1),random,{style:'chisel',seg:7}));M.move(s*r*.5,0,-r*.3,()=>tower(M,fresh?C.crystals[2]:C.crystals[0],r*.26,h*.72,random,{style:'crown'}));}
  for(let i=0;i<7;i++){const a=.55+i*.86;fin(M,skin,r*1.25*Math.sin(a),r*1.25*Math.cos(a),h*(.16+.14*random()),random);}
}

import shore from './palace-shore.json' with {type:'json'};
import {palaceLayout} from '../../packages/sim/palace-site.mjs';
import {seeded} from './body-strike-layout.js';
import {kept} from './steps.mjs';

// The capital around the palace on Centauri Prime, as numbers only: where the painted globe has land, the avenues, and every house. All in
// the palace's ground frame (x east, z toward the sea). palace-shore.json is the coast of the painted globe under the site, one bit a cell
// (1 = land), read from ocean-orbit-4k.webp with the globe turned as content/systems/system-bodies.json says: `near` round the city, `far`
// for the lights beyond it. The same seed gives every client the same city.
function field({x,z,step,rows},softer=0){
  const wide=rows[0].length*4,deep=rows.length;
  let cells=rows.map(row=>Float32Array.from({length:wide},(_,i)=>parseInt(row[i>>2],16)>>(3-i%4)&1));
  const cell=(i,j)=>cells[j]?.[i]??0;
  // Rounds the steps of the grid off the coast, and closes ponds a cell or two across.
  for(let pass=0;pass<softer;pass++)cells=cells.map((row,j)=>row.map((v,i)=>(4*v+2*(cell(i-1,j)+cell(i+1,j)+cell(i,j-1)+cell(i,j+1))+cell(i-1,j-1)+cell(i+1,j-1)+cell(i-1,j+1)+cell(i+1,j+1))/16));
  const sample=(read,px,pz)=>{const u=(px-x)/step,v=(pz-z)/step,i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j;
    return (read(i,j)*(1-a)+read(i+1,j)*a)*(1-b)+(read(i,j+1)*(1-a)+read(i+1,j+1)*a)*b;};
  return {step,wide,deep,cell,sample,at:(px,pz)=>sample(cell,px,pz)};
}
const near=field(shore.near,2),far=field(shore.far);
export const landFar=far.at;
export const ripple=(x,z)=>Math.sin(x*.11+3*Math.sin(z*.031))*Math.sin(z*.093+2*Math.sin(x*.043));
/** 1 on land, 0 at sea, .5 on the water's edge, which is ragged where it isn't built. */
export const landNear=(x,z)=>near.at(x,z)+.06*ripple(x,z);

// Metres to the coast, inland only (0 at sea): two chamfer passes over the grid.
const inland=(()=>{
  const {wide,deep,step}=near,d=new Float32Array(wide*deep),get=(i,j)=>i<0||j<0||i>=wide||j>=deep?1e4:d[j*wide+i];
  for(let j=0;j<deep;j++)for(let i=0;i<wide;i++)d[j*wide+i]=near.cell(i,j)>.5?1e4:0;
  const relax=(i,j,s)=>{const k=j*wide+i;if(d[k])d[k]=Math.min(d[k],get(i-s,j)+step,get(i,j-s)+step,get(i-s,j-s)+step*1.4,get(i+s,j-s)+step*1.4);};
  for(let j=0;j<deep;j++)for(let i=0;i<wide;i++)relax(i,j,1);
  for(let j=deep-1;j>=0;j--)for(let i=wide-1;i>=0;i--)relax(i,j,-1);
  return (x,z)=>near.sample(get,x,z);
})();
export const coastDistance=inland;

// Worked out the first time it is asked for: most pilots never see this city.
// Avenues: from the palace gates to the quarters, a road round the precinct and an outer ring. [half width, points].
export const avenues=[
  [7,[[-262,-60],[-335,20],[-400,120],[-375,255]]],[7,[[-262,-120],[-420,-130],[-610,-75],[-820,20],[-960,130]]],
  [8,[[12,-365],[5,-520],[-50,-690],[-150,-860]]],[6,[[-120,-350],[-290,-440],[-500,-545],[-760,-600]]],
  [6,[[145,-350],[320,-440],[540,-530],[760,-560]]],[7,[[288,-60],[430,10],[620,110],[800,260],[900,470]]],[6,[[288,20],[370,150],[430,310]]],
  [6,[[-400,120],[-300,112],[-262,60],[-262,-190],[-205,-325],[-110,-372],[135,-372],[230,-325],[288,-190],[288,60],[322,112],[370,150]]],
  [5,[[-400,120],[-420,-130],[-290,-440],[5,-520],[320,-440],[430,10],[370,150]]],
];
const segments=avenues.flatMap(([half,points])=>points.slice(1).map((b,i)=>({half,a:points[i],b})));
export function avenueDistance(x,z){
  let best=1e9;
  for(const {half,a,b} of segments){const dx=b[0]-a[0],dz=b[1]-a[1],t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz)));best=Math.min(best,Math.hypot(x-a[0]-t*dx,z-a[1]-t*dz)-half);}
  return best;
}
// Where avenues meet: a round place with a temple in the middle, {x, z, radius}.
export const plazas=[[-400,120,21],[-420,-130,21],[-290,-440,18],[5,-520,24],[320,-440,18],[430,10,21]].map(([x,z,radius])=>({x,z,radius}));
// Stone piers at the end of the harbour streets and below the palace: {from, to, half} (half the width).
export const piers=[{from:[-376,262],to:[-384,350],half:5},{from:[430,318],to:[448,402],half:5},{from:[-250,214],to:[-236,276],half:3.5},{from:[12,140],to:[12,196],half:6}];
// Quarters: each point of the city belongs to the nearest one, which sets how its streets run and what is built there: lot widths, depths
// and heights in metres [least, most], the length of a block, the space between neighbours, how many double lots, how full it is, and the
// share of [courtyard, hipped] houses (the rest are flat).
const kinds={
  dock:{lot:[6,10],deep:[7,10],tall:[4,8],block:46,gap:.3,wide:.28,fill:.96,mix:[.08,.5]},
  row:{lot:[5.5,10],deep:[7.5,11],tall:[5,12],block:54,gap:.2,wide:.14,fill:.93,mix:[.2,.45]},
  tall:{lot:[7,13],deep:[9,13],tall:[7,16],block:44,gap:.6,wide:.2,fill:.9,mix:[.34,.2]},
  villa:{lot:[10,18],deep:[11,17],tall:[4,8],block:58,gap:7,wide:.05,fill:.6,mix:[.5,.45]},
  village:{lot:[6,10],deep:[6,9],tall:[3.5,6],block:34,gap:3.5,wide:.05,fill:.7,mix:[.1,.7]},
};
export const quarters=[
  {id:'harbour',x:-330,z:140,turn:-.12,...kinds.dock},{id:'west',x:-560,z:-90,turn:.24,...kinds.row},{id:'mill',x:-360,z:-60,turn:.5,...kinds.tall},
  {id:'gardens',x:-20,z:-560,turn:.05,...kinds.villa},{id:'terrace',x:-330,z:-310,turn:-.42,...kinds.row},{id:'temple',x:350,z:-290,turn:.38,...kinds.tall},
  {id:'shore',x:400,z:190,turn:.36,...kinds.dock},{id:'lagoon',x:380,z:-40,turn:.12,...kinds.row},{id:'cape',x:760,z:330,turn:.72,...kinds.village},
  {id:'hill',x:640,z:-120,turn:-.2,...kinds.villa},{id:'delta',x:-960,z:170,turn:-.3,...kinds.village},{id:'island',x:-740,z:330,turn:1.25,...kinds.village,reach:85},
];
function quarterAt(x,z){
  let best=1e9,next=1e9,found=null;
  for(const q of quarters){const d=Math.hypot(x-q.x,z-q.z);if(d<best){next=best;best=d;found=q;}else if(d<next)next=d;}
  return {quarter:found,edge:(next-best)/2};
}
const step=(a,b,v)=>{const t=Math.max(0,Math.min(1,(v-a)/(b-a)));return t*t*(3-2*t);};
/** How built-up a place is, 0 to 1: full round the palace, thinning out into the country, in lumps rather than an even edge. */
export function built(x,z){
  const out=Math.hypot((x+20)/900,(z+70)/560),lumps=.16*Math.sin(x*.013+z*.007)+.12*Math.sin(z*.019-x*.006+2)+.08*Math.sin(x*.031+1);
  return step(1.16,.62,out+lumps*(.3+out));
}
/** Whether a place is on the palace terraces, or within `margin` metres of one. */
export const inPrecinct=(x,z,margin=0)=>palaceLayout.terraces.some(t=>Math.abs(x-t.x)<t.width/2+margin&&Math.abs(z-t.z)<t.depth/2+margin);

export const palaceHouses=kept(function*(){
  const random=seeded(2262),rows=[],between=([a,b],t)=>a+(b-a)*t;
  for(const p of plazas)rows.push({x:p.x,z:p.z,turn:0,width:13,depth:13,height:11,kind:'temple',tone:.5,quarter:quarterAt(p.x,p.z).quarter.id,plaza:true});
  for(const quarter of quarters){
    const {block,gap,wide,fill,mix}=quarter,c=Math.cos(quarter.turn),s=Math.sin(quarter.turn),back=quarter.deep[1]+1,across=2*back+7,along=block+7,reach=Math.ceil(480/across);
    // A block is two rows of lots back to back, each lot of its own width; the streets between blocks wander a little.
    for(let bv=-reach;bv<=reach;bv++,yield)for(let bu=-Math.ceil(480/along);bu<=Math.ceil(480/along);bu++)for(const side of [-1,1])for(let cursor=0;cursor<block-4.5;){
      const roll=Array.from({length:8},random),grand=roll[1]>.965;
      let width=between(quarter.lot,roll[3])*(roll[2]<wide?2.3:1),depth=between(quarter.deep,roll[4]);
      if(grand)width=depth=Math.min(quarter.deep[1],11.5);
      const first=!cursor;width=Math.min(width,block-cursor);cursor+=width+gap;
      const last=cursor>=block-4.5,u=bu*along+cursor-gap-width/2-block/2,v=bv*across+side*(back-depth/2),bend=Math.sin(u/61+quarter.x)*7;
      const lu=u+Math.sin(v/47+quarter.z)*6,lv=v+bend,x=quarter.x+lu*c+lv*s,z=quarter.z-lu*s+lv*c,half=Math.max(width,depth)/2;
      if(Math.abs(x)>1080||z<-900||z>640)continue;
      const place=quarterAt(x,z),here=built(x,z),lump=Math.sin(bu*12.9898+bv*78.233+quarter.x)*43758.5453;
      // The city ends block by block, not house by house: a street with three houses on it reads as a lit cross from above.
      if(here<.25+.35*(lump-Math.floor(lump)))continue;
      if(quarter.reach&&Math.hypot(x-quarter.x,z-quarter.z)>quarter.reach*(1+.3*Math.sin(3*Math.atan2(z-quarter.z,x-quarter.x)+1)))continue;
      if(place.quarter!==quarter||place.edge<half*.85+1.5||inPrecinct(x,z,8+half)||z>100&&Math.abs(x-palaceLayout.pad.x)<125+half)continue;
      if(landNear(x,z)<.72||inland(x,z)<9+half||avenueDistance(x,z)<half*.9+1||plazas.some(p=>Math.hypot(x-p.x,z-p.z)<p.radius+half))continue;
      if(roll[0]>fill*(.75+.25*here))continue;
      const kind=grand?(roll[5]>.5||here<.7?'temple':'tower'):roll[5]<mix[0]&&width>8?'court':roll[5]<mix[0]+mix[1]?'hip':'flat';
      const height=kind==='tower'?16+8*roll[6]:kind==='temple'?8+3*roll[6]:between(quarter.tall,roll[6]**1.7)*(.7+.3*here);
      rows.push({x,z,turn:quarter.turn-Math.cos(u/61+quarter.x)*7/61+(side<0?Math.PI:0),width,depth,height,kind,tone:roll[7]*.999,quarter:quarter.id,corner:first?-1:last?1:0});
    }
  }
  return rows;
});

/** The waterfront: short segments along the coast where the city is built up, for the quay wall and its lamps. */
export const quay=kept(function*(){
  const lines=[],s=8,level=(x,z)=>landNear(x,z)-.56;
  for(let z=-420;z<520;z+=s,yield)for(let x=-1000;x<1000;x+=s){
    const corner=[[x,z],[x+s,z],[x+s,z+s],[x,z+s]],value=corner.map(p=>level(...p)),cuts=[];
    for(let k=0;k<4;k++){const p=value[k],q=value[(k+1)%4],a=corner[k],b=corner[(k+1)%4];if(p*q<0){const t=p/(p-q);cuts.push([a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])]);}}
    if(cuts.length===2&&built(x,z)>.5)lines.push(cuts);
  }
  return lines;
});

// Trees: in lines along the avenues, in the palace gardens, and loose among the outer houses.
export const palaceTrees=kept(function*(){
  const random=seeded(1897),rows=[],plant=(x,z,height,y)=>rows.push({x,z,height:height*(.8+.4*random()),y});
  for(const {half,a,b} of segments){
    const length=Math.hypot(b[0]-a[0],b[1]-a[1]),dx=(b[0]-a[0])/length,dz=(b[1]-a[1])/length;
    for(let t=8;t<length;t+=13)for(const side of [-1,1]){const x=a[0]+dx*t-dz*side*(half-1.4),z=a[1]+dz*t+dx*side*(half-1.4);if(landNear(x,z)>.8&&inland(x,z)>14&&!plazas.some(p=>Math.hypot(x-p.x,z-p.z)<p.radius))plant(x,z,5);}
  }
  yield;
  for(const p of plazas)for(let i=0;i<12;i++)plant(p.x+(p.radius-4)*Math.cos((i+.5)*.5236),p.z+(p.radius-4)*Math.sin((i+.5)*.5236),5);
  for(let i=0;i<900;i++){const x=-1050+2050*random(),z=-880+1300*random();if(built(x,z)<.75&&built(x,z)>.02&&landNear(x,z)>.9&&inland(x,z)>25&&!inPrecinct(x,z,14)&&avenueDistance(x,z)>4)plant(x,z,6);}
  yield;
  // The park between the palace walls and the quarters.
  for(let i=0;i<900;i++){const x=-280+584*random(),z=-380+540*random();if(!inPrecinct(x,z,3)&&inPrecinct(x,z,24)&&(z<117||Math.abs(x-12)>125)&&landNear(x,z)>.8&&avenueDistance(x,z)>1)plant(x,z,6);}
  const top=id=>palaceLayout.terraces.find(t=>t.id===id).top,mid=palaceLayout.pad.x;
  for(const side of [-1,1]){
    for(let i=0;i<14;i++)plant(mid+side*17,-164-i*8.8,6.5,top('garden'));
    for(let i=0;i<9;i++)plant(mid+side*88,-172-i*12.5,6,top('garden'));
    for(const [z,deep] of [[2,84],[-108,96]])for(const dx of [-34,-22,-10,10,22,34])for(const dz of [-1,1])for(const row of [15,24])plant(mid+side*190+dx,z+dz*(deep/2-row),4.6,top('court'));
    for(let i=0;i<90;i++)plant(mid+side*(124+108*random()),-172-118*random(),7,top('grove'));
    for(let i=0;i<8;i++)plant(mid+side*(26+i*12),107,5,top('sea'));
  }
  return rows;
});

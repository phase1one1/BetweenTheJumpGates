import {seeded} from './body-strike-layout.js';
import {stepped} from './steps.mjs';

// The ordinary houses of a landing site as numbers only: every row {x, z, turn, width, depth, height, kind, tone, district} in the site's ground
// frame. The same seed gives every client the same town.
//   quarters  {x, z, turn, district, lot, deep, tall, block, gap, fill, kinds}: each place belongs to the nearest quarter, which sets how its streets
//             run and what stands there: lot widths, depths and heights in metres [least, most], the length of a block, the space between
//             neighbours, the share of lots built on, and kinds as {name: share}
//   density   (x, z) => 0..1, how built-up a place is
//   taken     (x, z, half) => true where nothing may stand
export const layoutHouses=stepped(function*({seed,quarters,density,taken,reach=480,street=8}){
  const random=seeded(seed),rows=[],between=([a,b],t)=>a+(b-a)*t;
  const nearest=(x,z)=>{let best=1e9,next=1e9,found=null;for(const q of quarters){const d=Math.hypot(x-q.x,z-q.z);if(d<best){next=best;best=d;found=q;}else if(d<next)next=d;}return {found,edge:(next-best)/2};};
  for(const quarter of quarters){
    const {block,gap,lot,deep,tall,fill,kinds}=quarter,c=Math.cos(quarter.turn),s=Math.sin(quarter.turn),back=deep[1]+1,across=2*back+street,length=block+street;
    const names=Object.entries(kinds),total=names.reduce((sum,[,share])=>sum+share,0);
    for(let bv=-Math.ceil(reach/across);bv<=Math.ceil(reach/across);bv++,yield)for(let bu=-Math.ceil(reach/length);bu<=Math.ceil(reach/length);bu++)for(const side of [-1,1])for(let cursor=0;cursor<block-lot[0]*.7;){
      const roll=Array.from({length:6},random),width=Math.min(between(lot,roll[0]),block-cursor),depth=between(deep,roll[1]);
      cursor+=width+gap;
      const u=bu*length+cursor-gap-width/2-block/2,v=bv*across+side*(back-depth/2),bend=Math.sin(u/70+quarter.x)*7;
      const x=quarter.x+u*c+(v+bend)*s,z=quarter.z-u*s+(v+bend)*c,half=Math.max(width,depth)/2,place=nearest(x,z);
      if(place.found!==quarter||place.edge<half*.8+2||taken(x,z,half)||roll[2]>fill*density(x,z))continue;
      let pick=roll[3]*total,kind=names[0][0];for(const [name,share] of names){kind=name;if((pick-=share)<0)break;}
      rows.push({x,z,turn:quarter.turn-Math.cos(u/70+quarter.x)*.1+(side<0?Math.PI:0),width,depth,height:between(tall,roll[4]**1.6),kind,tone:roll[5]*.999,district:quarter.district});
    }
  }
  return rows;
});
/** Metres from a place to the nearest of some roads [half width, [[x, z], …]], measured from the road's edge. */
export function roadDistance(roads,x,z){
  let best=1e9;
  for(const [half,points] of roads)for(let i=1;i<points.length;i++){
    const [ax,az]=points[i-1],dx=points[i][0]-ax,dz=points[i][1]-az,t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz)));
    best=Math.min(best,Math.hypot(x-ax-t*dx,z-az-t*dz)-half);
  }
  return best;
}

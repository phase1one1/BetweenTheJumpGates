import {kiloGroundFrame,kiloLayout} from './kilo-site.mjs';
import {planetBody} from './planet-flight.mjs';

// The Imperial palace on Centauri Prime: a planet landing site with its own buildings. Same ground frame as every other landing site
// (kiloGroundFrame, +Y out of the ground) and the same pad. The sea lies in front (+Z), the palace steps back from it (-Z). One layout for
// the client's meshes (apps/client/palace-court.js) and the collision boxes. The city around it is client scenery (palace-city.mjs): its
// houses are lower than any ship can fly, and the ground stops shots.
const {pad}=kiloLayout,mid=pad.x;
const both=(offset,row)=>[-1,1].map(side=>({side,x:mid+side*offset,...row}));
// A cloister: four low ranges round a garden.
const cloister=(x,z,width,depth,base)=>{const wing=10,height=7;return [
  {x,z:z-depth/2+wing/2,width,depth:wing,base,height},{x,z:z+depth/2-wing/2,width,depth:wing,base,height},
  {x:x-width/2+wing/2,z,width:wing,depth:depth-2*wing,base,height},{x:x+width/2-wing/2,z,width:wing,depth:depth-2*wing,base,height}];};
export const palaceLayout={
  pad,
  // Paved levels from the sea to the inner palace; `top` is the height of the paving.
  terraces:[
    {id:'sea',x:mid,z:88,width:250,depth:58,top:2.4},
    {id:'forecourt',x:mid,z:-2,width:240,depth:124,top:pad.deck-.4},
    {id:'hall',x:mid,z:-108,width:240,depth:88,top:11},
    {id:'garden',x:mid,z:-222,width:240,depth:140,top:8},
    {id:'inner',x:mid,z:-322,width:190,depth:60,top:11},
    ...both(190,{id:'court',z:-58,width:140,depth:216,top:2}),
    ...both(180,{id:'grove',z:-232,width:120,depth:132,top:0}),
  ],
  // Each climbs from `from` to `to`, ending at `z`; `run` is how far out it starts and on which side.
  stairs:[
    {x:mid,z:-64,width:70,from:pad.deck-.4,to:11,run:12},{x:mid,z:60,width:90,from:2.4,to:pad.deck-.4,run:14},
    {x:mid,z:117,width:110,from:-2,to:2.4,run:14},{x:mid,z:-152,width:56,from:8,to:11,run:-10},{x:mid,z:-292,width:56,from:8,to:11,run:10},
  ],
  hall:{x:mid,z:-112,width:132,depth:40,base:11,height:14},
  drum:{x:mid,z:-112,radius:19,base:25,height:6},
  dome:{x:mid,z:-112,radius:18,base:31,rise:15},
  minorDomes:[
    ...both(46,{z:-112,radius:8.5,base:25,rise:8}),{x:mid,z:-330,radius:9.5,base:22,rise:9},...both(48,{z:-330,radius:5,base:22,rise:5}),
    ...both(66,{z:52,radius:5.5,base:16.6,rise:5.5}),...both(114,{z:-8,radius:5,base:16.6,rise:5}),...both(114,{z:-222,radius:5.5,base:18,rise:5.5}),
    ...[-1,1].flatMap(side=>[-51,51].flatMap(dx=>[-151,-65,-35,39].map(z=>({x:mid+side*190+dx,z,radius:4.2,base:12.5,rise:4.6})))),
    ...both(190,{z:-108,radius:5,base:9,rise:5}),
  ],
  spires:[...both(74,{z:-90,height:46}),...both(74,{z:-134,height:60})],
  // Low ranges with a colonnade and a hipped roof.
  galleries:[
    ...both(114,{z:-8,width:12,depth:108,base:6.6,height:8}),...both(66,{z:52,width:15,depth:15,base:6.6,height:10}),
    ...both(114,{z:-222,width:12,depth:128,base:8,height:8}),...both(114,{z:-222,width:17,depth:17,base:8,height:10}),...both(114,{z:-8,width:17,depth:17,base:6.6,height:10}),
    ...[-1,1].flatMap(side=>[-51,51].flatMap(dx=>[-151,-65,-35,39].map(z=>({x:mid+side*190+dx,z,width:13,depth:13,base:2,height:10.5})))),...both(190,{z:-108,width:13,depth:13,base:2,height:7}),{x:mid,z:-330,width:128,depth:24,base:11,height:11},
    ...[-1,1].flatMap(side=>[...cloister(mid+side*190,2,112,84,2),...cloister(mid+side*190,-108,112,96,2)]),
  ],
};
// How far the planet's ground lies below the pad's level this far out.
export const groundDrop=(x,z,radius)=>radius-Math.sqrt(Math.max(0,radius*radius-x*x-z*z));

// Where a strike from above shows best, in the ground frame: the great dome and two crowded parts of the city.
export const palaceTargets=Object.freeze([
  {id:'dome',name:'The great dome',x:mid,y:palaceLayout.dome.base+palaceLayout.dome.rise,z:-112},
  {id:'harbour',name:'The harbour quarter',x:-330,z:150},{id:'shore',name:'The east shore',x:400,z:215},
].map(point=>Object.freeze({y:6-groundDrop(point.x,point.z,planetBody.radius),...point})));
/** The same points as offsets from the landing site, in the system's axes: site position + offset is the point to hit. */
export function palaceAimPoints(site){
  const f=kiloGroundFrame(site),sy=Math.sin(f.yaw),cy=Math.cos(f.yaw),sp=Math.sin(f.pitch),cp=Math.cos(f.pitch);
  return palaceTargets.map(({id,name,x,y,z})=>({id,name,x:f.x+x*cy-y*sy*sp+z*sy*cp-site.x,y:f.y+y*cp+z*sp-site.y,z:f.z-x*sy-y*cy*sp+z*cy*cp-site.z}));
}

export function palaceCollisionBoxes(){
  const boxes=[],block=(x,low,high,z,w,d,yaw=0)=>boxes.push({x,y:(low+high)/2,z,hx:w/2,hy:(high-low)/2,hz:d/2,yaw});
  const {terraces,hall,drum,dome,minorDomes,spires,galleries}=palaceLayout,width=pad.radius*2*Math.cos(Math.PI/8);
  for(const angle of [0,Math.PI/4,Math.PI/2,3*Math.PI/4])block(pad.x,0,pad.deck,pad.z,width,width*Math.tan(Math.PI/8),angle);
  for(const t of terraces)block(t.x,-14,t.top,t.z,t.width,t.depth);
  for(const g of [hall,...galleries])block(g.x,g.base-2,g.base+g.height,g.z,g.width,g.depth);
  block(drum.x,drum.base,drum.base+drum.height,drum.z,drum.radius*1.8,drum.radius*1.8);
  for(const d of [dome,...minorDomes])block(d.x,d.base,d.base+d.rise*.85,d.z,d.radius*1.5,d.radius*1.5);
  for(const s of spires)block(s.x,0,s.height,s.z,5,5);
  return boxes;
}

import {kiloLayout} from './kilo-site.mjs';

// Landing sites with buildings of their own, beside the palace (palace-site.mjs). Same ground frame (kiloGroundFrame: +Y out of the ground) and
// the same pad for each. One layout serves the client's meshes and the collision boxes; the houses round the landmarks are client scenery, lower
// than any ship can fly. Boxes hold for every state of a place: broken buildings only get lower, and no ship flies between them.
const {pad}=kiloLayout,mid=pad.x;

// Narn: the old city, inside a round wall. Each landmark names its district (content/systems/ground-districts.json).
export const oldCityLayout={
  pad,plaza:66,
  // Stepped hall: [width, depth, foot, top] of each tier, with a stair up the front.
  council:{district:'council',x:mid,z:-222,tiers:[[132,90,0,13],[100,66,13,25],[66,44,25,37],[36,26,37,47]]},
  pylons:[-1,1].flatMap(side=>[{district:'council',x:mid+side*50,z:-158,height:60},{district:'council',x:mid+side*78,z:-262,height:44}]),
  temple:{district:'temple',x:-262,z:-245,radius:36,height:68,stones:9},
  cisterns:[{district:'water',x:-288,z:18,radius:25,height:14},{district:'water',x:-262,z:88,radius:19,height:12}],
  // An aqueduct from the hills over the wall to the first cistern.
  aqueduct:{district:'water',from:[-640,-150],to:[-312,12],height:19},
  gates:[-1,1].flatMap(side=>[{district:'market',x:mid+side*44,z:128,height:30},{district:'market',x:mid+side*44,z:262,height:24}]),
  arcade:{district:'market',x:mid,z:286,width:128,depth:16,height:12},
  square:{district:'market',x:mid,z:196,width:112,depth:118},
  kitchen:{district:'homes',x:262,z:64,width:46,depth:26,height:13},
  wall:{x:0,z:0,radius:462,height:15,tower:25,towers:34,gates:[0,Math.PI/2,Math.PI,-Math.PI/2]},
};

// Coriana VI: a farming settlement of domes and huts round a packed-earth field, on a long island.
export const farmLayout={
  pad,
  domes:[{x:158,z:-34,radius:36,height:25},{x:232,z:38,radius:27,height:19},{x:222,z:-112,radius:23,height:17},{x:128,z:-128,radius:17,height:13}].map(row=>({district:'homes',...row})),
  greenhouses:[0,1,2,3,4].map(i=>({district:'fields',x:-118-i*25,z:112,width:18,depth:104,height:9})),
  tanks:[{x:-150,z:-92,radius:15,height:20},{x:-186,z:-104,radius:15,height:20},{x:-168,z:-140,radius:12,height:15}].map(row=>({district:'water',...row})),
  pumps:{district:'water',x:-118,z:-128,width:30,depth:22,height:12},
  mast:{district:'relay',x:14,z:-206,height:66,width:7},
  relay:{district:'relay',x:44,z:-198,width:34,depth:22,height:11},
};
// New Harbor: a landing platform on legs above the sea, with a quay for supply ships.
export const seaLayout={
  pad,deck:7,
  platforms:[{x:104,z:-26,width:92,depth:70},{x:12,z:-116,width:58,depth:96}],
  domes:[{x:122,z:-30,radius:22,height:18},{x:82,z:-42,radius:12,height:11}],
  crane:{x:12,z:-142,width:9,height:44},store:{x:-2,z:-96,width:18,depth:36,height:9},
  bridges:[{x:52,z:-10,width:14,depth:10},{x:12,z:-54,width:12,depth:28}],buoys:[[-92,66],[-150,-64],[60,152]],
};
// Vega VII: a survey camp among basalt ridges, left when the coring stopped.
export const surveyLayout={
  pad,derrick:{x:-116,z:-86,width:15,height:62},trench:{x:-96,z:24,length:250,width:34,turn:.5},
  huts:[{x:96,z:-54,width:28,depth:15,height:9},{x:124,z:-18,width:22,depth:14,height:8},{x:88,z:-96,width:18,depth:18,height:12}],
  ridges:[[40,-260,330,90,46,.1],[-250,-190,240,80,40,.9],[270,60,90,260,42,.1],[190,-190,120,90,34,-.5],[-60,270,300,80,36,-.15],[-330,90,90,230,38,.2]],
};

// The Veiled Refuge: a ring of standing stones round the pad and a tower behind it.
export const circleLayout={
  pad,tower:{x:mid,z:-152,radius:19,height:70},
  stones:Array.from({length:10},(_,i)=>{const a=(i+1.5)/12*2*Math.PI+Math.PI;return {x:mid+92*Math.sin(a),z:pad.z+92*Math.cos(a),turn:a+Math.PI,width:11,height:i%2?26:38};}),
};
// Minbar: Yedor, a city of crystal on both banks of a river. `healing` is the hall whose roof a rescue ship can hold over.
const healing={district:'healing',x:mid+26,z:-216,width:64,depth:46,height:30};
export const crystalCityLayout={
  pad,healing,halls:[healing,{district:'river',x:-196,z:58,width:52,depth:30,height:15},{district:'workers',x:246,z:96,width:74,depth:32,height:17},{district:'temple',x:-160,z:-222,width:44,depth:34,height:20}],
  spires:[{district:'temple',x:-236,z:-196,radius:17,height:70,hue:1},{district:'temple',x:-276,z:-168,radius:12,height:54,hue:0},{district:'temple',x:-254,z:-240,radius:12,height:50,hue:2},{district:'temple',x:-206,z:-160,radius:9,height:40,hue:0},
    {district:'healing',x:mid-46,z:-250,radius:13,height:60,hue:0},{district:'healing',x:mid+92,z:-250,radius:12,height:52,hue:1},{district:'workers',x:310,z:58,radius:11,height:48,hue:0},{district:'river',x:-262,z:92,radius:12,height:52,hue:2},{district:'river',x:-116,z:228,radius:11,height:46,hue:1}],
  river:{half:15,points:[[-700,-60],[-460,-30],[-330,60],[-160,20],[-90,120],[30,150],[130,90],[250,170],[420,150],[700,260]]},
  bridges:[{x:12,z:146,length:46,turn:0},{x:-148,z:72,length:48,turn:.4}],
};

function boxes(rows){
  const out=[],width=pad.radius*2*Math.cos(Math.PI/8);
  const block=(x,low,high,z,w,d,yaw=0)=>out.push({x,y:(low+high)/2,z,hx:w/2,hy:(high-low)/2,hz:d/2,yaw});
  for(const angle of [0,Math.PI/4,Math.PI/2,3*Math.PI/4])block(pad.x,0,pad.deck,pad.z,width,width*Math.tan(Math.PI/8),angle);
  rows(block);return out;
}
export const oldCityBoxes=()=>boxes(block=>{
  const {council,pylons,temple,cisterns,gates,arcade,kitchen}=oldCityLayout;
  for(const [w,d,low,high] of council.tiers)block(council.x,low-8,high,council.z,w,d);
  for(const p of [...pylons,...gates])block(p.x,-8,p.height,p.z,8,8);
  block(temple.x,-10,temple.height*.5,temple.z,24,24);block(temple.x,temple.height*.5,temple.height,temple.z,15,15);
  for(const c of cisterns)block(c.x,-8,c.height,c.z,c.radius*1.8,c.radius*1.8);
  for(const b of [arcade,kitchen])block(b.x,-8,b.height,b.z,b.width,b.depth);
});
const round=(block,rows)=>{for(const row of rows)block(row.x,-8,row.height,row.z,row.radius*1.7,row.radius*1.7);},square=(block,rows)=>{for(const row of rows)block(row.x,-8,row.height,row.z,row.width,row.depth??row.width);};
export const farmBoxes=()=>boxes(block=>{const L=farmLayout;round(block,[...L.domes,...L.tanks]);square(block,[...L.greenhouses,L.pumps,L.relay,L.mast]);});
export const seaBoxes=()=>boxes(block=>{
  const L=seaLayout,raised=rows=>rows.map(row=>({...row,height:row.height+L.deck}));
  for(const p of [...L.platforms,...L.bridges])block(p.x,L.deck-3,L.deck,p.z,p.width,p.depth);round(block,raised(L.domes));square(block,raised([L.crane,L.store]));
});
export const surveyBoxes=()=>boxes(block=>square(block,[surveyLayout.derrick,...surveyLayout.huts]));
// By design form (station-designs.mjs).
export const circleBoxes=()=>boxes(block=>{const {tower,stones}=circleLayout;round(block,[tower]);for(const s of stones)block(s.x,-8,s.height,s.z,s.width,6,s.turn);});
export const crystalCityBoxes=()=>boxes(block=>{round(block,crystalCityLayout.spires);square(block,crystalCityLayout.halls);});
export const siteBoxes={oldcity:oldCityBoxes,farm:farmBoxes,sea:seaBoxes,survey:surveyBoxes,circle:circleBoxes,crystalcity:crystalCityBoxes};

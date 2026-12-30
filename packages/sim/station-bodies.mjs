import {systemProfiles} from './galaxy-sortie.mjs';
import {kiloGroundFrame,kiloCollisionBoxes} from './kilo-site.mjs';
import {palaceCollisionBoxes} from './palace-site.mjs';
import {siteBoxes} from './site-layouts.mjs';
import {stationDesignFor} from './station-designs.mjs';
import {gateMouthScale,gateRailStretch,gateTilt,gateScale} from './jump-timing.mjs';
import {diplomaticBlades,hasPromenade,promenade} from './station-structures.mjs';
import {designBoxes,orientBoxes} from './station-envelopes.mjs';

export const babylonPose = Object.freeze({yaw:0,pitch:0,roll:.23});

export const babylonScale=12, orbitalPortScale=2.6;
export const arrivalStandOff=160;
export const dockLining={back:68,lip:90,radius:5.4,thickness:1.15,count:24};
// Closed forward bow, shared by the renderer and collision, measured on the canon side view (2026-12-04):
// the drum's rounded front dome (dome, [z,radius], turns with the drum), a narrow neck, then the small command
// sphere (sphere, static) whose front carries a toothed rim around a solid face disc. Its only opening is a
// docking bay with open doors, recessed through the raised hub into the sphere (doors.back is its back wall).
// Docking is a request within range, so no ship flies into the bow.
export const babylonBow=Object.freeze({
  dome:[[59.2,10.8],[60.5,10.3],[62.2,10.0],[63.9,9.5],[65.6,8.6],[67.3,7.1],[68.4,5.4]],
  neck:{back:68.4,front:72.6,radius:4.4},
  sphere:[[72.6,4.8],[74,6.0],[76,6.9],[78,7.2],[80,6.9],[82,6.0],[83.3,5.4]],
  rim:{back:83.3,front:86.6,inner:5.2,outer:6.2},disc:86,
  hub:{halfX:3.55,halfY:2.95,top:87.6},doors:{halfWidth:3,halfHeight:2.35,back:80,front:dockLining.lip},
});
// The docking arm: one long, flat, solid plate along the top of the drum from the cobra bays to the bow,
// falling towards the bay end. Outline is [z, half width, underside y]; thick is its depth.
export const babylonDeck=Object.freeze({thick:2,outline:[[38,3,15.8],[46,5.5,15.4],[56,6.5,14.8],[66,6,12.6],[76,4.6,10.4]]});
// The arm's keel wall (pylon): a dark plate from inside the arm down into the neck and command sphere
// (approved-bay-01), about 7 u tall and 8 long, behind the bay face and clear of the dock approach.
export const babylonKeel=Object.freeze({width:2.4,bottom:4,top:11.2,z:74,length:8});
// Two flat spear prongs carry the arm forward past the bay face, sloping gently down:
// [x,y,z,width,height] stations from root to spear tip.
export function babylonProng(side){
  const root=[side*2.4,10.2,74],pitch=-.096,length=23;
  return [0,.3,.55,.78,.9,1].map((t,i)=>[root[0],root[1]+Math.sin(pitch)*length*t,root[2]+Math.cos(pitch)*length*t,
    [3.6,3.2,2.8,2.3,1.9,.1][i],[2,1.8,1.6,1.35,1.1,.08][i]]);
}
// Site coordinates stay at the public berth while the hull extends away from it.
export function stationOrigin(site,babylon){
  if(babylon)return {x:site.x,y:site.y,z:site.z-dockLining.lip*babylonScale-arrivalStandOff};
  const [dx,dy,dz]=site.departure??[0,0,-1];
  const offset=70*orbitalPortScale/Math.hypot(dx,dy,dz);
  return {x:site.x-dx*offset,y:site.y-dy*offset,z:site.z-dz*offset};
}
function scaled(parts,scale){
  return parts.map(p=>({...p,x:p.x*scale,y:p.y*scale,z:p.z*scale,hx:p.hx*scale,hy:p.hy*scale,hz:p.hz*scale}));
}
// Mesh dimensions are full lengths in the renderer. The contact solver uses half extents.
function box(x,y,z,width,height,depth,yaw=0,pitch=0,roll=0) {
  return {x,y,z,hx:width/2,hy:height/2,hz:depth/2,yaw,pitch,roll};
}

function cylinderZ(boxes,x,y,low,high,radius) {
  // Three overlapping chords retain the rounded sides without a square outer envelope.
  for (const angle of [0,Math.PI/3,-Math.PI/3])
    boxes.push(box(x,y,(low+high)/2,radius*Math.sqrt(3),radius,high-low,0,0,angle));
}

function strut(boxes,from,to,w,h) {
  const [dx,dy,dz]=to.map((v,i)=>v-from[i]);
  boxes.push(box(...from.map((v,i)=>(v+to[i])/2),w,h,Math.hypot(dx,dy,dz),
    Math.atan2(dx,dz),Math.atan2(dy,Math.hypot(dx,dz))));
}

const babylon=[];
for (const [a,b,r] of [[-108,-100,5.8],[-100,-80,4.5],[-80,-72,8.6],[-72,-40,4.8],
  [-40,-34,6.6],[-34,-26,9],[-26,-20,11.4],[-20,16,10.7],[16,25,11.8],[25,46,11.1],
  [46,57,12.3],[57,59.2,11]])
  cylinderZ(babylon,0,0,a,b,r);
// Ring of boxes between two radii: the toothed rim around the recessed face.
function annulus(boxes,low,high,inner,outer,n=12){
  for(let i=0;i<n;i++){
    const a=2*Math.PI*i/n,r=(inner+outer)/2;
    boxes.push(box(r*Math.cos(a),r*Math.sin(a),(low+high)/2,outer-inner,2*outer*Math.tan(Math.PI/n),high-low,0,0,-a));
  }
}
{
  const {dome,neck,sphere,rim,disc,hub,doors}=babylonBow;
  // Each profile step becomes a cylinder at the larger of its two radii.
  for(const prof of [dome,sphere])for(let i=1;i<prof.length;i++)cylinderZ(babylon,0,0,prof[i-1][0],prof[i][0],Math.max(prof[i-1][1],prof[i][1]));
  cylinderZ(babylon,0,0,neck.back,neck.front,neck.radius);
  cylinderZ(babylon,0,0,rim.back,disc,rim.outer);
  annulus(babylon,disc,rim.front,rim.inner,rim.outer);
  // The hub turns with the bow, so its collision is the round envelope of hub and doors.
  // The face is flush: hub and cross arms rise together to hub.top across the whole disc.
  cylinderZ(babylon,0,0,disc,hub.top,rim.inner);
}
for (const [from,to,w,h] of [[[0,6,-39],[0,15,-24],3,2.2],[[0,15,-24],[0,14.8,57],3.2,2],
])
  strut(babylon,from,to,w,h);
{
  const {thick,outline}=babylonDeck;
  for(let i=1;i<outline.length;i++){
    const [z0,h0,y0]=outline[i-1],[z1,h1,y1]=outline[i];
    strut(babylon,[0,y0+thick/2,z0],[0,y1+thick/2,z1],2*Math.max(h0,h1),thick);
  }
  // The arm's keel wall down into the neck and command sphere.
  const keel=babylonKeel;
  babylon.push(box(0,(keel.bottom+keel.top)/2,keel.z,keel.width,keel.top-keel.bottom,keel.length));
}
for (const side of [-1,1]) {
  const prong=babylonProng(side);
  for(const [i,j] of [[0,2],[2,4],[4,5]])strut(babylon,prong[i].slice(0,3),prong[j].slice(0,3),prong[i][3],prong[i][4]);
  // Collector boom: the greebled grey pod along the neck that carries the fins.
  babylon.push(box(side*12,0,-12.5,3.4,7,37));
  for (const z of [-19,-9.8,-.6]) for (const dir of [-1,1]) {
    babylon.push(box(side*12,dir*4,z,.9,1.4,.9),box(side*12,dir*11,z,.25,14,6),
      box(side*12,dir*25,z,.25,14,3.8));
  }
}

const fullBabylon=scaled(babylon,babylonScale);
const gate=[];
for (let i=0;i<4;i++) {
  const a=(i+.5)*Math.PI/2,roll=Math.PI/2-a;
  for(let bay=0;bay<10;bay++){
    const z=(-53.1+11.8*bay)*gateRailStretch;
    const radius=46*gateMouthScale-z*gateTilt;
    gate.push(box(radius*Math.cos(a),radius*Math.sin(a),z,7.08*gateMouthScale,5.9*gateMouthScale,11.8*gateRailStretch,0,0,roll));
    gate.push(box((radius+6*gateScale)*Math.cos(a),(radius+6*gateScale)*Math.sin(a),z,22.42*gateMouthScale,3.54*gateMouthScale,5*gateRailStretch,0,0,roll));
  }
}
const kilo=kiloCollisionBoxes(),groundForms={palace:palaceCollisionBoxes(),...Object.fromEntries(Object.entries(siteBoxes).map(([form,make])=>[form,make()]))};// a landing site's buildings by its design form
const portBase=[box(0,0,0,35,24,75),box(0,0,0,12,42,95)];
for (const z of [-30,30]) {
  portBase.push(box(0,0,z,74,4,4));
  const n=16;
  for (let i=0;i<n;i++) {
    const a=2*Math.PI*i/n;
    portBase.push(box(35*Math.cos(a),35*Math.sin(a),z,3,70*Math.tan(Math.PI/n),3,0,0,-a));
  }
}
const regions=new Map();
function regional(system,culture) {
  const key=['new_harbor','meridian_spur'].includes(system)?system:culture;
  if (regions.has(key)) return regions.get(key);
  const parts=key==='minbari'?[]:[...portBase];
  if(hasPromenade(key)){
    const {radius,thickness,depth,z,segments}=promenade;
    parts.push(box(0,0,z/2,12,12,z),box(0,0,z,2*radius,3,4),box(0,0,z,3,2*radius,4));
    for(let i=0;i<segments;i++){
      const a=i*2*Math.PI/segments;
      parts.push(box(radius*Math.cos(a),radius*Math.sin(a),z,thickness,2*radius*Math.tan(Math.PI/segments),depth,0,0,-a));
    }
  }
  if (key==='new_harbor') {
    for (const x of [-39,39]) {
      cylinderZ(parts,x,0,-38,38,17.5);
      for (const z of [-25,0,25]) parts.push(box(Math.sign(x)*52,18,z,24,3,4));
    }
  } else if (key==='meridian_spur') {
    parts.push(box(-40,-35,-25,68,54,65,.2,-.42,-.3));
    for (const y of [-14,0,14]) parts.push(box(-30,y,-15,75,3.4,6));
  } else if (key==='centauri') {
    parts.push(box(0,-8,5,110,14,31));
    for (const x of [-35,0,35]) {
      parts.push(box(x,26,0,x===0?19:14,x===0?69:52,x===0?19:14),box(x,54,0,12,25,12));
      for(let i=0;i<4;i++)parts.push(box(x,i*9+8,0,23,1,22));
    }
  } else if (key==='minbari') {
    parts.push(box(0,-4,0,25,105,25),box(0,45,0,11,26,11));
    for(const blade of diplomaticBlades()){
      const atrium=blade[2];
      strut(parts,[0,-8,0],[atrium.x,atrium.y,atrium.z],4.2,4.2);
      for(let i=1;i<blade.length;i++){
        const a=blade[i-1],b=blade[i];
        strut(parts,[a.x,a.y,a.z],[b.x,b.y,b.z],a.width+b.width,a.depth+b.depth);
      }
    }
  } else if (key==='narn'||key==='drazi') {
    parts.push(box(0,20,3,9,45,9));
    for (const x of [-1,1]) for(let i=0;i<4;i++)
      parts.push(box(x*(21+i*7),-i*2,22-i*13,26,9,38,x*(key==='narn'?.34:.75)));
  } else if (key==='league'||key==='frontier') {
    for (const x of [-39,0,39]) parts.push(box(x,-4,0,44,3,44),box(x,6,0,35,15,35));
  } else {
    for (const x of [-32,32]) for(const z of [-28,0,28]) parts.push(box(x,10,z,22,18,22));
  }
  const result=scaled(parts,orbitalPortScale);
  regions.set(key,result);
  return result;
}

export function inBabylonDockApproach(pilot,site) {
  if (site.id!=='station') return false;
  const dx=pilot.x-site.x,dy=pilot.y-site.y,dz=pilot.z-site.z;
  const s=Math.sin(babylonPose.yaw),c=Math.cos(babylonPose.yaw);
  const axial=dx*s+dz*c+arrivalStandOff;
  return axial>=(dockLining.back-dockLining.lip)*babylonScale && axial<=110 && Math.hypot(dx*c-dz*s,dy)<=dockLining.radius*babylonScale;
}

// Redesigned orbital ports (station-designs.mjs): the envelope boxes turned to the site's departure, built once per port and
// departure so the box arrays keep their identity (hullBound and the sweep caches key on it). Null keeps the old regional boxes.
const designed=new Map();
function designPortBoxes(site) {
  const departure=site.departure??[0,0,-1],key=site.id+'|'+departure.join(',');
  if(!designed.has(key)) {
    let boxes=null;
    try{const local=designBoxes(site.id);boxes=local?orientBoxes(local,departure):null;}
    catch(error){console.error('station envelope for '+site.id+' falls back to the regional boxes: '+error.message);} // one failure stays local
    designed.set(key,boxes);
  }
  return designed.get(key);
}

// layout:true returns the pre-redesign regional boxes. World layout (the gate distance in flight.mjs) uses them, so the
// station redesign never moves a gate or the gate- and landmark-relative mission points; the new hulls are checked
// against that fixed gate lane instead (station-envelopes.test.mjs).
export function stationBodies(world,{layout=false}={}) {
  const bodies=[];
  const epsilon=(world.systemId??'epsilon')==='epsilon';
  for (const site of world.sites??[]) {
    let boxes,pose,y=site.y;
    if(site.kind==='gate'){boxes=gate;if(site.yaw)pose={yaw:site.yaw};}
    else if(epsilon && site.id==='station') { boxes=fullBabylon; pose=babylonPose; }
    else if(site.surface) {
      // A planet landing site is the Epsilon III weather station, or the buildings its design form names, set on the planet below the marker.
      bodies.push({id:site.id,name:site.name,...kiloGroundFrame(site),boxes:groundForms[stationDesignFor(site.id)?.form]??kilo});
      continue;
    }
    else if(!epsilon && site.kind==='port') boxes=(!layout&&designPortBoxes(site))||regional(world.systemId,world.profile?.culture??systemProfiles[world.systemId]?.culture??'neutral');
    else continue;
    const origin=boxes===fullBabylon || (!epsilon && site.kind==='port' && !site.surface) ? stationOrigin(site,epsilon) : {x:site.x,y,z:site.z};
    bodies.push({id:site.id,name:site.name,...origin,yaw:0,pitch:0,roll:0,...pose,boxes});
  }
  return bodies;
}

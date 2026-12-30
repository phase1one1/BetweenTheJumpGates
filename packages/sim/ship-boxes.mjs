// Sortie collision proxies in the procedural renderer's local frame (+Z nose).
// Dimensions are authored against apps/client/{shuttle,civil-ships,starfury,
// faction-fighters,scene}.js. Omit small panel strips and decorative markings.
import {capitalScale,hullSpatialScale} from './capital-hulls.mjs';
import {caravanBoxes,caravanScale,cargoFreighterScale} from './caravan.mjs';
import {octurionRailSections,octurionWingSections} from './octurion.mjs';
import {maximusBoxes} from './maximus.mjs';
import {battlecrabCore,battlecrabLimbs,shadowWreckCore,shadowWreckLimbs} from './shadow-vessel.mjs';
import {vorlonFighterBoxes,vorlonTransportBoxes,vorlonPlanetKillerBoxes} from './vorlon-ships.mjs';
import {technomageBoxes} from './technomage-ship.mjs';
import {sunHawkBoxes} from './sun-hawk.mjs';
import {scoutBody,scoutTubes} from './shadow-scout.mjs';
import {darkShipBody,darkShipTubes} from './dark-ship.mjs';
import {bulkFreighterBoxSpecs} from './bulk-freighter-layout.mjs';
import {novaBoxSpecs} from './nova-layout.mjs';
import {olympusBoxSpecs} from './olympus-layout.mjs';
import {thunderboltBoxSpecs} from './thunderbolt-layout.mjs';
import {shadowFighterBoxes} from './shadow-fighter-layout.mjs';
import {sharlinCrest,sharlinVentral} from './sharlin-layout.mjs';
import {earthforceOneBoxes} from './earthforce-one.mjs';
import {earthWreckBoxes} from './earth-wreck.mjs';
import {galleryBreacherBoxes,galleryCarrierBoxes,galleryScoutBoxes} from './gallery-ships.mjs';
import {planetKillerClaws,planetKillerControl,planetKillerFingers,planetKillerHub,planetKillerSpines} from './shadow-planet-killer.mjs';
const box = (x,y,z,width,height,depth,angles) =>
  Object.freeze({x,y,z,hx:width/2,hy:height/2,hz:depth/2,...angles});
const sides = build => [-1,1].flatMap(build);

// Sample the tapered cross-sections of a loft between its authored stations.
function loft(sections, x = 0) {
  return sections.slice(1).map(([z,width,bottom,top], i) => {
    const [prevZ,prevWidth,prevBottom,prevTop] = sections[i];
    return box(x,(top+bottom+prevTop+prevBottom)/4,(z+prevZ)/2,
      width+prevWidth,(top-bottom+prevTop-prevBottom)/2,z-prevZ);
  });
}

// One box for each stretch of a battlecrab limb.
const limbBoxes=side=>stations=>stations.slice(1).map(([x,w,h,y,z],i)=>{
  const [px,pw,ph,py,pz]=stations[i];
  return box(side*(x+px)/2,(y+py)/2,(z+pz)/2,Math.hypot(x-px,z-pz),h+ph+Math.abs(y-py),w+pw,
    {yaw:-side*Math.atan2(z-pz,x-px)});
});

function sharlinBladeBoxes(profile, sign, side) {
  return profile.slice(1).map(([y, aft, fore, thickness, x = 0], i) => {
    const [y0, aft0, fore0, thickness0, x0 = 0] = profile[i];
    const roll = sign * side * Math.atan2(x - x0, y - y0);
    return box(side * (x + x0) / 2, sign * (y + y0) / 2, (aft + aft0 + fore + fore0) / 4,
      (thickness + thickness0) * Math.cos(roll), Math.hypot(y - y0, x - x0),
      (fore + fore0 - aft - aft0) / 2, {roll});
  });
}

// Stepped approximations of bulbous hulls and engine pods. Narrow end caps
// keep the overall length while leaving space around each tapered end.
function pod(x,y,z,width,height,depth) {
  return [[-.40,.20,.59],[-.20,.20,.915],[0,.20,1],[.20,.20,.915],[.40,.20,.59]]
    .map(([offset,length,scale]) => box(x,y,z+offset*depth,width*scale,height*scale,depth*length));
}

// A stepped strip follows each thin wing polygon in its own plane. Leave
// distinct intervals separate so a concave edge doesn't become solid.
function fin(points, angle = 0, thickness = .18, step = 1.5, y = 0) {
  const xs = points.map(([x]) => x);
  const min = Math.min(...xs), max = Math.max(...xs);
  const strips = Math.ceil((max-min)/step);
  const width = (max-min)/strips;
  const pieces = [];
  for (let i=0; i<strips; i++) {
    const x = min+(i+.5)*width;
    const edges = points.flatMap(([x0,z0], j) => {
      const [x1,z1] = points[(j+1)%points.length];
      return x>=Math.min(x0,x1) && x<Math.max(x0,x1) ?
        [z0+(z1-z0)*(x-x0)/(x1-x0)] : [];
    }).sort((a,b) => a-b);
    for (let j=0; j+1<edges.length; j+=2)
      pieces.push(box(x*Math.cos(angle),y+x*Math.sin(angle),(edges[j]+edges[j+1])/2,
        width,thickness,edges[j+1]-edges[j],{roll:-angle}));
  }
  return pieces;
}

const meridian = [
  ...loft([[-14.8,3,-1.65,1.45],[-12.8,4.15,-2,1.9],[-8.5,5.45,-2,2.47],[-3,5.65,-1.95,2.75],
    [3.8,5.15,-1.85,2.35],[7.3,4.65,-1.7,1.8],[11,4.05,-1.55,1.22],[14.1,3.23,-1.38,.52],[15.45,2.94,-1.2,.22]]),
  ...loft([[-12,2,2.28,3.12],[-9.6,2.32,2.33,3.73],[3.7,2.27,2.21,3.5],[6.6,1.88,1.83,2.91],[8,1.54,1.65,2.3]]),
  box(0,3.88,-5.45,.95,.63,6.9),box(0,.04,-14.57,4.56,2.7,1.34),
  ...sides(s => [
    ...loft([[-15.8,1.12,-1.23,1.05],[-15.6,1.42,-1.58,1.37],[-14.15,1.65,-1.69,2.64],
      [-11.4,1.49,-1.64,2.84],[-7,1.24,-1.4,2.42],[-4.8,.65,-.92,1.42]],s*4.33),
    box(s*4.33,2.78,-11.8,1.65,.58,4),box(s*1.51,3.59,-4, .74,.74,11.6),
  ]),
];
const kestrel = [
  ...loft([[-12,2,-1.8,.9],[-9,3.5,-1.75,1.85],[-1,3.35,-1.6,2.15],[7,2,-1.15,1.35],[11,1.24,-.9,.65],[15,.48,-.65,-.05]]),
  ...loft([[-4,1.6,1.7,2.32],[-1.4,1.54,1.9,3],[3,1.24,1.75,2.84],[7,.7,1.2,1.48]]),
  ...sides(s => [
    ...fin([[s*2,4],[s*6.1,-.55],[s*8.7,-8.1],[s*6.5,-8.7],[s*2,-6]],0,.9,1.3,-.24),
    ...loft([[-13.51,1.08,-.98,.75],[-13.2,1.5,-1.3,1.2],[-10.6,1.55,-1.5,1.52],[-3,1.27,-1.12,1.1],[.5,.77,-.75,.64]],s*5.1),
    box(s*5.9,2.15,-10.5,.25,3.1,4.1,{roll:s*.53}),
  ]),
];
const frontier = [
  ...loft([[-15,5.5,-3,3],[-12,7,-3.5,3.5],[4,7,-3.5,3.5],[10,5.5,-3,3],[14,3,-2,2]]),
  ...loft([[0,2.4,3.1,4.1],[4,2.4,3.3,5],[9,2,3,4.7],[12,1.3,2.4,3]]),
  ...sides(s => loft([[-15.35,1.4,-2.1,1.2],[-15,1.8,-2.7,1.8],[-12,2.1,-2.8,2.2],
    [-3,1.8,-2.5,2],[2,1.1,-2,1]],s*7.5)),
];

const swift = [
  ...pod(0,0,1,2.8,2.1,13),...pod(0,.8,2,1.8,1.2,3),
  ...sides(s => [box(s*1.8,0,-2,.5,.45,4,{yaw:s*.65}),...pod(s*2.8,0,-4,1.4,1.7,7)]),
];
const gantry = [
  box(0,0,-4,12,3.2,4),box(-3,2,-2,3,2.3,5),
  ...sides(s => [box(s*5,0,2,1.4,1.8,15),box(s*4,-.8,8,3,1,1.6)]),
  ...[-2,.4,2.8].map(z => box(0,-1,z,5,3,1.9)),
];
const lantern = [
  ...pod(0,0,0,5.5,4.8,19),...pod(0,2.2,4,3.3,1.6,4),
  ...sides(s => pod(s*2.1,-.9,-7,2,2.2,5)),
];
export const evacuationHullScale=1.55;
const dawnlight=Object.freeze(lantern.map(({x,y,z,hx,hy,hz})=>
  box(x*evacuationHullScale,y*evacuationHullScale,z*evacuationHullScale,
    2*hx*evacuationHullScale,2*hy*evacuationHullScale,2*hz*evacuationHullScale)));

const starfury = [
  box(0,0,0,2.7,4,4.2),box(0,0,-2.6,1.65,3.2,2.6),
  box(0,.25,2.62,1.7,2.8,1.64,{pitch:.12}),
  ...sides(s => [
    box(s*1.15,-.9,2.15,.28,.28,2.4),
    ...sides(t => {
      const roll = -Math.atan2(t*3.65,s*4.35);
      const x = s*5.25, y = t*4.55;
      return [
        box(s*3.075,t*2.725,-.45,Math.hypot(4.35,3.65,.4),.76,2.9,{roll}),
        box(s*3.35,t*2.9,-2.10,Math.hypot(4.35,3.65,.4)*.6,.66,.78,{roll}),
        box(x,y,-.84,1.68,1.21,4.95),box(x,y,-.84,1.21,1.68,4.95),
        ...sides(edge => [box(x+edge*.88,y,-3.05,.18,1.45,1.7,{yaw:-edge*.20})]),
      ];
    }),
  ]),
];

const skySerpent = [
  box(0,0,0,9.5,1.8,3.4),...pod(0,.91,.3,3.3,.95,2.7),
  box(0,0,-4.1,10.8,.7,.65),box(0,0,4.3,10.8,.7,.65),
  ...sides(s => [
    ...fin([[s*4,-8],[s*5.8,-4.5],[s*5.8,3.6],[s*4.3,8.4],[s*4.8,3.2],[s*4.8,-3.8]],0,.42,.3),
    box(s*4.75,0,5.9,.42,.5,1.4),...pod(s*2.6,0,-3.2,1.35,1.35,3.8),
    box(s*1.85,0,3.1,.55,.65,2.2),
  ]),
];
const flyer = [
  ...pod(0,0,0,5.1,2.3,12),
  ...sides(side=>[
    ...pod(side*.7,.7,.5,1.3,1.4,12.6),
    ...[-3.3,3].flatMap(z=>[
      ...pod(side*5.6,.8,z,1.16,3,5.8),
      box(side*3.7,-.05,z-.4,4,.4,.5),
    ]),
  ]),
];
const nial = [
  ...pod(0,0,-.3,3.2,3.2,5.1),...pod(0,.15,1.1,2.35,2.35,2.5),
  ...sides(s=>[box(s*.44,-.2,4.6,.4,.4,7.4)]),
  ...[Math.PI/2,Math.PI*7/6,Math.PI*11/6].flatMap(angle => [
    ...fin([[.95,2.3],[2.4,1.4],[4.1,-.05],[5.5,-1.75],[7.35,-3.05],[7.35,-6.8],[5.5,-5.5],[3.25,-5],[1,-3.4]],angle,.7),
    ...[-.4,.4].flatMap(t=>{
      const x=Math.cos(angle)*7.1-Math.sin(angle)*t,y=Math.sin(angle)*7.1+Math.cos(angle)*t;
      return pod(x,y,-5.05,.92,.92,3.2);
    }),
  ]),
];
const frazi = [
  ...loft([[-7.3,3.45,-1.18,.94],[-5.1,4.65,-1.39,1.6],[-2.4,4.95,-1.27,1.91],
    [.25,4.78,-1.16,1.8],[2.6,4.25,-.95,1.0]]),
  box(0,-.52,3.1,1.65,1.03,1.8),
  ...sides(s=>[
    box(s*4.12,-.18,4,1.05,.99,3.4),box(s*4.02,-.2,7.5,.56,.52,3.8),
    box(s*3.2,.1,5.15,.46,.46,5.75),box(s*3.61,1.65,-6.35,.46,3.48,1.75),
    box(s*2.7,0,-7.45,1.22,1.22,.85),
  ]),
];
const sentri = [
  ...pod(0,.22,-2.0,3.7,1.95,6.05),
  ...sides(s => [
    ...fin([[0,-5.4],[s*3,-4.95],[s*6,-3.45],[s*8.2,-1.34],[s*9.65,1.13],[s*10.49,5.14],
      [s*9.5,3.06],[s*8,1.67],[s*6,.30],[s*3,-.80],[0,-1.05]],0,.62,.8),
    box(s*3.6,-.13,-.01,.47,.47,3.06),box(s*.82,-.16,-4.53,.9,.70,2.56),
  ]),
];

const drone = Object.freeze([
  // The 6.42 m long dodecahedral core tapers quickly near both tips.
  box(0,0,0,5,5.1,2.15),box(0,0,-1.77,3.9,4.4,1.39),box(0,0,1.77,3.9,4.4,1.39),
  box(-.4,0,2.82,1.42,1.85,.78),box(.4,0,-2.82,1.42,1.85,.78),
  // Tangent segments follow the visible 10 m torus and leave its aperture open.
  ...Array.from({length:16},(_,i) => {
    const angle = i*Math.PI/8;
    return box(5*Math.cos(angle),5*Math.sin(angle),0,2.05,.6,.6,{roll:-angle-Math.PI/2});
  }),
]);
const prize = Object.freeze([box(0,0,0,9,5,24),box(-7,0,-2,6,4,13),box(5,-1,-7,4,4,8)]);
const traffic = Object.freeze([box(0,0,0,6,3,14),box(0,-1,-1,16,1.2,5),box(0,0,-7,1.6,1.6,2)]);
// Shadow scout (shadow-scout.mjs, 2026-12-04): the body loft at every other station, and one oriented box per
// stretch of every spine, horn and tail prong (every fourth measured point), mirrored to port. Needle tips, where
// both ends are under 0.4 m thick, are left out.
const scoutBoxes=()=>tubeHullBoxes(scoutBody,scoutTubes,2,4);
function tubeHullBoxes(body,tubes,bodyStride,tubeStride){
  const segment=(a,b)=>{
    const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2];
    return box((a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2,a[3]+b[3],a[4]+b[4],Math.hypot(dx,dy,dz),
      {yaw:Math.atan2(dx,dz),pitch:Math.atan2(dy,Math.hypot(dx,dz))});
  };
  const every=(rows,n)=>rows.filter((_,i)=>i%n===0||i===rows.length-1);
  return [...loft(every(body,bodyStride)),...sides(side=>Object.values(tubes).flatMap(rows=>{
    const path=every(rows,tubeStride).map(([x,...rest])=>[side*x,...rest]);
    return path.slice(1).flatMap((row,i)=>Math.max(row[3],row[4],path[i][3],path[i][4])<.4?[]:[segment(path[i],row)]);
  }))];
}
// Shadow planet-killer: the hub loft up to the mouth lip, one oriented box per spine and claw segment, a block at
// each lattice junction and the control node. The decorative missile pods are under 30 m.
function planetKillerBoxes(){
  const segment=(a,b)=>{
    const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2],r=a[3]+b[3];
    return box((a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2,r,r,Math.hypot(dx,dy,dz),
      {yaw:Math.atan2(dx,dz),pitch:Math.atan2(dy,Math.hypot(dx,dz))});
  };
  const lip=planetKillerHub.reduce((best,row,i,rows)=>row[0]>rows[best][0]?i:best,0);
  const tubes=[...planetKillerSpines.map(spine=>spine.path),...planetKillerClaws,...planetKillerFingers];
  return [...loft(planetKillerHub.slice(0,lip+1).map(([z,w,h])=>[z,w,-h,h])),
    ...tubes.flatMap(path=>path.slice(1).map((row,i)=>segment(path[i],row))),
    ...planetKillerSpines.flatMap(spine=>spine.junctions.map(({at,rod})=>box(...at,rod*4.5,rod*4.5,rod*4.5))),
    box(...planetKillerControl.at,planetKillerControl.radius*2.4,planetKillerControl.radius*1.8,planetKillerControl.radius*2.2)];
}
// Flight-scale major components of the procedural fleet hulls.
const fleetBoxes={
  'white-star':[
    ...loft([[-19,.3,-1.15,-.45],[-16,2.8,-1.8,1],[-10,3.5,-1.8,1.8],[-2,3.3,-1.5,2.1],
      [7,2,-.8,2.2],[12,1.6,-.35,1.95],[17,3.35,-.55,2.55],[22,3.75,-.6,2.3],[26,2.3,-.1,1.4],[30,.1,.24,.45]]),
    box(0,3.62,8.8,2.1,1.55,6.1),box(0,2.6,-7.2,2.4,1.6,7),box(0,-2.22,.5,3.6,1.55,16),
    ...sides(s=>[
      ...fin([[1.7,-15.5],[4.5,-15.2],[7,-11.8],[9.5,-5.9],[12,.4],[14,3.6],[14,5.2],[12,3.4],[9.5,1.3],[7,-.8],[4.5,-2.8],[1.7,-4.5]].map(([x,z])=>[s*x,z]),0,.95,.8,-.55),
      ...fin([[1.4,10.1],[4,9.45],[7,8.4],[10,6.8],[14,4.25],[14,5.55],[10,8],[7,9.8],[4,11.15],[1.4,11.9]].map(([x,z])=>[s*x,z]),0,.63,.75,-.17),
      ...loft([[-13,.1,-.7,-.45],[-7,.35,-.9,-.4],[1,.55,-1.21,-.19],[4,.65,-1.47,-.03],[7,.36,-.9,-.15]],s*14),
      ...loft([[-30,.08,-.1,.22],[-25,.65,-1.1,.6],[-21,1.65,-3.9,1.1],[-18,1.8,-3.9,1],[-15,1.1,-2.1,.5],[-11,.3,-.5,.3]],s*2.9),
    ]),
  ],
  // Canon Omega (apps/client/omega.js, 2026-12-04), in units of 1.5 m: spine, aft block with its drive rim, drives
  // and spike, drum (square of its swept circle), bearing collars, bow block with fins, cheek guns and tank cluster.
  omega:[box(0,0,10,15.2,13.3,103.6),box(0,0,-47.4,25,25,33.7),box(0,0,-76.1,18.9,18.9,23.7),
    box(0,0,20.6,46,46,31),box(0,0,3,17.7,17.7,4.7),box(0,0,38.2,17.7,17.7,4.8),
    box(0,-5.1,74,19.7,32.2,26.9)],
  // Canon Hyperion (apps/client/hyperion.js, 2026-12-04), in metres: drive bells, engine block, blue tanks, aft
  // spine, mid block, forward spine and roof, ventral truss, tower/keel plate with its cap and pods, the low head
  // sponsons, the rounded forward hull in three steps down to the tapered nose, flank and dorsal turret domes. The open truss bays stay open.
  hyperion:[box(0,0,-47.9,21.7,8,8.1),box(0,0,-40.7,27.2,13,6.3),...sides(s=>box(s*7.1,-0.1,-34.5,3.2,10.1,6.1)),
    box(0,2.9,-25.9,3.7,3,11.2),box(0,3.2,-16.8,14.1,9.2,6.9),box(0,3.7,-3,3.7,4.6,20.7),
    box(0,-1.1,-8.8,3,5,9.2),box(0,-2.3,0.4,3,7.4,9.1),
    box(0,-0.8,11.9,6.6,25.7,9.2),box(0,14.5,10.4,3.3,5,4.8),box(0,-15.3,11.8,2.6,3.3,6.8),box(0,-2.2,14.9,19.3,8.8,8.8),
    box(0,-0.7,27.2,14.6,13,17.2),box(0,-0.8,40,12.4,12.1,8.3),box(0,-0.6,48.1,9.4,8.1,7.9),
    ...sides(s=>box(s*8,-1.1,29,1.9,4.1,4.1)),box(0,6.9,29,4.7,2.2,4.7)],
  // Canon Nova (apps/client/nova.js, nova-layout.mjs, 2026-12-04), in metres: bow slab, V keel, spine, gun collars,
  // stern block, drives, spike, bow pods and 14 gun-group boxes (mounts with their barrels).
  nova:novaBoxSpecs().map(spec=>box(...spec)),
  // Canon Olympus (apps/client/olympus.js, olympus-layout.mjs, 2026-12-04), in metres: hull, pods, engine, corner
  // housings and fins, tower, dome, side cannon, boom and bow barrels.
  olympus:olympusBoxSpecs().map(spec=>box(...spec)),
  // G'Quan is authored directly in tactical metres, including its open collar.
  gquan:[box(0,0,-13,22,12,100),box(0,9,13,13,5,38),
    ...[[0,6],[-7,-5],[7,-5]].map(([x,y])=>box(x,y,-67,12,12,60)),
    ...sides(s=>[
      box(s*18,0,-85,8,3,55),box(s*23,0,-40,18,5,42),
      box(s*25,0,5,23,8,49),box(s*22,0,50,17,6,40),
      box(s*15,0,89,6,3,44,{yaw:-s*.16}),
      box(s*41,0,-66,42,4,33,{yaw:-s*.39}),box(s*65,0,-52,7,8,30),
      box(s*5,1.7,62,3,3,64),box(s*9,-1.7,59,3,3,56),
      ...sides(half=>[[7,16.7,8,16],[22,15.4,-3,21],[39,12.8,-19.5,26],
        [54,8.9,-36.5,20],[63,4,-47.5,12]].map(([x,y,z,len])=>
        box(s*x,half*y,z,len,3.1,13,{yaw:s*.76})))
    ])],
  dagkar:[...pod(0,0,-15,11,10,56),box(0,0,-25,31,4,5),box(0,0,-7,29,4,4),
    ...sides(s=>[box(s*2.2,0,8,2.2,2.2,8),box(s*17,0,-41,4,3,14),
      box(s*17,0,-29,8,5,15),box(s*17.5,0,-7,12,8,31),box(s*17.2,0,17,9,6,18),
      box(s*16.5,0,32,5,3.5,13),box(s*15.7,0,42,2,2,11)])],
  // Canon T'Loth (apps/client/tloth.js, 2026-12-04), in metres: core lens hull (middle, aft taper, fore taper), pagoda
  // tower, ventral stack, spine, command pod; per side the diamond blade in six segments (stern to bow), the tail and
  // engine cans, the bow mouth, the two bow cannons and the arm.
  tloth:[box(0,-1.4,6.2,12.7,8.8,28.2),box(0,-1.4,-12.2,7,4.2,8.8),box(0,-1.4,23.3,8.1,6.3,6.2),box(0,5.3,8.7,10.6,4.9,10.6),
    box(0,-8.6,8.7,7,6.5,7),box(0,0,38.3,4.9,2.5,23.9),box(0,1.1,52,12,4.4,12),
    ...sides(s=>[box(s*22.5,0,-38.5,8.4,40.4,12),box(s*22.5,0,-23.7,9.5,40.4,17.6),box(s*22.5,0,-5.2,9.5,33.3,19.4),
      box(s*22.5,0,14.2,6.9,25.4,19.4),box(s*22.5,0,30.9,4.7,17.5,14.1),box(s*22.5,0,42.8,2.8,11.8,9.7),
      box(s*22.5,0,-51.2,6,22.5,13.6),box(s*22.5,0,36.4,9.9,10.9,16.4),box(s*21.8,6.3,48.6,2.5,2.5,28.3),box(s*21.8,-6.3,48.6,2.5,2.5,28.3),
      box(s*12,-0.9,1.8,14.1,2.1,26.9)])],
  octurion:[...loft([[-124,16,-9,12],[-97,32,-15,17],[-45,35,-16,15],[12,26,-12,12],[68,14,-7,8],[86,10,-3,2]]),
    box(0,18,-89,15,12,60),...sides(s=>[
      ...octurionRailSections.slice(1).map(([z,a,b,h,k],i)=>{
        const [pz,pa,pb,ph,pk]=octurionRailSections[i];
        return box(s*(a+b+pa+pb)/4,(h+k+ph+pk)/4,(z+pz)/2,(b-a+pb-pa)/2,(h-k+ph-pk)/2,z-pz);
      }),
      ...octurionWingSections.slice(1).map(([x,a,b,h,k],i)=>{
        const [px,pa,pb,ph,pk]=octurionWingSections[i];
        return box(s*(x+px)/2,(h+k+ph+pk)/4,(a+b+pa+pb)/4,x-px,(h-k+ph-pk)/2,(b-a+pb-pa)/2);
      }),
    ])],
  vorchan:[box(0,0,-31,16,10,26),box(0,0,1,7,6,41),box(0,.25,29,10,7,23),
    box(0,-.65,40,7.5,3,8),...sides(s=>[
    box(s*12,0,-25.5,16,3.3,28),box(s*24,-.65,-25.5,9,2,26),
    box(s*31.5,-1,-26,7,1.6,21),box(s*37,-1.5,-26,6,1.1,13),
    box(0,s*5,-25,4.6,10,31),box(0,s*13,-22,3.4,8,30),
    box(0,s*21,-17,2.8,8,28),box(0,s*27,-10,2.1,5,26),
    box(0,s*31,-2,1.1,4,18)])],
  // Aft leaf, three armor lips and narrower gill chamber. The clear space
  // beside the leaf and the slot between ventral blades carry no collision.
  sharlin:[...loft([[-86,.25,-.25,.25],[-65,4.8,-4.5,4.5],[-51,8.5,-12,10],
    [-37,12.5,-21,19],[-23,14.5,-25,23],[-17,15,-25,23]]),
    ...loft([[-19,13,-23,23],[-12,22,-26,26],[15,22,-25,24],[40,15,-23,13],[60,7,-17,2],[64,5,-13,-1]]),
    ...loft([[-19,18,19,24],[-12,34,17,27],[14,32,16,24],[35,23,10,15],[52,13,1,7],[64,6,-6,-2]]),
    ...loft([[-19,24,3,9],[-12,41,0,12],[14,39,0,10],[35,29,-4,6],[52,17,-8,0],[64,9,-12,-6]]),
    ...loft([[-19,17,-25,-19],[-12,29,-29,-20],[14,28,-27,-19],[35,23,-25,-18],[52,16,-22,-16],[64,9,-17,-12]]),
    ...sharlinBladeBoxes(sharlinCrest,1,0),
    ...sides(side=>[...sharlinBladeBoxes(sharlinVentral,-1,side),
      box(side*26,-7,-24,8,22,11),
      ...sides(level=>box(side*5.3,level*10,62,3.2,3,24))]),
    box(0,-2.67,63.5,2.4,2.4,6.34),box(0,0,67,2.8,2.4,12)],
  // Canon Tinashi (apps/client/tinashi.js, 2026-12-04), in metres: the ribbed four-tube body in four steps from the
  // bow prongs aft, the tail cone in two, the dorsal root pylon and its crescent blade in two, and each ventral fin
  // (hanging 19 degrees off vertical) as an inner and outer slab rolled into the fin plane. Gun barrels stay outside.
  tinashi:[box(0,-.5,48.4,12,16,13.2),box(0,0,31.9,18,24,19.8),box(0,0,8.25,21.6,27,27.5),box(0,0,-19.25,22.6,27.2,27.5),
    box(0,0,-38.5,20,24,11),box(0,0,-49.5,10,12,11),
    box(0,14.25,-18.5,4.4,11.5,30),box(0,25,-20,1.8,12,24),box(0,36.2,-29,1.2,12.4,24),
    ...sides(s=>{const roll=-Math.atan2(-Math.cos(.332),s*Math.sin(.332));
      return [box(s*8.54,-18.53,-19.5,14,3.6,25,{roll}),box(s*13.26,-32.24,-24,15,1.8,20,{roll})];})],
  // Caravan spine freighter model at the 64 m NPC envelope (caravan.mjs, 2026-11-27).
  cargo:caravanBoxes(cargoFreighterScale).map(Object.freeze),
  // Canon set-piece and purchasable hulls (technomage-ship.mjs, sun-hawk.mjs, 2026-11-27).
  technomage:technomageBoxes(),'sun-hawk':sunHawkBoxes(),
  // Canon Achilles-type bulk freighter (apps/client/bulk-freighter.js, 2026-12-04): disc, spine, drive, eight modules.
  'bulk-freighter':bulkFreighterBoxSpecs().map(spec=>box(...spec)),
  'shadow-vessel':[...loft(battlecrabCore.map(([z,w,h])=>[z,w,-h,h])),...sides(side=>battlecrabLimbs.flatMap(limbBoxes(side)))],
  'shadow-wreck':[...loft(shadowWreckCore.map(([z,w,h,y])=>[z,w,y-h,y+h]),-9),...shadowWreckLimbs.flatMap(limbBoxes(1))],
  'shadow-planet-killer':planetKillerBoxes(),
  'ground-building':[box(0,0,0,46,34,46)],'roof-lamp':[box(0,0,0,4,6,4)],'rescue-roof':[box(0,0,0,46,34,46)],'ground-house':[box(0,0,0,24,13,18)],'signal-mast':[box(0,0,0,9,46,9),box(0,14,0,22,14,22),box(0,-20,0,20,8,20)],
  'cargo-crate':[box(0,0,0,5.6,5.6,9.6),box(0,6.6,1,2.4,1.2,3.6)],
  'earthforce-one':earthforceOneBoxes().map(([x,y,z,hx,hy,hz])=>box(x,y,z,2*hx,2*hy,2*hz)),// that layout gives half sizes
  // Torn pieces of an Earth ship (earth-wreck.mjs).
  ...Object.fromEntries(Object.entries(earthWreckBoxes).map(([id,specs])=>[id,specs.map(spec=>box(...spec))])),
  // The Gallery raiders (gallery-ships.mjs): a box per block or two of every hoop, so the open bow and belly stay open.
  'gallery-scout':galleryScoutBoxes().map(spec=>box(...spec)),
  'gallery-breacher':galleryBreacherBoxes().map(spec=>box(...spec)),
  'gallery-carrier':galleryCarrierBoxes().map(spec=>box(...spec)),
  'shadow-scout':scoutBoxes(),
  // Dark ship (dark-ship.mjs, chapter 5): body loft plus a box per stretch of each claw, blade and horn.
  'dark-ship':tubeHullBoxes(darkShipBody,darkShipTubes,1,1),
  // Shadow fighter (shadow-fighter-layout.mjs, 2026-12-04): body loft and one box per stretch of each spine and blade.
  'shadow-fighter':shadowFighterBoxes().map(Object.freeze),
  // SA-26 Thunderbolt (apps/client/thunderbolt.js, thunderbolt-layout.mjs, 2026-12-04), in metres.
  thunderbolt:thunderboltBoxSpecs().map(spec=>box(...spec)),
  // Earth defence-grid platform (grid-satellite.mjs): central core, forward barrel, two missile racks, sensor dish.
  'grid-satellite':[box(0,0,0,16,14,34),box(0,0,24,5,5,22),...sides(s=>box(s*13,0,4,10,9,22)),box(0,10,-6,10,3,10)],
  'salt-jackal':[box(0,-1,0,9,5,24),box(0,2,8,7,4,6),box(-6,-1,-4,4,5,14),box(5,-1,-5,3,4,13)],
  // Artemis (apps/client/artemis.js, 2026-12-04), in metres: drive bells, aft block, tower, the wide plate, its taper,
  // the waist, the bow block in two tapering steps, the two pod lobes, the deck box, spine and vent deck.
  artemis:[box(0,0,-35.79,21.05,8.42,4.42),box(0,-0.21,-22.74,30.74,12.21,21.68),box(0,8.63,-13.79,5.89,5.47,4.21),
    box(0,-1.16,-10.32,40.84,7.79,21.26),box(0,-1.05,3.58,32,7.58,6.53),box(0,-0.95,12.53,23.58,7.37,11.37),
    box(0,-0.11,23.16,30.32,8.21,9.89),box(0,-0.05,33.58,25.68,7.47,10.95),...sides(s=>box(s*17.47,-0.63,21.68,3.79,5.89,5.26)),
    box(0,5.37,-7.47,25.68,5.26,8.84),box(0,5.37,0.42,9.68,5.26,6.95),box(0,4.53,12.84,12.21,3.58,17.89)],
  // Thentus from the miniature references (apps/client/thentus.js, 2026-12-04), in metres: nose, cockpit-cross fins,
  // fore and aft hull, engine can, dorsal block; per side six blade steps (spearhead plan, widest 73 % back), the
  // swept forward strut, the rear pylon plate, the gun and the blade engine. The lanes between blades and hull stay open.
  // Polish 2026-12-04: the stern narrows to a smaller can flush with the blade corners; blades .8 m deeper at the apex.
  thentus:[box(0,.2,5,2.6,2.6,3.2),box(0,.3,1.75,4.4,4.6,3.5),box(0,-.35,1.6,11.2,.8,4.4),box(0,.2,-7,6.6,6.2,14),
    box(0,.2,-19.1,6.8,6.2,10.2),box(0,.15,-27.2,5.2,4.8,6),box(0,.17,-30.5,3,3,1.2),box(0,3.85,-3.9,3.8,2.5,6.6),
    ...sides(s=>[box(s*12.9,-1.3,24,3.1,2.2,12),box(s*14.5,-.7,12,6.1,4.2,12),box(s*16,-.2,0,9.1,5.7,12),
      box(s*17,.2,-9.9,11.1,7.2,7.8),box(s*17,.2,-17.9,11.1,7.2,8.2),box(s*14.5,-.4,-26,6.3,5.2,8),
      box(s*7.35,-.05,-11.55,12.8,1.5,2,{yaw:-s*Math.atan2(9.9,8.1)}),box(s*7.3,-.05,-23,8.2,1.3,8),
      box(s*5.6,-.9,-8.8,1.3,1.3,13.6),box(s*12.2,-.7,-30.75,1.6,1.6,1.5)])],
  // Maximus boxes sit on the reference-built hull (maximus.mjs, apps/client/maximus.js, 2026-12-04).
  maximus:maximusBoxes(box),
  // Torotha (apps/client/torotha.js, 2026-12-04), in metres: nose, forward hull with the nose tines, scaled shoulders,
  // neck, spine, central bulb with its lobes, tail spike, blade roots and blades, and the two tail pods with their
  // upswept tips. The notches between the pods and the spike stay open.
  torotha:[box(0,0,33.3,7.2,5.6,7.4),box(0,.3,25.2,13.6,9.6,8.9),box(0,.3,14,20,11,13.3),box(0,0,3.7,12.6,8.6,7.4),
    box(0,0,-3.5,8,7.2,7),box(0,0,-15.5,6.6,6.2,31),box(0,0,-26,7.2,6.2,9),box(0,0,-34,2.6,2.4,6),
    ...sides(s=>[box(s*4.3,0,-3.5,3,1.4,7),box(s*6.3,0,-10.8,6.4,1.4,14),box(s*9.6,0,-14.8,3.4,2.7,14.8),
      box(s*10.2,3.2,-27.2,3,7,10)])],
  // Vorlon fighter, transport and planet-killer (vorlon-ships.mjs, 2026-11-27).
  'vorlon-fighter':vorlonFighterBoxes().map(Object.freeze),
  'vorlon-transport':vorlonTransportBoxes().map(Object.freeze),
  'vorlon-planet-killer':vorlonPlanetKillerBoxes().map(Object.freeze),
};
fleetBoxes['omega-hybrid']=fleetBoxes.omega;// the hybrid destroyer shares the Omega's hull (chapter 4.3)
for(const [id,boxes] of Object.entries(fleetBoxes)){
  const factor=(id==='gquan'||id==='octurion'?1:capitalScale(id))*hullSpatialScale(id);
  if(factor!==1)fleetBoxes[id]=boxes.map(b=>Object.freeze({...b,x:b.x*factor,y:b.y*factor,z:b.z*factor,
    hx:b.hx*factor,hy:b.hy*factor,hz:b.hz*factor}));
}
const hulls = {
  meridian,kestrel,frontier,swift,gantry,lantern,aurora:starfury,starfury,'psi-starfury':starfury,caravan:caravanBoxes(caravanScale).map(Object.freeze),
  sky_serpent:skySerpent,flyer,nial,frazi,sentri,...fleetBoxes,
};
for (const boxes of Object.values(hulls)) Object.freeze(boxes);

const salvageCrate=Object.freeze([box(0,0,0,3,2.4,2.7)]);
export function shipBoxes(ship) {
  if(ship.kind==='salvage')return salvageCrate;
  if(ship.kind==='evacuation')return dawnlight;
  if (ship.hullId==='salt-jackal' || ship.boardable && !ship.hullId && !ship.kind && !ship.maxHp) return Object.hasOwn(fleetBoxes,ship.hullId) ? fleetBoxes[ship.hullId] : prize;
  if (ship.escortRaider) return kestrel;
  if (ship.kind === 'tender') return lantern;
  if (ship.hp !== undefined || ship.maxHp !== undefined) return drone;
  if (ship.kind === 'patrol' || ship.hullId === 'starfury' || ship.hullId === 'psi-starfury') return starfury;
  if (ship.kind || ship.from || ship.to)
    return Object.hasOwn(fleetBoxes,ship.hullId) || ['nial','frazi','sentri','sky_serpent'].includes(ship.hullId) ? hulls[ship.hullId] : traffic;
  return Object.hasOwn(hulls,ship.hullId) ? hulls[ship.hullId] : meridian;
}

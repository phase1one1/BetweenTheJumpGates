import {PointLight} from '@babylonjs/core/Lights/pointLight.js';
import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {hullKit,unit} from './civil-kit.js';

// Salt Jackal corsair (original design, polish 2026-12-04): a patched pirate prize runner, built with civil-kit.js
// in game metres, bow toward +Z, inside the old 24 x 16 x 8 m envelope. Raider paint as on canon raider craft:
// crude, mismatched re-painted plates and dull red trim; a red-painted ram prow.
//  part                 sim box it fills (packages/sim/ship-boxes.mjs 'salt-jackal')   notes
//  armoured hull        box(0,-1,0, 9,5,24)                                             chin guns at the prow tip, the
//                                                                                       fleet-roster chin mount (0,0,12)
//  wheelhouse           box(0,2,8, 7,4,6)                                               armoured slit windows
//  port cargo rack      box(-6,-1,-4, 4,5,14)                                           three containers are freight
//                                                                                       meshes (hidden when plundered)
//  starboard boom       box(5,-1,-5, 3,4,13)                                            box girder with a claw grapple
// Drives, maneuver banks and bow brakes are authored here and handed to ship-effects.js in root.metadata.

export function createSaltJackal(scene,name){
  const k=hullKit(scene,name,{tile:5}),S=[-1,1];
  // Armoured central hull: dark grey, a patched mid section and a dull red ram prow.
  const main=[[-11.6,3.3,-3.0,1.0,'dark'],[-10.9,4.3,-3.4,1.4,'deck'],[-6,4.5,-3.5,1.5,'deck'],[1.5,4.5,-3.5,1.5,'patch'],
    [5.2,4.3,-3.3,1.4,'deck'],[9.0,3.0,-2.3,.85,'deck'],[11.2,1.5,-1.0,.3,'red'],[12.0,.55,-.45,.15,'red']];
  k.loft('deck',main);
  for(const s of S)k.sideStrip('raider',main,-10.6,9.0,.25,.32,s);
  // Bolted-on plates in mismatched paint across the dorsal deck and the bow flanks.
  for(const [x0,x1,z0,z1,m] of [[-3.6,-1.0,-9.6,-5.6,'rust'],[.8,3.4,-8.8,-6.2,'patch'],[1.2,3.5,-4.4,-.8,'rust'],
    [-3.4,-1.2,-4.2,-1.4,'hull'],[.2,2.4,1.4,4.2,'patch']])k.box(m,[x0,x1],[1.48,1.6],[z0,z1]);
  for(const s of S)for(const [z0,z1,y0,y1,m] of [[5.6,7.4,-1.9,-.3,'rust'],[7.6,8.8,-1.2,.1,'patch']]){
    const x=s*(k.hwAt(main,(z0+z1)/2)-.04);k.box(m,[Math.min(x,x+s*.12),Math.max(x,x+s*.12)],[y0,y1],[z0,z1]);
  }
  // Raked red cheek blades along the ram prow.
  for(const s of S)k.beam('red',[s*3.1,.1,7.6],[s*1.05,-.35,12.2],.3,.5);
  // Twin chin guns under the prow.
  k.box('dark',[-.4,.4],[-.6,-.08],[10.0,11.6]);
  for(const s of S)k.lathe('machine',[s*.18,-.3,11.2],[0,0,1],[[0,.09],[1.0,.07],[1.0,0]],8);
  // Wheelhouse: armour-slit windows, dull red band, sensor mast.
  const house=[[4.8,2.6,1.0,3.1],[5.6,3.1,.9,3.85],[9.0,3.0,.6,3.85],[10.6,2.0,.2,3.0]];
  k.loft('deck',house,{ch:.3});
  for(const s of S)k.sideStrip('raider',house,5.6,9.0,3.15,.3,s);
  const slope=unit([0,-.85,1.6]),normal=unit([0,1.6,.85]);
  for(const x of [-1.2,-.6,0,.6,1.2])k.quad('window',[x,3.42+normal[1]*.012,9.8+normal[2]*.012],[.22,0,0],slope.map(v=>v*.06),normal);
  for(const s of S){k.quad('window',[s*3.112,3.0,7.6],[0,0,.3],[0,.05,0],[s,0,0]);k.light(s<0?'navRed':'navGreen',[s*3.12,2.2,6.4],.1);}
  k.lathe('machine',[1.2,3.84,7.4],[0,1,0],[[0,.14],[.42,.08],[.42,0]],8);
  // Drives: two recessed three-bell clusters in the aft bulkhead.
  const driveSockets=[];
  for(const s of S){
    const x=s*2.2;
    k.box('dark',[x-1.3,x+1.3],[-2.6,.2],[-12.0,-11.55]);
    k.bells(-12.0,[[x-.62,-1.7,.55],[x+.62,-1.7,.55],[x,-.65,.55]],.6);
    driveSockets.push([x,-1.2,-12.6,2.4]);
  }
  // Port cargo rack: rails, stanchions and cross members stay; the three containers are freight.
  const RX=[-7.85,-4.3],RY=[-3.35,1.35],stations=[-11,-6.2,-1.6,3];
  for(const x of RX)for(const y of RY)k.beam('dark',[x,y,-11],[x,y,3],.25,.25);
  for(const z of stations){
    k.beam('dark',[RX[0],RY[0],z],[RX[0],RY[1],z],.22,.22);
    for(const y of RY)k.rod('machine',[RX[0],y,z],[RX[1],y,z],.2);
  }
  k.strip('hazard',[-7.977,1.35,-10.8],[-7.977,1.35,2.8],[0,1,0],.2,[-1,0,0]);
  for(const [z0,z1,m] of [[-10.8,-6.4,'rust'],[-6.0,-1.8,'blue'],[-1.4,2.8,'ochre']]){
    k.freight=true;
    k.box(m,[-7.7,-4.6],[-3.2,1.2],[z0,z1]);
    for(const z of [z0+.4,z1-.4])k.box('machine',[-7.78,-4.55],[-3.28,1.28],[z-.12,z+.12]);
    k.freight=false;
    for(const z of [z0,z1])for(const y of [-3.2,.9])k.box('machine',[-8.0,-7.55],[y-.15,y+.3],[z-.3,z+.3]);
  }
  // Starboard salvage boom: a box girder with dark ribs, red-trimmed top and a three-finger claw.
  k.beam('hull',[5.2,-1.0,-11.2],[5.2,-1.0,.6],2.5,2.4);
  for(let z=-10;z<0;z+=2.4)k.box('dark',[3.93,6.5],[-2.26,.26],[z-.15,z+.15]);
  k.strip('raider',[5.2,.205,-10.6],[5.2,.205,-.4],[1,0,0],.6,[0,1,0]);
  k.box('dark',[4.4,6.0],[-1.8,-.2],[.6,1.3]);
  for(let f=0;f<3;f++){
    const a=Math.PI/2+f*2*Math.PI/3,c=Math.cos(a),sn=Math.sin(a),P=(r,z)=>[5.2+c*r,-1.0+sn*r,z];
    k.beam('machine',P(.5,1.25),P(.9,2.0),.24,.24);
    k.beam('red',P(.9,2.0),P(.35,2.5),.2,.2);
  }
  // Dorsal boarding hatch: worn bezel, door, hazard edges, approach lamps.
  k.box('machine',[-3.5,-1.7],[1.5,1.62],[.2,1.8]);
  k.box('dark',[-3.25,-1.95],[1.62,1.68],[.45,1.55]);
  for(const x of [-3.45,-1.75])k.strip('hazard',[x,1.625,.25],[x,1.625,1.75],[1,0,0],.14,[0,1,0]);
  for(const x of [-3.72,-1.48])k.light('beacon',[x,1.66,1.0],.1);
  const root=k.build({
    driveSockets,
    maneuverBanks:[[-4.6,-.6,7.0,1],[4.6,-.6,7.0,1],[-8.05,-1.0,-8.5,1],[6.5,-1.0,-8.5,1]],
    brakeSockets:S.map(s=>[s*1.2,-.7,11.4,.7]),
  });
  const lamp=new PointLight(name+' boarding floodlight',new Vector3(-2.6,2.6,1.0),scene);
  lamp.parent=root;lamp.diffuse=Color3.FromHexString('#91e9cc');lamp.intensity=.68;lamp.range=4.2;
  lamp.includedOnlyMeshes=root.getChildMeshes();
  return root;
}

import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {makeStationBuilder} from './station-kit.js';
import {galleryFinish,galleryKit} from './gallery-kit.js';
import {galleryBreacher as S,galleryDrives,hoopPoint} from '../../packages/sim/gallery-ships.mjs';

const TAU=2*Math.PI;
// The boarding craft of the Gallery raiders: a tunnel built like an old gun, band shrunk over band, with a toothed cutting collar at its
// mouth and a door behind it. The forward hoop carries six two-jointed clamps that reach past the collar, take hold of a hull and pull
// the teeth onto it.

/** The craft as the carrier holds it, 25 m of a 230 m ship: the same shape in a tenth of the triangles. */
export function drawHeldBreacher(K){
  const {B,F,root}=K,L=S.clamps;
  for(const H of S.hoops)K.hoop(H);
  K.hull(F.plate,S.keel,{tile:3.4});
  B.lathe(root,F.plate,[[S.bands[0][0],0],[S.bands[0][0],2.4],[-1.2,3],[-1.1,3.5],[3,3.5],[3.1,3.15],[6.1,3.15]],10,{tile:3});
  K.turn(F.iron,[[S.collar.aft,3.4],[S.collar.fore,3.4]],10,'fore');
  for(const a of L.angles)for(const [p,q,w] of [[L.root,L.elbow,1.1],[L.elbow,L.tip,.9]])
    B.beam(root,F.iron,...[p,q].map(([r,z])=>[r*Math.cos(a),r*Math.sin(a),z]),w,w);
  for(const at of K.ends(S.hoops[1]))K.shoe(at,S.shoe,{drive:S.shoeDrive});
  K.nozzle(S.tail.at,S.tail.radius);
}

function drawBreacher(K){
  const {B,F,root}=K,[front,rear]=S.hoops,C=S.collar,seg=18;
  K.hoop(front);K.hoop(rear);K.grip(rear,1.3);
  K.vertebrae(S.keel,1.9,{tile:3.4});
  // Tunnel bands, each with a rolled lip over the next one aft, and staves standing on the widest.
  // The after end: a stepped plug with a crew hatch in it.
  const end=S.bands[0][0];
  B.lathe(root,F.plate,[[end-.9,0],[end-.9,1.55],[end-.5,1.75],[end-.5,2.15],[end,2.5]],seg,{tile:2.4});
  B.lathe(root,F.iron,[[end-1.15,.95],[end-1.15,1.25],[end-.9,1.32]],seg,{tile:1.5});B.lathe(root,F.glow,[[end-.95,.86],[end-.94,.97]],seg);
  for(const [aft,fore,r] of S.bands){
    B.lathe(root,F.dark,[[aft,r*.8],[aft,r*.95]],seg);
    B.lathe(root,F.plate,[[aft,r*.95],[aft+.35,r],[fore-.5,r],[fore-.45,r*1.05],[fore-.05,r*1.05],[fore,r*.95],[fore,r*.8]],seg,{tile:3});
  }
  for(let k=0;k<10;k++){const a=-Math.PI/2+(k-4.5)*TAU/14,[aft,fore,r]=S.bands[2];
    B.radial(root,F.iron,a,[r-.1,r+.22],[1.05,.85],[aft+.6,fore-.9],[aft+.9,fore-1.2]);}
  // Armour strakes break the after bands, stepped so that no two bands carry the same line.
  for(const [n,k,w] of [[1,7,1.5],[0,5,1.7]])for(let i=0;i<k;i++){const a=-Math.PI/2+(i-(k-1)/2)*.62,[aft,fore,r]=S.bands[n];
    B.radial(root,F.plate,a,[r-.1,r+.2],[w,w*.8],[aft+.7,fore-.8],[aft+1.1,fore-1.1],0,true,2.6);}
  // Cutting collar: a pale seat, a ring of teeth with the cut glowing between them, and the door inside.
  K.turn(F.iron,[[C.aft,C.outer*.97],[C.aft+.4,C.outer*1.05],[C.fore-.5,C.outer*1.05],[C.fore,C.outer]],seg,'fore');
  B.lathe(root,F.pale,[[C.fore,C.outer],[C.fore+.12,C.outer*.93],[C.fore+.12,C.inner*1.06]],seg,{tile:1.6});
  B.lathe(root,F.glow,[[C.fore-.28,C.inner*.9],[C.fore+.14,C.inner*1.04]].reverse(),seg);
  B.lathe(root,F.dark,[[C.fore-.28,C.inner*.9],[C.aft+.5,C.inner*.86],[C.aft+.5,0]],seg);
  const teeth=18;
  for(let k=0;k<teeth;k++){const a=(k+.5)*TAU/teeth,w=TAU/teeth*C.inner;
    B.radial(root,F.key,a,[C.inner*.98,C.outer*.95],[w*.74,w*.8],[C.fore,C.teeth],[C.fore,C.teeth-.55]);}
  for(let k=0;k<6;k++){const a=(k+.5)*TAU/6;// the door: six leaves with a lit gap down the middle of each pair
    B.radial(root,F.plate,a,[.35,C.inner*.8],[.3,2.1],[C.aft+.5,C.aft+.85],[C.aft+.5,C.aft+.7]);
    B.radial(root,F.glow,k*TAU/6,[.4,C.inner*.74],[.07,.07],[C.aft+.5,C.aft+.62]);}
  // Webs seat the tunnel in both hoops.
  for(const [H,r] of [[front,S.bands[2][2]],[rear,S.bands[1][2]]])for(const a of [.05,Math.PI-.05,-.86,Math.PI+.86,1.02,Math.PI-1.02]){
    const to=hoopPoint(H,a,H.radius-H.thick*.4);B.beam(root,F.plate,[Math.cos(a)*r*.93,Math.sin(a)*r*.93,to[2]],to,.8,H.depth*.55,[0,0,1]);}
  // Clamps: knuckle, upper link, elbow, lower link, ribbed pad.
  const L=S.clamps;
  for(const a of L.angles){
    const c=Math.cos(a),s=Math.sin(a),side=[-s,c],at=([r,z],t=0,o=0)=>[(r+o)*c+side[0]*t,(r+o)*s+side[1]*t,z];
    const link=(p,q,w0,w1,h0,h1,mat,off=0)=>B.hexa(root,mat,(x,y,z)=>at(z<0?p:q,off*L.width*.34+x*(z<0?w0:w1)/2,y*(z<0?h0:h1)/2),2);
    B.radial(root,F.iron,a,[L.root[0]-.75,L.root[0]+.85],[L.width*1.7,L.width*1.4],[L.root[1]-.4,L.root[1]+.75],[L.root[1]-.2,L.root[1]+.6]);
    for(const t of [-1,1])link([L.root[0],L.root[1]+.4],[L.elbow[0],L.elbow[1]+.1],L.width*.36,L.width*.36,1.05,.8,F.plate,t);
    link(L.elbow,L.tip,L.width*.95,L.width*.7,.95,.62,F.iron);
    for(const p of [[L.root[0],L.root[1]+.35],L.elbow])B.beam(root,F.key,at(p,-L.width*.68),at(p,L.width*.68),.46,.46,[c,s,0]);
    // The ram that closes the clamp runs from the hoop to the lower link.
    B.beam(root,F.key,at([L.root[0]-.85,L.root[1]+.4]),at([L.elbow[0]-.75,L.elbow[1]+.35]),.3,.3,[c,s,0]);
    const [r,z]=L.tip;B.radial(root,F.pale,a,[r-.62,r+.42],[L.width*1.25,L.width*1.05],[z-.5,z+.05],[z-.75,z+.32],0,false,1.4);
  }
  for(const at of K.ends(rear))K.shoe(at,S.shoe,{drive:S.shoeDrive});
  K.nozzle(S.tail.at,S.tail.radius);
  // The one gun: twin barrels under the brow of the keel.
  const [gx,gy,gz]=S.guns;
  B.hexa(root,F.iron,(x,y,z)=>[x*(z>0?.85:1.1),gy+y*(z>0?.38:.6),z>0?6.9:5.2],2.4);
  for(const s of [-1,1])K.barrel([s*gx,gy],6.6,gz,.2);
  for(const s of [-1,1])for(const z of [1.6,1,.4,-4.6,-5.2])K.slit(S.keel,z,.45,s,.38,.15,1.05);
}

export function createGalleryBreacher(scene,name='Alien breacher'){
  const root=new TransformNode(name,scene),B=makeStationBuilder(scene);
  drawBreacher(galleryKit(B,root,galleryFinish(scene)));
  for(const mesh of B.build())mesh.name=name+' '+mesh.material.name;
  const [drives,brakes]=galleryDrives['gallery-breacher'],H=S.hoops[0];
  root.metadata={driveSockets:drives.map(d=>[...d]),brakeSockets:brakes.map(d=>[...d]),maneuverBanks:[1,-1].map(s=>[s*(H.radius+.9),0,H.z,.6])};
  return root;
}

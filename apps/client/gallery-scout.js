import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {makeStationBuilder} from './station-kit.js';
import {galleryFinish,galleryKit} from './gallery-kit.js';
import {galleryDrives,galleryScout as S,hoopPoint} from '../../packages/sim/gallery-ships.mjs';

// The scout of the Gallery raiders: one hoop, an eye in it, and just enough ship to carry them. Every block of the hoop holds a
// receptor, so the ring is one wide sensor and the eye is its lens. The two shoes are motors with a light gun in front.
export function createGalleryScout(scene,name='Alien scout'){
  const root=new TransformNode(name,scene),B=makeStationBuilder(scene),K=galleryKit(B,root,galleryFinish(scene)),{F}=K,H=S.hoops[0];
  K.hoop(H,{receptors:i=>i!==(H.blocks-1)/2});
  K.vertebrae(S.keel,1.5,{tile:3});
  K.hull(F.plate,S.neck,{tile:3});
  K.eye(S.eye.at,S.eye.radius);
  // Stays hold the eye in the middle of the hoop.
  const [,ey,ez]=S.eye.at,q=S.eye.radius;
  for(const a of [.28,Math.PI-.28,-.72,Math.PI+.72]){
    const from=[Math.cos(a)*q*.9,ey+Math.sin(a)*q*.9,ez-.25],to=hoopPoint(H,a,H.radius-H.thick*.4);
    B.beam(root,F.plate,from,to,.42,.62);B.beam(root,F.iron,from,[0,1,2].map(i=>from[i]+(to[i]-from[i])*.2),.5,.7);
  }
  K.grip(H,1);
  for(const at of K.ends(H))K.shoe(at,S.shoe,{drive:S.shoeDrive});
  K.nozzle(S.tail.at,S.tail.radius);
  // Lit slits: the crew space is only as long as the keel.
  for(const s of [-1,1])for(const z of [1.9,1.45,1,-1.1,-1.55])K.slit(S.keel,z,.5,s,.3,.13,1.045);
  for(const mesh of B.build())mesh.name=name+' '+mesh.material.name;
  const [drives,brakes]=galleryDrives['gallery-scout'];
  root.metadata={driveSockets:drives.map(d=>[...d]),brakeSockets:brakes.map(d=>[...d]),maneuverBanks:[1,-1].map(s=>[s*(H.radius+.6),0,H.z,.4])};
  return root;
}

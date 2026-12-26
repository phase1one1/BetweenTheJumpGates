import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {makeStationBuilder} from './station-kit.js';
import {facing,galleryFinish,galleryKit} from './gallery-kit.js';
import {drawHeldBreacher} from './gallery-breacher.js';
import {galleryBay,galleryCarrier as S,galleryDrives,galleryTurrets,hoopArc,hoopPoint,hoopThick} from '../../packages/sim/gallery-ships.mjs';

// The warship of the Gallery raiders: five hoops on one keel. The first holds the eye, which is also the main gun. Armour shells close
// the backs of the next three bays and leave the belly open, where six breachers hang nose-in on the trunk, ready to let go. The last
// hoop and the keel's tail carry the drives.
export function createGalleryCarrier(scene,name='Alien carrier'){
  const root=new TransformNode(name,scene),B=makeStationBuilder(scene),F=galleryFinish(scene),K=galleryKit(B,root,F);
  S.hoops.forEach((H,n)=>K.hoop(H,{receptors:i=>n===0&&i!==(H.blocks-1)/2}));
  K.vertebrae(S.keel,9.2,{tile:15});
  K.hull(F.plate,S.block,{tile:14});
  K.hull(F.plate,S.neck,{tile:13});
  K.vertebrae(S.trunk,12.5,{tile:15});
  K.eye(S.eye.at,S.eye.radius,{seg:36,lids:14,brow:0,upper:.24,lower:.36});

  // Stays: the eye in the first hoop, and the first hoop braced back to the second.
  const [front,second]=S.hoops,[,ey,ez]=S.eye.at,q=S.eye.radius;
  for(const a of [.28,Math.PI-.28,-.72,Math.PI+.72]){
    const from=[Math.cos(a)*q*.9,ey+Math.sin(a)*q*.9,ez-3],to=hoopPoint(front,a,front.radius-3);
    B.beam(root,F.plate,from,to,3.4,5,[0,1,0],12);B.beam(root,F.iron,from,[0,1,2].map(i=>from[i]+(to[i]-from[i])*.16),4,5.6);
  }
  for(const a of [-.45,.5,Math.PI-.5,Math.PI+.45])B.beam(root,F.plate,hoopPoint(front,a),hoopPoint(second,a),3.2,4.4,[0,1,0],12);
  // Pylons carry the trunk from the keel, one at each hoop.
  for(const H of S.hoops.slice(1)){const z=H.z+H.radius*Math.sin(H.lean)*.62,top=K.station(S.keel,z)[2]+2;
    B.hexa(root,F.plate,(x,y,w)=>[x*(y>0?5:3.4),y>0?top:16,z+w*(y>0?7:5)-(y>0?0:3)],10);}

  // Shells: overlapping plates from hoop to hoop, the lower edge stepped, each with a raised inner plate or a vent.
  const {from,plates,thick}=S.shell,span=Math.PI-2*from,step=span/plates;
  for(const bay of S.shell.bays){
    const H=galleryBay(bay),fore=S.hoops[bay],aft=S.hoops[bay+1];
    const rAt=w=>{const f=.5+w/(H.depth+4);return aft.radius+(fore.radius-aft.radius)*f-1.5;};
    const point=(a,w,out)=>hoopPoint({...H,radius:rAt(w)},a,rAt(w)+out,w);
    for(let i=0;i<plates;i++){
      const lift=(i%2)*.9,edge=i===0||i===plates-1,a0=from+i*step-(i%2?.02:-.008),a1=from+(i+1)*step+(i%2?.02:-.008),half=(H.depth+4)/2;
      const cut=(x,z)=>edge&&(i===0?x<0:x>0)&&z<0?half*.45:0;// the lowest plates are cut away at the after corner
      B.hexa(root,F.plate,(x,y,z)=>point(x<0?a0:a1,z*half+cut(x,z),lift+y*thick/2),17);
      const am=(a0+a1)/2,w=step*.27;
      if((i+bay)%3)B.hexa(root,F.plate,(x,y,z)=>point(am+x*w,z*half*.5+(edge?half*.12:0),lift+thick/2+(y>0?.7:-.2)),14);
      else for(let k=-2;k<=2;k++)B.hexa(root,F.dark,(x,y,z)=>point(am+x*w,k*half*.2+z*half*.05+(edge?half*.16:0),lift+thick/2+(y>0?.35:-.2)),6);
    }
    // Hold lights along the inside of the lower edge.
    for(const s of [0,1])for(let k=0;k<5;k++){const a=s?Math.PI-from-.05:from+.05,w=(k-1.2)*H.depth*.12+3;
      B.hexa(root,F.glow,(x,y,z)=>point(a+x*.006,w+z*.9,-thick/2+(y>0?0:-.35)),2);}
  }

  // The brood: six breachers held nose-in, each on a pale docking ring.
  const brood=galleryKit(B,root,F,{fine:false}),A=S.brood;
  for(const [z,a] of A.seats){
    const out=[Math.cos(a),Math.sin(a),0],turn=facing(out.map(v=>-v),[0,0,1]);
    B.at(turn,[A.stand*out[0],A.axis+A.stand*out[1],z],1,()=>{
      drawHeldBreacher(brood);
      B.lathe(root,F.pale,[[9.6,3.2],[9.6,4.5],[13.4,5]],10,{tile:2});B.lathe(root,F.glow,[[9.55,2.6],[9.55,3.2]],10);
    });
  }

  // Shoes: long guns on the first hoop, drives on the last. The other hoops end in a capped block with a grip pad on the inside.
  K.grip(front,7.5);K.grip(S.hoops[4],7);
  for(const at of K.ends(front))K.shoe(at,S.shoe);
  for(const at of K.ends(S.hoops[4]))K.shoe(at,{...S.shoe,muzzle:0},{drive:S.shoeDrive});
  for(const H of S.hoops.slice(1,4)){const [from,to]=hoopArc(H),t=hoopThick(H,from);
    for(const [e,s] of [[from,1],[to,-1]]){
      K.bar(H,e-s*.035,e+s*.075,F.iron,1.14);
      B.hexa(root,F.pale,(x,y,z)=>hoopPoint(H,e+s*(.02+x*.045),H.radius-t*.55+(y>0?0:-1.1),z*H.depth*.42),5);
    }}
  for(const s of [1,-1])K.nozzle([s*S.tail.at[0],...S.tail.at.slice(1)],S.tail.radius);

  // Turrets on the shoulders of two hoops: a low house and twin barrels.
  for(const [x,y,z] of galleryTurrets){const s=Math.sign(x);
    B.hexa(root,F.iron,(a,b,c)=>[x-s*2+a*(b*s>0?1.6:2.6),y+b*2.2,z-2.5+c*(c>0?2.4:3.4)],8);
    for(const d of [-.9,.9])K.barrel([x-s*.4,y+d],z-.6,z+4.6,.42);}

  // Point-defence domes on the keel.
  for(const z of [27,-58])B.at([1,0,0,0,0,1,0,-1,0],[0,K.station(S.keel,z)[3]-.4,z],1,()=>B.lathe(root,F.iron,[[0,2.6],[1,2.5],[1.8,1.7],[2.1,0]],12,{tile:4}));

  // Lit slits, in groups: decks along the keel's flank and the trunk. One slit is a cabin: 1.5 m wide.
  for(const s of [-1,1]){
    for(const [z0,n] of [[104,4],[72,6],[50,5],[20,6],[-12,6],[-48,5]])for(let k=0;k<n;k++)for(const f of k%3===1?[.32]:[.32,.62])K.slit(S.keel,z0-k*2.6,f,s,1.5,.55,1.045);
    for(const [z0,n] of [[33,5],[12,4],[-20,3],[-52,6]])for(let k=0;k<n;k++)K.slit(S.trunk,z0-k*2.6,.7,s,1.5,.55,1.045);
  }
  for(const mesh of B.build())mesh.name=name+' '+mesh.material.name;
  const [drives,brakes]=galleryDrives['gallery-carrier'];
  root.metadata={driveSockets:drives.map(d=>[...d]),brakeSockets:brakes.map(d=>[...d]),
    maneuverBanks:[S.hoops[0],S.hoops[4]].flatMap(H=>[1,-1].map(s=>[s*(H.radius+4.5),0,H.z,2.4]))};
  return root;
}

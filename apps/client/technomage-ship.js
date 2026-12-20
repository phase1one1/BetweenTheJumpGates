import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {loft,material,rod,shell} from './hull-kit.js';
import {technomageFin,technomageFuselage,technomageWing} from '../../packages/sim/technomage-ship.mjs';

// Techno-mage transport (canon; Tim Earls' design after Lippisch's delta-wing aircraft): a black teardrop hull
// with two long, narrow swept wings and a tall swept dorsal fin, all three trailing well aft of the hull.
// Original procedural geometry. +Z bow, +Y dorsal, metres (see packages/sim/technomage-ship.mjs).
const finishes=new WeakMap();
function materials(scene){
  if(finishes.has(scene))return finishes.get(scene);
  const set={
    hull:material(scene,'Techno-mage hull','#17161d',{spec:.55,power:90}),
    blade:material(scene,'Techno-mage blade','#1b1a22',{spec:.5,power:80}),
    edge:material(scene,'Techno-mage edge','#2b2836',{spec:.7,power:110}),
    seam:material(scene,'Techno-mage glow seam','#3a2a66',{spec:0,emissive:[.32,.2,.62]}),
    drive:material(scene,'Techno-mage drive','#6a58b0',{spec:0,emissive:[.42,.32,.78]}),
    lens:material(scene,'Techno-mage sensor','#4c1830',{spec:.9,power:128,emissive:[.32,.05,.16]}),
    nozzle:material(scene,'Techno-mage nozzle','#0c0c10',{spec:.2,power:20}),
  };
  finishes.set(scene,set);return set;
}

export function createTechnomageShip(scene,name='Techno-mage transport'){
  const root=new TransformNode(name,scene),mats=materials(scene),parts=new Map();
  const add=(mesh,role)=>{mesh.material=mats[role];mesh.isPickable=false;if(!parts.has(role))parts.set(role,[]);parts.get(role).push(mesh);return mesh;};

  // Hull: a smooth, slightly flattened teardrop, rounded nose, blunt drive face astern.
  add(loft(scene,'transport hull',technomageFuselage,{sides:20}),'hull');
  // A faint seam of light along the widest waterline.
  add(loft(scene,'waist seam',[[5,3.96,.14,-.27],[-3,4.18,.14,-.34]],{sides:20}),'seam');

  // Blades: a double-wedge section (sharp leading and trailing edges, a ridge at mid-chord thinning to the tip).
  function blade(label,{rootLead,rootTrail,tip,thickness},side,vertical){
    const m=v=>vertical?v:[v[0]*side,v[1],v[2]];
    const L=m(rootLead),T=m(rootTrail),P=m(tip);
    // Root ridge at 58 % chord (thick, Lippisch-style wedge roots); normal to the blade plane gives the thickness direction.
    const R=L.map((v,k)=>v+(T[k]-v)*.58),e1=T.map((v,k)=>v-L[k]),e2=P.map((v,k)=>v-L[k]);
    let n=[e1[1]*e2[2]-e1[2]*e2[1],e1[2]*e2[0]-e1[0]*e2[2],e1[0]*e2[1]-e1[1]*e2[0]];const nl=Math.hypot(...n);n=n.map(v=>v/nl);
    const up=R.map((v,k)=>v+n[k]*thickness/2),down=R.map((v,k)=>v-n[k]*thickness/2);
    const tipUp=P.map((v,k)=>v+n[k]*.15),tipDown=P.map((v,k)=>v-n[k]*.15);
    const centre=[0,1,2].map(k=>(L[k]+T[k]+P[k]+R[k])/4);
    add(shell().faces([[L,up,tipUp],[up,T,tipUp],[L,tipDown,down],[down,tipDown,T],[L,down,T,up],[tipUp,T,tipDown],[L,tipUp,tipDown]],centre).mesh(scene,label),'blade');
    // Leading-edge glow line, set just proud of the upper leading face.
    const a=L.map((v,k)=>v+(up[k]-v)*.18+n[k]*.06),b=P.map((v,k)=>v+(tipUp[k]-v)*.18+n[k]*.06);
    add(rod(scene,label+' edge light',a,b,.07,.03,5),'seam');
  }
  for(const side of [-1,1])blade('swept wing',technomageWing,side,false);
  blade('dorsal fin',technomageFin,1,true);

  // Wing-root and fin-root fillets blend the blades into the hull.
  for(const side of [-1,1])add(loft(scene,'wing fillet',[[8,.4,.5,-.25,side*2.4],[2,1.3,.8,-.3,side*2.9],[-6,1.4,.75,-.3,side*2.9],[-11,.5,.45,-.3,side*2.5]],{sides:10}),'hull');
  add(loft(scene,'fin fillet',[[6,.45,.4,2.05],[0,.9,1,2.3],[-7,.85,.9,2.05],[-11,.4,.4,1.8]],{sides:10}),'hull');

  // Drive face: two recessed violet throats in a dark nozzle plate; a dim sensor lens under the nose.
  const drives=[];
  for(const x of [-.85,.85]){
    add(loft(scene,'drive nozzle',[[-14.6,.75,.7,0,x],[-15.5,.66,.6,0,x]],{sides:14}),'nozzle');
    add(loft(scene,'drive throat',[[-15.45,.5,.46,0,x],[-15.6,.5,.46,0,x]],{sides:14}),'drive');
    drives.push([x,0,-15.6,.75]);
  }
  add(loft(scene,'sensor lens',[[16.2,.5,.32,-.55],[15.4,.62,.4,-.6]],{sides:12}),'lens');

  for(const [role,meshes] of parts){
    const merged=Mesh.MergeMeshes(meshes,true,true);merged.name=name+' '+role;merged.parent=root;merged.isPickable=true;
  }
  root.metadata={driveSockets:drives,brakeSockets:[[-1.6,.2,14,.45],[1.6,.2,14,.45]],
    maneuverBanks:[[-3.2,-.2,4,.5],[3.2,-.2,4,.5],[-2.6,0,-9,.5],[2.6,0,-9,.5]]};
  return root;
}

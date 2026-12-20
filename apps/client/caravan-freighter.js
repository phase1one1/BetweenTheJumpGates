import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder.js';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData.js';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
import {DynamicTexture} from '@babylonjs/core/Materials/Textures/dynamicTexture.js';
import {caravanCentre,caravanScale} from '../../packages/sim/caravan.mjs';

// Caravan spine freighter: an original procedural model (own geometry and finishes)
// in the design language of the owner's reference picture: a thick banded red and
// white spine in two long segments joined by large ball joints, four pairs of flattened
// diamond cargo pods on dog-leg struts, an upright triangular pylon carrying a twelve-sided
// rotating red and white disc level with the spine, a docking hook, and a small drive block astern.
// +Z bow, +Y dorsal. Authored in design units; caravanScale converts to game metres.
const surfaces=new WeakMap();
// Plated panels with seams and rivet rows, generated in code. base/plates/seam are hex colours.
function panelTexture(scene,label,base,plates,seam,rivet){
  const size=256,texture=new DynamicTexture('Caravan '+label,size,scene,true);
  const ctx=texture.getContext();
  ctx.fillStyle=base;ctx.fillRect(0,0,size,size);
  const layout=[[0,0,128,96],[128,0,128,64],[128,64,128,96],[0,96,128,160],[128,160,64,96],[192,160,64,96]];
  layout.forEach(([x,y,w,h],i)=>{
    ctx.fillStyle=plates[i%plates.length];ctx.fillRect(x+1,y+1,w-2,h-2);
    ctx.strokeStyle=seam;ctx.lineWidth=3;ctx.strokeRect(x+1,y+1,w-2,h-2);
    ctx.fillStyle=rivet;
    for(let k=6;k<w-4;k+=10){ctx.fillRect(x+k,y+5,2,2);ctx.fillRect(x+k,y+h-7,2,2);}
  });
  texture.update(false);texture.wrapU=texture.wrapV=DynamicTexture.WRAP_ADDRESSMODE;
  return texture;
}
function finishes(scene){
  if(surfaces.has(scene))return surfaces.get(scene);
  const material=(name,hex,spec=.18,power=32)=>{
    const m=new StandardMaterial('Caravan '+name,scene);
    m.diffuseColor=Color3.FromHexString(hex);m.specularColor=new Color3(spec,spec,spec);m.specularPower=power;
    return m;
  };
  const container=material('container plating','#d2d4d6',.12,20);
  container.diffuseTexture=panelTexture(scene,'deck plating','#a3a6a8',['#a6a9ab','#9a9d9f','#adb0b1','#9fa2a4','#94979a','#a9acad'],'#6c7073','#7d8184');
  const skirt=material('container side plating','#ffffff',.1,16);
  skirt.diffuseTexture=panelTexture(scene,'side plating','#4f5357',['#55595d','#4b4f53','#5a5e62','#505458'],'#2e3134','#3b3e42');
  const red=material('spine red enamel','#ffffff',.3,44);
  red.diffuseTexture=panelTexture(scene,'red enamel panels','#93201a',['#9a221b','#8a1d17','#a1251d','#901f19','#861b15','#982019'],'#5e130f','#6f1712');
  red.diffuseTexture.uScale=3;red.diffuseTexture.vScale=2;
  const result={
    red,container,skirt,
    white:material('spine white enamel','#e4e1da',.3,48),
    joint:material('pale joint casing','#cfd1d3',.45,64),
    strut:material('strut casing','#7f8387',.3,40),
    dark:material('dark machinery','#34383d',.2,30),
    blue:material('starboard load stripe','#3d67c9',.2,24),
    amber:material('port load stripe','#c5452f',.2,24),
    gold:material('gold collars','#c9a24a',.45,40),
    edge:material('slab edge lights','#f6f0dc',.1,16),
    light:material('bridge windows','#f3e8c4',.1,16),
    drive:material('drive throat','#bcd8ff',.1,16),
  };
  result.blue.emissiveColor=new Color3(.06,.1,.22);result.amber.emissiveColor=new Color3(.2,.06,.03);
  result.edge.emissiveColor=new Color3(.5,.48,.4);
  // A little self-light so the pods' downward faces keep their diamond outline against space.
  result.skirt.emissiveColor=new Color3(.09,.095,.105);
  result.light.emissiveColor=new Color3(.62,.56,.38);result.drive.emissiveColor=new Color3(.55,.72,1);
  surfaces.set(scene,result);return result;
}

// Container pair centres along the spine and box geometry, design units (about metres before caravanScale).
export const caravanBays=[30,10,-10,-30];
const DISC_TILT=.1;
export const caravanSlab={inner:6,outer:26,depth:16};

// The cargo boxes (body, deck, strips, stripes and edge lights) merge into separate freight meshes, which
// root.metadata.freightMeshes lists so an emptied or plundered NPC freighter can hide its load.
export function createCaravanFreighter(scene,name='Caravan freighter',{scale=caravanScale}={}){
  const root=new TransformNode(name,scene),materials=finishes(scene);
  const carrier=new TransformNode(name+' design frame',scene);carrier.parent=root;
  const S=scale;carrier.scaling.set(S,S,S);carrier.position.z=-caravanCentre*S;
  const freightMeshes=[];
  const rotor=new TransformNode(name+' habitat drum',scene);
  const fixed=new Map(),spinning=new Map();
  let loading=false;
  function add(mesh,role,spin=false){
    mesh.material=materials[role];mesh.isPickable=false;
    const key=role+(loading?' freight':'');
    const bucket=spin?spinning:fixed;if(!bucket.has(key))bucket.set(key,[]);bucket.get(key).push(mesh);return mesh;
  }
  // Solid between a lower and an upper ring of corners (same count, same order).
  // Faces are flat shaded; every triangle is oriented away from the solid's centre
  // so the shell is closed and outward facing under back-face culling.
  function solid(label,role,lower,upper,spin=false){
    const rings=[lower,upper],n=lower.length,centre=[0,0,0];
    for(const ring of rings)for(const p of ring)for(let k=0;k<3;k++)centre[k]+=p[k]/(2*n);
    const faces=[[...lower].reverse(),upper];
    for(let i=0;i<n;i++)faces.push([lower[i],lower[(i+1)%n],upper[(i+1)%n],upper[i]]);
    const p=[],ix=[],uv=[];
    for(const face of faces){
      const base=p.length/3;
      const fc=[0,1,2].map(k=>face.reduce((s,v)=>s+v[k],0)/face.length);
      const e1=face[1].map((v,k)=>v-face[0][k]),e2=face[2].map((v,k)=>v-face[0][k]);
      const nrm=[e1[1]*e2[2]-e1[2]*e2[1],e1[2]*e2[0]-e1[0]*e2[2],e1[0]*e2[1]-e1[1]*e2[0]];
      const ax=Math.abs(nrm[0]),ay=Math.abs(nrm[1]),az=Math.abs(nrm[2]);
      for(const v of face){
        p.push(...v);
        uv.push(...(ay>=ax&&ay>=az?[v[0]/6,v[2]/6]:ax>=az?[v[2]/6,v[1]/6]:[v[0]/6,v[1]/6]));
      }
      // Babylon's normals are (p0-p1)x(p2-p1): a triangle whose standard cross product
      // points inward receives an outward normal and is a front face.
      const out=fc.map((v,k)=>v-centre[k]);
      for(let i=1;i<face.length-1;i++){
        const a=face[0],b=face[i],c=face[i+1];
        const u=b.map((v,k)=>v-a[k]),w=c.map((v,k)=>v-a[k]);
        const cr=[u[1]*w[2]-u[2]*w[1],u[2]*w[0]-u[0]*w[2],u[0]*w[1]-u[1]*w[0]];
        const outward=cr[0]*out[0]+cr[1]*out[1]+cr[2]*out[2]>0;
        ix.push(...(outward?[base,base+i+1,base+i]:[base,base+i,base+i+1]));
      }
    }
    const data=new VertexData();data.positions=p;data.indices=ix;data.uvs=uv;data.normals=[];
    VertexData.ComputeNormals(p,ix,data.normals);
    const mesh=new Mesh(label,scene);data.applyToMesh(mesh);return add(mesh,role,spin);
  }
  function drum(label,role,z0,z1,r0,r1=r0,y=0,x=0,sides=28){
    const mesh=MeshBuilder.CreateCylinder(label,{height:Math.abs(z1-z0),diameterTop:2*r1,diameterBottom:2*r0,tessellation:sides},scene);
    mesh.rotation.x=Math.PI/2;mesh.position.set(x,y,(z0+z1)/2);
    return add(mesh,role);
  }
  function ball(label,role,z,r,y=0,x=0){
    const mesh=MeshBuilder.CreateSphere(label,{diameter:2*r,segments:18},scene);
    mesh.position.set(x,y,z);return add(mesh,role);
  }
  function tube(label,role,path,r,spin=false){
    const mesh=MeshBuilder.CreateTube(label,{path:path.map(v=>new Vector3(...v)),radius:r,tessellation:12,cap:Mesh.CAP_ALL},scene);
    return add(mesh,role,spin);
  }
  function box(label,role,x,y,z,w,h,d,spin=false){
    const mesh=MeshBuilder.CreateBox(label,{width:w,height:h,depth:d},scene);
    mesh.position.set(x,y,z);return add(mesh,role,spin);
  }
  // Straight square-section member from a to b (s = side), as a closed solid.
  function beam(label,role,a,b,s){
    const d=b.map((v,k)=>v-a[k]),len=Math.hypot(...d),f=d.map(v=>v/len);
    const ref=Math.abs(f[1])<.9?[0,1,0]:[1,0,0];
    let u=[f[1]*ref[2]-f[2]*ref[1],f[2]*ref[0]-f[0]*ref[2],f[0]*ref[1]-f[1]*ref[0]];
    const ul=Math.hypot(...u);u=u.map(v=>v/ul);
    const w=[f[1]*u[2]-f[2]*u[1],f[2]*u[0]-f[0]*u[2],f[0]*u[1]-f[1]*u[0]];
    const ring=p=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j])=>p.map((v,k)=>v+(u[k]*i+w[k]*j)*s/2));
    return solid(label,role,ring(a),ring(b));
  }

  // Spine: two long red segments with white end bands, joined by a large pale ball joint
  // amidships and capped by another at the bow. Gold collars ring each joint.
  // F shifts the bow group (forward joint, pylon, disc, hook); A shifts the stern group.
  const R=3.5,B=4.5,F=-7.5,A=8;
  for(const [z0,z1] of [[-46+A,-3.6],[3.6,45+F]]){
    drum('spine segment','red',z0+2.4,z1-2.4,R);
    drum('segment end band','white',z0,z0+2.4,R*1.02);
    drum('segment end band','white',z1-2.4,z1,R*1.02);
    const mid=(z0+z1)/2;drum('wide white band','white',mid-1.6,mid+1.6,R*1.02);
  }
  ball('midships ball joint','joint',0,B);
  ball('forward ball joint','joint',49.5+F,B);
  for(const z of [-3.9,3.9,44.7+F])drum('joint collar','gold',z-.4,z+.4,R*1.12,R*1.12,0,0,28);
  // Tail and drive block astern: a short white drum, gold collar, dark six-sided cap and
  // four drive bells around a centre throat.
  drum('tail drum','white',-52+A,-46+A,2.6,3.1);
  drum('tail collar','gold',-50+A,-49+A,2.95,2.95);
  drum('drive block cap','dark',-55+A,-52+A,3,2.7,0,0,6);
  const drives=[];
  for(const [x,y] of [[-1.35,1.35],[1.35,1.35],[-1.35,-1.35],[1.35,-1.35]]){
    drum('drive bell','dark',-56.8+A,-54.8+A,.95,.7,y,x,12);
    drum('drive throat','drive',-56.95+A,-56.75+A,.8,.8,y,x,12);
    drives.push([x,y,-57+A,1.15]);
  }

  // Cargo pods: chunky freight containers with clear gaps between pairs, slightly longer along
  // the spine than they are wide. Each hangs below and outboard of the spine on one angular dog-leg strut.
  // Owner review round 8: each pod is a flattened diamond (an elongated hexagon) in cross-section, widest at
  // mid-height, with sloped plated faces rising to a narrow dark ridge and tapering again to a narrow keel. It fills
  // the old box envelope (inner..outer, y -14..-7). Cross-section points are (u outboard of inner, y).
  const {inner,outer,depth}=caravanSlab,W=outer-inner,top=-7,mid=-10.5,keel=-14,rw=1;
  const hex=[[0,mid],[W/2-rw,top],[W/2+rw,top],[W,mid],[W/2+rw,keel],[W/2-rw,keel]];
  for(const side of [-1,1])for(const z of caravanBays){
    const X=v=>side*v,d=depth/2,at=([u,y],zz)=>[X(inner+u),y,zz];
    // A thin slab on the face from cross-section point A to B, between fractions s0 and s1 along it, lifted lift0..lift1
    // off the face (outward), between z0 and z1.
    const panel=(label,role,A,B,s0,s1,lift0,lift1,z0,z1)=>{
      const t=[B[0]-A[0],B[1]-A[1]],l=Math.hypot(...t);let n=[-t[1]/l,t[0]/l];
      const mp=[(A[0]+B[0])/2-W/2,(A[1]+B[1])/2-mid];if(n[0]*mp[0]+n[1]*mp[1]<0)n=n.map(v=>-v);
      const p=(s,lift)=>[A[0]+t[0]*s+n[0]*lift,A[1]+t[1]*s+n[1]*lift];
      const ring=lift=>[at(p(s0,lift),z0),at(p(s1,lift),z0),at(p(s1,lift),z1),at(p(s0,lift),z1)];
      return solid(label,role,ring(lift0),ring(lift1));
    };
    loading=true;
    // Body: dark plated hexagonal prism.
    solid('container body','skirt',hex.map(q=>at(q,z-d)),hex.map(q=>at(q,z+d)));
    // Plated light decks on both upper faces, a dark ridge strip on top and a lit strip along the widest outer edge.
    const [inLow,inTop,outTop,outMid]=hex;
    // The ridge overhangs both deck ends so no deck end face shows beside it.
    panel('container deck','container',inLow,inTop,.04,.99,-.2,.2,z-d+.4,z+d-.4);
    panel('container deck','container',outTop,outMid,.01,.92,-.2,.2,z-d+.4,z+d-.4);
    panel('ridge strip','dark',inTop,outTop,-.12,1.12,-.3,.4,z-d+.3,z+d-.3);
    panel('outer edge light','edge',outTop,outMid,.93,.98,-.08,.12,z-d+.4,z+d-.4);
    // A load stripe running along each upper face.
    const stripe=side<0?'amber':'blue';
    panel('load stripe',stripe,inLow,inTop,.52,.6,.05,.24,z-d+1.6,z+d-1.6);
    panel('load stripe',stripe,outTop,outMid,.35,.43,.05,.24,z-d+1.6,z+d-1.6);
    loading=false;
    // Angular dog-leg strut, short and stubby: out from the spine's lower flank, a knuckle, then
    // angled down and out to the inner upper face of the pod, which rides about one pod height below the spine.
    const slope=(top-mid)/(W/2-rw),faceY=u=>mid+slope*u;
    const anchor=[X(R*.55),-1.6,z],kink=[X(R+1.4),-2.4,z],foot=[X(inner+2),faceY(2)+.3,z];
    beam('strut arm','strut',anchor,kink,2.2);
    beam('strut leg','strut',kink,foot,2.2);
    box('strut knuckle','strut',kink[0],kink[1],z,2.7,2.7,2.7);
    box('strut foot plate','dark',X(inner+2),faceY(2)+.2,z,3.4,.5,3.4).rotation.z=side*Math.atan(slope);
  }

  // Command pylon (owner review round 8): a grey triangular prism, 7.2 wide across the beam, whose side
  // profile is an upright triangle: a broad base below the spine from under the forward ball joint to under
  // the disc's rear edge, a steep back face and a longer forward face rising to a ridge above the joint. The
  // disc sits level with the spine just in front of the forward face. Lit window bands cross the forward face.
  const PW=3.6,profile=[[-5,48.5+F],[-5,62.5+F],[5.5,52.5+F]];
  const pylonSide=x=>profile.map(([y,z])=>[x,y,z]);
  solid('command pylon','container',pylonSide(-PW),pylonSide(PW));
  // Forward face from the front base corner (t 0) to the ridge (t 1); outward normal points up and forward.
  const [fy0,fz0]=profile[1],[fy1,fz1]=profile[2],fl=Math.hypot(fy1-fy0,fz1-fz0),fn=[(fz0-fz1)/fl,(fy1-fy0)/fl];
  const face=(t,x,lift)=>[x,fy0+(fy1-fy0)*t+fn[0]*lift,fz0+(fz1-fz0)*t+fn[1]*lift];
  for(const t of [.6,.76])solid('bridge window band','light',[face(t,-3,-.05),face(t,3,-.05),face(t+.07,3,-.05),face(t+.07,-3,-.05)],
    [face(t,-3,.14),face(t,3,.14),face(t+.07,3,.14),face(t+.07,-3,.14)]);

  // Habitat disc: a shallow drum about 22 m across, close in front of the command block and
  // laid nearly flat: the red face looks up, a few degrees forward (plane 6° from horizontal; coordinator
  // review round 6, matched to the reference photo's ellipse at the photo's viewing angle). Twelve-sided and
  // flat faceted (owner review round 7): a white dish whose vertical rim band and sloped upper and lower
  // bevels are flat panels, a red twelve-sided face with dark radial panel lines, white hub ring, pale hub.
  // Spins about its own axis.
  const tilt=new TransformNode(name+' disc tilt',scene),DR=11;
  // Centred on the spine's centreline height (owner review round 8).
  tilt.parent=carrier;tilt.position.set(0,0,60.5);tilt.rotation.x=DISC_TILT;rotor.parent=tilt;
  const ngon=(r,y)=>Array.from({length:12},(_,i)=>{const a=(i+.5)*Math.PI/6;return [Math.sin(a)*r,y,Math.cos(a)*r];});
  solid('disc lower bevel','white',ngon(DR-2.2,-1.25),ngon(DR,-.45),true);
  solid('disc rim band','white',ngon(DR,-.45),ngon(DR,.45),true);
  solid('disc upper bevel','white',ngon(DR,.45),ngon(DR-1.5,.98),true);
  solid('disc face','red',ngon(DR-1.5,.9),ngon(DR-1.5,1.06),true);
  add(MeshBuilder.CreateTorus('hub ring',{diameter:6.4,thickness:.8,tessellation:36},scene),'white',true).position.y=1.1;
  add(MeshBuilder.CreateCylinder('hub',{height:2.8,diameter:3.8,tessellation:24},scene),'joint',true);
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6;
    const spoke=MeshBuilder.CreateBox('disc spoke',{width:.4,height:.12,depth:DR-5.6},scene);
    spoke.position.set(Math.sin(a)*(DR+2.2)/2,1.12,Math.cos(a)*(DR+2.2)/2);spoke.rotation.y=a;add(spoke,'dark',true);
  }
  // Docking hook: a small angular bracket under the front of the disc
  // (front edge near y -1.7, z 71.4).
  beam('hook stem','strut',[0,-1.4,68.4],[0,-7,69.4],1.2);
  beam('hook foot','strut',[0,-7,69.4],[0,-7,72.6],1.2);
  beam('hook tip','strut',[0,-7,72.6],[0,-5.3,73.2],1.2);
  box('hook knuckle','dark',0,-7,69.4,1.5,1.5,1.5);

  for(const [bucket,parent] of [[fixed,carrier],[spinning,rotor]])for(const [role,meshes] of bucket){
    const merged=Mesh.MergeMeshes(meshes,true,true);merged.name=name+' '+role;merged.parent=parent;merged.isPickable=true;
    if(role.endsWith(' freight'))freightMeshes.push(merged);
  }
  const observer=scene.onBeforeRenderObservable.add(()=>{rotor.rotation.y+=Math.min(100,scene.getEngine().getDeltaTime())*.00025;});
  root.onDisposeObservable.addOnce(()=>scene.onBeforeRenderObservable.remove(observer));
  const scaled=([x,y,z,d])=>[x*S,y*S,(z-caravanCentre)*S,d*S];
  root.metadata={driveSockets:drives.map(scaled),
    brakeSockets:[[-2.4,4,54+F,.7],[2.4,4,54+F,.7]].map(scaled),
    maneuverBanks:[[-3.8,0,-43,.9],[3.8,0,-43,.9],[-3.3,1.9,23,.9],[3.3,1.9,23,.9]].map(scaled),freightMeshes};
  return root;
}

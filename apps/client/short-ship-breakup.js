import {Matrix,Quaternion,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {clipSectionMaterials,placeSectionPlane,supportsSectionClips} from './hull-section-clips.js';
import {coolSection,wreckTravel} from './wreck-motion.mjs';

const profiles={
  light:{life:3.25,speed:1.55,spin:1.1},
  medium:{life:3.5,speed:.78,spin:.8},
  heavy:{life:4,speed:.53,spin:.58},
};
const max={sections:24,meshes:600,vertices:350000};
const effects=/^(?:lod ship lod |drive exhaust |maneuver jet|hull scorch|emergency hatch strobe)/i;
const clamp=x=>Math.max(0,Math.min(1,x));

export function createShortBreakupBudget(){
  const used={sections:0,meshes:0,vertices:0},keys=Object.keys(used);
  return {
    available:()=>used.sections<max.sections-1&&used.meshes<max.meshes&&used.vertices<max.vertices,
    reserve(cost){
      if(keys.some(key=>used[key]+cost[key]>max[key]))return null;
      for(const key of keys)used[key]+=cost[key];
      let reserved=true;
      return ()=>{if(reserved){reserved=false;for(const key of keys)used[key]-=cost[key];}};
    },
    stats:()=>({...used}),
  };
}

export const shortBreakupLife=blastClass=>profiles[blastClass]?.life??0;

function hullPart(mesh,inverse){
  const material=mesh.material;
  if(!mesh.isVisible||!mesh.isEnabled()||!mesh.geometry||mesh.billboardMode||!supportsSectionClips(material)||
    mesh.getClassName()!=='Mesh'||mesh.thinInstanceCount>0||material.disableDepthWrite||material.alpha<.95||effects.test(mesh.name))return null;
  const relative=mesh.computeWorldMatrix(true).multiply(inverse);
  const box=mesh.getBoundingInfo().boundingBox;
  const min=new Vector3(Infinity,Infinity,Infinity),max=new Vector3(-Infinity,-Infinity,-Infinity),point=new Vector3();
  for(const corner of box.vectors){
    Vector3.TransformCoordinatesToRef(corner,relative,point);
    min.minimizeInPlace(point);max.maximizeInPlace(point);
  }
  return {mesh,relative,min,max};
}

// A mesh is only copied into a piece that can contain it. A long continuous
// skin may be shared, while a wingtip or nozzle stays with its single piece.
function touchesCut(part,cut,sign){
  if(!cut)return true;
  const {n,point}=cut;
  const x=sign*n.x>0?part.min.x:part.max.x;
  const y=sign*n.y>0?part.min.y:part.max.y;
  const z=sign*n.z>0?part.min.z:part.max.z;
  return sign*(n.x*(x-point.x)+n.y*(y-point.y)+n.z*(z-point.z))<=0;
}

function planPieces(parts,count,random){
  const min=new Vector3(Infinity,Infinity,Infinity),max=new Vector3(-Infinity,-Infinity,-Infinity);
  for(const part of parts){min.minimizeInPlace(part.min);max.maximizeInPlace(part.max);}
  const axis=max.x-min.x>1.1*(max.z-min.z)?'x':'z',span=max[axis]-min[axis];
  if(!Number.isFinite(span)||span<=.01)return [];
  const cross=axis==='x'?'z':'x',mid=min.add(max).scaleInPlace(.5);
  const cuts=Array.from({length:count-1},(_,i)=>{
    const point=mid.clone(),n=Vector3.Zero();
    point[axis]=min[axis]+span*((i+1+(random()-.5)*.28)/count);
    n[axis]=1;n[cross]=(random()-.5)*.42;n.y=(random()-.5)*.35;
    return {point,n:n.normalize()};
  });
  return Array.from({length:count},(_,i)=>{
    const low=cuts[i-1],high=cuts[i],center=mid.clone();
    center[axis]=((low?.point[axis]??min[axis])+(high?.point[axis]??max[axis]))/2;
    const dir=new Vector3((random()-.5)*.35,(random()-.5)*.45,(random()-.5)*.35);
    dir[axis]=2*i/(count-1)-1;
    if(Math.abs(dir[axis])<.25)dir[cross]=i%2?.72:-.72;
    return {center,dir:dir.normalize(),low,high,parts:parts.filter(part=>touchesCut(part,low,-1)&&touchesCut(part,high,1))};
  }).filter(piece=>piece.parts.length);
}

export function createShortShipBreakup(scene,root,hit,source,random,budget){
  const profile=profiles[hit.blastClass];
  if(!profile||!source||source.isDisposed()||!budget.available())return null;
  const hullId=source.metadata?.hullId;
  if(hullId&&hit.hullId&&hullId!==hit.hullId)return null;

  // Express the actual model in unscaled hull metres. This also handles
  // swept fighters, a single collision box, and models built in art units.
  const base=new Quaternion(),position=new Vector3();
  if(!source.computeWorldMatrix(true).decompose(undefined,base,position))return null;
  const inverse=Matrix.Compose(Vector3.One(),base,position).invert();
  const parts=[source,...source.getChildMeshes()].map(mesh=>hullPart(mesh,inverse)).filter(Boolean);
  const count=hit.blastClass==='heavy'?4:hit.blastClass==='light'&&hit.radius<11?2:3;
  const layout=planPieces(parts,count,random);
  if(layout.length<2)return null;
  const cost={sections:layout.length,meshes:0,vertices:0};
  for(const piece of layout)for(const {mesh} of piece.parts){
    cost.meshes+=mesh.subMeshes?.length||1;
    cost.vertices+=mesh.getTotalVertices();
  }
  const release=budget.reserve(cost);
  if(!release)return null;

  const drift=new Vector3(hit.vx??0,hit.vy??0,hit.vz??0),scratch=new Vector3();
  const moving=new TransformNode('Drifting hull fragments',scene);
  moving.parent=root;moving.setEnabled(false);
  const sections=[],owned=[];
  function dispose(){
    moving.dispose(false,false);
    for(const material of owned)material.dispose(false,false);
    owned.length=0;release();
  }
  try{
    for(const {center,dir,low,high,parts} of layout){
      const holder=new TransformNode('Textured hull section',scene);holder.parent=moving;
      holder.rotationQuaternion=Quaternion.Identity();
      const pose=new TransformNode('Cut reference frame',scene);pose.parent=holder;pose.position.copyFrom(center).negateInPlace();
      const meshes=[];
      for(const {mesh,relative} of parts){
        const copy=mesh.clone('Fragment '+mesh.name,pose,true,false);
        if(!copy)throw new Error('Hull mesh could not be cloned');
        copy.position.setAll(0);copy.scaling.setAll(1);copy.rotationQuaternion=null;copy.rotation.setAll(0);
        copy.setPreTransformMatrix(relative);copy.setEnabled(true);meshes.push(copy);
      }
      const {mats,planes}=clipSectionMaterials(meshes,low,high,material=>owned.push(material));
      sections.push({holder,pose,low,high,planes,mats,world:center.rotateByQuaternionToRef(base,new Vector3()),
        direction:dir.rotateByQuaternionToRef(base,new Vector3()),speed:hit.radius*profile.speed*(.8+random()*.4),
        spin:new Vector3(random()-.5,random()-.5,random()-.5).normalize(),rate:profile.spin*(.65+random()*.55),
        cooling:1.15+random()*.66});
    }
  }catch{
    dispose();return null;
  }

  return {
    frame(age){
      const on=age>=0&&age<profile.life;
      moving.setEnabled(on);
      if(!on)return;
      moving.position.copyFrom(drift).scaleInPlace(age);
      const t=age/profile.life,travel=wreckTravel(age),fade=1-clamp((t-.76)/.24);
      for(const s of sections){
        s.holder.position.copyFrom(s.direction).scaleInPlace(s.speed*travel).addInPlace(s.world);
        Quaternion.RotationAxisToRef(s.spin,s.rate*age,s.holder.rotationQuaternion).multiplyInPlace(base);
        s.holder.computeWorldMatrix(true);const matrix=s.pose.computeWorldMatrix(true);
        if(s.low)placeSectionPlane(s.low,-1,matrix,s.planes[0],scratch);
        if(s.high)placeSectionPlane(s.high,1,matrix,s.planes[1],scratch);
        const cooling=clamp(t*s.cooling);
        coolSection(s.mats,.62*(1-cooling)**2,1-.7*cooling,fade);
      }
    },
    dispose,
  };
}

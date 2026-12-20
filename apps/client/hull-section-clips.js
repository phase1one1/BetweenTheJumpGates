import {Plane} from '@babylonjs/core/Maths/math.plane.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {SerializationHelper} from '@babylonjs/core/Misc/decorators.serialization.js';

const clipMaterials=new Set(['StandardMaterial','PBRMaterial']);
export const supportsSectionClips=material=>clipMaterials.has(material?.getClassName?.());

// Each moving section owns its clipping planes and colours. Keep the original
// textures: cloning a painted DynamicTexture would start with a blank canvas.
export function clipSectionMaterials(meshes,low,high,own){
  const planes=[new Plane(0,0,0,0),new Plane(0,0,0,0)],copies=new Map();
  for(const mesh of meshes){
    mesh.isPickable=false;
    const source=mesh.material;
    if(!source)continue;
    if(!supportsSectionClips(source)){mesh.isVisible=false;continue;}
    let entry=copies.get(source);
    if(!entry){
      const name='section '+source.name;
      const m=new source.constructor(name,source.getScene());
      own?.(m);
      SerializationHelper.Instanciate(()=>m,source);
      m.name=m.id=name;
      // Serialization shares these colours as well. Char and heat animate a
      // private copy, even when the texture belongs to a shared hull template.
      for(const key of ['diffuseColor','albedoColor','emissiveColor'])if(source[key])m[key]=source[key].clone();
      m.clipPlane=low?planes[0]:null;
      m.clipPlane2=high?planes[1]:null;
      entry={m,diffuse:(m.diffuseColor??m.albedoColor)?.clone(),emissive:m.emissiveColor?.clone(),alpha:m.alpha};
      copies.set(source,entry);
    }
    mesh.material=entry.m;
  }
  return {planes,mats:[...copies.values()]};
}

// Adjacent pieces use opposite sides of a shared hull-local cut. Move each
// plane into the section's current world frame as its piece spins away.
export function placeSectionPlane(cut,sign,matrix,plane,scratch){
  if(cut.point)Vector3.TransformCoordinatesToRef(cut.point,matrix,scratch);
  else Vector3.TransformCoordinatesFromFloatsToRef(0,0,cut.z,matrix,scratch);
  Vector3.TransformNormalToRef(cut.n,matrix,plane.normal);
  plane.normal.normalize().scaleInPlace(sign);
  plane.d=-Vector3.Dot(plane.normal,scratch);
}

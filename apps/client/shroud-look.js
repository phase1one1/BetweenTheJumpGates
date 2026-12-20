// The shroud look (chapter 5 visual item C6): a ship whose traffic snapshot row carries `shrouded` (truthy) is drawn as a faint,
// shimmering silhouette with no running lights, and goes back to its normal look when the flag clears.
//   createShroudLook(scene)            -> {apply(root,on), shimmer(seconds), dispose()}   the look itself, for any ship root
//   createShroudView(scene,{modelFor}) -> {sync(state,seconds), dispose()}                the per-frame wiring (state.traffic[].shrouded)
// Shrouding swaps every child mesh's material for ONE shared, translucent material (low alpha, a Fresnel rim that is a little
// stronger than the face, no depth write) and hides child meshes that look like lights (name matches /light|beacon|strobe|nav/ or
// metadata.runningLight). The original materials are kept and put back. The shared material is the only thing created here, and
// it is disposed with the look; ship meshes and materials stay owned by their builders.
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
import {FresnelParameters} from '@babylonjs/core/Materials/fresnelParameters.js';
import {Color3} from '@babylonjs/core/Maths/math.color.js';

const MAX_SHROUDED=12;
const isLight=mesh=>mesh.metadata?.runningLight===true||/light|beacon|strobe|nav/i.test(mesh.name??'');

export function createShroudLook(scene){
  const material=new StandardMaterial('shroud look',scene);
  material.disableLighting=true;material.backFaceCulling=false;material.disableDepthWrite=true;
  material.diffuseColor=Color3.Black();material.specularColor=Color3.Black();
  material.emissiveColor=Color3.FromHexString('#5a6670');
  material.alpha=.14;
  material.emissiveFresnelParameters=new FresnelParameters({bias:.15,power:2.4,leftColor:Color3.FromHexString('#c4d0d8'),rightColor:Color3.FromHexString('#1c2228')});
  material.opacityFresnelParameters=new FresnelParameters({bias:.1,power:2,leftColor:Color3.White(),rightColor:Color3.FromHexString('#2a2a2a')});
  const shrouded=new Map();// root -> {meshes:[{mesh,material,enabled}]}
  const restore=root=>{
    const entry=shrouded.get(root);if(!entry)return;
    for(const item of entry.meshes){
      if(item.mesh.isDisposed?.())continue;
      if(item.material!==undefined)item.mesh.material=item.material;
      if(item.hidden)item.mesh.setEnabled(item.enabled);
    }
    shrouded.delete(root);
  };
  return {
    // Turn the look on or off for one ship root. Calling it again with the same state is harmless.
    apply(root,on){
      if(!root||root.isDisposed?.())return;
      if(!on){restore(root);return;}
      if(shrouded.has(root)||shrouded.size>=MAX_SHROUDED)return;
      const meshes=[];
      for(const mesh of root.getChildMeshes?.()??[]){
        if(isLight(mesh)){meshes.push({mesh,hidden:true,enabled:mesh.isEnabled()});mesh.setEnabled(false);continue;}
        if(!mesh.material)continue;
        meshes.push({mesh,material:mesh.material});mesh.material=material;
      }
      shrouded.set(root,{meshes});
    },
    has:root=>shrouded.has(root),
    // A slow, uneven shimmer: alpha and rim breathe on two out-of-step waves.
    shimmer(seconds){
      for(const root of [...shrouded.keys()])if(root.isDisposed?.())shrouded.delete(root);// a ship that left takes its entry with it
      const wave=Math.sin(seconds*2.3)*.55+Math.sin(seconds*5.1+1.3)*.45;
      material.alpha=.13+.05*wave;
      material.emissiveFresnelParameters.bias=.15+.06*wave;
    },
    dispose(){
      for(const root of [...shrouded.keys()])restore(root);
      material.dispose();
    },
  };
}

export function createShroudView(scene,{modelFor}){
  let look=null;
  return {
    sync(state,seconds){
      const rows=state.traffic??[];
      if(!look){if(!rows.some(row=>row.shrouded))return;look=createShroudLook(scene);}
      for(const row of rows){
        const root=modelFor?.(row.id);
        if(!root)continue;
        if(row.shrouded)look.apply(root,true);
        else if(look.has(root))look.apply(root,false);
      }
      look.shimmer(seconds);
    },
    dispose(){look?.dispose();look=null;},
  };
}

import {GlowLayer} from '@babylonjs/core/Layers/glowLayer.js';
import {applyHullFinish} from './hull-finish.js';

// A glow layer limited to shots, plumes and impacts. Babylon renders every mesh
// into the glow target when the include list is empty, so the discharge pools
// register first and nothing else is ever added. Registered meshes unregister
// themselves when disposed.
// The glow target has its own depth buffer, so a bloom behind a hull would show through it. Ship hull meshes are
// therefore registered as occluders: rendered black into the glow target (depth written), so the muzzle bloom and
// the first metres of a beam are hidden by the own hull from any camera, like every other mesh.
const notHull=/(plume|exhaust|jet|beam|shot|impact|glow|flash|haze|shield|scorch|vapor|smoke|particles|halo|trail|aura|plasma)/i;
const EVERY=5,NEAR_ON=1400,NEAR_OFF=1700,FLASH_MARGIN=250;
export function createWeaponGlow(scene,{intensity=.6,camera=null}={}){
  // Only the soft halo is downsampled. Keep the same screen-space radius
  // (16 / one third = 24 / one half) and draw the sharp cores at full size.
  const layer=new GlowLayer('weapon glow',scene,{mainTextureRatio:1/3,blurKernelSize:16,...(camera&&{camera})});
  layer.intensity=intensity;
  const tracked=new Set(),occluders=new Map(),roots=new Map();
  // The glow pass tests the rendering mesh (the shared source for GPU
  // instances). Keep it in the layer until the last nearby copy leaves.
  function occlusion(mesh,on){
    const source=mesh.sourceMesh??mesh;
    const count=occluders.get(source)??0;
    if(on){
      if(!count)layer.addIncludedOnlyMesh(source);
      occluders.set(source,count+1);
    }else if(count>1)occluders.set(source,count-1);
    else if(occluders.delete(source))layer.removeIncludedOnlyMesh(source);
  }
  let tick=0;
  layer.customEmissiveColorSelector=(mesh,subMesh,material,result)=>{
    if(occluders.has(mesh)){result.set(0,0,0,1);return;}
    if(material?.emissiveColor){
      const level=(material.emissiveTexture?.level??1)*(material.emissiveIntensity??1);
      result.set(material.emissiveColor.r*level,material.emissiveColor.g*level,material.emissiveColor.b*level,material.alpha);
    }else result.set(0,0,0,0);
  };
  layer.customEmissiveTextureSelector=(mesh,subMesh,material)=>occluders.has(mesh)?null:(material?.emissiveTexture??null);
  function addMesh(mesh){
    if(!mesh || tracked.has(mesh) || typeof mesh.getTotalVertices!=='function')return;
    tracked.add(mesh);layer.addIncludedOnlyMesh(mesh);
    mesh.onDisposeObservable.addOnce(()=>{tracked.delete(mesh);layer.removeIncludedOnlyMesh(mesh);});
  }
  return {
    layer,
    add(node){
      if(!node)return;
      addMesh(node);
      for(const child of node.getChildMeshes?.(false)??[])addMesh(child);
    },
    // Register every hull mesh under a ship root as a glow occluder (call again after adding meshes to the root).
    occlude(root){
      const entry=roots.get(root)??{meshes:[],on:true};
      for(const mesh of root?.getChildMeshes?.(false)??[]){
        if(entry.meshes.includes(mesh)||tracked.has(mesh)||notHull.test(mesh.name)||mesh.getTotalVertices()===0)continue;
        // This is the common registration pass for flight hulls, even with glow off.
        applyHullFinish(mesh.material);
        entry.meshes.push(mesh);
        if(entry.on)occlusion(mesh,true);
        mesh.onDisposeObservable.addOnce(()=>{if(entry.on)occlusion(mesh,false);});
      }
      if(!roots.has(root)){roots.set(root,entry);root.onDisposeObservable.addOnce(()=>roots.delete(root));}
    },
    // Only hulls near the camera or near a live flash or beam are drawn into the glow target (a far hull's occlusion is a few pixels).
    // Called every frame; the near set is re-evaluated every few frames, with hysteresis so a hull does not flicker at the edge.
    frame(cameraPosition){
      if(++tick%EVERY)return;
      const zones=[];
      for(const mesh of tracked){
        if(!mesh.isEnabled?.()||!mesh.isVisible)continue;
        const sphere=mesh.getBoundingInfo?.().boundingSphere;
        if(sphere)zones.push(sphere.centerWorld.x,sphere.centerWorld.y,sphere.centerWorld.z,sphere.radiusWorld+FLASH_MARGIN);
      }
      for(const [root,entry] of roots){
        const p=root.position;
        let near=Math.hypot(p.x-cameraPosition.x,p.y-cameraPosition.y,p.z-cameraPosition.z)<(entry.on?NEAR_OFF:NEAR_ON);
        for(let i=0;!near && i<zones.length;i+=4)near=Math.hypot(p.x-zones[i],p.y-zones[i+1],p.z-zones[i+2])<zones[i+3];
        if(near===entry.on)continue;
        entry.on=near;
        for(const mesh of entry.meshes){
          if(mesh.isDisposed())continue;
          occlusion(mesh,near);
        }
      }
    },
    get occluders(){return occluders.size;},
    setEnabled(on,quality){
      // Reuse the same masked blur and occlusion list at both quality levels.
      layer.intensity=quality==='high'?intensity*1.25:intensity;
      layer.isEnabled=!!on;
    },
    get tracked(){return tracked.size;},
    // Meshes the glow layer actually renders: none while the layer is off (Low quality).
    get active(){return layer.isEnabled?tracked.size:0;},
    get enabled(){return layer.isEnabled;},
  };
}

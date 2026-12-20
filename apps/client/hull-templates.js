import {createWhiteStar} from './white-star.js';
import '@babylonjs/core/Meshes/instancedMesh.js';

// Opt in only static hulls with scene-shared paint and plain socket data.
// Cargo visibility, rotating sections and planet-killer focus nodes rely on
// builder-owned state and need their own construction paths.
const staticFleet=new Set(['shadow-vessel','shadow-fighter','vorlon-transport','vorlon-fighter',
  'sharlin','gquan','sun-hawk','shadow-scout','dark-ship','technomage','thunderbolt',
  'dagkar','octurion','hyperion','nova','olympus','tinashi','artemis','tloth','thentus','maximus','torotha','vorchan']);

// Transparent surfaces require independent depth sorting. Keep those, moving
// fittings and unsupported devices on the ordinary shared-geometry path.
export function copyStaticMesh(source,parent,name){
  const material=source.material;
  if(!parent || !source.geometry || !source.createInstance || source.isAnInstance ||
    material?.getClassName?.()!=='StandardMaterial' || material.alpha!==1 ||
    material.needAlphaBlendingForMesh(source) || source.visibility!==1 ||
    source.skeleton || source.morphTargetManager || source.billboardMode ||
    !source.getEngine().getCaps().instancedArrays)return source.clone(name,parent,true);
  if(!source.instancedBuffers?.hullCut){
    source.registerInstancedBuffer('hullCut',4);
    source.registerInstancedBuffer('hullSun',1);
    source.instancedBuffers.hullSun=1;
    source.instancedBuffers.hullCut={toArray(data,offset){data.fill(0,offset,offset+4);}};
  }
  const copy=source.createInstance(name);
  copy.parent=parent;
  copy.isPickable=source.isPickable;
  copy.isVisible=source.isVisible;
  copy.setEnabled(source.isEnabled(false));
  copy.layerMask=source.layerMask;
  return copy;
}

function copyTree(node,parent,rename){
  const copy=copyStaticMesh(node,parent,rename??node.name);
  for(const child of node.getChildren())copyTree(child,copy);
  return copy;
}

// Scene disposal owns the hidden meshes and their shared materials. Only
// clone the bare hull, before attaching guns, transit clipping, LOD or FX.
export function createHullTemplates(scene,createFleetHull){
  const templates=new Map();
  scene.onDisposeObservable.addOnce(()=>templates.clear());
  function copyHull(key,build,name){
    let template=templates.get(key);
    if(!template){template=build();template.setEnabled(false);templates.set(key,template);}
    const root=copyTree(template,null,name);
    root.setEnabled(true);
    root.metadata={...template.metadata,ownedMaterials:false};
    return root;
  }
  function fleetHull(id,name){
    if(id==='white-star')return copyHull(id,()=>createWhiteStar(scene,'White Star template'),name);
    if(!staticFleet.has(id))return createFleetHull(scene,id,name);
    return copyHull(id,()=>createFleetHull(scene,id,id+' template'),name);
  }
  return {copyHull,fleetHull,get size(){return templates.size;}};
}

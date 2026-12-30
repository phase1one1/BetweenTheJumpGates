import {createWhiteStar} from './white-star.js';
import {createSunHawk} from './sun-hawk.js';
import {createTinashi} from './tinashi.js';
import {createTLoth} from './tloth.js';
import {createTorotha} from './torotha.js';
import {outOfSight,stepsOf} from './build-queue.js';
import {scaleHullGeometry} from './hull-scale.mjs';
import '@babylonjs/core/Meshes/instancedMesh.js';

// Opt in only static hulls with scene-shared paint and plain socket data.
// A hull with a moving part gives `metadata.animate(root)`, which starts it on each copy.
// Cargo visibility, other rotating sections and planet-killer focus nodes rely on
// builder-owned state and need their own construction paths.
const staticFleet=new Set(['shadow-vessel','shadow-fighter','vorlon-transport','vorlon-fighter',
  'sharlin','gquan','sun-hawk','shadow-scout','dark-ship','technomage','thunderbolt',
  'dagkar','octurion','hyperion','nova','omega','omega-hybrid','olympus','tinashi','artemis','tloth','thentus','maximus','torotha','vorchan',
  'gallery-scout','gallery-breacher','gallery-carrier','earth-wreck-disc','earth-wreck-hull','earth-wreck-engine']);

// Hulls whose own geometry is too much for one step.
const steppedFleet={'sun-hawk':createSunHawk,tinashi:createTinashi,tloth:createTLoth,torotha:createTorotha};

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
// With a queue (build-queue.js) a template can be built in slices before it is wanted; a ship that cannot wait gets it finished at once.
export function createHullTemplates(scene,createFleetHull,queue=null){
  const templates=new Map(),jobOf=key=>'hull '+key;
  scene.onDisposeObservable.addOnce(()=>templates.clear());
  function keep(key,template){
    template.setEnabled(false);
    templates.set(key,template);
  }
  // Builds the template now. False when it is there already.
  function prepare(key,build){
    if(templates.has(key))return false;
    queue?.finish(jobOf(key));
    if(!templates.has(key))keep(key,build());
    return true;
  }
  // Builds it in slices. A promise of whether it could be built, or false when it is there already.
  function prepareLater(key,build,want){
    if(templates.has(key))return false;
    if(queue.has(jobOf(key)))queue.want(jobOf(key),want);
    return queue.add(jobOf(key),outOfSight(scene,stepsOf(build)),{...want,done:template=>keep(key,template)});
  }
  function copyHull(key,build,name){
    prepare(key,build);
    const template=templates.get(key),root=copyTree(template,null,name);
    root.setEnabled(true);
    root.metadata={...template.metadata,ownedMaterials:false};
    root.metadata.animate?.(root);
    return root;
  }
  const fleetTemplate=id=>id==='white-star'?createWhiteStar(scene,'White Star template'):createFleetHull(scene,id,id+' template');
  const fleetSteps=id=>({steps:function*(){
    return steppedFleet[id]?scaleHullGeometry(yield* steppedFleet[id].steps(scene,id+' template'),id):fleetTemplate(id);
  }});
  const shared=id=>id==='white-star' || staticFleet.has(id);
  function fleetHull(id,name){
    return shared(id)?copyHull(id,()=>fleetTemplate(id),name):createFleetHull(scene,id,name);
  }
  const prepareFleet=id=>shared(id) && prepare(id,()=>fleetTemplate(id));
  const prepareFleetLater=(id,want)=>shared(id) && prepareLater(id,fleetSteps(id),want);
  const missing=id=>shared(id) && !templates.has(id);
  return {copyHull,fleetHull,prepare,prepareLater,prepareFleet,prepareFleetLater,has:key=>templates.has(key),missing,get size(){return templates.size;}};
}

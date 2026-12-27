import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {buildPortDesign} from './station-archetypes.js';
import {mountStationFloods} from './station-floods.js';
import {stationDesignFor,KIT_ARCHETYPES} from '../../packages/sim/station-designs.mjs';
import {stationOrigin} from '../../packages/sim/station-bodies.mjs';
import {portYaw,portShift} from '../../packages/sim/station-envelopes.mjs';

// The orbital port of the current system, built from its station design (station models plan, batch B2). One model at a
// time, authored at scale 1 in metres with the berth face toward +Z. It stands at stationOrigin(site) (182 m behind the
// berth point) and is turned to the site's departure, the same frame packages/sim/station-envelopes.mjs uses for collision.
// Babylon 5 (station.js) and the Kilo surface ports are not built here. Kit materials are cached per scene by
// station-kit-paint.js (one set per kit and tint, so at most the kits times the tints of the 44 ports); a rebuild disposes
// only meshes and nodes, never those shared materials.
export const portHasDesign=site=>!!site&&!site.surface&&site.kind!=='gate'&&KIT_ARCHETYPES.includes(stationDesignFor(site.id)?.archetype);

export function createStationPorts(scene,material){
  let root=null,built=null,model=null,floods=null;
  function clear(){
    floods?.dispose();
    if(root){root.dispose(false,false);}
    root=null;built=null;model=null;floods=null;
  }
  // Its work lights are content in the frame of the port's marker: a node there, turned back to the axes of the system.
  function light(site){
    const {x,y,z}=stationOrigin(site,false),yaw=portYaw(site.departure),dx=site.x-x,dz=site.z-z,frame=new TransformNode('station lamp frame',scene);
    frame.parent=root;frame.rotation.y=-yaw;frame.position.set(dx*Math.cos(yaw)-dz*Math.sin(yaw),site.y-y,dx*Math.sin(yaw)+dz*Math.cos(yaw));
    try{floods=mountStationFloods(scene,root,site.id,frame);}
    catch(error){console.error('station lamps failed for '+site.id,error);}
  }
  // site: the system's port site (or null); visible: false in hyperspace, a fight or a site.
  function sync(site,visible=true){
    if(!portHasDesign(site)){clear();return false;}
    if(built!==site.id){
      clear();
      const node=new TransformNode('station '+site.id,scene);
      try{
        const inner=new TransformNode('station model '+site.id,scene);inner.parent=node;inner.position.z=-portShift(site.id);// see station-envelopes.mjs portShift
        model=buildPortDesign(scene,inner,material,site.id);
      }catch(error){ // one failed model leaves the sky without a port, never the whole scene
        node.dispose(false,false);console.error('station model failed for '+site.id,error);built=site.id;return false;
      }
      root=node;built=site.id;light(site);
    }
    if(!root)return false;
    const {x,y,z}=stationOrigin(site,false);
    root.position.set(x,y,z);
    root.rotation.y=portYaw(site.departure);
    root.setEnabled(!!visible);
    return true;
  }
  return {sync,animate:t=>{if(root?.isEnabled()&&model){model.animate(t);floods?.frame(scene.activeCamera);}},current:()=>built,root:()=>root,dispose:clear};
}

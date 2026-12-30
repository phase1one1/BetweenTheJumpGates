import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {buildPortDesign} from './station-archetypes.js';
import {AHEAD,compileSteps,outOfSight,stepsOf} from './build-queue.js';
import {mountStationFloods,takeFloods} from './station-floods.js';
import {stationDesignFor,KIT_ARCHETYPES} from '../../packages/sim/station-designs.mjs';
import {stationOrigin} from '../../packages/sim/station-bodies.mjs';
import {portYaw,portShift} from '../../packages/sim/station-envelopes.mjs';

// The orbital port of the current system, built from its station design (station models plan, batch B2). One model at a
// time, authored at scale 1 in metres with the berth face toward +Z. It stands at stationOrigin(site) (182 m behind the
// berth point) and is turned to the site's departure, the same frame packages/sim/station-envelopes.mjs uses for collision.
// It is built in slices (build-queue.js): on the way to its system, so that it stands there on arrival, else promptly after it.
// Babylon 5 (station.js) and the Kilo surface ports are not built here. Kit materials are cached per scene by
// station-kit-paint.js (one set per kit and tint, so at most the kits times the tints of the 44 ports); a rebuild disposes
// only meshes and nodes, never those shared materials.
export const portHasDesign=site=>!!site&&!site.surface&&site.kind!=='gate'&&KIT_ARCHETYPES.includes(stationDesignFor(site.id)?.archetype);

const PROMPT_MS=14; // of a frame, while the station of the present system is missing

export function createStationPorts(scene,material,{queue,build=buildPortDesign}){
  let root=null,built=null,model=null,floods=null,wanted=null;
  let next=null; // the station being built, or built and waiting for the pilot to arrive: {id, node, model}
  const failed=new Set(); // port ids that could not be built
  const keyOf=id=>'station '+id;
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
  function* construct(id){
    const node=new TransformNode('station '+id,scene);
    const inner=new TransformNode('station model '+id,scene);inner.parent=node;inner.position.z=-portShift(id);// see station-envelopes.mjs portShift
    return {node,model:yield* stepsOf(build,scene,inner,material,id)};
  }
  // Its shaders are compiled with it: else its hull would be missing for a moment when it first comes into view.
  function* compile({node},id){takeFloods(node,id);yield* compileSteps(node.getChildMeshes(false));}
  function drop(){
    if(!next)return;
    queue.cancel(keyOf(next.id));next.node?.dispose(false,false);next=null;
  }
  // A failed model leaves the sky without a port, never the whole scene.
  function start(id,want){
    if(next?.id===id){queue.want(keyOf(id),want);return next.over;}
    drop();
    const row=next={id,node:null,model:null};
    row.over=queue.add(keyOf(id),outOfSight(scene,construct(id),whole=>compile(whole,id)),{...want,done(whole){whole.node.setEnabled(false);Object.assign(row,whole);}});
    row.over.then(ok=>{if(!ok&&next===row){next=null;failed.add(id);}});
    return row.over;
  }
  // site: the system's port site (or null); visible: false in hyperspace, a fight or a site. `now`: nobody sees the frames, so build it at once.
  function sync(site,visible=true,{now=false}={}){
    wanted=portHasDesign(site)?site.id:null;
    if(!wanted){clear();return false;}
    if(built!==site.id){
      clear();
      if(failed.has(site.id))return false;
      start(site.id,{rank:0,budget:PROMPT_MS});
      if(now)queue.finish(keyOf(site.id));
      if(!next?.node)return false;
      root=next.node;model=next.model;built=site.id;next=null;light(site);
    }
    const {x,y,z}=stationOrigin(site,false);
    root.position.set(x,y,z);
    root.rotation.y=portYaw(site.departure);
    root.setEnabled(!!visible);
    return true;
  }
  return {
    sync,animate:t=>{if(root?.isEnabled()&&model){model.animate(t);floods?.frame(scene.activeCamera);}},current:()=>built,root:()=>root,
    /** Build the port of a system the pilot is on the way to (null: no longer). A promise, or false when there is nothing to build. */
    prepare(site){
      if(!portHasDesign(site)||failed.has(site.id)||built===site.id){drop();return false;}
      return next?.node&&next.id===site.id?false:start(site.id,{rank:AHEAD});
    },
    /** The port of this system is still being built. */
    pending:()=>wanted!==null&&built!==wanted&&!failed.has(wanted),
    dispose(){drop();clear();},
  };
}

import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {shipHullVisible} from './ship-hull-visibility.mjs';

const nearSq=1000**2, frameLimit=8, frameMs=4, nearMs=8;
const arrivalSq=3000**2; // from here a ship without a model is noticed
const distanceSq=(p,q)=>(p.x-q.x)**2+(p.y-q.y)**2+(p.z-q.z)**2;

// Radar, picking, shot projection and motion always have an enabled root.
// Delay only the expensive hull construction, never the contact. Pending
// entries are bounded by the visible contacts and follow the latest snapshot.
// What the pilot has selected or is being shown is built at once. The rest
// goes nearest first, a few milliseconds a frame, however close it is. A hull
// that no ship has yet is first built in slices (build-queue.js), nearest first.
export function createNpcAttachments(scene,{build,update,missing=()=>false,prepare,queue}){
  const pending=new Map(),failed=new Set(); // failed: hull types that cannot be built, so bounded; their contacts stay without a model
  let peak=0,attached=0,nearWaitMs=0;
  function place(root,t){
    root.position.set(t.x,t.y,t.z);
    root.rotation.set(-(t.pitch || 0),t.yaw || 0,0);
  }
  function attach(roots,t,anchor){
    const root=build(roots,t);
    place(root,t);
    roots.set(t.id,root);
    if(anchor){pending.delete(anchor);anchor.dispose();attached++;}
    update(roots,root,t);
  }
  function sync(roots,rows,{critical,detonated,pilot,selected,focus}){
    const live=new Set();
    for(const t of rows){
      if(!shipHullVisible(t,{critical:critical.has(t.id),detonated:detonated.has(t.id)}))continue;
      live.add(t.id);
      let root=roots.get(t.id);
      if(root && !pending.has(root)){update(roots,root,t);continue;}
      if(!pilot || selected===t.id || focus?.includes(t.id) ||
        critical.has(t.id) || t.kind==='salvage' || t.shrouded || t.crippled || /planet-killer/.test(t.hullId??'')){
        attach(roots,t,root);
        continue;
      }
      if(!root){
        root=new TransformNode(t.name,scene);
        root.metadata={pendingHull:true,hullId:t.hullId,raider:!!t.escortRaider ||
          (t.kind==='raider' && !t.missionEntity && !t.faction)};
        roots.set(t.id,root);
      }
      place(root,t);
      pending.set(root,{roots,t,anchor:root,nearSince:pending.get(root)?.nearSince});
      peak=Math.max(peak,pending.size);
    }
    for(const [id,root] of roots)if(!live.has(id)){
      pending.delete(root);
      root.dispose(false,false);
      roots.delete(id);
    }
  }
  function frame(eye,selected,focus){
    if(!pending.size)return;
    const waiting=[],start=performance.now();
    let rebindVortex=false;
    for(const entry of pending.values()){
      const {roots,t,anchor}=entry;
      entry.distance=distanceSq(anchor.position,eye);
      if(entry.distance<=nearSq)entry.nearSince??=start;
      if(t.id===selected || focus?.includes(t.id)){
        attach(roots,t,anchor);
        if(t.vortex)rebindVortex=true;
      }
      else waiting.push(entry);
    }
    waiting.sort((a,b)=>a.distance-b.distance);
    const end=performance.now()+frameMs,models=new Set();
    let copies=0;
    for(const entry of waiting){
      const {roots,t,anchor,nearSince}=entry;
      if(missing(t)){
        if(models.has(t.hullId)||failed.has(t.hullId))continue;
        models.add(t.hullId);
        prepare(t.hullId??'aurora',{rank:1+models.size*.01,budget:entry.distance<=nearSq?nearMs:frameMs}).then(built=>{if(!built)failed.add(t.hullId);});
        continue;
      }
      if(copies++>=frameLimit)break;
      attach(roots,t,anchor);
      if(nearSince!==undefined)nearWaitMs=Math.max(nearWaitMs,performance.now()-nearSince);
      if(t.vortex)rebindVortex=true;
      if(performance.now()>=end)break;
    }
    queue?.spent(performance.now()-start);
    return rebindVortex;
  }
  /** A contact close to the camera has no model yet. */
  const nearPending=eye=>[...pending.values()].some(({t})=>distanceSq(t,eye)<=arrivalSq && !failed.has(t.hullId));
  return {sync,frame,nearPending,stats:()=>({pending:pending.size,peak,attached,nearWaitMs:Math.round(nearWaitMs)}),resetStats(){peak=pending.size;attached=nearWaitMs=0;}};
}

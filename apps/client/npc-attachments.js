import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {shipHullVisible} from './ship-hull-visibility.mjs';

const nearSq=1000**2, frameLimit=8, frameMs=4;
const distanceSq=(p,q)=>(p.x-q.x)**2+(p.y-q.y)**2+(p.z-q.z)**2;

// Radar, picking, shot projection and motion always have an enabled root.
// Delay only the expensive hull construction, never the contact. Pending
// entries are bounded by the visible contacts and follow the latest snapshot.
// What the pilot has selected or is being shown is built at once. The rest
// goes nearest first, a few milliseconds a frame, however close it is.
export function createNpcAttachments(scene,{build,update}){
  const pending=new Map();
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
    const queue=[],start=performance.now();
    let rebindVortex=false;
    for(const entry of pending.values()){
      const {roots,t,anchor}=entry;
      entry.distance=distanceSq(anchor.position,eye);
      if(entry.distance<=nearSq)entry.nearSince??=start;
      if(t.id===selected || focus?.includes(t.id)){
        attach(roots,t,anchor);
        if(t.vortex)rebindVortex=true;
      }
      else queue.push(entry);
    }
    queue.sort((a,b)=>a.distance-b.distance);
    const end=performance.now()+frameMs;
    for(let i=0;i<queue.length && i<frameLimit;i++){
      const {roots,t,anchor,nearSince}=queue[i];
      attach(roots,t,anchor);
      if(nearSince!==undefined)nearWaitMs=Math.max(nearWaitMs,performance.now()-nearSince);
      if(t.vortex)rebindVortex=true;
      if(performance.now()>=end)break;
    }
    return rebindVortex;
  }
  return {sync,frame,stats:()=>({pending:pending.size,peak,attached,nearWaitMs:Math.round(nearWaitMs)}),resetStats(){peak=pending.size;attached=nearWaitMs=0;}};
}

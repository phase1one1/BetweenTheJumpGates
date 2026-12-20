import {legMilli} from './hyperspace.mjs';

// Chart and helm share one ordering. Both callers supply only their authorised exits.
// Minimise hostile drop-out points first on request. The final exit is unavoidable
// and costs the same for every path to that destination.
const compare=(a,b)=>a.exposure-b.exposure || a.milli-b.milli || a.path.length-b.path.length ||
  (a.path.join('>')<b.path.join('>')?-1:a.path.join('>')>b.path.join('>')?1:0);

export function planLanes(origin,exits,hostile,stopAt){
  const best=new Map([[origin,{path:[],milli:0,exposure:0}]]),done=new Set(),results=[];
  for(;;){
    let pick;
    for(const [id,entry] of best){
      if(done.has(id))continue;
      const order=pick?compare(entry,pick.entry):-1;
      if(order<0 || (order===0 && id<pick.id))pick={id,entry};
    }
    if(!pick)break;
    const {id,entry}=pick;
    done.add(id);
    if(id!==origin)results.push({destination:id,hops:entry.path.length,path:entry.path,lengthMilli:entry.milli});
    if(id===stopAt)break;
    for(const next of exits(id)){
      if(done.has(next))continue;
      const candidate={path:[...entry.path,next],milli:entry.milli+legMilli(id,next),
        exposure:entry.exposure+(hostile?.(next)?1:0)};
      const old=best.get(next);
      if(!old||compare(candidate,old)<0)best.set(next,candidate);
    }
  }
  return results;
}

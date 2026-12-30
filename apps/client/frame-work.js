// What the page was doing during a stall, for the watchdog (diag-watchdog.js): the browser's own list of long tasks and long frames.
// A stall with little work in it was spent waiting for the graphics card, the browser or the PC.
export const KEPT=60;

/** Observer: PerformanceObserver, or a stand-in in tests. work(from, to) takes performance.now() times. */
export function createFrameWork({Observer=globalThis.PerformanceObserver}={}){
  const tasks=[],frames=[];
  const watch=(type,list)=>{
    if(!Observer?.supportedEntryTypes?.includes(type))return false;
    try{new Observer(found=>{list.push(...found.getEntries());if(list.length>KEPT)list.splice(0,list.length-KEPT);}).observe({type});return true;}catch{return false;}
  };
  const known=watch('longtask',tasks);watch('long-animation-frame',frames);
  const inside=(entry,from,to)=>Math.max(0,Math.min(to,entry.startTime+entry.duration)-Math.max(from,entry.startTime));
  return {
    /** busyMs: time the page's thread was at work. message: the scripts that took most of it. Null where the browser cannot say. */
    work(from,to){
      if(!known)return null;
      const spent=new Map();
      for(const frame of frames)if(inside(frame,from,to))for(const script of frame.scripts??[]){
        const file=String(script.sourceURL??'').split(/[?#]/)[0].split('/').pop();
        const name=(script.sourceFunctionName||script.invoker||'?')+(file?'@'+file+':'+script.sourceCharPosition:'');
        spent.set(name,(spent.get(name)??0)+inside(script,from,to));
      }
      const top=[...spent].filter(([,ms])=>ms>=20).sort((a,b)=>b[1]-a[1]).slice(0,3);
      return {busyMs:Math.round(tasks.reduce((sum,task)=>sum+inside(task,from,to),0)),...(top.length&&{message:top.map(([name,ms])=>name+' '+Math.round(ms)+' ms').join('; ')})};
    },
  };
}

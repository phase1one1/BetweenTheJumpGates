// Diagnostic watchdog: records render-loop stalls, state-message gaps and frame errors, and batches them to the host
// (room.send('clientDiag',[...])) at most once every FLUSH_MS. Always on, no saved state, never throws into the frame.
// The host writes them to logs/diag/<save>.jsonl (apps/server/diag-log.mjs).
export const WORK_WAIT_MS=1000,FRAME_GAP_MS=250,STATE_GAP_MS=500,FLUSH_MS=5000,BATCH_MAX=20,QUEUE_MAX=60,WATCH_MS=1000,SLOW_ACTION_MS=2000;
// The host closes the connection on a message over 8 KB (maxPayload, apps/server/main.mjs), so a batch stops at MESSAGE_MAX_BYTES.
// The same error is recorded once per ERROR_QUIET_MS; the next record carries how often it came in between (`count`).
export const MESSAGE_MAX_BYTES=7*1024,ERROR_QUIET_MS=60*1000,ERRORS_KEPT=40;
// The most bytes a value can take on the wire (msgpack): 9 for a number, 5 for the head of a string, list or map.
const utf8=new TextEncoder();
export function wireBytes(value){
  if(typeof value==='string')return 5+utf8.encode(value).length;
  if(Array.isArray(value))return value.reduce((sum,item)=>sum+wireBytes(item),5);
  if(value&&typeof value==='object')return Object.entries(value).reduce((sum,[key,item])=>sum+wireBytes(key)+wireBytes(item),5);
  return 9;
}

// Growth and churn alarms. Once a minute the page samples its DOM node count, JS heap and renderer counters into a rolling 10-minute
// window; a counter that never fell across the whole window and grew past its threshold is recorded once as "growth" (start, end, panel),
// then stays quiet for 10 minutes. noteRedraw(screen) is called by every screen that rebuilds its DOM (redraw-watch.js): more than
// REDRAW_MAX rebuilds in REDRAW_WINDOW_MS records one "churn" line naming the screen, then that screen stays quiet for CHURN_QUIET_MS.
export const GROWTH_SAMPLE_MS=60*1000,GROWTH_WINDOW_SAMPLES=11,GROWTH_QUIET_MS=10*60*1000,REDRAW_WINDOW_MS=2000,REDRAW_MAX=10,CHURN_QUIET_MS=60*1000;
// counter -> [relative growth, smallest absolute growth that counts]
export const GROWTH_RULES={nodes:[.2,100],usedJSHeapSize:[.5,30e6],totalMeshes:[.15,30],materials:[.15,20],textures:[.15,20],particleSystems:[.15,10]};

export const HEARTBEAT_KEY='b5DiagHeartbeat',HEARTBEAT_MAX_AGE_MS=10*60*1000;
const sessionStore=()=>({get:()=>sessionStorage.getItem(HEARTBEAT_KEY),set:value=>sessionStorage.setItem(HEARTBEAT_KEY,value),remove:()=>sessionStorage.removeItem(HEARTBEAT_KEY)});

export function createDiagWatchdog({now=()=>performance.now(),wall=()=>Date.now(),send=()=>{},context=()=>({}),sceneProbe=()=>({}),hidden=()=>false,heap=()=>globalThis.performance?.memory?.usedJSHeapSize,
  store=sessionStore,panel=()=>'',work=null,domNodes=()=>document.getElementsByTagName('*').length}={}){
  let lastFrame=0,lastState=0,lastFlush=-Infinity,stuckFrameReported=0,stuckStateReported=0,lastActionName='';
  const queue=[],spans=new Map();// spans: frame-gap record -> [from, to], until the browser has said what ran in it (work: frame-work.js)
  // Heartbeat: a hard hang cannot report itself, so once a second the page writes {time, last action, open panel} to sessionStorage
  // (it survives a reload of the same tab). A page that starts and finds a heartbeat without the clean flag (pagehide sets it) knows
  // the previous page in this tab froze; it reports a client-hang with what the pilot was doing. Never throws.
  let hangReport=null;
  const storage=()=>{try{return store();}catch{return null;}};
  try{
    const s=storage(),raw=s?.get();
    if(raw){
      s.remove();
      const beat=JSON.parse(raw),ago=wall()-beat.t;
      if(beat&&!beat.clean&&ago>=0&&ago<=HEARTBEAT_MAX_AGE_MS)hangReport={ago,last:beat.last||'',panel:beat.panel||''};
    }
  }catch{}
  function beat(clean=false){
    try{storage()?.set(JSON.stringify({t:wall(),last:lastActionName,panel:String(panel()||''),clean}));}catch{}
  }
  const snapshot=()=>{
    let ctx={},scene={};
    try{ctx=context()||{};}catch{}
    try{scene=sceneProbe()||{};}catch{}
    let usedJSHeapSize;try{usedJSHeapSize=heap();}catch{}
    return {...ctx,...scene,usedJSHeapSize};
  };
  function record(kind,durationMs,extra={}){
    try{
      if(queue.length>=QUEUE_MAX)queue.shift();
      queue.push({time:new Date(wall()).toISOString(),kind,durationMs:Math.round(durationMs),...extra,...snapshot()});
    }catch{}
  }
  const errorsSeen=new Map();// text -> {until, count}: errors already recorded, and how often each came again
  const lines=error=>{
    const text=String(error?.stack||error?.message||error||'');
    return {message:String(error?.message||error||'').slice(0,300),stack:text.split('\n').slice(0,4).join('\n').slice(0,600)};
  };
  // Link drops: while the link is down nothing is sent (room.send would be lost); records queue in memory and go out once the link is back.
  let dropAt=0,dropped=false;
  // Slow actions: name -> {start, done(), reported}. An action the host has not answered within SLOW_ACTION_MS is recorded once as
  // ongoing and once more, with the full wait, when the answer comes. Answered quickly: nothing is recorded.
  const pendingActions=new Map();
  function settle(name,entry,t){
    pendingActions.delete(name);
    const wait=t-entry.start;
    if(wait>SLOW_ACTION_MS)record('slow-action',wait,{source:name,...(entry.reported?{ended:true}:{})});
  }
  // Growth samples: one per GROWTH_SAMPLE_MS, newest last, at most GROWTH_WINDOW_SAMPLES kept (10 minutes).
  const samples=[],quietUntil=new Map(),redrawTimes=new Map(),churnQuiet=new Map();let lastSample=-Infinity;
  function sampleGrowth(t){
    if(t-lastSample<GROWTH_SAMPLE_MS)return;
    lastSample=t;
    let scene={},nodes,heapSize;
    try{scene=sceneProbe()||{};}catch{}
    try{nodes=domNodes();}catch{}
    try{heapSize=heap();}catch{}
    samples.push({nodes,usedJSHeapSize:heapSize,...scene});
    while(samples.length>GROWTH_WINDOW_SAMPLES)samples.shift();
    if(samples.length<GROWTH_WINDOW_SAMPLES)return;
    for(const [counter,[relative,absolute]] of Object.entries(GROWTH_RULES)){
      if((quietUntil.get(counter)??-Infinity)>t)continue;
      const series=samples.map(s=>s[counter]);
      if(series.some(v=>typeof v!=='number'||!Number.isFinite(v)))continue;
      let rising=true;for(let i=1;i<series.length;i++)if(series[i]<series[i-1]){rising=false;break;}
      const start=series[0],end=series[series.length-1];
      if(!rising||end-start<absolute||end<start*(1+relative))continue;
      quietUntil.set(counter,t+GROWTH_QUIET_MS);
      let where='';try{where=String(panel()||'');}catch{}
      record('growth',GROWTH_SAMPLE_MS*(series.length-1),{source:counter,counter,start:Math.round(start),end:Math.round(end),panel:where});
    }
  }
  function flush(force=false){
    const t=now();
    if(dropped||!queue.length||(!force&&t-lastFlush<FLUSH_MS))return;
    // The browser reports long tasks a moment after they end: a fresh stall waits for that.
    if(!force)for(const [,to] of spans.values())if(t-to<WORK_WAIT_MS)return;
    for(const [entry,[from,to]] of spans)try{Object.assign(entry,work(from,to));}catch{}
    spans.clear();
    lastFlush=t;
    const batch=[];let bytes=5;
    while(queue.length&&batch.length<BATCH_MAX){
      const size=wireBytes(queue[0]);
      if(bytes+size>MESSAGE_MAX_BYTES){if(batch.length)break;queue.shift();continue;}// the rest waits for the next send; a record too big on its own is dropped
      batch.push(queue.shift());bytes+=size;
    }
    if(batch.length)try{send(batch);}catch{}
  }
  return {
    /** Call at the top of every render-loop frame. */
    frame(){
      const t=now();
      if(lastFrame&&t-lastFrame>FRAME_GAP_MS&&!hidden()){
        record('frame-gap',t-lastFrame,stuckFrameReported?{ended:true}:{});
        if(work&&queue.at(-1)?.kind==='frame-gap'){spans.set(queue.at(-1),[lastFrame,t]);if(spans.size>QUEUE_MAX)spans.delete(spans.keys().next().value);}
      }
      lastFrame=t;stuckFrameReported=0;flush();
    },
    /** Call when a state message has been applied. */
    state(){
      const t=now();
      if(lastState&&t-lastState>STATE_GAP_MS&&!hidden()&&!dropped)record('state-gap',t-lastState,stuckStateReported?{ended:true}:{});
      lastState=t;stuckStateReported=0;
      for(const [name,entry] of [...pendingActions]){let answered=false;try{answered=!!entry.done?.();}catch{}if(answered)settle(name,entry,t);}
    },
    /** The page is closing normally (pagehide): the next page in this tab must not report a hang. */
    cleanExit(){beat(true);},
    /** Send the previous page's hang record once the link is up. Called with the first snapshot. */
    reportHang(){
      if(!hangReport)return;
      const r=hangReport;hangReport=null;
      record('client-hang',r.ago,{source:r.last,panel:r.panel});flush(true);
    },
    /** The link dropped (shows "Signal lost"). Records nothing yet; sending is held until linkUp. */
    linkDown(){if(!dropped){dropped=true;dropAt=now();}},
    /** The link is back and the first snapshot arrived: record the drop with its duration, then send everything queued. */
    linkUp(){
      if(!dropped)return;
      const wait=now()-dropAt;dropped=false;
      record('link-drop',wait);
      for(const [name,entry] of [...pendingActions])pendingActions.delete(name);
      lastFrame=0;lastState=0;flush(true);
    },
    /** The pilot pressed an action the host answers with a state change. done() says whether the latest state shows the answer. */
    action(name,done){lastActionName=name;if(!pendingActions.has(name))pendingActions.set(name,{start:now(),done,reported:false});},
    /** An answer that is not a state change (a host message) arrived for this action. */
    answered(name){const entry=pendingActions.get(name);if(entry)settle(name,entry,now());},
    /** A screen rebuilt its DOM. More than REDRAW_MAX rebuilds inside REDRAW_WINDOW_MS is one "churn" record naming the screen. */
    noteRedraw(screen,detail){
      try{
        const name=String(screen||'?').slice(0,40),t=now();
        if((churnQuiet.get(name)??-Infinity)>t)return;
        let times=redrawTimes.get(name);if(!times){times=[];redrawTimes.set(name,times);}
        times.push(t);while(times.length&&t-times[0]>REDRAW_WINDOW_MS)times.shift();
        if(times.length<=REDRAW_MAX)return;
        const count=times.length;times.length=0;churnQuiet.set(name,t+CHURN_QUIET_MS);
        let where='';try{where=String(panel()||'');}catch{}
        record('churn',REDRAW_WINDOW_MS,{source:name,count,panel:where,...(detail?{message:String(detail).slice(0,300)}:{})});flush();
      }catch{}
    },
    // where: "file:line:col" from a window error event; the host keeps only message and stack, so it leads the stack text.
    error(error,source='frame',where=''){
      const l=lines(error);if(where)l.stack=(where+'\n'+l.stack).slice(0,600);
      const key=source+'\n'+l.message+'\n'+l.stack,t=now(),seen=errorsSeen.get(key);
      if(seen&&t<seen.until){seen.count++;return;}
      errorsSeen.delete(key);errorsSeen.set(key,{until:t+ERROR_QUIET_MS,count:0});
      if(errorsSeen.size>ERRORS_KEPT)errorsSeen.delete(errorsSeen.keys().next().value);
      record('error',0,{source,...l,...(seen?.count&&{count:seen.count})});flush();
    },
    /** Timer tick: a loop that never resumes still gets reported (ongoing:true), once per second of stall past the threshold. */
    watch(){
      beat();
      const t=now();
      try{sampleGrowth(t);}catch{}
      if(hidden())return;
      if(dropped)return;
      if(lastFrame&&t-lastFrame>FRAME_GAP_MS+WATCH_MS&&(!stuckFrameReported||t-lastFrame>stuckFrameReported+WATCH_MS*4)){stuckFrameReported=t-lastFrame;record('frame-gap',t-lastFrame,{ongoing:true});}
      if(lastState&&t-lastState>STATE_GAP_MS+WATCH_MS&&(!stuckStateReported||t-lastState>stuckStateReported+WATCH_MS*4)){stuckStateReported=t-lastState;record('state-gap',t-lastState,{ongoing:true});}
      if(!dropped)for(const [name,entry] of pendingActions)if(!entry.reported&&t-entry.start>SLOW_ACTION_MS){entry.reported=true;record('slow-action',t-entry.start,{source:name,ongoing:true});}
      flush();
    },
    flush:()=>flush(true),
    pending:()=>queue.length,
  };
}

/** Browser wiring: window errors, unhandled rejections, a 1 s watch timer, and a flush when the page hides. */
export function installDiagWatchdog(diag){
  try{
    addEventListener('error',event=>diag.error(event.error||event.message,'window.onerror',event.filename?String(event.filename).split('/').pop()+':'+event.lineno+':'+event.colno:''));
    addEventListener('unhandledrejection',event=>diag.error(event.reason,'unhandledrejection'));
    setInterval(()=>diag.watch(),WATCH_MS);
    document.addEventListener('visibilitychange',()=>{if(document.hidden)diag.flush();});
    addEventListener('pagehide',()=>diag.cleanExit());
  }catch{}
  return diag;
}

// Browser side of `music-preview-edge.mjs --live`: plays the score in a real (running) AudioContext with the engine's
// own timers, through a tour of cues, and measures it; then makes the compressed listen files.
//   runLive(plan)      raw capture (ScriptProcessor) for gaps, underruns and clicks at cue changes; MediaRecorder for
//                      the tour WebM/Opus; timer health (late events, pump gaps, pump cost), audio clock against wall
//                      clock, frame times with music off and on, audio nodes connected before and after dispose.
//   encodeListen(list) renders each cue offline (renderPreview) and records it in real time to WebM/Opus, in parallel.
import {createScoreEngine} from '../../apps/client/music/score-engine.js';
import {cues} from '../../apps/client/music/cues/index.mjs';

// Node accounting: every node with an outgoing connection is "connected"; disconnect() with no target clears it.
const edges=new Map();
const connect=AudioNode.prototype.connect,disconnect=AudioNode.prototype.disconnect;
AudioNode.prototype.connect=function(target,...rest){edges.set(this,(edges.get(this)??0)+1);return connect.call(this,target,...rest);};
AudioNode.prototype.disconnect=function(...args){if(!args.length)edges.delete(this);return disconnect.apply(this,args);};
const connected=exclude=>[...edges.keys()].filter(n=>!exclude.has(n)).length;

const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function upload(name,blob){const r=await fetch('/save?name='+encodeURIComponent(name),{method:'POST',body:blob});if(!r.ok)throw new Error('upload '+name+' '+r.status);}
function recorder(stream){
  const rec=new MediaRecorder(stream,{mimeType:'audio/webm;codecs=opus',audioBitsPerSecond:128000}),chunks=[];
  rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
  const done=new Promise(r=>{rec.onstop=()=>r(new Blob(chunks,{type:'audio/webm'}));});
  rec.start(1000);
  return {stop(){rec.stop();return done;}};
}
// Frame times over `ms` with a fixed 3 ms of busy work per frame (a stand-in for the game's own frame).
async function frames(ms){
  const times=[];let last=performance.now();const end=last+ms;
  await new Promise(resolve=>{const tick=now=>{times.push(now-last);last=now;const t=performance.now();while(performance.now()-t<3){}if(now<end)requestAnimationFrame(tick);else resolve();};requestAnimationFrame(tick);});
  times.sort((a,b)=>a-b);
  return {count:times.length,median:times[Math.floor(times.length/2)],p95:times[Math.floor(times.length*.95)],max:times.at(-1)};
}

globalThis.runLive=async function(plan){
  const ctx=new AudioContext();
  await ctx.resume();
  if(ctx.state!=='running')return {error:'AudioContext is '+ctx.state};
  const baseline=await frames(10000);
  const tap=ctx.createGain(),silent=ctx.createGain();silent.gain.value=0;
  const capture=[],bufferSize=4096,processor=ctx.createScriptProcessor(bufferSize,2,2);let lastPlayback,dropped=0;
  processor.onaudioprocess=e=>{
    if(lastPlayback!==undefined && Math.abs(e.playbackTime-lastPlayback-bufferSize/ctx.sampleRate)>4e-3)dropped++;
    lastPlayback=e.playbackTime;
    capture.push({at:e.playbackTime,l:new Float32Array(e.inputBuffer.getChannelData(0)),r:new Float32Array(e.inputBuffer.getChannelData(1))});
  };
  tap.connect(processor);processor.connect(silent);silent.connect(ctx.destination);
  const dest=ctx.createMediaStreamDestination();tap.connect(dest);
  const infrastructure=new Set([tap,processor,silent,dest]);
  const before=connected(infrastructure);
  const rec=recorder(dest.stream);
  const kit=plan.kit?await globalThis.musicKit():null;
  if(plan.kit && !kit)return {error:'kit requested but not loaded'};
  const engine=createScoreEngine(ctx,{output:tap,cues,kit});
  const t0=ctx.currentTime,w0=performance.now();
  const marks=[];
  const framesDuring=frames(plan.seconds*1000-2000);
  for(const step of plan.steps){
    await sleep(Math.max(0,(step.at-(performance.now()-w0)/1000)*1000));
    if(step.stinger)engine.stinger(step.stinger);else engine.play(step.cue,{intensity:step.intensity??1,align:step.align??'phrase'});
    marks.push({at:ctx.currentTime-t0,label:step.stinger??step.cue+(step.intensity>1?' i'+step.intensity:'')});
  }
  await sleep(Math.max(0,(plan.seconds-(performance.now()-w0)/1000)*1000));
  const during=await framesDuring;
  const stats=engine.stats,peakVoices=stats.peakVoices;
  const audioElapsed=ctx.currentTime-t0,wallElapsed=(performance.now()-w0)/1000;
  engine.stop(2);await sleep(3000);
  const tour=await rec.stop();
  const voicesAfterStop=engine.stats.voices;
  engine.dispose();await sleep(4000);
  const after=connected(infrastructure);
  processor.disconnect();tap.disconnect();
  await upload('listen/'+(plan.name??'tour')+'.webm',tour);

  // Raw-capture analysis: gaps (10 ms blocks 50 dB under their 400 ms neighbourhood while playing) and the largest
  // sample-to-sample jump within 20 ms of each cue change against the largest anywhere else.
  const rate=ctx.sampleRate,first=capture[0]?.at??0,n=capture.length*bufferSize,mono=new Float32Array(n);
  capture.forEach((c,i)=>{for(let k=0;k<bufferSize;k++)mono[i*bufferSize+k]=.5*(c.l[k]+c.r[k]);});
  const playEnd=Math.min(n,Math.floor((t0+plan.seconds-first)*rate)),startAt=Math.max(0,Math.floor((t0+3-first)*rate));
  const block=Math.floor(rate*.01),rms=[];
  for(let s=0;s+block<=playEnd;s+=block){let e=0;for(let k=s;k<s+block;k++)e+=mono[k]*mono[k];rms.push(10*Math.log10(e/block+1e-20));}
  let gaps=0;
  for(let i=Math.floor(startAt/block)+20;i<rms.length-20;i++){
    const around=Math.max(...rms.slice(i-20,i-2),...rms.slice(i+3,i+20));
    if(rms[i]<around-50)gaps++;
  }
  const changes=stats.changeTimes.map(t=>t-first);
  const near=k=>changes.some(c=>Math.abs(k/rate-c)<.02);
  let changeJump=0,otherJump=0;
  for(let k=startAt+1;k<playEnd;k++){const j=Math.abs(mono[k]-mono[k-1]);if(near(k))changeJump=Math.max(changeJump,j);else otherJump=Math.max(otherJump,j);}
  await ctx.close();
  return {sampleRate:rate,seconds:plan.seconds,marks,changes:changes.map(c=>Math.round((c-(t0-first))*100)/100),gaps,droppedCaptureBuffers:dropped,
    changeJump,otherJump,late:stats.late,pumps:stats.pumps,maxPumpGap:stats.maxPumpGap,meanPumpMs:stats.pumpMs/Math.max(1,stats.pumps),maxPumpMs:stats.maxPumpMs,
    clockDriftMs:(audioElapsed-wallElapsed)*1000,peakVoices,stolen:stats.stolen,voicesAfterStop,nodesBefore:before,nodesAfterDispose:after,
    framesOff:baseline,framesOn:during,tourBytes:tour.size,sampled:stats.sampled};
};

// Offline-render each cue, then record them all at once in real time (one source and recorder each).
globalThis.encodeListen=async function(list){
  const buffers=[];
  for(const spec of list){await (spec.parts?globalThis.renderAB:globalThis.renderPreview)({...spec,save:false,keepBuffer:true});buffers.push(globalThis.lastPreviewBuffer);}
  const ctx=new AudioContext();await ctx.resume();
  const jobs=list.map((spec,i)=>{
    const src=ctx.createBufferSource(),dest=ctx.createMediaStreamDestination();src.buffer=buffers[i];src.connect(dest);
    const rec=recorder(dest.stream);src.start(ctx.currentTime+.1);
    return new Promise(r=>{src.onended=async()=>{await sleep(400);const blob=await rec.stop();await upload('listen/'+spec.name+'.webm',blob);r({name:spec.name,seconds:buffers[i].duration,bytes:blob.size});};});
  });
  const out=await Promise.all(jobs);await ctx.close();
  return out;
};
globalThis.liveReady=true;

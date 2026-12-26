// The director owns mood and settlement decisions. This transport only sees committed
// changes. Keep the current bed alive while its replacement loads, even on a slow link.
import {recordedPlaylist} from './recorded-score.mjs';

export function createRecordedPlayer(context,output,{playlist=recordedPlaylist,fetchFile=globalThis.fetch,
  fallback,started,synthetic}){
  const master=context.createGain(),bed=context.createGain(),lift=context.createGain();
  lift.connect(bed);bed.connect(master);master.connect(output);
  const positions=new Map(),voices=new Set();
  let current,outgoing,accent,request,shot,timer,key,pending,error,disposed=false,changes=0;
  const now=()=>context.currentTime;

  function target(node,value,over=.08,release){
    node.gain.cancelScheduledValues(now());
    node.gain.setTargetAtTime(value,now(),over);
    if(release!==undefined)node.gain.setTargetAtTime(1,now()+release,.45);
  }
  async function load(track,signal){
    const response=await fetchFile(track.url,{signal:AbortSignal.any([signal,AbortSignal.timeout(12000)])});
    if(!response.ok)throw new Error('HTTP '+response.status);
    const bytes=await response.arrayBuffer();
    signal.throwIfAborted();
    const buffer=await context.decodeAudioData(bytes);
    signal.throwIfAborted(); // decodeAudioData itself cannot be cancelled
    return buffer;
  }
  function release(voice){
    if(!voices.delete(voice))return;
    voice.source.onended=null;
    voice.source.disconnect();voice.gain.disconnect();
    if(voice===outgoing)outgoing=undefined;
    if(voice===accent){accent=undefined;target(bed,1,.36);}
  }
  function fade(voice,seconds){
    if(!voice)return;
    const end=now()+seconds,g=voice.gain.gain;
    if(seconds){
      const value=g.value;
      g.cancelScheduledValues(now());
      g.setValueAtTime(value,now());g.linearRampToValueAtTime(0,end);
    }
    voice.source.stop(end);
    if(!seconds)release(voice);
  }
  function start(track,buffer,bus,seconds){
    const source=context.createBufferSource(),gain=context.createGain();
    const voice={source,gain,id:track.id};
    source.buffer=buffer;
    // A timer delayed by background throttling or a late fetch must not leave dead air.
    source.loop=bus===lift;
    source.connect(gain);gain.connect(bus);
    gain.gain.setValueAtTime(0,now());gain.gain.linearRampToValueAtTime(1,now()+seconds);
    voices.add(voice);
    source.onended=()=>release(voice);
    source.start();
    return voice;
  }
  function retire(seconds){
    fade(outgoing,0);
    outgoing=current;current=undefined;
    fade(outgoing,seconds);
  }
  function cancel(){
    clearTimeout(timer);
    request?.abort();request=undefined;pending=undefined;
  }
  // Recheck audio time when the tab wakes. A suspended context does not advance.
  function at(time,run){
    const left=time-now();
    if(left<=.005)run();
    else timer=setTimeout(()=>at(time,run),left*1000);
  }
  async function queue(list,index,signal,due=0,fadeIn=.8,resume=index){
    const track=list[index];
    pending=track.id;
    try{
      const buffer=current?.id===track.id?current.source.buffer:await load(track,signal);
      if(signal.aborted)return;
      at(due,()=>{
        if(signal.aborted)return;
        pending=undefined;
        // Some adjoining moods share a track. Continue it through the crossing.
        if(current?.id!==track.id){
          const next=start(track,buffer,lift,fadeIn);
          retire(fadeIn);
          current=next;changes++;
          started();
        }
        if(list.length===1 && track.loop)return;
        const after=resume===index?(index+1)%list.length:resume;
        positions.set(key,after);
        // One likely successor only, fetched near the end of the piece. Hold short
        // loops for three passes, longer ones for two. Passages advance after one.
        const passes=track.loop?(buffer.duration<10?3:2):1;
        const transition=current.transition??=now()+buffer.duration*passes-.8;
        at(transition-5,()=>queue(list,after,signal,transition));
      });
    }catch(e){
      if(signal.aborted)return;
      error=String(e?.message??e);
      pending=undefined;
      at(due,()=>{request=undefined;retire(.5);fallback(error);});
    }
  }
  // Scored cues: buffers wait here from `prepare` until the cue has started. Every part runs on the same clock, `zero` (audio time of the cue's
  // start), so a pilot who joins late, or a file that arrives late, comes in at the right place.
  const scores=new Map();let score;
  const loadScore=arrangement=>{
    let ready=scores.get(arrangement);
    if(!ready){
      ready=Promise.all(arrangement.parts.map(part=>load(part.track,new AbortController().signal)));
      ready.catch(()=>scores.delete(arrangement));scores.set(arrangement,ready);
    }
    return ready;
  };
  function endScore(seconds=.6){
    if(!score)return;
    score.cancelled=true;for(const voice of score.voices)fade(voice,seconds);score=undefined;
  }
  function playPart({from,at:begin,gain},buffer,zero){
    const source=context.createBufferSource(),node=context.createGain(),voice={source,gain:node,id:'score'},start=Math.max(now()+.02,zero+begin),offset=from+Math.max(0,start-zero-begin);
    if(offset>=buffer.duration)return undefined;
    source.buffer=buffer;source.connect(node);node.connect(master);
    const level=t=>{const i=gain.findIndex(([time])=>time>=t);if(i<0)return gain.at(-1)[1];if(!i)return gain[0][1];const [a,x]=gain[i-1],[b,y]=gain[i];return x+(y-x)*(t-a)/(b-a);};
    node.gain.setValueAtTime(level(start-zero),start);
    for(const [time,value] of gain)if(zero+time>start)node.gain.linearRampToValueAtTime(value,zero+time);
    source.start(start,offset);
    voices.add(voice);source.onended=()=>release(voice);
    return voice;
  }
  function endShot(){
    shot?.abort();shot=undefined;
    if(accent){fade(accent,.16);accent=undefined;}
    target(bed,1,.16);
  }
  return {
    play({cue,intensity,align},opening){
      if(disposed)return;
      const arrival=align==='arrival';
      target(lift,arrival?Math.SQRT2:1,.05);
      const next=cue==='critical.countdown'?cue+':'+intensity:cue;
      if(key===next && (!opening || current?.id===opening || pending===opening)){
        if(arrival)endShot();
        if(error && !request)fallback(error);
        return;
      }
      if(arrival || ['battle','critical','critical.countdown','hyperspace'].includes(cue))endShot();
      cancel();key=next;error=undefined;
      const list=playlist(cue,intensity);
      if(!list.length){retire(.5);error='No recording for '+cue;fallback(error);return;}
      request=new AbortController();
      const resume=(positions.get(key)??0)%list.length;
      const preferred=opening?list.findIndex(track=>track.id===opening):-1;
      queue(list,preferred<0?resume:preferred,request.signal,0,arrival ? .05 : align==='bar' ? .38 : .8,resume);
    },
    async stinger(id){
      if(disposed)return;
      endShot();
      const [track]=playlist(id,1);
      if(!track){synthetic(id);return;}
      shot=new AbortController();
      const signal=AbortSignal.any([shot.signal,AbortSignal.timeout(2000)]);
      const lastStart=now()+2;
      try{
        const buffer=await load(track,signal);
        if(signal.aborted || now()>lastStart)return;
        accent=start(track,buffer,master,.04);
        target(bed,.25);
        // A result may arrive on the very frame a new fight begins. Give it
        // a short acknowledgement without masking that fight's entire opening.
        if((key==='battle' || key?.startsWith('critical')) && buffer.duration>5){
          accent.gain.gain.setValueAtTime(1,now()+4);
          accent.gain.gain.linearRampToValueAtTime(0,now()+5);
          accent.source.stop(now()+5);
        }
      }catch{if(!signal.aborted && now()<=lastStart)synthetic(id);}
    },
    // One arrangement on its own clock; `failed` plays it another way when a recording cannot be had.
    prepareScore(arrangement){if(!disposed)loadScore(arrangement).catch(()=>{});},
    async score(arrangement,zero,failed){
      if(disposed)return;
      endScore();
      const own=score={voices:[],cancelled:false};
      try{
        const buffers=await loadScore(arrangement);scores.delete(arrangement);
        if(own.cancelled||disposed)return;
        own.voices=arrangement.parts.map((part,i)=>playPart(part,buffers[i],zero)).filter(Boolean);
      }catch{if(!own.cancelled&&!disposed)failed();}
    },
    endScore,
    duck(seconds,level=.5){target(master,level,.08,seconds);},
    stop(seconds=3){
      cancel();endShot();retire(seconds);
      key=error=undefined;positions.clear();
    },
    get stats(){return {track:current?.id??null,pending:pending??null,stinger:accent?.id??null,
      voices:voices.size,changes,error:error??null};},
    dispose(){
      disposed=true;cancel();shot?.abort();if(score)score.cancelled=true;scores.clear();
      for(const voice of voices)fade(voice,0);
      lift.disconnect();bed.disconnect();master.disconnect();
      current=outgoing=accent=undefined;
    },
  };
}

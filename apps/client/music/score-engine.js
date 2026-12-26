// Score engine: a look-ahead sequencer that schedules the compiled score (score.mjs) as native Web Audio voices
// (instruments.js), sample-accurately, a little ahead of the clock. It runs live (a timer pumps it) or offline (the
// preview renderer calls pump(time) itself on an OfflineAudioContext).
//
// Signal path: voice -> stem gain (intensity level, pan) -> cue gain (crossfades, cue trim) -> dry bus
//                                         \-> stem send -> cue send -> shared generated-impulse reverb -> wet bus
// dry + wet -> gentle bus compressor -> duck (hails) -> master fade -> output (the stage's music bus).
//
// Rules: cue changes land on a bar or phrase boundary except for a gate opening, which supplies its own downbeat.
// Intensity changes fade stems over one bar from the next bar line; asking for the cue already playing never
// restarts it; at most `maxVoices` voices sound at once, the
// oldest stolen with a short fade; stop() and dispose() release every node and timer.
import {compileCue} from './score.mjs';
import {createShared,playNote,seeded} from './instruments.js';
import {kitCovers,sampledReverb,sampledShelf,synthBedTrim,synthBeds} from './sample-kit.mjs';

const dbToGain=db=>10**(db/20);
const cueTrim=(cue,arrival)=>dbToGain((cue.gainDb??0)+(arrival?cue.arrival.boostDb:0));
const arrivalLead=.05;
// A system rebuild can keep the main thread busy for several seconds while
// Web Audio plays on. Quiet beds can safely queue extra, cancellable notes.
const quietReserve=4;

// Stereo impulse: decaying noise that darkens as it decays (a one-pole low-pass whose cutoff falls), 18 ms pre-delay.
export function generateImpulse(context,{seconds=3.4,decay=2.8,seed=11}={}){
  const rate=context.sampleRate,length=Math.floor(rate*seconds),buffer=context.createBuffer(2,length,rate),pre=Math.floor(rate*.018);
  for(let ch=0;ch<2;ch++){
    const data=buffer.getChannelData(ch),random=seeded(seed+ch*101);let lp=0;
    for(let i=pre;i<length;i++){
      const t=(i-pre)/rate,amp=Math.exp(-6.9*t/decay),coeff=Math.min(.93,.04+t*.34);
      lp=lp*coeff+(random()*2-1)*(1-coeff);
      // Shimmer: a little raw (bright) noise that decays faster than the body of the tail.
      data[i]=lp*amp*(1+coeff*1.5)+(random()*2-1)*.11*Math.exp(-6.9*t/(decay*.55));
    }
    const fade=Math.floor(rate*.2);for(let i=0;i<fade;i++)data[length-1-i]*=i/fade;
  }
  return buffer;
}

export function createScoreEngine(context,{output,cues,rotations,clock=()=>context.currentTime,maxVoices=48,lookahead=1,interval=.2,timers=true,stingerDuckDb=-8,release=timers,kit=null}={}){
  // release: disconnect finished instances in cleanup. Offline renders schedule ahead of a virtual clock before the
  // context renders, so they keep every node connected (release false) and let the render finish first.
  const shared=createShared(context,kit),canPan=typeof context.createStereoPanner==='function';
  const dry=context.createGain(),reverb=context.createConvolver(),wet=context.createGain(),comp=context.createDynamicsCompressor();
  const duck=context.createGain(),master=context.createGain();
  reverb.buffer=generateImpulse(context);wet.gain.value=.9;
  comp.threshold.value=-20;comp.knee.value=12;comp.ratio.value=2.5;comp.attack.value=.03;comp.release.value=.35;
  // A gentle high shelf on the bus (+4 dB above about 7 kHz) opens the top like a recorded hall.
  const shelf=context.createBiquadFilter();shelf.type='highshelf';shelf.frequency.value=7000;shelf.gain.value=4;
  dry.connect(comp);reverb.connect(wet);wet.connect(comp);comp.connect(shelf);shelf.connect(duck);duck.connect(master);master.connect(output);
  master.gain.value=0;
  // A station call can span a scheduled change of bed. Dip the looping
  // stems together, leaving their individual crossfades and bookmarks alone.
  const bedDry=context.createGain(),bedSend=context.createGain();
  bedDry.connect(dry);bedSend.connect(reverb);
  const busNodes=[dry,reverb,wet,comp,shelf,duck,master,bedDry,bedSend];

  // The master fade is tracked here (not read from the AudioParam), so offline pre-scheduling ramps from the right level.
  let ramp={t0:0,v0:0,t1:0,v1:0};
  const masterAt=t=>t>=ramp.t1?ramp.v1:t<=ramp.t0?ramp.v0:ramp.v0+(ramp.v1-ramp.v0)*(t-ramp.t0)/(ramp.t1-ramp.t0);
  function rampMaster(to,over){
    const now=clock(),from=masterAt(now),g=master.gain;
    g.cancelScheduledValues(now);g.setValueAtTime(from,now);g.linearRampToValueAtTime(to,now+Math.max(.01,over));
    ramp={t0:now,v0:from,t1:now+Math.max(.01,over),v1:to};
  }
  let voices=[],instances=[],current,pending,signature,stopped=false,disposed=false,timer;
  // One bookmark per actual piece, independent of playlist position and intensity.
  const bookmarks=new Map(),nextTrack=new Map();
  let lastCulture,exploring=false,quietRun=0;
  function clearPositions(){
    bookmarks.clear();nextTrack.clear();lastCulture=undefined;quietRun=0;
  }
  const stats={scheduled:0,sampled:0,stolen:0,peakVoices:0,changes:0,stingers:0,late:0,pumps:0,maxPumpGap:0,maxPumpMs:0,pumpMs:0,changeTimes:[]};
  let lastPump;

  function nodeFor(instance,name,spec){
    const gain=context.createGain(),send=context.createGain(),level=spec.levels[instance.intensity]??0; // trimmed below
    // Stems a recording plays (with a kit loaded) send less: the samples carry their own room.
    const sampledStem=kitCovers(shared.kit,spec.instrument);
    // With recordings in the cue, the synth beds (pad, drone, choir, glass) step back so the recordings lead.
    const trim=shared.kit && !sampledStem && synthBeds.has(spec.instrument) && Object.values(instance.cue.stems).some(st=>kitCovers(shared.kit,st.instrument))?synthBedTrim:1;
    gain.gain.value=level*trim;send.gain.value=(spec.reverb??.35)*(sampledStem?sampledReverb:1);
    let tail=gain;const nodes=[gain,send];
    // Presence on stems a recording plays: one shelf per stem bus (not per voice), measured against the score's balance.
    if(sampledStem && sampledShelf.db){const shelf=context.createBiquadFilter();shelf.type='highshelf';shelf.frequency.value=sampledShelf.hz;shelf.gain.value=sampledShelf.db;tail.connect(shelf);tail=shelf;nodes.push(shelf);}
    // High-pass every stem (default 120 Hz) except those that own the low end (bass, drone, kick-class drums: highpass 0).
    const hpHz=spec.highpass??120;
    if(hpHz>0){const hp=context.createBiquadFilter();hp.type='highpass';hp.frequency.value=hpHz;hp.Q.value=.6;tail.connect(hp);tail=hp;nodes.push(hp);}
    // Motion: one slow LFO per stem bus (not per voice) swells the stem by about +/-1.5 dB, each stem at its own rate.
    const index=Object.keys(instance.cue.stems).indexOf(name),motion=context.createGain(),lfo=context.createOscillator(),depth=context.createGain();
    lfo.frequency.value=.045+.023*((index*7)%5);depth.gain.value=spec.motion??.16;lfo.connect(depth);depth.connect(motion.gain);
    lfo.start(instance.startAt??context.currentTime);tail.connect(motion);tail=motion;nodes.push(motion,depth,lfo);
    if(canPan && spec.pan){const p=context.createStereoPanner();p.pan.value=spec.pan;tail.connect(p);tail=p;nodes.push(p);}
    tail.connect(instance.gain);tail.connect(send);send.connect(instance.send);
    return {gain,nodes,spec,trim,changes:[{at:-Infinity,level:level*trim}],fade:0};
  }
  // An explicit preview position (including zero) takes precedence over a saved phrase.
  function createInstance(cue,start,intensity,fadeIn,startBar=bookmarks.get(cue)??0,arrival=false){
    const compiled=compileCue(cue),gain=context.createGain(),send=context.createGain(),trim=cueTrim(cue,arrival);
    gain.connect(cue.loop===false?dry:bedDry);send.connect(cue.loop===false?reverb:bedSend);
    // The first strings can be nudged a few milliseconds ahead of the downbeat.
    if(arrival)gain.gain.value=send.gain.value=0;
    if(fadeIn>0){gain.gain.setValueAtTime(0,start);gain.gain.linearRampToValueAtTime(trim,start+fadeIn);send.gain.setValueAtTime(0,start);send.gain.linearRampToValueAtTime(trim,start+fadeIn);}
    else{gain.gain.setValueAtTime(trim,start);send.gain.setValueAtTime(trim,start);}
    const skip=startBar*compiled.meter,first=compiled.events.findIndex(e=>e.beat>=skip);
    const instance={startAt:Math.max(start,context.currentTime),cue,compiled,startBar,start:start-skip*compiled.secondsPerBeat,intensity,gain,send,trim,pointer:Math.max(0,first),pass:first<0?1:0,
      scheduledUntil:start,stopAt:Infinity,done:false,stems:{},arrival};
    for(const [name,spec] of Object.entries(cue.stems))instance.stems[name]=nodeFor(instance,name,spec);
    instances.push(instance);
    return instance;
  }
  const spb=instance=>instance.compiled.secondsPerBeat;
  // First bar (or phrase) line at or after `time`.
  function boundary(instance,time,unit){
    const beats=(time-instance.start)/spb(instance),unitBeats=unit==='phrase'?(instance.cue.phraseBars??4)*instance.compiled.meter:instance.compiled.meter;
    return instance.start+Math.max(0,Math.ceil(beats/unitBeats-1e-6))*unitBeats*spb(instance);
  }
  function stemActive(stem,t){
    let last=stem.changes[0],prev;
    for(const c of stem.changes){if(c.at<=t){prev=last;last=c;}}
    if(last.level>0)return true;
    return prev && prev.level>0 && t<last.at+stem.fade;
  }
  function addVoice(instance,stemName,event,t){
    // Keep earlier voices until cleanup reaches their actual end. A stinger or
    // a combat transition can still interrupt notes inside the quiet reserve.
    const sounding=voices.filter(v=>v.start<=t && v.end>t);
    if(sounding.length>=maxVoices){
      // Steal the oldest sounding voice (drums and the quietest go first when equally old), with a short fade.
      const victim=sounding.reduce((a,b)=>a.start<b.start-1e-3?a:b.start<a.start-1e-3?b:(a.vel<=b.vel?a:b));
      victim.stop(t);voices.splice(voices.indexOf(victim),1);stats.stolen++;
    }
    const stem=instance.stems[stemName];
    // Timing humanisation: the compiled per-note nudge (a few ms, deterministic), never earlier than now.
    const voice=playNote(context,shared,stem.gain,{...event,time:Math.max(clock(),t+(event.nudge??0)),dur:event.dur*spb(instance)});
    if(!voice)return;
    voice.vel=event.vel;voice.instance=instance;voice.beatTime=t;voices.push(voice);stats.scheduled++;if(voice.sampled)stats.sampled++;
    const now=voices.filter(v=>v.start<=t && v.end>t).length;if(now>stats.peakVoices)stats.peakVoices=now;
  }
  function scheduleInstance(instance,until){
    // A finished one-shot must keep its final horizon so cleanup can release it.
    if(instance.done)return;
    const {events,loopBeats}=instance.compiled,step=spb(instance);
    // Only the ordinary lookahead commits a bar or phrase. Additional audio
    // ends at the loop seam and never advances the rotation or the bookmark.
    const committed=Math.min(until,instance.stopAt);
    const reserve=timers && instance===current && !pending && instance.cue.id.startsWith('quiet.');
    const limit=reserve ? Math.max(committed,Math.min(clock()+quietReserve,instance.start+loopBeats*step,instance.stopAt)) : committed;
    while(!instance.done && events.length){
      const e=events[instance.pointer],t=instance.start+(instance.pass*loopBeats+e.beat)*step;
      if(t>=limit)break;
      const behind=clock()-t;
      if(behind>.02){
        stats.late++;
        stats.lastLate={cue:instance.cue.id,stem:e.stem,beat:e.beat,secondsBehind:behind};
      }
      else if(stemActive(instance.stems[e.stem],t))addVoice(instance,e.stem,e,t);
      if(++instance.pointer>=events.length){
        instance.pointer=0;instance.pass++;
        if(instance.cue.loop===false)instance.done=true;
      }
    }
    instance.scheduledUntil=Math.max(instance.scheduledUntil,committed);
  }
  // Fade an instance out from `at` over `fade` seconds and stop its voices when the fade ends.
  function retire(instance,at,fade,interrupt=false){
    instance.stopAt=Math.min(instance.stopAt,at);
    for(const g of [instance.gain.gain,instance.send.gain]){
      if(interrupt){
        // Start from the live level, including partway through a fade. A bed still waiting
        // for its first note stays silent, even if that note falls inside the fade.
        if(instance.startAt>at){g.cancelScheduledValues(at);g.setValueAtTime(0,at);}
        else {
          if(g.cancelAndHoldAtTime)g.cancelAndHoldAtTime(at);
          else {const level=g.value;g.cancelScheduledValues(at);g.setValueAtTime(level,at);}
          g.setTargetAtTime(0,at,fade/6);
        }
        g.setValueAtTime(0,at+fade);
      }else{
        g.cancelScheduledValues(at);g.setValueAtTime(instance.trim,at);g.linearRampToValueAtTime(0,at+fade);
      }
    }
    instance.retireEnd=at+fade;
    for(const v of voices)if(v.instance===instance){
      // Cancel future attacks before their nudged starts. Only notes already
      // sounding at the handoff should ring into the crossfade.
      if(v.beatTime>=at-1e-6)v.stop(clock());
      else if(v.end>at+fade)v.stop(at+fade);
    }
  }
  function cleanup(now){
    if(signature && now>=signature.end)signature=undefined;
    voices=voices.filter(v=>v.end>now);
    instances=instances.filter(instance=>{
      const over=instance.retireEnd!==undefined ? now>instance.retireEnd+.5
        : instance.done && !voices.some(v=>v.instance===instance) && now>instance.scheduledUntil+.5;
      if(!over || !release)return !over;
      for(const stem of Object.values(instance.stems))for(const node of stem.nodes){try{node.stop?.();}catch{}try{node.disconnect();}catch{}}
      try{instance.gain.disconnect();instance.send.disconnect();}catch{}
      if(current===instance)current=undefined;
      return false;
    });
  }
  function applyIntensity(instance,level,from){
    if(instance.intensity===level)return;
    const at=boundary(instance,Math.max(from,instance.scheduledUntil),'bar'),fade=instance.compiled.meter*spb(instance);
    instance.intensity=level;
    for(const stem of Object.values(instance.stems)){
      const target=(stem.spec.levels[level]??0)*stem.trim,g=stem.gain.gain;
      g.cancelScheduledValues(at);g.setValueAtTime(stem.changes.at(-1).level,at);g.linearRampToValueAtTime(target,at+fade);
      stem.changes.push({at,level:target});stem.fade=fade;
      if(stem.changes.length>4)stem.changes.splice(0,stem.changes.length-4);
    }
  }

  // Advance only when the switch commits. Keep the director's request separate from the actual
  // piece so that an intensity update on (say) Fleet doesn't restart the first battle cue.
  function startBed({cue,intensity,startBar,arrival},at,fade){
    const list=rotations?.[cue.id];
    let piece=cue;
    if(list){
      const next=nextTrack.get(cue)??0;
      const quiet=cue.id.startsWith('quiet.');
      // On entering another culture, hear its local theme first. Save a pending shared piece
      // for the following entry instead of skipping it.
      if(!quiet || lastCulture===cue || list[next]===cue.id){
        piece=cues[list[next]];
        nextTrack.set(cue,(next+1)%list.length);
      }
      if(quiet)lastCulture=cue;
    }
    const instance=createInstance(piece,at,intensity,fade,startBar,arrival);
    instance.request=cue;
    // Only count pieces begun at their opening, in the same stretch of routine flight.
    quietRun=exploring && cue.id.startsWith('quiet.') && !instance.startBar
      ? (current?.request===cue ? quietRun+1 : 1) : 0;
    return instance;
  }

  // Schedule everything up to now + lookahead; apply a pending cue change at its boundary.
  function pump(now=clock()){
    if(stopped||disposed)return;
    const horizon=now+lookahead,wall=globalThis.performance?.now?.()??0;
    if(lastPump!==undefined)stats.maxPumpGap=Math.max(stats.maxPumpGap,now-lastPump);
    lastPump=now;stats.pumps++;
    // A long uninterrupted flight gets the next composition at the loop seam. A director
    // transition always takes precedence. After a suspended tab, rejoin on a phrase line.
    if(!pending && current && rotations?.[current.request.id]){
      const end=current.start+current.compiled.loopBeats*spb(current);
      if(end<=horizon){
        const at=end<now?boundary(current,now,'phrase'):end;
        if(end<now)quietRun=0;
        pending={cue:current.request,intensity:current.intensity,align:'phrase',at};
        if(quietRun===2){
          // Let the last notes decay, then leave the cockpit sounds alone for about
          // ten seconds. Don't advance the playlist or queue voices until the return.
          scheduleInstance(current,end);
          retire(current,end,1);
          bookmarks.delete(current.cue);
          current=undefined;quietRun=0;
          pending.resumeAt=end+11;
        }
      }
    }
    if(pending && (pending.resumeAt??0)<=now){
      if(!current){
        current=startBed(pending,now+.05,pending.fadeIn??2.5);
        pending=undefined;stats.changes++;
      }else{
        pending.at??=boundary(current,Math.max(now,current.scheduledUntil),pending.align);
        if(pending.at<=horizon){
          scheduleInstance(current,pending.at);
          // Only a committed change interrupts the music. Resume on the first phrase line at or
          // after the actual exit bar, measured from the cue's original downbeat across loops.
          // Live combat returns on a fresh attack, never halfway through a held chord.
          // Standalone previews without a playlist still open with the original attack.
          const entries=rotations && current.cue.resumeBars;
          if((entries || current.cue.id.startsWith('quiet.')) && (!pending.arrival || current.startAt<=now)){
            const phrase=boundary(current,pending.at,'phrase');
            const bar=Math.round((phrase-current.start)/(current.compiled.meter*spb(current)))%current.cue.loopBars;
            const next=entries && bar ? entries.find(entry=>entry>=bar)??0 : bar;
            bookmarks.set(current.cue,next);
          }
          if(!pending.arrival)retire(current,pending.at,pending.align==='bar'?.5:2.5);
          current=startBed(pending,pending.at,pending.arrival?pending.fadeIn:pending.align==='bar'?.03:1.5);
          stats.changeTimes.push(pending.at);if(stats.changeTimes.length>16)stats.changeTimes.shift();
          pending=undefined;stats.changes++;
        }
      }
    }
    for(const instance of instances)if(instance.stopAt===Infinity || instance.scheduledUntil<instance.stopAt)scheduleInstance(instance,horizon);
    cleanup(now);
    const ms=(globalThis.performance?.now?.()??0)-wall;stats.pumpMs+=ms;stats.maxPumpMs=Math.max(stats.maxPumpMs,ms);
  }

  function endSignature(now){
    if(!signature)return;
    retire(signature.instance,now,.12,true);
    signature=undefined;
    for(const g of [bedDry.gain,bedSend.gain]){
      g.cancelScheduledValues(now);
      g.setTargetAtTime(1,now,.04);
    }
  }

  const api={
    pump,
    setExploration(active){
      exploring=active;
      if(!active){
        quietRun=0;
        if(pending?.resumeAt){
          pending.resumeAt=undefined;pending.fadeIn=.1;
          pump();
        }
      }
    },
    // Align 'bar' for combat, 'phrase' for calm, or 'arrival' for a shot timed to the gate.
    play(cueId,{intensity=1,align='phrase',startBar,fadeIn}={}){
      if(disposed)return false;
      const cue=cues[cueId];
      if(!cue)return false;
      const now=clock(),arrival=align==='arrival' && !!cue.arrival;
      if(signature?.instance.cue.encounter ? arrival || cue.id==='station' || cue.id==='hyperspace'
        : cue.id!=='station' && !cue.id.startsWith('quiet.'))endSignature(now);
      const continuing=current?.request===cue && (!arrival || current.arrival || current.startAt<=now);
      // Release the lift even if the following cue has to wait for a bar or phrase.
      if(current && current.arrival!==arrival && (continuing || !arrival)){
        current.arrival=arrival;current.trim=cueTrim(current.cue,arrival);
        for(const g of [current.gain.gain,current.send.gain])g.setTargetAtTime(current.trim,Math.max(now,current.startAt+.01),.1);
      }
      if(continuing){
        pending=undefined;
        applyIntensity(current,intensity,now);return true;
      }
      if(arrival){
        // A short scheduling lead instead of waiting for the next timer tick and bar.
        // Complete any startup fade before the first attack. Hail ducking stays downstream.
        stopped=false;
        if(masterAt(now)<1)rampMaster(1,arrivalLead);
        // The lookahead may already contain both sides of a crossfade. Silence both,
        // including their queued notes, without cutting off a one-shot stinger.
        const at=now+arrivalLead;
        for(const bed of instances)if(bed.request && (bed.retireEnd??Infinity)>at)retire(bed,now,arrivalLead,true);
        pending={cue,intensity,align,startBar:cue.arrival.bar,at,fadeIn:.01,arrival};
        pump(now);
        return true;
      }
      if(pending?.resumeAt){
        pending={cue,intensity,align,startBar,fadeIn:fadeIn??.03};
        pump(now);
        return true;
      }
      if(pending?.cue===cue){pending.intensity=intensity;return true;}
      pending={cue,intensity,align,startBar,fadeIn};
      // Starting from silence (first start, or after stop): the score fades in.
      if(stopped || !current){
        stopped=false;rampMaster(1,fadeIn??3);
      }
      return true;
    },
    setIntensity(level){if(current)applyIntensity(current,level,clock());},
    // One-shot over the bed, starting on the bed's next beat; the bed dips while it plays.
    stinger(id){
      const cue=cues[id];
      if(!cue || disposed || stopped)return false;
      if(cue.stationSignature && current && current.cue.id!=='station' && !current.cue.id.startsWith('quiet.'))return false;
      const now=clock(),beat=current?spb(current):0;
      endSignature(now);
      if(!current && masterAt(now)<.5)rampMaster(1,.02); // a stinger over silence
      const immediate=cue.stationSignature || cue.encounter;
      const start=current&&!immediate?current.start+Math.ceil((now+.06-current.start)/beat)*beat:now+.06;
      const instance=createInstance(cue,start,1,0),{loopBeats,secondsPerBeat}=compileCue(cue),length=loopBeats*secondsPerBeat;
      if(immediate){
        signature={instance,end:start+length};
        for(const g of [bedDry.gain,bedSend.gain]){
          g.cancelScheduledValues(now);
          g.setTargetAtTime(dbToGain(stingerDuckDb),now,.08);
          g.setTargetAtTime(1,start+length-.25,.42);
        }
        scheduleInstance(instance,now+lookahead);
      }else scheduleInstance(instance,start+length+.01);
      if(current&&!immediate){
        const g=current.gain.gain;g.setTargetAtTime(current.trim*dbToGain(stingerDuckDb),start,.15);g.setTargetAtTime(current.trim,start+length,.8);
      }
      stats.stingers++;
      return true;
    },
    // A scored cue on its own clock: `at` is the audio time of its first beat, which may already have passed. Whoever comes in late hears the
    // notes that should still be sounding. The cue plays once, over silence, and fades between its two `fade` beats.
    scored(id,at){
      const cue=cues[id];
      if(!cue||disposed)return false;
      const now=clock(),free=Math.max(now,ramp.t1),compiled=compileCue(cue),step=compiled.secondsPerBeat,start=Math.max(at,now+.02);
      if(stopped||ramp.v1<1){
        // The bed may still be fading out: open the master again only when it has gone.
        stopped=false;master.gain.setValueAtTime(1,free+.005);ramp={t0:free,v0:1,t1:free,v1:1};
      }
      const instance=createInstance(cue,start,1,0,0);instance.start=at;instance.scored=true;
      if(at<now){
        instance.pointer=compiled.events.findIndex(e=>at+e.beat*step>=now);instance.done=instance.pointer<0;
        for(const e of compiled.events){const left=at+(e.beat+e.dur)*step-now;if(at+e.beat*step<now&&left>.4)addVoice(instance,e.stem,{...e,nudge:0,dur:left/step},now+.02);}
      }
      if(cue.fade)for(const g of [instance.gain.gain,instance.send.gain]){
        const from=at+cue.fade[0]*step,to=at+cue.fade[1]*step;
        if(to>now){g.setValueAtTime(instance.trim*Math.min(1,(to-Math.max(from,now))/(to-from)),Math.max(from,start));g.linearRampToValueAtTime(0,to);}
      }
      scheduleInstance(instance,now+lookahead);
      return true;
    },
    endScored(fade=.6){for(const instance of instances)if(instance.scored&&instance.retireEnd===undefined)retire(instance,clock(),fade,true);},
    // Dip the whole score (hails, comms voice) by `db` for `seconds`.
    duck(seconds=2.6,db=-6){
      if(disposed)return;
      const now=clock(),g=duck.gain;
      g.cancelScheduledValues(now);g.setTargetAtTime(dbToGain(db),now,.08);g.setTargetAtTime(1,now+seconds,.45);
    },
    // Fade everything out and release every voice when the fade ends.
    stop(fade=2){
      if(disposed||stopped)return;
      const now=clock();stopped=true;pending=undefined;
      endSignature(now);
      clearPositions();
      rampMaster(0,fade);
      for(const instance of instances)instance.stopAt=Math.min(instance.stopAt,now);
      for(const v of voices)v.stop(now+fade);
      for(const instance of instances)instance.retireEnd=now+fade;
      current=undefined;
    },
    // Sampled layer: a kit from loadKit (sample-kit.mjs), or null for synth only. Applies to notes scheduled from now on.
    setKit(next){shared.kit=next??null;},
    get kit(){return shared.kit;},
    get cue(){return current?.cue.id;},
    get pendingCue(){return pending?.cue.id;},
    get intensity(){return current?.intensity;},
    voicesAt(t=clock()){return voices.filter(v=>v.start<=t && v.end>t).length;},
    get stats(){return {...stats,changeTimes:[...stats.changeTimes],cue:current?.cue.id??null,startBar:current?.startBar??null,intensity:current?.intensity??0,pending:pending?.cue.id??null,
      voices:voices.filter(v=>v.start<=clock() && v.end>clock()).length,queued:voices.length,instances:instances.length,stopped};},
    dispose(){
      if(disposed)return;
      disposed=true;clearInterval(timer);
      const now=clock();
      for(const v of voices)v.stop(now);
      voices=[];
      for(const instance of instances){for(const stem of Object.values(instance.stems))for(const node of stem.nodes){try{node.stop?.();}catch{}try{node.disconnect();}catch{}}try{instance.gain.disconnect();instance.send.disconnect();}catch{}}
      instances=[];current=undefined;pending=undefined;signature=undefined;
      clearPositions();
      for(const node of busNodes)try{node.disconnect();}catch{}
      shared.plucks.clear();shared.kit=null;
    },
  };
  if(timers)timer=setInterval(()=>{try{pump();}catch(error){console.warn('music pump',error);}},interval*1000);
  return api;
}

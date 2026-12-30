// A ship's own jump point stays fixed while the hull crosses it. The departing
// ship leaves traffic a second before the collapse finishes, so let the audio
// clock own each one-shot through its tail, even across a missing snapshot.
import {spatialize,worldReach,worldRefs} from './audio-mix.mjs';
import {audioWorldKey} from './audio-world-key.mjs';
import {fadesAway} from './shadow-fade.js';
import {VORTEX_HOLD_SECONDS,VORTEX_TAIL_SECONDS,vortexTiming} from '../../packages/sim/jump-fx.mjs';

const duration=VORTEX_HOLD_SECONDS+VORTEX_TAIL_SECONDS;
const maxVoices=4;

function placement(pilot,mouth){
  // Capital apertures carry further than a small ship, up to three times
  // the gate reference distance. Keep the ordinary gate falloff and pan.
  const ref=worldRefs.gate*Math.min(3,Math.max(1,mouth.radius/45));
  return spatialize(pilot,mouth,{ref,reach:worldReach.gate});
}

export function createVortexPlayback(context,stage,engine){
  const voices=new Map(),heard=new Map();
  let world,seat,disposed=false;
  function clear(){
    for(const voice of voices.values())voice.handle.stop(context.state==='running'?.03:0);
    voices.clear();heard.clear();
  }
  function update(state,pilot){
    if(disposed)return;
    const next=audioWorldKey(state);
    if(!pilot || pilot.docked || pilot.trainingRecoverySeconds || context.state!=='running'){
      clear();return;
    }
    if(world!==next || seat!==pilot.id){clear();world=next;seat=pilot.id;}
    const now=context.currentTime;
    for(const [id,voice] of voices)if(now>=voice.end)voices.delete(id);
    for(const [id,until] of heard)if(now>=until)heard.delete(id);

    const incoming=new Map();
    for(const row of state?.traffic??[]){
      const fx=row?.vortex;
      if(!fx || row.id==null || fadesAway(row) || (fx.kind!=='arrive' && fx.kind!=='depart') ||
         ![fx.x,fx.y,fx.z,fx.age,fx.radius].every(Number.isFinite) || fx.radius<=0 ||
         fx.age<0)continue;
      const {hold,tail}=vortexTiming(fx);
      if(fx.age>=hold+tail || (fx.kind==='depart' && fx.age>hold))continue;
      const id=JSON.stringify([fx.shared??row.id,fx.kind,fx.x,fx.y,fx.z]);
      // A stale packet can outlast a completed source. Keep a short bounded
      // memory while that aperture is still reported.
      if(heard.has(id)){heard.set(id,now+duration);continue;}
      if(voices.size>=maxVoices || voices.has(id))continue;
      const where=placement(pilot,fx);
      if(where.gain>.003)incoming.set(id,{id,mouth:fx,where});
    }
    const mix=[...voices.values()];
    for(const voice of mix)voice.where=placement(pilot,voice.mouth);
    const nearest=[...incoming.values()].sort((a,b)=>b.where.gain-a.where.gain);
    for(const voice of nearest){
      if(mix.length>=maxVoices)break;
      voice.buffer=engine.bufferFor('vortex.'+voice.mouth.kind);
      if(voice.buffer && voice.mouth.age<voice.buffer.duration)mix.push(voice);
    }
    // A fleet can play identical waveforms at the same instant. Bound their
    // summed amplitude to one full-level voice, preserving relative bearings.
    const divisor=Math.max(1,mix.reduce((sum,voice)=>sum+voice.where.gain,0));
    for(const voice of mix){
      const {gain,pan,cutoff}=voice.where,level={gain:gain/divisor,pan,cutoff};
      if(voice.handle){voice.handle.set(level,.05);continue;}
      const offset=voice.mouth.age+(context.currentTime-now);
      if(offset>=voice.buffer.duration)continue;
      const handle=stage.play(voice.buffer,{category:'gate',...level,offset,fadeIn:.01});
      if(!handle)continue;
      voices.set(voice.id,{handle,mouth:voice.mouth,end:now+voice.buffer.duration-voice.mouth.age});
      heard.set(voice.id,now+duration+voice.buffer.duration-voice.mouth.age);
      if(heard.size>64)heard.delete(heard.keys().next().value);
    }
  }
  return {update,dispose(){disposed=true;clear();}};
}

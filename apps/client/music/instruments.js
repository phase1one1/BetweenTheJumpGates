// Synthesised instruments for the score engine: native Web Audio nodes only (oscillators, biquads, gains, buffer
// sources), so they run in a live AudioContext and in an OfflineAudioContext alike.
// play(context, shared, out, {inst, time, dur, midi, vel}) -> voice {start, end, stop(at)}. `end` is when the voice is
// silent (release included); stop(at) fades it out fast (voice stealing, engine stop). Every node disconnects itself
// when its last source ends.
import {midiHz} from './theory.mjs';
import {kitTrim,pickSample,shortTrim} from './sample-kit.mjs';

// Seeded PRNG (mulberry32) so generated noise, impulses and plucks are the same on every run.
export function seeded(seed){
  let a=seed>>>0;
  return ()=>{a=(a+0x6D2B79F5)>>>0;let t=a;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return ((t^(t>>>14))>>>0)/4294967296;};
}

// Shared resources per context: a noise buffer, the pluck cache (capped).
export function createShared(context,kit=null){
  const rate=context.sampleRate,random=seeded(7),noise=context.createBuffer(1,rate*2,rate),data=noise.getChannelData(0);
  for(let i=0;i<data.length;i++)data[i]=random()*2-1;
  return {noise,plucks:new Map(),pluckCap:72,kit};
}

function finish(context,sources,nodes){
  let live=sources.length;
  for(const source of sources)source.onended=()=>{if(--live>0)return;for(const node of [...sources,...nodes])try{node.disconnect();}catch{}};
}
// Attack, optional decay to a sustain fraction, hold until the note's end, exponential-ish release. Returns the end time.
function envelope(param,t,dur,{a=.01,d=0,s=1,r=.2,peak=1}){
  param.setValueAtTime(0,t);
  param.linearRampToValueAtTime(peak,t+a);
  if(d>0 && s<1)param.setTargetAtTime(peak*s,t+a,d/3);
  const off=t+Math.max(dur,a+.01);
  param.setTargetAtTime(0,off,r/4);
  return off+r*1.25;
}
const osc=(context,type,hz,t,detuneCents=0)=>{const o=context.createOscillator();o.type=type;o.frequency.setValueAtTime(hz,t);if(detuneCents)o.detune.setValueAtTime(detuneCents,t);return o;};
function lowpass(context,hz,q=.7){const f=context.createBiquadFilter();f.type='lowpass';f.frequency.value=hz;f.Q.value=q;return f;}
function noiseSource(context,shared,t){const n=context.createBufferSource();n.buffer=shared.noise;n.loop=true;n.start(t,(t*7.31)%1.5);return n;}
// Air: a short burst of high-passed noise at the attack (bow hair, breath, consonant), so voices carry the top octave
// a recorded orchestra has. One noise source per note, stopped after the burst.
// With `hold` (seconds) and `sustain` (a fraction of the burst) it keeps a faint hiss for the note's length: bow hair on
// held strings, breath in the choir.
// Air layers made while a voice is being built; voiceOf2 adopts them so a stolen or stopped voice silences its air too.
let airPending=[];
function air(context,shared,out,t,level,{hz=5200,decay=.08,attack=.004,hold=0,sustain=0,release=.3}={}){
  const n=noiseSource(context,shared,t),hp=context.createBiquadFilter(),g=context.createGain();
  hp.type='highpass';hp.frequency.value=hz;hp.Q.value=.6;
  g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(level,t+attack);g.gain.setTargetAtTime(level*sustain,t+attack,decay/3);
  const off=t+Math.max(attack+decay,hold);
  if(sustain>0)g.gain.setTargetAtTime(0,off,release/4);
  n.connect(hp);hp.connect(g);g.connect(out);n.stop(sustain>0?off+release*1.3:t+attack+decay*2.5);
  finish(context,[n],[hp,g]);
  airPending.push({n,g});
}
// Delayed vibrato: an LFO into each oscillator's detune, fading in after `delay`.
function vibrato(context,oscillators,t,{rate=5.2,cents=7,delay=.35}){
  const lfo=osc(context,'sine',rate,t),depth=context.createGain();
  depth.gain.setValueAtTime(0,t);depth.gain.linearRampToValueAtTime(cents,t+delay+.4);
  lfo.connect(depth);for(const o of oscillators)depth.connect(o.detune);
  return [lfo,depth];
}

// ---- pitched ----------------------------------------------------------------------------------------------------
// String ensemble: three detuned saws, a velocity-opened low-pass and delayed vibrato. Short notes get a bowed
// spiccato attack (the battle ostinato); long ones swell.
function strings(context,shared,out,e,{low=false,solo=false}={}){
  const {time:t,dur,midi,vel}=e,hz=midiHz(midi),short=dur<.6;
  // Filters stay static (an automated biquad cutoff costs a coefficient update per sample); the amplitude envelope
  // shapes the bow. Short notes use two saws and no vibrato (CPU: the battle sixteenths).
  const detunes=solo?[0,4]:short?[-7,6]:[-9,-2,7],sources=detunes.map(c=>osc(context,'sawtooth',hz,t,c));
  const cutoff=low?(short?700+2200*vel:600+2000*vel):(short?1400+4200*vel:1500+5200*vel);
  air(context,shared,out,t,(low?.02:solo?.05:.04)*vel*(short?1.5:1),short?{decay:.05,attack:.003}:{decay:.25,attack:.05,hold:dur,sustain:.45,release:.7});
  const filter=lowpass(context,cutoff,short?1.1:.6),amp=context.createGain();
  const extra=short?[]:vibrato(context,sources,t,{cents:solo?11:6,rate:solo?5.6:5});
  for(const s of sources)s.connect(filter);filter.connect(amp);amp.connect(out);
  const peak=(solo?.15:short?.12:.09)*vel;
  const end=envelope(amp.gain,t,dur,short?{a:.012,d:.12,s:.55,r:.1,peak}:{a:e.attack??(.2+(1-vel)*.35),r:.7,peak});
  for(const s of sources)s.start(t);extra[0]?.start(t);
  return voiceOf2(context,amp,[...sources,...extra.slice(0,1)],[filter,amp,...extra.slice(1)],t,end);
}
// Brass and horn: two saws through a low-pass whose envelope gives the blat of the attack, plus a breath burst.
function brass(context,shared,out,e,{horn=false}={}){
  const {time:t,dur,midi,vel}=e,hz=midiHz(midi);
  const sources=[osc(context,'sawtooth',hz,t),osc(context,'sawtooth',hz,t,6)];
  // The blat of the attack comes from a short bright layer (a third saw through its own fixed, open filter that
  // decays fast) over the steady, darker body; no automated cutoffs.
  air(context,shared,out,t,(horn?.05:.08)*vel,{hz:4500,decay:.08,hold:dur,sustain:.18,release:.25});
  const top=horn?1200+2600*vel:1800+4600*vel,filter=lowpass(context,top*.7,horn?.5:1.1),amp=context.createGain();
  const blat=osc(context,'sawtooth',hz,t,-5),blatFilter=lowpass(context,top*1.6,.9),blatGain=context.createGain();
  blatGain.gain.setValueAtTime(0,t);blatGain.gain.linearRampToValueAtTime((horn?.05:.09)*vel,t+.02);blatGain.gain.setTargetAtTime(0,t+.03,horn?.08:.05);
  blat.connect(blatFilter);blatFilter.connect(blatGain);blatGain.connect(out);blat.start(t);blat.stop(t+.5);
  finish(context,[blat],[blatFilter,blatGain]);
  for(const s of sources)s.connect(filter);filter.connect(amp);amp.connect(out);
  const breath=noiseSource(context,shared,t),bp=context.createBiquadFilter(),bg=context.createGain();
  bp.type='bandpass';bp.frequency.value=Math.min(3000,hz*3);bp.Q.value=2;
  bg.gain.setValueAtTime(0,t);bg.gain.linearRampToValueAtTime(.05*vel,t+.015);bg.gain.setTargetAtTime(0,t+.03,.03);
  breath.connect(bp);bp.connect(bg);bg.connect(out);breath.stop(t+.3);
  const extra=dur<.5?[]:vibrato(context,sources,t,{cents:horn?4:3,rate:4.8,delay:.5});
  const peak=(horn?.13:.11)*vel;
  const end=envelope(amp.gain,t,dur,{a:horn?.07:.03,d:.3,s:.8,r:horn?.35:.2,peak});
  for(const s of sources)s.start(t);extra[0]?.start(t);
  finish(context,[breath],[bp,bg]);
  // These attack layers bypass the main amp. Cancel them with the voice
  // when a new cue takes over before a queued brass note starts.
  airPending.push({n:blat,g:blatGain},{n:breath,g:bg});
  return voiceOf2(context,amp,[...sources,...extra.slice(0,1)],[filter,amp,...extra.slice(1)],t,end);
}
// Variant of voiceOf for voices whose extra sources already have their own stop time.
function voiceOf2(context,amp,sources,nodes,start,end){
  finish(context,sources,nodes);
  for(const source of sources)try{source.stop(end+.05);}catch{}
  const airs=airPending;airPending=[];
  return {start,end,stop(at){
    const when=Math.max(at,context.currentTime);
    try{amp.gain.cancelScheduledValues(when);amp.gain.setTargetAtTime(0,when,.015);}catch{}
    for(const source of sources)try{source.stop(when+.09);}catch{}
    for(const {n,g} of airs){try{g.gain.cancelScheduledValues(when);g.gain.setTargetAtTime(0,when,.015);n.stop(when+.09);}catch{}}
    this.end=Math.min(this.end,when+.09);
  }};
}
// FM bell: a sine carrier modulated at an inharmonic ratio; the index falls as the bell rings.
function bells(context,shared,out,e){
  const {time:t,midi,vel}=e,hz=midiHz(midi);
  const carrier=osc(context,'sine',hz,t),mod=osc(context,'sine',hz*3.5,t),index=context.createGain(),amp=context.createGain();
  index.gain.setValueAtTime(hz*3.2*vel,t);index.gain.setTargetAtTime(hz*.25,t,.5);
  mod.connect(index);index.connect(carrier.frequency);carrier.connect(amp);amp.connect(out);
  amp.gain.setValueAtTime(0,t);amp.gain.linearRampToValueAtTime(.12*vel,t+.004);amp.gain.setTargetAtTime(0,t+.01,.9);
  const end=t+4.2;carrier.start(t);mod.start(t);
  return voiceOf2(context,amp,[carrier,mod],[index,amp],t,end);
}
// Karplus-Strong pluck, rendered once per pitch and cached (harp rings longer and darker than the pluck).
function pluckBuffer(context,shared,midi,harp){
  const key=midi+(harp?'h':'p'),hit=shared.plucks.get(key);
  if(hit){shared.plucks.delete(key);shared.plucks.set(key,hit);return hit;}
  const rate=context.sampleRate,seconds=harp?3:1.6,n=Math.floor(rate*seconds),period=Math.max(2,Math.round(rate/midiHz(midi)));
  const buffer=context.createBuffer(1,n,rate),data=buffer.getChannelData(0),line=new Float32Array(period),random=seeded(midi*31+(harp?1:2));
  for(let i=0;i<period;i++)line[i]=random()*2-1;
  // Smooth the excitation (softer attack), then run the averaging loop.
  for(let pass=0;pass<(harp?3:1);pass++)for(let i=1;i<period;i++)line[i]=.5*(line[i]+line[i-1]);
  const damp=harp?.4985:.496;let p=0;
  for(let i=0;i<n;i++){const next=(p+1)%period,v=line[p];data[i]=v;line[p]=damp*(v+line[next])*1.0;p=next;}
  // Short fade at the end so the tail never clicks.
  const fade=Math.floor(rate*.05);for(let i=0;i<fade;i++)data[n-1-i]*=i/fade;
  shared.plucks.set(key,buffer);
  if(shared.plucks.size>shared.pluckCap)shared.plucks.delete(shared.plucks.keys().next().value);
  return buffer;
}
function pluck(context,shared,out,e,{harp=false}={}){
  const {time:t,midi,vel}=e,source=context.createBufferSource(),amp=context.createGain(),tone=lowpass(context,harp?5000:6500);
  source.buffer=pluckBuffer(context,shared,midi,harp);
  amp.gain.value=(harp?.42:.34)*vel;source.connect(tone);tone.connect(amp);amp.connect(out);source.start(t);
  return voiceOf2(context,amp,[source],[tone,amp],t,t+source.buffer.duration);
}
// Formant choir: a saw with vibrato through three vowel formants ("ah"), slow breathy attack.
const vowelAh=[[800,1,9],[1150,.5,10],[2900,.18,12]];
function choir(context,shared,out,e){
  const {time:t,dur,midi,vel}=e,hz=midiHz(midi);
  const sources=[osc(context,'sawtooth',hz,t,-4),osc(context,'sawtooth',hz,t,5)],mix=context.createGain(),amp=context.createGain();
  for(const s of sources)s.connect(mix);mix.gain.value=.5;
  const nodes=[mix,amp];
  for(const [f,g,q] of vowelAh){
    const bp=context.createBiquadFilter(),gain=context.createGain();bp.type='bandpass';bp.frequency.value=f*(midi>66?1.08:1);bp.Q.value=q;gain.gain.value=g*2.4;
    mix.connect(bp);bp.connect(gain);gain.connect(amp);nodes.push(bp,gain);
  }
  amp.connect(out);
  const [lfo,depth]=vibrato(context,sources,t,{cents:9,rate:4.6,delay:.6});
  air(context,shared,out,t,.03*vel,{hz:4800,decay:.4,attack:.15,hold:dur,sustain:.5,release:1});
  const end=envelope(amp.gain,t,dur,{a:e.attack??.6,r:1.1,peak:.16*vel});
  for(const s of sources)s.start(t);lfo.start(t);
  return voiceOf2(context,amp,[...sources,lfo],[...nodes,depth],t,end);
}
// Pad: detuned saws plus a sub triangle, dark low-pass, slow swell.
function pad(context,shared,out,e,{drone=false}={}){
  const {time:t,dur,midi,vel}=e,hz=midiHz(midi);
  const sources=drone?[osc(context,'sawtooth',hz,t,-6),osc(context,'triangle',hz,t,5),osc(context,'sawtooth',hz*1.5,t,3)]
    :[osc(context,'sawtooth',hz,t,-11),osc(context,'sawtooth',hz,t,10),osc(context,'triangle',hz/2,t)];
  const cutoff=drone?260+180*vel:600+900*vel,filter=lowpass(context,cutoff,drone?2.5:.5),amp=context.createGain();
  // Slow filter drift (one LFO per voice) so held chords breathe.
  const lfo=osc(context,'sine',drone?.05+(midi%5)*.013:.11+(midi%7)*.01,t),sweep=context.createGain();sweep.gain.value=cutoff*(drone?.6:.25);
  lfo.connect(sweep);sweep.connect(filter.frequency);
  for(const s of sources)s.connect(filter);filter.connect(amp);amp.connect(out);
  // Held pads and drones carry a faint high hiss (the hyperspace wind for the drone).
  air(context,shared,out,t,(drone?.03:.008)*vel,{hz:drone?5500:6000,attack:drone?2:1,decay:1,hold:dur,sustain:drone?.7:.5,release:drone?3:2});
  const end=envelope(amp.gain,t,dur,{a:e.attack??(drone?3:1.4),r:drone?3:2.2,peak:(drone?.12:.085)*vel});
  for(const s of sources)s.start(t);lfo.start(t);
  return voiceOf2(context,amp,[...sources,lfo],[filter,amp,sweep],t,end);
}
// Glass harmonics: near-pure partials with a slow swell and gentle beating (the Vorlon colour).
function glass(context,shared,out,e){
  const {time:t,dur,midi,vel}=e,hz=midiHz(midi);
  const partials=[[1,1],[2.003,.22],[3.9,.08],[5.43,.05],[8.1,.025]],sources=[],gains=[],amp=context.createGain();
  for(const [ratio,g] of partials){
    const o=osc(context,'sine',hz*ratio,t),gain=context.createGain();gain.gain.value=g;o.connect(gain);gain.connect(amp);sources.push(o);gains.push(gain);
  }
  const beat=osc(context,'sine',hz+1.3,t),bg=context.createGain();bg.gain.value=.35;beat.connect(bg);bg.connect(amp);sources.push(beat);
  amp.connect(out);
  const end=envelope(amp.gain,t,dur,{a:e.attack??.45,r:1.8,peak:.07*vel});
  for(const s of sources)s.start(t);
  return voiceOf2(context,amp,sources,[...gains,bg,amp],t,end);
}

// ---- percussion -------------------------------------------------------------------------------------------------
// A pitched body (sine with a pitch drop) plus a filtered noise skin.
function drumHit(context,shared,out,t,vel,{from,to,drop,decay,body,skinHz,skinType='lowpass',skinQ=.7,skinDecay,skin}){
  const o=osc(context,'sine',from,t),og=context.createGain();
  o.frequency.exponentialRampToValueAtTime(to,t+drop);
  og.gain.setValueAtTime(0,t);og.gain.linearRampToValueAtTime(body*vel,t+.004);og.gain.setTargetAtTime(0,t+.006,decay/4);
  o.connect(og);og.connect(out);
  const n=noiseSource(context,shared,t),f=context.createBiquadFilter(),ng=context.createGain();
  f.type=skinType;f.frequency.value=skinHz;f.Q.value=skinQ;
  ng.gain.setValueAtTime(0,t);ng.gain.linearRampToValueAtTime(skin*vel,t+.002);ng.gain.setTargetAtTime(0,t+.004,skinDecay/4);
  n.connect(f);f.connect(ng);ng.connect(out);
  const end=t+Math.max(decay,skinDecay)*1.3+.02;
  o.start(t);n.stop(end+.05);
  const voice=voiceOf2(context,og,[o,n],[og,f,ng],t,end);
  const stop=voice.stop;voice.stop=function(at){try{ng.gain.cancelScheduledValues(at);ng.gain.setTargetAtTime(0,at,.01);}catch{}stop.call(this,at);};
  return voice;
}
function timpani(context,shared,out,e){
  const hz=midiHz(e.midi);
  return drumHit(context,shared,out,e.time,e.vel,{from:hz*1.03,to:hz,drop:.12,decay:1.7,body:.26,skinHz:420,skinDecay:.09,skin:.18});
}
function cymbalHit(context,shared,out,e,swell){
  const t=e.time,len=swell?Math.max(.8,e.dur):2.4,n=noiseSource(context,shared,t),hp=context.createBiquadFilter(),bp=context.createBiquadFilter(),amp=context.createGain();
  hp.type='highpass';hp.frequency.value=3800;bp.type='peaking';bp.frequency.value=7200;bp.Q.value=1.2;bp.gain.value=5;
  const peak=.11*e.vel;
  if(swell){amp.gain.setValueAtTime(.0001,t);amp.gain.exponentialRampToValueAtTime(peak,t+len);amp.gain.setTargetAtTime(0,t+len,.12);}
  else{amp.gain.setValueAtTime(0,t);amp.gain.linearRampToValueAtTime(peak,t+.004);amp.gain.setTargetAtTime(0,t+.01,len/4);}
  n.connect(hp);hp.connect(bp);bp.connect(amp);amp.connect(out);
  const end=t+len+(swell?.6:.3);n.stop(end);
  return voiceOf2(context,amp,[n],[hp,bp,amp],t,end);
}
const drums={
  taiko:(c,s,o,e)=>drumHit(c,s,o,e.time,e.vel,{from:150,to:84,drop:.18,decay:.5,body:.18,skinHz:1300,skinDecay:.07,skin:.3}),
  frame:(c,s,o,e)=>drumHit(c,s,o,e.time,e.vel,{from:150,to:104,drop:.1,decay:.32,body:.3,skinHz:2200,skinType:'bandpass',skinQ:1.2,skinDecay:.05,skin:.28}),
  tick:(c,s,o,e)=>drumHit(c,s,o,e.time,e.vel,{from:900,to:700,drop:.02,decay:.03,body:.02,skinHz:4200,skinType:'bandpass',skinQ:2.5,skinDecay:.025,skin:.22}),
  pulse:(c,s,o,e)=>drumHit(c,s,o,e.time,e.vel,{from:92,to:62,drop:.16,decay:.65,body:.24,skinHz:360,skinDecay:.22,skin:.22}),
  // Shadow chitter: a burst of tiny band-passed clicks that skitter in pitch.
  chitter(context,shared,out,e){
    const t=e.time,n=noiseSource(context,shared,t),f=context.createBiquadFilter(),amp=context.createGain();
    f.type='bandpass';f.Q.value=7;
    const random=seeded(Math.round(t*1000));
    amp.gain.setValueAtTime(0,t);
    for(let i=0;i<9;i++){
      const at=t+i*.034+random()*.01;
      f.frequency.setValueAtTime(1500+random()*1900,at);
      amp.gain.setValueAtTime(.32*e.vel*(1-i/12),at);amp.gain.setTargetAtTime(0,at+.003,.006);
    }
    n.connect(f);f.connect(amp);amp.connect(out);
    const end=t+.42;n.stop(end);
    return voiceOf2(context,amp,[n],[f,amp],t,end);
  },
  // Reversed swell: band-passed noise rising in level and brightness over the note, then cut short.
  // Soft cymbal: high-passed noise with a band-passed shimmer, struck (cymbal) or rising into the beat (cymbalSwell).
  cymbal:(c,s,o,e)=>cymbalHit(c,s,o,e,false),
  cymbalSwell:(c,s,o,e)=>cymbalHit(c,s,o,e,true),
  swell(context,shared,out,e){
    const t=e.time,len=Math.max(1,e.dur),n=noiseSource(context,shared,t),f=context.createBiquadFilter(),amp=context.createGain();
    f.type='bandpass';f.Q.value=3;f.frequency.setValueAtTime(300,t);f.frequency.exponentialRampToValueAtTime(1800,t+len);
    amp.gain.setValueAtTime(.0001,t);amp.gain.exponentialRampToValueAtTime(.2*e.vel,t+len);amp.gain.linearRampToValueAtTime(0,t+len+.08);
    n.connect(f);f.connect(amp);amp.connect(out);
    const end=t+len+.1;n.stop(end);
    return voiceOf2(context,amp,[n],[f,amp],t,end);
  },
};

const pitched={
  strings:(c,s,o,e)=>strings(c,s,o,e),
  lowStrings:(c,s,o,e)=>strings(c,s,o,e,{low:true}),
  lead:(c,s,o,e)=>strings(c,s,o,e,{solo:true}),
  brass:(c,s,o,e)=>brass(c,s,o,e),
  horn:(c,s,o,e)=>brass(c,s,o,e,{horn:true}),
  bells,
  pluck:(c,s,o,e)=>pluck(c,s,o,e),
  harp:(c,s,o,e)=>pluck(c,s,o,e,{harp:true}),
  choir,
  pad:(c,s,o,e)=>pad(c,s,o,e),
  drone:(c,s,o,e)=>pad(c,s,o,e,{drone:true}),
  glass,
  timpani,
};
export const instruments={...pitched,...drums};
// ---- sampled layer ------------------------------------------------------------------------------------------------
// A recorded note (sample-kit.mjs picks the sample) plays instead of the synthesised voice: playbackRate shifts the
// pitch, sustains loop over their crossfaded body for long notes and release on the note's end; short notes
// (spiccato, staccato) and one-shots (harp, glock, timpani, cymbal) play out their recorded decay.
const sampleRelease={violin:.55,viola:.55,cello:.6,contrabass:.6,horn:.4,trombone:.3};
function sampled(context,out,e,{sample,rate,inst}){
  const {time:t,dur,vel}=e,source=context.createBufferSource(),amp=context.createGain(),buffer=sample.buffer;
  source.buffer=buffer;source.playbackRate.value=rate;
  const peak=(kitTrim[inst]??.7)*(sample.kind==='short'?shortTrim:1)*sample.level*(.1+.9*vel**1.5)*1.2,length=buffer.duration/rate;
  let end,offset=0;
  if(sample.kind==='sustain'){
    const loops=sample.loopEnd>sample.loopStart && dur>(sample.loopEnd-.3)/rate;
    if(loops){source.loop=true;source.loopStart=sample.loopStart;source.loopEnd=sample.loopEnd;}
    const r=dur<.6?.15:sampleRelease[inst]??.4,a=e.attack!==undefined?Math.min(e.attack,.6):dur<.6?.006:.02+(1-vel)*.08;
    end=envelope(amp.gain,t,loops?dur:Math.min(dur,length-r*.5),{a,r,peak});
  }else if(sample.kind==='swell'){
    // A recorded crescendo roll: start partway in so its peak lands on the note's end, like the synth swell.
    const len=Math.max(.8,dur);offset=Math.max(0,length-len-.1);
    amp.gain.setValueAtTime(peak,t);amp.gain.setTargetAtTime(0,t+len,.12);end=t+len+.6;
  }else{
    // A stem's ring (score.mjs) cuts a long recorded decay short with a quick fade.
    amp.gain.setValueAtTime(peak,t);end=t+length;
    if(e.ring>0 && e.ring<length){end=t+e.ring;amp.gain.setTargetAtTime(0,end-.07,.02);}
  }
  source.connect(amp);amp.connect(out);source.start(t,offset);source.stop(end+.05);
  finish(context,[source],[amp]);
  return {start:t,end,sampled:true,stop(at){
    const when=Math.max(at,context.currentTime);
    try{amp.gain.cancelScheduledValues(when);amp.gain.setTargetAtTime(0,when,.015);source.stop(when+.09);}catch{}
    this.end=Math.min(this.end,when+.09);
  }};
}
export function playNote(context,shared,out,event){
  const fn=instruments[event.inst];
  if(!fn)return;
  const pick=shared.kit?pickSample(shared.kit,event.inst,event.midi,event.vel,event.dur):undefined;
  return pick?sampled(context,out,event,pick):fn(context,shared,out,event);
}

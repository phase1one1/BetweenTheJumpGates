import {primePulseHz,primeHumHz,primeHumGain} from './gate-phase-audio.mjs';
import {dbToGain,trimDb} from './audio-mix.mjs';

// Synthesized voices for the gate priming hum and the vortex collapse (no assets).
// `out` is the gate bus, so mute and the output limiter apply. Timing and pitch
// come from the pure plan in gate-phase-audio.mjs.
export function createGatePhaseVoices(context,out){
  const stats={primeStarts:0,primeStops:0,maxPrime:0,collapses:[]};
  let noise;
  const noiseBuffer=()=>{
    if(noise)return noise;
    const rate=context.sampleRate;noise=context.createBuffer(1,rate,rate);
    const data=noise.getChannelData(0);let seed=1013;
    for(let i=0;i<data.length;i++){seed=(Math.imul(1664525,seed)+1013904223)>>>0;data[i]=seed/2147483648-1;}
    return noise;
  };
  const reverbs=new Map();
  function reverb(seconds){
    const key=Math.round(seconds*100);
    if(reverbs.has(key))return reverbs.get(key);
    const rate=context.sampleRate,length=Math.ceil(rate*seconds),buffer=context.createBuffer(2,length,rate);
    for(let channel=0;channel<2;channel++){
      const data=buffer.getChannelData(channel);let seed=2111+channel*977;
      for(let i=0;i<length;i++){seed=(Math.imul(1664525,seed)+1013904223)>>>0;data[i]=(seed/2147483648-1)*Math.pow(1-i/length,2.6);}
    }
    const node=context.createConvolver();node.buffer=buffer;node.connect(out);
    reverbs.set(key,node);return node;
  }

  // Priming: a low, rising electrical hum (saw and octave, low-passed) whose gain is
  // pulsed at the visual terminal rate, with a soft crackle riding the pulses.
  let hum=null,teardown=null;
  function startHum(){
    const at=context.currentTime;
    const fundamental=context.createOscillator(),octave=context.createOscillator(),lfo=context.createOscillator();
    const lowpass=context.createBiquadFilter(),pulse=context.createGain(),depth=context.createGain(),level=context.createGain();
    const grit=context.createBufferSource(),gritFilter=context.createBiquadFilter(),gritGain=context.createGain();
    fundamental.type='sawtooth';octave.type='sine';lfo.type='sine';
    lowpass.type='lowpass';lowpass.frequency.value=380;lowpass.Q.value=.9;
    pulse.gain.value=.68;depth.gain.value=.32;lfo.connect(depth);depth.connect(pulse.gain);
    level.gain.value=.0001;
    fundamental.connect(lowpass);octave.connect(lowpass);lowpass.connect(pulse);pulse.connect(level);
    grit.buffer=noiseBuffer();grit.loop=true;gritFilter.type='bandpass';gritFilter.frequency.value=1300;gritFilter.Q.value=2.5;
    gritGain.gain.value=.12;grit.connect(gritFilter);gritFilter.connect(gritGain);gritGain.connect(pulse);
    const panner=context.createStereoPanner?.();
    if(panner){level.connect(panner);panner.connect(out);}else level.connect(out);
    for(const source of [fundamental,octave,lfo,grit])source.start(at);
    hum={fundamental,octave,lfo,lowpass,pulse,depth,level,grit,gritFilter,gritGain,...(panner?{panner}:{})};
    stats.primeStarts++;
  }
  function stopHum(){
    if(!hum)return;
    const nodes=hum;hum=null;
    for(const key of ['fundamental','octave','lfo','grit']){try{nodes[key].stop();}catch{}}
    for(const node of Object.values(nodes))node.disconnect();
    stats.primeStops++;
  }
  return {
    stats,
    // level 0..1 follows the priming ramp; volume is distance falloff; tc is the fade time constant.
    prime(level,volume,tc=.12,pan=0){
      if(context.state!=='running'){return;}
      const target=level>0&&volume>.003?primeHumGain(level)*volume*dbToGain(trimDb.gatePrime):0;
      if(target<=0){
        if(!hum)return;
        hum.level.gain.setTargetAtTime(.0001,context.currentTime,tc);
        if(!teardown)teardown=setTimeout(()=>{teardown=null;stopHum();},Math.ceil(tc*6000)+100);
        return;
      }
      if(teardown){clearTimeout(teardown);teardown=null;}
      if(!hum)startHum();
      const at=context.currentTime;
      stats.maxPrime=Math.max(stats.maxPrime,level);
      hum.fundamental.frequency.setTargetAtTime(primeHumHz(level),at,.15);
      hum.octave.frequency.setTargetAtTime(primeHumHz(level)*2.01,at,.15);
      hum.lfo.frequency.setTargetAtTime(primePulseHz(level),at,.15);
      hum.lowpass.frequency.setTargetAtTime(320+700*level,at,.2);
      hum.level.gain.setTargetAtTime(target,at,tc);
      hum.panner?.pan.setTargetAtTime(pan,at,.15);
    },
    collapse(plan,volume,pan=0){
      if(context.state!=='running' || volume<=.003)return false;
      const at=context.currentTime,hit=at+plan.impactAt,end=at+plan.total;
      const bus=context.createGain(),send=context.createGain(),nodes=[bus,send];
      bus.gain.value=volume*plan.gain*dbToGain(trimDb.gateCollapse);send.gain.value=.55;const panner=context.createStereoPanner?.();
      if(panner){panner.pan.value=pan;bus.connect(panner);panner.connect(out);nodes.push(panner);}else bus.connect(out);
      bus.connect(send);send.connect(reverb(plan.tail));
      const osc=(type,from,to,t0,span,peak,decay,filterHz)=>{
        const o=context.createOscillator(),g=context.createGain();
        o.type=type;o.frequency.setValueAtTime(from,t0);o.frequency.exponentialRampToValueAtTime(to,t0+span);
        g.gain.setValueAtTime(.0001,t0);g.gain.exponentialRampToValueAtTime(peak,t0+Math.min(.02,span/3));g.gain.exponentialRampToValueAtTime(.0001,t0+decay);
        let tail=o;
        if(filterHz){const f=context.createBiquadFilter();f.type='lowpass';f.frequency.value=filterHz;o.connect(f);tail=f;nodes.push(f);}
        tail.connect(g);g.connect(bus);nodes.push(o,g);o.start(t0);o.stop(t0+decay+.05);
      };
      // Wind-up: a rising tone and a sweeping hiss swelling towards the snap.
      const windGain=context.createGain();windGain.gain.setValueAtTime(.0001,at);
      windGain.gain.exponentialRampToValueAtTime(.2,hit-.015);windGain.gain.exponentialRampToValueAtTime(.0001,hit+.04);
      const wind=context.createBufferSource(),windFilter=context.createBiquadFilter();
      wind.buffer=noiseBuffer();wind.loop=true;windFilter.type='bandpass';windFilter.Q.value=3.2;
      windFilter.frequency.setValueAtTime(plan.filterHz*.25,at);windFilter.frequency.exponentialRampToValueAtTime(plan.filterHz,hit);
      wind.connect(windFilter);windFilter.connect(windGain);windGain.connect(bus);nodes.push(wind,windFilter,windGain);
      wind.start(at);wind.stop(hit+.06);
      osc('sawtooth',plan.windFrom,plan.windTo,at,plan.duration,.11,plan.duration+.05,plan.filterHz*.5);
      // Implosion: a deep thump, a falling electrical tone, a short noise slap, all feeding the tail.
      osc('sine',plan.thumpFrom,plan.thumpTo,hit,.4,.95,.55);
      osc('sawtooth',plan.fallFrom,plan.fallTo,hit,.6,.2,.65,plan.filterHz);
      const slap=context.createBufferSource(),slapFilter=context.createBiquadFilter(),slapGain=context.createGain();
      slap.buffer=noiseBuffer();slapFilter.type='lowpass';slapFilter.frequency.value=plan.filterHz*.6;
      slapGain.gain.setValueAtTime(.0001,hit);slapGain.gain.exponentialRampToValueAtTime(.4,hit+.006);slapGain.gain.exponentialRampToValueAtTime(.0001,hit+.12);
      slap.connect(slapFilter);slapFilter.connect(slapGain);slapGain.connect(bus);nodes.push(slap,slapFilter,slapGain);
      slap.start(hit);slap.stop(hit+.13);
      setTimeout(()=>{for(const node of nodes){try{node.disconnect();}catch{}}},Math.ceil((end-at)*1000)+300);
      stats.collapses.push({kind:plan.kind,reduced:plan.reduced,duration:plan.duration,total:plan.total,volume:Math.round(volume*1000)/1000,at:Math.round(at*1000)/1000});
      return true;
    },
    dispose(){
      if(teardown){clearTimeout(teardown);teardown=null;}
      stopHum();
      for(const node of reverbs.values())node.disconnect();
      reverbs.clear();
    },
  };
}

import {categories,busGainDb,dbToGain,panCompensation} from './audio-mix.mjs';
import {categoryVolumeGain,defaultVolumes,percentGain} from './audio-volume.mjs';
import {createAudioFocus} from './audio-focus.mjs';

// The compressor in Web Audio applies automatic makeup gain (about +1.14 dB at this threshold and ratio, measured
// by tools/validation/sound-levels-edge.mjs "limiter curve": gain 0.00 dB below the threshold). It is cancelled here so the limiter adds no gain.
export const limiterMakeupCompensationDb=-1.14;
export const limiterSettings={threshold:-2,knee:0,ratio:20,attack:.001,release:.09};

// Soft ceiling: identity below 0.89, then a tanh knee that never exceeds about 0.966 (-0.3 dBFS).
export function ceilingCurve(points=2049){
  const curve=new Float32Array(points);
  for(let i=0;i<points;i++){
    const x=-1+2*i/(points-1),a=Math.abs(x);
    const y=a<.89?a:.89+.09*Math.tanh((a-.89)/.09);
    curve[i]=Math.sign(x)*y;
  }
  return curve;
}

// Output stage shared by every sound: category buses -> focus gains -> master ->
// look-ahead limiter with its makeup cancelled -> soft ceiling -> destination. There is no other hidden gain.
export function createOutputStage(context,{limit=true,silent=false}={}){
  // Master = mute (checkbox) x automation silence x the user's Master volume. Buses = registry dB x trim x user group volume.
  let muted=false,volumes={...defaultVolumes};const trims={};
  const masterTarget=()=>muted||silent?0:percentGain(volumes.master);
  const busTarget=name=>dbToGain(busGainDb[name]+(trims[name]??0))*categoryVolumeGain(volumes,name);
  const master=context.createGain();master.gain.value=masterTarget();
  const focus=createAudioFocus(context,master),buses={},remote={};
  function connect(name,output){
    const bus=context.createGain();bus.gain.value=busTarget(name);bus.connect(output);return bus;
  }
  for(const name of categories){
    if(['weaponHeavy','weaponMedium','weaponLight','impact','explosion'].includes(name)){
      buses[name]=connect(name,focus.foreground);
      remote[name]=connect(name,focus.background);
    }else buses[name]=connect(name,['engine','ambience','gate'].includes(name)?focus.background:master);
  }
  function updateBus(name){
    const target=busTarget(name),now=context.currentTime;
    buses[name].gain.setTargetAtTime(target,now,.03);
    remote[name]?.gain.setTargetAtTime(target,now,.03);
  }
  const limiter=limit?context.createDynamicsCompressor?.():undefined;
  let tail=master;
  if(limiter){
    for(const [key,value] of Object.entries(limiterSettings))limiter[key].value=value;
    master.connect(limiter);
    const makeup=context.createGain();makeup.gain.value=dbToGain(limiterMakeupCompensationDb);
    limiter.connect(makeup);tail=makeup;
  }
  const ceiling=limit?context.createWaveShaper?.():undefined;
  if(ceiling){ceiling.curve=ceilingCurve();tail.connect(ceiling);ceiling.connect(context.destination);}
  else tail.connect(context.destination);
  const canPan=typeof context.createStereoPanner==='function';

  // Play one buffer through a per-voice chain: env gain -> low-pass (distance) -> pan -> bus.
  function play(buffer,{category='ui',gain=1,rate=1,cutoff=22000,pan=0,offset=0,duration,loop=false,fadeIn=0,release=.02,when,background=false,major=false,accent=false,contour}={}){
    if(!buffer)return;
    const bus=(background && remote[category])||buses[category]||buses.ui,at=when??context.currentTime;
    if(!accent && busTarget(category)>0){
      if(category==='alarm'||(category==='hail'&&!loop))focus.alert(at,category==='hail');
      else if(!loop && gain>.01 && (major||background))focus.combat(at,major);
    }
    const source=context.createBufferSource(),env=context.createGain();
    source.buffer=buffer;source.loop=loop;source.playbackRate.value=rate;
    const compensation=canPan?panCompensation:1;
    const nodes=[source,env];
    if(fadeIn>0){env.gain.setValueAtTime(0,at);env.gain.linearRampToValueAtTime(gain*compensation,at+fadeIn);}
    else env.gain.value=gain*compensation;
    source.connect(env);let tail=env,lowpass,panner;
    if(cutoff<20000||loop){lowpass=context.createBiquadFilter();lowpass.type='lowpass';lowpass.frequency.value=cutoff;lowpass.Q.value=.5;tail.connect(lowpass);tail=lowpass;nodes.push(lowpass);}
    if(canPan){panner=context.createStereoPanner();panner.pan.value=pan;tail.connect(panner);tail=panner;nodes.push(panner);}
    tail.connect(bus);
    let ended=false;
    source.onended=()=>{if(ended)return;ended=true;for(const node of nodes)try{node.disconnect();}catch{}};
    const length=Math.min(duration??Infinity,Math.max(0,(buffer.duration-offset)/Math.max(rate,.01)));
    if(!loop && Number.isFinite(length)){
      const fade=Math.min(release,length/2);
      const level=gain*compensation;
      if(contour){
        const [attack,valley,rebound,depth,tailGain]=contour;
        const scale=Math.min(1,(length-fade)/rebound);
        env.gain.setValueAtTime(level,at+attack*scale);
        env.gain.linearRampToValueAtTime(level*depth,at+valley*scale);
        env.gain.linearRampToValueAtTime(level*tailGain,at+rebound*scale);
      }
      env.gain.setValueAtTime(level*(contour?.[4]??1),at+length-fade);
      env.gain.linearRampToValueAtTime(0,at+length);
      source.start(at,offset,length*rate);
    }else source.start(at,offset);
    return {
      source,env,lowpass,panner,
      // Re-aim a running (looping) voice: gain is the same linear gain as play(), tc a time constant.
      set({gain:g,cutoff:c,pan:p,rate:r}={},tc=.05){
        const now=context.currentTime;
        if(loop && r!==undefined)source.playbackRate.setTargetAtTime(r,now,tc);
        if(g!==undefined)env.gain.setTargetAtTime(g*compensation,now,tc);
        if(c!==undefined && lowpass)lowpass.frequency.setTargetAtTime(Math.min(22000,c),now,tc);
        if(p!==undefined && panner)panner.pan.setTargetAtTime(p,now,tc);
      },
      stop(fade=.25){
        const now=context.currentTime;
        env.gain.cancelScheduledValues(now);env.gain.setValueAtTime(env.gain.value,now);
        env.gain.linearRampToValueAtTime(0,now+fade);
        try{source.stop(now+fade+.02);}catch{}
      },
    };
  }

  return {
    context,master,buses,limiter,ceiling,canPan,play,
    bus:name=>buses[name]??buses.ui,
    // Sound test trim for one category, in dB (on top of the registry gain and the user's volume).
    setBusGainDb(name,db){if(!buses[name])return;trims[name]=db-busGainDb[name];updateBus(name);},
    setVolumes(next){
      volumes={...defaultVolumes,...next};
      for(const name of categories)updateBus(name);
      master.gain.setTargetAtTime(masterTarget(),context.currentTime,.06);
    },
    setMuted(value){muted=!!value;master.gain.setTargetAtTime(masterTarget(),context.currentTime,.06);},
    get silent(){return silent;},
    get limiterReduction(){return limiter?.reduction??0;},
    dispose(){
      for(const bus of Object.values(buses))bus.disconnect();
      for(const bus of Object.values(remote))bus.disconnect();
      focus.dispose();
      master.disconnect();limiter?.disconnect();ceiling?.disconnect();
    },
  };
}

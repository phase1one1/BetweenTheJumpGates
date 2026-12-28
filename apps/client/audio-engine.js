import {dbToGain,eventSpec,levelWithCeiling,ownSpace,pitchedLoop,shadeShot,variation} from './audio-mix.mjs';
import {actionCueNames,renderActionCue,renderBlastWarning,renderContainerChime,renderDryFire,renderMissileLock,renderNuclearLaunch,renderScanWarning} from './action-audio.js';
import {renderGateCue} from './gate-audio.js';
import {renderVortexSound} from './vortex-sound.mjs';
import {renderShadowScream} from './shadow-scream.mjs';
import {renderThud} from './demolition-audio.mjs';
import {renderBeamHum,renderEngineRumble} from './weapon-audio.mjs';
import {renderDischarge,renderHullFailure} from './discharge-audio.mjs';
import {gateChargeSeconds,gateAlignSeconds,vortexSeconds} from '../../packages/sim/jump-timing.mjs';

// Rendered (synthesised) sources by name. Each returns {wave, rate}. A recorded replacement only has to change the
// `source` of the matching registry entry in audio-mix.mjs.
function gateCharge(vortex){
  const seconds=gateChargeSeconds-gateAlignSeconds,rate=24000;
  const wave=new Float32Array(Math.ceil(rate*seconds));
  renderGateCue(wave,rate,seconds-vortexSeconds);
  // Compress the four-second drive passage onto the shorter rail clock.
  for(let i=0;i<wave.length;i++){
    const position=i*vortex.length/wave.length,j=Math.floor(position),f=position-j;
    const rail=.12+.54*Math.min(1,Math.max(0,(i/rate-(seconds-vortexSeconds)+.2)/.2));
    wave[i]=rail*wave[i]+.83*(vortex[j]*(1-f)+(vortex[j+1]??0)*f);
  }
  return {wave,rate};
}
export const synths={
  scanWarning:()=>({wave:renderScanWarning(22050),rate:22050}),
  nuclearLaunch:()=>({wave:renderNuclearLaunch(22050),rate:22050}),
  blastWarning:()=>({wave:renderBlastWarning(32000),rate:32000}),
  missileLock:()=>({wave:renderMissileLock(22050),rate:22050}),
  dryfire:()=>({wave:renderDryFire(22050),rate:22050}),
  containerRare:()=>({wave:renderContainerChime('rare',22050),rate:22050}),
  containerUnique:()=>({wave:renderContainerChime('unique',22050),rate:22050}),
  vortexArrive:()=>({wave:renderVortexSound(24000,'arrive'),rate:24000}),
  vortexDepart:()=>({wave:renderVortexSound(24000,'depart'),rate:24000}),
  gateCharge:(wave=synths.vortexDepart().wave)=>gateCharge(wave),
  gateArrival:(wave=synths.vortexArrive().wave)=>gateCharge(wave),
  beamHumLow:()=>({wave:renderBeamHum(174),rate:22050}),
  beamHumHigh:()=>({wave:renderBeamHum(246),rate:22050}),
  engineRumble:()=>({wave:renderEngineRumble(22050),rate:22050}),
  stationThud:()=>({wave:renderThud(22050),rate:22050}),
  stationLastThud:()=>({wave:renderThud(22050,true),rate:22050}),
  shadowScream:()=>({wave:renderShadowScream(24000),rate:24000}),
  heavyFailure:()=>({wave:renderHullFailure(false),rate:24000}),
  capitalFailure:()=>({wave:renderHullFailure(true),rate:24000}),
};
function synthWave(name){
  if(synths[name])return synths[name]();
  if(actionCueNames.includes(name))return {wave:renderActionCue(name,22050),rate:22050};
}
// A sample that failed to load falls back to a synthesised cue of the same job.
const fallbacks={gate:{synth:'ignition'},metal:{synth:'metal'},shield:{synth:'shield'},dock:{synth:'cargo'},pickup:{synth:'cargo'},
  accepted:{synth:'relay'},switch:{synth:'relay'},hail:{synth:'radio'},alarm:{synth:'blastWarning'},
  // Recorded clips fall back to the older sample or synthesised voice of the same job when they fail to load.
  comms_hail_open:{file:'hail'},comms_kill_confirm:{file:'accepted'},place_docking_clamps:{file:'dock'},
  impact_shield_hit:{file:'shield'},impact_armor_hit:{file:'metal'},impact_debris:{synth:'fracture'},
  explosion_fighter:{file:'fighter'},explosion_medium:{file:'fighter'},explosion_capital:{file:'heavyBlast'}};

// The sound engine: resolves an event id through the registry (audio-mix.mjs), levels its source to the event's
// target once (cached), then plays it through the output stage with variation and the caller's spatial placement.
export function createSoundEngine(context,stage,samples,{random=Math.random}={}){
  const waves=new Map(),buffers=new Map(),last=new Map(),roundRobin=new Map();
  const stats={played:0,throttled:0,missing:0};

  function resolve(source,rrKey,varied=false){
    if(source.discharge){
      const index=varied?((roundRobin.get(rrKey)??-1)+1)%3:0;
      if(varied)roundRobin.set(rrKey,index);
      const clip=source.file?samples?.get(source.file):undefined;
      const key='discharge:'+source.discharge+'#'+index+'|'+(clip?source.file:'synth');
      if(!waves.has(key))waves.set(key,{key,wave:renderDischarge(source.discharge,index,clip),rate:24000});
      return waves.get(key);
    }
    let name,kind='file';
    if(source.file){
      const list=[].concat(source.file),index=(roundRobin.get(rrKey)??-1)+1;
      // Round-robin through variants that are loaded.
      const loaded=list.filter(file=>samples?.has(file));
      if(loaded.length){roundRobin.set(rrKey,index);name=loaded[index%loaded.length];}
      else{
        const fallback=fallbacks[list[0]];
        if(!fallback)return;
        if(fallback.file){if(!samples?.has(fallback.file))return;name=fallback.file;}
        else{name=fallback.synth;kind='synth';}
      }
    }else{name=source.synth;kind='synth';}
    const key=kind+':'+name;
    let entry=waves.get(key);
    if(!entry){
      if(kind==='synth'&&(name==='gateCharge'||name==='gateArrival')){
        const drive=resolve({synth:name==='gateCharge'?'vortexDepart':'vortexArrive'},rrKey);
        entry=synths[name](drive.wave);
      }else entry=kind==='file'?samples.get(name):synthWave(name);
      if(!entry)return;
      waves.set(key,entry);
    }
    return {...entry,key};
  }
  // Mono buffer, trimmed to `duration`, levelled so its loudest 400 ms lands on `target` (LUFS-M, dual-mono) with its
  // peak kept under `ceilingDb` (-3 dBFS by default, so two events stacked still clear 0 dBFS).
  function levelled(key,entry,target,duration=undefined,ceilingDb=-3,shadeDb=0){
    const cacheKey=key+'|'+target+'|'+(duration??'')+'|'+ceilingDb+'|'+shadeDb;
    let buffer=buffers.get(cacheKey);
    if(!buffer){
      let wave=entry.wave;
      if(duration)wave=wave.subarray(0,Math.min(wave.length,Math.round(duration*entry.rate)));
      if(shadeDb)wave=shadeShot(wave,entry.rate,shadeDb);
      wave=levelWithCeiling(wave,entry.rate,target,ceilingDb);
      buffer=context.createBuffer(1,wave.length,entry.rate);buffer.copyToChannel(wave,0);
      buffers.set(cacheKey,buffer);
    }
    return buffer;
  }
  // Public: any (key, wave) levelled to a target, for voice modules that render their own waves.
  function levelledWave(key,wave,rate,target){return levelled(key,{wave,rate},target,undefined,-3);}

  function layersOf(spec){return spec.layers??[{source:spec.source,offsetDb:0}];}
  // True when the event's first source is loaded (or has a loaded fallback), so a caller can choose between a recorded
  // clip and its synthesised voice without a throttled repeat looking like a missing sample.
  function canPlay(id){
    const spec=eventSpec(id);
    return !!spec && layersOf(spec).some((layer,index)=>
      (!spec.requiresPrimary || index===0) && (layer.source.discharge || resolve(layer.source,id+'?')));
  }

  function play(id,{space=ownSpace,gainDb=0,vary,pitch=1,own=true}={}){
    const spec=eventSpec(id);
    if(!spec || context.state!=='running'){return false;}
    const now=context.currentTime;
    // Just two cooldowns per firing event, independent of distance or number of remote ships.
    const firing=id.startsWith('fire.'),key=firing && !own?id+'#remote':id;
    if(spec.gap && now-(last.get(key)??-Infinity)<spec.gap){stats.throttled++;return false;}
    const varied=(vary??spec.vary)!==false;
    const variant=varied?variation(random):{rate:1,gainDb:0};
    // Fixed-level confirmations and ignition still rotate authored takes.
    // Reference playback explicitly requests vary:false.
    const takes=vary!==false && spec.takes;
    const takeIndex=takes && (roundRobin.get(key)??0);
    const pending=[];
    for(const [index,layer] of layersOf(spec).entries()){
      const rrKey=key+'#'+index,entry=resolve(layer.source,rrKey,varied);
      if(!entry && index===0 && spec.requiresPrimary)break;
      if(!entry)continue;
      // Three cached colours per recording. A canPlay probe never advances the audible rotation.
      const shadeDb=firing && varied && entry.key.startsWith('file:')?[0,-3,3][roundRobin.get(rrKey)%3]:0;
      const offset=layer.offsetDb??0;
      const buffer=levelled(entry.key,entry,spec.target+offset,spec.duration,-3+offset,shadeDb);
      const take=takes? takes[takeIndex][index] : undefined;
      // A lone fallback should still sound at contact.
      pending.push({buffer,delay:(pending.length?take?.delay:undefined)??layer.delay??0,take});
    }
    if(!pending.length){stats.missing++;return false;}
    // First-use levelling may take several render quanta. Schedule from one clock read after all buffers are ready.
    const start=context.currentTime;
    // Keep the main rupture in front within twice the class reference distance.
    // The separate distant rumble and shots not involving the pilot can yield.
    const blast=id.startsWith('explosion.');
    const major=(id==='explosion.heavy'||id==='explosion.capital') && space.gain>=1/3;
    const background=blast?(id==='explosion.distant'||space.gain<1/3):!own||id.endsWith('.near');
    if(takes)roundRobin.set(key,(takeIndex+1)%takes.length);
    for(const [index,{buffer,delay,take}] of pending.entries()){
      stage.play(buffer,{category:spec.category,gain:dbToGain(variant.gainDb+gainDb)*space.gain*(take?.gain??1),rate:variant.rate*pitch*(take?.rate??1),
        cutoff:space.cutoff,pan:space.pan,release:spec.duration?.06:.02,when:start+delay,contour:take?.contour,
        background,major,accent:index>0||id==='explosion.distant'||id.startsWith('hit.layer.')});
    }
    if(spec.gap)last.set(key,start);
    stats.played++;
    return true;
  }

  // A looping voice (engine, sustained beam hum). The handle's set({gain,cutoff,pan}) re-aims it; stop(fade) ends it.
  function loop(id,{gain=0,space=ownSpace,own=true}={}){
    const spec=eventSpec(id);
    if(!spec || context.state!=='running')return;
    // A layered loop (the rocket engines) runs one looping voice per layer; each layer is resampled to its pitch, then
    // levelled to target + its offset. A layer whose clip is missing is skipped.
    const handles=[];
    for(const [index,layer] of layersOf(spec).entries()){
      let entry=resolve(layer.source,id+'#'+index);
      if(!entry)continue;
      if(layer.pitch && layer.pitch!==1){
        const key=entry.key+'@'+layer.pitch;
        entry={key,rate:entry.rate,wave:waves.get(key)?.wave??pitchedLoop(entry.wave,layer.pitch)};
        if(!waves.has(key))waves.set(key,entry);
      }
      const offset=layer.offsetDb??0;
      const buffer=levelled(entry.key,entry,spec.target+offset,undefined,-3+offset);
      handles.push(stage.play(buffer,{category:spec.category,gain:gain*space.gain,cutoff:space.cutoff,pan:space.pan,loop:true,fadeIn:.04,background:!own}));
    }
    if(handles.length<=1)return handles[0];
    return {
      set(options,tc){for(const handle of handles)handle.set(options,tc);},
      stop(fade){for(const handle of handles)handle.stop(fade);},
    };
  }
  // A levelled layer for manual scheduling (gate charge) or idle preparation.
  function bufferFor(id,index=0){
    const spec=eventSpec(id),layer=spec && layersOf(spec)[index];
    const entry=layer && resolve(layer.source,id),offset=layer?.offsetDb??0;
    return entry ? levelled(entry.key,entry,spec.target+offset,spec.duration,-3+offset) : undefined;
  }
  // Rendering the longer failures at detonation can delay the first blast. Prepare
  // one per idle callback when available. A busy tab still renders them on demand.
  let warming=false,disposed=false;
  const idleHandles=[];
  function prepareRuptures(scheduler=globalThis){
    if(disposed || warming || !scheduler.requestIdleCallback)return;
    warming=true;
    for(const id of ['explosion.heavy','explosion.capital','vortex.arrive','vortex.depart','gate.charge','gate.arrival','shadow.scream']){
      const index=layersOf(eventSpec(id)).findIndex(layer=>layer.source.synth);
      if(index<0)continue;
      const handle=scheduler.requestIdleCallback(()=>{if(!disposed)bufferFor(id,index);});
      idleHandles.push(()=>scheduler.cancelIdleCallback(handle));
    }
  }
  function dispose(){
    disposed=true;
    for(const cancel of idleHandles)cancel();
    idleHandles.length=0;
    buffers.clear();waves.clear();
  }
  return {play,loop,canPlay,bufferFor,levelledWave,levelled,prepareRuptures,stats,get cached(){return buffers.size;},dispose};
}

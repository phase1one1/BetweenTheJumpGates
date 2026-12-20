// A single noise buffer feeds both the steady nozzle flow and short blast transients.
import {dbToGain,trimDb} from './audio-mix.mjs';

// `master` is the engine bus (hum and nozzle flow); `explosionOut` is where the synthesised-explosion fallback goes.
export function createReactorAudio(context,master,tone,explosionOut=master) {
  const noise=context.createBuffer(1,2*context.sampleRate,context.sampleRate);
  const samples=noise.getChannelData(0);
  let seed=31593;
  for(let i=0;i<samples.length;i++){
    seed=(Math.imul(1664525,seed)+1013904223)>>>0;
    samples[i]=seed/2147483648-1;
  }
  const flow=context.createBufferSource(), jet=context.createBiquadFilter(), valve=context.createGain();
  flow.buffer=noise;flow.loop=true;
  jet.type='bandpass';jet.Q.value=.72;
  valve.gain.value=0;
  flow.connect(jet);jet.connect(valve);valve.connect(master);flow.start();
  const core=context.createOscillator(), hum=context.createGain();
  // The hum keeps most of its energy in the 2nd and 3rd harmonics (about 120 and 180 Hz) so a small speaker reproduces it.
  core.setPeriodicWave(context.createPeriodicWave(new Float32Array(7),new Float32Array([0,.32,.85,.6,.34,.2,.1])));
  core.frequency.value=60;hum.gain.value=0;
  core.connect(hum);hum.connect(master);core.start();

  function update(active,output){
    const at=context.currentTime, load=active?Math.min(1,Math.abs(output||0)):0;
    core.frequency.setTargetAtTime(60+load*8,at,.28);
    hum.gain.setTargetAtTime(active ? (.041+load*.115)*dbToGain(trimDb.reactorIdle) : 0,at,.1);
    jet.frequency.setTargetAtTime(130+load*225,at,.11);
    valve.gain.setTargetAtTime(.26*Math.sqrt(load),at,.085);
  }
  function explosion(gain,delay,weight){
    const at=context.currentTime+delay,duration=.54+weight*.43;
    const burst=context.createBufferSource(),filter=context.createBiquadFilter(),envelope=context.createGain();
    burst.buffer=noise;filter.type='lowpass';
    filter.frequency.setValueAtTime(2900+weight*900,at);
    filter.frequency.exponentialRampToValueAtTime(150,at+duration);
    envelope.gain.setValueAtTime(.0001,at);
    envelope.gain.exponentialRampToValueAtTime(gain,at+.012);
    envelope.gain.exponentialRampToValueAtTime(.0001,at+duration);
    burst.connect(filter);filter.connect(envelope);envelope.connect(explosionOut);
    burst.onended=()=>{burst.disconnect();filter.disconnect();envelope.disconnect();};
    burst.start(at,.27*weight,duration);
    tone('triangle',126-weight*20,36,gain*.64,duration,delay);
  }
  return {update,explosion,dispose(){
    flow.stop();core.stop();
    for(const node of [flow,jet,valve,core,hum])node.disconnect();
  }};
}

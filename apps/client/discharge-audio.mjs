// Original short discharges. Existing recordings add texture to the attack.
// Render once per variant. The engine meters the complete sound before applying spatial gain.
import {fusionPulseRecipe,narnPulseRecipe,renderWeaponCue} from './weapon-audio.mjs';

const tau=2*Math.PI;
const seconds={pulse:.31,particle:.2,narn:.34,fusion:.19,shadow:.94,shadowFighter:.36,neutron:.64};
function noiseSource(seed){
  let state=seed;
  return ()=>{state=(Math.imul(1664525,state)+1013904223)>>>0;return state/2147483648-1;};
}
function fadeEnd(wave,rate){
  const count=Math.round(.014*rate);
  for(let i=0;i<count;i++)wave[wave.length-1-i]*=i/count;
  return wave;
}

// Shorten and darken the existing pulse and particle recordings. Keep the air and
// mechanical edge while clearing space for the new resonant body and the next shot.
function addTexture(out,rate,clip,speed,gain){
  if(!clip)return;
  const step=speed*clip.rate/rate;
  const texture=new Float32Array(out.length);
  let low=0,power=0;
  for(let i=0;i<out.length;i++){
    const p=i*step,j=Math.floor(p);
    if(j+1>=clip.wave.length)break;
    const v=clip.wave[j]+(p-j)*(clip.wave[j+1]-clip.wave[j]);
    low+=.7*(v-low);
    texture[i]=low*Math.min(1,i/(.002*rate))*Math.exp(-i/(rate*.23));
    power+=texture[i]**2;
  }
  // The recordings have quite different input levels. Meter the used fragment.
  const scale=Math.min(16,gain/Math.sqrt(power/out.length+.000001));
  for(let i=0;i<out.length;i++)out[i]+=scale*texture[i];
}

export function renderDischarge(name,index,clip,rate=24000){
  const out=new Float32Array(Math.ceil(rate*seconds[name]));
  const seed=[17,41,73][index],noise=noiseSource(seed),detune=[1,.974,1.021][index];
  const narn=name==='narn',fusion=name==='fusion',neutron=name==='neutron';
  const shadow=name==='shadow'||name==='shadowFighter',fast=name==='particle';
  const base=narn||fusion?renderWeaponCue(narn?narnPulseRecipe:fusionPulseRecipe,rate,seed):null;
  let phase=0,pressure=0,air=0,low=0,edge=0,grain=0,wind=0,swirl=0;
  for(let i=0;i<out.length;i++){
    const t=i/rate,u=i/out.length,attack=Math.min(1,t/.002);
    const hiss=noise();
    air+=.56*(hiss-air);low+=.11*(air-low);
    if(shadow){
      // Unstable voices slide against one another. A noisy carrier folds the
      // upper voice into rough sidebands as the lower one tears away.
      grain+=.016*(low-grain);
      const shudder=1+.055*Math.sin(tau*29*t)+.03*Math.sin(tau*47*t)+grain*.9;
      const stretch=name==='shadow'?1:1.26;
      phase+=tau*stretch*detune*(390+530*Math.exp(-8*t)+155*u)*shudder/rate;
      edge+=tau*stretch*(650+1090*u**.4+620*grain+240*low)/rate;
      pressure+=tau*(74+147*Math.exp(-16*t)+87*low)/rate;
      const scream=Math.sin(edge+.84*Math.sin(phase*.48)+.93*low)+.48*Math.sin(edge*1.39+.84*Math.sin(pressure));
      const rasp=.26*Math.sin(phase*1.92+2.9*Math.sin(pressure*2.81))+.45*scream+.19*Math.sin(phase+1.3*Math.sin(pressure));
      const swell=Math.min(1,t/.066)*(1-u)**.85*(.8+.2*Math.cos(pressure*.59));
      out[i]=swell*(rasp+.32*air+.8*low+.41*Math.sin(pressure+2*low))+
        attack*Math.exp(-12*t)*(.8*Math.sin(pressure*.64)+.5*air);
    }else if(fusion||neutron){
      // White Star: sweep a narrow band of air down through the glass partials.
      // A noisy, dissipating edge outlasts the short low pulse.
      const rise=Math.min(1,t/(.017+.004*index)),fall=Math.exp(-(3.2+.38*index)*u);
      const hz=detune*(830+(990+1770*rise)*fall+118*Math.sin(tau*21*t));
      const g=Math.tan(Math.PI*hz/rate),q=.4;
      const band=(wind+g*(hiss-swirl))/(1+g*(g+q));
      const next=swirl+g*band;
      wind=2*band-wind;swirl=2*next-swirl;
      phase+=tau*detune*(neutron?149:197)*(1+.34*fall+.037*low)/rate;
      edge+=tau*(hz*.91+310*air)/rate;
      pressure+=tau*(92+164*Math.exp(-34*t))/rate;
      const glass=Math.sin(phase*4.023)+.57*Math.sin(phase*6.013)+.36*Math.sin(phase*9.087);
      const shimmer=Math.sin(phase*4.07+.72*Math.sin(phase*.075))+.72*Math.sin(phase*8.11);
      const bloom=Math.min(1,t/.036)*Math.exp(-3.1*u);
      const overtone=Math.sin(phase*12.076+.75*Math.sin(phase*.021))+.6*Math.sin(phase*17.15);
      const breath=rise*Math.exp(-2.5*u)*(.63*band+.54*air+.07*Math.sin(edge+3*low));
      const spray=Math.min(1,t/.054)*Math.exp(-2.4*u)*(hiss-air)*(.49+.17*Math.sin(phase*.27));
      out[i]=.47*(base?.[i]??0)+attack*Math.exp(-30*t)*.62*Math.sin(pressure)+breath+
        bloom*(.15*glass+.09*shimmer+.17*Math.sin(phase*2))+spray+
        .061*overtone*Math.min(1,t/.065)*Math.exp(-2.65*u);
    }else if(narn){
      // A heavy piston with a second, uneven latch and almost no pitch sweep.
      const latch=Math.max(0,t-.038*detune),slam=Math.exp(-22*latch)*Math.min(1,latch/.002);
      const metal=Math.sin(tau*263*latch)+.5*Math.sin(tau*447*latch);
      out[i]=(base[i]??0)+slam*(1.4*low+.4*metal)+attack*Math.exp(-12*t)*.74*low;
    }else{
      // A few milliseconds of power rise, a hard split pulse and a turbulent burn.
      // The barrel resonance stays low, even on the rapid particle emitter.
      const rise=Math.min(1,t/.009),decay=Math.exp(-(fast?20:12)*t);
      const hz=fast?638+1550*Math.exp(-43*t)+76*Math.sin(tau*38*t):140+980*rise*Math.exp(-16*t);
      phase+=tau*detune*hz/rate;
      pressure+=tau*(fast?174:95)*(1+1.6*Math.exp(-40*t))/rate;
      const latch=Math.max(0,t-.021*detune);
      const doublet=.62*Math.exp(-48*t)+.54*Math.exp(-57*latch)*Math.min(1,latch/.003);
      const ring=Math.sin(phase+1.2*Math.sin(phase*.71)+.51*air)+.32*Math.sin(phase*2.73);
      const core=(fast?.36:.48)*ring+(fast?.25:.49)*Math.sin(pressure);
      out[i]=attack*(decay*core+doublet*(air+.54*low)+.55*low*Math.exp(-11*t));
    }
  }
  if(clip)addTexture(out,rate,clip,(fast?.93:.91)*detune,fast?.21:.2);
  // Short, diffuse reflections carry the tail without adding another live voice.
  if(!narn){
    for(const delay of [.0137,.0231,.0359]){
      const d=Math.round(rate*delay*detune),gain=shadow?.27:neutron?.41:.29;
      for(let i=d;i<out.length;i++)out[i]+=gain*out[i-d];
    }
  }
  for(let i=0;i<out.length;i++)out[i]=Math.tanh(1.28*out[i]);
  return fadeEnd(out,rate);
}

// A propagating hull failure. Each break excites a different set of metal modes over
// a low pressure wave. The larger ship takes longer to separate, in irregular stages.
export function renderHullFailure(capital,rate=24000){
  const out=new Float32Array(Math.ceil(rate*(capital?3.8:1.65)));
  const noise=noiseSource(capital?691:257);
  const breaks=capital?[[0,1],[.22,.68],[.63,.96],[1.4,.74],[2.27,.43]]:[[0,1],[.14,.61],[.51,.69]];
  for(const [start,strength] of breaks){
    const offset=Math.round(start*rate),base=(capital?52:78)*(1+.18*noise());
    const decay=(capital?3:5.2)*(1+.12*noise());
    let low=0,body=0,phase=0;
    for(let i=offset;i<out.length;i++){
      const t=(i-offset)/rate,n=noise();
      low+=.045*(n-low);body+=.29*(n-body);
      phase+=tau*base*(.74+.85*Math.exp(-11*t))/rate;
      const rumble=Math.sin(phase)+.64*Math.sin(phase*1.64)+2.9*low;
      const shear=Math.sin(phase*4.43)+.52*Math.sin(phase*7.21);
      const attack=Math.min(1,t/.005);
      out[i]+=attack*strength*(rumble*Math.exp(-decay*t)+
        (.45*shear+1.72*body)*Math.exp(-decay*2.6*t)+1.1*n*Math.exp(-52*t));
    }
  }
  return fadeEnd(out,rate);
}

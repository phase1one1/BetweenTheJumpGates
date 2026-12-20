// Layered, synthesised weapon voices (Release C). Every weapon class is built
// from the same four layers: a full-band CRACK, a pitched BODY, a SUB thump and
// a filtered-noise TAIL. The railgun recipe is the template; other classes use
// the same blocks with different weights. Pure and deterministic: the output is
// a Float32Array that flight-audio schedules through the master limiter.

const clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v));
const lerp=(a,b,t)=>a+(b-a)*t;

// body.f0 -> body.f1 is an exponential pitch drop (or rise); `dirt` mixes noise
// into the body; `harm` adds 2nd/3rd harmonics for a harder edge.
export function soundRecipe(cls,m){
  const none={level:0};
  const r={
    crack:{ms:2,level:.5},body:none,sub:none,tail:none,
  };
  switch(cls){
    case 'railgun':
      return {crack:{ms:3,level:1},
        body:{f0:240,f1:60,seconds:.35,level:.8,harm:.6,dirt:.15},
        sub:{f0:90,f1:45,seconds:.55,level:1},
        tail:{seconds:1.1,f0:3200,f1:280,level:.5}};
    case 'coil':
      return {crack:{ms:2.5,level:.85},
        body:{f0:200,f1:90,seconds:.22,level:.7,harm:.4,dirt:.1},
        sub:{f0:80,f1:50,seconds:.35,level:.6},
        tail:{seconds:.5,f0:4000,f1:500,level:.35}};
    case 'pulse':
      return {crack:{ms:1.5,level:.55},
        body:{f0:lerp(900,520,m),f1:lerp(240,150,m),seconds:lerp(.09,.16,m),level:.7,harm:.5,dirt:0},
        sub:m>.4?{f0:110,f1:60,seconds:.14,level:.25}:none,
        tail:{seconds:.14,f0:6000,f1:1500,level:.16}};
    case 'particle':
      return {crack:{ms:2,level:.6},
        body:{f0:lerp(620,380,m),f1:lerp(180,110,m),seconds:lerp(.1,.2,m),level:.65,harm:.3,dirt:.28},
        sub:{f0:120,f1:70,seconds:.14,level:.2+.3*m},
        tail:{seconds:.2,f0:5000,f1:900,level:.2}};
    case 'plasma':
      return {crack:{ms:2,level:.45},
        body:{f0:260,f1:90,seconds:.28,level:.7,harm:.2,dirt:.5},
        sub:{f0:100,f1:50,seconds:.3,level:.55},
        tail:{seconds:.4,f0:2500,f1:400,level:.35}};
    case 'laser':
      return {crack:{ms:1,level:.3},
        body:{f0:3200,f1:700,seconds:lerp(.16,.24,m),level:.55,harm:.15,dirt:0,vibrato:{hz:40,depth:.06}},
        sub:none,
        tail:{seconds:.22,f0:8000,f1:3000,level:.14}};
    case 'particleBeam':
      return {crack:{ms:1.5,level:.4},
        body:{f0:1400,f1:2600,seconds:.2,level:.5,harm:.25,dirt:.2},
        sub:{f0:100,f1:60,seconds:.2,level:.3},
        tail:{seconds:.28,f0:6000,f1:1200,level:.18}};
    case 'capitalBeam':
      return {crack:{ms:3,level:.7},
        body:{f0:1800,f1:300,seconds:.6,level:.55,harm:.3,dirt:.2,vibrato:{hz:30,depth:.05}},
        sub:{f0:70,f1:38,seconds:.8,level:.9},
        tail:{seconds:1,f0:4000,f1:350,level:.4}};
    case 'missile':
      return {crack:{ms:1,level:.2},
        body:{f0:150,f1:90,seconds:.3,level:.4,harm:.5,dirt:.6},
        sub:{f0:110,f1:60,seconds:.3,level:.6},
        tail:{seconds:.65,f0:300,f1:3500,level:.45}};
    case 'minigun':
      return {crack:{ms:.8,level:.6},
        body:{f0:1800,f1:900,seconds:.035,level:.35,harm:.2,dirt:.3},
        sub:none,tail:{seconds:.05,f0:7000,f1:3000,level:.1}};
    default:
      return r;
  }
}

// Impact voices: what you hear when a round arrives. Keyed by sim damage type.
export function impactRecipe(damageType,m){
  switch(damageType){
    case 'impact':
    case 'penetrator':
      return {crack:{ms:2.5,level:.9},body:{f0:160,f1:70,seconds:.2,level:.6,harm:.3,dirt:.55},
        sub:{f0:75,f1:42,seconds:lerp(.2,.45,m),level:lerp(.4,1,m)},tail:{seconds:lerp(.3,.8,m),f0:3500,f1:300,level:.4}};
    case 'blast':
    case 'nuclear':
      return {crack:{ms:2,level:.6},body:{f0:140,f1:55,seconds:.35,level:.7,harm:.2,dirt:.6},
        sub:{f0:80,f1:36,seconds:lerp(.3,.7,m),level:lerp(.5,1,m)},tail:{seconds:lerp(.4,1,m),f0:2200,f1:250,level:.45}};
    case 'thermal':
      return {crack:{ms:1,level:.4},body:{f0:2400,f1:600,seconds:.12,level:.3,harm:0,dirt:.6},
        sub:{level:0},tail:{seconds:.25,f0:7000,f1:2000,level:.3}};
    default:
      return {crack:{ms:1.5,level:.6},body:{f0:300,f1:120,seconds:.12,level:.5,harm:.3,dirt:.5},
        sub:{f0:90,f1:55,seconds:.16,level:.3},tail:{seconds:.2,f0:4000,f1:600,level:.25}};
  }
}

// Owner decision 2026-11-27. Narn heavy pulse: a deep thump with a short, nearly flat body (no chirp or sweep) and a
// low sub, so the gun sounds heavy and mechanical rather than like a zap.
export const narnPulseRecipe={crack:{ms:2.5,level:.35},
  body:{f0:150,f1:105,seconds:.16,level:.85,harm:.55,dirt:.1},
  sub:{f0:90,f1:52,seconds:.24,level:1},
  tail:{seconds:.22,f0:1400,f1:260,level:.3}};
// White Star fusion emitter: one short pulse per volley, deeper than the old zap, with a barely moving pitch.
export const fusionPulseRecipe={crack:{ms:1.5,level:.25},
  body:{f0:175,f1:130,seconds:.09,level:.8,harm:.3,dirt:0},
  sub:{f0:80,f1:62,seconds:.11,level:.7},
  tail:{seconds:.07,f0:1200,f1:450,level:.1}};

// A seamless low rumble for rocket engines: a few sub-100 Hz partials with a slow swell (every frequency completes
// whole cycles in the loop) over a low-passed noise bed that is filtered round the loop twice, so the seam is clean.
export function renderEngineRumble(rate=22050,seconds=4){
  const length=Math.round(rate*seconds),out=new Float32Array(length),two=2*Math.PI;
  let state=4099;const noise=()=>{state=(Math.imul(1664525,state)+1013904223)>>>0;return state/2147483648-1;};
  const bed=new Float32Array(length);for(let i=0;i<length;i++)bed[i]=noise();
  let low=0;const a=1-Math.exp(-two*160/rate);
  for(let pass=0;pass<2;pass++)for(let i=0;i<length;i++){low+=a*(bed[i]-low);if(pass)out[i]=low;}
  let peak=0;for(const v of out)peak=Math.max(peak,Math.abs(v));
  const partials=[[38,.9],[47.5,.6],[56,.5],[76,.3],[95,.18]];
  for(let i=0;i<length;i++){
    const t=i/rate;let v=.9*out[i]/(peak||1);
    for(const [hz,amp] of partials)v+=amp*Math.sin(two*hz*t+hz);
    out[i]=v*(1+.18*Math.sin(two*.5*t)+.1*Math.sin(two*1.25*t+1));
  }
  return out;
}

export function recipeSeconds(recipe){
  return Math.max(recipe.crack.ms/1000,recipe.body.seconds??0,recipe.sub.seconds??0,recipe.tail.seconds??0)+.03;
}

// Render a recipe to mono PCM. The peak is normalised to .9 so a caller's gain
// is the loudness; the master compressor handles the sum of many shots.
export function renderWeaponCue(recipe,rate=22050,seed=17){
  const length=Math.ceil(rate*recipeSeconds(recipe)),out=new Float32Array(length);
  let state=seed>>>0||1;
  const noise=()=>{state=(Math.imul(1664525,state)+1013904223)>>>0;return state/2147483648-1;};
  const two=2*Math.PI;
  const {crack,body,sub,tail}=recipe;
  let bodyPhase=0,subPhase=0,low=0;
  for(let i=0;i<length;i++){
    const t=i/rate;
    let v=0;
    if(crack.level>0){
      const tau=crack.ms/1000/2.5;
      v+=crack.level*noise()*Math.exp(-t/tau);
    }
    if(body.level>0 && t<body.seconds*3){
      const k=Math.exp(-t/(body.seconds/3));
      const vib=body.vibrato?1+body.vibrato.depth*Math.sin(two*body.vibrato.hz*t):1;
      const hz=(body.f1+(body.f0-body.f1)*Math.exp(-t/(body.seconds/2.2)))*vib;
      bodyPhase+=two*hz/rate;
      let s=Math.sin(bodyPhase)+(body.harm??0)*(.5*Math.sin(2*bodyPhase)+.33*Math.sin(3*bodyPhase));
      s=s*(1-(body.dirt??0)*.5)+(body.dirt??0)*noise()*.6;
      v+=body.level*s*k*Math.min(1,t*900);
    }
    if(sub.level>0 && t<sub.seconds*3){
      const hz=sub.f1+(sub.f0-sub.f1)*Math.exp(-t/(sub.seconds/3));
      subPhase+=two*hz/rate;
      v+=sub.level*Math.sin(subPhase)*Math.exp(-t/(sub.seconds/2.6))*Math.min(1,t*250);
    }
    if(tail.level>0 && t<tail.seconds*1.3){
      const progress=clamp(t/tail.seconds,0,1);
      const cutoff=tail.f0*(tail.f1/tail.f0)**progress;
      const a=1-Math.exp(-two*cutoff/rate);
      low+=a*(noise()-low);
      v+=tail.level*low*Math.exp(-t/(tail.seconds/3))*Math.min(1,t*120)*1.6;
    }
    out[i]=Math.tanh(v*1.15);
  }
  let peak=0;for(const s of out)peak=Math.max(peak,Math.abs(s));
  if(peak>0)for(let i=0;i<length;i++)out[i]*=.9/peak;
  // Remove any click at the very end of the buffer.
  const fade=Math.min(length,Math.floor(rate*.01));
  for(let i=0;i<fade;i++)out[length-1-i]*=i/fade;
  return out;
}

// Presentation mass is bucketed so a handful of buffers cover every damage value.
export function massBucket(m){return Math.round(clamp(m,0,1)*4);}
export function bucketMass(bucket){return bucket/4;}

// A seamless 2 s loop of the sustained-beam hum: a harmonic carrier with an 11 Hz vibrato (same voice the
// old carrier oscillator used). Carrier and vibrato both complete whole cycles in the loop, so it has no seam.
export function renderBeamHum(hz,rate=22050,seconds=2){
  const out=new Float32Array(Math.round(rate*seconds)),two=2*Math.PI,harmonics=[0,.84,.43,.22,.14,.06];
  const vibratoHz=11,depthHz=5;
  for(let i=0;i<out.length;i++){
    const t=i/rate,phase=two*(hz*t-depthHz/(two*vibratoHz)*Math.cos(two*vibratoHz*t));
    let v=0;for(let h=1;h<harmonics.length;h++)v+=harmonics[h]*Math.sin(h*phase);
    out[i]=v*(1+.12*Math.sin(two*3*t));
  }
  return out;
}

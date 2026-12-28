// The scream of a Shadow ship (owner 2026-12-28: "a scream inside your mind ... a higher pitched alien scream, like machine screaming noise, but not
// actually a person, just a machine"). An original sound, made here from crowds of clashing voices; no recording. It is heard as the ship goes over,
// loudest at the closest moment, and in the middle of the head: no direction and no muffling with distance. A ship that is crippled or destroyed near the pilot screams too.
import {createVelocityTracker} from './collision-warning.mjs';

const tau=Math.PI*2;
export const SCREAM_PEAK=1.15;      // seconds from the start to the loudest moment
export const SCREAM_SECONDS=3.8;
// Which hulls scream, from how far off (metres at the closest moment) and at what pitch.
export const screamers={'shadow-vessel':{reach:1300,pitch:1},'shadow-scout':{reach:600,pitch:1.3}};
const PASSING=90;                   // m/s: a ship that hangs still beside the pilot does not scream
const AGAIN=16,REST=6;              // seconds before the same ship, or any other, screams again

const smooth=(a,b,t)=>{const x=Math.max(0,Math.min(1,(t-a)/(b-a)));return x*x*(3-2*x);};

// Crowds of voices that lie too close together to be told apart. Each crowd has its middle pitch, how wide it is, how far it slides up before the ship is
// overhead, how many voices it has and how loud they are; `breath` is the hoarse air blown through the same pitch.
const crowds=[
  {hz:1390,wide:.13,rise:1.27,voices:15,level:.62,breath:.8},
  {hz:2510,wide:.17,rise:1.31,voices:20,level:.78,breath:1},
  {hz:4080,wide:.12,rise:1.12,voices:13,level:.42,breath:.8},
  {hz:655,wide:.09,rise:1.34,voices:7,level:.3,breath:.35},
];
// One cry held above the crowds, and a second beside it that grates against it.
const cries=[{hz:1615,level:1.25},{hz:1787,level:.5},{hz:3271,level:.34}];

export function renderShadowScream(rate=24000) {
  const wave=new Float32Array(Math.round(rate*SCREAM_SECONDS));
  let seed=0x51a7e;
  const noise=()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/2147483648-1;};
  // A voice is a point going round a circle (x, y); `co` and `si` turn it by one sample. Far cheaper than a sine for each voice and sample.
  const turned=angle=>({x:Math.cos(angle),y:Math.sin(angle),co:1,si:0});
  const voices=crowds.flatMap(crowd=>Array.from({length:crowd.voices},(_,k)=>({crowd,
    // Spread evenly with a random nudge: no two crowds share a chord, and none of it is a musical interval.
    ratio:1+crowd.wide*((k+.5)/crowd.voices*2-1+.5*noise()/crowd.voices),...turned(Math.PI*noise()),
    flutter:3+4*(noise()+1),turn:Math.PI*noise(),level:crowd.level*(.55+.45*noise())/Math.sqrt(crowd.voices)})));
  const throats=crowds.map(crowd=>({...crowd,x:0,y:0,co:0,si:0,drive:0})),phases=cries.map(()=>0);
  let soft=0,rough=0,strain=0,peak=0,climb=0,past=0,open=0,held=0;
  const BLOCK=24;
  for(let i=0;i<wave.length;i++) {
    const t=i/rate,n=noise();
    if(i%BLOCK===0) { // slow movements, a thousand times a second
      climb=smooth(0,SCREAM_PEAK*1.15,t);past=smooth(SCREAM_PEAK,SCREAM_SECONDS*.8,t);
      open=smooth(SCREAM_PEAK*.72,SCREAM_PEAK*1.25,t)*(1-smooth(SCREAM_PEAK+.7,SCREAM_SECONDS-.6,t));
      held=smooth(.16,.42,t)*(1-smooth(SCREAM_PEAK+.05,SCREAM_PEAK+.95,t));
      strain+=.03*(noise()-strain);
      for(const v of voices) {
        const step=tau*v.crowd.hz*v.ratio*v.crowd.rise**climb*(1-.09*past)*(1+.05*strain)/rate;
        v.co=Math.cos(step);v.si=Math.sin(step);
        v.gain=v.level*(.7+.3*Math.sin(tau*v.flutter*t+v.turn));
      }
      for(const b of throats) { // a resonance: the same turning point, dying away and fed with noise
        const hz=b.hz*b.rise**climb*(1-.09*past),r=Math.exp(-Math.PI*hz*b.wide*1.6/rate),angle=tau*hz/rate;
        b.co=r*Math.cos(angle);b.si=r*Math.sin(angle);b.drive=Math.sqrt(1-r*r);
      }
    }
    let crowd=0,air=0,cry=0;
    for(const v of voices){const x=v.co*v.x-v.si*v.y;v.y=v.si*v.x+v.co*v.y;v.x=x;crowd+=v.gain*x;}
    for(const b of throats){const x=b.co*b.x-b.si*b.y+n*b.drive;b.y=b.si*b.x+b.co*b.y;b.x=x;air+=b.breath*x;}
    for(const [k,c] of cries.entries()){phases[k]+=tau*c.hz*(1+.035*climb-.08*past)*(1+.04*strain)/rate;cry+=c.level*Math.sin(phases[k]+.5*Math.sin(phases[k]*.5));}
    // The machine in it: a rasp too fast to count, uneven, on everything at once.
    rough+=tau*(53+9*strain+12*open)/rate;
    const rasp=.82+.18*Math.sin(rough+1.7*Math.sin(rough*.37));
    // As it goes over, the scream tears open into bare, hoarse hiss.
    soft+=.62*(n-soft);
    // It is there almost at once, then swells until the ship is overhead.
    const swell=smooth(0,.17,t)*(.42+.58*climb**1.6)*(1-smooth(SCREAM_PEAK+.25,SCREAM_SECONDS-.1,t))**1.4;
    wave[i]=swell*Math.tanh(rasp*(.85*crowd+.62*air+.62*cry*held)+.42*open*soft);
  }
  // It hangs in the head after the ship has gone.
  for(const [seconds,gain] of [[.071,.3],[.113,.26],[.197,.22],[.311,.17]])for(let d=Math.round(rate*seconds),i=d;i<wave.length;i++)wave[i]+=gain*wave[i-d];
  const fade=Math.round(rate*.5);
  for(let i=0;i<fade;i++)wave[wave.length-1-i]*=i/fade;
  for(const s of wave)peak=Math.max(peak,Math.abs(s));
  for(let i=0;i<wave.length;i++)wave[i]*=.9/peak;
  return wave;
}

/** When the ship is closest to the pilot and how far off it is then, from both velocities. */
export function closestPass(pilot,ship) {
  const at=[ship.x-pilot.x,ship.y-pilot.y,ship.z-pilot.z],v=[ship.vx-(pilot.vx ?? 0),ship.vy-(pilot.vy ?? 0),ship.vz-(pilot.vz ?? 0)];
  const speed2=v[0]**2+v[1]**2+v[2]**2;
  if(!(speed2>0))return {seconds:Infinity,distance:Infinity,speed:0};
  const seconds=-(at[0]*v[0]+at[1]*v[1]+at[2]*v[2])/speed2;
  return {seconds,distance:Math.hypot(...at.map((n,k)=>n+v[k]*seconds)),speed:Math.sqrt(speed2)};
}

export function createShadowScream(play) {
  const velocities=createVelocityTracker();
  let heard=new Map(),dying=new Map(),broken=new Set(),lastTick,lastPlace,lastAt=-Infinity;
  return {
    /** Call each frame; it reads a snapshot once. `at` is the audio clock in seconds. */
    update(state,pilot,at) {
      if(!pilot || pilot.docked || pilot.trainingRecoverySeconds || !Number.isFinite(pilot.x)){dying.clear();return;}
      if(state.tick===lastTick)return;
      lastTick=state.tick;
      const place=state.systemId+'|'+(state.hyper?.instance ?? '');
      if(place!==lastPlace){lastPlace=place;dying.clear();broken.clear();} // the pilot left it behind: it did not die
      const near=[];
      for(const list of [state.traffic,state.targets])for(const ship of list ?? [])if(screamers[ship.hullId])near.push(ship);
      if(!near.length && !dying.size)return;
      const cry=(id,pitch,gainDb,death=false)=>{
        if(!death && at-lastAt<REST || at-(heard.get(id) ?? -Infinity)<AGAIN)return;
        if(play('shadow.scream',{gainDb,pitch})===false)return;
        lastAt=at;heard=new Map([...heard].filter(([,when])=>at-when<AGAIN));heard.set(id,at);
      };
      const present=new Set(near.map(ship=>ship.id));
      for(const [id,row] of dying)if(!present.has(id)){dying.delete(id);if(!broken.has(id))cry(id+':death',row.pitch*.8,-2,true);}
      for(const ship of velocities(state,near)) {
        const {reach,pitch}=screamers[ship.hullId],off=Math.hypot(ship.x-pilot.x,ship.y-pilot.y,ship.z-pilot.z);
        const health=(ship.hull ?? 1)/(ship.maxHull || 1);
        if(ship.disabled || ship.hull===0){dying.delete(ship.id);if(off<reach*3 && !broken.has(ship.id)){broken.add(ship.id);cry(ship.id+':death',pitch*.8,-2,true);}continue;}
        if(health<.3 && off<reach*3)dying.set(ship.id,{pitch});else dying.delete(ship.id);
        const pass=closestPass(pilot,ship);
        if(pass.speed>=PASSING && pass.distance<=reach && pass.seconds>0 && pass.seconds<=SCREAM_PEAK)cry(ship.id,pitch,-9*pass.distance/reach);
      }
    },
  };
}

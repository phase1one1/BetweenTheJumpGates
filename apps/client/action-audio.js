// Each onset excites a short burst and the resonant modes of a different material.
const cues = {
  radio:   {onsets:[0,.084], modes:[710,1121,1610], decay:43, grain:.88},
  ledger:  {onsets:[0,.052,.13], modes:[284,496,805], decay:52, grain:.26},
  cargo:   {onsets:[0,.19,.25], modes:[67,123,284], decay:14, grain:.30},
  ore:     {onsets:[0,.043,.10,.16], modes:[346,731,1172], decay:30, grain:.55},
  fracture:{onsets:[0,.032,.096,.19], modes:[62,132,391], decay:16, grain:.92},
  shield:  {onsets:[0], modes:[154,161,319], decay:9, grain:.06},
  metal:   {onsets:[0,.036], modes:[89,246,547], decay:16, grain:.48},
  levelLatch:{onsets:[0,.025], modes:[174,612,1183], decay:42, grain:.35},
  relay:   {onsets:[0,.042], modes:[410,713,1082], decay:60, grain:.40},
  repair:  {onsets:[0,.046,.091,.137,.25], modes:[155,421,663], decay:39, grain:.46},
  breech:  {onsets:[0,.091], modes:[79,181,380], decay:19, grain:.72},
  ignition:{onsets:[0,.05], modes:[54,87,139], decay:8, grain:.52},
  coil:    {onsets:[0], modes:[118,239,358], decay:17, grain:.21},
};
export function renderActionCue(name,rate=22050){
  const {onsets,modes,decay,grain}=cues[name];
  const wave=new Float32Array(Math.ceil(rate*(onsets.at(-1)+7/decay)));
  let seed=37,low=0;
  for(const [index,start] of onsets.entries()){
    const offset=Math.round(start*rate);
    for(let i=0;i<wave.length-offset;i++){
      const t=i/rate;
      seed=(Math.imul(1664525,seed)+1013904223)>>>0;
      low+=.3*(seed/2147483648-1-low);
      let sample=grain*low*Math.exp(-t*decay*2);
      for(const [j,hz] of modes.entries())sample+=Math.sin(2*Math.PI*hz*t)*Math.exp(-t*decay*(1+.45*j))*.38/(1+j);
      wave[offset+i]+=sample*Math.min(1,t*750)/(1+index*.4);
    }
  }
  return wave;
}

export const actionCueNames=Object.keys(cues);

export function renderContainerChime(grade,rate=22050){
  const unique=grade==='unique';
  const notes=unique?[392,523.25,659.25]:[783.99,1046.5];
  const spacing=unique?.126:.115;
  const tail=unique?.3:.19;
  const wave=new Float32Array(Math.ceil(rate*((notes.length-1)*spacing+tail)));
  for(const [index,hz] of notes.entries()){
    const offset=Math.round(index*spacing*rate);
    for(let i=0;i<Math.round(tail*rate)&&offset+i<wave.length;i++){
      const t=i/rate,phase=2*Math.PI*hz*t;
      const envelope=Math.min(1,t/.007)*Math.exp(-5*t/tail);
      const overtone=Math.sin(phase*(unique?2.76:2))*Math.exp(-15*t);
      wave[offset+i]+=(Math.sin(phase)+.26*overtone)*envelope*.4;
    }
  }
  return wave;
}

// A single descending scanner sweep with a faint ringing overtone.
export function renderScanWarning(rate=22050){
  const wave=new Float32Array(Math.ceil(rate*.55));
  let phase=0;
  for(let i=0;i<wave.length;i++){
    const t=i/rate;
    phase+=2*Math.PI*(430+790*Math.exp(-6*t))/rate;
    const envelope=Math.min(1,t/.012)*Math.exp(-5*t)*Math.min(1,(.55-t)/.08);
    wave[i]=envelope*(Math.sin(phase)+.18*Math.sin(phase*2.03));
  }
  return wave;
}

// Two short separated tones, distinct from the reactor and missile-lock alarms.
export function renderNuclearLaunch(rate=22050){
  const wave=new Float32Array(Math.ceil(rate*.42));
  for(const [hz,start] of [[740,0],[980,.22]])for(let i=0;i<Math.floor(rate*.16);i++){
    const t=i/rate;
    wave[Math.round(start*rate)+i]=Math.sin(2*Math.PI*hz*t)*Math.min(1,t/.01)*Math.min(1,(.16-t)/.03);
  }
  return wave;
}

// Blast warning: two rising/falling square tones, rendered once (it used to be two live oscillators).
export function renderBlastWarning(rate=32000){
  const tones=[[480,535,.22,0],[610,545,.25,.22]],wave=new Float32Array(Math.ceil(rate*.5));
  for(const [from,to,seconds,delay] of tones){
    let phase=0;
    for(let i=Math.round(delay*rate);i<wave.length;i++){
      const t=i/rate-delay;if(t>=seconds)break;
      const hz=from*(to/from)**(t/seconds);phase+=2*Math.PI*hz/rate;
      const env=t<.015?.0001*(1e4)**(t/.015):(1e-4)**((t-.015)/(seconds-.015));
      wave[i]+=(Math.sin(phase)>=0?1:-1)*env;
    }
  }
  return wave;
}

// Missile-lock tone: one short 1.5 kHz square beep (90 ms) with a quick attack and decay; the caller repeats it.
export function renderMissileLock(rate=22050){
  const seconds=.09,wave=new Float32Array(Math.ceil(rate*seconds));let phase=0;
  for(let i=0;i<wave.length;i++){
    const t=i/rate;phase+=2*Math.PI*1500/rate;
    wave[i]=(Math.sin(phase)>=0?1:-1)*Math.min(1,t/.004)*Math.min(1,(seconds-t)/.02);
  }
  return wave;
}

// Dry-fire click: a noise tick, a 180 Hz knock and a 1.8 kHz tick (stands in for the old band-pass), 60 ms.
export function renderDryFire(rate=22050){
  const wave=new Float32Array(Math.ceil(rate*.06));let seed=7;
  for(let i=0;i<wave.length;i++){
    seed=(Math.imul(1664525,seed)+1013904223)>>>0;
    const t=i/rate;
    wave[i]=((seed/2147483648-1)*.7*Math.exp(-t/.004)+.6*Math.sin(2*Math.PI*180*t)*Math.exp(-t/.012)+
      .7*Math.sin(2*Math.PI*1800*t)*Math.exp(-t/.003))*Math.min(1,t*2000);
  }
  return wave;
}

export function pilotAction(previous,pilot){
  if(previous.docked!==pilot.docked)return pilot.docked ? undefined : 'cargo';
  if(!pilot.docked && pilot.lastCollision?.damage>0 && pilot.lastCollision.tick!==previous.lastCollision?.tick)return 'metal';
  const a=pilot.account,b=previous.account;
  if(!a || !b)return;
  if(a.exchangeReceipt!==b.exchangeReceipt && a.exchangeReceipt?.startsWith('Exchange completed with '))return 'accepted';
  if(!pilot.docked && ((a.ore??0)>(b.ore??0) || (a.crates??0)>(b.crates??0) ||
    Object.keys(a.commodityCargo ?? {}).some(id=>a.commodityCargo[id]>(b.commodityCargo?.[id]??0))))return 'pickup';
  if(pilot.docked){
    if(pilot.loadoutId!==previous.loadoutId || a.installedItemId!==b.installedItemId)return 'repair';
    if(pilot.hull>previous.hull || pilot.armor>previous.armor)return 'repair';
    if(pilot.ammo>previous.ammo)return 'breech';
    if(a.ore!==b.ore || a.crates!==b.crates || Object.keys({...a.commodityCargo,...b.commodityCargo}).some(id=>a.commodityCargo?.[id]!==b.commodityCargo?.[id]))return 'cargo';
    if(a.credits!==b.credits)return 'ledger';
  }else{
    if(pilot.power!==previous.power || (pilot.power==='manual' && ['engines','defenses','weapons'].some(
      channel=>pilot.manualPower?.[channel]!==previous.manualPower?.[channel])))return 'switch';
    if(pilot.flightAssist!==previous.flightAssist)return 'relay';
  }
}

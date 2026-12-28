// Pure mix rules for the game's audio: loudness maths, per-category level targets, the one distance rule,
// stereo placement and per-play variation. Nothing here touches Web Audio, so it runs in Node tests and in
// the sound-level measurement page alike. The targets are LUFS-M (loudest 400 ms, K-weighted, dual-mono)
// measured at the output, as listed in docs/reviews/sound-inventory-20261126.md section 7.

export const clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v));
export const dbToGain=db=>10**(db/20);
export const gainToDb=gain=>gain>0?20*Math.log10(gain):-200;

// ---------------------------------------------------------------------------------------------------------
// Loudness (ITU-R BS.1770 K-weighting, any sample rate)
// ---------------------------------------------------------------------------------------------------------
export function kWeightCoefficients(rate){
  const shelf=(()=>{
    const f0=1681.974450955533,G=3.999843853973347,Q=.7071752369554196;
    const K=Math.tan(Math.PI*f0/rate),Vh=10**(G/20),Vb=Vh**.4996667741545416;
    const a0=1+K/Q+K*K;
    return {b:[(Vh+Vb*K/Q+K*K)/a0,2*(K*K-Vh)/a0,(Vh-Vb*K/Q+K*K)/a0],a:[1,2*(K*K-1)/a0,(1-K/Q+K*K)/a0]};
  })();
  const high=(()=>{
    const f0=38.13547087602444,Q=.5003270373238773;
    const K=Math.tan(Math.PI*f0/rate),a0=1+K/Q+K*K;
    return {b:[1,-2,1],a:[1,2*(K*K-1)/a0,(1-K/Q+K*K)/a0]};
  })();
  return [shelf,high];
}
function filter(x,{b,a}){
  const y=new Float32Array(x.length);let x1=0,x2=0,y1=0,y2=0;
  for(let i=0;i<x.length;i++){
    const v=b[0]*x[i]+b[1]*x1+b[2]*x2-a[1]*y1-a[2]*y2;
    x2=x1;x1=x[i];y2=y1;y1=v;y[i]=v;
  }
  return y;
}
// Loudest 400 ms momentary loudness (100 ms hop, zero padded past the end) of a mono wave played dual-mono
// (the same signal on both output channels, +3 dB over a single-channel reading), in LUFS.
// Waves below 48 kHz are first resampled to 48 kHz (cubic), because the BS.1770 filters are specified there and a
// bilinear design at 22 kHz would misjudge bright sounds by over 1 LU.
export function resample48k(wave,rate){
  if(rate===48000)return {wave,rate};
  const ratio=rate/48000,length=Math.floor(wave.length/ratio),out=new Float32Array(length);
  const at=i=>wave[Math.min(wave.length-1,Math.max(0,i))];
  for(let n=0;n<length;n++){
    const position=n*ratio,i=Math.floor(position),f=position-i,a=at(i-1),b=at(i),c=at(i+1),d=at(i+2);
    out[n]=b+.5*f*(c-a+f*(2*a-5*b+4*c-d+f*(3*(b-c)+d-a)));
  }
  return {wave:out,rate:48000};
}
export function loudnessM(input,inputRate,{channels=2}={}){
  const {wave,rate}=resample48k(input,inputRate);
  let k=wave;for(const stage of kWeightCoefficients(rate))k=filter(k,stage);
  const block=Math.round(.4*rate),hop=Math.round(.1*rate),n=k.length;
  let best=0;
  for(let s=0;s===0||s<n;s+=hop){
    let sum=0;const end=Math.min(n,s+block);
    for(let i=s;i<end;i++)sum+=k[i]*k[i];
    best=Math.max(best,sum/block);
  }
  return best>0?-.691+10*Math.log10(best*channels):-200;
}
export function peakDb(wave){let peak=0;for(const v of wave)peak=Math.max(peak,Math.abs(v));return gainToDb(peak);}
// Linear gain that brings `wave` to `targetLufs` (LUFS-M, dual-mono).
export function levelGain(wave,rate,targetLufs){
  const now=loudnessM(wave,rate);
  return now>-150?dbToGain(targetLufs-now):0;
}
// Level a wave to a target while keeping its peak under `ceilingDb`: samples above 55% of the ceiling are soft-shaved
// (tanh) and the gain is re-solved a few times, so a spiky recording reaches its LUFS-M target without a hot peak.
// Drive is capped at 9 dB over a plain loudness match.
export function levelWithCeiling(wave,rate,target,ceilingDb=-3){
  const first=levelGain(wave,rate,target);
  if(!(first>0))return scaledCopy(wave,0);
  const ceil=dbToGain(ceilingDb),knee=ceil*.55,room=ceil-knee,limit=first*dbToGain(9);
  const shaved=gain=>{
    const out=new Float32Array(wave.length);
    for(let i=0;i<wave.length;i++){
      const y=wave[i]*gain,a=Math.abs(y);
      out[i]=a<=knee?y:Math.sign(y)*(knee+room*Math.tanh((a-knee)/room));
    }
    return out;
  };
  let gain=first,out=shaved(gain);
  for(let i=0;i<8;i++){
    const error=target-loudnessM(out,rate);
    if(Math.abs(error)<.1)break;
    gain=Math.min(limit,gain*dbToGain(error));out=shaved(gain);
  }
  return out;
}
export function scaledCopy(wave,gain){
  const out=new Float32Array(wave.length);for(let i=0;i<wave.length;i++)out[i]=wave[i]*gain;return out;
}

// ---------------------------------------------------------------------------------------------------------
// Categories and level targets
// ---------------------------------------------------------------------------------------------------------
// 'music' carries the adaptive score (music/score-engine.js), which levels itself (about -18 LUFS short-term).
export const categories=['explosion','weaponHeavy','weaponMedium','weaponLight','impact','alarm','gate','engine','ambience','ui','hail','music'];
// Explicit bus gains in dB. Every cue is levelled to its target before it reaches its bus, so these stay at 0 dB;
// they exist so a category can be re-balanced (or a future volume slider attached) in one place.
export const busGainDb={explosion:0,weaponHeavy:0,weaponMedium:0,weaponLight:0,impact:0,alarm:0,gate:0,engine:0,ambience:0,ui:0,hail:0,music:0};

export const tiers=['light','medium','heavy'];
export const weaponCategory=tier=>({heavy:'weaponHeavy',medium:'weaponMedium'})[tier]??'weaponLight';

// Weapon fire tiers by class: heavy = railgun, capital beam, heavy missile; medium = coil, particle beam, plasma,
// medium missile; light = pulse, particle, laser, light missile. `bucket` is the 0..4 mass bucket.
export function fireTier(cls,bucket=2){
  if(cls==='railgun' || cls==='capitalBeam')return 'heavy';
  if(cls==='missile')return bucket>=3?'heavy':bucket===2?'medium':'light';
  if(cls==='coil' || cls==='particleBeam' || cls==='plasma')return 'medium';
  return 'light';
}
// Hit tier by the weapon's damage mass bucket.
export const hitTier=bucket=>bucket>=3?'heavy':bucket===2?'medium':'light';

export const targets={
  fire:{heavy:-14,medium:-17,light:-20},
  pointDefense:-24,
  sustainedBeamOffset:-3,           // a sustained beam hum sits this far under the same weapon's discharge crack
  hitYou:{heavy:-16,medium:-19,light:-23},
  hitOut:{heavy:-20,medium:-23,light:-27},      // your hit landing on a target: 4 LU under being hit
  hitNearOffset:-10,                // hits between other ships, close to you, relative to a hit on you
  hitVoiceOffset:-2,hitLayerOffset:-4, // the synth hit voice and the material layer add up to the tier target
  collision:{glancing:-28,hard:-16},
  explosion:{capital:-10,heavy:-11.5,medium:-14,light:-16},
  explosionRefMeters:{light:323,medium:402,heavy:453,capital:514}, // distance at which a blast has dropped about 5-7 LU
  alarm:{hostile:-18,blast:-22,scan:-25,missileLock:-21},
  gate:{charge:-16,collapse:-16,insertion:-24,primeStaged:-28,primeFar:-40},
  engine:{full:-30,half:-34,idle:-38},
  chargeWhine:-26,
  ui:{dock:-30,accepted:-30,hail:-26,switch:-32,pickup:-32,relay:-34,radio:-34,dryfire:-34,ledger:-32,cargo:-32,repair:-32,breech:-32},
  ambience:{min:-34,max:-30},
  // Each station room is levelled to its own bed level inside the -34 to -30 band (the busier rooms sit higher).
  ambienceRoom:{news:-34,missions:-34,shipyard:-32,outfitter:-32,market:-31,bar:-30,empty:-36},
};
// Engine loudness follows thrust: full -30, half -34 gives gain = thrust ** 0.664.
export const engineThrustExponent=Math.log(dbToGain(targets.engine.half-targets.engine.full))/Math.log(.5);
export const collisionTarget=closingSpeed=>targets.collision.glancing+(targets.collision.hard-targets.collision.glancing)*clamp((closingSpeed??0)/200,0,1);

// Calibrated trims (dB) for sounds that are oscillator graphs rather than rendered buffers. Re-derived from
// tools/validation/sound-levels-edge.mjs; each is the offset that lands the sound on its target.
export const trimDb={
    // chargeWhine is per class: a 2.4 kHz triangle (railgun) reads much louder than a 275 Hz one at the same amplitude.
  chargeWhine:{railgun:-7,coil:-4.1,other:-3.4},gatePrime:-8.5,gateCollapse:0,reactorIdle:-4.5,
};

// Charge whine amplitude: a full charge reads targets.chargeWhine; the class envelope (weapon-feel chargeWhine) shapes the ramp.
export const whineBase=.1;
export const whineClassOf=cls=>cls==='railgun'||cls==='coil'?cls:'other';
export const whineGain=(chargeWhine,cls,progress)=>whineBase*dbToGain(trimDb.chargeWhine[whineClassOf(cls)])*chargeWhine(cls,progress).gain/chargeWhine(cls,1).gain;

// ---------------------------------------------------------------------------------------------------------
// The event registry: one table mapping event -> source(s) + category + level. A recorded sample dropped in
// later replaces only the `source` of one entry (files are auto-levelled to `target`, so no gain tuning).
//   source: {file:'name'} a decoded sample, {file:['a','b']} round-robin variants,
//           {discharge:'name',file?:'accent'} an original voice with optional recorded texture,
//           {synth:'name'} a rendered synthesised buffer (see audio-engine.js `synths`).
//   layers: several sources summed; each is levelled to target + offsetDb.
// ---------------------------------------------------------------------------------------------------------
const ui=(id,source,extra={})=>({category:id==='hail'?'hail':'ui',target:targets.ui[id],source,vary:false,...extra});
// A take reshapes the existing recording on its voice gain. The contour
// is [attack end, valley, rebound] in seconds, then [depth, tail] as gains.
// Leave the first take dry for the calibrated reference. Secondary layers
// answer on different beats. No additional sources or copies of long tails.
const ignitionTakes=[[],[{rate:.89,contour:[.025,.09,.21,.27,.91]}],[{rate:1.12,contour:[.06,.14,.19,.63,.38]}]];
const approvalTakes=[[],[{rate:1.11,contour:[.012,.038,.082,.3,.88]}]];
const metalTakes=[
  [],
  [{rate:.88,contour:[.019,.064,.12,.24,.85]},{rate:1.16,delay:.056,gain:.92}],
  [{rate:1.14,contour:[.012,.049,.075,.57,.29]},{rate:.88,delay:.011,gain:1.15}],
  [{rate:.97,contour:[.01,.03,.054,.14,.73]},{rate:.74,delay:.091,gain:1.09}],
];
const breakupTakes={
  light:[
    [],
    [{rate:1.12,contour:[.08,.19,.36,.73,.34]},{rate:.84,delay:.075,gain:1.21}],
    [{rate:.9,contour:[.06,.2,.44,.25,.9]},{rate:.9,delay:.31}],
    [{rate:1.04,contour:[.03,.1,.19,.34,.64]},{rate:1.2,delay:.165,gain:.91}],
  ],
  heavy:[
    [],
    [{rate:.92,contour:[.14,.34,.72,.28,.8]},{rate:1.06,delay:.17},{rate:.8,delay:.61}],
    [{rate:1.07,contour:[.13,.44,.7,.74,.41]},{rate:.89,delay:.05},{rate:1.1,delay:.28}],
  ],
  capital:[
    [],
    [{rate:.97,contour:[.34,.88,1.48,.26,.88]},{rate:.96,delay:.08},{rate:.92,delay:.83},{rate:.84,delay:1.71}],
    [{rate:1.04,contour:[.19,.48,.82,.42,.68]},{rate:1.04,delay:.15},{rate:1.08,delay:.54},{rate:1.14,delay:1.21}],
  ],
};
export const soundEvents={
  'alarm.hostile':{category:'alarm',target:targets.alarm.hostile,source:{file:'alarm'},duration:1.05,vary:false},
  'alarm.scan':{category:'alarm',target:targets.alarm.scan,source:{synth:'scanWarning'},vary:false},
  // Collision warning, first sight: three quick missile-lock beeps. Each is levelled below a lone lock beep because they add up.
  'alarm.collision':{category:'alarm',target:targets.alarm.scan,vary:false,
    layers:[0,.16,.32].map(delay=>({source:{synth:'missileLock'},delay}))},
  // Collision warning, last 1.5 s: the hostile-contact recording.
  'alarm.collisionRed':{category:'alarm',target:targets.alarm.hostile,source:{file:'alarm'},duration:1.05,vary:false},
  'alarm.missileLock':{category:'alarm',target:targets.alarm.missileLock,source:{synth:'missileLock'},vary:false},
  'alarm.nuclearLaunch':{category:'alarm',target:targets.alarm.hostile,source:{synth:'nuclearLaunch'},vary:false},
  'alarm.blast':{category:'alarm',target:targets.alarm.blast,source:{synth:'blastWarning'},vary:false},
  'fire.pd.laser':{category:'weaponLight',target:targets.pointDefense,source:{file:'pulse'},gap:.07},
  'gate.insertion':{category:'gate',target:targets.gate.insertion,source:{file:'gate'},duration:.48,vary:false,takes:ignitionTakes},
  'gate.charge':{category:'gate',target:targets.gate.charge,source:{synth:'gateCharge'},vary:false},
  'gate.arrival':{category:'gate',target:targets.gate.charge,source:{synth:'gateArrival'},vary:false},
  'vortex.arrive':{category:'gate',target:targets.gate.charge,source:{synth:'vortexArrive'},vary:false},
  'vortex.depart':{category:'gate',target:targets.gate.charge,source:{synth:'vortexDepart'},vary:false},
  // The recorded clamps are a weak category, so the old door thunk stays underneath (the two sum to the dock target).
  'ui.dock':ui('dock',{file:'place_docking_clamps'},{layers:[{source:{file:'place_docking_clamps'},offsetDb:-2},{source:{file:'dock'},offsetDb:-4}]}),
  'ui.accepted':ui('accepted',{file:'accepted'},{takes:approvalTakes}),
  'ui.switch':ui('switch',{file:'switch'}),
  'ui.pickup':ui('pickup',{file:'pickup'}),
  // Weapon Unique trait cues (signature-fx.mjs cueSound): a tick for a pip or a ready state, a chime for an activation, a hard accept for the big events.
  'unique.cue.tick':ui('switch',{file:'switch'}),
  'unique.cue.gain':ui('pickup',{file:'pickup'}),
  'unique.cue.strong':ui('accepted',{file:'accepted'}),
  'ui.relay':ui('relay',{synth:'relay'}),
  'ui.levelLatch':ui('relay',{synth:'levelLatch'}),
  // Unique signature capability cue (unique-traits.mjs): the relay chirp at the relay level; a gold cue plays ui.accepted instead.
  'ui.trait':ui('relay',{synth:'relay'}),
  'ui.radio':ui('radio',{synth:'radio'}),
  'ui.ledger':ui('ledger',{synth:'ledger'}),
  'ui.container.regular':ui('ledger',{synth:'metal'},{target:-35}),
  'ui.container.rare':ui('ledger',{synth:'containerRare'},{target:-30}),
  'ui.container.unique':ui('ledger',{synth:'containerUnique'},{target:-27}),
  'ui.cargo':ui('cargo',{synth:'cargo'}),
  'ui.repair':ui('repair',{synth:'repair'}),
  'ui.breech':ui('breech',{synth:'breech'}),
  'ui.dryfire':ui('dryfire',{synth:'dryfire'}),
  'hail':ui('hail',{file:'comms_hail_open'}),
  'engine.loop':{category:'engine',target:targets.engine.full,source:{file:'ship_engine_fighter_loop'},loop:true},
  'engine.loop.freighter':{category:'engine',target:targets.engine.full,source:{file:'ship_engine_freighter_loop'},loop:true},
  // Rocket thrust for exhaust ships (owner decision 2026-11-27, spec section 15): the recorded rocket thrust loop and the
  // freighter bass loop, pitched down as the hull gets heavier, over a synthesised low rumble. Each layer is resampled
  // (so the loudness match sees the pitched spectrum) and levelled; the offsets sum to the engine target.
  'engine.rocket.light':{category:'engine',target:targets.engine.full,loop:true,layers:[
    {source:{file:'weapon_missile_flight_loop'},offsetDb:-1.5,pitch:1.3},
    {source:{synth:'engineRumble'},offsetDb:-8,pitch:1.15}]},
  'engine.rocket.medium':{category:'engine',target:targets.engine.full,loop:true,layers:[
    {source:{file:'weapon_missile_flight_loop'},offsetDb:-3,pitch:1},
    {source:{file:'ship_engine_freighter_loop'},offsetDb:-6,pitch:1.05},
    {source:{synth:'engineRumble'},offsetDb:-7,pitch:1}]},
  'engine.rocket.heavy':{category:'engine',target:targets.engine.full,loop:true,layers:[
    {source:{file:'weapon_missile_flight_loop'},offsetDb:-5,pitch:.78},
    {source:{file:'ship_engine_freighter_loop'},offsetDb:-3.5,pitch:.8},
    {source:{synth:'engineRumble'},offsetDb:-5,pitch:.8}]},
  // Weapon fire: recordings and original discharges are levelled to the same class targets.
  'fire.railgun':{category:'weaponHeavy',target:targets.fire.heavy,source:{file:'weapon_railgun_shot'},gap:.04},
  'fire.coil':{category:'weaponMedium',target:targets.fire.medium,source:{file:'weapon_coilgun_shot'},gap:.04},
  'fire.pulse':{category:'weaponLight',target:targets.fire.light,source:{discharge:'pulse',file:'weapon_pulse_bolt'},gap:.04},
  'fire.particle':{category:'weaponLight',target:targets.fire.light,source:{discharge:'particle',file:'weapon_particle_zap'},gap:.04},
  'fire.missile.light':{category:'weaponLight',target:targets.fire.light,source:{file:'weapon_missile_light_launch'},gap:.04},
  'fire.missile.medium':{category:'weaponMedium',target:targets.fire.medium,source:{file:'weapon_missile_heavy_launch'},gap:.04},
  'fire.missile.heavy':{category:'weaponHeavy',target:targets.fire.heavy,source:{file:'weapon_missile_heavy_launch'},gap:.04},
  // Narn guns (owner decision 2026-11-27): a weighty heavy pulse instead of the chirpy particle zap. Same tier level.
  'fire.narn':{category:'weaponLight',target:targets.fire.light,source:{discharge:'narn'},gap:.04},
  // White Star fusion emitter: one short, deep pulse per volley, so the gap swallows the other mounts of the same volley.
  'fire.fusion':{category:'weaponLight',target:targets.fire.light,source:{discharge:'fusion'},gap:.14},
  'fire.neutron':{category:'weaponMedium',target:targets.fire.medium,source:{discharge:'neutron'},gap:.1},
  'fire.neutron.heavy':{category:'weaponHeavy',target:targets.fire.heavy,source:{discharge:'neutron'},gap:.1},
  'fire.shadow':{category:'weaponHeavy',target:targets.fire.heavy,source:{discharge:'shadow'},gap:.15},
  'fire.shadow.medium':{category:'weaponMedium',target:targets.fire.medium,source:{discharge:'shadowFighter'},gap:.1},
  'fire.shadow.light':{category:'weaponLight',target:targets.fire.light,source:{discharge:'shadowFighter'},gap:.07},
  'fire.pd.gun':{category:'weaponLight',target:targets.pointDefense,source:{file:'weapon_pd_burst'},gap:.06},
  'missile.detonation':{category:'weaponMedium',target:targets.fire.medium,source:{file:'weapon_missile_detonation'},gap:.06},
  'missile.flight':{category:'engine',target:targets.engine.full,source:{file:'weapon_missile_flight_loop'},loop:true},
  'weapon.overheat':{category:'weaponMedium',target:targets.chargeWhine,source:{file:'weapon_overheat_hiss'}},
  // Sustained beams: the recorded loop replaces the synthesised hum (capital beam) or sits over it (Shadow beam).
  'beam.loop.heavy':{category:'weaponHeavy',target:targets.fire.heavy+targets.sustainedBeamOffset,source:{file:'weapon_beam_heavy_loop'},loop:true},
  // The Shadow clip is a dense low drone (RMS about -8 dBFS), so at the -3 dBFS peak ceiling it cannot read louder than
  // -22 LUFS-M; the synthesised hum fills the rest.
  'beam.loop.shadow':{category:'weaponHeavy',target:-22,source:{file:'weapon_beam_shadow_loop'},loop:true},
  // Beds and state loops. The station and vortex beds sit under the existing synthesised room ambience and gate thunder,
  // so each is set 3-4 LU under its row to keep the sum inside the band.
  'bed.station':{category:'ambience',target:-35,source:{file:'place_station_ambience_loop'},loop:true},
  'bed.hyperspace':{category:'gate',target:targets.gate.primeStaged,source:{file:'place_hyperspace_drone_loop'},loop:true},
  'bed.vortex':{category:'gate',target:targets.gate.charge-4,source:{file:'place_jumpgate_vortex_loop'},loop:true},
  'alarm.damage':{category:'alarm',target:targets.alarm.blast,source:{file:'ship_damage_alarm_loop'},loop:true},
  'comms.static':{category:'hail',target:-38,source:{file:'comms_radio_static_loop'},loop:true},
  'ship.launch':{category:'engine',target:-21,source:{file:'ship_carrier_launch'},gap:.08,takes:ignitionTakes},
  'ship.afterburner':{category:'engine',target:-26,source:{file:'ship_afterburner'},vary:false},
  'ship.thruster':{category:'engine',target:-30,source:{file:'ship_thruster_puff'}},
  'impact.hullBreach':{category:'impact',target:targets.hitYou.heavy,source:{file:'impact_hull_breach'},vary:false},
  'explosion.distant':{category:'explosion',target:targets.explosion.medium-6,source:{file:'explosion_distant'},vary:false},
  // Demolition charges through the hull (demolition-audio.mjs): well under the music, never a combat blast.
  'station.charge':{category:'explosion',target:-31,source:{synth:'stationThud'},gap:.07,vary:false},
  'station.lastCharge':{category:'explosion',target:-23,source:{synth:'stationLastThud'},vary:false},
  // A Shadow ship goes over (shadow-scream.mjs). Dry and in the middle of the head: the player gives it no direction.
  'shadow.scream':{category:'explosion',target:-17,source:{synth:'shadowScream'},vary:false},
  'ui.kill':ui('accepted',{file:'comms_kill_confirm'}),
  'beam.hum.low':{category:'weaponHeavy',target:targets.fire.heavy+targets.sustainedBeamOffset,source:{synth:'beamHumLow'},loop:true},
  'beam.hum.high':{category:'weaponHeavy',target:targets.fire.heavy+targets.sustainedBeamOffset,source:{synth:'beamHumHigh'},loop:true},
};
// Which engine voice a hull gets (owner decision 2026-11-27, spec section 15). Advanced propulsion (Minbari incl. White
// Star, Nial and Flyer, Vorlon, Shadow) keeps the sci-fi hum. Every ship with an exhaust (Earth Alliance, human
// civilian, Narn, Centauri, Drazi, raiders) gets a rocket thrust whose pitch and weight follow the hull's dry mass.
const advancedPropulsion=/^(flyer|nial|white-star|sharlin|tinashi|torotha|minbari|vorlon|shadow)/;
export const hasAdvancedPropulsion=hullId=>advancedPropulsion.test(String(hullId??''));
export const rocketClassOf=dryMassKg=>dryMassKg<90000?'light':dryMassKg<145000?'medium':'heavy';
export const engineVoiceFor=(hullId,dryMassKg)=>hasAdvancedPropulsion(hullId)?'engine.loop':'engine.rocket.'+rocketClassOf(dryMassKg??100000);
// Linear-interpolated resample of a looping wave by `ratio` (2 = an octave up, half as long). Reads wrap, so a loop stays seamless.
export function pitchedLoop(wave,ratio){
  const length=Math.max(2,Math.round(wave.length/ratio)),out=new Float32Array(length);
  for(let n=0;n<length;n++){
    const position=n*wave.length/length,i=Math.floor(position),f=position-i;
    out[n]=wave[i%wave.length]*(1-f)+wave[(i+1)%wave.length]*f;
  }
  return out;
}
export const explosionClasses=['light','medium','heavy','capital'];
export const explosionClass=blastClass=>explosionClasses.includes(blastClass)?blastClass:'medium';

// Events built from parameters: explosion.<class>, hit.layer.<material>.<tier>.<mode>, fire.beam.<tier>.
const materials={metal:{file:'metal'},shield:{file:'shield'},ore:{synth:'ore'},fracture:{file:'impact_debris'}};
// Keep the contact instantaneous. The field can ring below a sharp crack,
// answer a low knock with a bright chirp, or swell just behind the attack.
// Each pair reuses the same levelled click and field buffers.
const shieldTakes=[
  [{rate:1,gain:1},          {rate:1,gain:1}],
  [{rate:1.19,gain:.81},    {rate:.78,gain:1.13,delay:.014}],
  [{rate:.81,gain:1.06},    {rate:1.27,gain:.85}],
  [{rate:1.08,gain:.69},    {rate:1.12,gain:1.27,delay:.023}],
];
// Recorded layers per material: the shield click is a very short clip, so it sits over the old force-field hum; armour
// and hull hits (medium and heavy) add the recorded armour boom over the old metal tick. Offsets sum to 0 dB.
const materialLayers={
  shield:()=>[{source:{file:'impact_shield_hit'},offsetDb:-2},{source:{file:'shield'},offsetDb:-4}],
  metal:tier=>tier==='light'?undefined:[{source:{file:'impact_armor_hit'},offsetDb:-1.5},{source:{file:'metal'},offsetDb:-5}],
};
// Which recorded fire clip plays for a weapon class and mass bucket (undefined: no clip, the synthesised voice plays).
// Weapons with their own recorded or synthesised voice, by catalogue weapon id (owner decision 2026-11-27).
export const weaponVoiceOverrides={
  furyPulse:'fire.pulse',thunderboltPulse:'fire.pulse',hyperionPulse:'fire.pulse',olympusPulse:'fire.pulse',b5GridPulse:'fire.pulse',
  fraziParticle:'fire.narn',sentriParticle:'fire.narn',quarry:'fire.narn',
  rangerFusion:'fire.fusion',rangerNeutron:'fire.neutron',rangerPatrolNeutron:'fire.neutron.heavy',
  shadowRay:'fire.shadow',shadowSlicer:'fire.shadow',shadowFighterRay:'fire.shadow.light',
  shadowFighterCut:'fire.shadow.medium',shadowSpine:'fire.shadow.light',
};
export function fireSampleEvent(cls,bucket=2,weaponId=undefined){
  if(weaponId && weaponVoiceOverrides[weaponId])return weaponVoiceOverrides[weaponId];
  switch(cls){
    case 'railgun':return 'fire.railgun';
    case 'coil':return 'fire.coil';
    case 'pulse':return 'fire.pulse';
    case 'particle':return 'fire.particle';
    case 'missile':return bucket>=3?'fire.missile.heavy':bucket===2?'fire.missile.medium':'fire.missile.light';
    default:return undefined;
  }
}
export function eventSpec(id){
  if(soundEvents[id])return soundEvents[id];
  let m;
  if((m=/^explosion\.(light|medium|heavy|capital)$/.exec(id))){
    const cls=m[1];
    // Heavy hulls crack apart quickly. A capital ship carries the long bass tail and a second rupture.
    const layers={
      light:[{source:{file:'explosion_fighter'},offsetDb:-.5},{source:{file:'impact_debris'},offsetDb:-8,delay:.13}],
      medium:[{source:{file:'explosion_medium'},offsetDb:-.7},{source:{file:'impact_hull_breach'},offsetDb:-7,delay:.17}],
      heavy:[
        {source:{file:'explosion_medium'},offsetDb:-2.2},
        {source:{synth:'heavyFailure'},offsetDb:-3.4},
        {source:{file:'impact_debris'},offsetDb:-8,delay:.46}],
      capital:[
        {source:{file:'explosion_capital'},offsetDb:-1.8},
        {source:{synth:'capitalFailure'},offsetDb:-4},
        {source:{file:'impact_hull_breach'},offsetDb:-6,delay:.65},
        {source:{file:'impact_debris'},offsetDb:-8,delay:1.44}],
    };
    // A lone debris accent would suppress the reactor fallback when clips are still loading.
    return {category:'explosion',target:targets.explosion[cls],gap:.05,layers:layers[cls],takes:breakupTakes[cls],requiresPrimary:true};
  }
  if((m=/^hit\.layer\.(metal|shield|ore|fracture)\.(light|medium|heavy)\.(you|out|near)$/.exec(id))){
    const [,material,tier,mode]=m;
    const layers=materialLayers[material]?.(tier);
    return {category:'impact',target:hitTarget(tier,mode)+targets.hitLayerOffset,source:materials[material],
      ...(layers?{layers,duration:material==='metal'?1.4:undefined}:{}),
      takes:material==='shield'?shieldTakes:material==='metal'?metalTakes:undefined,gap:.06};
  }
  if((m=/^collision\.(\d+)$/.exec(id))){
    return {category:'impact',target:collisionTarget(Number(m[1])),source:{file:'metal'},gap:.1};
  }
  return undefined;
}
export function hitTarget(tier,mode){
  return mode==='out'?targets.hitOut[tier]:mode==='near'?targets.hitYou[tier]+targets.hitNearOffset:targets.hitYou[tier];
}

// ---------------------------------------------------------------------------------------------------------
// The one distance rule, stereo placement and variation
// ---------------------------------------------------------------------------------------------------------
// Every world sound uses distanceRule(d, ref, reach): amplitude 1/(1 + d/ref) (6 dB down at d = ref), never
// quieter than the -30 dB floor until `reach`, where it fades out over the next half reach. Far sounds are also
// dulled by a low-pass that falls from 18 kHz to 700 Hz over `dullMeters`.
export const floorDb=-30,dullMeters=3500,brightHz=18000,dullHz=700;
export const worldRefs={weapon:60,hit:60,gate:600,explosion:{...targets.explosionRefMeters}};
export const worldReach={weapon:3000,hit:700,gate:6000,explosion:6000};
export function distanceRule(distance,ref,reach=6000){
  const d=Math.max(0,distance||0);
  let gain=Math.max(dbToGain(floorDb),1/(1+d/ref));
  if(d>reach)gain*=Math.max(0,1-(d-reach)/(reach*.5));
  const cutoff=brightHz*(dullHz/brightHz)**clamp(d/dullMeters,0,1);
  return {gain,cutoff};
}
// Listener axes from the pilot's yaw and pitch (sim convention: forward = (sin yaw cos pitch, sin pitch, cos yaw cos pitch),
// right = (cos yaw, 0, -sin yaw)).
export function listenerBasis({yaw=0,pitch=0}={}){
  const cp=Math.cos(pitch),sp=Math.sin(pitch),cy=Math.cos(yaw),sy=Math.sin(yaw);
  return {forward:{x:sy*cp,y:sp,z:cy*cp},right:{x:cy,y:0,z:-sy}};
}
export const maxPan=.85;
// Full spatial description of a world sound: distance rule + pan from the bearing relative to the camera.
// A sound behind the listener is also dulled (up to -45% cutoff) as a front/back cue.
export function spatialize(listener,source,{ref,reach}){
  const dx=source.x-listener.x,dy=(source.y??0)-(listener.y??0),dz=source.z-listener.z;
  const distance=Math.hypot(dx,dy,dz);
  const rule=distanceRule(distance,ref,reach);
  let pan=0,behind=0;
  if(distance>.5){
    const {forward,right}=listenerBasis(listener);
    pan=clamp((dx*right.x+dy*right.y+dz*right.z)/distance,-1,1)*maxPan;
    behind=Math.max(0,-(dx*forward.x+dy*forward.y+dz*forward.z)/distance);
  }
  return {distance,gain:rule.gain,cutoff:rule.cutoff*(1-.45*behind),pan};
}
export const ownSpace=Object.freeze({distance:0,gain:1,cutoff:22000,pan:0});
// A sharp early reflection for bright shots, a later body echo for dark ones.
// Fold it into the same cached high shelf pass before loudness matching.
export function shadeShot(wave,rate,db){
  const out=new Float32Array(wave.length),amount=dbToGain(db)-1,alpha=1-Math.exp(-2*Math.PI*1200/rate);
  const lag=Math.round(rate*(db>0?.016:.058)),reflection=db>0?-.21:.35;
  let body=0;
  for(let i=0;i<wave.length;i++){
    body+=alpha*(wave[i]-body);
    out[i]=wave[i]+amount*(wave[i]-body)+(i>=lag?wave[i-lag]*reflection:0);
  }
  return out;
}
// +-3% playback rate, +-1.5 dB per play. `random` returns 0..1.
export function variation(random=Math.random){
  return {rate:1+(random()*2-1)*.03,gainDb:(random()*2-1)*1.5};
}
// Pan law compensation: Web Audio's StereoPannerNode is equal-power (-3 dB per side at centre). The targets are
// dual-mono, so every voice is boosted by sqrt(2), making a centred voice identical to dual-mono.
export const panCompensation=Math.SQRT2;

// ---------------------------------------------------------------------------------------------------------
// Verification of measured levels against the targets (used by the automated test on the measurement output)
// ---------------------------------------------------------------------------------------------------------
export const tolerance=1.5;
export function withinTarget(measured,target,tol=tolerance){return Math.abs(measured-target)<=tol;}

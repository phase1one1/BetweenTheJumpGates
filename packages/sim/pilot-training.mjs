// Pure catalogue and allocation rules. No saved or fitted objects are mutated.
export const DOGFIGHT_SECONDS=Object.freeze([6,8,9.5,10.5,11]);
export const COLD_DRIFT_SECONDS=Object.freeze([2,2.5,3,3.5,4]);
export const PILOT_TRAINING_ACTIVE_BONUSES=Object.freeze({secondWindSpeed:.25,secondWindDrain:.33,meditation:.33,shieldTransferCharge:.50,shieldTransferConversion:Object.freeze([.24,.28,.32,.36,.40])});
export const PILOT_TRAINING_ACTIVE_RULES=Object.freeze({secondWind:Object.freeze({duration:6,cooldown:15}),dogfightAssist:Object.freeze({cooldown:45}),focusedMeditation:Object.freeze({duration:7,cooldown:60}),coldDrift:Object.freeze({cooldown:20}),shieldTransfer:Object.freeze({duration:2,cooldown:5})});
const paths = [
  ['beam','Weapons engineering',['Beam alignment','Long focus','Coherent light'],[.50,.18,.35]],
  ['gun','Weapons engineering',['Pulse timing','Mass driver handling','Close assault'],[.15,.18,.25]],
  ['missile','Weapons engineering',['Extended range','Advanced guidance','Warhead specialist'],[.25,.33,.25]],
  ['charge','Reactor engineering',['Capacitor banks','Power conditioning','Reserve circuit'],[.25,.12,.13]],
  ['shield','Reactor engineering',['Shield tuning','Field recovery','Emergency field'],[.20,.16,.17]],
  ['drive','Rocket engineering',['Drive calibration','Cruise tuning','Pursuit thrust'],[.20,.12,.13]],
  ['jets','Rocket engineering',['Lateral jets','Retro thrust','Vector reversal'],[.20,.15,.13]],
  ['veteran','Piloting',['Flight control','Inertial mastery','Ace pilot'],[.20,.25,.13]],
  ['cargo','Piloting',['Cargo Stowage'],[.25]],
  ['mass','Piloting',['Load Distribution'],[.10]],
  ['breach','Piloting',['Breach Specialist'],[.10]],
  ['prize','Piloting',['Prize Crew'],[.50]],
  ['active','Piloting',['Second Wind','Dogfight Assist','Focused Meditation'],[PILOT_TRAINING_ACTIVE_BONUSES.secondWindSpeed,0,PILOT_TRAINING_ACTIVE_BONUSES.meditation]],
  ['cold','Rocket engineering',['Cold Drift'],[0]],
  ['transfer','Reactor engineering',['Shield Transfer'],[PILOT_TRAINING_ACTIVE_BONUSES.shieldTransferConversion.at(-1)]]
];
const activePaths=new Set(['active','cold','transfer']);
const pathNames=['Beam optics','Projectile guns','Missile systems','Capacitors','Shield power','Main drive','Thrusters','Veteran pilot','Cargo','Fitting mass','Boarding operations','Boarding operations','Active techniques','Active technique','Active technique'];
const descriptions=[
  ['Your beams keep their full damage out to a longer range, never past the reach of the gun.','Stretch the outer beam falloff band and maximum reach.','Recover a fraction of beam damage lost to distance.'],
  ['Reduce pulse shot interval. It does not affect beam-type guns such as the Lumen pulse laser.','Shorten kinetic shot interval.','Increase pulse and kinetic damage within 25% of range; the bonus fades to zero at 50%.'],
  ['Increase missile travel range.','Increase missile turn rate.','Increase missile damage.'],
  ['Increase maximum stored charge.','Reduce energy weapon costs, up to 25% combined.','Further reduce energy weapon costs below 25% charge, up to 25% combined.'],
  ['Increase shield capacity.','Increase shield recharge per unit of power.','Add recharge below 30% shields, up to 33% total.'],
  ['Increase powered forward acceleration.','Increase sustained forward speed.','Add forward acceleration above half rated speed, up to 33% total.'],
  ['Increase strafe and lift acceleration.','Increase powered braking, up to 25% combined.','Add lateral thrust when reversing sideways motion, up to 33% total.'],
  ['Improve manual pitch, yaw and roll response.','Improve lateral drift correction and braking; braking caps at 25% combined.','Add manual turn response above 70% rated speed, up to 33% total.'],
  ['You and each hired escort gain at least one crate if cargo space remains after conversions.'],
  ['Raise the fitting limit based on the original hull allowance. Equipment and ammunition keep their full weight.'],
  ['Add percentage points to Board & Loot chance, up to 95%. Does not affect hijacking.'],
  ['Increase hijack chance relative to its base, up to 15% before the target class penalty. Does not affect loot.'],
  [`Engage forward overdrive for ${PILOT_TRAINING_ACTIVE_RULES.secondWind.duration} seconds, with up to +${100*PILOT_TRAINING_ACTIVE_BONUSES.secondWindSpeed}% top speed and less charge spent. Cooldown ${PILOT_TRAINING_ACTIVE_RULES.secondWind.cooldown} seconds.`,`Give the flight computer one pass behind a selected hostile fighter. Cooldown ${PILOT_TRAINING_ACTIVE_RULES.dogfightAssist.cooldown} seconds.`,`Strengthen existing aim assistance for ${PILOT_TRAINING_ACTIVE_RULES.focusedMeditation.duration} seconds, within its normal limits. Cooldown ${PILOT_TRAINING_ACTIVE_RULES.focusedMeditation.cooldown} seconds.`],
  [`Cut the drive and coast. Guided missiles chase the spot where your drive went cold. You can still turn and fire. Cooldown ${PILOT_TRAINING_ACTIVE_RULES.coldDrift.cooldown} seconds.`],
  [`Pour half your capacitor into the shields over ${PILOT_TRAINING_ACTIVE_RULES.shieldTransfer.duration} seconds, even under fire. Your energy guns hold fire while it flows. A bigger capacitor gives more shield. Ready again after ${PILOT_TRAINING_ACTIVE_RULES.shieldTransfer.cooldown} seconds.`]
];
export const PILOT_TRAINING_SKILLS = Object.freeze(paths.flatMap(([path,discipline,names,maxima],p) => names.map((name,i) => Object.freeze({
  id:`${path}-${i+1}`, name, path, pathName:pathNames[p], description:descriptions[p][i], discipline, depth:i+1, gate:[2,10,25][i], maximum:maxima[i], active:activePaths.has(path),...(path==='veteran'&&i===1?{brakingMaximum:.15}:{})
}))));
const byId = new Map(PILOT_TRAINING_SKILLS.map(skill => [skill.id,skill]));
export const PILOT_TRAINING_RANK_FACTORS = Object.freeze([0,.30,.55,.75,.90,1]);
export const PILOT_TRAINING_MAX_LEVEL=40;
export const PILOT_TRAINING_PREREQUISITE_RANK=1;
const xpThresholds=Array.from({length:PILOT_TRAINING_MAX_LEVEL},(_,steps)=>steps*(52+steps-1));
export const pilotTrainingXpForLevel=level=>xpThresholds[level-1];
export function pilotTrainingLevel(xp) {
  return Number.isFinite(xp)&&xp>=0?1+xpThresholds.findLastIndex(threshold=>xp>=threshold):1;
}
// Whole builds are validated, including previously purchased ranks after a refund.
export function validatePilotTrainingRanks(ranks, level) {
  const errors=[];
  if (!Number.isInteger(level) || level<1 || level>40) errors.push({id:null,code:'level'});
  if (!ranks || typeof ranks!=='object' || Array.isArray(ranks)) return {ok:false,errors:[...errors,{id:null,code:'ranks'}],spent:0,available:0};
  let spent=0;
  for (const [id,rank] of Object.entries(ranks)) {
    if (!byId.has(id)) { errors.push({id,code:'unknown'}); continue; }
    if (!Number.isInteger(rank) || rank<0 || rank>5) { errors.push({id,code:'rank'}); continue; }
    spent+=rank;
    const skill=byId.get(id);
    if (rank && level<skill.gate+rank-1) errors.push({id,code:'gate'});
    const parent=`${skill.path}-${skill.depth-1}`;
    if (rank && skill.depth>1 && !(Object.hasOwn(ranks,parent) && Number.isInteger(ranks[parent]) && ranks[parent]>=PILOT_TRAINING_PREREQUISITE_RANK && ranks[parent]<=5)) errors.push({id,code:'prerequisite'});
  }
  const finals=new Map();
  for (const skill of PILOT_TRAINING_SKILLS) if (skill.depth===3 && Object.hasOwn(ranks,skill.id) && Number.isInteger(ranks[skill.id]) && ranks[skill.id]>0 && ranks[skill.id]<=5) {
    if (finals.has(skill.discipline)) errors.push({id:skill.id,code:'specialty'});
    else finals.set(skill.discipline,skill.id);
  }
  const available=Number.isInteger(level) ? level-1-spent : 0;
  if (available<0) errors.push({id:null,code:'overspend'});
  return {ok:errors.length===0,errors,spent,available};
}

// Invalid persisted values contribute nothing. Allocation validation belongs at the boundary.
function value(ranks,id,key='maximum') {
  const rank=ranks && Object.hasOwn(ranks,id) ? ranks[id] : 0, skill=byId.get(id);
  return Number.isInteger(rank) && rank>=0 && rank<=5 ? (skill[key]??0)*PILOT_TRAINING_RANK_FACTORS[rank] : 0;
}
export function trainingCapacity(ranks) {
  return {cargo:value(ranks,'cargo-1'),mass:value(ranks,'mass-1')};
}
// Round per ship after hold conversion and plating. Crew contracts always
// retain the original hold, including after training changes and save reloads.
export function trainedHoldCapacity(base,ranks){
  const bonus=value(ranks,'cargo-1');
  return bonus && base>0 ? base+Math.max(1,Math.round(base*bonus)) : base;
}
const cap = (...parts) => Math.min(.25,parts.reduce((a,b)=>a+b,0));
const cap33 = (...parts) => Math.min(.33,parts.reduce((a,b)=>a+b,0));
// Context fractions are ratios of current to maximum. Missing/invalid context never activates a conditional effect.
export function derivePilotTrainingEffects(ranks, context={}) {
  const v=id=>value(ranks,id);
  const ratio=(n)=>Number.isFinite(n) ? Math.max(0,n) : null;
  const speed=ratio(context.speedRatio), charge=ratio(context.chargeRatio), shield=ratio(context.shieldRatio), distance=ratio(context.rangeRatio);
  const close=distance===null ? 0 : Math.max(0,Math.min(1,(.5-distance)/.25));
  return {
    beamFullRange:Math.min(byId.get('beam-1').maximum,v('beam-1')), beamRange:cap(v('beam-2')), beamFalloffRecovery:v('beam-3'),
    pulseIntervalReduction:cap(v('gun-1')), kineticIntervalReduction:cap(v('gun-2')), closeDamage:cap(v('gun-3')*close),
    missileRange:cap(v('missile-1')), missileTurnRate:cap33(v('missile-2')), missileDamage:cap(v('missile-3')),
    capacitor:cap(v('charge-1')), energyCostReduction:cap(v('charge-2'),charge!==null && charge<.25?v('charge-3'):0),
    shieldCapacity:cap(v('shield-1')), shieldRecharge:cap33(v('shield-2'),shield!==null && shield<.30?v('shield-3'):0),
    forwardAcceleration:cap33(v('drive-1'),speed!==null && speed>.5?v('drive-3'):0), forwardSpeed:cap(v('drive-2')),
    lateralAcceleration:cap33(v('jets-1'),context.reversingLateral===true?v('jets-3'):0),
    braking:cap(v('jets-2'),value(ranks,'veteran-2','brakingMaximum')), driftCorrection:cap(v('veteran-2')),
    turnResponse:cap33(v('veteran-1'),speed!==null && speed>.7?v('veteran-3'):0)
  };
}

// Apply to a per-shot copy after item affixes. Context.kind must be explicitly
// classified by the caller as beam, pulse, kinetic or missile. Set energyWeapon
// for other energy-consuming weapons. Range damage is handled after falloff.
export const pilotTrainingWeaponKind=w=>w.primitive==='guided_projectile'?'missile':w.primitive==='beam'?'beam':w.ammo||['impact','penetrator'].includes(w.damageType)?'kinetic':'pulse';
export function applyPilotTrainingWeapon(weapon, ranks, context={}) {
  if (!weapon) return weapon;
  const e=derivePilotTrainingEffects(ranks,context), result={...weapon};
  const scale=(key,multiplier)=>{if (Number.isFinite(result[key])) result[key]*=multiplier;};
  if (context.kind==='beam') {
    const originalRange=result.range;
    scale('range',1+e.beamRange);
    if (e.beamRange && Number.isFinite(result.falloffRange)) result.falloffRange*=1+e.beamRange;
    // Never past the knee of a two-step curve (damageAtRange needs fullRange below falloffRange), nor past the fitted range.
    if (e.beamFullRange && Number.isFinite(result.fullRange) && Number.isFinite(originalRange)) result.fullRange=Math.max(result.fullRange,
      Math.min(originalRange,result.falloffRange??originalRange,result.fullRange*(1+e.beamFullRange)));
  }
  if (context.kind==='pulse') scale('cooldown',1-e.pulseIntervalReduction);
  if (context.kind==='kinetic') scale('cooldown',1-e.kineticIntervalReduction);
  if (context.kind==='missile') { scale('range',1+e.missileRange); scale('turnRate',1+e.missileTurnRate); scale('damage',1+e.missileDamage); }
  if (context.kind==='beam' || context.kind==='pulse' || context.energyWeapon===true) scale('energyCost',1-e.energyCostReduction);
  return result;
}
// Apply after the ordinary damageAtRange calculation, preserving its curve.
export function pilotTrainingDamageAtRange(damage, baseDamage, ranks, context={}) {
  if (!Number.isFinite(damage) || !Number.isFinite(baseDamage)) return damage;
  const e=derivePilotTrainingEffects(ranks,context);
  if (context.kind==='beam') return Math.min(baseDamage,damage+Math.max(0,baseDamage-damage)*e.beamFalloffRecovery);
  if (context.kind==='pulse' || context.kind==='kinetic') return damage*(1+e.closeDamage);
  return damage;
}

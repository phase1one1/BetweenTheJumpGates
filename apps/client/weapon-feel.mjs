// Pure scaling rules for weapon presentation (Release C). Everything here is
// client-only and deterministic: a weapon definition goes in, a presentation
// signature comes out. Scene, audio and camera code read the signature; nothing
// here touches the simulation.

export const weaponClassNames=['pulse','particle','plasma','laser','particleBeam','capitalBeam','coil','railgun','missile','minigun'];

const clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v));
const lerp=(a,b,t)=>a+(b-a)*t;

// Class bias on top of raw damage: a charged slug or a capital battery
// presents heavier than its damage number alone.
const massBias={pulse:1,particle:1,plasma:1.1,laser:1,particleBeam:1,capitalBeam:1.25,coil:1.25,railgun:1.5,missile:1.05,minigun:.6};

export function weaponClass(weapon){
  if(!weapon)return 'pulse';
  switch(weapon.primitive){
    case 'guided_projectile':return 'missile';
    case 'burst_projectile':return 'minigun';
    case 'charged_projectile':return weapon.damage>=60 ? 'railgun' : 'coil';
    case 'beam':
      if(weapon.damageType==='particle')return 'particleBeam';
      return weapon.cooldown>=2.5 ? 'capitalBeam' : 'laser';
    default:
      if(weapon.damageType==='thermal')return 'pulse';
      if(weapon.damageType==='blast'||weapon.damageType==='nuclear')return 'plasma';
      if(weapon.damageType==='impact'||weapon.damageType==='penetrator')return 'coil';
      return 'particle';
  }
}

// 0..1 presentation mass: saturating in damage, so a railgun (80) is near the
// top, a Rapier (8) is a light tick, and no class can exceed 1.
export function weaponMass(weapon){
  const damage=Math.max(1,weapon?.damage??12);
  return clamp(damage/(damage+40)*(massBias[weaponClass(weapon)]??1),.08,1);
}

function parseColor(hex){
  const text=String(hex??'#ffc579').replace('#','');
  const v=parseInt(text.length===3?text.split('').map(c=>c+c).join(''):text.padEnd(6,'0').slice(0,6),16);
  return [(v>>16&255)/255,(v>>8&255)/255,(v&255)/255];
}

/** Linear 0..1 rgb of a '#rrggbb' colour (the signature fire looks name their colours this way). */
export const colorOf=parseColor;

export const cameraLimits={maxShakeAngle:.016,maxFovKick:.055,maxTrauma:1};

// The visual and audio signature of one shot. `m` is the presentation mass.
export function shotSignature(weapon){
  const cls=weaponClass(weapon),m=weaponMass(weapon),rgb=parseColor(weapon?.color);
  const heavy=m>=.45;
  const plume={
    jet:lerp(1.2,10,m**1.15),            // forward plasma jet length, metres
    flash:lerp(.9,7.5,m),                // muzzle flash diameter, metres
    ring:heavy||cls==='capitalBeam' ? lerp(2.5,6.8,m) : 0, // shock ring diameter
    haze:lerp(.12,1,m**1.1),             // lingering ionised haze, seconds
    sparks:Math.round(lerp(3,26,m)),
    glow:lerp(.35,1.35,m),               // additive intensity
    light:{intensity:lerp(.6,5,m**1.2),range:lerp(18,120,m),seconds:lerp(.07,.28,m)},
  };
  if(cls==='missile'){plume.ring=0;plume.jet*=.7;plume.haze*=.8;}
  if(cls==='minigun'){plume.ring=0;plume.light.intensity*=.3;plume.jet*=.6;}
  const trauma=clamp(m**2.2*(cls==='minigun'?.2:1),0,.95);
  const camera={trauma,fov:cameraLimits.maxFovKick*trauma,seconds:lerp(.12,.5,m)};
  return {cls,mass:m,color:rgb,plume,camera,level:lerp(.35,1.15,m)};
}

// Muzzle flash bloom layers (play-test 2026-11-25: the first values were about twice as wide and clipped to
// white at the mounts). Sizes are multiples of plume.flash; `mix` is how far the tint is pushed toward white,
// `alpha` caps the additive strength so a core never saturates on its own.
export const flashBloom={
  core:{size0:.15,size1:.275,alpha:.55,mix:.45},
  halo:{size0:.275,size1:.475,alpha:.4},
  haze:{size0:.2,size1:.5,alpha:.16},
};

// Scale a signature's plume for the quality setting. 'low' keeps the readable
// flash and a short jet, and drops haze, ring and light.
export function plumeForQuality(plume,quality){
  if(quality==='medium')return {...plume,sparks:Math.round(plume.sparks*.6),haze:plume.haze*.7,light:{...plume.light,intensity:plume.light.intensity*.6}};
  if(quality!=='low')return plume;
  return {...plume,ring:0,haze:0,sparks:Math.min(plume.sparks,6),light:{...plume.light,intensity:0},glow:plume.glow*.7};
}

// Add one shot's impulse to a camera trauma/FOV state. Always bounded.
export function addCameraImpulse(state,signature,enabled=true){
  if(!enabled)return state;
  const {camera}=signature;
  return {
    trauma:Math.min(cameraLimits.maxTrauma,(state.trauma??0)+camera.trauma),
    fov:Math.min(cameraLimits.maxFovKick,Math.max(state.fov??0,camera.fov)),
    seconds:Math.max(state.seconds??0,camera.seconds),
  };
}

// Decay trauma and FOV; returns camera offsets for this frame.
export function stepCameraFeel(state,dt,time){
  const rate=1/Math.max(.08,state.seconds||.2);
  const trauma=Math.max(0,state.trauma-dt*rate*2.2);
  const fov=Math.max(0,state.fov*Math.exp(-dt*rate*5));
  const shake=trauma*trauma*cameraLimits.maxShakeAngle;
  const offsets={
    yaw:shake*(Math.sin(time*61.3)+.5*Math.sin(time*113.7+1.3)),
    pitch:shake*(Math.sin(time*53.1+2.1)+.5*Math.sin(time*127.9)),
    roll:shake*.6*Math.sin(time*47.7+.7),
    fov,
  };
  return {state:{trauma,fov,seconds:state.seconds},offsets};
}

// Which weapon a charge whine belongs to: pitch sweeps with charge progress.
export function chargeWhine(cls,progress){
  const p=clamp(progress,0,1);
  if(cls==='railgun')return {hz:300*(2400/300)**p,gain:.07+.16*p};
  if(cls==='coil')return {hz:150*(900/150)**p,gain:.05+.1*p};
  return {hz:65+210*p,gain:.12+.08*p};
}

// ---------------------------------------------------------------------------------------------------------------
// Weapon feel, round two (2026-11-26): contrails, hit feedback, recoil, scars and explosions.
// Everything below is a pure rule: no Babylon objects, no simulation state.
// ---------------------------------------------------------------------------------------------------------------

export const vfxQualityNames=['low','medium','high'];

// Fixed particle budgets per quality. `trail` is the live-particle limit of the contrail pool (the pool is allocated once at
// its largest size); `lifeScale` shortens every lingering effect; `debris`, `scar` and `crackle` scale the optional layers.
export const effectBudgets={
  low:{glow:768,trail:256,lifeScale:.5,debris:0,scar:0,crackle:0,ripple:false,secondaries:0,farMuzzles:4},
  medium:{glow:1280,trail:768,lifeScale:.75,debris:.5,scar:.5,crackle:.5,ripple:true,secondaries:1,farMuzzles:8},
  high:{glow:2048,trail:1536,lifeScale:1,debris:1,scar:1,crackle:1,ripple:true,secondaries:2,farMuzzles:12},
};
export const effectBudget=quality=>effectBudgets[quality]??effectBudgets.high;

// Contrail look per weapon class, or null when the class leaves no trail. Colours are linear 0..1 rgb; `width0`/`width1` are
// metres at birth and death; `spacing` is the longest gap between pieces on one frame; `breakup` is how much of the trail
// flickers out as it ages (0 solid, 1 fully ragged).
const trailLooks={
  railgun:{life:1.45,width0:.9,width1:4.6,alpha:.85,fade:1.1,breakup:.6,spacing:6,color:[.3,.6,1],end:[.1,.24,.95],wisps:.45,
    halo:{life:1.45,width0:2.2,width1:9,alpha:.34,color:[.22,.5,1],end:[.08,.18,.8]},
    core:{life:.6,width0:.45,width1:1.3,alpha:1,color:[.9,.96,1],end:[.45,.75,1]}},
  // The coilgun is the same look at about 40 percent strength.
  coil:{life:.55,width0:.4,width1:1.9,alpha:.5,fade:1.2,breakup:.45,spacing:6,color:[.3,.6,1],end:[.1,.24,.95],wisps:.18,
    halo:{life:.55,width0:.9,width1:3.6,alpha:.14,color:[.22,.5,1],end:[.08,.18,.8]},
    core:{life:.24,width0:.18,width1:.52,alpha:.7,color:[.9,.96,1],end:[.45,.75,1]}},
  missile:{life:1.9,width0:.5,width1:2.5,alpha:.2,fade:1.1,breakup:.5,spacing:3,color:[1,.72,.4],end:[.34,.38,.46],core:null},
};
// A weapon Unique's own trail (signatureFx.trail, content/loot/signature-fx.json) replaces or adds to its class look.
const signatureTrailBase={fade:1.1,breakup:.4,spacing:5,wisps:0,halo:null,core:null};
export function trailProfile(weapon,quality='high'){
  const own=weapon?.signatureFx?.trail;
  const look=own?{...signatureTrailBase,...trailLooks[weaponClass(weapon)],...own}:trailLooks[weaponClass(weapon)];
  if(!look)return null;
  const budget=effectBudget(quality);
  if(!(budget.trail>0))return null;
  const scale=budget.lifeScale;
  const scaled=part=>part&&{...part,life:part.life*scale};
  return {...look,life:look.life*scale,core:scaled(look.core),halo:scaled(look.halo),alpha:quality==='low'?look.alpha*.6:look.alpha};
}

// Contrails and blasts widen with distance from the camera so they still read at 300-800 m: 1 up close, at most `max` far away.
export const viewScale=(distance,max=5,per=140)=>clamp(1+Math.max(0,distance||0)/per,1,max);

// How to cut a flown segment into pieces: at most `limit` per call, each long enough to meet the next, so a fast slug on a slow
// frame still leaves a continuous line without an unbounded number of particles.
export function trailPieces(distance,spacing,limit=10){
  if(!(distance>0))return {count:0,length:0};
  const count=Math.min(limit,Math.max(1,Math.ceil(distance/Math.max(.5,spacing))));
  return {count,length:distance/count};
}

// Molten cooling of a beam scar over its life (t 0..1): white-hot, orange, dull red, then nothing.
export const scarSeconds=4.5;
export function scarColor(t){
  const k=clamp(t,0,1);
  const stops=[[0,[1,.96,.8]],[.12,[1,.7,.28]],[.45,[.95,.34,.08]],[.8,[.42,.1,.04]],[1,[.12,.04,.02]]];
  for(let i=1;i<stops.length;i++){
    if(k<=stops[i][0]){
      const [a,ca]=stops[i-1],[b,cb]=stops[i],f=(k-a)/(b-a);
      return ca.map((c,n)=>lerp(c,cb[n],f));
    }
  }
  return stops.at(-1)[1];
}

// Rail and coil collars heat on firing and cool over about half a second. Returns 0..1.
export function barrelHeat(age,seconds=.55){
  if(!(age>=0))return 0;
  return clamp(Math.exp(-age/seconds*3.2)*(age<.02?age/.02:1),0,1);
}

// Per-ring flash delays (seconds) for a coilgun muzzle: the rings light in turn, front to back along the bore, in about 80 ms.
export function coilRingDelays(rings=4,total=.08){
  const n=Math.max(1,Math.round(rings));
  return Array.from({length:n},(_,i)=>n===1?0:total*i/(n-1));
}

// A missile's slight guidance weave: two small lateral offsets (metres) that wander with age and a per-missile seed.
// It is visual only, bounded by `amplitude`, and fades in over the first half second so the launch stays on the bore line.
export function missileWeave(age,seed=0,amplitude=.28){
  const ramp=clamp(age/.5,0,1),a=amplitude*ramp;
  return {side:a*Math.sin(age*7.3+seed*1.9),lift:a*.7*Math.sin(age*5.1+seed*3.3+1.1)};
}

// Ship-model recoil: a bounded backwards impulse (metres) that a spring returns to rest. Heavier weapons kick harder.
export const recoilLimits={maxOffset:.32,maxPitch:.012};
export function addRecoil(state,signature,enabled=true){
  if(!enabled || !signature)return state;
  const kick=signature.mass**1.6*.34*(signature.cls==='minigun'?.3:1);
  return {offset:Math.min(recoilLimits.maxOffset,(state.offset??0)+kick),speed:state.speed??0,pitch:state.pitch??0};
}
export function stepRecoil(state,dt){
  // Slightly under-damped spring back to rest; stable for any frame time (dt is capped at a quarter second).
  const step=Math.min(dt,.25),stiffness=180,damping=2*Math.sqrt(stiffness)*.9;
  const speed=(state.speed??0)+(-stiffness*state.offset-damping*(state.speed??0))*step;
  const offset=clamp(state.offset+speed*step,-recoilLimits.maxOffset,recoilLimits.maxOffset);
  if(Math.abs(offset)<1e-4 && Math.abs(speed)<1e-3)return {offset:0,speed:0,pitch:0};
  return {offset,speed,pitch:recoilLimits.maxPitch*offset/recoilLimits.maxOffset};
}

// Hit feedback. `weapon` is the weapon definition of the hit, or undefined. Returns what the crosshair and HUD should show.
//   kind: 'kill' (the target was destroyed), 'hit' (own shot landed), 'incoming' (the pilot was hit), 'none'.
//   strength 0..1: shield hits read lighter than hull hits, a missile or slug heavier than a pulse.
const marksNothing=new Set(['mineral','fracture','unarmed','blast','part']);
export function classifyHit(hit,localId,weapon){
  if(!hit || marksNothing.has(hit.layer))return {kind:'none',strength:0};
  const mass=weapon?weaponMass(weapon):.3;
  const layerWeight={shield:.55,armor:.85,hull:1,destruction:1}[hit.layer]??.7;
  const strength=clamp(.25+mass*.75*layerWeight,.15,1);
  if(hit.targetId===localId)return {kind:'incoming',strength,layer:hit.layer};
  if(hit.ownerId!==localId)return {kind:'none',strength:0};
  if(hit.layer==='destruction' && !String(hit.targetId).startsWith('missile-'))return {kind:'kill',strength:1,layer:hit.layer};
  return {kind:'hit',strength,layer:hit.layer};
}

// Camera trauma (0..1) for being hit, scaled by the weapon's damage and the layer it struck. Capped below a full-screen shake.
export function incomingTrauma(weapon,layer){
  const damage=Math.max(1,weapon?.damage??12);
  const weight={shield:.45,armor:.8,hull:1,destruction:1}[layer]??.6;
  return clamp(damage/(damage+60)*weight*1.1,.04,.6);
}

// Explosion plan for a destroyed hull of the given radius: how long it glows, how wide its shock ring is, and when and where
// delayed secondary blasts go off (offsets in radii from the centre). Deterministic for a given id, bounded by the quality.
export function explosionPlan(radius,id=0,quality='high'){
  const budget=effectBudget(quality),size=Math.max(2,radius??6);
  const out={glowSeconds:lerp(1.2,3.4,clamp(size/40,0,1))*budget.lifeScale,ringSize:size*3.2,secondaries:[]};
  const wanted=size>=14?budget.secondaries:size>=7?Math.min(1,budget.secondaries):0;
  for(let i=0;i<wanted;i++){
    const a=Math.sin((id+1)*12.9898+i*78.233)*43758.5453,f=a-Math.floor(a);
    const b=Math.sin((id+1)*39.3468+i*11.135)*24634.6345,g=b-Math.floor(b);
    out.secondaries.push({delay:.22+.3*i+.2*f,offset:[(f-.5)*1.1,(g-.5)*.8,f*g-.25],size:size*(.7+.35*i)});
  }
  return out;
}

// Area blast (an ammunition `blast` radius in metres, for example a nuclear warhead): a white-hot flash, a fireball that fills the
// radius, a shock ring that expands out to it and a long ember glow. Driven only by the radius, so any area blast looks right.
// Deterministic for a given id and bounded by the quality like the hull explosion it extends.
export function areaBlastPlan(radius,id=0,quality='high',empRadius){
  const budget=effectBudget(quality),size=Math.max(20,radius??100);
  const base=explosionPlan(size*.3,id,quality);
  const plan={size,flashSeconds:.28,fireSeconds:1.5*budget.lifeScale,glowSeconds:Math.max(base.glowSeconds,4.2*budget.lifeScale),
    ringSize:size*2,ringSeconds:1.7*budget.lifeScale,rings:budget.ripple?3:1,secondaries:base.secondaries};
  // Only a Distant Bell EMP burst carries this second radius. Keep the wave
  // on Low as well, since it marks an effect beyond the ordinary blast.
  if(Number.isFinite(empRadius)&&empRadius>size){
    plan.empRing={s0:size*.3,s1:Math.min(empRadius,size*2)*2,life:plan.ringSeconds,
      r:.03,g:.38,b:1,r2:.04,g2:.18,b2:1,a:1,fade:.75};
  }
  return plan;
}

// Sparks travelling along a particle beam: how many to spawn this frame, bounded by quality and a hard ceiling.
export function crackleCount(length,dt,quality='high',random=Math.random){
  const rate=Math.min(60,length/18)*effectBudget(quality).crackle;
  const expected=rate*Math.min(dt,.1),whole=Math.floor(expected);
  return Math.min(6,whole+(random()<expected-whole?1:0));
}

// The 3D shield shell lights only on a shield hit. Strength and life scale with the weapon's presentation mass; Low keeps a
// plain flash without the energy pattern. Returns null for hull and armour hits (and for shields that are down).
export function shellFlash(weapon,layer,quality='high'){
  if(layer!=='shield')return null;
  const m=weaponMass(weapon);
  return {strength:clamp(.55+m*.9,.55,1.4),life:.3+.2*m,pattern:quality!=='low'};
}

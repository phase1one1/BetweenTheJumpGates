import test from 'node:test';
import assert from 'node:assert/strict';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {FreeCamera} from '@babylonjs/core/Cameras/freeCamera.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {ammunition,weapons} from '../../packages/sim/flight-content.mjs';
import {createWeaponDischarge} from './weapon-discharge.js';
import {
  addRecoil,areaBlastPlan,barrelHeat,classifyHit,coilRingDelays,crackleCount,effectBudget,effectBudgets,explosionPlan,incomingTrauma,
  missileWeave,shellFlash,viewScale,recoilLimits,scarColor,scarSeconds,shotSignature,stepRecoil,trailPieces,trailProfile,vfxQualityNames,weaponClass,
} from './weapon-feel.mjs';
import {loadFeelSettings,saveFeelSettings,vfxQualities} from './feel-settings.mjs';

test('quality names include Low, Medium and High, with budgets that rise',()=>{
  assert.deepEqual(vfxQualityNames,['low','medium','high']);
  assert.deepEqual(vfxQualities,vfxQualityNames);
  for(const key of ['glow','trail','lifeScale','debris','scar','crackle','farMuzzles'])
    assert.ok(effectBudgets.low[key]<=effectBudgets.medium[key] && effectBudgets.medium[key]<=effectBudgets.high[key],key);
  assert.equal(effectBudget('nonsense'),effectBudgets.high);
  // The contrail pool is allocated at 1536 particles; no quality may ask for more.
  for(const quality of vfxQualityNames)assert.ok(effectBudget(quality).trail<=1536);
});

test('remote flash uses the existing discharge pool and leaves local light priority intact',t=>{
  const engine=new NullEngine({renderWidth:1280,renderHeight:720}),scene=new Scene(engine);
  const ctx={fillRect(){},createRadialGradient:()=>({addColorStop(){}}),
    createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){}};
  engine.createCanvas=(width,height)=>({width,height,getContext:()=>ctx});
  const camera=new FreeCamera('flight',Vector3.Zero(),scene);
  scene.activeCamera=camera;
  t.after(()=>{scene.dispose();engine.dispose();});
  const discharge=createWeaponDischarge(scene,{quality:'low'}),muzzle=new Vector3(0,0,5000),dir=new Vector3(0,0,1);
  discharge.fire(weapons.pulse,muzzle,dir,{distance:5000,muzzleKnown:false});
  discharge.fire(weapons.pulse,muzzle,dir,{distance:7000});
  discharge.fire(weapons.pulse,new Vector3(0,0,-5000),dir,{distance:5000});
  assert.equal(discharge.liveParticles,0);
  for(let i=0;i<20;i++)discharge.fire(weapons.pulse,muzzle,dir,{distance:5000});
  assert.equal(discharge.liveParticles,effectBudget('low').farMuzzles);
  discharge.frame(.04,camera);
  assert.ok(scene.getMeshByName('weapon discharge glow').isEnabled());
  assert.equal(discharge.spillStats.active,false);
  discharge.setQuality('high');
  discharge.explode(muzzle,12,1);
  discharge.frame(.04,camera);
  assert.equal(discharge.spillStats.kind,'reactor');
  discharge.fire(weapons.pulse,new Vector3(0,0,30),dir,{own:true});
  discharge.frame(.01,camera);
  assert.equal(discharge.spillStats.kind,'weapon');
  discharge.explode(muzzle,12,2);
  discharge.frame(.01,camera);
  assert.equal(discharge.spillStats.kind,'weapon');
  assert.equal(scene.lights.length,1);
});

test('the quality setting round-trips Medium and rejects unknown values',()=>{
  const store=new Map();
  saveFeelSettings((k,v)=>store.set(k,v),{quality:'medium',cameraMotion:true});
  assert.equal(loadFeelSettings(k=>store.get(k)).quality,'medium');
  assert.equal(loadFeelSettings(()=> 'ultra').quality,'high');
});

test('railgun leaves a long blue contrail, coilgun a shorter fainter one, missiles smoke, pulses none',()=>{
  const rail=trailProfile(weapons.tungstenRail),coil=trailProfile(weapons.rail),missile=trailProfile(weapons.heavyGuided);
  assert.ok(rail && coil && missile);
  assert.ok(rail.life>=1&&rail.life<=1.5,'railgun lingers about 1-1.5 s');
  assert.ok(coil.life>=.3&&coil.life<=.6,'coilgun about half a second');
  assert.ok(coil.alpha<rail.alpha,'coilgun fainter');
  assert.ok(rail.width1>rail.width0*4,'widens');
  assert.ok(rail.breakup>0,'breaks up');
  for(const p of [rail,coil]){const [r,g,b]=p.color;assert.ok(b>r && b>=g,'blue-dominant');}
  assert.ok(missile.life>1.5,'missile smoke persists');
  assert.equal(trailProfile(weapons.pulse),null);
  assert.equal(trailProfile(weapons.lumen),null);
});

test('trail life shrinks with quality and Low keeps only a short faint streak',()=>{
  const high=trailProfile(weapons.tungstenRail,'high'),medium=trailProfile(weapons.tungstenRail,'medium'),low=trailProfile(weapons.tungstenRail,'low');
  assert.ok(low.life<medium.life && medium.life<high.life);
  assert.ok(low.alpha<high.alpha);
});

test('trailPieces is bounded and leaves no gaps',()=>{
  assert.deepEqual(trailPieces(0,6),{count:0,length:0});
  assert.deepEqual(trailPieces(-3,6),{count:0,length:0});
  const slow=trailPieces(5,6),fast=trailPieces(4100/20,6,10);
  assert.equal(slow.count,1);
  assert.equal(fast.count,10,'capped');
  assert.ok(Math.abs(fast.length*fast.count-4100/20)<1e-9,'pieces cover the whole segment');
  assert.ok(trailPieces(1e9,6,4).count<=4);
});

test('scar cooling runs from white-hot to a dull ember and stays in range',()=>{
  const hot=scarColor(0),mid=scarColor(.4),cold=scarColor(1);
  assert.ok(hot[0]>.9 && hot[1]>.9,'starts near white');
  assert.ok(mid[0]>mid[2] && mid[1]<hot[1],'orange in the middle');
  assert.ok(cold[0]<.2,'ends dull');
  for(const t of [-1,0,.25,.5,.75,1,2])for(const c of scarColor(t))assert.ok(c>=0&&c<=1);
  assert.ok(scarSeconds>=3,'cools over several seconds');
});

test('barrel heat flares, then cools to nothing in about half a second',()=>{
  assert.equal(barrelHeat(-1),0);
  assert.equal(barrelHeat(Infinity),0);
  assert.ok(barrelHeat(.03)>.7);
  assert.ok(barrelHeat(.1)>barrelHeat(.3) && barrelHeat(.3)>barrelHeat(.55));
  assert.ok(barrelHeat(.55)<.2 && barrelHeat(1.2)<.02);
});

test('coil rings fire in sequence, front to back, inside about 80 ms',()=>{
  const delays=coilRingDelays(4);
  assert.equal(delays.length,4);
  assert.equal(delays[0],0);
  assert.ok(delays.every((d,i)=>i===0||d>delays[i-1]));
  assert.ok(Math.abs(delays.at(-1)-.08)<1e-9);
  assert.deepEqual(coilRingDelays(1),[0]);
});

test('missile weave is small, smooth, and starts at zero',()=>{
  const start=missileWeave(0,3);assert.equal(Math.abs(start.side),0);assert.equal(Math.abs(start.lift),0);
  let peak=0;
  for(let t=0;t<6;t+=.01){const w=missileWeave(t,7);peak=Math.max(peak,Math.abs(w.side),Math.abs(w.lift));}
  assert.ok(peak<=.28+1e-9 && peak>.1);
  assert.notDeepEqual(missileWeave(2,1),missileWeave(2,2),'each missile wanders differently');
});

test('recoil is bounded, heavier weapons kick harder, and the spring settles',()=>{
  const rail=shotSignature(weapons.tungstenRail),pulse=shotSignature(weapons.pulse),gun=shotSignature(weapons.minigunPointDefense);
  let state={offset:0,speed:0};
  const light=addRecoil(state,pulse),heavy=addRecoil(state,rail),small=addRecoil(state,gun);
  assert.ok(heavy.offset>light.offset && light.offset>small.offset);
  assert.equal(addRecoil(state,rail,false),state,'reduced motion adds nothing');
  let big=state;for(let i=0;i<50;i++)big=addRecoil(big,rail);
  assert.ok(big.offset<=recoilLimits.maxOffset+1e-9,'bounded under rapid fire');
  let settle=heavy,peak=0,steps=0;
  while((settle.offset||settle.speed)&&steps<600){settle=stepRecoil(settle,1/60);peak=Math.max(peak,Math.abs(settle.offset));steps++;}
  assert.ok(steps<600,'settles within 10 s');
  assert.ok(peak<=recoilLimits.maxOffset+1e-9);
  assert.deepEqual(stepRecoil({offset:.2,speed:0},10).offset<=recoilLimits.maxOffset,true,'a huge frame time stays stable');
});

test('hit feedback separates hit, kill, incoming and nothing',()=>{
  const pulse=weapons.pulse,rail=weapons.tungstenRail;
  assert.equal(classifyHit({ownerId:'me',targetId:'ai',layer:'hull'},'me',pulse).kind,'hit');
  assert.equal(classifyHit({ownerId:'me',targetId:'ai',layer:'destruction'},'me',pulse).kind,'kill');
  assert.equal(classifyHit({ownerId:'me',targetId:'missile-4',layer:'destruction'},'me',pulse).kind,'hit','an intercepted missile is a hit, not a kill');
  assert.equal(classifyHit({ownerId:'ai',targetId:'me',layer:'shield'},'me',pulse).kind,'incoming');
  assert.equal(classifyHit({ownerId:'ai',targetId:'other',layer:'hull'},'me',pulse).kind,'none');
  assert.equal(classifyHit({ownerId:'me',targetId:'rock',layer:'mineral'},'me',pulse).kind,'none');
  assert.equal(classifyHit(undefined,'me',pulse).kind,'none');
  const shield=classifyHit({ownerId:'me',targetId:'ai',layer:'shield'},'me',rail).strength;
  const hull=classifyHit({ownerId:'me',targetId:'ai',layer:'hull'},'me',rail).strength;
  assert.ok(hull>shield,'shield hits read lighter');
  for(const layer of ['shield','armor','hull','destruction'])for(const w of Object.values(weapons)){
    const {strength}=classifyHit({ownerId:'me',targetId:'ai',layer},'me',w);
    assert.ok(strength>=.15&&strength<=1);
  }
});

test('incoming hit trauma scales with damage and layer and never reaches a full shake',()=>{
  assert.ok(incomingTrauma(weapons.tungstenRail,'hull')>incomingTrauma(weapons.pulse,'hull'));
  assert.ok(incomingTrauma(weapons.pulse,'hull')>incomingTrauma(weapons.pulse,'shield'));
  for(const w of Object.values(weapons))for(const layer of ['shield','armor','hull','destruction','x']){
    const t=incomingTrauma(w,layer);assert.ok(t>=.04&&t<=.6,w.name+' '+layer+' '+t);
  }
  assert.ok(incomingTrauma(undefined,undefined)>0);
});

test('explosion plans are deterministic, bounded, and big ships get delayed secondaries',()=>{
  assert.deepEqual(explosionPlan(30,5),explosionPlan(30,5));
  const small=explosionPlan(4,1),mid=explosionPlan(9,1),big=explosionPlan(30,1);
  assert.equal(small.secondaries.length,0);
  assert.equal(mid.secondaries.length,1);
  assert.equal(big.secondaries.length,2);
  assert.ok(big.glowSeconds>small.glowSeconds && big.ringSize>small.ringSize);
  assert.ok(big.secondaries.every(s=>s.delay>.2 && s.delay<1.2),'secondary blasts follow the first by a fraction of a second');
  assert.equal(explosionPlan(30,1,'low').secondaries.length,0);
  assert.equal(explosionPlan(30,1,'medium').secondaries.length,1);
  assert.ok(explosionPlan(30,1,'low').glowSeconds<big.glowSeconds);
  assert.ok(Number.isFinite(explosionPlan(undefined).ringSize));
});

test('area blast plan fills the radius, is deterministic, scales with it and respects the quality budget',()=>{
  assert.deepEqual(areaBlastPlan(500,3),areaBlastPlan(500,3));
  const nuke=areaBlastPlan(500,1),small=areaBlastPlan(100,1);
  assert.equal(nuke.size,500);
  assert.ok(nuke.ringSize>=1000,'the shock ring reaches the blast radius (diameter 2 x radius)');
  assert.ok(nuke.ringSize>small.ringSize && nuke.glowSeconds>=small.glowSeconds);
  assert.ok(nuke.glowSeconds>explosionPlan(40,1).glowSeconds,'longer glow than a ship explosion');
  assert.equal(nuke.secondaries.length,2);
  assert.equal(areaBlastPlan(500,1,'low').secondaries.length,0);
  assert.equal(areaBlastPlan(500,1,'low').rings,1);
  assert.equal(nuke.rings,3);
  assert.ok(areaBlastPlan(500,1,'low').fireSeconds<nuke.fireSeconds);
  assert.ok(Number.isFinite(areaBlastPlan(undefined).ringSize));
  assert.equal(classifyHit({layer:'blast',ownerId:'a'},'a',undefined).kind,'none');
});

test('Distant Bell adds a larger blue wave at every quality without changing the Anvil blast',()=>{
  const {radius}=ammunition.heavyMissile.blast;
  for(const quality of vfxQualityNames){
    const ordinary=areaBlastPlan(radius,3,quality);
    const {empRing,...blast}=areaBlastPlan(radius,3,quality,2*radius);
    assert.deepEqual(blast,ordinary);
    assert.equal(ordinary.empRing,undefined);
    assert.ok(empRing.s0<ordinary.ringSize && empRing.s1===2*ordinary.ringSize);
    assert.ok(empRing.life>ordinary.flashSeconds && empRing.life<ordinary.glowSeconds);
    assert.ok(empRing.b>empRing.g && empRing.g>empRing.r && empRing.b2>empRing.g2);
    for(const bad of [0,NaN,Infinity,-1])assert.deepEqual(areaBlastPlan(radius,3,quality,bad),ordinary);
  }
});

test('beam crackle is bounded and off on Low',()=>{
  let most=0;for(let i=0;i<200;i++)most=Math.max(most,crackleCount(2000,.1,'high',()=>.999));
  assert.ok(most<=6);
  assert.equal(crackleCount(2000,.1,'low',()=>0),0);
  assert.ok(crackleCount(2000,.016,'high',()=>0)>=0);
  assert.ok(crackleCount(900,.05,'high',()=>.0)>=crackleCount(900,.05,'medium',()=>.0));
});

test('only the intended classes trail',()=>{
  // A weapon Unique may carry its own trail (signatureFx.trail); every other weapon follows its class.
  const trailing=Object.entries(weapons).filter(([,w])=>!w.signatureFx&&trailProfile(w)).map(([,w])=>weaponClass(w));
  assert.ok(trailing.length>0);
  assert.ok(trailing.every(c=>['railgun','coil','missile'].includes(c)));
  for(const w of Object.values(weapons).filter(w=>w.signatureFx))assert.equal(!!trailProfile(w),!!w.signatureFx.trail||['railgun','coil','missile'].includes(weaponClass(w)));
});

test('shield shell flashes only on shield hits, scales with the weapon, and drops the pattern on Low',()=>{
  assert.equal(shellFlash(weapons.pulse,'hull'),null);
  assert.equal(shellFlash(weapons.pulse,'armor'),null);
  const light=shellFlash(weapons.rapier,'shield'),heavy=shellFlash(weapons.tungstenRail,'shield');
  assert.ok(heavy.strength>light.strength && heavy.life>light.life);
  assert.ok(heavy.life>=.3&&heavy.life<=.5);
  assert.equal(shellFlash(weapons.pulse,'shield','low').pattern,false);
  assert.equal(shellFlash(weapons.pulse,'shield','high').pattern,true);
  assert.equal(viewScale(0),1);
  assert.ok(viewScale(500)>3 && viewScale(1e6)===5);
});

test('the railgun contrail has a halo and wisps, and the coilgun is a fainter version',()=>{
  const rail=trailProfile(weapons.tungstenRail),coil=trailProfile(weapons.rail);
  assert.ok(rail.halo.width1>rail.width1 && rail.wisps>coil.wisps);
  assert.ok(coil.halo.alpha<rail.halo.alpha*.6 && coil.width1<rail.width1*.6);
  assert.equal(trailProfile(weapons.tungstenRail,'low').halo.life<rail.halo.life,true);
});

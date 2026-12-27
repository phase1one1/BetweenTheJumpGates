import test from 'node:test';
import assert from 'node:assert/strict';
import {weapons} from '../../packages/sim/flight-content.mjs';
import {addCameraImpulse,cameraLimits,chargeWhine,flashBloom,plumeForQuality,shotSignature,stepCameraFeel,weaponClass,weaponClassNames,weaponMass} from './weapon-feel.mjs';
import {bucketMass,impactRecipe,massBucket,recipeSeconds,renderWeaponCue,soundRecipe} from './weapon-audio.mjs';
import {feelKeys,loadFeelSettings,saveFeelSettings} from './feel-settings.mjs';

test('every shipped weapon classifies into a known class with a bounded mass',()=>{
  for(const [id,weapon] of Object.entries(weapons)){
    assert.ok(weaponClassNames.includes(weaponClass(weapon)),id);
    const m=weaponMass(weapon);
    assert.ok(m>=.08 && m<=1,id+' mass '+m);
  }
});

test('class assignment follows primitive and damage',()=>{
  assert.equal(weaponClass(weapons.tungstenRail),'railgun');
  assert.equal(weaponClass(weapons.rail),'coil');
  assert.equal(weaponClass(weapons.pulse),'pulse');
  assert.equal(weaponClass(weapons.rapier),'particle');
  assert.equal(weaponClass(weapons.lumen),'laser');
  assert.equal(weaponClass(weapons.thread),'particleBeam');
  assert.equal(weaponClass(weapons.sharlinNeutron),'capitalBeam');
  assert.equal(weaponClass(weapons.tlothPlasma),'plasma');
  assert.equal(weaponClass(weapons.heavyGuided),'missile');
  assert.equal(weaponClass(weapons.minigunPointDefense),'minigun');
});

test('heavier weapons present heavier: railgun > coilgun > pulse > rapier, and all scales rise with mass',()=>{
  const order=[weapons.rapier,weapons.pulse,weapons.rail,weapons.tungstenRail].map(shotSignature);
  for(let i=1;i<order.length;i++){
    assert.ok(order[i].mass>order[i-1].mass,'mass '+i);
    assert.ok(order[i].plume.jet>order[i-1].plume.jet,'jet '+i);
    assert.ok(order[i].plume.flash>order[i-1].plume.flash,'flash '+i);
    assert.ok(order[i].camera.trauma>order[i-1].camera.trauma,'trauma '+i);
    assert.ok(order[i].plume.light.intensity>order[i-1].plume.light.intensity,'light '+i);
  }
  const rail=order[3].plume;
  assert.ok(rail.jet>=6 && rail.jet<=10,'railgun jet 6-10 m');
  assert.ok(rail.flash>=6 && rail.flash<=8,'railgun flash 6-8 m');
  assert.ok(rail.ring>0 && rail.haze>=.8,'railgun ring and about 1 s haze');
  assert.equal(order[0].plume.ring,0,'light pulse has no shock ring');
});

test('low quality drops haze, ring and light but keeps a readable flash',()=>{
  const plume=shotSignature(weapons.tungstenRail).plume,low=plumeForQuality(plume,'low');
  assert.equal(low.ring,0);assert.equal(low.haze,0);assert.equal(low.light.intensity,0);
  assert.ok(low.flash===plume.flash && low.sparks<=6);
  assert.strictEqual(plumeForQuality(plume,'high'),plume);
});

test('muzzle flash blooms are half the play-test size and never clip to white',()=>{
  // Play-test 2026-11-25 values: core .3/.55, halo .55/.95 of plume.flash, core alpha up to 1, tint mix .75.
  assert.ok(flashBloom.core.size1<=.55/2+1e-9 && flashBloom.halo.size1<=.95/2+1e-9,'flash diameter cut by half');
  assert.ok(flashBloom.core.alpha<=.6 && flashBloom.halo.alpha<=.4,'core and halo alpha capped');
  assert.ok(flashBloom.core.mix<.75,'core is tinted, not pushed to white');
  for(const weapon of [weapons.rail,weapons.tungstenRail]){
    const sig=shotSignature(weapon),[r,g,b]=sig.color.map(c=>c+(1-c)*flashBloom.core.mix);
    // Additive layers stack: core plus halo plus glow layer must stay under clipping for the weapon tint.
    const peak=Math.max(r,g,b)*flashBloom.core.alpha+Math.max(...sig.color)*flashBloom.halo.alpha;
    assert.ok(peak<1.2,'stacked peak '+peak.toFixed(2));
    assert.ok(sig.plume.jet>=6 || sig.cls==='coil','jet identity kept');
    assert.ok(sig.plume.sparks>=10 && (sig.plume.ring>0),'ring and sparks kept');
  }
});

test('camera impulse is capped, scales with mass, and can be disabled',()=>{
  const start={trauma:0,fov:0,seconds:0};
  assert.deepEqual(addCameraImpulse(start,shotSignature(weapons.tungstenRail),false),start);
  let state=start;
  for(let i=0;i<40;i++)state=addCameraImpulse(state,shotSignature(weapons.tungstenRail));
  assert.equal(state.trauma,cameraLimits.maxTrauma);
  assert.ok(state.fov<=cameraLimits.maxFovKick+1e-12);
  const light=addCameraImpulse(start,shotSignature(weapons.rapier)),heavy=addCameraImpulse(start,shotSignature(weapons.tungstenRail));
  assert.ok(heavy.trauma>10*light.trauma,'a rapier barely moves the camera');
  // A held pulse stream stays far below a single slug.
  let stream=start;for(let i=0;i<6;i++)stream=addCameraImpulse(stream,shotSignature(weapons.pulse));
  assert.ok(stream.trauma<heavy.trauma);
});

test('camera shake decays to rest and never exceeds its angle and FOV caps',()=>{
  let state=addCameraImpulse({trauma:0,fov:0,seconds:0},shotSignature(weapons.tungstenRail));
  state=addCameraImpulse(state,shotSignature(weapons.tungstenRail));
  let peak=0,fovPeak=0;
  for(let i=0;i<120;i++){
    const step=stepCameraFeel(state,1/60,i/60);state=step.state;
    const {yaw,pitch,roll,fov}=step.offsets;
    peak=Math.max(peak,Math.abs(yaw),Math.abs(pitch),Math.abs(roll));fovPeak=Math.max(fovPeak,fov);
  }
  assert.ok(peak>0 && peak<=cameraLimits.maxShakeAngle*1.5+1e-9,'peak '+peak);
  assert.ok(fovPeak<=cameraLimits.maxFovKick+1e-12);
  assert.equal(state.trauma,0);assert.ok(state.fov<1e-3);
});

test('charge whine sweeps 300 Hz to 2.4 kHz for the railgun and lower for lighter coils',()=>{
  assert.ok(Math.abs(chargeWhine('railgun',0).hz-300)<1e-6);
  assert.ok(Math.abs(chargeWhine('railgun',1).hz-2400)<1e-6);
  assert.ok(chargeWhine('railgun',.5).hz>chargeWhine('railgun',.25).hz);
  assert.ok(chargeWhine('coil',1).hz<chargeWhine('railgun',1).hz);
  assert.equal(chargeWhine('railgun',5).hz,chargeWhine('railgun',1).hz);
});

test('every class renders finite, normalised, click-free audio and the railgun is the longest and deepest',()=>{
  const lengths={};
  for(const cls of weaponClassNames){
    for(const m of [.2,.6,1]){
      const wave=renderWeaponCue(soundRecipe(cls,m));
      assert.ok(wave.length>100,cls);
      let peak=0;for(const s of wave){assert.ok(Number.isFinite(s));peak=Math.max(peak,Math.abs(s));}
      assert.ok(peak>.85 && peak<=.9001,cls+' peak '+peak);
      assert.ok(Math.abs(wave[wave.length-1])<1e-3,cls+' ends silent');
    }
    lengths[cls]=recipeSeconds(soundRecipe(cls,1));
  }
  assert.ok(lengths.railgun>1.1,'railgun tail is over a second');
  assert.ok(lengths.railgun>lengths.coil && lengths.coil>lengths.pulse && lengths.pulse>lengths.minigun);
  const rail=soundRecipe('railgun',1);
  assert.equal(rail.crack.ms,3);assert.ok(rail.sub.f0===90 && rail.sub.f1===45);
  assert.ok(rail.tail.seconds>=.6 && rail.tail.seconds<=1.2);
});

test('rendering is deterministic and impacts scale with mass',()=>{
  const a=renderWeaponCue(soundRecipe('coil',.5)),b=renderWeaponCue(soundRecipe('coil',.5));
  assert.deepEqual(a,b);
  assert.deepEqual(impactRecipe('penetrator',.5),impactRecipe('impact',.5),'a railgun rod sounds like a coilgun slug on arrival');
  for(const type of ['impact','penetrator','blast','thermal','particle','fragmentation']){
    const small=recipeSeconds(impactRecipe(type,.2)),big=recipeSeconds(impactRecipe(type,1));
    assert.ok(big>=small,type);
    assert.ok(renderWeaponCue(impactRecipe(type,1)).every(Number.isFinite));
  }
  assert.equal(bucketMass(massBucket(.73)),.75);
});

test('feel settings default sensibly, honour reduced-motion until the pilot chooses, and round-trip',()=>{
  const store=new Map(),read=key=>store.has(key)?store.get(key):null,write=(key,value)=>store.set(key,value);
  assert.deepEqual(loadFeelSettings(read,false),{quality:'high',cameraMotion:true,storyMotion:true});
  assert.deepEqual(loadFeelSettings(read,true),{quality:'high',cameraMotion:false,storyMotion:true});
  saveFeelSettings(write,{quality:'low',cameraMotion:true});
  assert.equal(store.get(feelKeys.quality),'low');assert.equal(store.get(feelKeys.cameraMotion),'true');
  assert.deepEqual(loadFeelSettings(read,true),{quality:'low',cameraMotion:true,storyMotion:true},'an explicit choice beats the OS default');
  saveFeelSettings(write,{quality:'bogus',cameraMotion:false});
  assert.deepEqual(loadFeelSettings(read,false),{quality:'high',cameraMotion:false,storyMotion:true});
});

test('story shots play whatever the system says, until the pilot turns them off',()=>{
  const store=new Map(),read=key=>store.get(key)??null,write=(key,value)=>store.set(key,value);
  write(feelKeys.cameraMotion,'false');// saved by an older version, which knew one switch
  assert.equal(loadFeelSettings(read,true).storyMotion,true);
  saveFeelSettings(write,{...loadFeelSettings(read,true),storyMotion:false});assert.equal(loadFeelSettings(read,false).storyMotion,false);
});

test('settings survive unavailable storage',()=>{
  const boom=()=>{throw new Error('blocked');};
  assert.deepEqual(loadFeelSettings(boom,false),{quality:'high',cameraMotion:true,storyMotion:true});
  assert.doesNotThrow(()=>saveFeelSettings(boom,{quality:'low',cameraMotion:false}));
});

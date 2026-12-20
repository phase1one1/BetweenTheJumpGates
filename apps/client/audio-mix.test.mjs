import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {weapons} from '../../packages/sim/flight-content.mjs';
import {weaponClass,weaponMass} from './weapon-feel.mjs';
import {massBucket,bucketMass,renderWeaponCue,soundRecipe,renderBeamHum} from './weapon-audio.mjs';
import {
  categories,busGainDb,distanceRule,eventSpec,explosionClasses,fireTier,hitTarget,hitTier,kWeightCoefficients,levelWithCeiling,
  listenerBasis,loudnessM,peakDb,resample48k,soundEvents,spatialize,targets,variation,withinTarget,worldRefs,worldReach,
  engineThrustExponent,collisionTarget,dbToGain,tolerance,ownSpace,
} from './audio-mix.mjs';
import {ceilingCurve,limiterSettings} from './audio-stage.js';
import {createSoundEngine} from './audio-engine.js';
import {driveResponse} from './drive-response.mjs';
import {createWeaponVoices} from './weapon-voices.js';
import {soundTestCatalog,coveredEvents} from './sound-test.mjs';
import {renderBlastWarning,renderDryFire} from './action-audio.js';

const sine=(hz,rate,seconds,amplitude=1)=>Float32Array.from({length:Math.round(rate*seconds)},(_,i)=>amplitude*Math.sin(2*Math.PI*hz*i/rate));
const near=(actual,expected,tol,label)=>assert.ok(Math.abs(actual-expected)<=tol,`${label}: ${actual} vs ${expected} (+-${tol})`);

test('K-weighting matches the BS.1770 reference coefficients at 48 kHz',()=>{
  const [shelf,high]=kWeightCoefficients(48000);
  near(shelf.b[0],1.53512485958697,1e-9,'shelf b0');near(shelf.b[1],-2.69169618940638,1e-9,'shelf b1');near(shelf.a[1],-1.69065929318241,1e-9,'shelf a1');
  near(high.a[1],-1.99004745483398,1e-9,'highpass a1');near(high.a[2],.99007225036621,1e-9,'highpass a2');
});

test('a full-scale 1 kHz sine reads about 0 LUFS dual-mono, at any sample rate, and level maths is linear',()=>{
  near(loudnessM(sine(1000,48000,1),48000),0,.15,'48 kHz');
  near(loudnessM(sine(1000,22050,1),22050),0,.2,'22.05 kHz');
  near(loudnessM(sine(1000,48000,1,.1),48000),-20,.15,'-20 dB');
  near(peakDb(sine(1000,48000,.1,.5)),-6.02,.01,'peak');
  assert.equal(resample48k(sine(1000,48000,.1),48000).wave.length,4800);
});

test('levelWithCeiling lands a spiky recording on its LUFS-M target without exceeding the peak ceiling',()=>{
  const rate=44100,wave=new Float32Array(rate);
  let seed=5;for(let i=0;i<wave.length;i++){seed=(Math.imul(1664525,seed)+1013904223)>>>0;wave[i]=(seed/2147483648-1)*Math.exp(-i/rate*18);}
  wave[200]=1;
  const out=levelWithCeiling(wave,rate,-16,-3);
  near(loudnessM(out,rate),-16,.4,'level');
  assert.ok(peakDb(out)<=-2.99,'peak '+peakDb(out));
});

test('every weapon fire voice, once levelled, reads its tier target; heavy is louder than medium than light',()=>{
  const seen=new Map();
  for(const weapon of Object.values(weapons)){
    if(weapon.pointDefense)continue;
    const cls=weaponClass(weapon),bucket=massBucket(weaponMass(weapon)),key=cls+':'+bucket;
    if(seen.has(key))continue;
    const tier=fireTier(cls,bucket);
    const wave=levelWithCeiling(renderWeaponCue(soundRecipe(cls,bucketMass(bucket)),22050,17),22050,targets.fire[tier]);
    seen.set(key,tier);
    near(loudnessM(wave,22050),targets.fire[tier],.5,'fire '+key);
    assert.ok(peakDb(wave)<=-2.99,key+' peak '+peakDb(wave));
  }
  assert.ok(new Set(seen.values()).size===3,'all three tiers are used');
  assert.ok(targets.fire.heavy>targets.fire.medium && targets.fire.medium>targets.fire.light);
});

test('the mix ordering: explosions loudest, weapons by class, alarms above engines, UI quietest',()=>{
  const {explosion,fire,hitYou,hitOut,alarm,engine,ui,gate}=targets;
  assert.ok(explosion.capital>explosion.heavy && explosion.heavy>explosion.medium && explosion.medium>explosion.light);
  assert.ok(explosion.capital>fire.heavy+3,'capital explosion clearly above heavy fire');
  assert.ok(explosion.light<=fire.heavy+3);
  for(const tier of ['heavy','medium','light']){
    assert.ok(hitYou[tier]>hitOut[tier],'being hit is louder than hitting: '+tier);
    near(hitYou[tier]-hitOut[tier],4,.01,'hit pair gap');
    assert.ok(hitTarget(tier,'you')>hitTarget(tier,'near'));
  }
  assert.ok(hitYou.heavy>hitYou.medium && hitYou.medium>hitYou.light);
  assert.ok(alarm.hostile>alarm.blast && alarm.blast>alarm.scan && alarm.scan>engine.full,'alarms cut through the engine');
  assert.ok(alarm.hostile>fire.light && alarm.blast>engine.full);
  assert.ok(engine.full<fire.light-5,'engine well below weapons');
  assert.ok(gate.charge>gate.insertion && gate.primeStaged>gate.primeFar);
  for(const [id,level] of Object.entries(ui))assert.ok(level>=-34 && level<=-26,id+' '+level);
  near(engineThrustExponent,.664,.01,'thrust exponent');
  near(20*Math.log10(.5**engineThrustExponent),engine.half-engine.full,.01,'half thrust');
  assert.ok(collisionTarget(0)<collisionTarget(200));
});

test('one distance rule: monotonic, floored at -30 dB, silent past the reach, duller with distance',()=>{
  let last=2,lastCut=Infinity;
  for(const d of [0,10,60,320,1000,2500,3000]){
    const rule=distanceRule(d,60,3000);
    assert.ok(rule.gain<=last+1e-12 && rule.cutoff<=lastCut+1e-9);last=rule.gain;lastCut=rule.cutoff;
  }
  assert.equal(distanceRule(0,60).gain,1);
  near(distanceRule(60,60).gain,.5,1e-9,'6 dB at the reference distance');
  near(20*Math.log10(distanceRule(2900,60,3000).gain),-30,.01,'floor');
  assert.equal(distanceRule(5000,60,3000).gain,0);
  assert.ok(distanceRule(0,60).cutoff>=17999 && distanceRule(3500,60,9000).cutoff<=701);
  // Other ships' fire is now audible beyond the old 320 m cut.
  assert.ok(distanceRule(500,worldRefs.weapon,worldReach.weapon).gain>0.02);
  // A destroyed ship 400 m away drops 5 to 7 LU below your own destruction.
  for(const cls of explosionClasses){
    const drop=-20*Math.log10(distanceRule(400,worldRefs.explosion[cls],worldReach.explosion).gain);
    assert.ok(drop>4.5 && drop<7.5,cls+' '+drop);
  }
});

test('panning follows the bearing relative to the camera, and behind is duller than ahead',()=>{
  const listener={x:0,y:0,z:0,yaw:0,pitch:0},opts={ref:60,reach:3000};
  const right=spatialize(listener,{x:100,y:0,z:0},opts),left=spatialize(listener,{x:-100,y:0,z:0},opts);
  const ahead=spatialize(listener,{x:0,y:0,z:100},opts),behind=spatialize(listener,{x:0,y:0,z:-100},opts);
  assert.ok(right.pan>.8 && left.pan<-.8 && Math.abs(ahead.pan)<1e-9 && Math.abs(behind.pan)<1e-9);
  assert.ok(behind.cutoff<ahead.cutoff*.6 && ahead.gain===behind.gain);
  // Turning the camera right (yaw +90 degrees) puts a source that was ahead on the left.
  const turned=spatialize({...listener,yaw:Math.PI/2},{x:0,y:0,z:100},opts);
  assert.ok(turned.pan<-.8);
  const basis=listenerBasis({yaw:Math.PI/2});
  near(basis.forward.x,1,1e-9,'forward');near(basis.right.z,-1,1e-9,'right');
  assert.equal(spatialize(listener,{x:0,y:0,z:0},opts).pan,0);
});

test('variation stays within +-3% pitch and +-1.5 dB',()=>{
  for(const r of [0,.25,.5,.75,1]){
    const v=variation(()=>r);
    assert.ok(Math.abs(v.rate-1)<=.03+1e-12 && Math.abs(v.gainDb)<=1.5+1e-12);
  }
  assert.deepEqual(variation(()=>.5),{rate:1,gainDb:0});
});

// Use the real registry, weapon catalogue and levelling path. The clock advances on buffer creation
// and scheduling so a cold cache exposes layers accidentally scheduled on separate clock reads.
function soundRig(files){
  const played=[],rate=48000;
  const clip=sine(320,rate,.2),edge=sine(4800,rate,.2);
  for(let i=0;i<clip.length;i++)clip[i]+=.4*edge[i];
  const samples=new Map(files.map(name=>[name,{wave:clip,rate}]));
  const context={state:'running',currentTime:0,createBuffer(channels,length,sampleRate){
    this.currentTime+=.002;
    return {sampleRate,copyToChannel(wave){this.wave=wave;}};
  }};
  const stage={play(buffer,options){played.push({buffer,...options});context.currentTime+=.001;}};
  const options={random:()=>.5},engine=createSoundEngine(context,stage,samples,options);
  return {played,context,engine,voices:createWeaponVoices(context,stage,engine,options)};
}

test('shield contacts rotate the click against the field while reusing both buffers',()=>{
  const {engine,played,context}=soundRig(['impact_shield_hit','shield']);
  const play=(mode='you',vary=true)=>{
    context.currentTime+=.1;
    const id='hit.layer.shield.medium.'+mode;
    assert.ok(engine.canPlay(id));
    assert.ok(engine.play(id,{vary}));
    assert.equal(engine.play(id),false);
    assert.equal(played.length,2);
    const [click,field]=played.splice(0);
    for(const part of [click,field]){
      assert.equal(part.category,'impact');
      assert.equal(part.background,mode==='near');
    }
    assert.ok(field.when>=click.when);
    return {click:click.buffer,field:field.buffer,interval:field.rate/click.rate,balance:field.gain/click.gain};
  };
  const initial=play();
  assert.equal(play('near').interval,initial.interval);
  assert.deepEqual(play('you',false),initial);
  const heard=[initial];
  for(let i=0;i<8;i++){
    const next=play();
    assert.equal(next.click,initial.click);
    assert.equal(next.field,initial.field);
    assert.notEqual(next.interval,heard.at(-1).interval);
    heard.push(next);
  }
  assert.ok(new Set(heard.map(t=>t.interval)).size>=3);
  assert.ok(new Set(heard.map(t=>t.balance)).size>=3);
});

test('recorded events rotate distinct envelopes without reloading or adding playback nodes',()=>{
  for(const [id,count] of [['ui.accepted',2],['gate.insertion',3],['ship.launch',3],['hit.layer.metal.light.you',4],
      ['hit.layer.metal.heavy.out',4],['explosion.light',4],['explosion.heavy',3],['explosion.capital',3]]){
    const spec=eventSpec(id),layers=spec.layers??[spec];
    const {engine,played,context}=soundRig(layers.map(l=>l.source.file).filter(Boolean));
    const take=options=>{
      context.currentTime+=1;
      assert.ok(engine.canPlay(id));
      assert.ok(engine.play(id,options));
      assert.equal(played.length,layers.length);
      assert.equal(engine.cached,layers.length);
      if(spec.gap)assert.ok(!engine.play(id));
      return played.splice(0)[0].contour;
    };
    const first=take(),seen=new Set([JSON.stringify(first)]);
    assert.deepEqual(take({vary:false}),first);
    for(let i=1;i<count;i++)seen.add(JSON.stringify(take()));
    assert.equal(seen.size,count,id);
    assert.deepEqual(take(),first);
  }
});

test('sustained thrust opens the drive then settles without a hull creak or per-frame automation',()=>{
  const changes=[],update=driveResponse();
  const loop={set:mix=>changes.push({...mix})};
  for(let i=0;i<180;i++)update(loop,1,i/30);
  assert.ok(!Object.hasOwn(soundEvents,'ship.creak'));
  assert.ok(changes.length<60);
  assert.ok(changes[0].rate>changes.at(-1).rate);
  const steady=changes.at(-1);
  update(loop,.5,6);
  assert.ok(changes.at(-1).rate<steady.rate && changes.at(-1).cutoff<steady.cutoff);
  update(undefined,0,6.1);
  update(loop,1,7);
  update(undefined,0,7.5);
  update(loop,.5,8.5);
  const count=changes.length;
  update({...loop},.5,8.6);
  assert.equal(changes.length,count+1,'replacement drive starts even at identical throttle');
});

test('a synthesized shield fallback always sounds immediately without a recorded click',()=>{
  const {engine,played,context}=soundRig([]);
  const id='hit.layer.shield.light.out';
  for(let i=0;i<5;i++){
    context.currentTime+=.2;
    assert.ok(engine.play(id));
    const [field]=played.splice(0);
    assert.ok(field.when<=context.currentTime);
    assert.ok(!field.background);
  }
});

test('local and remote fire have separate cooldowns, even at identical gain and on synth fallback',()=>{
  const pd=beam=>Object.keys(weapons).find(id=>weapons[id].pointDefense && (weapons[id].primitive==='beam')===beam);
  for(const [id,files] of [['talon',['weapon_pulse_bolt']],['talon',[]],[pd(true),['pulse']],[pd(false),['weapon_pd_burst']],[pd(false),[]],['rangerFusion',[]]]){
    assert.ok(weapons[id],id);
    const {played,context,voices}=soundRig(files);
    const fire=(own,gain=1)=>voices.fire(weapons[id],{...ownSpace,gain},id,own);
    assert.equal(fire(false),true,id);
    assert.equal(fire(false,.25),false,id+' all remote ships share one cooldown');
    assert.equal(fire(true),true,id+' remote first');
    assert.equal(fire(true),false,id+' the same volley plays once');
    context.currentTime+=.25;
    assert.equal(fire(true),true,id);
    assert.equal(fire(false),true,id+' pilot first');
    assert.equal(played.length,4);
  }
});

for(const [weaponId,clip] of [['talon','weapon_pulse_bolt'],['rail','weapon_coilgun_shot']]){
test(weaponId+' shots rotate bounded timbres at the original tier even at fixed pitch and gain',()=>{
  const {played,context,voices,engine}=soundRig([clip]);
  const gun=weapons[weaponId];
  for(let i=0;i<7;i++){
    assert.ok(voices.fire(gun,ownSpace,weaponId,true));
    context.currentTime+=gun.cooldown;
  }
  const [first,second,third,fourth]=played.map(p=>p.buffer);
  assert.notDeepEqual(first.wave,second.wave);
  assert.notDeepEqual(first.wave,third.wave);
  assert.notDeepEqual(second.wave,third.wave);
  assert.equal(first,fourth);
  assert.equal(engine.cached,3);
  for(const {buffer,rate,gain} of played){
    assert.equal(rate,1);
    assert.equal(gain,1);
    near(loudnessM(buffer.wave,buffer.sampleRate),targets.fire[voices.tierOf(gun)],.2,'shot');
  }
});
}

test('heavy and capital blasts use distinct recordings and share a clock across layers',()=>{
  const {engine,played,context}=soundRig(['explosion_medium','impact_hull_breach','explosion_capital','impact_debris']);
  for(const cls of ['heavy','capital']){
    const id='explosion.'+cls,spec=eventSpec(id);
    assert.ok(engine.play(id,{space:{...ownSpace,pan:-.5}}));
    const [first,...rest]=played.splice(0);
    assert.equal(rest.length,spec.layers.length-1);
    for(const [i,layer] of rest.entries()){
      assert.equal(layer.pan,first.pan);
      assert.equal(layer.rate,first.rate);
      near(layer.when-first.when,spec.layers[i+1].delay??0,1e-8,cls);
    }
    context.currentTime++;
  }
  const primary=cls=>eventSpec('explosion.'+cls).layers[0].source.file;
  assert.notEqual(primary('capital'),primary('heavy'));
  const loading=soundRig(['impact_hull_breach','impact_debris']);
  for(const id of ['explosion.heavy','explosion.capital']){
    assert.equal(loading.engine.canPlay(id),false);
    assert.equal(loading.engine.play(id),false,'keep the reactor fallback while the main clip loads');
  }
  assert.equal(loading.played.length,0);
});

test('customs scan is a separate warning even without the hostile alarm recording',()=>{
  const {engine,played}=soundRig([]);
  assert.ok(engine.play('alarm.scan'));
  assert.equal(played[0].category,'alarm');
  near(loudnessM(played[0].buffer.wave,22050),targets.alarm.scan,.2,'scan');
  assert.notDeepEqual(eventSpec('alarm.hostile').source,eventSpec('alarm.scan').source);
});

test('collision warning: separate missile-lock beeps first, then the hostile alarm, which is louder',()=>{
  const {engine,played}=soundRig(['alarm']);
  assert.ok(engine.play('alarm.missileLock'));
  const [lock]=played.splice(0);
  assert.ok(engine.play('alarm.collision'));
  const beeps=played.splice(0);
  assert.equal(beeps.length,3);
  const rate=beeps[0].buffer.sampleRate,start=beeps[0].when,sum=new Float32Array(rate);
  for(const [i,beep] of beeps.entries()){
    assert.equal(beep.category,'alarm');
    assert.equal(beep.buffer.wave.length,lock.buffer.wave.length,'the missile-lock beep');
    if(i)assert.ok(beep.when-beeps[i-1].when>beep.buffer.wave.length/rate,'a gap between beeps');
    const offset=Math.round((beep.when-start)*rate);
    for(const [n,v] of beep.buffer.wave.entries())sum[offset+n]+=v*beep.gain;
  }
  assert.ok(engine.play('alarm.hostile'));
  assert.ok(engine.play('alarm.collisionRed'));
  const [hostile,red]=played.splice(0);
  assert.equal(red.buffer,hostile.buffer);
  assert.ok(loudnessM(sum,rate)<loudnessM(red.buffer.wave,red.buffer.sampleRate),'red is louder than amber');
  const unloaded=soundRig([]);
  assert.ok(unloaded.engine.play('alarm.collisionRed'),'still sounds when the recording failed to load');
});

test('jump points and fixed gates share the gate mix and preserve their different clocks',()=>{
  const {engine}=soundRig([]);
  for(const [inbound,outbound,seconds] of [['vortex.arrive','vortex.depart',4],['gate.arrival','gate.charge',3.1]]){
    const a=engine.bufferFor(inbound),b=engine.bufferFor(outbound);
    assert.equal(a,engine.bufferFor(inbound));
    assert.notDeepEqual(a.wave,b.wave);
    for(const sound of [a,b]){
      near(sound.wave.length/sound.sampleRate,seconds,.001,'cue length');
      assert.ok(sound.wave.every(s=>Number.isFinite(s)&&Math.abs(s)<.709));
      near(loudnessM(sound.wave,sound.sampleRate),targets.gate.charge,2,'vortex');
    }
  }
  engine.dispose();
});

test('rupture and jump preparation is silent, bounded and safe when the session ends',()=>{
  const {engine,played}=soundRig(['explosion_medium','impact_debris']);
  const callbacks=new Map();
  const scheduler={
    requestIdleCallback(fn){const id=callbacks.size+1;callbacks.set(id,fn);return id;},
    cancelIdleCallback(id){callbacks.delete(id);},
  };
  engine.prepareRuptures(scheduler);
  engine.prepareRuptures(scheduler);
  assert.equal(callbacks.size,6);
  const [heavy,late]=callbacks.values();
  heavy();
  assert.equal(played.length,0);
  assert.equal(engine.cached,1);
  engine.play('explosion.heavy');
  assert.equal(engine.cached,played.length);
  engine.dispose();
  assert.equal(callbacks.size,0);
  late();
  assert.equal(engine.cached,0);
});

test('the registry is complete: every event has a bus and a target, and the Sound test panel covers every event',()=>{
  for(const [id,spec] of Object.entries(soundEvents)){
    assert.ok(categories.includes(spec.category),id);
    assert.ok(Number.isFinite(spec.target) && spec.target<=-10 && spec.target>=-45,id);
    assert.ok(spec.source || spec.layers,id);
  }
  for(const cls of explosionClasses)assert.equal(eventSpec('explosion.'+cls).category,'explosion');
  assert.equal(eventSpec('hit.layer.metal.heavy.you').target,hitTarget('heavy','you')+targets.hitLayerOffset);
  assert.equal(eventSpec('no.such.event'),undefined);
  for(const name of categories)assert.equal(busGainDb[name],0);
  const covered=coveredEvents(soundTestCatalog());
  for(const id of Object.keys(soundEvents))assert.ok(covered.has(id),'Sound test panel misses '+id);
  for(const cls of explosionClasses)assert.ok(covered.has('explosion.'+cls));
  const rows=soundTestCatalog().flatMap(section=>section.rows);
  for(const id of ['railgun_r1Weapon','omegaLaser'])assert.ok(weapons[id]);
  assert.ok(rows.some(row=>row.descriptor.kind==='beam') && rows.some(row=>row.descriptor.kind==='gateCollapse'));
});

test('the dead sound paths are gone or deliberately wired',()=>{
  const source=readFileSync(new URL('./sample-player.js',import.meta.url),'utf8');
  assert.ok(!/heavyGun/.test(source.replace(/`heavyGun`[^\n]*/,'')),'heavyGun is not loaded');
  assert.ok(soundRecipe('minigun',0).crack.level>0,'the minigun recipe is used for point-defence guns');
  const hum=renderBeamHum(174);
  assert.equal(hum.length,44100);
  near(hum[0],hum[hum.length-1],.15,'the beam hum loops without a seam');
});

test('engine voice follows propulsion tech and hull size (owner decision 2026-11-27)',async()=>{
  const {engineVoiceFor,hasAdvancedPropulsion,rocketClassOf,pitchedLoop,fireSampleEvent,weaponVoiceOverrides}=await import('./audio-mix.mjs');
  const {flightLoadouts}=await import('../../packages/sim/flight-content.mjs');
  // Minbari, Vorlon and Shadow drives hum. Exhaust-driven hulls use their mass class.
  const hulls=new Map(flightLoadouts.map(fit=>[fit.hullId,fit.hull.dryMassKg]));
  for(const [hullId,mass] of hulls){
    const advanced=['flyer','nial','white-star','sharlin','tinashi','torotha',
      'vorlon-fighter','vorlon-transport','shadow-fighter','shadow-scout','shadow-vessel'].includes(hullId);
    assert.equal(hasAdvancedPropulsion(hullId),advanced,hullId);
    assert.equal(engineVoiceFor(hullId,mass),advanced?'engine.loop':'engine.rocket.'+rocketClassOf(mass),hullId);
  }
  assert.equal(engineVoiceFor('meridian',hulls.get('meridian')),'engine.rocket.medium','the Meridian shuttle has an exhaust');
  assert.equal(engineVoiceFor('kestrel',hulls.get('kestrel')),'engine.rocket.light');
  assert.equal(engineVoiceFor('frontier',hulls.get('frontier')),'engine.rocket.heavy');
  for(const hullId of ['vorlon-cruiser','shadow-vessel','sharlin'])assert.equal(engineVoiceFor(hullId,500000),'engine.loop',hullId);
  for(const size of ['light','medium','heavy']){
    const spec=eventSpec('engine.rocket.'+size);
    assert.equal(spec.category,'engine');near(spec.target,targets.engine.full,0,'engine target');
    assert.ok(spec.loop && spec.layers.length>=2);
  }
  // Lighter hulls pitch the thrust higher than heavier ones.
  const pitch=size=>eventSpec('engine.rocket.'+size).layers[0].pitch;
  assert.ok(pitch('light')>pitch('medium') && pitch('medium')>pitch('heavy'));
  const loop=pitchedLoop(sine(100,22050,1),2);
  assert.equal(loop.length,11025);near(loop[0],loop[loop.length-1],.3,'pitched loop stays near-seamless');
  assert.equal(fireSampleEvent('particle',1,'fraziParticle'),'fire.narn');
  assert.equal(fireSampleEvent('particle',1,'rangerFusion'),'fire.fusion');
  assert.equal(fireSampleEvent('particle',1,'rapier'),'fire.particle');
  for(const [id,event] of Object.entries(weaponVoiceOverrides)){
    const weapon=weapons[id],tier=fireTier(weaponClass(weapon),massBucket(weaponMass(weapon)));
    assert.ok(weapon,id);
    assert.equal(eventSpec(event).category,'weapon'+tier[0].toUpperCase()+tier.slice(1));
    near(eventSpec(event).target,targets.fire[tier],0,event);
  }
  assert.ok(eventSpec('fire.fusion').gap>=.1,'one pulse per volley');
});

test('catalogue shots keep distinct faction voices and tier levels without recordings',()=>{
  const {context,voices,played}=soundRig([]);
  const shots={};
  for(const id of ['furyPulse','rapier','fraziParticle','rangerFusion','shadowSlicer','shadowFighterCut','rangerNeutron']){
    const weapon=weapons[id];
    for(let i=0;i<3;i++){
      assert.ok(voices.fire(weapon,ownSpace,id,true),id);
      const {buffer}=played.pop();
      assert.ok(buffer.wave.every(Number.isFinite));
      near(loudnessM(buffer.wave,buffer.sampleRate),targets.fire[voices.tierOf(weapon)],.3,id);
      assert.ok(peakDb(buffer.wave)<=-2.99,id);
      if(!i)shots[id]=buffer;
      context.currentTime++;
    }
  }
  const duration=id=>shots[id].wave.length/shots[id].sampleRate;
  assert.ok(duration('rangerFusion')<duration('furyPulse'));
  assert.ok(duration('furyPulse')<duration('fraziParticle'));
  assert.ok(duration('shadowFighterCut')<duration('shadowSlicer'));
  assert.ok(duration('furyPulse')<weapons.pulse.cooldown);
  assert.equal(new Set(Object.values(shots)).size,Object.keys(shots).length);
});

test('local White Star volley is one pulse even while remote mounts fire, including the elite fit',()=>{
  const {voices,played}=soundRig([]);
  const elite='rangerFusionHead_eWeapon';
  assert.ok(voices.fire(weapons.rangerFusion,ownSpace,'rangerFusion',false));
  assert.ok(voices.fire(weapons[elite],ownSpace,elite,true));
  assert.equal(voices.fire(weapons.rangerFusion,ownSpace,'rangerFusion',true),false);
  assert.equal(played.length,2);
  assert.equal(played[0].buffer,played[1].buffer);
});

test('Narn and fusion voices render a deep, short pulse',async()=>{
  const {narnPulseRecipe,fusionPulseRecipe,renderEngineRumble}=await import('./weapon-audio.mjs');
  const narn=renderWeaponCue(narnPulseRecipe,22050,17),fusion=renderWeaponCue(fusionPulseRecipe,22050,17);
  assert.ok(narn.every(Number.isFinite) && fusion.every(Number.isFinite));
  assert.ok(fusion.length/22050<.2,'fusion is a short pulse');
  assert.ok(narnPulseRecipe.body.f0<=200 && narnPulseRecipe.body.f0/narnPulseRecipe.body.f1<1.6,'little sweep, low body');
  assert.ok(fusionPulseRecipe.body.f0<=200,'deep fusion tone');
  const rumble=renderEngineRumble(22050,4);
  assert.equal(rumble.length,88200);near(rumble[0],rumble[rumble.length-1],.2,'rumble loops without a seam');
});

test('synthesised cues render finite audio',()=>{
  for(const wave of [renderBlastWarning(),renderDryFire()]){
    assert.ok(wave.length>100 && wave.every(Number.isFinite) && peakDb(wave)>-12);
  }
});

test('output stage: ceiling curve is identity below 0.89 and never exceeds -0.3 dBFS; limiter is a real limiter',()=>{
  const curve=ceilingCurve();
  for(const i of [1000,1024,1100]){near(curve[i],-1+2*i/2048,1e-9,'identity region');}
  assert.ok(curve.every(v=>Math.abs(v)<=.9661));
  assert.ok(limiterSettings.ratio>=20 && limiterSettings.threshold<=-1 && limiterSettings.knee===0 && limiterSettings.attack<=.002);
});

// The measured levels from tools/validation/sound-levels-edge.mjs (headless Edge, the game's own output stage).
// This checks the stored result of the last run; re-run the tool after changing any level, then this test.
const resultsPath=new URL('../../docs/reviews/evidence/sound-inventory/sound-levels.json',import.meta.url);
test('measured levels: every event with a target is within +-1.5 LU, the limiter adds no gain and holds the ceiling',{skip:!existsSync(resultsPath)},()=>{
  const data=JSON.parse(readFileSync(resultsPath,'utf8'));
  assert.ok(data.method?.includes('output stage'),'results are from the new engine (re-run sound-levels-edge.mjs)');
  const failed=data.results.filter(r=>r.error);
  assert.deepEqual(failed.map(r=>r.id),[]);
  const targeted=data.results.filter(r=>r.target!=null);
  assert.ok(targeted.length>=90,'events measured: '+targeted.length);
  for(const r of targeted)assert.ok(withinTarget(r.lufsM,r.target),`${r.id}: ${r.lufsM} LUFS-M vs target ${r.target}`);
  for(const r of data.results.filter(r=>r.range))assert.ok(r.lufsM>=r.range[0] && r.lufsM<=r.range[1],r.id+' '+r.lufsM);
  for(const point of data.limiterCurve.filter(p=>p.sineDbfsIn<=-3))near(point.gainDb,0,.05,'limiter gain below threshold at '+point.sineDbfsIn);
  for(const r of data.results)assert.ok(r.peak<=-.25,`${r.id} peak ${r.peak}`);
  // Hull hit inversion fixed: being hit is louder than hitting, for every tier and layer.
  const by=Object.fromEntries(data.results.map(r=>[r.id,r]));
  for(const tier of ['heavy','medium','light'])for(const material of ['metal','shield'])
    assert.ok(by[`hit-${material}-you-${tier}`].lufsM>by[`hit-${material}-out-${tier}`].lufsM+2,`${material} ${tier}`);
  // Explosions are the loudest events; the own capital explosion beats every weapon.
  assert.ok(by['explode-own-capital'].lufsM>by['fire:railgun:4'].lufsM+2);
  assert.equal(tolerance,1.5);
  assert.ok(dbToGain(-6)<.51);
});

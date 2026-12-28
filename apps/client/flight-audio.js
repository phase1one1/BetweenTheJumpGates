import {pilotAction} from './action-audio.js';
import {createSamplePlayer} from './sample-player.js';
import {carrierLaunchTracker} from './carrier-launch.mjs';
import {createReactorAudio} from './reactor-audio.js';
import {createWeaponVoices} from './weapon-voices.js';
import {createOutputStage} from './audio-stage.js';
import {createSoundEngine} from './audio-engine.js';
import {driveResponse} from './drive-response.mjs';
import {chargeWhine,weaponClass} from './weapon-feel.mjs';
import {createHostileContactAlarm} from './combat-warning.mjs';
import {createMissileLockWarning} from './missile-lock-warning.mjs';
import {createLowConditionAlarm} from './low-condition-alarm.mjs';
import {pilotDefeatTiming,pilotDefeatAge} from '../../packages/sim/pilot-defeat.mjs';
import {landingAmbience} from './landing-audio.js';
import {describePilotFit,weapons} from '../../packages/sim/flight-content.mjs';
import {gateChargeSeconds,gateAlignSeconds,vortexSeconds} from '../../packages/sim/jump-timing.mjs';
import {primeMix,collapsePlan} from './gate-phase-audio.mjs';
import {audioWorldKey} from './audio-world-key.mjs';
import {createGatePhaseVoices} from './gate-phase-voices.js';
import {createVortexPlayback} from './vortex-playback.mjs';
import {currentAutomationSilent,mountVolumeSettings,soundtrackStore,volumeStore} from './audio-volume.mjs';
import {mountSoundCredits} from './sound-credits.mjs';
import {cueSound} from './signature-fx.mjs';
import {createMusicPlayer} from './music/music-player.js';
import {createShadowScream} from './shadow-scream.mjs';
import {createDemolitionAudio} from './demolition-audio.mjs';
import {activeShatter} from './strike-presentation.mjs';
import {dbToGain,engineVoiceFor,explosionClass,ownSpace,spatialize,targets,whineGain,worldReach,worldRefs} from './audio-mix.mjs';
// The Settings volume sliders are mounted as soon as the page has its mute toggle, before any audio exists.
const mountSettings=()=>{
  mountVolumeSettings();
  void import('./sound-credits.json').then(data=>mountSoundCredits(data.default)).catch(()=>{});
};
if(globalThis.document){
  if(globalThis.document.readyState==='loading')globalThis.document.addEventListener('DOMContentLoaded',mountSettings);
  else mountSettings();
}
const gateCueSeconds=gateChargeSeconds-gateAlignSeconds;

const silentFlightAudio = {
  async resume() {},
  update() {},
  control() {},
  dryFire() {},
  setMuted() {},
  audition() {return false;},
  dispose() {},
};

export function createFlightAudio() {
  const AudioContext = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!AudioContext) return silentFlightAudio;
  let context;
  try {
    context = new AudioContext();
  } catch {
    return silentFlightAudio;
  }

  // Output stage: category buses -> master (mute only) -> limiter -> soft ceiling. Every cue is levelled to its
  // registry target (audio-mix.mjs) before it reaches a bus, so nothing here adds hidden gain.
  const stage=createOutputStage(context,{silent:currentAutomationSilent()});
  stage.setVolumes(volumeStore.get());
  const unsubscribeVolumes=volumeStore.subscribe(volumes=>stage.setVolumes(volumes));
  const busGains=()=>Object.fromEntries(Object.entries(stage.buses).map(([name,bus])=>[name,Math.round(bus.gain.value*1e4)/1e4]));
  const samples=createSamplePlayer(context);
  const engine=createSoundEngine(context,stage,samples);
  const updateDrive=driveResponse();
  const voices=createWeaponVoices(context,stage,engine);
  const music=createMusicPlayer(context,stage.bus('music'),{silent:stage.silent,soundtrack:soundtrackStore.get()});
  const setSoundtrack=value=>music.setSoundtrack?.(value);
  setSoundtrack(soundtrackStore.get());
  const unsubscribeSoundtrack=soundtrackStore.subscribe(setSoundtrack);
  // Enveloped oscillator into a bus (used by the synthesised-explosion fallback and the shipyard blip).
  const toneInto=(bus,trim=0)=>(type,startHz,endHz,gain,duration,delay=0)=>{
    const at=context.currentTime+delay,oscillator=context.createOscillator(),envelope=context.createGain();
    oscillator.type=type;
    oscillator.frequency.setValueAtTime(startHz,at);
    oscillator.frequency.exponentialRampToValueAtTime(endHz,at+duration);
    envelope.gain.setValueAtTime(0.0001,at);
    envelope.gain.exponentialRampToValueAtTime(gain*dbToGain(trim),at+0.015);
    envelope.gain.exponentialRampToValueAtTime(0.0001,at+duration);
    oscillator.connect(envelope);envelope.connect(bus);
    oscillator.onended=()=>{oscillator.disconnect();envelope.disconnect();};
    oscillator.start(at);oscillator.stop(at+duration);
  };
  const reactor=createReactorAudio(context,stage.bus('engine'),toneInto(stage.bus('explosion')),stage.bus('explosion'));
  const radioTone=toneInto(stage.bus('hail'));
  let previousPilot,lastImpactId=0,lastTraitEventId=0;
  const launches=carrierLaunchTracker();
  // Charge whine: a triangle oscillator whose pitch follows the winding weapon's charge.
  const coils=context.createOscillator(),coilGain=context.createGain();
  coils.type='triangle';coilGain.gain.value=0;coils.connect(coilGain);coilGain.connect(stage.bus('weaponMedium'));coils.start();
  const ambience=landingAmbience(context,stage.bus('ambience'));

  let disposed = false;
  let previousPilotId = null;
  let wasDocked = false;
  let lastShotId = 0;
  let shotSystem;
  const demolition=createDemolitionAudio((id,options)=>engine.play(id,options));
  const scream=createShadowScream((id,options)=>context.state==='running' && engine.play(id,options));
  const updateHostileAlarm=createHostileContactAlarm(id=>engine.play(id));
  const lowConditionAlarm=createLowConditionAlarm();
  const missileLockWarning=createMissileLockWarning();
  const defeatSounds=new Map();
  let gateSource,lastRemaining=0,gateSystem,engineLoop,engineLoopId;
  const beams=new Map(),missiles=new Map(),beds=new Map();
  // State loops (station bed, hyperspace drone, gate vortex, damage alarm): gain > 0 keeps the loop running and aimed,
  // 0 fades it out.
  function bed(id,gain,{cutoff,pan}={}){
    let handle=beds.get(id);
    if(!(gain>.003) || context.state!=='running'){if(handle){handle.stop(.6);beds.delete(id);}return;}
    if(!handle){handle=engine.loop(id,{gain:0});if(!handle)return;beds.set(id,handle);}
    handle.set({gain,cutoff,pan},.3);
  }
  const stopBeam=beam=>{beam.clip?.stop(.3);beam.hum?.stop(.3);};
  let staticTimer;
  const radioStatic=ms=>{
    clearTimeout(staticTimer);
    bed('comms.static',1);
    staticTimer=setTimeout(()=>bed('comms.static',0),ms);
  };
  // Missile flight: one quiet engine loop per missile in flight, at most three, aimed with the one distance rule.
  function updateMissiles(state,pilot){
    const live=new Set();
    if(pilot && !pilot.docked && context.state==='running'){
      for(const shot of state.shots ?? []){
        if(shot.kind!=='missile' || missiles.size>=3 && !missiles.has(shot.id))continue;
        const where=space(pilot,shot,'weapon');
        if(!(where.gain>.01))continue;
        live.add(shot.id);
        let handle=missiles.get(shot.id);
        if(!handle){handle=engine.loop('missile.flight',{gain:0});if(!handle)continue;missiles.set(shot.id,handle);}
        handle.set({gain:where.gain,cutoff:where.cutoff,pan:where.pan},.06);
      }
    }
    for(const [id,handle] of missiles)if(!live.has(id)){handle.stop(.2);missiles.delete(id);}
  }
  // Gate priming hum and vortex collapse thump (gate-phase-audio.mjs / gate-phase-voices.js).
  const gatePhase=createGatePhaseVoices(context,stage.bus('gate'));
  const vortices=createVortexPlayback(context,stage,engine);
  let phasePilot,phaseGate,lastGateKind='orange';

  // One distance rule for every world sound (audio-mix.mjs spatialize): gain, a low-pass that dulls far sounds,
  // and a pan from the bearing relative to the pilot's view.
  const space=(listener,position,kind,ref)=>listener && position
    ? spatialize(listener,position,{ref:ref??worldRefs[kind],reach:worldReach[kind]}) : {...ownSpace,gain:0};
  const gateSpace=(pilot,gate)=>!pilot || !gate || pilot.docked ? {...ownSpace,gain:0} : space(pilot,gate,'gate');

  function updateGatePhase(state,pilot){
    const gate=state?.sites?.find(site=>site.kind==='gate');
    phasePilot=pilot;phaseGate=gate;
    const activity=state?.gateActivity;
    // Which way the open gate faces, as scene.js gateLook decides it; remembered for the collapse after the activity ends.
    if(activity)lastGateKind=activity.direction ? (activity.direction==='departing'?'orange':'blue')
      : state.pilots?.some(p=>p.jump?.phase==='arriving') ? 'blue'
      : pilot?.gateStage?.armed || state.pilots?.some(p=>p.jump && p.jump.phase!=='hyperspace') ? 'orange'
      : [state.targets,state.traffic].some(rows=>rows?.some(t=>t.phase==='departing' || t.withdrawal==='transit')) ? 'orange' : 'blue';
    // Priming runs only before the sim's charge; the charge cue takes over, so the hum fades out under it (slowly), or quickly on cancel.
    const level=activity||context.state!=='running' ? 0 : primeMix(state?.pilots,pilot?.id,gate);
    const where=gateSpace(pilot,gate);
    gatePhase.prime(level,where.gain,activity?.phase==='charging' ? .4 : .12,where.pan);
  }
  // Called by jumpgate-view.js when a vortex collapse starts (the visual's length decides the sound's).
  const gateHooks={collapse({kind,reduced}={}){
    if(disposed)return false;
    const where=gateSpace(phasePilot,phaseGate);
    return gatePhase.collapse(collapsePlan(kind ?? lastGateKind,!!reduced),where.gain,where.pan);
  }};
  globalThis.b5GateAudio=gateHooks;

  function stopGate() {
    if(gateSource)gateSource.stop(.05);
    gateSource=null;
    lastRemaining=0;
  }
  function updateGate(state,pilot) {
    const activity=state?.gateActivity,gate=state?.sites?.find(site=>site.kind==='gate');
    const remaining=activity ? Math.max(0,(activity.phase==='charging'?gateCueSeconds:vortexSeconds)-activity.elapsed) : 0;
    const where=gateSpace(pilot,gate),volume=where.gain*(pilot?.jump?1:.7);
    if(!remaining || context.state!=='running' || state.systemId!==gateSystem || remaining>lastRemaining+.25)stopGate();
    gateSystem=state?.systemId;
    if(!remaining || context.state!=='running')return;
    if(!(volume>.003) && !gateSource)return;
    if(!gateSource) {
      const buffer=engine.bufferFor(lastGateKind==='blue'?'gate.arrival':'gate.charge');
      if(!buffer)return;
      gateSource=stage.play(buffer,{category:'gate',gain:volume,cutoff:where.cutoff,pan:where.pan,offset:Math.max(0,gateCueSeconds-remaining)});
    }
    gateSource?.set({gain:volume,cutoff:where.cutoff,pan:where.pan},.08);
    lastRemaining=remaining;
  }

  // Sustained beams (the sim keeps one `sustained` shot alive for the whole discharge): a hum loop that follows the
  // beam's position while it lives and fades when the shot is gone.
  function updateBeams(state,pilot,localId){
    const live=new Set();
    if(pilot && !pilot.docked && context.state==='running'){
      for(const shot of state.shots ?? []){
        const gun=weapons[shot.weaponId];
        if(!shot.sustained || !gun || gun.pointDefense)continue;
        const own=shot.ownerId===localId,where=own?ownSpace:space(pilot,shot,'weapon');
        live.add(shot.id);
        const tier=voices.tierOf(gun),trim=dbToGain(targets.fire[tier]-targets.fire.heavy);
        let beam=beams.get(shot.id);
        if(!beam){
          if(!(where.gain>.01) || beams.size>=6)continue;
          // A recorded loop replaces the synthesised hum for the capital beam and sits over it for the Shadow beam.
          const shadow=['shadowRay','shadowSlicer','shadowFighterCut'].includes(gun.baseWeaponId??shot.weaponId);
          const clipId=shadow?'beam.loop.shadow':weaponClass(gun)==='capitalBeam'?'beam.loop.heavy':undefined;
          const clip=clipId?engine.loop(clipId,{gain:0,space:ownSpace,own}):undefined;
          const hum=clip && !shadow ? undefined : engine.loop(gun.damageType==='particle'?'beam.hum.high':'beam.hum.low',{gain:0,space:ownSpace,own});
          if(!clip && !hum)continue;
          beam={clip,hum,humTrim:clip?dbToGain(-9):1};beams.set(shot.id,beam);
        }
        const aim={gain:trim*where.gain,cutoff:where.cutoff,pan:where.pan};
        beam.clip?.set(aim,.06);
        beam.hum?.set({...aim,gain:aim.gain*beam.humTrim},.06);
      }
    }
    for(const [id,beam] of beams)if(!live.has(id)){stopBeam(beam);beams.delete(id);}
  }

  const hitSpace=(pilot,hit,mode)=>{
    // Your own hits and hits on you are always full level; they only take their direction from the impact point.
    const where=space(pilot,hit,'hit');
    return mode==='near' ? where : {...ownSpace,pan:where.pan};
  };
  // One hit: the synthesised damage-type voice plus the material layer, both levelled to the hit's tier target.
  function playHit(hit,pilot,mode){
    const gun=weapons[hit.weaponId];
    const material={armor:'metal',hull:'metal',structure:'metal',mineral:'ore',fracture:'fracture',shield:'shield'}[hit.layer];
    const tier=gun && !gun.pointDefense ? voices.hitTierOf(gun) : 'medium';
    const where=hitSpace(pilot,hit,mode);
    if(!(where.gain>.01))return;
    if(gun && !gun.pointDefense)voices.impact(gun,mode,where);
    // A missile also bursts: the recorded detonation sits 6 dB under the hit voice so the sum stays near the hit's tier.
    if(gun?.primitive==='guided_projectile')engine.play('missile.detonation',{space:where,gainDb:-6,own:mode!=='near'});
    if(material)engine.play('hit.layer.'+material+'.'+tier+'.'+mode,{space:where});
  }

  // The shared playback entry for the sound-test panel: descriptor = {kind:'event'|'fire'|'hit'|'explosion', ...}.
  function audition(descriptor,{distance=0,azimuth=0}={}){
    if(disposed || context.state!=='running')return false;
    // A source `distance` metres away at `azimuth` radians to the right of the view direction (0 = dead ahead).
    const listener={x:0,y:0,z:0,yaw:0,pitch:0},at={x:Math.sin(azimuth)*distance,y:0,z:Math.cos(azimuth)*distance};
    switch(descriptor.kind){
      case 'event':return engine.play(descriptor.id,{space:distance>0?spatialize(listener,at,{ref:worldRefs[descriptor.world??'gate'],reach:6000}):ownSpace});
      case 'fire':{
        const gun=weapons[descriptor.weaponId];if(!gun)return false;
        const where=distance>0?spatialize(listener,at,{ref:worldRefs.weapon,reach:worldReach.weapon}):ownSpace;
        return voices.fire(gun,where,descriptor.weaponId,distance===0);
      }
      case 'hit':{
        const gun=weapons[descriptor.weaponId];if(!gun)return false;
        const mode=descriptor.mode??'you',where=distance>0?spatialize(listener,at,{ref:worldRefs.hit,reach:worldReach.hit}):ownSpace;
        const tier=voices.hitTierOf(gun);
        voices.impact(gun,mode,mode==='near'?where:{...ownSpace,pan:where.pan});
        if(descriptor.material)engine.play('hit.layer.'+descriptor.material+'.'+tier+'.'+mode,{space:mode==='near'?where:{...ownSpace,pan:where.pan}});
        return true;
      }
      case 'explosion':{
        const cls=explosionClass(descriptor.blastClass);
        return engine.play('explosion.'+cls,{space:distance>0?spatialize(listener,at,{ref:worldRefs.explosion[cls],reach:worldReach.explosion}):ownSpace});
      }
      case 'beam':{
        const gun=weapons[descriptor.weaponId];if(!gun)return false;
        const where=distance>0?spatialize(listener,at,{ref:worldRefs.weapon,reach:worldReach.weapon}):ownSpace;
        voices.fire(gun,where,descriptor.weaponId,distance===0);
        const handle=engine.loop(gun.damageType==='particle'?'beam.hum.high':'beam.hum.low',{gain:0,space:ownSpace});
        if(!handle)return false;
        const tier=voices.tierOf(gun);
        handle.set({gain:dbToGain(targets.fire[tier]-targets.fire.heavy)*where.gain,cutoff:where.cutoff,pan:where.pan},.03);
        setTimeout(()=>handle.stop(.3),descriptor.seconds??3000);
        return true;
      }
      case 'whine':{
        const level=descriptor.level??1,at0=context.currentTime,w=chargeWhine(descriptor.cls??'railgun',level);
        coils.frequency.setTargetAtTime(w.hz,at0,.02);
        coilGain.gain.setTargetAtTime(whineAmplitude(descriptor.cls??'railgun',level),at0,.02);
        setTimeout(()=>coilGain.gain.setTargetAtTime(0,context.currentTime,.05),descriptor.seconds??2000);
        return true;
      }
      case 'collision':return engine.play('collision.'+descriptor.closing);
      case 'gatePrime':{
        const where=distance>0?spatialize(listener,at,{ref:worldRefs.gate,reach:worldReach.gate}):ownSpace;
        gatePhase.prime(descriptor.level??1,where.gain,.12,where.pan);
        setTimeout(()=>gatePhase.prime(0,0,.2),2500);
        return true;
      }
      case 'gateCollapse':{
        const where=distance>0?spatialize(listener,at,{ref:worldRefs.gate,reach:worldReach.gate}):ownSpace;
        return gatePhase.collapse(collapsePlan(descriptor.gateKind??'orange',false),where.gain,where.pan);
      }
      case 'loop':{
        const handle=engine.loop(descriptor.id,{gain:descriptor.id==='engine.loop'?1:1,space:ownSpace});
        if(!handle)return false;setTimeout(()=>handle.stop(.3),descriptor.seconds??3000);return true;
      }
      default:return false;
    }
  }
  const whineAmplitude=(cls,progress)=>whineGain(chargeWhine,cls,progress);

  let testMode=false;
  // Sound test panel: Ctrl+Alt+S in Test mode (or with #soundtest in the address). Loaded on demand.
  const onKey=event=>{
    if(!(event.ctrlKey && event.altKey && event.code==='KeyS'))return;
    if(!testMode && !globalThis.location?.hash?.includes('soundtest'))return;
    event.preventDefault();
    void import('./sound-test.js').then(module=>module.openSoundTest(api));
  };
  globalThis.addEventListener?.('keydown',onKey);

  const api={
    // Dry-fire click at UI level (registry: ui.dryfire).
    dryFire(){
      if(disposed)return;
      engine.play('ui.dryfire');
    },
    control(name){
      if(disposed || context.state!=='running')return;
      if(name?.kind==='transmission'){
        const {notes,urgent}=name;
        radioStatic(urgent?390:185);
        notes.forEach((hz,i)=>radioTone('sine',hz,hz,urgent?.068:.038,.115,i*.087));
        music.duck(urgent?1.5:.55);
      }
      else if(name==='scanWarning')engine.play('alarm.scan');
      else if(name==='collisionWarning')engine.play('alarm.collision');
      else if(name==='collisionImminent')engine.play('alarm.collisionRed');
      else if(name==='nuclearLaunch')engine.play('alarm.nuclearLaunch');
      else if(name==='stationAlert')engine.play('alarm.hostile');
      else if(name==='rumble')engine.play('explosion.distant',{gainDb:4});// a quake (scene-shake.mjs)
      else{
        engine.play(name==='hail'?'hail':'ui.'+name);
        if(name==='hail'){radioStatic(2600);music.duck(2.6);}
      }
    },
    async resume() {
      if(disposed)return;
      try {
        if(context.state !== 'running')await context.resume();
        await samples.ready;
        if(!disposed)engine.prepareRuptures();
      } catch {
        // A browser can reject a resume after a navigation or user-gesture change.
      }
    },
    update(state, localId,section='news',beatPresentation) {
      if (disposed) return;
      const pilot = state?.pilots?.find(({ id }) => id === localId);
      testMode=!!state?.testMode;
      music.update(state,localId,beatPresentation);
      updateGatePhase(state,pilot);
      updateGate(state,pilot);
      vortices.update(state,pilot);
      const at = context.currentTime;
      demolition.update(state);
      scream.update(state ?? {},pilot,at);
      ambience.update(pilot?.docked && pilot.portId,state?.emptyPort?'empty':section,state?.gateActivity?.phase==='open');
      const online=!!pilot && !pilot.docked && !pilot.trainingRecoverySeconds;
      const charge=online && (!pilot.jump || pilot.laneFlight)
        ? Math.max(pilot.chargeProgress || 0,...Object.values(pilot.weaponControls ?? {}).map(control=>control.chargeProgress || 0))
        : 0;
      // W-R5: the winding whine sweeps with charge progress and takes its range from the winding weapon.
      let windingClass;
      if(charge){
        const fit=describePilotFit(pilot);
        const winding=fit?.weaponGroups.secondary.find(w=>w.chargeSeconds &&
          (w.mountId===fit.secondary?.mountId?pilot:pilot.weaponControls?.[w.mountId])?.chargeProgress>0);
        windingClass=winding?weaponClass(winding):undefined;
      }
      const whine=chargeWhine(windingClass,charge);
      coils.frequency.setTargetAtTime(whine.hz,at,.04);
      coilGain.gain.setTargetAtTime(charge ? whineAmplitude(windingClass,charge) : 0,at,.035);
      updateHostileAlarm(state,context.state==='running' ? pilot : undefined,at);
      // Repeating lock tone while a missile is locked on this pilot; the interval shortens as it closes.
      if(context.state==='running' && missileLockWarning(state,pilot,at).beep)engine.play('alarm.missileLock');
      const thrust=online && (!pilot.jump || pilot.laneFlight) ? Math.min(1,Math.abs(pilot.drivePlume ?? pilot.throttle ?? 0)) : 0;
      // Engine loop: full thrust reads targets.engine.full, half thrust targets.engine.half (gain = thrust ** exponent).
      // Which voice this hull gets: the sci-fi hum for advanced propulsion, a size-scaled rocket thrust for exhaust ships.
      const fit=pilot?describePilotFit(pilot):undefined;
      const engineId=engineVoiceFor(fit?.hullId,fit?.hull?.dryMassKg);
      const sampledDrive=engineId==='engine.loop'?samples.has('ship_engine_fighter_loop'):samples.has('weapon_missile_flight_loop');
      // State loops: station bed while docked, hyperspace drone in transit, gate vortex while a gate is active, damage alarm while hull AND shields are both below 25 % (low-condition-alarm.mjs).
      bed('bed.station',pilot?.docked?1:0);
      bed('bed.hyperspace',pilot?.jump?.phase==='hyperspace' || state?.hyper?.transit?.phase==='hyperspace'?1:0);
      const gateNow=state?.sites?.find(site=>site.kind==='gate'),gateWhere=gateSpace(pilot,gateNow);
      bed('bed.vortex',state?.gateActivity?gateWhere.gain*(pilot?.jump?1:.7):0,{cutoff:gateWhere.cutoff,pan:gateWhere.pan});
      const lowCondition=lowConditionAlarm(online?pilot:undefined);
      bed('alarm.damage',lowCondition?1:0);
      document.body.toggleAttribute('data-low-condition',lowCondition); // the HUD frames the integrity gauges while the alarm sounds
      updateMissiles(state??{},pilot);
      // The planet-killer's long charge and firing use the existing heavy-beam recording on the weapons bus.
      // Its enormous reach is intentional: the strike is audible from the evacuation lane.
      const strike=online&&activeShatter(state), origin=strike?.from;
      const strikeWhere=Array.isArray(origin)&&origin.length===3&&origin.every(Number.isFinite)
        ? spatialize(pilot,{x:origin[0],y:origin[1],z:origin[2]},{ref:3000,reach:50000}) : {...ownSpace,gain:0};
      const strikeLevel=strike ? (strike.age<strike.charge?.25+.35*strike.age/Math.max(1,strike.charge):1) : 0;
      const strikeSample=!!strike&&engine.canPlay('beam.loop.heavy');
      bed('beam.loop.heavy',strikeSample?strikeLevel*strikeWhere.gain:0,{cutoff:strikeWhere.cutoff,pan:strikeWhere.pan});
      bed('beam.hum.low',strikeLevel*strikeWhere.gain*(strikeSample?.45:1),{cutoff:strikeWhere.cutoff,pan:strikeWhere.pan});
      if(thrust>.001 && context.state==='running' && sampledDrive){
        if(engineLoop && engineLoopId!==engineId){engineLoop.stop(.3);engineLoop=undefined;}
        if(!engineLoop){engineLoop=engine.loop(engineId,{gain:0});engineLoopId=engineId;}
      }else if(engineLoop){engineLoop.stop(.3);engineLoop=undefined;}
      updateDrive(engineLoop,thrust,at);
      // The local drive fires once when the aperture opens, before the gate takes over.
      const audioWorld=audioWorldKey(state);
      const inserting=pilot?.jump?.phase==='crossing';
      const insertionAge=vortexSeconds-(pilot?.jump?.remaining ?? 0);
      if(online && inserting && previousPilot?.jump?.phase!=='crossing' &&
          previousPilotId===localId && shotSystem===audioWorld && insertionAge<.48){
        engine.play('gate.insertion');
      }
      reactor.update(online,sampledDrive ? 0 : thrust);
      if(!pilot || previousPilotId!==localId || shotSystem!==audioWorld)defeatSounds.clear();
      if(pilot && context.state==='running'){
        const defeats=(state.impacts || []).filter(hit=>Number.isFinite(hit.detonateTick) || hit.playerDefeat);
        const visible=new Set(defeats.map(hit=>hit.id));
        for(const id of defeatSounds.keys())if(!visible.has(id))defeatSounds.delete(id);
        for(const hit of defeats){
          const age=pilotDefeatAge(hit,state.tick);
          const own=hit.targetId===localId;
          const staged=Number.isFinite(hit.detonateTick);
          const blastTime=staged?(hit.detonateTick-hit.tick)/30:pilotDefeatTiming.blast;
          let phase=defeatSounds.get(hit.id)??0;
          if(!phase && (own || hit.blastThreats?.includes(localId)) && age<blastTime){
            engine.play('alarm.blast');
            phase=1;
          }
          if(phase<2 && (staged?hit.detonated:age>=blastTime)){
            const cls=explosionClass(hit.blastClass);
            const where=own ? ownSpace : online ? space(pilot,hit,'explosion',worldRefs.explosion[cls]) : {...ownSpace,gain:0};
            if(where.gain>.01 && age<blastTime+.55){
              if(!engine.play('explosion.'+cls,{space:where}))reactor.explosion(.85*where.gain,0,({light:.68,medium:.87,heavy:1.06,capital:1.25})[cls]);
              // Another ship's kill also carries the low rumble clip, which is what a blast sounds like from a distance.
              if(!own)engine.play('explosion.distant',{space:where});
            }
            phase=2;
          }
          defeatSounds.set(hit.id,phase);
        }
      }
      const impacts=state?.impacts ?? [];
      const newestImpact=impacts.reduce((id,hit)=>Math.max(id,hit.id),0);
      const sameSeat=pilot && previousPilot && previousPilotId===localId && audioWorld===shotSystem;
      const leavingBay=launches(state,!!sameSeat);
      if(sameSeat&&online&&!pilot.jump&&context.state==='running')for(const ship of leavingBay){
        const where=space(pilot,ship,'hit');
        if(where.gain>.02)engine.play('ship.launch',{space:where});
      }
      if(sameSeat && context.state==='running'){
        const action=pilotAction(previousPilot,pilot);
        if(action==='metal'){
          // Closing speed in 20 m/s steps so each step has one levelled buffer.
          const closing=Math.round((pilot.lastCollision.closingSpeed ?? 0)/20)*20;
          engine.play('collision.'+Math.min(200,Math.max(0,closing)));
        }else if(action)engine.play('ui.'+action);
        for(const hit of impacts){
          if(hit.id<=lastImpactId || hit.playerDefeat)continue;
          if(hit.layer==='part'){
            const where=hitSpace(pilot,hit,'near');
            if(where.gain>.01)engine.play('explosion.medium',{space:where});
            continue;
          }
          if(hit.layer==='blast'){
            // An area blast has no target of its own: one capital-class boom at its centre.
            const where=hitSpace(pilot,hit,'near');
            if(where.gain>.01)engine.play('explosion.capital',{space:where});
            continue;
          }
          if(hit.targetId===localId)playHit(hit,pilot,'you');
          else if(hit.ownerId===localId)playHit(hit,pilot,'out');
          else if(!pilot.docked && Number.isFinite(hit.x))playHit(hit,pilot,'near');
        }
      }
      // Weapon Unique trait cues: your own at full level, a wingman's or enemy's by distance.
      for(const event of state?.traitEvents ?? []){
        if(event.id<=lastTraitEventId || !sameSeat || context.state!=='running' || pilot.docked)continue;
        const own=event.ownerId===localId,where=own?ownSpace:space(pilot,event,'hit');
        if(where.gain>.02)engine.play(cueSound(event.type),{space:where});
      }
      lastTraitEventId=Math.max(lastTraitEventId,...(state?.traitEvents ?? []).map(event=>event.id),0);
      lastImpactId=sameSeat?Math.max(lastImpactId,newestImpact):newestImpact;
      previousPilot=pilot;
      const newestShotId = (state?.shots || []).reduce((newest, shot) => Math.max(newest, shot.id), 0);
      if (!pilot || previousPilotId !== localId || audioWorld!==shotSystem) {
        shotSystem=audioWorld;
        previousPilotId = pilot ? localId : null;
        wasDocked=!!pilot?.docked;
        lastShotId = newestShotId;
        updateBeams(state ?? {},undefined,localId);
        return;
      }

      if (context.state === 'running') {
        if(pilot.docked && !wasDocked)engine.play('ui.dock');
        for (const shot of state.shots || []) {
          if(shot.id<=lastShotId || pilot.docked)continue;
          const own=shot.ownerId===localId;
          const where=own?ownSpace:space(pilot,shot,'weapon');
          if(!(where.gain>.012))continue;
          const gun=weapons[shot.weaponId];
          if(!gun)continue;
          voices.fire(gun,where,shot.weaponId,own);
        }
      }
      updateBeams(state,pilot,localId);
      lastShotId = Math.max(lastShotId, newestShotId);
      wasDocked=!!pilot.docked;
    },
    audition,
    // The campaign record opens after the last flight: its closing music, and nothing else until it is closed.
    closing(on){if(!disposed)music.closing(on);},
    get engine(){return engine;},
    get stage(){return stage;},
    get samples(){return samples;},
    diagnostics(){return {silent:stage.silent,limiter:!!stage.limiter,reduction:stage.limiterReduction,voices:voices.rendered,state:context.state,gatePhase:gatePhase.stats,sounds:{...engine.stats,cached:engine.cached},beams:beams.size,buses:busGains(),music:music.diagnostics()};},
    setMuted(value) {
      if (!disposed) stage.setMuted(value);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      samples.dispose();
      unsubscribeSoundtrack();
      music.dispose();
      ambience.halt();
      for(const beam of beams.values())stopBeam(beam);
      beams.clear();engineLoop?.stop(.05);
      clearTimeout(staticTimer);
      for(const handle of [...missiles.values(),...beds.values()])handle.stop(.05);
      missiles.clear();beds.clear();
      coils.stop();coils.disconnect();coilGain.disconnect();
      stopGate();
      vortices.dispose();
      gatePhase.dispose();if(globalThis.b5GateAudio===gateHooks)delete globalThis.b5GateAudio;
      reactor.dispose();
      engine.dispose();
      stage.dispose();
      unsubscribeVolumes();
      globalThis.removeEventListener?.('keydown',onKey);
      void context.close().catch(() => {});
    },
  };
  return api;
}

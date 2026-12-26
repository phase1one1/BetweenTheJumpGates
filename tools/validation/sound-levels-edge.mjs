// Sound level measurement (A1 audit, re-run after the A4 mix pass). Headless Edge renders each game sound event
// through an OfflineAudioContext, using the game's own output stage (audio-stage.js: buses, limiter, ceiling), sound
// engine (audio-engine.js), weapon voices and registry (audio-mix.mjs), then measures peak and K-weighted loudness.
// Each event carries its target LUFS-M from the registry so the report shows the error directly.
//
// Usage: node tools/validation/sound-levels-edge.mjs <absolute-profile-dir> [outDir] [staticPort] [cdpPort]
// Defaults: outDir docs/reviews/evidence/sound-inventory, staticPort 5100, cdpPort 5101.
// It serves the repo read-only on 127.0.0.1 (not the LAN) and never touches the owner's host on 2644.
//
// Metrics (all on the final stereo output, the mono sources playing dual-mono, 48 kHz):
//  peak       sample peak after the output stage, dBFS
//  peakNoLim  sample peak with the limiter and ceiling removed (what the limiter has to catch), dBFS
//  lufsM      loudest 400 ms momentary loudness, K-weighted (ITU-R BS.1770 coefficients), LUFS
//  lufsI      gated integrated loudness over the rendered window, LUFS (for loops: the steady part only)
//  errorLU    lufsM minus the registry target (null where the event has no target)
// Dual-mono means both channels carry the signal, so values read about 3 dB above a single-channel measurement.
import {seedEdgeProfile} from './lib/edge-profile.mjs';
import {spawn} from 'node:child_process';
import {createServer} from 'node:http';
import {readFileSync,writeFileSync,mkdirSync,existsSync,statSync} from 'node:fs';
import {resolve,join,extname,dirname,isAbsolute} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..','..');
const [profileDir,outArg,staticArg,cdpArg]=process.argv.slice(2);
if(!profileDir||!isAbsolute(profileDir))throw new Error('give an absolute --user-data-dir path as the first argument');
const outDir=resolve(root,outArg??'docs/reviews/evidence/sound-inventory');
const staticPort=Number(staticArg??5100),cdpPort=Number(cdpArg??5101);
mkdirSync(outDir,{recursive:true});

// Weapon catalogue from the sim (Windows Node can load it); the page only needs the fields weapon-feel reads.
const {weapons}=await import(pathToFileURL(join(root,'packages/sim/flight-content.mjs')).href);
const weaponData=Object.entries(weapons).map(([id,w])=>({id,primitive:w.primitive,damage:w.damage,damageType:w.damageType,cooldown:w.cooldown,pointDefense:!!w.pointDefense,ammo:!!w.ammo,color:w.color}));

const page=`<!doctype html><meta charset=utf-8><title>sound levels</title><script type=module>
import {weaponClass,weaponMass,chargeWhine} from '/apps/client/weapon-feel.mjs';
import {createWeaponVoices} from '/apps/client/weapon-voices.js';
import {createSamplePlayer} from '/apps/client/sample-player.js';
import {createOutputStage} from '/apps/client/audio-stage.js';
import {createSoundEngine} from '/apps/client/audio-engine.js';
import {createReactorAudio} from '/apps/client/reactor-audio.js';
import {landingAmbience} from '/apps/client/landing-audio.js';
import {createGatePhaseVoices} from '/apps/client/gate-phase-voices.js';
import {primeHumGain,collapsePlan} from '/apps/client/gate-phase-audio.mjs';
import {gateChargeSeconds,gateAlignSeconds,vortexSeconds} from '/packages/sim/jump-timing.mjs';
import {massBucket} from '/apps/client/weapon-audio.mjs';
import {targets,fireTier,hitTier,hitTarget,collisionTarget,engineThrustExponent,dbToGain,ownSpace,spatialize,worldRefs,worldReach,whineGain} from '/apps/client/audio-mix.mjs';
const RATE=48000,LEAD=.3; // events start LEAD seconds in, so the limiter is not measured cold
const db=x=>x>0?20*Math.log10(x):-200;
const round=(x,d=1)=>Math.round(x*10**d)/10**d;

// ---- K-weighting (BS.1770, 48 kHz coefficients) and loudness ----
function biquad(x,b,a){const y=new Float32Array(x.length);let x1=0,x2=0,y1=0,y2=0;
  for(let i=0;i<x.length;i++){const v=b[0]*x[i]+b[1]*x1+b[2]*x2-a[1]*y1-a[2]*y2;x2=x1;x1=x[i];y2=y1;y1=v;y[i]=v;}return y;}
function kweight(x){
  const s1=biquad(x,[1.53512485958697,-2.69169618940638,1.19839281085285],[1,-1.69065929318241,0.73248077421585]);
  return biquad(s1,[1,-2,1],[1,-1.99004745483398,0.99007225036621]);}
function measure(chs,skipSeconds=0){
  const from=Math.floor(skipSeconds*RATE);
  const cut=chs.map(c=>c.subarray(from));
  let peak=0;for(const c of cut)for(let i=0;i<c.length;i++){const v=Math.abs(c[i]);if(v>peak)peak=v;}
  const k=cut.map(kweight),block=Math.round(.4*RATE),hop=Math.round(.1*RATE),n=cut[0].length;
  const energies=[];
  for(let s=0;s+block<=n||s===0;s+=hop){
    let e=0;for(const c of k){let sum=0;const end=Math.min(n,s+block);for(let i=s;i<end;i++)sum+=c[i]*c[i];e+=sum/block;}
    energies.push(e);if(s+block>n)break;}
  const lufs=e=>e>0?-.691+10*Math.log10(e):-200;
  const mmax=Math.max(...energies.map(lufs));
  const abs=energies.filter(e=>lufs(e)>-70);
  let integrated=-200;
  if(abs.length){const mean=abs.reduce((a,b)=>a+b,0)/abs.length,rel=lufs(mean)-10;const gated=abs.filter(e=>lufs(e)>rel);
    integrated=lufs(gated.reduce((a,b)=>a+b,0)/gated.length);}
  return {peak,mmax,integrated};}

// Decode the recorded files once; every event shares them (waves are plain Float32Arrays).
let samples;
async function loadSamples(){const off=new OfflineAudioContext(1,1,RATE);samples=createSamplePlayer(off);await samples.ready;}

// ---- offline rig: the game's own output stage and sound engine ----
async function render(seconds,build,{limit=true}={}){
  const off=new OfflineAudioContext(2,Math.ceil(RATE*(seconds+LEAD)),RATE);
  // The game's voices refuse to start unless the context reports running; an offline context is suspended until rendered.
  const ctx=new Proxy(off,{get(t,k){if(k==='state')return 'running';if(k==='currentTime')return LEAD;const v=t[k];return typeof v==='function'?v.bind(t):v;}});
  const stage=createOutputStage(ctx,{limit});
  const engine=createSoundEngine(ctx,stage,samples,{random:()=>.5});
  const voices=createWeaponVoices(ctx,stage,engine,{random:()=>.5});
  const tone=(bus,trim=0)=>(type,startHz,endHz,gain,duration,delay=0)=>{
    const at=LEAD+delay,o=off.createOscillator(),g=off.createGain();o.type=type;
    o.frequency.setValueAtTime(startHz,at);o.frequency.exponentialRampToValueAtTime(endHz,at+duration);
    g.gain.setValueAtTime(.0001,at);g.gain.exponentialRampToValueAtTime(gain*dbToGain(trim),at+.015);g.gain.exponentialRampToValueAtTime(.0001,at+duration);
    o.connect(g);g.connect(bus);o.start(at);o.stop(at+duration);};
  await build(ctx,{stage,engine,voices,off,tone,t0:LEAD});
  const buf=await off.startRendering();
  return [buf.getChannelData(0),buf.getChannelData(1)];}

const events=[];
const add=(id,cat,name,seconds,build,opts={})=>events.push({id,cat,name,seconds,build,...opts});
const W=globalThis.__weapons;
const feel=w=>({cls:weaponClass(w),mass:weaponMass(w),bucket:massBucket(weaponMass(w))});
const pd=w=>w.pointDefense;
const NEAR={x:100,y:0,z:0}; // 100 m to the right (pan test)
const origin={x:0,y:0,z:0,yaw:0};

// Weapon fire: one voice per (class, mass bucket); own shot at full level.
const fireGroups=new Map(),hitGroups=new Map();
for(const w of W){if(pd(w))continue;
  const f=feel(w),key=f.cls+':'+f.bucket;
  if(!fireGroups.has(key))fireGroups.set(key,{w,f,ids:[]});fireGroups.get(key).ids.push(w.id);
  const hk=(w.damageType??'particle')+':'+f.bucket;
  if(!hitGroups.has(hk))hitGroups.set(hk,{w,f,ids:[]});hitGroups.get(hk).ids.push(w.id);}
for(const [key,g] of fireGroups){const tier=fireTier(g.f.cls,g.f.bucket);
  add('fire:'+key,'weapons','Fire '+key+' ('+tier+')',2.4,(c,r)=>{r.voices.fire(g.w,ownSpace);},
  {target:targets.fire[tier],tier,weapons:g.ids.length+' weapons, e.g. '+g.ids.slice(0,4).join(', ')});}
// Other ships' fire at distance: the same voice through the distance rule (shows the falloff).
for(const d of [60,320,1000,2500]){const g=fireGroups.get('railgun:4'),sp=spatialize(origin,{x:d,y:0,z:0},{ref:worldRefs.weapon,reach:worldReach.weapon});
  add('fire-dist-'+d,'weapons-dist','Railgun fire from another ship at '+d+' m (gain '+round(sp.gain,3)+', low-pass '+Math.round(sp.cutoff)+' Hz)',2.4,(c,r)=>{r.voices.fire(g.w,sp);},{target:round(targets.fire.heavy+db(sp.gain)),note:'distance rule'});}
add('pd-gun','weapons','Point-defence gun (minigun recipe)',1.2,(c,r)=>{r.voices.pointDefenseGun(ownSpace);},{target:targets.pointDefense});
add('pd-laser','weapons','Point-defence laser (laserSmall_003)',1.2,(c,r)=>{r.engine.play('fire.pd.laser',{space:ownSpace});},{target:targets.pointDefense});
for(const [hz,id] of [['low','beam.hum.low'],['high','beam.hum.high']])
  add('beam-hum-'+hz,'weapons','Sustained beam hum ('+hz+'), heavy tier',4,(c,r)=>{r.engine.loop(id,{gain:1});},{target:targets.fire.heavy+targets.sustainedBeamOffset,steady:1});

// Hit voices alone, by (damage type, bucket); you are hit.
for(const [key,g] of hitGroups){const tier=hitTier(g.f.bucket);
  add('hit-voice:'+key,'impacts','Hit voice '+key+' on you, voice only ('+tier+')',2.4,(c,r)=>{r.voices.impact(g.w,'you',ownSpace);},
    {target:hitTarget(tier,'you')+targets.hitVoiceOffset,tier,weapons:g.ids.length+' weapons, e.g. '+g.ids.slice(0,4).join(', ')});}
// Whole hits: voice + material layer, for each tier and mode.
const tierWeapon={heavy:fireGroups.get('railgun:4').w,medium:fireGroups.get('coil:2').w,light:fireGroups.get('pulse:1').w};
for(const tier of ['heavy','medium','light'])for(const mode of ['you','out','near'])for(const mat of ['metal','shield']){
  const sp=mode==='near'?spatialize(origin,NEAR,{ref:worldRefs.hit,reach:worldReach.hit}):ownSpace;
  add('hit-'+mat+'-'+mode+'-'+tier,'impacts-full','Whole hit ('+mat+') '+mode+' '+tier+' (voice + layer)',2.4,(c,r)=>{
    r.voices.impact(tierWeapon[tier],mode,sp);r.engine.play('hit.layer.'+mat+'.'+tier+'.'+mode,{space:sp});},
    {target:round(hitTarget(tier,mode)+(mode==='near'?db(sp.gain):0)),tier,mode,material:mat});}
for(const mat of ['ore','fracture'])for(const mode of ['you','out'])add('hit-layer-'+mat+'-'+mode,'impacts','Rock layer '+mat+' ('+mode+', medium)',2.4,(c,r)=>{r.engine.play('hit.layer.'+mat+'.medium.'+mode);},{target:hitTarget('medium',mode)+targets.hitLayerOffset});
for(const closing of [0,100,200])add('collision-'+closing,'impacts','Collision, closing speed '+closing,2.4,(c,r)=>{r.engine.play('collision.'+closing);},{target:collisionTarget(closing)});

// Explosions: own ship, and another ship 400 m away.
for(const cls of ['light','medium','heavy','capital']){
  add('explode-own-'+cls,'explosions','Own-ship destruction, '+cls,5,(c,r)=>{r.engine.play('explosion.'+cls,{space:ownSpace});},{target:targets.explosion[cls]});
  const sp=spatialize(origin,{x:0,y:0,z:400},{ref:worldRefs.explosion[cls],reach:6000});
  add('explode-400m-'+cls,'explosions','Other ship destroyed 400 m ahead, '+cls+' (gain '+round(sp.gain,3)+')',5,(c,r)=>{r.engine.play('explosion.'+cls,{space:sp});},{target:round(targets.explosion[cls]+db(sp.gain)),note:'-5 to -7 LU below own'});}
add('explode-1500m-heavy','explosions','Heavy ship destroyed 1500 m away, to the right',5,(c,r)=>{r.engine.play('explosion.heavy',{space:spatialize(origin,{x:1500,y:0,z:0},{ref:worldRefs.explosion.heavy,reach:6000})});},{note:'distance rule, panned right'});

// Alarms.
add('alarm-hostile','alarms','Hostile contact alarm',2,(c,r)=>{r.engine.play('alarm.hostile');},{target:targets.alarm.hostile});
add('alarm-scan','alarms','Customs scan warning',1.5,(c,r)=>{r.engine.play('alarm.scan');},{target:targets.alarm.scan});
add('alarm-blast','alarms','Blast warning two-tone',1.5,(c,r)=>{r.engine.play('alarm.blast');},{target:targets.alarm.blast});

// UI and hails.
for(const id of ['dock','accepted','switch','pickup','relay','radio','ledger','cargo','repair','breech','dryfire'])
  add('ui-'+id,'ui','UI '+id,2.4,(c,r)=>{r.engine.play('ui.'+id);},{target:targets.ui[id]});
add('hail','voice','Hail / exchange desk open',2,(c,r)=>{r.engine.play('hail');},{target:targets.ui.hail});

// Recorded clips (apps/client/assets/audio): one-shots at their registry target, loops steady-state.
for(const [id,target] of [['missile.detonation',targets.fire.medium],['weapon.overheat',targets.chargeWhine],['ship.afterburner',-26],['ship.thruster',-30],
  ['impact.hullBreach',targets.hitYou.heavy],['explosion.distant',targets.explosion.medium-6],['ui.kill',targets.ui.accepted],
  ['fire.railgun',targets.fire.heavy],['fire.coil',targets.fire.medium],['fire.pulse',targets.fire.light],['fire.particle',targets.fire.light],['fire.narn',targets.fire.light],['fire.fusion',targets.fire.light],
  ['fire.missile.light',targets.fire.light],['fire.missile.medium',targets.fire.medium],['fire.missile.heavy',targets.fire.heavy],['fire.pd.gun',targets.pointDefense]])
  add('clip-'+id,'clips','Recorded clip '+id,6,(c,r)=>{r.engine.play(id);},{target});
for(const [id,target] of [['engine.loop.freighter',targets.engine.full],['missile.flight',targets.engine.full],['beam.loop.heavy',targets.fire.heavy+targets.sustainedBeamOffset],
  ['beam.loop.shadow',-22],['bed.station',-35],['bed.hyperspace',targets.gate.primeStaged],['bed.vortex',targets.gate.charge-4],
  ['alarm.damage',targets.alarm.blast],['comms.static',-38]])
  add('clip-'+id,'clips','Recorded loop '+id,9,(c,r)=>{r.engine.loop(id,{gain:1});},{target,steady:3});

// Engines.
for(const [id,thrust,target] of [['full',1,targets.engine.full],['half',.5,targets.engine.half]])
  add('engine-'+id,'engines','Engine loop at '+id+' thrust',9,(c,r)=>{r.engine.loop('engine.loop',{gain:thrust**engineThrustExponent});},{target,steady:3});
for(const size of ['light','medium','heavy'])
  add('engine-rocket-'+size,'engines','Rocket engine loop, '+size+' hull, full thrust',9,(c,r)=>{r.engine.loop('engine.rocket.'+size,{gain:1});},{target:targets.engine.full,steady:3});
add('reactor-idle','engines','Reactor hum, online and idle',8,(c,r)=>{createReactorAudio(c,r.stage.bus('engine'),r.tone(r.stage.bus('explosion'))).update(true,0);},{target:targets.engine.idle,steady:3});
add('reactor-explosion','explosions','Synthesised explosion fallback (reactor.explosion .85, weight .87)',3,(c,r)=>{createReactorAudio(c,r.stage.bus('engine'),r.tone(r.stage.bus('explosion')),r.stage.bus('explosion')).explosion(.85,0,.87);},{note:'fallback only when samples fail'});
for(const [id,cls] of [['railgun','railgun'],['coil','coil'],['other','pulse']])
  add('charge-'+id,'weapons','Charge whine, '+id+' fully charged',4,(c,r)=>{
    const o=r.off.createOscillator(),g=r.off.createGain(),w=chargeWhine(cls,1);o.type='triangle';o.frequency.value=w.hz;g.gain.value=whineGain(chargeWhine,cls,1);o.connect(g);g.connect(r.stage.bus('weaponMedium'));o.start(r.t0);},{target:targets.chargeWhine,steady:1});
add('charge-railgun-start','weapons','Charge whine, railgun just started',4,(c,r)=>{
  const o=r.off.createOscillator(),g=r.off.createGain(),w=chargeWhine('railgun',.05);o.type='triangle';o.frequency.value=w.hz;g.gain.value=whineGain(chargeWhine,'railgun',.05);o.connect(g);g.connect(r.stage.bus('weaponMedium'));o.start(r.t0);},{steady:1});

// Gate and hyperspace.
add('gate-charge','gate','Gate charge thunder at the gate',gateChargeSeconds-gateAlignSeconds+.3,(c,r)=>{
  r.stage.play(r.engine.bufferFor('gate.charge'),{category:'gate',gain:1});},{target:targets.gate.charge});
add('gate-insertion','gate','Gate aperture insertion',1.5,(c,r)=>{r.engine.play('gate.insertion');},{target:targets.gate.insertion});
for(const [lvl,label,target] of [[.05,'far',targets.gate.primeFar],[.5,'midway',undefined],[1,'staged',targets.gate.primeStaged]])
  add('gate-prime-'+label,'gate','Gate priming hum, '+label+' (level '+lvl+', gain '+round(primeHumGain(lvl),3)+')',7,(c,r)=>{createGatePhaseVoices(c,r.stage.bus('gate')).prime(lvl,1,.12);},{target,steady:3});
for(const kind of ['orange','blue'])add('gate-collapse-'+kind,'gate','Vortex collapse thump, '+kind,4,(c,r)=>{
  const st=globalThis.setTimeout;globalThis.setTimeout=()=>0;createGatePhaseVoices(c,r.stage.bus('gate')).collapse(collapsePlan(kind,false),1);globalThis.setTimeout=st;},{target:targets.gate.collapse});

// Station ambience.
const sections=['news','missions','shipyard','outfitter','market','bar'];
for(const port of ['station','surface','minbar-port','narn-port'])for(const section of sections)
  add('amb-'+port+'-'+section,'ambience','Station ambience '+port+' / '+section,section==='outfitter'?12:8,(c,r)=>{landingAmbience(c,r.stage.bus('ambience'),r.tone(r.stage.bus('ambience'))).update(port,section);},{steady:2,range:[targets.ambience.min-3,targets.ambience.max+1]});

// Worst-case stacks: several events starting together (to see whether the sum passes 0 dBFS).
const stack=(id,name,ids)=>add(id,'mix',name,6,async(c,r)=>{for(const i of ids)await events.find(e=>e.id===i).build(c,r);});
stack('mix-duel','Duel round: railgun fire + heavy hit on you (voice + metal) + medium shield hit + engine loop',['fire:railgun:4','hit-metal-you-heavy','hit-shield-you-medium','engine-full']);
stack('mix-kill','Kill: capital own-ship explosion + hostile alarm + railgun fire + capital beam fire + engine loop',['explode-own-capital','alarm-hostile','fire:railgun:4','fire:capitalBeam:3','engine-full']);
stack('mix-skirmish','Skirmish moment: laser fire + pulse fire + missile fire + pd laser + light shield hit + other ship explodes 400 m away',['fire:laser:1','fire:pulse:2','fire:missile:2','pd-laser','hit-shield-you-light','explode-400m-medium']);

// Raw sample files at unity, for reference.
async function rawSamples(){
  const names=['alarm_2.wav','computerNoise_000.ogg','confirmation_001.ogg','doorClose_001.ogg','drop_001.ogg','explosionCrunch_002.ogg','forceField_001.ogg','impactMetal_001.ogg','laserLarge_001.ogg','laserSmall_003.ogg','lowFrequency_explosion_000.ogg','question_002.ogg','spaceEngineLow_001.ogg','switch_003.ogg','thrusterFire_002.ogg'];
  const out=[];
  for(const n of names){
    const bytes=await (await fetch('/docs/reviews/evidence/sound-library/'+n)).arrayBuffer();
    const dec=await new OfflineAudioContext(1,1,RATE).decodeAudioData(bytes);
    const off=new OfflineAudioContext(2,Math.ceil(dec.duration*RATE)+RATE/2,RATE),s=off.createBufferSource();s.buffer=dec;s.connect(off.destination);s.start(0);
    const buf=await off.startRendering(),m=measure([buf.getChannelData(0),buf.getChannelData(1)]);
    out.push({file:n,seconds:round(dec.duration,2),channels:dec.numberOfChannels,peak:round(db(m.peak)),lufsM:round(m.mmax),lufsI:round(m.integrated)});}
  return out;}

// Limiter curve: a steady 1 kHz sine through the real stage (master, limiter, makeup cancel, ceiling). The gain must be
// 0 dB while below the threshold; above it the output must stay under the ceiling.
async function curve(){
  const out=[];
  for(const level of [-60,-40,-20,-10,-6,-3,0,6]){
    const amp=10**(level/20);
    const f=async limit=>{const off=new OfflineAudioContext(2,RATE*2,RATE),stage=createOutputStage(off,{limit});
      const o=off.createOscillator(),g=off.createGain();o.frequency.value=1000;g.gain.value=amp;o.connect(g);g.connect(stage.master);o.start(0);
      const b=await off.startRendering(),c=b.getChannelData(0);let sum=0,peak=0;for(let i=RATE;i<c.length;i++){sum+=c[i]*c[i];peak=Math.max(peak,Math.abs(c[i]));}
      return {rms:10*Math.log10(sum/(c.length-RATE)*2),peak:db(peak)};};
    const a=await f(false),b=await f(true);out.push({sineDbfsIn:level,rmsOutNoLimiter:round(a.rms,2),rmsOutLimiter:round(b.rms,2),gainDb:round(b.rms-a.rms,2),peakOutDbfs:round(b.peak,2)});}
  return out;}

window.run=async()=>{
  await loadSamples();
  const results=[];
  for(const e of events){
    try{
      const full=await render(e.seconds,e.build);
      const raw=await render(e.seconds,e.build,{limit:false});
      const m=measure(full,LEAD+(e.steady??0)),mr=measure(raw,LEAD+(e.steady??0));
      const lufsM=round(m.mmax),side=ch=>{let s=0;for(let i=0;i<ch.length;i++)s+=ch[i]*ch[i];return round(10*Math.log10(s/ch.length+1e-12));};
      results.push({id:e.id,cat:e.cat,name:e.name,weapons:e.weapons,note:e.note,tier:e.tier,mode:e.mode,target:e.target??null,range:e.range,
        leftRightDb:[side(full[0]),side(full[1])],peak:round(db(m.peak)),peakNoLim:round(db(mr.peak)),lufsM,lufsI:round(m.integrated),errorLU:e.target==null?null:round(lufsM-e.target),seconds:e.seconds,steady:e.steady?true:false});
    }catch(err){results.push({id:e.id,cat:e.cat,name:e.name,error:String(err&&err.stack||err)});}}
  return {rate:RATE,leadSeconds:LEAD,limiterCurve:await curve(),results,raw:await rawSamples(),
    gateTimes:{gateChargeSeconds,gateAlignSeconds,vortexSeconds}};};
window.__ready=true;
</script>`;

const mime={'.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.html':'text/html','.ogg':'audio/ogg','.m4a':'audio/mp4','.wav':'audio/wav'};
const server=createServer((req,res)=>{
  const url=new URL(req.url,'http://x');
  if(url.pathname==='/__sound-levels.html'){
    res.setHeader('content-type','text/html');
    res.end(page.replace('<script type=module>','<script>globalThis.__weapons='+JSON.stringify(weaponData)+';</script><script type=module>'));return;}
  const file=resolve(root,'.'+decodeURIComponent(url.pathname));
  if(!file.startsWith(root)||!existsSync(file)||!statSync(file).isFile()){res.statusCode=404;res.end('missing');return;}
  res.setHeader('content-type',mime[extname(file)]??'application/octet-stream');res.end(readFileSync(file));
}).listen(staticPort,'127.0.0.1');

const edge=spawn('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',['--headless=new','--mute-audio','--remote-debugging-port='+cdpPort,'--user-data-dir='+seedEdgeProfile(profileDir),'--no-first-run','--mute-audio','--autoplay-policy=no-user-gesture-required','about:blank'],{stdio:'ignore'});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let targets;for(let i=0;i<60;i++){try{targets=await (await fetch('http://127.0.0.1:'+cdpPort+'/json')).json();if(targets.some(t=>t.type==='page'))break;}catch{}await sleep(250);}
const ws=new WebSocket(targets.find(t=>t.type==='page').webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);
let id=0;const pending=new Map(),errors=[];
ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&pending.has(m.id)){pending.get(m.id)(m);pending.delete(m.id);}else if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description??m.params.exceptionDetails.text);};
const send=(method,params={})=>new Promise(r=>{const i=++id;pending.set(i,r);ws.send(JSON.stringify({id:i,method,params}));});
const js=async expr=>(await send('Runtime.evaluate',{expression:expr,awaitPromise:true,returnByValue:true})).result;
await send('Page.enable');await send('Runtime.enable');
await send('Page.navigate',{url:'http://127.0.0.1:'+staticPort+'/__sound-levels.html'});
for(let i=0;i<80;i++){if((await js('window.__ready===true')).result?.value)break;await sleep(250);}
const reply=await js('window.run().then(r=>JSON.stringify(r))');
let data;
try{data=JSON.parse(reply.result.value);}catch{console.log('run failed',JSON.stringify(reply).slice(0,800),errors);}
if(data){
  data.generated=new Date().toISOString();data.method='OfflineAudioContext 48 kHz stereo in headless Edge; K-weighted per BS.1770 (dual-mono); game output stage and sound engine';
  writeFileSync(join(outDir,'sound-levels.json'),JSON.stringify(data,null,1));
  const bad=data.results.filter(r=>r.errorLU!=null && Math.abs(r.errorLU)>1.5);
  console.log('events',data.results.length,'errors',data.results.filter(r=>r.error).length,'outside +-1.5 LU',bad.length);
  for(const r of bad)console.log(' ',r.id,'lufsM',r.lufsM,'target',r.target,'err',r.errorLU,'peak',r.peak);
  for(const r of data.results.filter(r=>r.error))console.log(' ERR',r.id,r.error.split('\n')[0]);
}
console.log('page errors',JSON.stringify(errors));
ws.close();edge.kill();server.close();process.exit(0);

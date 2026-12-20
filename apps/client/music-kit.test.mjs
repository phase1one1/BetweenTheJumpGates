import test from 'node:test';
import assert from 'node:assert/strict';
import {createKit,fillKit,kitCovers,kitMap,loadKit,maxShift,pickSample,shortBelow} from './music/sample-kit.mjs';
import {musicKitFiles} from './music-kit-files.js';
import {cues} from './music/cues/index.mjs';
import {compileCue} from './music/score.mjs';
import {existsSync,readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
const kitInstruments=Object.fromEntries(Object.values(kitMap).flat().map(([name])=>[name,true]));
import {createShared,instruments,playNote} from './music/instruments.js';

// A stand-in AudioContext for Node: every node, param and method is a recording no-op, so playNote's choice between the
// synth and the sampled layer can be checked without Web Audio.
function fakeContext(){
  const created=[];
  const stub=kind=>{
    const target=function(){};target.kind=kind;
    return new Proxy(target,{get(t,key){if(key in t)return t[key];if(key===Symbol.toPrimitive)return ()=>0;return (t[key]=stub(kind));},set(t,key,v){t[key]=v;return true;},apply(){return undefined;}});
  };
  const make=kind=>()=>{const node=stub(kind);created.push(kind);return node;};
  return {created,sampleRate:44100,currentTime:0,
    createGain:make('gain'),createOscillator:make('osc'),createBiquadFilter:make('filter'),createBufferSource:make('buffer'),
    createConstantSource:make('constant'),createStereoPanner:make('pan'),
    createBuffer:(channels,length)=>({getChannelData:()=>new Float32Array(length)})};
}
const sample=(midi,layer='loud',kind='sustain',rr=1)=>({midi,layer,rr,art:kind==='sustain'?'sus':kind==='short'?'short':'hit',level:layer==='soft'?.5:1,loopStart:1.1,loopEnd:2.5,kind,buffer:{duration:kind==='short'?.4:2.6}});
const kit={instruments:{violin:[sample(55),sample(60),sample(65),sample(70),sample(60,'soft'),sample(62,'loud','short',1),sample(62,'loud','short',2)],cello:[sample(36),sample(41),sample(46)],
  harp:[sample(48,'loud','oneshot'),sample(60,'loud','oneshot')],cymbal:[sample(60,'soft','oneshot'),sample(60,'loud','oneshot')]}};

test('kit: a missing or broken kit loads as null (synth only), never throws',async()=>{
  const logs=[];
  assert.equal(await loadKit({},'/kit/',{fetchFn:async()=>{throw new Error('offline');},log:m=>logs.push(m)}),null);
  assert.equal(await loadKit({},'/kit/',{fetchFn:async()=>({ok:false,status:404}),log:m=>logs.push(m)}),null);
  // Manifest present, one sample missing: the whole kit is refused rather than half-loaded.
  const fetchFn=async url=>url.endsWith('manifest.json')?{ok:true,json:async()=>({samples:[{inst:'violin',file:'a.wav',midi:60,layer:'loud'}]})}:{ok:false,status:404};
  assert.equal(await loadKit({decodeAudioData:async()=>({})},'/kit/',{fetchFn,log:m=>logs.push(m)}),null);
  assert.equal(logs.length,3);assert.match(logs[0],/synth only/);
});

test('kit: a manifest loads into sorted per-instrument samples',async()=>{
  const files={'manifest.json':{samples:[{inst:'violin',file:'v 67.wav',midi:67,layer:'loud',kind:'sustain',loopStart:1,loopEnd:2},{inst:'violin',file:'v55.wav',midi:55,layer:'soft',level:.4,kind:'sustain'}]}};
  const fetchFn=async url=>{const name=decodeURIComponent(url.slice(5));return name in files?{ok:true,json:async()=>files[name]}:{ok:true,arrayBuffer:async()=>new ArrayBuffer(8)};};
  const loaded=await loadKit({decodeAudioData:async()=>({duration:2})},'/kit/',{fetchFn});
  assert.deepEqual(loaded.instruments.violin.map(s=>[s.midi,s.layer,s.level]),[[55,'soft',.4],[67,'loud',1]]);
  assert.equal(loaded.bytes,16);
});

test('kit: nearest sample, pitch ratio, velocity layer, range and no-kit lookups',()=>{
  assert.equal(pickSample(null,'strings',60),undefined);
  assert.equal(pickSample(kit,'pad',60),undefined,'instruments without recordings stay synthesised');
  const up=pickSample(kit,'strings',62,.8);
  assert.equal(up.inst,'violin');assert.equal(up.sample.midi,60);assert.ok(Math.abs(up.rate-2**(2/12))<1e-9);
  assert.equal(pickSample(kit,'strings',61,.3).sample.layer,'soft');
  assert.equal(pickSample(kit,'strings',40,.8).inst,'cello','low string notes use the cello');
  assert.equal(pickSample(kit,'lowStrings',20,.8),undefined,'beyond the kit range plus '+maxShift+' semitones the synth plays alone');
  // Short notes use the spiccato takes and rotate between them; long notes never do.
  const a=pickSample(kit,'strings',62,.8,.1),b=pickSample(kit,'strings',62,.8,.1);
  assert.equal(a.sample.kind,'short');assert.equal(a.rate,1);assert.notEqual(a.sample.rr,b.sample.rr,'round robin');
  assert.equal(pickSample(kit,'strings',62,.8,2).sample.kind,'sustain');
  assert.equal(pickSample(kit,'lowStrings',40,.8,.1).sample.kind,'sustain','no short recordings: the sustain sample plays short');
  assert.equal(pickSample(kit,'cymbal',undefined,.3).sample.layer,'soft');
  assert.equal(pickSample(kit,'cymbal',undefined,.9).rate,1);
  for(const [inst,choices] of Object.entries(kitMap)){assert.ok(inst in instruments,inst);assert.ok(choices.length);}
});

test('playNote: no kit plays the synth voice; a covered note plays the recording alone',()=>{
  const event={inst:'strings',time:0,dur:2,midi:62,vel:.8};
  const synthOnly=fakeContext(),voice=playNote(synthOnly,createShared(synthOnly),{},event);
  assert.ok(voice && !voice.sampled);assert.ok(synthOnly.created.includes('osc'),'the synth voice is built');
  const missing=fakeContext(),noRecording=playNote(missing,createShared(missing,kit),{},{...event,inst:'choir'});
  assert.ok(noRecording && !noRecording.sampled,'an instrument the kit lacks falls back to synth');
  const short=fakeContext();
  assert.ok(playNote(short,createShared(short,kit),{},{...event,dur:shortBelow/2}).sampled,'short notes use the spiccato recording');
  assert.ok(!short.created.includes('osc'),'no synth voice under a recording');
  const withKit=fakeContext(),both=playNote(withKit,createShared(withKit,kit),{},event);
  assert.ok(both.sampled);assert.ok(both.end>=2);assert.ok(!withKit.created.includes('osc'),'the recording leads alone');
  both.stop(1);assert.ok(both.end<=1.1,'stopping the voice stops the sample');
});

test('fillKit: instruments go live one by one in small batches; a failing instrument stays synthesised',async()=>{
  const files={rate:44100,samples:[{inst:'violin',midi:60,url:'v60'},{inst:'violin',midi:67,url:'v67'},{inst:'horn',midi:50,url:'h50'},{inst:'harp',midi:60,url:'bad'}]};
  const kit=createKit(),seen=[];let pauses=0;
  const fetchFn=async url=>url==='bad'?{ok:false,status:404}:{ok:true,arrayBuffer:async()=>new ArrayBuffer(100)};
  const context={decodeAudioData:async()=>({length:1000,numberOfChannels:2,duration:1})};
  const done=await fillKit(kit,context,files,{fetchFn,batch:1,pause:async()=>{pauses++;seen.push(Object.keys(kit.instruments).join());}});
  assert.equal(done,kit);assert.ok(kit.ready);assert.equal(kit.failed,1);
  assert.deepEqual(Object.keys(kit.instruments).sort(),['horn','violin']);
  assert.equal(seen[0],'','violin is not live until both its samples decode');assert.ok(pauses>=3);
  assert.equal(kit.decodedBytes,3*1000*2*4);
  assert.ok(kitCovers(kit,'strings'));assert.ok(!kitCovers(kit,'harp'),'harp failed: its notes stay synthesised');
  const offline=createKit();
  assert.equal((await fillKit(offline,context,files,{fetchFn:async()=>{throw new Error('offline');},pause:async()=>{}})).failed,3);
  assert.deepEqual(offline.instruments,{});
});

test('the shipped kit: every generated sample entry exists, with provenance and the CC0 licence',()=>{
  assert.ok(musicKitFiles.samples.length>=150);
  for(const s of musicKitFiles.samples){assert.ok(existsSync(fileURLToPath(s.url)),String(s.url));assert.ok(s.inst in kitInstruments,s.inst);}
  const provenance=JSON.parse(readFileSync(new URL('./assets/music-kit/provenance.json',import.meta.url),'utf8'));
  assert.equal(provenance.licence,'CC0-1.0');assert.equal(provenance.files.length,musicKitFiles.samples.length);
  assert.match(readFileSync(new URL('./assets/music-kit/LICENSE-CC0.txt',import.meta.url),'utf8'),/CC0 1\.0 Universal/);
});

test('the recorded orchestra covers every voice in the exploration, station signatures, tension and battle arrangements',()=>{
  const orchestra=createKit();
  for(const sample of musicKitFiles.samples)(orchestra.instruments[sample.inst]??=[]).push(sample);
  for(const id of ['quiet.earth','quiet.minbari','quiet.centauri','quiet.veil','quiet.horizon','tension','battle','battle.fleet','battle.attack','stinger.berth','stinger.launch','stinger.chapter']){
    const {events,secondsPerBeat}=compileCue(cues[id]);
    for(const e of events){
      assert.ok(pickSample(orchestra,e.inst,e.midi,e.vel,e.dur*secondsPerBeat),
        id+' '+e.stem+' at beat '+e.beat+' lacks a recording for '+e.inst+' '+e.midi);
    }
  }
});

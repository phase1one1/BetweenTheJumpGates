import test from 'node:test';
import assert from 'node:assert/strict';
import {landingAmbience,renderLandingRoom} from './landing-audio.js';
import {loudnessM,peakDb} from './audio-mix.mjs';

test('port and room change the audible waveform, with deterministic bounded loop levels',()=>{
 const rate=16000;
 const fingerprints=new Set();
 for(const port of ['station','surface','harbor','spur','minbar-port','other-berth']){
   for(const room of ['news','shipyard','outfitter','market','bar','missions']){
     const wave=new Float32Array(rate*5);
     renderLandingRoom(wave,rate,port,room);
     let energy=0,peak=0;
     for(const value of wave){energy+=value**2;peak=Math.max(peak,Math.abs(value));}
     assert.ok(Math.sqrt(energy/wave.length)>.012 && peak<.9,port+' '+room);
     fingerprints.add(wave.slice(500,520).join(','));
   }
 }
 assert.equal(fingerprints.size,36);
});

function audioRig(){
  const buffers=[],sources=[],gains=[];
  const node=()=>({connect(destination){this.destination=destination;},disconnect(){this.destination=null;}});
  const context={currentTime:0,state:'running',
    createBuffer(channels,n,rate){
      assert.equal(channels,1);
      const wave=new Float32Array(n);
      const buffer={rate,wave,getChannelData:()=>wave};
      buffers.push(buffer);return buffer;
    },
    createGain(){
      const gain={ramps:[],setTargetAtTime(value,time,tc){this.ramps.push({value,time,tc});}};
      const bus={...node(),gain};gains.push(bus);return bus;
    },
    createBufferSource(){
      const source={...node(),start(){this.started=true;},stop(when){this.stopsAt=when;}};
      sources.push(source);return source;
    },
  };
  return {context,buffers,sources,gains,...landingAmbience(context,{})};
}

test('rooms have long irregular activity, restrained peaks and repeatable levels',()=>{
  const {update,sources}=audioRig();
  for(const section of ['bar','news','outfitter','market','missions','shipyard','empty']){
    update('station',section);
    const source=sources.at(-1),{wave,rate}=source.buffer;
    assert.ok(wave.length/rate>20);
    const check=new Float32Array(wave.length);
    renderLandingRoom(check,rate,'station',section);
    assert.deepEqual(check,wave);
    assert.notDeepEqual(wave.subarray(0,rate*5),wave.subarray(rate*5,rate*10));
    const trim=20*Math.log10(source.destination.gain.ramps[0].value);
    const loudness=loudnessM(wave,rate)+trim;
    assert.ok(loudness>=-37 && loudness<=-29,section+' '+loudness);
    assert.ok(peakDb(wave)+trim<-12);
  }
});

test('a public deck hears one transmission per gate opening, without per-frame nodes or synthesis',()=>{
  const {update,context,sources,gains,buffers,halt}=audioRig();
  update('station','news');
  const allocated=buffers.length;
  for(let i=0;i<100;i++)update('station','news',true);
  assert.equal(sources.length,2);
  assert.equal(gains.length,1);assert.equal(buffers.length,allocated);
  const [bed,radio]=sources;
  assert.ok(bed.loop && !radio.loop && bed.destination===radio.destination);
  radio.onended();assert.equal(radio.destination,null);
  update('station','news',true);assert.equal(sources.length,2);
  update('station','news',false);update('station','news',true);
  assert.equal(sources[2].buffer,radio.buffer);
  context.currentTime=4;
  update('station','missions',false);update('station','missions',true);
  assert.equal(sources.length,4,'private workrooms are isolated');
  assert.ok(bed.stopsAt>4 && bed.stopsAt===sources[2].stopsAt);
  assert.equal(bed.destination.gain.ramps.at(-1).value,0);
  assert.equal(sources[3].destination.gain.value,0);
  assert.ok(sources[3].destination.gain.ramps[0].tc>0);
  update('station','news');
  assert.equal(sources[4].buffer,bed.buffer,'returning reuses the bed');
  assert.equal(bed.stopsAt,context.currentTime,'only one room may retire at once');
  halt();halt();
  for(const source of sources)source.onended();
  assert.ok(sources.every(s=>s.destination===null)&&gains.every(g=>g.destination===null));
});

test('room cache remains smaller than the old eight five-second mono beds',()=>{
  const {update,buffers}=audioRig();
  for(const room of ['bar','news','shipyard'])update('station',room);
  assert.ok(buffers.reduce((n,b)=>n+b.wave.length,0)<8*5*16000);
  const count=buffers.length;
  update('station','market');update('station','bar');
  assert.equal(buffers.length,count+2,'oldest room was evicted');
});

// Browser side of farewell-audio-edge.mjs: measures recorded passages, and renders a scored station demolition (music plus the charges' thuds)
// offline for both soundtracks through the game's own players. Loudness is BS.1770-style momentary (400 ms), as in music-preview-page.mjs.
import {kWeightCoefficients} from '../../apps/client/audio-mix.mjs';

const RATE=48000,db=v=>v>0?10*Math.log10(v):-200;
function biquad(x,{b,a}){
  const y=new Float32Array(x.length);let x1=0,x2=0,y1=0,y2=0;
  for(let i=0;i<x.length;i++){const v=b[0]*x[i]+b[1]*x1+b[2]*x2-a[1]*y1-a[2]*y2;x2=x1;x1=x[i];y2=y1;y1=v;y[i]=v;}
  return y;
}
// One value every `hop` seconds: the 400 ms window centred on that time.
export function momentary(buffer,hop=.25){
  const rate=buffer.sampleRate,half=Math.round(.2*rate),out=[];
  const k=Array.from({length:buffer.numberOfChannels},(_,i)=>{let y=buffer.getChannelData(i);for(const s of kWeightCoefficients(rate))y=biquad(y,s);return y;});
  for(let t=0;t<=buffer.duration;t+=hop){
    const c=Math.round(t*rate),from=Math.max(0,c-half),to=Math.min(k[0].length,c+half);let sum=0;
    for(const ch of k)for(let i=from;i<to;i++)sum+=ch[i]*ch[i];
    out.push(Math.round(10*(-.691+db(sum/Math.max(1,to-from))))/10);
  }
  return out;
}
// Pitch-class energy (C..B) of a span, by Goertzel over four octaves: enough to name the key a passage rests in.
export function chroma(buffer,from=0,to=buffer.duration){
  const rate=buffer.sampleRate,x=buffer.getChannelData(0).subarray(Math.round(from*rate),Math.round(to*rate)),out=new Array(12).fill(0);
  for(let midi=48;midi<96;midi++){
    const w=2*Math.PI*440*2**((midi-69)/12)/rate,c=2*Math.cos(w),size=Math.round(.25*rate);
    for(let s=0;s+size<=x.length;s+=size){let a=0,b=0;for(let i=s;i<s+size;i++){const v=x[i]+c*a-b;b=a;a=v;}out[midi%12]+=a*a+b*b-c*a*b;}
  }
  const top=Math.max(...out);return Object.fromEntries(['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'].map((name,i)=>[name,Math.round(100*out[i]/top)]));
}
globalThis.measureRecordings=async ids=>{
  const {tracks}=await import('../../apps/client/music/recorded/manifest.mjs'),rows=[];
  for(const id of ids){
    const track=tracks.find(row=>row.id===id),bytes=await (await fetch('/apps/client/music/recorded/'+id+'.ogg')).arrayBuffer();
    const buffer=await new OfflineAudioContext(2,1,RATE).decodeAudioData(bytes),curve=momentary(buffer,1);
    rows.push({id,title:track.title,seconds:Math.round(buffer.duration*100)/100,curve,start:chroma(buffer,0,6),end:chroma(buffer,buffer.duration-6)});
  }
  return rows;
};


// ---------- the farewell as the game plays it: lamp, lights out, charges, drift, record
// The real music player runs on an offline context that is stopped every STEP seconds of sound to be updated, like the game's own frame.
const STEP=.1,BEFORE=8,RECORD=22;
const files=new Map(),wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function renderSet(soundtrack){
  const [{createMusicPlayer},{createScoreEngine},{createDemolitionAudio,renderThud},{levelWithCeiling,eventSpec,dbToGain},{chargeSchedule},{lastLightMissions}]=await Promise.all([
    import('../../apps/client/music/music-player.js'),import('../../apps/client/music/score-engine.js'),import('../../apps/client/demolition-audio.mjs'),
    import('../../apps/client/audio-mix.mjs'),import('../../packages/sim/station-charges.mjs'),import('../../content/missions/last-light.mjs')]);
  const nodes=lastLightMissions[0].nodes,effect=nodes.dark.enter.find(row=>row.type==='stationBreakup');
  const wire={id:'b',levels:effect.levels,dark:effect.darkSeconds,seconds:effect.breakSeconds,charges:effect.charges},plan=chargeSchedule(wire);
  const lamp=BEFORE,dark=lamp+nodes.answer.objective.seconds,home=dark+nodes.dark.objective.seconds,total=home+RECORD;
  const real=new OfflineAudioContext(2,Math.round(total*RATE),RATE);
  // While it is being updated an offline context calls itself suspended; the player must see it running, as in the game.
  const context=new Proxy(real,{get(target,key){if(key==='state')return 'running';const value=target[key];return typeof value==='function'?value.bind(target):value;}});
  const own=globalThis.fetch;
  globalThis.fetch=async(url,...rest)=>{const key=String(url);if(!files.has(key))files.set(key,await (await own(url,...rest)).arrayBuffer());return new Response(files.get(key).slice(0));};
  let engine;const music=real.createGain(),thuds=real.createGain();music.connect(real.destination);thuds.connect(real.destination);
  const player=createMusicPlayer(context,music,{now:()=>real.currentTime,soundtrack,engineFactory:(ctx,options)=>(engine=createScoreEngine(ctx,{...options,timers:false}))});
  const buffers={},played=[];
  for(const [id,heavy] of [['station.charge',false],['station.lastCharge',true]]){
    const wave=levelWithCeiling(renderThud(RATE,heavy),RATE,eventSpec(id).target),buffer=real.createBuffer(1,wave.length,RATE);buffer.copyToChannel(wave,0);buffers[id]=buffer;
  }
  const demolition=createDemolitionAudio((id,{gainDb,pitch})=>{
    const source=real.createBufferSource(),gain=real.createGain();source.buffer=buffers[id];source.playbackRate.value=pitch;gain.gain.value=dbToGain(gainDb);
    source.connect(gain);gain.connect(thuds);source.start(real.currentTime);played.push({at:real.currentTime,id});
  });
  const state=t=>{
    const at=t<lamp?['lamp',t]:t<dark?['answer',t-lamp]:['dark',t-dark],node=nodes[at[0]];
    const active=t<home?{runId:'r',joined:true,status:'active',systemId:'epsilon',musicNext:t<lamp?'signal':t<dark?'farewell':undefined,
      music:typeof node.music==='object'?{id:'r:'+at[0],age:at[1],...node.music}:node.music}:null;
    return {systemId:'epsilon',systemProfile:{culture:'earth'},pilots:[{id:'p',x:0,y:0,z:0,shield:40,hull:120}],missionSystem:{active},
      ...(at[0]==='dark'&&t<home&&{stationBreakups:[{...wire,age:at[1]}]})};
  };
  let closing=false,spoke=false,drift=0;
  async function frame(t){
    if(t>=home+.5&&!closing){closing=true;player.closing(true);}
    const line=dark+(nodes.dark.events.find(event=>event.hail)?.after??0);
    if(t>=line&&!spoke){spoke=true;player.duck();}
    player.update(state(t),'p');demolition.update(state(t));
    const entering=[0,lamp,dark,home+.5].some(mark=>t>=mark&&t<mark+STEP*2);
    if(entering)for(let i=0;i<200;i++){await wait(50);const kit=player.diagnostics().kit;if(i>25&&(!kit||kit.ready))break;}
    else await wait(0);
    engine?.pump();drift=Math.max(drift,Math.abs(player.diagnostics().scene?.drift??0));
  }
  for(let i=1;i*STEP<total;i++)real.suspend(i*STEP).then(()=>frame(i*STEP)).catch(error=>console.error(String(error))).finally(()=>real.resume());
  await frame(0);
  const buffer=await real.startRendering(),stats=player.diagnostics();try{player.dispose();}catch(error){stats.disposeAfterEnd=String(error);}globalThis.fetch=own;
  // The scene without the bed that was playing before the lamp.
  return {buffer,marks:{lamp,dark,first:dark+plan.first,last:dark+plan.last,line:dark+(nodes.dark.events.find(event=>event.hail)?.after??0),home},
    charges:plan.charges.map(row=>dark+row.at),thuds:played,drift,stats};
}
globalThis.renderFarewell=async()=>{
  const rows=[];
  for(const soundtrack of ['cinematic','original']){
    const result=await renderSet(soundtrack),{buffer,marks}=result,curve=momentary(buffer,.1),near=(a,b)=>{let best=Math.round(a*10);for(let i=best;i<=b*10&&i<curve.length;i++)if(curve[i]>curve[best])best=i;return {at:best/10,lufs:curve[best]};};
    let peak=0;for(let c=0;c<2;c++)for(const v of buffer.getChannelData(c))peak=Math.max(peak,Math.abs(v));
    const mean=(a,b)=>Math.round(10*(curve.slice(a*10,b*10).reduce((sum,v)=>sum+Math.max(-70,v),0)/((b-a)*10)))/10;
    const loudest=near(marks.dark,marks.home);
    rows.push({soundtrack,marks,samplePeakDb:Math.round(200*Math.log10(peak))/10,loudest,fromLastCharge:Math.round(100*(loudest.at-marks.last))/100,thuds:result.thuds.length,charges:result.charges.length,drift:result.drift,
      call:near(marks.lamp,marks.dark),stillness:mean(marks.first-2.2,marks.first-.2),firstTen:mean(marks.first,marks.first+10),beforeLast:mean(marks.last-3,marks.last-.5),underLine:mean(marks.line,marks.line+6),beforeRecord:mean(marks.home-5,marks.home),
      record:near(marks.home,buffer.duration),ends:curve.at(-5),late:result.stats.engine?.late??0,fallback:result.stats.fallback,disposeAfterEnd:result.stats.disposeAfterEnd,curve});
    await save('farewell-'+soundtrack+'.ogg',await oggOpus(buffer));
    await save('farewell-'+soundtrack+'.png',await picture(soundtrack,curve,marks,result.charges));
  }
  return rows;
};
const save=async(name,body)=>{const reply=await fetch('/save/'+name,{method:'POST',body});if(!reply.ok)throw Error('could not save '+name);};
function picture(name,curve,marks,charges){
  const canvas=Object.assign(document.createElement('canvas'),{width:1280,height:420}),g=canvas.getContext('2d'),seconds=curve.length/10;
  const x=t=>50+t/seconds*1210,y=v=>30+(-10-Math.max(-60,Math.min(-5,v)))/50*340;
  g.fillStyle='#fff';g.fillRect(0,0,1280,420);g.font='13px sans-serif';g.fillStyle='#222';g.fillText('Farewell, '+name+': loudness (momentary LUFS) of music and thuds together; seconds along the foot',50,18);
  for(let v=-10;v>=-60;v-=10){g.strokeStyle='#ddd';g.beginPath();g.moveTo(50,y(v));g.lineTo(1260,y(v));g.stroke();g.fillText(v,18,y(v)+4);}
  for(let t=0;t<seconds;t+=10)g.fillText(t,x(t)-6,392);
  g.strokeStyle='#e8a13a';for(const at of charges){g.beginPath();g.moveTo(x(at),350);g.lineTo(x(at),370);g.stroke();}
  let row=0;for(const [label,at] of Object.entries(marks)){g.strokeStyle='#b03030';g.beginPath();g.moveTo(x(at),30);g.lineTo(x(at),370);g.stroke();g.fillStyle='#b03030';g.fillText(label,x(at)+3,42+row++%2*14);}
  g.strokeStyle='#1a4f8a';g.lineWidth=1.6;g.beginPath();curve.forEach((v,i)=>g[i?'lineTo':'moveTo'](x(i/10),y(v)));g.stroke();
  return new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
}
// Opus through the browser's own encoder, in a minimal Ogg wrapper (RFC 7845): one packet a page.
async function oggOpus(buffer){
  const packets=[],encoder=new AudioEncoder({output:chunk=>{const data=new Uint8Array(chunk.byteLength);chunk.copyTo(data);packets.push({data,samples:Math.round(chunk.duration*.048)});},error:error=>{throw error;}});
  encoder.configure({codec:'opus',sampleRate:RATE,numberOfChannels:2,bitrate:160000});
  const size=RATE;
  for(let at=0;at<buffer.length;at+=size){
    const frames=Math.min(size,buffer.length-at),data=new Float32Array(frames*2);
    for(let c=0;c<2;c++)data.set(buffer.getChannelData(c).subarray(at,at+frames),c*frames);
    const audio=new AudioData({format:'f32-planar',sampleRate:RATE,numberOfFrames:frames,numberOfChannels:2,timestamp:Math.round(at/RATE*1e6),data});
    encoder.encode(audio);audio.close();
  }
  await encoder.flush();encoder.close();
  const table=Uint32Array.from({length:256},(_,i)=>{let r=i<<24;for(let k=0;k<8;k++)r=r&0x80000000?(r<<1)^0x04c11db7:r<<1;return r>>>0;});
  const pages=[];let sequence=0;
  const page=(data,granule,flags)=>{
    const lacing=[];let left=data.length;while(left>=255){lacing.push(255);left-=255;}lacing.push(left);
    const out=new Uint8Array(27+lacing.length+data.length),view=new DataView(out.buffer);
    out.set([79,103,103,83,0,flags]);view.setBigUint64(6,BigInt(granule),true);view.setUint32(14,20260,true);view.setUint32(18,sequence++,true);out[26]=lacing.length;out.set(lacing,27);out.set(data,27+lacing.length);
    let crc=0;for(const byte of out)crc=((crc<<8)^table[((crc>>>24)^byte)&255])>>>0;view.setUint32(22,crc,true);pages.push(out);
  };
  const text=value=>new TextEncoder().encode(value),head=new Uint8Array(19),hv=new DataView(head.buffer);
  head.set(text('OpusHead'));head[8]=1;head[9]=2;hv.setUint16(10,312,true);hv.setUint32(12,RATE,true);page(head,0,2);
  const tags=new Uint8Array(20);tags.set(text('OpusTags'));new DataView(tags.buffer).setUint32(8,4,true);tags.set(text('game'),12);page(tags,0,0);
  let granule=0;packets.forEach((packet,i)=>{granule+=packet.samples;page(packet.data,granule,i===packets.length-1?4:0);});
  return new Blob(pages,{type:'audio/ogg'});
}
globalThis.audioReady=true;

// Browser side of tools/validation/music-preview-edge.mjs: renders a score preview offline (OfflineAudioContext),
// measures it and uploads a 16-bit WAV and a spectrogram PNG to the preview server. Loaded as a module by the
// preview page; exposes globalThis.renderPreview(spec).
//
// Loudness is BS.1770-style: K-weighting (the audio-mix.mjs coefficients at the render rate, 44.1 kHz, so within a
// few tenths of a LU of the 48 kHz reference), integrated over 400 ms blocks with the -70 LUFS absolute and -10 LU
// relative gates; short-term is a 3 s window every 1 s. Peaks are sample peaks (no true-peak oversampling).
import {createScoreEngine} from '../../apps/client/music/score-engine.js';
import {cues} from '../../apps/client/music/cues/index.mjs';
import {compileCue,scaleReport} from '../../apps/client/music/score.mjs';
import {kWeightCoefficients} from '../../apps/client/audio-mix.mjs';
import {loadKit} from '../../apps/client/music/sample-kit.mjs';
// The sampled layer's kit (served from .tmp/vsco/kit at /kit/), decoded once and shared by every render.
globalThis.musicKit=async function(){
  globalThis.musicKitPromise??=loadKit(new OfflineAudioContext(1,1,44100),'/kit/',{log:m=>console.warn(m)});
  return globalThis.musicKitPromise;
};

const RATE=44100;
function biquad(x,{b,a}){
  const y=new Float32Array(x.length);let x1=0,x2=0,y1=0,y2=0;
  for(let i=0;i<x.length;i++){const v=b[0]*x[i]+b[1]*x1+b[2]*x2-a[1]*y1-a[2]*y2;x2=x1;x1=x[i];y2=y1;y1=v;y[i]=v;}
  return y;
}
const db=v=>v>0?10*Math.log10(v):-200;
function loudness(channels,rate,from=0,to=channels[0].length){
  const k=channels.map(ch=>{let y=ch.subarray(from,to);for(const s of kWeightCoefficients(rate))y=biquad(y,s);return y;});
  const block=Math.round(.4*rate),hop=Math.round(.1*rate),blocks=[];
  for(let s=0;s+block<=k[0].length;s+=hop){let sum=0;for(const ch of k)for(let i=s;i<s+block;i++)sum+=ch[i]*ch[i];blocks.push(sum/block);}
  const lufs=p=>-.691+db(p);
  const abs=blocks.filter(p=>lufs(p)>-70),mean=a=>a.reduce((x,y)=>x+y,0)/Math.max(1,a.length);
  const rel=lufs(mean(abs))-10,gated=abs.filter(p=>lufs(p)>rel);
  const short=[],win=3*rate,step=rate;
  for(let s=0;s+win<=k[0].length;s+=step){let sum=0;for(const ch of k)for(let i=s;i<s+win;i+=2)sum+=ch[i]*ch[i];short.push(lufs(sum/(win/2)));}
  const sorted=short.filter(v=>v>-70).sort((a,b)=>a-b);
  return {momentary:blocks.map(lufs),integrated:gated.length?lufs(mean(gated)):-200,shortTerm:short,shortMedian:sorted[Math.floor(sorted.length/2)]??-200,shortMax:sorted.at(-1)??-200,shortMin:sorted[0]??-200};
}
function peakDb(channels,from=0,to=channels[0].length){let p=0;for(const ch of channels)for(let i=from;i<to;i++)p=Math.max(p,Math.abs(ch[i]));return 20*Math.log10(p||1e-10);}
function rmsDb(channels,from,to){let s=0,n=0;for(const ch of channels)for(let i=from;i<to;i++){s+=ch[i]*ch[i];n++;}return 10*Math.log10(s/Math.max(1,n)||1e-20);}
function fft(re,im){
  const n=re.length;
  for(let i=1,j=0;i<n;i++){let bit=n>>1;for(;j&bit;bit>>=1)j^=bit;j^=bit;if(i<j){[re[i],re[j]]=[re[j],re[i]];[im[i],im[j]]=[im[j],im[i]];}}
  for(let len=2;len<=n;len<<=1){
    const ang=-2*Math.PI/len,wr=Math.cos(ang),wi=Math.sin(ang);
    for(let i=0;i<n;i+=len){let cr=1,ci=0;for(let j=0;j<len/2;j++){
      const ar=re[i+j],ai=im[i+j],br=re[i+j+len/2]*cr-im[i+j+len/2]*ci,bi=re[i+j+len/2]*ci+im[i+j+len/2]*cr;
      re[i+j]=ar+br;im[i+j]=ai+bi;re[i+j+len/2]=ar-br;im[i+j+len/2]=ai-bi;const t=cr*wr-ci*wi;ci=cr*wi+ci*wr;cr=t;}}
  }
}
// Spectral frames of the mono mix: energy shares above 6 kHz and below 120 Hz, and the spectrogram columns.
function spectrum(mono,rate,size=4096,hop=2048){
  const win=new Float32Array(size).map((_,i)=>.5-.5*Math.cos(2*Math.PI*i/size));
  const frames=[];let high=0,low=0,total=0;
  for(let s=0;s+size<=mono.length;s+=hop){
    const re=new Float32Array(size),im=new Float32Array(size);
    for(let i=0;i<size;i++)re[i]=mono[s+i]*win[i];
    fft(re,im);
    const mag=new Float32Array(size/2);
    for(let b=1;b<size/2;b++){const p=re[b]*re[b]+im[b]*im[b];mag[b]=p;const f=b*rate/size;total+=p;if(f>6000)high+=p;if(f<120)low+=p;}
    frames.push(mag);
  }
  // Spectral tilt: octave-band energies (centres 500 Hz to 8 kHz) of the long-term spectrum, slope in dB per octave
  // by least squares. A recorded orchestra sits near -4.5 dB/octave.
  const sum=new Float64Array(size/2);for(const f of frames)for(let b=0;b<size/2;b++)sum[b]+=f[b];
  const centres=[500,1000,2000,4000,8000],levels=centres.map(fc=>{let e=0;for(let b=1;b<size/2;b++){const f=b*rate/size;if(f>=fc/Math.SQRT2 && f<fc*Math.SQRT2)e+=sum[b];}return db(e);});
  const xs=centres.map((_,i)=>i),mx=2,my=levels.reduce((a,b)=>a+b,0)/levels.length;
  const tilt=xs.reduce((a,x,i)=>a+(x-mx)*(levels[i]-my),0)/xs.reduce((a,x)=>a+(x-mx)**2,0);
  return {frames,highShare:high/Math.max(1e-20,total),lowShare:low/Math.max(1e-20,total),tilt,bands:levels.map(v=>Math.round((v-levels[0])*10)/10)};
}
function drawSpectrogram(frames,rate,size,seconds,short,title,marks){
  const W=1000,H=360,top=24,plotH=300,canvas=document.createElement('canvas');canvas.width=W;canvas.height=H;
  const g=canvas.getContext('2d');g.fillStyle='#000';g.fillRect(0,0,W,H);
  // Colours span 75 dB below the loudest bin of the whole preview, so quiet and loud cues are drawn on their own scale.
  let top2=0;for(const fr of frames)for(const v of fr)if(v>top2)top2=v;const ref=db(top2);
  const fLo=40,fHi=16000,img=g.createImageData(W,plotH);
  for(let x=0;x<W;x++){
    const frame=frames[Math.min(frames.length-1,Math.floor(x/W*frames.length))];
    for(let y=0;y<plotH;y++){
      const f=fLo*(fHi/fLo)**(1-y/plotH),b=Math.max(1,Math.min(size/2-1,Math.round(f*size/rate)));
      const v=Math.max(0,Math.min(1,(db(frame[b])-ref+75)/75));
      const i=(y*W+x)*4;img.data[i]=255*Math.min(1,v*1.6);img.data[i+1]=255*Math.max(0,v*1.6-.6);img.data[i+2]=255*Math.max(0,.6-Math.abs(v-.3)*2);img.data[i+3]=255;
    }
  }
  g.putImageData(img,0,top);
  g.fillStyle='#ccc';g.font='12px sans-serif';g.fillText(title,6,15);
  for(const f of [100,1000,6000]){const y=top+plotH*(1-Math.log(f/fLo)/Math.log(fHi/fLo));g.fillStyle='#4af';g.fillRect(0,y,8,1);g.fillText(f>=1000?f/1000+'k':String(f),10,y+4);}
  for(let t=0;t<=seconds;t+=10){const x=t/seconds*W;g.fillStyle='#666';g.fillRect(x,top+plotH,1,6);g.fillText(t+'s',x+2,H-20);}
  // Short-term loudness line (-40 to -10 LUFS) in the strip under the plot.
  g.strokeStyle='#fff';g.beginPath();
  short.forEach((v,i)=>{const x=(i+1.5)/seconds*W,y=H-4-Math.max(0,Math.min(1,(v+40)/30))*14;i?g.lineTo(x,y):g.moveTo(x,y);});g.stroke();
  for(const m of marks??[]){const x=m.at/seconds*W;g.fillStyle='#0f0';g.fillRect(x,top,1,plotH);g.fillText(m.label,x+3,top+12);}
  return new Promise(r=>canvas.toBlob(r,'image/png'));
}
function wav16(channels,rate){
  const n=channels[0].length,ch=channels.length,buf=new ArrayBuffer(44+n*ch*2),v=new DataView(buf);
  const w=(o,s)=>[...s].forEach((c,i)=>v.setUint8(o+i,c.charCodeAt(0)));
  w(0,'RIFF');v.setUint32(4,36+n*ch*2,true);w(8,'WAVE');w(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,ch,true);
  v.setUint32(24,rate,true);v.setUint32(28,rate*ch*2,true);v.setUint16(32,ch*2,true);v.setUint16(34,16,true);w(36,'data');v.setUint32(40,n*ch*2,true);
  let o=44;for(let i=0;i<n;i++)for(let c=0;c<ch;c++){const s=Math.max(-1,Math.min(1,channels[c][i]));v.setInt16(o,s<0?s*32768:s*32767,true);o+=2;}
  return new Blob([buf],{type:'audio/wav'});
}
async function upload(name,blob){const r=await fetch('/save?name='+encodeURIComponent(name),{method:'POST',body:blob});if(!r.ok)throw new Error('upload '+name+' '+r.status);}

// spec: {name, seconds, script:[{at, cue?, intensity?, align?, startBar?, stinger?}], stopAt?, tail?, seam?:{at}, save:true}
globalThis.renderPreview=async function(spec){
  const tail=spec.tail??6,total=spec.seconds+tail,ctx=new OfflineAudioContext(2,Math.ceil(total*RATE),RATE);
  // spec.derive {id, base, stems:[names]} renders a cue with only some stems (debugging cost and balance).
  const all={...cues};
  if(spec.derive){const base=cues[spec.derive.base];all[spec.derive.id]={...base,id:spec.derive.id,stems:Object.fromEntries(spec.derive.stems.map(n=>[n,base.stems[n]]))};}
  // The render runs like the live game: it suspends every 250 ms, the script and the engine's pump run against the
  // context clock (lookahead 1 s), then it resumes. Nodes exist only about a second ahead, as they do live, so the
  // realtime factor is a fair CPU figure for this machine's Edge (software, one render thread).
  const kit=spec.kit?await globalThis.musicKit():null;
  if(spec.kit && !kit)throw new Error('kit requested but not loaded');
  const engine=createScoreEngine(ctx,{output:ctx.destination,cues:all,clock:()=>ctx.currentTime,timers:false,release:true,kit});
  const script=[...spec.script].sort((a,b)=>a.at-b.at);let next=0;
  const marks=[],step=.25,fade=spec.stopFade??2;let stats,voicesAfter;
  const at=(t,fn)=>ctx.suspend(Math.round(t*RATE/128)*128/RATE).then(()=>{try{fn();}finally{ctx.resume();}});
  for(let t=0;t<spec.seconds-1e-6;t+=step)at(t,()=>{
    while(next<script.length && script[next].at<=t+1e-9){
      const s=script[next++];
      if(s.stinger)engine.stinger(s.stinger);else engine.play(s.cue,{intensity:s.intensity??1,align:s.align??'phrase',startBar:s.startBar??0,fadeIn:s.fadeIn});
      marks.push({at:s.at,label:s.stinger??(s.cue+(s.intensity>1?' i'+s.intensity:''))});
    }
    engine.pump();
  });
  at(spec.seconds,()=>{engine.stop(fade);stats=engine.stats;});
  for(let t=spec.seconds+step;t<total-.5;t+=step)at(t,()=>engine.pump());
  at(spec.seconds+fade+.6,()=>{voicesAfter=engine.voicesAt();});
  const wall0=performance.now();
  const buffer=await ctx.startRendering();
  engine.dispose();
  if(spec.keepBuffer)globalThis.lastPreviewBuffer=buffer;
  const wall=(performance.now()-wall0)/1000;
  const channels=[buffer.getChannelData(0),buffer.getChannelData(1)];
  const playEnd=Math.floor(spec.seconds*RATE);
  const mono=new Float32Array(playEnd);for(let i=0;i<playEnd;i++)mono[i]=.5*(channels[0][i]+channels[1][i]);
  const loud=loudness(channels,RATE,0,playEnd),sp=spectrum(mono,RATE);
  const tailRms=rmsDb(channels,Math.floor((total-1)*RATE),Math.floor(total*RATE)-1);
  // Loop seam: the largest second difference within 30 ms of the seam against the 99.9th percentile elsewhere.
  let seam;
  if(spec.seam){
    const c=Math.floor(spec.seam.at*RATE),w=Math.floor(.03*RATE),d=[];let seamMax=0;
    for(let i=2;i<playEnd;i++){const v=Math.abs(mono[i]-2*mono[i-1]+mono[i-2]);if(Math.abs(i-c)<=w)seamMax=Math.max(seamMax,v);else if(i%7===0)d.push(v);}
    d.sort((a,b)=>a-b);const p999=d[Math.floor(d.length*.999)];
    seam={at:spec.seam.at,seamMax,p999,ratio:seamMax/Math.max(1e-9,p999)};
  }
  if(spec.save!==false){
    await upload(spec.name+'.wav',wav16(channels,RATE));
    await upload(spec.name+'.png',await drawSpectrogram(sp.frames,RATE,4096,spec.seconds,loud.shortTerm,spec.name+'  (log 40 Hz-16 kHz, 75 dB colour range; white line: short-term LUFS -40..-10)',marks));
  }
  const cueIds=[...new Set(script.map(s=>s.stinger??s.cue))];
  // Movement within phrases: for each phrase window, the spread (90th minus 10th percentile) of the 400 ms momentary
  // loudness; the median over phrases. A cue of static blocks scores near 0 LU.
  const first=all[cueIds[0]],phraseSec=(first.phraseBars??first.loopBars)*first.meter*60/first.tempo,perPhrase=Math.max(4,Math.round(phraseSec/.1));
  const spreads=[];
  for(let s=0;s+perPhrase<=loud.momentary.length;s+=perPhrase){
    const w=loud.momentary.slice(s,s+perPhrase).filter(v=>v>-70).sort((a,b)=>a-b);
    if(w.length>perPhrase/2)spreads.push(w[Math.floor(w.length*.9)]-w[Math.floor(w.length*.1)]);
  }
  spreads.sort((a,b)=>a-b);const movement=spreads[Math.floor(spreads.length/2)]??0;
  return {name:spec.name,seconds:spec.seconds,integrated:loud.integrated,shortMedian:loud.shortMedian,shortMax:loud.shortMax,shortMin:loud.shortMin,
    shortTerm:loud.shortTerm.map(v=>Math.round(v*10)/10),peakDb:peakDb(channels,0,playEnd),highShare:sp.highShare,tilt:sp.tilt,bands:sp.bands,movement,phraseSeconds:phraseSec,lowShare:sp.lowShare,tailRmsDb:tailRms,
    voicesAfterStop:voicesAfter,peakVoices:stats.peakVoices,sampled:stats.sampled,stolen:stats.stolen,scheduled:stats.scheduled,renderSeconds:wall,realtimeFactor:total/wall,seam,
    scales:Object.fromEntries(cueIds.map(id=>[id,scaleReport(all[id])])),
    loops:Object.fromEntries(cueIds.map(id=>{const c=compileCue(all[id]);return [id,{bars:all[id].loopBars,seconds:c.loopBeats*c.secondsPerBeat,tempo:all[id].tempo}];}))};
};
// A/B: spec.parts rendered one after another with spec.gap seconds of silence between, saved as one WAV.
globalThis.renderAB=async function(spec){
  const buffers=[];
  for(const part of spec.parts){await globalThis.renderPreview({...part,save:false,keepBuffer:true});buffers.push(globalThis.lastPreviewBuffer);}
  const gap=Math.round((spec.gap??1)*RATE),lengths=buffers.map((b,i)=>Math.floor(spec.parts[i].seconds*RATE)+Math.floor(.4*RATE));
  const n=lengths.reduce((a,b)=>a+b,0)+gap*(buffers.length-1),out=new AudioBuffer({numberOfChannels:2,length:n,sampleRate:RATE});
  let o=0;
  buffers.forEach((b,i)=>{for(let c=0;c<2;c++){const src=b.getChannelData(c).subarray(0,lengths[i]),dst=out.getChannelData(c);
    // Short fade at the cut so the A/B switch does not click.
    const fade=Math.floor(.4*RATE);dst.set(src,o);for(let k=0;k<fade;k++)dst[o+lengths[i]-1-k]*=k/fade;}o+=lengths[i]+gap;});
  globalThis.lastPreviewBuffer=out;
  if(spec.save!==false)await upload(spec.name+'.wav',wav16([out.getChannelData(0),out.getChannelData(1)],RATE));
  return {name:spec.name,seconds:n/RATE};
};
globalThis.previewReady=true;

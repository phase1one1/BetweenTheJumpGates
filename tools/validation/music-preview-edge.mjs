// Music previews and objective checks (docs/plans/music-score-plan.md section 4). Windows Node + headless Edge:
//   node tools/validation/music-preview-edge.mjs [--port 3860] [--only name,name]
// Serves the worktree on 127.0.0.1 (static GET of apps/, packages/, tools/validation/; POST /save writes previews),
// renders every cue offline in Edge (tools/validation/music-preview-page.mjs) and writes to .tmp/music-previews/:
// <name>.wav (16-bit, 44.1 kHz stereo), <name>.png (spectrogram with the short-term loudness line) and results.json.
// Checks: loudness (beds: short-term median -18 +/- 3 LUFS; stingers: integrated -18 +/- 4), sample peak under -1 dBFS,
// spectral balance (0.3-2 % of energy above 6 kHz, tilt -4.5 +/- 2 dB/octave over the 500 Hz-8 kHz octave bands,
// under 30 % below 120 Hz), movement within phrases (median 90th-10th percentile momentary loudness spread >= 3 LU), no stuck notes (silence 4 s after the
// stop fade, no voices left), click-free loop seams, every note in its scale or marked chromatic, quiet loop >= 64 bars.
// Audio never plays: Edge runs with --mute-audio and renders offline.
// --sampled renders the same specs with the recordings leading (kit served from .tmp/vsco/kit at /kit/) as <name>-v4,
// plus ab-quiet-earth-v4 and ab-battle-v4 (30 s synth only, 1 s gap, the same 30 s sampled); results-sampled.json, checks-sampled.json.
// --r1 (refinement round 1) renders only the round's new cues (tension, station, critical and its countdown, the four
// race colours) and their seams; with --live it plays tour-r1 (calm, tension, battle, critical, station, two colours)
// and encodes a listen copy of each new cue. Results go to results-r1*.json / checks-r1*.json.
import {createServer} from 'node:http';
import {mkdirSync,readFileSync,writeFileSync,existsSync} from 'node:fs';
import {extname,join,normalize,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {launchEdge,createChecks} from './lib/edge.mjs';
import {cues} from '../../apps/client/music/cues/index.mjs';

const root=resolve(fileURLToPath(new URL('../..',import.meta.url)));
const outDir=join(root,'.tmp','music-previews');mkdirSync(outDir,{recursive:true});
const arg=(name,fallback)=>{const i=process.argv.indexOf('--'+name);return i>0?process.argv[i+1]:fallback;};
const port=Number(arg('port',3860));
const only=arg('only','')?.split(',').filter(Boolean);
const live=process.argv.includes('--live');
const sampled=process.argv.includes('--sampled');
const r1=process.argv.includes('--r1');
const all3=process.argv.includes('--all3'); // round 3 for every other cue: 45 s renders named <name>-r3, and their seams
const r3=process.argv.includes('--r3'); // round 3: the critical rework on recordings only (same specs, -r3 names)
const r2=process.argv.includes('--r2') || r3; // round 2: the critical rework only
const round=r3?'r3':'r2';
const kitDir=join(root,'.tmp','vsco','kit');

const page=`<!doctype html><meta charset="utf-8"><title>music preview</title><script type="module" src="/tools/validation/music-preview-page.mjs"></script><script type="module" src="/tools/validation/music-live-page.mjs"></script>`;
const types={'.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.html':'text/html'};
const server=createServer((req,res)=>{
  const url=new URL(req.url,'http://x');
  if(req.method==='POST' && url.pathname==='/save'){
    const name=url.searchParams.get('name')??'';
    if(!/^[\w.-]+\.(wav|png)$/.test(name) && !/^listen\/[\w.-]+\.webm$/.test(name)){res.writeHead(400).end();return;}
    const chunks=[];req.on('data',c=>chunks.push(c));req.on('end',()=>{mkdirSync(join(outDir,'listen'),{recursive:true});writeFileSync(join(outDir,name),Buffer.concat(chunks));res.writeHead(200).end('ok');});
    return;
  }
  if(url.pathname.startsWith('/kit/')){
    const file=normalize(join(kitDir,decodeURIComponent(url.pathname.slice(5))));
    if(!file.startsWith(kitDir) || !existsSync(file)){res.writeHead(404).end();return;}
    res.writeHead(200,{'content-type':types[extname(file)]??'application/octet-stream'}).end(readFileSync(file));return;
  }
  if(url.pathname==='/music-preview.html'){res.writeHead(200,{'content-type':'text/html'}).end(page);return;}
  const file=normalize(join(root,decodeURIComponent(url.pathname)));
  if(!file.startsWith(root) || !/^[\\/](apps|packages|tools[\\/]validation)[\\/]/.test(file.slice(root.length)) || !existsSync(file)){res.writeHead(404).end();return;}
  res.writeHead(200,{'content-type':types[extname(file)]??'application/octet-stream','cache-control':'no-store'}).end(readFileSync(file));
});

// Bars to seconds for seam renders: start `back` bars before the loop end and render past the wrap.
// Seam renders leave out cymbal stems: a crash on the loop downbeat is a musical attack, not a click, and would mask one.
const seamSpec=(name,cue,loopBars,tempo,back=4,intensity=1,stems,meter=4)=>{
  const bar=meter*60/tempo,start=.05,id=stems?'seam-'+cue:cue;
  return {name,seconds:Math.min(40,(back+4)*bar),script:[{at:0,cue:id,startBar:loopBars-back,intensity,fadeIn:.01}],seam:{at:start+back*bar},save:false,kind:'seam',
    ...(stems?{derive:{id,base:cue,stems}}:{})};
};
const specs=[
  {name:'quiet-earth',seconds:90,script:[{at:0,cue:'quiet.earth'}],kind:'bed'},
  {name:'battle-i1',seconds:60,script:[{at:0,cue:'battle',intensity:1}],kind:'bed'},
  {name:'battle-i2',seconds:60,script:[{at:0,cue:'battle',intensity:2}],kind:'bed'},
  {name:'battle-i3',seconds:60,script:[{at:0,cue:'battle',intensity:3}],kind:'bed'},
  {name:'battle-arc',seconds:90,kind:'arc',script:[{at:0,cue:'battle',intensity:1},{at:18,cue:'battle',intensity:2},{at:36,cue:'battle',intensity:3},
    {at:60,cue:'quiet.earth',align:'phrase'}]},
  {name:'hyperspace',seconds:90,script:[{at:0,cue:'hyperspace'}],kind:'bed'},
  {name:'stinger-victory',seconds:8,tail:6,script:[{at:0,stinger:'stinger.victory'}],kind:'stinger',stopFade:.5},
  {name:'stinger-failed',seconds:10,tail:6,script:[{at:0,stinger:'stinger.failed'}],kind:'stinger',stopFade:.5},
  seamSpec('seam-quiet','quiet.earth',64,76),
  seamSpec('seam-battle','battle',48,132,4,3,['percLow','percMid','percHigh','ostinato','ostHigh','bass','pad','brass','lead','counter']),
  seamSpec('seam-hyperspace','hyperspace',32,60,3),
  // Debug variants, run only when named with --only.
  {name:'debug-a',seconds:20,script:[{at:0,cue:'battle',intensity:1},{at:10,cue:'battle',intensity:2}],kind:'debug'},
  ...['percLow','percMid','percHigh','ostinato','ostHigh','bass','pad','brass','lead','counter'].map(stem=>({name:'cost-'+stem,seconds:30,kind:'debug',save:false,
    derive:{id:'dbg',base:'battle',stems:[stem]},script:[{at:0,cue:'dbg',intensity:3}]})),
  {name:'debug-b',seconds:20,script:[{at:0,cue:'battle',intensity:1},{at:10,cue:'quiet.earth'}],kind:'debug'},
];
const noCymbals=id=>Object.keys(cues[id].stems).filter(n=>!['air','air3','shimmer','cymbals','roll'].includes(n));
const r1Specs=[
  {name:'tension-i1',seconds:75,script:[{at:0,cue:'tension',intensity:1}],kind:'bed'},
  {name:'tension-i2',seconds:75,script:[{at:0,cue:'tension',intensity:2,startBar:16}],kind:'bed'},
  {name:'station',seconds:90,script:[{at:0,cue:'station'}],kind:'bed'},
  {name:'critical-i1',seconds:60,script:[{at:0,cue:'critical',intensity:1}],kind:'bed'},
  {name:'critical-i3',seconds:60,script:[{at:0,cue:'critical',intensity:3,startBar:24}],kind:'bed'},
  {name:'critical-countdown',seconds:75,kind:'arc',script:[{at:0,cue:'critical.countdown',intensity:1},{at:25,cue:'critical.countdown',intensity:2},{at:50,cue:'critical.countdown',intensity:3}]},
  {name:'critical-arc',seconds:60,kind:'arc',script:[{at:0,cue:'critical',intensity:1},{at:12,cue:'critical',intensity:2},{at:24,cue:'critical',intensity:3},
    {at:38,cue:'critical.countdown',intensity:2,align:'bar'},{at:50,cue:'critical.countdown',intensity:3}]},
  {name:'quiet-minbari',seconds:90,script:[{at:0,cue:'quiet.minbari'}],kind:'bed'},
  {name:'quiet-narn',seconds:90,script:[{at:0,cue:'quiet.narn'}],kind:'bed'},
  {name:'quiet-centauri',seconds:90,script:[{at:0,cue:'quiet.centauri'}],kind:'bed'},
  {name:'quiet-drazi',seconds:90,script:[{at:0,cue:'quiet.drazi'}],kind:'bed'},
  seamSpec('seam-tension','tension',48,80,4,2,noCymbals('tension')),
  seamSpec('seam-station','station',64,96,4,1,noCymbals('station')),
  seamSpec('seam-critical','critical',48,100,4,3,noCymbals('critical')),
  seamSpec('seam-minbari','quiet.minbari',64,72,4,1,noCymbals('quiet.minbari')),
  seamSpec('seam-narn','quiet.narn',64,68,4,1,noCymbals('quiet.narn')),
  seamSpec('seam-centauri','quiet.centauri',64,76,4,1,noCymbals('quiet.centauri'),3),
  seamSpec('seam-drazi','quiet.drazi',64,84,4,1,noCymbals('quiet.drazi'),3.5),
];
const r2Names=['critical-i1','critical-i3','critical-countdown','critical-arc','seam-critical','seam-countdown'];
r1Specs.push(seamSpec('seam-countdown','critical.countdown',48,140,4,3,noCymbals('critical.countdown')));
const notCritical=s=>!/critical|countdown/.test(s.name) && s.kind!=='debug';
const all3Specs=[...specs,...r1Specs].filter(notCritical).filter(s=>!['battle-arc'].includes(s.name))
  .map(s=>s.kind==='seam'?s:{...s,name:s.name+'-r3',seconds:s.kind==='stinger'?s.seconds:Math.min(45,s.seconds)});
const allSpecs=all3?all3Specs:r2?r1Specs.filter(s=>r2Names.includes(s.name)).map(s=>s.name.startsWith('seam')?s:{...s,name:s.name+'-'+round}):r1?r1Specs.filter(s=>s.name!=='critical-arc' && s.name!=='seam-countdown'):specs;
allSpecs.splice(0,allSpecs.length,...allSpecs.filter(s=>only?.length?only.includes(s.name):s.kind!=='debug').map(s=>sampled?{...s,name:s.name+'-v4',kit:true}:s));
const ab=(name,script)=>({name,gap:1,parts:[{name:'ab-synth',seconds:30,script,stopFade:.5},{name:'ab-sampled',seconds:30,script,stopFade:.5,kit:true}]});
const abSpecs=[ab('ab-quiet-earth-v4',[{at:0,cue:'quiet.earth'}]),ab('ab-battle-v4',[{at:0,cue:'battle',intensity:3}])];

// --live: a real AudioContext with the engine's own timers plays a 160 s tour (quiet, battle 1-3, calm with the victory
// stinger, hyperspace), recorded raw for the checks and as listen/tour.webm; then every cue is encoded to listen/*.webm.
const tourV1={seconds:160,steps:[{at:0,cue:'quiet.earth'},{at:30,cue:'battle',intensity:1,align:'bar'},{at:50,cue:'battle',intensity:2},
  {at:70,cue:'battle',intensity:3},{at:92,cue:'quiet.earth'},{at:94,stinger:'stinger.victory'},{at:125,cue:'hyperspace'}]};
// tour-r1: calm, tension (a contact, then a scan), battle, critical with its countdown, station, two race colours.
const tourR1={seconds:200,name:'tour-r1',steps:[{at:0,cue:'quiet.earth'},{at:20,cue:'tension',intensity:1,align:'bar'},{at:38,cue:'tension',intensity:2},
  {at:52,cue:'battle',intensity:2,align:'bar'},{at:75,cue:'critical',intensity:2},{at:100,cue:'critical.countdown',intensity:3,align:'bar'},
  {at:122,cue:'station'},{at:148,cue:'quiet.minbari'},{at:174,cue:'quiet.narn'}]};
const tour=all3?{...tourR1,name:'tour-r3'}:r2?{seconds:60,name:'critical-arc-'+round,steps:[{at:0,cue:'critical',intensity:1},{at:12,cue:'critical',intensity:2},{at:24,cue:'critical',intensity:3},
  {at:38,cue:'critical.countdown',intensity:2,align:'bar'},{at:50,cue:'critical.countdown',intensity:3}]}:r1?tourR1:tourV1;
const listen=(all3?all3Specs.filter(s=>s.kind!=='seam').map(s=>s.name.replace(/-v4$/,'')):r2?['critical-i1','critical-i3','critical-countdown'].map(n=>n+'-'+round):r1?['tension-i1','station','critical-i1','critical-countdown','quiet-minbari','quiet-narn','quiet-centauri','quiet-drazi']
  :['quiet-earth','battle-arc','hyperspace','stinger-victory','stinger-failed']).map(n=>sampled?n+'-v4':n);
if(sampled)Object.assign(tour,{kit:true,name:all3?'tour-r3':r2?'critical-arc-'+round:r1?'tour-r1':'tour-v4'});
async function liveRun(){
  checks.check('live page loads',await edge.waitFor('globalThis.liveReady===true',20000),edge.errors[0]??'');
  const r=await edge.js('runLive('+JSON.stringify(tour)+')');
  results.push({name:'live',...r});
  const f=v=>Math.round(v*100)/100;
  console.log('live',JSON.stringify(r));
  if(r.error){checks.check('live AudioContext runs',false,r.error);return;}
  checks.check('live: no gaps or underruns in the raw capture',r.gaps===0,r.gaps+' gap blocks, '+r.droppedCaptureBuffers+' capture buffers out of sequence');
  checks.check('live: no events scheduled late, pump gaps under the 1 s lookahead',r.late===0 && r.maxPumpGap<.8,'late '+r.late+', max pump gap '+f(r.maxPumpGap)+' s over '+r.pumps+' pumps');
  checks.check('live: audio clock tracks the wall clock (<100 ms over the tour)',Math.abs(r.clockDriftMs)<100,f(r.clockDriftMs)+' ms');
  checks.check('live: no clicks at cue changes (largest jump within 20 ms of a change <= 1.5x the largest elsewhere)',r.changeJump<=1.5*r.otherJump,
    'changes at '+JSON.stringify(r.changes)+' s; jump '+f(r.changeJump)+' vs '+f(r.otherJump));
  checks.check('live: nothing left sounding after stop; nodes back to baseline after dispose',r.voicesAfterStop===0 && r.nodesAfterDispose<=r.nodesBefore,
    'voices '+r.voicesAfterStop+', connected nodes '+r.nodesBefore+' before, '+r.nodesAfterDispose+' after');
  checks.check('live: frame time with music within 2 ms of without (p95)',r.framesOn.p95<=r.framesOff.p95+2,'off '+JSON.stringify(r.framesOff)+' on '+JSON.stringify(r.framesOn)+'; pump mean '+f(r.meanPumpMs)+' ms, max '+f(r.maxPumpMs)+' ms');
  if(sampled)checks.check('live: the sampled layer plays',r.sampled>0,r.sampled+' sampled notes');
  const files=await edge.js('encodeListen('+JSON.stringify([...allSpecs.filter(s=>listen.includes(s.name)),...(sampled && !r1 && !r2 && !all3?abSpecs:[])])+')');
  results.push({name:'listen',files});
  for(const file of [...files,{name:tour.name??'tour',bytes:r.tourBytes,seconds:tour.seconds}])
    checks.check('listen file '+file.name+'.webm under 4 MB',file.bytes>10000 && file.bytes<4*1024*1024,Math.round(file.bytes/1024)+' KB, '+Math.round(file.seconds)+' s');
}
const checks=createChecks();
let edge;
await new Promise(r=>server.listen(port,'127.0.0.1',r));
const results=[];
try{
  edge=await launchEdge({name:'music-preview',outDir,width:1280,height:720,extraArgs:live?['--autoplay-policy=no-user-gesture-required']:[]});
  await edge.goto(`http://127.0.0.1:${port}/music-preview.html`);
  checks.check('preview page loads',await edge.waitFor('globalThis.previewReady===true',20000),edge.errors[0]??'');
  if(live)await liveRun();
  for(const spec of live?[]:allSpecs){
    const r=await edge.js(`renderPreview(${JSON.stringify(spec)})`);
    results.push({...r,kind:spec.kind});
    const f=v=>Math.round(v*10)/10;
    console.log(spec.name,'tilt',f(r.tilt??0),'move',f(r.movement??0),'I',f(r.integrated),'S med',f(r.shortMedian),'max',f(r.shortMax),'peak',f(r.peakDb),'hi%',f(r.highShare*100),'lo%',f(r.lowShare*100),
      'tail',f(r.tailRmsDb),'voices',r.peakVoices,'stolen',r.stolen,'smp',r.sampled,'x',f(r.realtimeFactor),r.seam?'seam '+f(r.seam.ratio):'');
    if(spec.kind!=='seam'){
      checks.check(spec.name+' peak under -1 dBFS',r.peakDb<-1,f(r.peakDb)+' dBFS');
      if(spec.kind==='stinger')checks.check(spec.name+' loudness -18 +/- 4 LUFS integrated',Math.abs(r.integrated+18)<=4,f(r.integrated)+' LUFS');
      else checks.check(spec.name+' short-term median -18 +/- 3 LUFS',Math.abs(r.shortMedian+18)<=3,f(r.shortMedian)+' LUFS (max '+f(r.shortMax)+')');
      // Sampled previews use a 0.08 % floor (coordinator 2026-12-05): the 0.3 % floor catches muffled synth voices, while
      // 44.1 kHz recordings carry their own natural highs, which are not boosted to pass. Under 0.3 % is a warning there.
      const airFloor=spec.kit?.0008:.003;
      if(spec.kit){r.airNote='sampled preview: air floor 0.08 % (recordings keep their natural highs; the 0.3 % floor is for synth voices); under 0.3 % is a warning';
        if(r.highShare<.003){r.airWarning=true;console.log('WARN '+spec.name+' air under 0.3 % ('+(r.highShare*100).toFixed(2)+'%)');}}
      checks.check(spec.name+' air: '+(airFloor*100)+'-2% of energy above 6 kHz',r.highShare>=airFloor && r.highShare<=.02,(r.highShare*100).toFixed(2)+'%');
      checks.check(spec.name+' spectral tilt -4.5 +/- 2 dB/octave above 500 Hz',Math.abs(r.tilt+4.5)<=2,f(r.tilt)+' dB/oct, octave bands '+JSON.stringify(r.bands));
      if(spec.kind!=='stinger')checks.check(spec.name+' moves within phrases (median phrase spread >= 3 LU)',r.movement>=3,f(r.movement)+' LU over '+f(r.phraseSeconds)+' s phrases');
      checks.check(spec.name+' no mud (<30% below 120 Hz)',r.lowShare<.3,f(r.lowShare*100)+'%');
      checks.check(spec.name+' no stuck notes after stop',r.tailRmsDb<-70 && r.voicesAfterStop===0,'tail '+f(r.tailRmsDb)+' dB, voices '+r.voicesAfterStop);
      checks.check(spec.name+' voice cap held (<=48)',r.peakVoices<=48,r.peakVoices+' peak, '+r.stolen+' stolen');
    }else checks.check(spec.name+' loop seam click-free',r.seam.ratio<2,'seam/p99.9 '+f(r.seam.ratio));
    if(spec.kit && !/hyperspace/.test(spec.name))checks.check(spec.name+' uses the sampled layer',r.sampled>0,r.sampled+' of '+r.scheduled+' notes sampled');
    for(const [id,s] of Object.entries(r.scales))checks.check(spec.name+' '+id+' notes in scale',s.outside===0,JSON.stringify(s));
  }
  if(sampled && !live && !r1 && !r2 && !all3)for(const spec of abSpecs)if(!only?.length || only.includes(spec.name)){const r=await edge.js('renderAB('+JSON.stringify(spec)+')');results.push(r);checks.check(spec.name+' written',r.seconds>60,r.seconds.toFixed(1)+' s');}
  const quiet=results.find(r=>r.name===(sampled?'quiet-earth-v4':'quiet-earth'));
  if(quiet)checks.check('quiet space loops after >= 64 bars',quiet.loops['quiet.earth'].bars>=64,JSON.stringify(quiet.loops['quiet.earth']));
}catch(error){
  checks.check('preview run',false,String(error?.stack??error));
}finally{
  writeFileSync(join(outDir,(all3?'results-all3':r2?'results-'+round:r1?'results-r1':'results')+(sampled?'-sampled':'')+(live?'-live':'')+'.json'),JSON.stringify(results,null,1));
  server.close();
}
await checks.finish(edge,join(outDir,(all3?'checks-all3':r2?'checks-'+round:r1?'checks-r1':'checks')+(sampled?'-sampled':'')+(live?'-live':'')+'.json'));

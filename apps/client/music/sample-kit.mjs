// Sampled orchestral layer (VSCO 2 CE, CC0): which recorded instrument plays each score instrument, which sample a note
// uses, and loading a kit (manifest.json + 16-bit WAVs, built by .tmp/vsco-build/build-kit2.mjs). Pure except loadKit,
// which takes the decoding context and fetch as arguments. Where a recording covers a note it plays alone (the
// recordings lead); with no kit, or no recording near the note, every lookup returns undefined and the synthesised
// voice plays, so the game works without samples.

// Score instrument -> recorded instruments, each with the MIDI range it covers (the first that covers a note wins).
export const kitMap=Object.freeze({
  strings:[['violin',55,127],['viola',48,54],['cello',0,47]],
  lowStrings:[['cello',36,127],['contrabass',0,35]],
  lead:[['violin',0,127]],
  horn:[['horn',0,127]],
  brass:[['trombone',0,58],['horn',59,127]],
  harp:[['harp',0,127]],
  bells:[['glock',0,127]],
  timpani:[['timpani',0,127]],
  cymbal:[['cymbal',0,127]],
  cymbalSwell:[['cymbalSwell',0,127]],
});
// Sample gain per recorded instrument (sustains are levelled to -24 dBFS RMS, short notes and one-shots to a 0.5 peak
// in the kit); short notes (spiccato, staccato) get shortTrim on top.
export const kitTrim=Object.freeze({violin:.9,viola:.9,cello:.95,contrabass:.9,horn:.95,trombone:.9,harp:.6,glock:.3,timpani:.55,cymbal:.45,cymbalSwell:.5});
export const shortTrim=.5;
// The recordings carry their own room: stems played by samples send this fraction of their usual reverb.
export const sampledReverb=.45;
// A presence shelf on stems played by recordings (section samples sit darker than the score's measured balance).
export const sampledShelf=Object.freeze({hz:4000,db:5});
// Synth beds in a cue that also has recordings play at this level, so the recordings lead.
export const synthBeds=new Set(['pad','drone','choir','glass']);
export const synthBedTrim=.7;
export const softBelow=.5;  // velocities under this prefer a soft layer where the kit has one
export const shortBelow=.3; // seconds; shorter notes use the spiccato / staccato recordings where the kit has them
export const maxShift=6;    // semitones; further than this the synth plays instead

// The sample for a note: {sample, rate (playbackRate), inst (recorded instrument)} or undefined. Short notes prefer
// short recordings; takes of the same note and layer rotate (round robin, deterministic in call order).
export function pickSample(kit,inst,midi,vel=.7,dur=1){
  const choices=kitMap[inst];
  if(!kit?.instruments || !choices)return;
  const unpitched=midi===null || midi===undefined;
  const match=choices.find(([name,lo,hi])=>kit.instruments[name]?.length && (unpitched || (midi>=lo && midi<=hi)))
    ?? choices.find(([name])=>kit.instruments[name]?.length);
  if(!match)return;
  const all=kit.instruments[match[0]],short=all.filter(s=>s.art==='short'),long=all.filter(s=>s.art!=='short');
  const byArt=dur<shortBelow && short.length?short:long.length?long:short;
  const soft=vel<softBelow,layer=byArt.filter(s=>s.layer===(soft?'soft':'loud')),pool=layer.length?layer:byArt;
  if(unpitched){const s=pool[Math.floor(vel*pool.length*.999)%pool.length];return {sample:s,rate:1,inst:match[0]};}
  const nearest=pool.reduce((a,b)=>Math.abs(b.midi-midi)<Math.abs(a.midi-midi)?b:a);
  if(Math.abs(nearest.midi-midi)>maxShift)return;
  const takes=pool.filter(s=>s.midi===nearest.midi),sample=takes.length>1?takes[(kit.turn=(kit.turn??0)+1)%takes.length]:nearest;
  return {sample,rate:2**((midi-sample.midi)/12),inst:match[0]};
}

// Whether a loaded kit has a recording for any part of a score instrument (stems it covers get the sampled mix).
export const kitCovers=(kit,inst)=>Boolean(kitMap[inst]?.some(([name])=>kit?.instruments?.[name]?.length));

// The game's loader: fills `kit` (from createKit) instrument by instrument from a sample table ({rate, samples:[{inst,
// ..., url}]}, music-kit-files.js), decoding `batch` files at a time and yielding between batches so the main thread
// never hitches. An instrument goes live only once all its samples decode; one that fails stays synthesised. Never
// throws; resolves to the kit (kit.failed counts instruments left on the synth).
export const createKit=()=>({instruments:{},bytes:0,decodedBytes:0,ready:false,failed:0});
export async function fillKit(kit,context,files,{fetchFn=globalThis.fetch,batch=4,pause=()=>new Promise(r=>setTimeout(r,0)),log=()=>{},cancelled=()=>false}={}){
  const groups=new Map();
  for(const s of files?.samples??[])(groups.get(s.inst)??groups.set(s.inst,[]).get(s.inst)).push(s);
  for(const [inst,list] of groups){
    try{
      const decoded=[];
      for(let i=0;i<list.length;i+=batch){
        if(cancelled())return kit;
        decoded.push(...await Promise.all(list.slice(i,i+batch).map(async s=>{
          const r=await fetchFn(s.url);
          if(!r?.ok)throw new Error('missing '+s.url);
          const data=await r.arrayBuffer();kit.bytes+=data.byteLength;
          const buffer=await context.decodeAudioData(data);
          kit.decodedBytes+=buffer.length*buffer.numberOfChannels*4;
          return {midi:s.midi,art:s.art??(s.kind==='sustain'?'sus':'hit'),layer:s.layer,rr:s.rr??1,level:s.level??1,loopStart:s.loopStart,loopEnd:s.loopEnd,kind:s.kind,buffer};
        })));
        await pause();
      }
      kit.instruments[inst]=decoded.sort((a,b)=>a.midi-b.midi || a.rr-b.rr);
    }catch(error){
      kit.failed++;log('music kit: '+inst+' stays synthesised ('+(error?.message??error)+')');
    }
  }
  kit.ready=true;
  return kit;
}

// Load a kit from `base` (ending in '/'). Resolves to {instruments:{name:[{midi, art, layer, rr, level, loopStart, loopEnd,
// kind, buffer}]}, bytes} or null when anything is missing; never throws.
export async function loadKit(context,base,{fetchFn=globalThis.fetch,log=()=>{}}={}){
  try{
    const res=await fetchFn(base+'manifest.json');
    if(!res?.ok)throw new Error('no manifest ('+(res?.status??'fetch failed')+')');
    const manifest=await res.json(),instruments={};let bytes=0;
    await Promise.all(manifest.samples.map(async s=>{
      const r=await fetchFn(base+encodeURIComponent(s.file));
      if(!r.ok)throw new Error('missing '+s.file);
      const data=await r.arrayBuffer();bytes+=data.byteLength;
      const buffer=await context.decodeAudioData(data);
      (instruments[s.inst]??=[]).push({midi:s.midi,art:s.art??(s.kind==='sustain'?'sus':'hit'),layer:s.layer,rr:s.rr??1,level:s.level??1,
        loopStart:s.loopStart,loopEnd:s.loopEnd,kind:s.kind,buffer});
    }));
    for(const list of Object.values(instruments))list.sort((a,b)=>a.midi-b.midi || a.rr-b.rr);
    return {instruments,bytes};
  }catch(error){
    log('music kit unavailable, synth only: '+(error?.message??error));
    return null;
  }
}

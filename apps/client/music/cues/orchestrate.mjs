// Recorded orchestration (owner 2026-12-05, round 3: "the synth makes it sound amateur"): gives every synthesised role
// in a cue to an instrument the VSCO kit records, keeping the writing (notes, rhythms, form, levels by intensity).
// The synth voices stay only as the fallback while the kit loads. Roles the kit cannot play are left silent.
//   pad, choir        -> sustained strings (violins, violas, cellos by register);
//   drone             -> sustained low strings (cellos, basses);
//   glass             -> sustained violins in the same high register;
//   pluck             -> harp;
//   taiko, frame,
//   pulse (heartbeat) -> timpani, kept to the notes its recordings cover;
//   tick (clock)      -> violin spiccato on the chord root, high;
//   swell             -> the recorded suspended-cymbal swell;
//   chitter           -> silent (no recorded equivalent).
// Brass and horn chords are kept inside the notes the horn and trombone recordings sustain; a horn phrase that climbs
// above them (sustained notes over E4) is handed to the violins, note for note.
// `keep` names stems left synthesised on purpose (hyperspace keeps a faint synth drone), scaled by `keepLevel`;
// `alsoRecord` adds a recorded copy of a kept stem. Without the synth's breath noise the recordings sit darker, so
// `air` adds a soft suspended cymbal (soft mallet strokes every `airEvery` bars and a swell into each phrase) for
// the high end, and `gainDb` evens the cue's level against the others.
import {compileCue} from '../score.mjs';

const voiceMap={pad:'strings',choir:'strings',drone:'lowStrings',glass:'strings',pluck:'harp'};
const drumMap={taiko:'timpani',frame:'timpani',pulse:'timpani',tick:'strings',swell:'cymbalSwell',chitter:null,timpani:'timpani',cymbal:'cymbal',cymbalSwell:'cymbalSwell'};
const levelTrim={pad:.75,choir:.7,drone:.8,glass:.6,pluck:.85,taiko:.55,frame:.5,pulse:.6,tick:.5,swell:.8};
const strength={X:3,x:2,o:1,'.':0};
const timpaniRange=[48,55],tickRange=[72,84],brassTop=66;

// Merge two hit strings of the same length, keeping the stronger hit on each step.
function mergeHits(a,b){
  if(!a)return b;if(!b || a.length!==b.length)return a;
  return [...a].map((c,i)=>strength[b[i]]>strength[c]?b[i]:c).join('');
}
function mapPattern(pattern){
  const out={};
  for(const [drum,hits] of Object.entries(pattern)){
    const to=drumMap[drum];
    if(to)out[to]=mergeHits(out[to],hits);
  }
  return out;
}
const clampTop=(range,top)=>range && range[1]>top?[Math.min(range[0],top-12),top]:range;

function orchestratePart(part,stemInst){
  const inst=part.instrument??stemInst,p={...part};
  if(part.instrument && voiceMap[part.instrument])p.instrument=voiceMap[part.instrument];
  if(part.kind==='drums'){
    p.patterns=part.patterns.map(mapPattern).filter(x=>Object.keys(x).length);
    if(part.fill)p.fill=mapPattern(part.fill);
    if(!p.patterns.length)return null;
    p.pitchRange=part.pitchRange??timpaniRange;
    p.pitchRanges={strings:tickRange,...part.pitchRanges};
  }
  if((inst==='brass'||inst==='horn') && (part.kind==='pad'||part.kind==='stabs'))p.range=clampTop(part.range,brassTop);
  return p;
}

// Whether a horn phrase holds a note above the horn's sustained recordings (top sample 60, six semitones of shift).
function climbsAboveHorn(cue,phrase){
  const probe={...cue,id:cue.id+'-probe',stems:{probe:{instrument:'horn',levels:[0,1,1,1],parts:[{kind:'line',phrases:[phrase]}]}}};
  const {events,secondsPerBeat}=compileCue(probe);
  return events.some(e=>e.midi>brassTop && e.dur*secondsPerBeat>=.3);
}
function splitHornLines(cue,parts,stemInst){
  const out=[];
  for(const part of parts){
    if(part.kind!=='line' || (part.instrument??stemInst)!=='horn'){out.push(part);continue;}
    const high=part.phrases.filter(ph=>climbsAboveHorn(cue,ph));
    if(!high.length){out.push(part);continue;}
    const low=part.phrases.filter(ph=>!high.includes(ph));
    if(low.length)out.push({...part,phrases:low});
    out.push({...part,instrument:'strings',phrases:high});
  }
  return out;
}

function airStem(cue,level,every){
  const bars=cue.loopBars,phrase=cue.phraseBars??4,parts=[];
  for(let bar=0;bar<bars;bar++){
    if(bar%every===0)parts.push({kind:'drums',from:bar,to:bar+1,patterns:[{cymbal:'o...............'}],vel:.5});
    if(bar%phrase===phrase-1)parts.push({kind:'drums',from:bar,to:bar+1,patterns:[{cymbalSwell:'.x'}],vel:.45});
  }
  return {instrument:'cymbal',levels:[0,level,level,level],reverb:.55,highpass:2000,pan:.2,parts};
}

export function recorded(cue,{keep=[],keepLevel=.35,alsoRecord=[],air=0,airEvery=4,gainDb=0}={}){
  const stems={};
  for(let [name,stem] of Object.entries(cue.stems)){
    if(keep.includes(name)){
      stems[name]={...stem,levels:stem.levels.map(v=>v*keepLevel)};
      if(!alsoRecord.includes(name))continue;
      name=name+'Recorded';
    }
    const inst=stem.instrument,parts=splitHornLines(cue,stem.parts.map(part=>orchestratePart(part,inst)).filter(Boolean),inst);
    if(!parts.length)continue;
    const drums=parts.every(p=>p.kind==='drums');
    // A drum-only stem names the instrument its first mapped hit uses (a stem's own drum may have been dropped).
    const to=drums?Object.keys(parts[0].patterns[0])[0]:voiceMap[inst]??inst;
    const trim=levelTrim[inst]??1;
    const ring=drums && (inst==='taiko'||inst==='pulse')?.7:drums && (inst==='frame'||inst==='tick')?.5:stem.ring;
    stems[name]={...stem,instrument:to??inst,levels:stem.levels.map(v=>Math.round(v*trim*1000)/1000),parts,...(ring&&{ring})};
  }
  if(air>0)stems.air3=airStem(cue,air,airEvery);
  return {...cue,gainDb:(cue.gainDb??0)+gainDb,stems};
}

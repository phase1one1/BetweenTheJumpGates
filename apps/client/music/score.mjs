// Score compiler (pure, runs in Node tests and in the browser): turns a cue's score data (cues/*.mjs) into a sorted
// list of note events for one pass of its loop. The engine (score-engine.js) schedules those events; the tests and
// the preview checks read the same list (ranges, scales, bar lengths, motif references).
//
// A cue: {id, tempo, meter (beats per bar), key, mode, loop (true for beds, false for stingers), loopBars, phraseBars,
//   gainDb, arch? (phrase swell depth, default .34), harmony:[{name, bars, key?, mode?, chords:'0:2 3:2 ...'}], stems:{name:{instrument, levels:[i0,i1,i2,i3],
//   pan?, reverb?, ring? (seconds: recorded short notes and one-shots fade out after this instead of playing out their
//   whole recorded decay; for fast figures, so the recordings stay inside the voice cap), parts:[{kind, from, to, ...}]}}}
// Chord tokens are root degree + quality (theory.mjs parseChord) with a length in bars after the colon.
// Part kinds: pad, bass, arp, line, drums, stabs (each documented at its realiser below).
// Event: {beat, dur, midi (null for unpitched drums), vel 0..1, inst, stem, chromatic?, drum?}.
import {chordDegrees,degreeMidi,inScale,modeSteps,parseChord,parseDegree,pitchClass,tonicMidi} from './theory.mjs';
import {motifs} from './motifs.mjs';

// Playable range per instrument (MIDI), used by validation and by the voicers.
export const instrumentRanges=Object.freeze({
  strings:[36,96],lowStrings:[24,62],brass:[36,77],horn:[34,77],bells:[57,100],pluck:[36,91],harp:[24,96],
  choir:[45,81],pad:[24,96],glass:[67,103],drone:[21,62],lead:[55,91],
  timpani:[38,55],taiko:null,frame:null,tick:null,pulse:null,chitter:null,swell:null,cymbal:null,cymbalSwell:null,
});
export const drumInstruments=new Set(['taiko','frame','tick','pulse','chitter','swell','cymbal','cymbalSwell']);
export const instrumentNames=Object.keys(instrumentRanges);

// Small deterministic hash (for velocity humanising), so a cue compiles the same everywhere.
function hash(...parts){
  let h=2166136261;
  for(const ch of parts.join('|')){h^=ch.charCodeAt(0);h=Math.imul(h,16777619);}
  return ((h>>>0)%10000)/10000;
}
const humanise=(vel,...key)=>Math.max(.05,Math.min(1,vel*(.9+.2*hash(...key))));

export function expandHarmony(cue){
  const bars=[];
  for(const section of cue.harmony){
    const key=section.key??cue.key,mode=section.mode??cue.mode;
    let used=0;
    for(const token of section.chords.trim().split(/\s+/)){
      const [chordToken,length='1']=token.split(':'),count=Number(length),chord=parseChord(chordToken),start=bars.length;
      for(let i=0;i<count;i++)bars.push({key,mode,chord,chordStart:start,chordBars:count,section:section.name,dyn:section.dyn??1});
      used+=count;
    }
    if(used!==section.bars)throw new Error(cue.id+' section '+section.name+' chords fill '+used+' bars, not '+section.bars);
  }
  return bars;
}
// Pitch classes of the chord on a bar.
function chordPcs(bar){
  const tonic=tonicMidi(bar.key,4);
  return [...new Set(chordDegrees(bar.chord.root,bar.chord.quality).map(d=>((degreeMidi(d,{tonic,mode:bar.mode})%12)+12)%12))];
}
const rootPc=bar=>((degreeMidi(bar.chord.root,{tonic:tonicMidi(bar.key,4),mode:bar.mode})%12)+12)%12;
const poolOf=(pcs,[lo,hi])=>{const pool=[];for(let m=lo;m<=hi;m++)if(pcs.includes(m%12))pool.push(m);return pool;};

// Voice a chord into `count` notes in a range. The first chord spreads across the range; after that each voice may
// move to one of its two nearest chord tones, and the voicing that scores best wins: small total movement, every
// chord tone present, few doublings, and no parallel perfect fifths or octaves against the previous chord.
export function voiceChord(pcs,range,count,previous){
  const pool=poolOf(pcs,range);
  if(!pool.length)return [];
  if(!previous?.length){
    const top=pool.length-1,span=Math.min(top,Math.max(count-1,Math.round(pool.length*.6)));
    const notes=Array.from({length:count},(_,i)=>pool[Math.max(0,top-span+Math.round(i*span/Math.max(1,count-1)))]);
    return [...new Set(notes)].sort((x,y)=>x-y);
  }
  const prev=[...previous].sort((x,y)=>x-y).slice(0,count);
  while(prev.length<count)prev.push(prev.at(-1)??pool[0]);
  // Search each voice's two nearest chord tones; only if every such voicing moves in parallel fifths or octaves, widen
  // to three (so voicings that were already clean never change) and weigh the parallels more heavily.
  const search=(width,parallelCost)=>{
    const options=prev.map(p=>pool.slice().sort((x,y)=>Math.abs(x-p)-Math.abs(y-p)||x-y).slice(0,width));
    let best,bestScore=Infinity,bestParallel=false;
    const total=width**count;
    for(let code=0;code<total;code++){
      const notes=options.map((o,i)=>o[Math.floor(code/width**i)%width]??o[0]);
      const unique=new Set(notes);
      if(unique.size<notes.length)continue;
      let score=notes.reduce((sum,m,i)=>sum+Math.abs(m-prev[i]),0),parallel=false;
      const present=new Set(notes.map(m=>m%12));
      score+=6*pcs.slice(0,count).filter(pc=>!present.has(pc)).length;
      score+=1.5*(notes.length-present.size);
      // Parallels are heard between the sorted voices (crossed voices hide them from an index-by-index check). Two-voice
      // open-fifth drones move in fifths on purpose, so they keep the plain check and never widen.
      const heard=count>2?[...notes].sort((x,y)=>x-y):notes;
      for(let i=0;i<count;i++)for(let j=i+1;j<count;j++){
        const was=((prev[j]-prev[i])%12+12)%12,now=((heard[j]-heard[i])%12+12)%12;
        const moved=heard[i]!==prev[i] && Math.sign(heard[i]-prev[i])===Math.sign(heard[j]-prev[j]);
        if(moved && was===now && (now===7 || now===0)){score+=parallelCost;parallel=true;}
      }
      if(score<bestScore){bestScore=score;best=notes;bestParallel=parallel;}
    }
    return {notes:best??options.map(o=>o[0]),parallel:bestParallel};
  };
  let result=search(2,8);
  if(result.parallel && count>2){const wide=search(3,24);if(!wide.parallel)result=wide;}
  return [...new Set(result.notes)].sort((x,y)=>x-y);
}

// Motif development. Notes are [degree|[degrees], beats].
export function applyTransform(notes,t={}){
  let out=notes.map(([d,b])=>[d,b]);
  if(t.fragment)out=out.slice(t.fragment[0],t.fragment[1]);
  const first=parseDegree([].concat(out[0]?.[0]??0)[0]).degree;
  const map=fn=>out=out.map(([d,b])=>[Array.isArray(d)?d.map(fn):fn(d),b]);
  if(t.invert)map(d=>{const p=parseDegree(d);return String(2*first-p.degree)+(p.accidental>0?'b':p.accidental<0?'#':'');});
  if(t.transpose)map(d=>{const p=parseDegree(d);return String(p.degree+t.transpose)+(p.accidental>0?'#':p.accidental<0?'b':'');});
  if(t.retrograde)out=out.reverse();
  if(t.augment)out=out.map(([d,b])=>[d,b*t.augment]);
  if(t.lastBeats && out.length)out[out.length-1][1]=t.lastBeats;
  return out;
}
// 'd/beats' tokens; 'r/2' is a rest; '0+4/2' is a dyad; degrees may carry # or b.
export function parseNotes(text){
  return text.trim().split(/\s+/).map(token=>{
    const [d,b='1']=token.split('/'),beats=Number(b);
    if(!(beats>0))throw new Error('Bad note length '+token);
    return [d==='r'?null:d.includes('+')?d.split('+'):d,beats];
  });
}

// ----- realisers -------------------------------------------------------------------------------------------------
// pad: one held chord per chord span (or re-struck every `restrike` bars). {range, voices, vel, attack?, continue?}
// `continue: true` voice-leads from the previous pad part of the same stem instead of spreading a fresh first chord.
function realisePad(ctx,part,emit){
  let previous=part.continue?ctx.lastVoicing?.[ctx.stem]:undefined;
  for(let bar=part.from;bar<part.to;bar++){
    const h=ctx.bars[bar],restrike=part.restrike??h.chordBars;
    const fresh=bar===part.from || bar===h.chordStart || (bar-h.chordStart)%restrike===0;
    if(!fresh)continue;
    const span=Math.min(restrike,h.chordStart+h.chordBars-bar,part.to-bar);
    const notes=voiceChord(chordPcs(h),part.range,part.voices??4,previous);previous=notes;
    for(const midi of notes)emit({beat:bar*ctx.meter,dur:span*ctx.meter*(part.legato??1.12),midi,vel:humanise(part.vel??.5,ctx.id,bar,midi)});
  }
  (ctx.lastVoicing??={})[ctx.stem]=previous;
}
// bass: the chord root (or fifth on `fifths` steps) on rhythm beats in each bar. {range, rhythm:[beats], len, vel, fifths?:[index]}
function realiseBass(ctx,part,emit){
  for(let bar=part.from;bar<part.to;bar++){
    const h=ctx.bars[bar],root=poolOf([rootPc(h)],part.range)[0];
    if(root===undefined)continue;
    const pcs=chordPcs(h),fifthPc=pcs[pcs.length>2?2:pcs.length-1];
    (part.rhythm??[0]).forEach((beat,i)=>{
      const fifth=part.fifths?.includes(i),midi=fifth?poolOf([fifthPc],[root,root+12])[0]??root:root;
      const len=Array.isArray(part.len)?part.len[i]:(part.len??ctx.meter);
      emit({beat:bar*ctx.meter+beat,dur:len,midi,vel:humanise((part.accents?.[i]??1)*(part.vel??.6),ctx.id,'b',bar,i)});
    });
  }
}
// arp: chord tones from `range[0]` up, picked by `patterns` (lists of tone indexes, null = rest) on a grid of `step`
// beats. Patterns cycle every `cycle` bars. {range, step, patterns, gate, vel, accent:[step indexes]}
function realiseArp(ctx,part,emit){
  const step=part.step??.5,perBar=Math.round(ctx.meter/step),patterns=part.patterns;
  for(let bar=part.from;bar<part.to;bar++){
    const h=ctx.bars[bar],tones=poolOf(chordPcs(h),part.range);
    const pattern=patterns[Math.floor((bar-part.from)/(part.cycle??2))%patterns.length];
    for(let s=0;s<perBar;s++){
      const index=pattern[s%pattern.length];
      if(index===null||index===undefined||!tones.length)continue;
      const midi=tones[Math.min(tones.length-1,index)];
      const accent=part.accent?.includes(s)?1:.72;
      emit({beat:bar*ctx.meter+s*step,dur:step*(part.gate??.9),midi,vel:humanise(accent*(part.vel??.55),ctx.id,'a',bar,s)});
    }
  }
}
// line: explicit phrases, each a motif (with transforms) or a notes string, placed at a bar and beat in the section's
// key. {phrases:[{bar, beat?, motif?|notes?, transform?, octave?, vel?, chromatic?}]}
function realiseLine(ctx,part,emit){
  for(const phrase of part.phrases){
    const h=ctx.bars[phrase.bar];
    if(!h)throw new Error(ctx.id+' phrase bar '+phrase.bar+' outside the cue');
    const motif=phrase.motif?motifs[phrase.motif]:undefined;
    if(phrase.motif && !motif)throw new Error(ctx.id+' unknown motif '+phrase.motif);
    const source=motif?motif.notes:parseNotes(phrase.notes);
    const notes=applyTransform(source,phrase.transform);
    const chromatic=phrase.chromatic ?? (motif?.mode==='chromatic');
    const mode=phrase.transform?.mode ?? (chromatic?'chromatic':h.mode);
    const tonic=tonicMidi(h.key,phrase.octave??4);
    let beat=phrase.bar*ctx.meter+(phrase.beat??0);
    notes.forEach(([d,beats],i)=>{
      if(d!==null){
        for(const degree of [].concat(d)){
          const midi=degreeMidi(degree,{tonic,mode});
          emit({beat,dur:beats*(phrase.legato??1),midi,vel:humanise((phrase.vel??.6)*(i===0?1:.9),ctx.id,'l',phrase.bar,i,degree),
            chromatic:chromatic||/[#b]/.test(String(degree))});
        }
      }
      beat+=beats;
    });
  }
}
// drums: one string per drum per bar ('X' accent, 'x' normal, 'o' ghost, '.' rest), steps spread over the bar.
// `patterns` cycle every `cycle` bars; `fill` replaces the last bar of every `fillEvery` bars. Timpani take the chord
// root in their range (`pitchRange` narrows it, for example to the notes the timpani recordings cover).
// {patterns:[{taiko:'X...'}], cycle, fill?, fillEvery?, vel, pitchRange?}
const hitVel={X:1,x:.72,o:.4};
function realiseDrums(ctx,part,emit){
  for(let bar=part.from;bar<part.to;bar++){
    const index=bar-part.from,isFill=part.fill && part.fillEvery && (index+1)%part.fillEvery===0;
    const pattern=isFill?part.fill:part.patterns[Math.floor(index/(part.cycle??1))%part.patterns.length];
    for(const [drum,text] of Object.entries(pattern)){
      const steps=text.length,stepBeats=ctx.meter/steps;
      for(let s=0;s<steps;s++){
        const v=hitVel[text[s]];
        if(!v)continue;
        // Timpani, and any pitched instrument used as a drum (violin spiccato as a clock, say), take the chord root in
        // their range: `pitchRange` for timpani, `pitchRanges[drum]` for the others.
        const pitched=!drumInstruments.has(drum),timp=drum==='timpani';
        const range=timp?part.pitchRange??instrumentRanges.timpani:part.pitchRanges?.[drum]??instrumentRanges[drum];
        const midi=pitched?poolOf([rootPc(ctx.bars[bar])],range)[0]??null:null;
        if(pitched && midi===null)continue;
        emit({beat:bar*ctx.meter+s*stepBeats,dur:timp?1.5:pitched?stepBeats*.6:stepBeats,midi,vel:humanise(v*(part.vel??.7),ctx.id,'d',drum,bar,s),inst:drum,drum:!pitched});
      }
    }
  }
}
// stabs: chord hits on a step grid ('X'/'x'), voiced in range. {range, voices, pattern:'X..x', patterns?, cycle?, gate, vel}
function realiseStabs(ctx,part,emit){
  let previous;
  for(let bar=part.from;bar<part.to;bar++){
    const pattern=part.patterns?part.patterns[Math.floor((bar-part.from)/(part.cycle??1))%part.patterns.length]:part.pattern;
    const steps=pattern.length,stepBeats=ctx.meter/steps,h=ctx.bars[bar];
    const notes=voiceChord(chordPcs(h),part.range,part.voices??3,previous);previous=notes;
    for(let s=0;s<steps;s++){
      const v=hitVel[pattern[s]];
      if(!v)continue;
      for(const midi of notes)emit({beat:bar*ctx.meter+s*stepBeats,dur:stepBeats*(part.gate??.8),midi,vel:humanise(v*(part.vel??.6),ctx.id,'s',bar,s,midi)});
    }
  }
}
const realisers={pad:realisePad,bass:realiseBass,arp:realiseArp,line:realiseLine,drums:realiseDrums,stabs:realiseStabs};
export const partKinds=Object.keys(realisers);

const compiled=new WeakMap();
// Compile a cue into {events, loopBeats, bars, secondsPerBeat}. Cached per cue object.
export function compileCue(cue){
  if(compiled.has(cue))return compiled.get(cue);
  const bars=expandHarmony(cue),meter=cue.meter??4,ctx={id:cue.id,bars,meter};
  const events=[];
  for(const [stem,spec] of Object.entries(cue.stems)){
    ctx.stem=stem;
    for(const part of spec.parts){
      const realise=realisers[part.kind];
      if(!realise)throw new Error(cue.id+' stem '+stem+' has unknown part kind '+part.kind);
      const p={from:0,to:bars.length,...part};
      realise(ctx,p,event=>events.push({inst:part.instrument??spec.instrument,stem,...(spec.ring>0&&{ring:spec.ring}),...event,beat:Math.round(event.beat*1e6)/1e6}));
    }
  }
  // Musical life: every phrase swells and relaxes (an arch over phraseBars), sections carry their own level (dyn),
  // and each note gets a small deterministic timing nudge (seconds) that the engine applies.
  // `arch` (optional, default .34) sets how far pitched notes swell over a phrase; sparse beds use more.
  const phraseBeats=(cue.phraseBars??4)*meter,depth=cue.arch??.34;
  for(const e of events){
    const pos=(e.beat%phraseBeats)/phraseBeats,arch=e.drum?.9+.14*Math.sin(Math.PI*pos):(1.12-depth)+depth*Math.sin(Math.PI*pos);
    e.vel=Math.round(Math.max(.05,Math.min(1,e.vel*arch*(bars[Math.floor(e.beat/meter)]?.dyn??1)))*1000)/1000;
    e.nudge=Math.round((hash(cue.id,'n',e.stem,e.beat,e.midi)-.5)*(e.drum?.008:.022)*1e4)/1e4;
  }
  events.sort((a,b)=>a.beat-b.beat||(a.midi??0)-(b.midi??0));
  const result={events,bars,meter,loopBeats:bars.length*meter,secondsPerBeat:60/cue.tempo};
  compiled.set(cue,result);
  return result;
}

// Problems with a cue's data, as strings (empty when valid): bar counts, instruments and ranges, motif references,
// levels, tempo, and every pitched note that is not marked chromatic sitting in its bar's scale.
export function validateCue(cue){
  const problems=[],say=text=>problems.push(cue.id+': '+text);
  if(!(cue.tempo>=50 && cue.tempo<=150))say('tempo '+cue.tempo+' outside 50-150');
  if(cue.loop!==false && !(cue.loopBars>=32 && cue.loopBars<=96))say('loop of '+cue.loopBars+' bars outside 32-96');
  let result;
  try{result=compileCue(cue);}catch(error){say(error.message);return problems;}
  if(result.bars.length!==cue.loopBars)say('harmony has '+result.bars.length+' bars, loopBars says '+cue.loopBars);
  if(cue.phraseBars && cue.loopBars%cue.phraseBars)say('loop is not a whole number of phrases');
  for(const [name,stem] of Object.entries(cue.stems)){
    if(!Array.isArray(stem.levels) || stem.levels.length!==4 || stem.levels.some(v=>!(v>=0 && v<=1.5)))say(name+' levels must be four gains 0-1.5');
    for(const part of stem.parts){
      if(!(part.instrument??stem.instrument) || !instrumentNames.includes(part.instrument??stem.instrument))say(name+' unknown instrument '+(part.instrument??stem.instrument));
      if(part.kind==='drums')for(const p of [...part.patterns,...(part.fill?[part.fill]:[])])for(const drum of Object.keys(p))if(!instrumentNames.includes(drum))say(name+' unknown drum '+drum);
      for(const phrase of part.phrases??[])if(phrase.motif && !motifs[phrase.motif])say(name+' unknown motif '+phrase.motif);
    }
  }
  for(const e of result.events){
    if(!(e.dur>0) || !(e.vel>0 && e.vel<=1))say('bad duration or velocity at beat '+e.beat);
    if(e.beat<0 || e.beat>=result.loopBeats)say(e.stem+' note at beat '+e.beat+' outside the loop');
    if(e.midi===null)continue;
    const range=instrumentRanges[e.inst];
    if(range && (e.midi<range[0] || e.midi>range[1]))say(e.stem+' '+e.inst+' note '+e.midi+' outside '+range.join('-')+' at beat '+e.beat);
    const bar=result.bars[Math.floor(e.beat/result.meter)];
    if(!e.chromatic && bar && !inScale(e.midi,bar.key,bar.mode))say(e.stem+' note '+e.midi+' not in '+bar.key+' '+bar.mode+' at beat '+e.beat);
  }
  return problems;
}
// Scale report for the preview checks: notes in scale, marked chromatic, out of scale.
export function scaleReport(cue){
  const {events,bars,meter}=compileCue(cue);let inKey=0,chromatic=0,outside=0;
  for(const e of events){
    if(e.midi===null)continue;
    if(e.chromatic){chromatic++;continue;}
    const bar=bars[Math.floor(e.beat/meter)];
    if(inScale(e.midi,bar.key,bar.mode))inKey++;else outside++;
  }
  return {inKey,chromatic,outside};
}
export {modeSteps,pitchClass};

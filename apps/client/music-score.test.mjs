import test from 'node:test';
import assert from 'node:assert/strict';
import {cues,quietCueFor,rotations,stingerIds} from './music/cues/index.mjs';
import {motifs,motifNames} from './music/motifs.mjs';
import {applyTransform,compileCue,instrumentRanges,parseNotes,scaleReport,validateCue,voiceChord} from './music/score.mjs';
import {chordDegrees,degreeMidi,inScale,noteMidi,tonicMidi} from './music/theory.mjs';
import {instruments} from './music/instruments.js';

test('theory: degrees, keys and scales',()=>{
  assert.equal(noteMidi('D4'),62);assert.equal(tonicMidi('D',4),62);
  assert.equal(degreeMidi(3,{tonic:62,mode:'dorian'}),67);
  assert.equal(degreeMidi(-1,{tonic:62,mode:'dorian'}),60);
  assert.equal(degreeMidi('3#',{tonic:62,mode:'dorian'}),68);
  assert.equal(degreeMidi(6,{tonic:62,mode:'harmonicMinor'}),73);
  assert.ok(inScale(71,'D','dorian'));assert.ok(!inScale(70,'D','dorian'));
  assert.deepEqual(chordDegrees(4,'s4'),[4,7,8]);
});

test('every cue is valid score data: bars, ranges, scales, levels, motifs',()=>{
  for(const [id,cue] of Object.entries(cues)){
    assert.deepEqual(validateCue(cue),[],id);
    assert.equal(scaleReport(cue).outside,0,id);
    const {events,loopBeats}=compileCue(cue);
    assert.ok(events.length>0,id);
    for(const e of events)assert.ok(instruments[e.inst],id+' plays a known instrument '+e.inst);
    for(const stem of Object.values(cue.stems))assert.equal(stem.levels[0],0,id+' intensity 0 is silent');
    assert.equal(loopBeats,cue.loopBars*cue.meter);
  }
  assert.equal(quietCueFor('earth'),'quiet.earth');assert.equal(quietCueFor('minbari'),'quiet.minbari');assert.equal(quietCueFor('nowhere'),'quiet.earth');
  for(const id of Object.values(stingerIds))assert.equal(cues[id].loop,false);
});

test('validation catches bad score data',()=>{
  const bad={id:'bad',tempo:200,meter:4,key:'D',mode:'dorian',loop:true,loopBars:8,harmony:[{name:'x',bars:8,chords:'0:4 3:4'}],
    stems:{a:{instrument:'kazoo',levels:[0,1,1],parts:[{kind:'line',phrases:[{bar:0,notes:'0/1 2/1',transform:{mode:'ionian'}}]}]},
      b:{instrument:'horn',levels:[0,1,1,1],parts:[{kind:'line',phrases:[{bar:1,notes:'14/1',octave:5}]}]}}};
  const problems=validateCue(bad).join('\n');
  for(const fragment of ['tempo','loop of 8','levels','unknown instrument kazoo','not in D dorian','outside 34-77'])assert.match(problems,new RegExp(fragment),fragment);
  assert.match(validateCue({...bad,harmony:[{name:'x',bars:8,chords:'0:3'}]}).join(),/fill 3 bars/);
});

test('quiet space runs at least 64 bars before it repeats; loops are 32-96 bars at 60-140 BPM',()=>{
  for(const id of Object.keys(cues).filter(id=>id.startsWith('quiet.')))assert.ok(cues[id].loopBars>=64,id);
  for(const cue of Object.values(cues).filter(c=>c.loop!==false)){
    assert.ok(cue.loopBars>=32 && cue.loopBars<=96,cue.id);
    assert.ok(cue.tempo>=60 && cue.tempo<=140,cue.id);
  }
});

test('the leitmotifs: Captain rises a fourth then falls by step and ends unresolved; Alliance leans on the Lydian fourth',()=>{
  assert.deepEqual(motifNames.sort(),['alliance','captain','shadow','vorlon']);
  const captain=motifs.captain.notes.map(([d])=>degreeMidi(d,{tonic:62,mode:'dorian'}));
  assert.equal(captain[1]-captain[0],5,'a rising fourth');
  for(let i=2;i<5;i++)assert.ok(Math.abs(captain[i]-captain[i-1])<=2,'stepwise fall');
  assert.notEqual(captain.at(-1)%12,62%12,'ends away from the tonic');
  const alliance=motifs.alliance.notes.map(([d])=>degreeMidi(d,{tonic:62,mode:'lydian'})%12);
  assert.ok(alliance.includes((62+6)%12),'uses the raised fourth');
  const shadow=motifs.shadow.notes.map(([d])=>d);
  assert.ok(shadow.includes(6) && shadow.at(-1)!==0,'circles the tritone and never resolves');
  for(const [dyad] of motifs.vorlon.notes)assert.equal(dyad[1]-dyad[0],7,'open fifths');
  // Every bed states a leitmotif. Stingers and the scored cues (farewell.mjs, made of the Babylon 5 call) do not.
  for(const id of Object.keys(cues).filter(id=>!/^(stinger|score)\./.test(id))){
    const named=Object.values(cues[id].stems).flatMap(s=>s.parts.flatMap(p=>p.phrases??[])).filter(p=>p.motif);
    assert.ok(named.length>=2,id);
  }
});

test('motif transforms and the voicer',()=>{
  assert.deepEqual(applyTransform([[0,1],[3,1]],{invert:true}).map(([d])=>Number(d)),[0,-3]);
  assert.deepEqual(applyTransform([[0,1],[3,1]],{transpose:2,augment:2}),[['2',2],['5',2]]);
  assert.deepEqual(applyTransform([[0,1],[3,1],[2,1]],{fragment:[0,2],retrograde:true}).map(([d])=>d),[3,0]);
  assert.deepEqual(parseNotes('0/1 r/2 0+4/2'),[['0',1],[null,2],[['0','4'],2]]);
  const first=voiceChord([2,5,9],[50,72],4),next=voiceChord([7,11,2],[50,72],4,first);
  assert.equal(first.length,4);
  for(const pc of [7,11,2])assert.ok(next.some(m=>m%12===pc),'all chord tones present');
  assert.ok(next.every((m,i)=>Math.abs(m-first[i])<=7),'voices move to near tones');
  for(const m of next)assert.ok(m>=50 && m<=72);
  assert.ok(instrumentRanges.horn[1]<=77);
});

test('each combat re-entry is a phrase with an audible lead attack even at low intensity',()=>{
  for(const id of ['tension',...rotations.battle]){
    const cue=cues[id],score=compileCue(cue);
    let previous=0;
    for(const bar of cue.resumeBars){
      assert.ok(bar>previous && bar<cue.loopBars && bar%cue.phraseBars===0,id);
      assert.ok(score.events.some(e=>e.beat===bar*score.meter && cue.stems[e.stem].levels[1]>0 &&
        ['horn','strings','harp'].includes(e.inst)),id+' bar '+bar);
      previous=bar;
    }
  }
});

test('battle builds by intensity: each level adds stems',()=>{
  for(const id of rotations.battle){
    const stems=Object.values(cues[id].stems),active=level=>stems.filter(s=>s.levels[level]>0).length;
    assert.ok(active(1)<active(2) && active(2)<active(3),id);
  }
  assert.ok(cues.battle.stems.lead.levels[3]>cues.battle.stems.lead.levels[2]);
});

test('phase 2 cues: tension, critical and the countdown build by intensity; the countdown is faster; the turn states the Alliance',()=>{
  const active=(cue,level)=>Object.values(cue.stems).filter(s=>s.levels[level]>0).length;
  for(const id of ['tension','critical','critical.countdown'])assert.ok(active(cues[id],1)<active(cues[id],2),id);
  assert.ok(active(cues.critical,2)<active(cues.critical,3));
  assert.ok(active(cues['critical.countdown'],2)<active(cues['critical.countdown'],3));
  assert.ok(cues['critical.countdown'].tempo>cues.critical.tempo,'the countdown runs faster');
  const motifsAt=(id,from,to)=>Object.values(cues[id].stems).flatMap(s=>s.parts.flatMap(p=>p.phrases??[])).filter(p=>p.bar>=from && p.bar<to).map(p=>p.motif).filter(Boolean);
  const turn=cues.critical.harmony.findIndex(h=>h.name==='turn')*16;
  assert.ok(motifsAt('critical',turn,turn+16).includes('alliance'),'the Alliance motif on the turn');
  assert.equal(cues.critical.harmony[2].mode,'lydian');
  assert.ok(motifsAt('tension',0,48).includes('captain') && motifsAt('tension',0,48).includes('shadow'));
  assert.equal(cues.tension.key,cues.battle.key,'tension shares the battle tonic so the fight breaks out of it');
  // Each race colour carries its own mode, and the Drazi colour its odd metre.
  const modes=['quiet.minbari','quiet.narn','quiet.centauri','quiet.drazi'].map(id=>cues[id].mode);
  assert.deepEqual(modes,['lydian','phrygian','harmonicMinor','dorian']);
  assert.equal(cues['quiet.drazi'].meter,3.5);assert.equal(cues['quiet.centauri'].meter,3);
});

test('a pad part may continue the voice leading of the previous pad part in its stem',()=>{
  const cue={id:'cont',tempo:80,meter:4,key:'C',mode:'ionian',loop:true,loopBars:32,phraseBars:4,
    harmony:[{name:'a',bars:32,chords:'0:4 3:4 4:4 0:4 5:4 3:4 4:4 0:4'}],
    stems:{p:{instrument:'brass',levels:[0,1,1,1],parts:[{kind:'pad',from:0,to:16,range:[43,70],voices:4},{kind:'pad',from:16,to:32,range:[43,70],voices:4,continue:true}]}}};
  assert.deepEqual(validateCue(cue),[]);
  const {events}=compileCue(cue),at=beat=>events.filter(e=>e.beat===beat).map(e=>e.midi);
  const before=at(48),after=at(64);
  assert.ok(after.every((m,i)=>Math.abs(m-before[i])<=5),'the second part moves to near tones: '+before+' -> '+after);
});

test('voiced chords avoid parallel perfect fifths and octaves (two-voice open-fifth drones excepted)',()=>{
  for(const [id,cue] of Object.entries(cues)){
    const {events}=compileCue(cue);
    for(const [stem,spec] of Object.entries(cue.stems)){
      if(!spec.parts.some(p=>p.kind==='pad'||p.kind==='stabs') || spec.parts.every(p=>(p.voices??4)<=2))continue;
      const byBeat=new Map();
      for(const e of events)if(e.stem===stem && e.midi!==null){if(!byBeat.has(e.beat))byBeat.set(e.beat,new Set());byBeat.get(e.beat).add(e.midi);}
      const chords=[...byBeat.values()].map(v=>[...v].sort((a,b)=>a-b));
      for(let k=1;k<chords.length;k++){
        const a=chords[k-1],b=chords[k];
        if(a.length!==b.length)continue;
        for(let i=0;i<a.length;i++)for(let j=i+1;j<a.length;j++){
          const was=(a[j]-a[i])%12,now=(b[j]-b[i])%12,moved=b[i]!==a[i] && Math.sign(b[i]-a[i])===Math.sign(b[j]-a[j]);
          assert.ok(!(moved && was===now && (now===7||now===0)),id+' '+stem+' parallel '+(now?'fifth':'octave')+' at chord '+k);
        }
      }
    }
  }
});

test('musical life in the data: phrase arches, section levels, small deterministic timing nudges',()=>{
  const {events}=compileCue(cues['quiet.earth']);
  const pad=events.filter(e=>e.stem==='pad');
  assert.ok(Math.max(...pad.map(e=>e.vel))-Math.min(...pad.map(e=>e.vel))>.15,'pad dynamics move');
  assert.ok(events.every(e=>Math.abs(e.nudge)<=.011),'nudges stay within 11 ms');
  assert.ok(new Set(events.map(e=>e.nudge)).size>events.length/4,'nudges vary note to note');
  assert.deepEqual(compileCue({...cues['quiet.earth']}).events.map(e=>e.nudge),events.map(e=>e.nudge),'deterministic');
  for(const cue of Object.values(cues))for(const [name,stem] of Object.entries(cue.stems))
    assert.ok((stem.highpass??120)>=0,cue.id+' '+name);
});

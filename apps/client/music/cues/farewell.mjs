// The two scored cues a mission node can ask for (packages/sim/node-presentation.mjs), written for the recorded orchestra. Both are made of the
// Babylon 5 call in stingers.mjs, G-D-A-C, and nothing else.
//   signal    the call once, slow, on one horn. Its last note hangs, and three quiet string notes leave one after another.
//   farewell  the call broken into its four notes, one every six seconds, each wider than the last. They meet in one full statement on
//             `peakBeat` (a quarter beat in, when the slow strings have spoken), and one held note is left, which fades from `fade[0]` to `fade[1]` (beats).
// Tempo 60: a beat is a second.
const line=(instrument,pan,phrases,reverb=.5)=>({instrument,levels:[0,1,1,1],pan,reverb,parts:[{kind:'line',phrases}]});
const at=(beat,octave,notes,vel)=>({bar:Math.floor(beat/4),beat:beat%4,octave,notes,vel});

export const signal={
  id:'score.signal',tempo:60,meter:4,key:'G',mode:'ionian',loop:false,loopBars:7,arch:0,gainDb:-3,
  harmony:[{name:'signal',bars:7,chords:'0:7'}],
  stems:{
    call:line('horn',0,[at(0,3,'0/1.5 4/2.5 1/1 3/7.5',.6)],.6),
    hang:line('strings',.12,[at(6,4,'0+4+7/7.5',.3),at(13.5,4,'4+7/5.5',.24),at(18.5,4,'7/4',.18)],.7),
  },
};
export const farewell={
  id:'score.farewell',tempo:60,meter:4,key:'G',mode:'ionian',loop:false,loopBars:11,arch:0,gainDb:-6,peakBeat:26.3,fade:[33,42],
  harmony:[{name:'farewell',bars:11,chords:'0:1 0:1 4:1 1:1 1:1 3:1 0:5'}],
  stems:{
    ground:line('lowStrings',-.2,[at(0,2,'0/6.3',.3),at(6,2,'4/6.3',.38),at(12,2,'1/6.3',.47),at(18,2,'3/7.7',.58),at(26,2,'0+4/1',.9),at(27.4,2,'0+4/5.4',.42)]),
    call:line('horn',-.05,[at(2.5,3,'0/3.5',.4),at(8,3,'4/4',.48),at(14,3,'1/4',.56),at(20,3,'3/5.7',.66),at(26,3,'0/1',.98),at(27,3,'4/1.75',.56),at(28.75,3,'1/.6 3/.65 4/13',.6)]),
    wide:line('strings',.18,[at(12,4,'1+5/6.2',.34),at(18,4,'3+5+7/4.2',.46),at(22,4,'3+5+8/3.8',.62),at(26,4,'4+7+9/.9',.74),at(27.4,4,'4+7/6.5',.4)]),
    ring:line('harp',.3,[at(6,3,'4/.5 8/.5 11/4.5',.36),at(12,3,'1/.5 5/.5 8/4.5',.42),at(18,3,'3/.5 7/.5 10/4.5',.5),at(26,3,'0/.25 4/.25 7/.25 11/5',.8)]),
    crown:line('brass',-.12,[at(26,3,'0+4+7/.8',.95)]),
    roll:line('timpani',0,[at(22,3,'0/.25 0/.25 0/.25 0/.25',.2),at(23,3,'0/.25 0/.25 0/.25 0/.25',.3),at(24,3,'0/.25 0/.25 0/.25 0/.25',.42),at(25,3,'0/.25 0/.25 0/.25 0/.25',.56),at(26,3,'0/1.5',.98)]),
    light:line('bells',.24,[at(26,5,'0/4',.6)],.7),
  },
};

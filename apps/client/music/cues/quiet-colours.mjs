// Quiet space in the other race colours (plan section 1): a shared base under each race's own layers, so a system
// sounds like its owner. The base is the same in every colour: a warm pad, a long bowed bass, high strings in the
// second half, and the Captain motif stated four ways (plain, inverted, retrograde, an augmented fragment) on the
// colour's melody instrument. Each colour brings its own key, mode, metre, form and instruments, and the base follows
// its harmony. The Earth colour is quiet-earth.mjs (written first, reviewed on its own) and stays as it is.
//   Minbari: E Lydian, 72 BPM, a chorale. Soft choir re-voiced every two bars, harp ripples, glockenspiel pentatonic
//     bells, and once the Vorlon fifths in glass (the Minbari walk with the Vorlons).
//   Narn: A Phrygian, 68 BPM, a passacaglia. A four-bar ground (Am Bb Gm Am) sixteen times under a throat-drone fifth
//     (A-E pedal), low frame drums that thicken section by section, the Captain low in the horn, a cello counter-line.
//   Centauri: C harmonic minor, 3/4 at 76 BPM, a sarabande. Plucked "harpsichord" figures with mordents, the brass
//     chorale bar by bar in the middle sections, the Captain with the harmonic minor's augmented second.
//   Drazi and League: E Dorian, 7/8 (2+2+3) at 84 BPM. Hand drums and ticks in the odd metre, an oud-like pluck, the
//     violin as the reed-like lead with turns and grace notes.
// 64 bars each, so none repeats before it has run at least 2 min 30 s.

const rep=(text,n)=>Array(n).fill(text).join(' ');
const swells=(bars,v=.45)=>({instrument:'cymbalSwell',levels:[0,v,v,v],reverb:.5,highpass:2000,parts:bars.map(bar=>({kind:'drums',from:bar,to:bar+1,patterns:[{cymbalSwell:'.x'}],vel:.5}))});

// The shared base, realised over a colour's harmony. `melody` {instrument, octave}; `padRange`, `padVoices` optional.
function base({meter=4,melody,padRange=[50,72],padVoices=4,stringsRange=[62,81]}){
  return {
    pad:{instrument:'pad',levels:[0,.9,.9,.9],reverb:.45,parts:[{kind:'pad',range:padRange,voices:padVoices,vel:.45}]},
    bass:{instrument:'lowStrings',levels:[0,.7,.7,.7],reverb:.3,highpass:0,parts:[{kind:'bass',from:4,to:64,range:[36,50],rhythm:[0],len:[meter-.15],vel:.4}]},
    highStrings:{instrument:'strings',levels:[0,.75,.75,.75],reverb:.5,pan:-.25,parts:[{kind:'pad',from:32,to:56,range:stringsRange,voices:3,vel:.36}]},
    melody:{instrument:melody.instrument,levels:[0,1,1,1],reverb:.5,pan:-.1,parts:[{kind:'line',phrases:[
      {bar:4,motif:'captain',octave:melody.octave,vel:.55},
      {bar:20,motif:'captain',transform:{invert:true,transpose:4,lastBeats:4},octave:melody.octave,vel:.52},
      {bar:36,motif:'captain',transform:{retrograde:true,lastBeats:4},octave:melody.octave,vel:.55},
      {bar:52,motif:'captain',transform:{fragment:[0,3],augment:2},octave:melody.octave,vel:.5},
    ]}]},
  };
}
const colour=({id,tempo,meter=4,key,mode,harmony,melody,gainDb=-3,arch=.34,padRange,padVoices,stringsRange,stems})=>({
  id,tempo,meter,key,mode,loop:true,loopBars:64,phraseBars:4,gainDb,arch,harmony,
  stems:{...base({meter,melody,padRange,padVoices,stringsRange}),...stems},
});

export const minbari=colour({
  id:'quiet.minbari',tempo:72,key:'E',mode:'lydian',gainDb:-.25,arch:.5,melody:{instrument:'strings',octave:5},padRange:[52,74],
  harmony:[
    {name:'A',bars:14,dyn:.95,key:'E',mode:'lydian',chords:'0:4 1:4 0:4 4s4:2'},
    {name:'cadence',bars:2,dyn:.85,key:'E',mode:'lydian',chords:'4:2'},
    {name:'B',bars:16,dyn:.95,key:'C#',mode:'aeolian',chords:'0:4 5:4 3:4 6:4'},
    {name:'A2',bars:16,dyn:.92,key:'E',mode:'lydian',chords:'0:4 1:4 2:4 1:2 0:2'},
    {name:'C',bars:16,dyn:1.05,key:'B',mode:'lydian',chords:'0:4 1:4 0:2 1:2 4s2:4'},
  ],
  stems:{
    // The chorale breathes bar by bar over a lighter pad (the shared pad, re-struck every two bars).
    pad:{instrument:'pad',levels:[0,.55,.55,.55],reverb:.45,parts:[{kind:'pad',range:[52,74],voices:4,vel:.45,restrike:2}]},
    choir:{instrument:'choir',levels:[0,.66,.66,.66],reverb:.7,pan:.15,parts:[{kind:'pad',from:8,to:64,range:[55,76],voices:3,vel:.38,restrike:2}]},
    // The solo violin hangs on the raised fourth before reaching the fifth. At the return the
    // viola answers from below while the violin climbs through that same interval in half the time.
    canticle:{instrument:'lead',levels:[0,.94,.94,.94],reverb:.62,pan:-.29,parts:[{kind:'line',phrases:[
      {bar:0,notes:'2/1.5 7/2.5 6/1 4/1 3/2 4/4',octave:4,vel:.61},
      {bar:8,beat:1,notes:'7/2 9/1 8/1 7/2 6/1 4/3 2/2',octave:4,vel:.54},
      {bar:16,notes:'2/2 7/2 6/1 4/2 3/1 2/4',octave:4,vel:.6},
      {bar:28,notes:'6/2.5 7/.5 8/1 11/2 9/1 8/1 6/4',octave:4,vel:.57},
      {bar:32,notes:'2/.75 7/1.25 6/.5 4/.5 3/1 4/2.5 5/.5 7/1 9/3 8/1 7/3',octave:4,vel:.66},
      {bar:40,notes:'4/2 6/1 9/3 8/1 7/1 6/4',octave:4,vel:.55},
      {bar:48,notes:'2/1.5 7/2.5 6/1 4/1 3/2 4/4',octave:4,vel:.55},
      {bar:56,notes:'7/3 4/1 2/2 3/2 4/3 1/1 0/3',octave:4,vel:.57},
    ]}]},
    antiphon:{instrument:'strings',levels:[0,.8,.8,.8],reverb:.55,pan:.32,parts:[{kind:'line',phrases:[
      {bar:1,beat:2,notes:'4/2 2/2.5 1/.5 0/1 -1/2 0/2',octave:3,vel:.57},
      {bar:12,notes:'4/2 7/3 5/1 4/2 1/4',octave:3,vel:.55},
      {bar:24,notes:'3/2 5/1 7/3 6/1 5/1 3/4',octave:3,vel:.57},
      {bar:32,beat:2,notes:'4/2 2/1 0/3 -1/1 0/1 2/2 4/3',octave:3,vel:.58},
      {bar:36,notes:'1/1.5 5/2.5 4/1 3/2 1/1 3/3 4/1 5/3',octave:3,vel:.64},
      {bar:52,beat:1,notes:'1/2 3/1 5/3 4/1 3/4',octave:3,vel:.53},
    ]}]},
    harp:{instrument:'harp',levels:[0,.8,.8,.8],reverb:.45,pan:.3,parts:[
      {kind:'arp',from:0,to:16,range:[52,84],step:.5,cycle:1,vel:.5,accent:[0,4],patterns:[[0,1,2,4,5,null,null,null],[null,null,6,5,4,2,null,1]]},
      {kind:'arp',from:32,to:48,range:[52,84],step:.5,cycle:1,vel:.48,accent:[0,4],patterns:[[0,null,3,4,6,null,null,null],[null,2,4,5,7,6,5,null]]},
      {kind:'arp',from:48,to:64,range:[47,84],step:1,vel:.42,patterns:[[0,2,4,6],[1,3,5,7]]},
    ]},
    // Pentatonic bells: only degrees 0 1 2 4 5 of the Lydian (no raised fourth, no seventh).
    bells:{instrument:'bells',levels:[0,.7,.7,.7],reverb:.75,pan:.45,parts:[{kind:'line',phrases:[
      {bar:2,notes:'4/1 2/1 1/2 0/4',octave:5,vel:.38},
      {bar:13,notes:'5/1 4/1 2/6',octave:5,vel:.35},
      {bar:27,notes:'2/2 4/2 5/4',octave:5,vel:.34},
      {bar:46,notes:'1/1 2/1 4/2 2/4',octave:5,vel:.35},
      {bar:60,notes:'4/2 5/2 4/4',octave:5,vel:.32},
    ]}]},
    breath:{instrument:'swell',levels:[0,.7,.7,.7],reverb:.6,parts:Array.from({length:16},(_,i)=>({kind:'drums',from:i*4+3,to:i*4+4,patterns:[{swell:'.x'}],vel:.55}))},
    glass:{instrument:'glass',levels:[0,.6,.6,.6],reverb:.85,pan:-.4,parts:[{kind:'line',phrases:[{bar:40,motif:'vorlon',transform:{fragment:[0,2]},octave:5,vel:.42}]}]},
    air:swells([15,31,47,63]),
  },
});

export const narn=colour({
  id:'quiet.narn',tempo:68,key:'A',mode:'phrygian',melody:{instrument:'horn',octave:3},padRange:[48,67],padVoices:3,stringsRange:[60,77],gainDb:-1,
  harmony:[
    {name:'ground',bars:16,dyn:.85,key:'A',mode:'phrygian',chords:rep('0:1 1:1 6:1 0:1',4)},
    {name:'ground2',bars:16,dyn:.93,key:'A',mode:'phrygian',chords:rep('0:1 1:1 6:1 0:1',4)},
    {name:'varied',bars:16,dyn:1.04,key:'A',mode:'phrygian',chords:rep('0:1 1:1 5:1 6:1',4)},
    {name:'ground3',bars:16,dyn:.9,key:'A',mode:'phrygian',chords:rep('0:1 1:1 6:1 0:1',4)},
  ],
  stems:{
    // The throat drone: an open fifth on A held as a pedal under the whole ground.
    drone:{instrument:'drone',levels:[0,.6,.6,.6],reverb:.45,highpass:90,parts:[{kind:'line',phrases:[0,8,16,24,32,40,48,56].map(bar=>({bar,notes:'0+4/31.8',octave:2,vel:.5}))}]},
    drums:{instrument:'frame',levels:[0,.75,.75,.75],reverb:.25,pan:-.1,parts:[
      {kind:'drums',from:0,to:16,cycle:4,vel:.6,patterns:[{frame:'X...............'},{frame:'X.......x.......'},{frame:'X...............'},{frame:'X.......x...o...'}]},
      {kind:'drums',from:16,to:32,cycle:2,vel:.6,patterns:[{frame:'X.....x.x.......',taiko:'X...............'},{frame:'X.....x.x...o.o.'}]},
      {kind:'drums',from:32,to:48,cycle:2,fillEvery:4,vel:.62,patterns:[{frame:'X..x..x.x..x..x.',taiko:'X.......x.......'},{frame:'X..x..x.x..x.xx.',taiko:'X...............'}],
        fill:{frame:'X..x..x.x.x.xxxx',taiko:'X.......x...x...'}},
      {kind:'drums',from:48,to:64,cycle:4,vel:.55,patterns:[{frame:'X.......x.......'},{frame:'X...............'}]},
    ]},
    // Variations over the ground: a cello line in the second ground, a higher answer in the varied section.
    cello:{instrument:'lowStrings',levels:[0,.85,.85,.85],reverb:.4,pan:.2,parts:[{kind:'line',phrases:[
      {bar:16,notes:'4/2 3/1 2/1 1/4 0/4 1/2 2/2',octave:2,vel:.45},
      {bar:24,notes:'0/1 1/1 2/2 3/2 2/2 1/4 0/4',octave:2,vel:.45},
      {bar:44,notes:'4/3 3/1 1/4 0/8',octave:2,vel:.45},
    ]}]},
    answer:{instrument:'strings',levels:[0,.8,.8,.8],reverb:.5,pan:.3,parts:[{kind:'line',phrases:[
      {bar:33,notes:'7/2 8/1 7/1 5/2 4/2 3/4',octave:4,vel:.42},
      {bar:41,notes:'5/2 4/1 3/1 4/4 1/8',octave:4,vel:.42},
    ]}]},
    air:swells([15,31,47,63],.4),
    breath:{instrument:'swell',levels:[0,.8,.8,.8],reverb:.6,parts:Array.from({length:16},(_,i)=>({kind:'drums',from:i*4+3,to:i*4+4,patterns:[{swell:'.x'}],vel:.55}))},
  },
});

export const centauri=colour({
  id:'quiet.centauri',tempo:76,meter:3,arch:.5,gainDb:-2.5,key:'C',mode:'harmonicMinor',melody:{instrument:'horn',octave:4},
  harmony:[
    {name:'A',bars:16,dyn:.88,key:'C',mode:'harmonicMinor',chords:'0:2 3:2 47:2 0:2 5:2 1:2 4:4'},
    {name:'B',bars:16,dyn:.97,key:'Eb',mode:'ionian',chords:'0:2 3:2 4:2 0:2 5:2 1:2 4s4:2 4:2'},
    {name:'A2',bars:16,dyn:.93,key:'C',mode:'harmonicMinor',chords:'0:2 5:2 3:2 4:2 0:2 1:2 47:2 0:2'},
    {name:'C',bars:16,dyn:1.05,key:'F',mode:'harmonicMinor',chords:'0:2 3:2 4:2 0:2 5:2 1:2 4:4'},
  ],
  stems:{
    // A courtly bow on beat two, then a sudden climb from the flattened sixth to the leading tone.
    // The low brass answer gets the last word in the final section, now in F minor.
    bow:{instrument:'lead',levels:[0,.95,.95,.95],reverb:.44,pan:-.29,parts:[{kind:'line',phrases:[
      {bar:0,notes:'4/.5 5/.25 6/.25 7/1.5 4/.5 2/1 1/.5 0/1.5 3/1 5/2 4/1 3/1.5',octave:4,vel:.68},
      {bar:8,notes:'5/1 9/1.5 8/.5 7/2 5/1 3/1 1/2',octave:4,vel:.6},
      {bar:16,notes:'4/1 7/1.5 8/.5 9/1 8/.5 7/1.5 5/1 3/2',octave:4,vel:.6},
      {bar:28,notes:'4/1 7/2 8/.5 9/.5 8/2 6/1 4/2',octave:4,vel:.59},
      {bar:32,notes:'4/.5 5/.25 6/.25 7/2 9/1 8/1 7/1 5/3',octave:4,vel:.63},
      {bar:40,notes:'7/1 9/1.5 8/.5 7/1 4/2 5/2 3/1 1/2',octave:4,vel:.59},
      {bar:44,notes:'4/.5 5/.25 6/.25 7/1.5 4/.5 1/1 4/1 5/1 6/1 8/1.5 7/.5 6/2',octave:4,vel:.7},
      {bar:48,notes:'4/.5 5/.25 6/.25 7/2 4/1 2/1.5 0/.5 3/1 5/1.5 4/.5 3/2',octave:4,vel:.67},
      {bar:60,notes:'4/1 5/1 6/1 7/2 4/1 1/1 6/2 4/2',octave:4,vel:.57},
    ]}]},
    retort:{instrument:'brass',levels:[0,.78,.78,.78],reverb:.36,pan:.26,parts:[{kind:'line',phrases:[
      {bar:1,beat:1,notes:'4/1 2/1 0/1 -2/1.5 -1/.5 0/2',octave:3,vel:.56},
      {bar:12,beat:1,notes:'4/1 1/.5 0/.5 -1/2 1/1 4/3',octave:3,vel:.61},
      {bar:36,beat:1,notes:'3/1 0/1 -2/1 0/2 1/1 4/2',octave:3,vel:.57},
      {bar:44,beat:1,notes:'4/1 3/.5 1/.5 -1/2 0/1 1/1 4/2',octave:3,vel:.62},
      {bar:49,notes:'0/1 2/1.5 1/.5 0/1 -2/.5 -1/.5 0/1 3/2',octave:3,vel:.66},
      {bar:53,beat:1,notes:'4/1 1/1 0/1 -1/1 1/1 0/2',octave:3,vel:.59},
    ]}]},
    // Harpsichord-like plucks: a sarabande figure (the weight on beat two) in A, broken chords in A2.
    pluck:{instrument:'pluck',levels:[0,.75,.75,.75],reverb:.3,pan:.3,parts:[
      {kind:'arp',from:0,to:16,range:[55,79],step:.5,cycle:2,gate:.9,vel:.5,accent:[2],patterns:[[0,null,3,2,1,null],[1,null,4,3,2,null]]},
      {kind:'arp',from:32,to:48,range:[55,81],step:.5,cycle:2,gate:.9,vel:.48,accent:[0,2],patterns:[[0,2,4,2,1,2],[1,3,5,3,2,3]]},
    ]},
    // Mordents and turns on the pluck, between the phrases.
    ornaments:{instrument:'pluck',levels:[0,.7,.7,.7],reverb:.35,pan:.35,parts:[{kind:'line',phrases:[
      {bar:9,notes:'4/.25 5/.25 4/2.5',octave:4,vel:.45},
      {bar:13,notes:'2/.25 3/.25 2/.5 1/.5 0/1.5',octave:4,vel:.45},
      {bar:41,notes:'7/.25 8/.25 7/.5 6/.5 7/1.5',octave:4,vel:.45},
      {bar:45,notes:'4/.25 3/.25 4/2.5',octave:4,vel:.45},
    ]}]},
    chorale:{instrument:'brass',levels:[0,.5,.5,.5],reverb:.45,parts:[{kind:'pad',from:16,to:32,range:[43,67],voices:4,vel:.42,restrike:1,legato:1.02},
      {kind:'pad',from:48,to:64,range:[43,67],voices:4,vel:.46,restrike:1,legato:1.02}]},
    violin:{instrument:'lead',levels:[0,.85,.85,.85],reverb:.45,pan:.15,parts:[{kind:'line',phrases:[
      {bar:24,notes:'4/1.5 5/.5 4/1 2/3 3/1 1/.5 0/.5 1/3',octave:5,vel:.45},
      {bar:56,notes:'4/2 6/1 7/1.5 6/.25 5/.25 4/3 3/1 2/2',octave:4,vel:.48},
    ]}]},
    timpani:{instrument:'timpani',levels:[0,.5,.5,.5],reverb:.35,highpass:0,parts:[{kind:'drums',from:16,to:17,patterns:[{timpani:'X...........'}],vel:.55},
      {kind:'drums',from:48,to:49,patterns:[{timpani:'X...........'}],vel:.55},{kind:'drums',from:62,to:64,patterns:[{timpani:'x...x...x...'},{timpani:'X...........'}],vel:.5}]},
    air:swells([15,31,47,63],.45),
    breath:{instrument:'swell',levels:[0,.8,.8,.8],reverb:.6,parts:Array.from({length:16},(_,i)=>({kind:'drums',from:i*4+3,to:i*4+4,patterns:[{swell:'.x'}],vel:.55}))},
  },
});

export const drazi=colour({
  id:'quiet.drazi',tempo:84,meter:3.5,gainDb:-1,key:'E',mode:'dorian',melody:{instrument:'horn',octave:3},
  harmony:[
    {name:'A',bars:16,dyn:.88,key:'E',mode:'dorian',chords:'0:2 6:2 3:2 0:2 0:2 6:2 4:2 0:2'},
    {name:'B',bars:16,dyn:.97,key:'E',mode:'aeolian',chords:'0:2 5:2 6:2 0:2 3:2 5:2 4:2 4s4:2'},
    {name:'A2',bars:16,dyn:.93,key:'E',mode:'dorian',chords:'0:2 3:2 6:2 0:2 2:2 6:2 3:2 4:2'},
    {name:'C',bars:16,dyn:1.05,key:'A',mode:'dorian',chords:'0:2 3:2 6:2 0:2 2:2 3:2 4:2 4s4:2'},
  ],
  stems:{
    // 7/8 grouped 2+2+3 (sixteenth steps): hand drum on each group, ticks between.
    drums:{instrument:'frame',levels:[0,.75,.75,.75],reverb:.2,pan:-.15,parts:[
      {kind:'drums',from:0,to:4,cycle:2,vel:.5,patterns:[{tick:'x...x...x.....'},{tick:'x...x...x...o.'}]},
      {kind:'drums',from:4,to:64,cycle:2,fillEvery:8,vel:.55,patterns:[{frame:'X...x...x.....',tick:'..o...o...o.o.'},{frame:'X...x...x...x.',tick:'..o...o.o.o...'}],
        fill:{frame:'X...x...x.x.xx',tick:'..o...o...o...'}},
    ]},
    oud:{instrument:'pluck',levels:[0,.75,.75,.75],reverb:.3,pan:.3,parts:[
      {kind:'arp',from:0,to:32,range:[52,76],step:.5,cycle:2,gate:.85,vel:.5,accent:[0,2,4],patterns:[[0,2,1,0,3,2,1],[0,2,1,3,4,2,1]]},
      {kind:'arp',from:48,to:64,range:[52,76],step:.5,cycle:2,gate:.85,vel:.48,accent:[0,2,4],patterns:[[0,1,2,0,3,1,2],[1,2,3,1,4,2,3]]},
    ]},
    // The reed-like lead (violin): turns and grace notes, a phrase every eight bars.
    reed:{instrument:'lead',levels:[0,.85,.85,.85],reverb:.4,pan:.1,parts:[{kind:'line',phrases:[
      {bar:8,notes:'4/.25 5/.25 4/1 3/.5 2/1 1/.5 2/3.5',octave:4,vel:.48},
      {bar:12,notes:'7/.5 6/.5 7/.5 4/1 5/.5 4/.5 3/3.5',octave:4,vel:.46},
      {bar:28,notes:'2/.25 3/.25 2/.5 1/.5 0/1 1/1 2/3.5',octave:5,vel:.45},
      {bar:44,notes:'4/1 6/.5 5/.5 4/1 3/.5 4/.25 3/.25 2/3',octave:4,vel:.48},
      {bar:58,notes:'0/.5 2/.5 4/1 5/.5 4/1 2/.5 4/3.5',octave:4,vel:.45},
    ]}]},
    air:swells([15,31,47,63],.45),
  },
});

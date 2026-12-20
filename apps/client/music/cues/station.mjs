// Station (docked, port screens): warm and a little busy, a market concourse after a long flight. G Mixolydian at
// 96 BPM, 64 bars (2 min 40 s), a rondo: A (G Mixolydian, the plucked market figure and hand drums), B (D Dorian on the
// same notes, the violins take the Captain motif in a lilting dance rhythm), A' (the figure returns with a horn
// counter-line), C (C Lydian: the Alliance motif's opening, gently, in the horn over harp; a glimpse of what the
// station can become), and a G-major half-close that leads home. Nothing heroic; everyone is busy.
// One intensity: every stem plays at level 1 (levels 2-3 repeat it so a stray intensity never silences the bed).
const all=v=>[0,v,v,v];
export default {
  id:'station',tempo:96,meter:4,key:'G',mode:'mixolydian',loop:true,loopBars:64,phraseBars:4,gainDb:2,
  harmony:[
    {name:'A',bars:16,dyn:.9,key:'G',mode:'mixolydian',chords:'0:2 6:2 3:2 0:2 0:2 6:2 3:1 4:1 0:2'},
    {name:'B',bars:16,dyn:.97,key:'D',mode:'dorian',chords:'0:2 3:2 6:2 0:2 2:2 3:2 4:2 4s4:2'},
    {name:'A2',bars:16,dyn:.94,key:'G',mode:'mixolydian',chords:'0:2 3:2 6:2 3:2 0:2 4:2 6:2 0:2'},
    {name:'C',bars:16,dyn:1.04,key:'C',mode:'lydian',chords:'0:2 1:2 0:2 1:2 5:2 1:2 4s4:2 4:2'},
  ],
  stems:{
    pad:{instrument:'pad',levels:all(.7),reverb:.4,parts:[{kind:'pad',range:[52,72],voices:3,vel:.4}]},
    // A walking, pizzicato-like bass: short notes, so the spiccato recordings play them.
    bass:{instrument:'lowStrings',levels:all(.8),reverb:.2,highpass:55,parts:[
      {kind:'bass',from:0,to:32,range:[36,50],rhythm:[0,1.5,2.5],len:[.6,.25,.6],fifths:[2],vel:.5},
      {kind:'bass',from:32,to:48,range:[36,50],rhythm:[0,1,2,3],len:[.5,.25,.5,.25],fifths:[2],vel:.48},
      {kind:'bass',from:48,to:64,range:[36,52],rhythm:[0,2.5],len:[1.8,1.2],vel:.45},
    ]},
    // The market figure: a plucked, lilting line (synth Karplus pluck), off the beat in B, back home in A2.
    figure:{instrument:'pluck',levels:all(.75),reverb:.3,pan:.3,parts:[
      {kind:'arp',from:0,to:16,range:[55,79],step:.5,cycle:2,gate:.8,vel:.5,accent:[0,3,6],patterns:[[0,2,1,3,2,4,3,1],[0,2,1,3,4,null,3,2]]},
      {kind:'arp',from:16,to:32,range:[57,79],step:.5,cycle:4,gate:.7,vel:.42,accent:[1,5],patterns:[[null,2,null,3,null,2,4,null],[null,1,null,3,null,4,2,null]]},
      {kind:'arp',from:32,to:48,range:[55,81],step:.5,cycle:2,gate:.8,vel:.5,accent:[0,3,6],patterns:[[0,2,1,3,2,4,3,1],[2,4,3,5,4,null,3,1]]},
    ]},
    harp:{instrument:'harp',levels:all(.7),reverb:.4,pan:-.3,parts:[
      {kind:'arp',from:8,to:16,range:[50,74],step:1,vel:.45,patterns:[[0,2,4,2]]},
      {kind:'arp',from:48,to:64,range:[48,84],step:.5,cycle:2,vel:.45,accent:[0,4],patterns:[[0,2,4,6,7,6,4,2],[1,3,5,7,8,7,5,3]]},
    ]},
    drums:{instrument:'frame',levels:all(.7),reverb:.2,pan:-.15,parts:[{kind:'drums',from:0,to:48,cycle:2,fillEvery:8,vel:.55,
      patterns:[{frame:'x..x..x...x.x...',tick:'o.x.o.x.o.x.o.xo'},{frame:'x..x..x...x.x.x.',tick:'o.x.o.x.o.x.oxxo'}],
      fill:{frame:'x..x..x.x.x.x.xx',tick:'o.x.o.x.oxoxoxox'}},
      {kind:'drums',from:48,to:64,cycle:2,vel:.45,patterns:[{tick:'o...o.x.o...o.x.'},{frame:'x.......x.......',tick:'o...o.x.o...o.xo'}]}]},
    melody:{instrument:'lead',levels:all(.85),reverb:.4,pan:.05,parts:[{kind:'line',phrases:[
      // B: the Captain, as a dance: dotted, a little shy, then answered by its own inversion.
      {bar:18,motif:'captain',transform:{lastBeats:2},octave:5,vel:.5},
      {bar:20,notes:'4/.75 3/.25 2/1 1/1 0/1 1/1.5 2/.5 3/2',octave:5,vel:.48},
      {bar:24,motif:'captain',transform:{invert:true,transpose:7,lastBeats:2},octave:4,vel:.5},
      {bar:26,notes:'4/1 5/1 4/.75 3/.25 2/1 1/4',octave:5,vel:.46},
    ]}]},
    horn:{instrument:'horn',levels:all(.85),reverb:.45,pan:-.1,parts:[{kind:'line',phrases:[
      {bar:4,notes:'4/2 3/1 2/1 1/3 0/1',octave:3,vel:.45},
      {bar:12,notes:'2/1.5 3/.5 4/2 5/2 4/2',octave:3,vel:.45},
      {bar:36,motif:'captain',transform:{transpose:4,lastBeats:4},octave:3,vel:.5},
      {bar:42,notes:'7/2 6/1 5/1 4/2 3/2 2/4',octave:3,vel:.48},
      // C: the Alliance's opening, softly, then a turn of its own.
      {bar:48,motif:'alliance',transform:{fragment:[0,4],lastBeats:4},octave:3,vel:.52},
      {bar:52,motif:'alliance',transform:{fragment:[3,8]},octave:3,vel:.52},
      {bar:58,notes:'4/2 5/2 6/4 4/8',octave:3,vel:.5},
    ]}]},
    bells:{instrument:'bells',levels:all(.6),reverb:.7,pan:.4,parts:[{kind:'line',phrases:[
      {bar:3,notes:'4/1 2/3',octave:5,vel:.35},
      {bar:31,notes:'0/2 4/2',octave:5,vel:.33},
      {bar:47,notes:'2/1 4/1 6/2',octave:5,vel:.33},
      {bar:63,notes:'4/2 1/2',octave:5,vel:.3},
    ]}]},
    strings:{instrument:'strings',levels:all(.7),reverb:.5,pan:.25,parts:[{kind:'pad',from:48,to:64,range:[62,81],voices:3,vel:.36}]},
    air:{instrument:'cymbalSwell',levels:all(.4),reverb:.5,highpass:2000,parts:[
      ...[15,31,47].map(bar=>({kind:'drums',from:bar,to:bar+1,patterns:[{cymbalSwell:'.x'}],vel:.5})),
    ]},
  },
};

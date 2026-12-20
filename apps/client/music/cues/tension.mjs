// Tension: something armed is out there, or a scanner is reading the hold. D at 80 BPM, 48 bars (2 min 24 s), the
// same tonic as battle so the fight can break out of it on any bar. Form: a passacaglia. A Phrygian ground falls
// D-C-Bb-A under a broken low-string ostinato. A harp signal travels left to right and fades into
// the high strings. The answering horn gets a semitone away from home and hesitates;
// in the last section the Shadow cell flickers far off on a plucked string and the ground climbs to the dominant, so
// the loop leans back into its own beginning.
// Intensity 1: ostinato, bass ground, held cluster, an irregular double heartbeat. 2 (a scan in progress, two or more
// hostiles): the heartbeat doubles, a clock ticks, violas take an off-beat ostinato and soft timpani mark the ground.
export default {
  id:'tension',tempo:80,meter:4,key:'D',mode:'phrygian',loop:true,loopBars:48,phraseBars:4,gainDb:1.5,
  resumeBars:[8,16,24,32,40], // Return on the left-hand harp signal, before its echo.
  harmony:[
    {name:'ground',bars:16,dyn:.88,key:'D',mode:'phrygian',chords:'0:2 6:2 5:2 4:2 0:2 6:2 1:2 0:2'},
    {name:'drift',bars:16,dyn:.96,key:'D',mode:'aeolian',chords:'0:2 6:2 5:2 4:2 0:2 2:2 6:2 4:2'},
    {name:'lean',bars:16,dyn:1.06,key:'D',mode:'harmonicMinor',chords:'0:2 6:2 5:2 4:2 0:2 3:2 1:2 4:2'},
  ],
  stems:{
    ostinato:{instrument:'lowStrings',levels:[0,1,.85,.85],reverb:.2,pan:-.2,highpass:110,ring:.48,parts:[{kind:'arp',range:[41,59],step:.5,cycle:1,gate:.55,vel:.67,accent:[0,3,6],
      patterns:[[0,0,null,2,null,null,1,0],[0,null,null,1,0,null,null,null],[0,1,null,2,0,null,3,1],[0,null,2,0,null,null,null,null]]}]},
    // The echo is scored in the opposite channel, a dotted eighth late, with the last note missing.
    signal:{instrument:'harp',levels:[0,.91,.8,.8],reverb:.6,pan:-.48,ring:1.28,parts:[{kind:'line',phrases:[
      ...[0,8,16,24,32,40].map(bar=>({bar,notes:'0/.5 1/.25 4/1.75 5/.5 4/1',octave:4,vel:.77})),
      ...[4,12,20,28,36,44].map(bar=>({bar,beat:1.5,notes:'5/.5 4/.25 1/1.75 0/2',octave:4,vel:.65})),
    ]}]},
    echo:{instrument:'harp',levels:[0,.59,.48,.48],reverb:.72,pan:.56,ring:1.6,parts:[{kind:'line',phrases:[
      ...[0,8,16,24,32,40].map(bar=>({bar,beat:.75,notes:'0/.5 1/.25 4/1.75 5/.5',octave:4,vel:.56})),
    ]}]},
    bass:{instrument:'lowStrings',levels:[0,.45,.45,.45],reverb:.25,highpass:80,parts:[{kind:'bass',range:[38,50],rhythm:[0],len:[3.85],vel:.45}]},
    // In the opening the held dissonance splits apart and sinks, leaving space for the next signal.
    cluster:{instrument:'strings',levels:[0,.66,.78,.78],reverb:.55,pan:.25,parts:[{kind:'line',phrases:[
      ...[0,8].map(bar=>({bar,beat:2.5,notes:'4/1.5 4+5/3 3/1 1/2 0/3',octave:5,vel:.42})),
      ...[4,12].map(bar=>({bar,notes:'4+5/6 4/1 2/1 1/4',octave:4,vel:.45})),
      ...[16,20,24,28].map(bar=>({bar,notes:'1+2/15.6',octave:5,vel:.36})),
      ...[32,36,40].map(bar=>({bar,notes:'4+5/15.6',octave:5,vel:.38})),
      {bar:44,notes:'6+7/15.6',octave:4,vel:.4},
    ]}]},
    pad:{instrument:'pad',levels:[0,.55,.5,.5],reverb:.5,highpass:120,parts:[{kind:'pad',range:[50,67],voices:3,vel:.4}]},
    heartSlow:{instrument:'pulse',levels:[0,.62,0,0],reverb:.2,highpass:75,parts:[{kind:'drums',vel:.78,
      patterns:[{pulse:'X.x.............'},{pulse:'X.o.......x.o...'},{pulse:'X.x.............'},{pulse:'........X.o.....'}]}]},
    heartFast:{instrument:'pulse',levels:[0,0,.2,.2],reverb:.2,highpass:75,parts:[{kind:'drums',cycle:4,vel:.75,
      patterns:[{pulse:'X.o.X.o.X.o.X.o.'},{pulse:'X.o.X.o.X.o.X.oo'}]}]},
    clock:{instrument:'tick',levels:[0,.18,.7,.7],reverb:.35,pan:.35,parts:[{kind:'drums',cycle:2,vel:.5,
      patterns:[{tick:'x...o...x...o...'},{tick:'x...o...x...o.o.'}]}]},
    violas:{instrument:'strings',levels:[0,0,.7,.7],reverb:.3,pan:.3,parts:[{kind:'arp',from:8,to:48,range:[55,70],step:.5,cycle:2,gate:.45,vel:.45,accent:[1,5],
      patterns:[[null,1,null,2,null,1,null,0],[null,2,null,1,null,2,null,3]]}]},
    timpani:{instrument:'timpani',levels:[0,0,.35,.35],reverb:.35,highpass:70,parts:[{kind:'drums',cycle:2,vel:.6,
      patterns:[{timpani:'X...............'},{timpani:'o.......o.......'}]}]},
    // The horn picks up the harp's half-step, stretching it into a question.
    horn:{instrument:'horn',levels:[0,.75,.85,.85],reverb:.5,pan:-.1,parts:[{kind:'line',phrases:[
      {bar:0,beat:1.5,notes:'0/2 1/.5 4/2.5 2/.5 1/2 0/2 -1/3',octave:3,vel:.67},
      {bar:8,beat:1.5,notes:'0/2 1/.5 5/3 4/1 1/2 0/4',octave:3,vel:.62},
      {bar:16,beat:2,notes:'0/.75 1/.25 4/4 2/1 1/2 -1/3',octave:3,vel:.62},
      {bar:32,beat:2,notes:'4/1 5/.5 4/.5 2/2 1/1 0/3 -1/2',octave:3,vel:.61},
      {bar:6,motif:'captain',transform:{fragment:[0,2],lastBeats:6},octave:3,vel:.5},
      {bar:22,motif:'captain',transform:{fragment:[0,3],transpose:1,lastBeats:5},octave:3,vel:.52},
      {bar:38,motif:'captain',transform:{fragment:[0,2],transpose:-1,augment:2,lastBeats:6},octave:3,vel:.55},
    ]}]},
    shadow:{instrument:'pluck',levels:[0,.55,.65,.65],reverb:.7,pan:.45,parts:[
      {kind:'line',phrases:[{bar:34,motif:'shadow',octave:4,vel:.4},{bar:42,beat:2,motif:'shadow',transform:{fragment:[0,4],transpose:1},octave:4,vel:.42}]},
      {kind:'drums',from:35,to:36,patterns:[{chitter:'......x.........'}],vel:.55},
    ]},
    air:{instrument:'cymbalSwell',levels:[0,.45,.55,.55],reverb:.5,highpass:2000,parts:[
      ...[15,31,47].map(bar=>({kind:'drums',from:bar,to:bar+1,patterns:[{cymbalSwell:'.x'}],vel:.55})),
    ]},
    shimmer:{instrument:'cymbal',levels:[0,.3,.4,.4],reverb:.6,highpass:2500,pan:-.3,parts:[{kind:'drums',cycle:4,vel:.3,
      patterns:[{cymbal:'o...............'},{cymbal:'................'},{cymbal:'........o.......'},{cymbal:'................'}]}]},
  },
};

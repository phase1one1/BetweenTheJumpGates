// Quiet space, Earth colour: wide and hopeful. D Dorian with a lift to F Lydian (same notes, brighter centre), a turn
// to E Dorian and a two-bar walk home. 64 bars at 76 BPM (about 3 min 22 s) before the loop repeats; the Captain motif
// is stated, answered, inverted, augmented and fragmented, never twice the same way.
// Earth colour: horn, string ensemble, harp (standing in for the piano) and a few distant bells over a warm pad.
export default {
  id:'quiet.earth',tempo:76,meter:4,key:'D',mode:'dorian',loop:true,loopBars:64,phraseBars:4,gainDb:-4,
  harmony:[
    {name:'A',bars:16,dyn:.85,key:'D',mode:'dorian',chords:'0:2 3:2 2:2 6:2 0:2 4:2 3s2:2 1s4:2'},
    {name:'B',bars:16,dyn:1,key:'F',mode:'lydian',chords:'0:2 1:2 5:2 2:2 0:2 1:2 4s4:2 4:2'},
    {name:'A2',bars:16,dyn:.92,key:'D',mode:'dorian',chords:'0:2 6:2 3:2 0:2 2:2 6:2 4:2 4s4:2'},
    {name:'C',bars:12,dyn:1.08,key:'E',mode:'dorian',chords:'0:2 3:2 6:2 0:2 2:2 6:2'},
    {name:'turn',bars:4,dyn:.8,key:'D',mode:'dorian',chords:'6:2 4:2'},
  ],
  stems:{
    pad:{instrument:'pad',levels:[0,1,1,1],reverb:.45,parts:[{kind:'pad',range:[50,72],voices:4,vel:.5}]},
    bass:{instrument:'lowStrings',levels:[0,.75,.75,.75],reverb:.3,highpass:0,parts:[
      {kind:'bass',from:4,to:16,range:[36,50],rhythm:[0],len:[3.9],vel:.42},
      {kind:'bass',from:16,to:32,range:[36,50],rhythm:[0,2.5],len:[2.4,1.4],vel:.4},
      {kind:'bass',from:32,to:44,range:[36,50],rhythm:[0],len:[3.9],vel:.42},
      {kind:'bass',from:48,to:64,range:[36,52],rhythm:[0,3],len:[2.9,.9],vel:.4,fifths:[1]},
    ]},
    strings:{instrument:'strings',levels:[0,.9,.9,.9],pan:-.25,reverb:.5,parts:[
      {kind:'pad',from:16,to:32,range:[62,81],voices:3,vel:.42},
      {kind:'pad',from:40,to:60,range:[60,79],voices:3,vel:.38},
    ]},
    harp:{instrument:'harp',levels:[0,.8,.8,.8],pan:.3,reverb:.4,parts:[
      {kind:'arp',from:8,to:24,range:[50,79],step:.5,cycle:2,vel:.5,accent:[0,4],patterns:[[0,2,4,null,5,null,4,2],[0,null,3,5,6,null,5,null]]},
      {kind:'arp',from:36,to:44,range:[55,79],step:1,vel:.45,patterns:[[0,2,4,3],[1,3,5,null]]},
      {kind:'arp',from:48,to:62,range:[52,84],step:.5,cycle:2,vel:.45,accent:[1,4],patterns:[[null,2,4,6,null,4,2,null],[0,4,null,6,7,6,4,null]]},
    ]},
    melody:{instrument:'horn',levels:[0,1,1,1],pan:-.1,reverb:.5,parts:[
      {kind:'line',phrases:[
        // A home call: a long fifth, then a second leap to the major sixth. The second statement
        // hangs over the bar line while a cello moves against it. Leave the next breath to the strings.
        {bar:0,notes:'0/1 4/2.5 2/.5 0/1 5/2 4/1 3/3 2/.5 1/.5 0/3',octave:3,vel:.66},
        {bar:4,motif:'captain',octave:4,vel:.55},
        {bar:8,beat:2,notes:'4/1 3/1 2/1.5 1/.5 2/4',octave:4,vel:.5},
        {bar:12,notes:'3/1 7/2.5 5/.5 3/1 8/2 7/1 4/3 3/1 1/3',octave:3,vel:.7},
        {bar:16,notes:'0/1 4/2.5 2/.5 0/1 5/1.5 4/.5 2/1 1/3',octave:3,vel:.66},
        {bar:22,notes:'1/2 4/3 3/1 2/2 1/2 2/6',octave:4,vel:.5},
        {bar:38,motif:'captain',transform:{lastBeats:5},octave:4,vel:.58},
        {bar:42,notes:'4/1.5 5/.5 4/1 3/1 2/2 3/2 1/4',octave:4,vel:.55},
        {bar:48,notes:'0/2 4/3 2/1 0/1 5/2 4/1 3/3',octave:3,vel:.63},
        {bar:54,motif:'captain',transform:{retrograde:true},octave:4,vel:.5},
        {bar:60,motif:'captain',transform:{fragment:[0,2],augment:2},octave:4,vel:.5},
      ]},
      {kind:'line',instrument:'strings',phrases:[
        {bar:18,motif:'captain',transform:{transpose:4,lastBeats:5},octave:4,vel:.55},
        {bar:34,motif:'captain',transform:{invert:true,lastBeats:5},octave:5,vel:.5},
        {bar:50,motif:'captain',transform:{lastBeats:6},octave:5,vel:.52},
      ]},
    ]},
    cello:{instrument:'lowStrings',levels:[0,.84,.84,.84],pan:.26,reverb:.39,parts:[{kind:'line',phrases:[
      {bar:1,beat:2,notes:'2/1 1/1 0/1 -2/2 -1/1 0/3',octave:3,vel:.57},
      {bar:12,beat:1.5,notes:'0/2.5 -1/1 -2/1 0/2 1/3 2/.5 3/.5 4/3',octave:3,vel:.61},
      {bar:16,beat:1,notes:'2/2 1/1 0/1 -1/3 -2/1 -1/2 1/1 3/3',octave:3,vel:.56},
      {bar:28,notes:'4/1 0/3 1/1 4/3 2/2 4/4',octave:3,vel:.56},
      {bar:44,notes:'4/2 1/2 2/1 0/3 -1/2 1/4',octave:3,vel:.55},
      {bar:56,notes:'2/1 4/1 6/3 4/1 2/2 1/2 0/3 -1/2',octave:3,vel:.56},
    ]}]},
    bells:{instrument:'bells',levels:[0,.7,.7,.7],pan:.45,reverb:.75,parts:[{kind:'line',phrases:[
      {bar:2,notes:'4/3 7/5',octave:5,vel:.4},
      {bar:28,motif:'captain',transform:{fragment:[0,3],transpose:4},octave:5,vel:.38},
      {bar:30,notes:'2/2 4/6',octave:5,vel:.35},
      {bar:46,notes:'7/4 6/4',octave:5,vel:.35},
      {bar:58,motif:'captain',transform:{fragment:[3,6]},octave:5,vel:.35},
      {bar:62,notes:'4/4 1/4',octave:5,vel:.32},
    ]}]},
  },
};

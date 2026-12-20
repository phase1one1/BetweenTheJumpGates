// Veil. Two bowed notes emerge out of a single bell. The upper voice keeps climbing against
// a descending cello, leaving the ninth hanging in the air. The middle moves to the relative
// major and lets the horn answer. In the last statement the two parts exchange registers.
export const veil={
  id:'quiet.veil',tempo:66,meter:4,key:'C',mode:'dorian',loop:true,loopBars:64,phraseBars:4,arch:.46,gainDb:-.9,
  harmony:[
    {name:'glint',bars:16,dyn:.98,chords:'0s2:4 5:2 3:2 2:4 6:2 0s2:2'},
    {name:'drift',bars:16,dyn:.96,chords:'0:4 6:4 5:2 3:2 1:2 4s4:2'},
    {name:'opening',bars:16,key:'Eb',mode:'lydian',dyn:.94,chords:'0:4 1:2 4:2 5:4 3:2 1:2'},
    {name:'mirror',bars:16,dyn:.98,chords:'0:4 3:4 2:2 6:2 4s4:2 4:2'},
  ],
  stems:{
    // At bar 24 even the pedal drops away. One bell answers the exposed cello.
    floor:{instrument:'lowStrings',levels:[0,.8,.8,.8],highpass:38,reverb:.35,parts:[
      ...[[0,24],[28,64]].map(([from,to])=>({kind:'bass',from,to,range:[26,38],rhythm:[0],len:[3.94],vel:.5})),
    ]},
    haze:{instrument:'strings',levels:[0,.64,.64,.64],reverb:.74,pan:-.16,motion:.22,parts:[
      ...[[0,24],[28,64]].map(([from,to])=>({kind:'pad',from,to,range:[48,70],voices:4,restrike:2,legato:1.05,vel:.47,continue:from>0})),
    ]},
    traverse:{instrument:'lead',levels:[0,.9,.9,.9],reverb:.79,pan:.23,parts:[{kind:'line',phrases:[
      {bar:0,notes:'4/4 7/2 8/6 7/3',octave:4,vel:.59},
      {bar:4,beat:2,notes:'7/1 8/1 9/4 10/3 8/1 7/3',octave:4,vel:.54},
      {bar:8,notes:'9/4 6/2 4/5 2/3',octave:4,vel:.58},
      {bar:12,beat:1,notes:'6/3 8/2 7/2 4/6',octave:4,vel:.56},
      {bar:16,notes:'4/3 7/1 8/3 9/1 11/4 8/3',octave:4,vel:.61},
      {bar:20,notes:'6/2 8/5 7/2 6/2 4/4',octave:4,vel:.59},
      {bar:28,motif:'captain',transform:{invert:true,augment:2},octave:5,vel:.52},
      {bar:34,notes:'7/4 8/2 9/2 11/4 10/1 8/1 7/2',octave:4,vel:.53},
      {bar:40,notes:'5/1 7/3 9/2 11/6 9/3',octave:4,vel:.6},
      {bar:44,notes:'10/3 8/1 7/4 5/2 3/5',octave:4,vel:.52},
      {bar:48,beat:2,notes:'2/4 1/2 0/4 -1/3',octave:4,vel:.52},
      {bar:52,notes:'3/2 5/4 4/2 3/2 1/4',octave:4,vel:.56},
      {bar:56,notes:'9/4 8/2 6/2 4/5',octave:4,vel:.58},
      {bar:60,beat:1,notes:'4/4 7/2 8/6',octave:4,vel:.51},
    ]}]},
    undertow:{instrument:'lowStrings',levels:[0,.9,.9,.9],pan:-.3,reverb:.5,parts:[{kind:'line',phrases:[
      {bar:0,beat:2,notes:'2/4 1/2 0/4 -1/3',octave:3,vel:.63},
      {bar:4,notes:'-2/3 0/1 2/4 3/3 1/1 0/3',octave:3,vel:.61},
      {bar:8,beat:1,notes:'-1/3 0/2 2/6 4/2',octave:3,vel:.56},
      {bar:12,motif:'captain',transform:{augment:2},octave:3,vel:.58},
      {bar:16,beat:3,notes:'0/3 2/2 4/2 2/3 1/2',octave:3,vel:.57},
      {bar:20,notes:'-1/2 1/2 3/5 2/2 1/4',octave:3,vel:.59},
      {bar:24,notes:'-2/4 0/3 2/1 3/4',octave:3,vel:.62,legato:1.04},
      {bar:32,notes:'2/4 1/2 0/4 -1/4',octave:3,vel:.55},
      {bar:38,notes:'4/2 2/2 1/3 0/1 -2/4 0/3',octave:3,vel:.54},
      {bar:44,notes:'-1/2 1/3 3/3 5/4 3/2',octave:3,vel:.55},
      {bar:48,notes:'4/4 7/2 8/6 7/3',octave:3,vel:.64},
      {bar:56,notes:'2/4 4/2 6/3 4/2 3/4',octave:3,vel:.55},
      {bar:60,notes:'0/3 1/1 4/4 1/4 -1/3',octave:3,vel:.54},
    ]}]},
    beacon:{instrument:'bells',levels:[0,.76,.76,.76],reverb:.88,pan:.44,parts:[{kind:'line',phrases:[
      ...[0,16,48].map(bar=>({bar,notes:'0/2 4/5 1/6',octave:6,vel:.51})),
      ...[6,22,38,54].map(bar=>({bar,beat:2,notes:'4/1 7/1 8/3',octave:5,vel:.45})),
      {bar:27,notes:'0/4',octave:6,vel:.6},
      {bar:32,notes:'4/3 3/4 2/6',octave:5,vel:.46},
      {bar:61,notes:'4/4 1/4',octave:5,vel:.42},
    ]}]},
    ripples:{instrument:'harp',levels:[0,.76,.76,.76],reverb:.65,pan:-.42,parts:[
      ...[[4,24],[28,32]].map(([from,to])=>({kind:'arp',from,to,step:.5,range:[48,84],cycle:1,vel:.54,accent:[0,5],patterns:[
        [0,2,null,null,null,5,6,7],[null,null,5,4,2,null,null,null],[1,null,null,2,4,null,5,null],[null,null,null,null,4,null,2,null]]})),
      {kind:'arp',from:32,to:60,step:1,range:[50,84],cycle:1,vel:.51,patterns:[[1,4,6,7],[null,5,null,4],[2,null,4,5],[null,1,null,null]]},
    ]},
    distant:{instrument:'horn',levels:[0,.72,.72,.72],pan:.1,reverb:.65,parts:[{kind:'line',phrases:[
      {bar:28,notes:'1/3 3/1 5/2 4/2 1/6',octave:3,vel:.58},
      {bar:32,motif:'alliance',octave:3,vel:.62},
      {bar:36,notes:'1/2 3/2 5/3 4/1 1/5',octave:3,vel:.61},
      {bar:40,beat:1,notes:'-2/3 0/2 2/3 4/5',octave:3,vel:.57},
      {bar:52,notes:'0/3 3/1 5/4 4/1 3/1 0/5',octave:3,vel:.6},
    ]}]},
  },
};

// Horizon. In three, the horns reach out a sixth and leave the last beat to the violins.
// A three-note harp pickup moves from below the horns to the top of the string chord.
export const horizon={
  id:'quiet.horizon',tempo:78,meter:3,key:'G',mode:'ionian',loop:true,loopBars:64,phraseBars:4,arch:.38,gainDb:-.7,
  harmony:[
    {name:'rise',bars:16,dyn:.96,chords:'0:2 3:2 5:2 4s4:1 4:1 0:2 1:2 3:2 4:2'},
    {name:'crossing',bars:16,dyn:.96,key:'E',mode:'aeolian',chords:'0:2 6:2 3:2 5:2 0:2 2:2 5:2 6:2'},
    {name:'crest',bars:16,dyn:1,key:'C',mode:'lydian',chords:'0:2 1:2 4:4 5:2 2:2 1:2 4:2'},
    {name:'home',bars:16,dyn:.93,chords:'0:2 5:2 3:2 4:2 1:2 3:2 4s4:2 4:2'},
  ],
  stems:{
    horns:{instrument:'horn',levels:[0,.98,.98,.98],reverb:.51,pan:-.12,parts:[{kind:'line',phrases:[
      {bar:0,notes:'0/1 5/2 4/1.5 2/.5 0/1 3/3 2/1 0/2',octave:3,vel:.68},
      {bar:4,notes:'-2/1 3/2 2/1 0/2 1/3 4/2',octave:3,vel:.65},
      {bar:8,beat:1,notes:'2/2 4/2 5/1 3/3 1/2',octave:3,vel:.62},
      {bar:12,motif:'captain',transform:{transpose:-2,lastBeats:5},octave:3,vel:.66},
      {bar:16,notes:'0/1 5/2 4/1.5 2/.5 0/1 -1/3 1/2',octave:3,vel:.63},
      {bar:24,notes:'4/3 2/1 0/2 2/3 4/2',octave:3,vel:.65},
      {bar:28,notes:'5/3 4/1 2/1.5',octave:3,vel:.61},
      {bar:32,motif:'alliance',octave:3,vel:.7},
      {bar:36,notes:'4/1 9/2 8/1.5 6/.5 4/1 7/3 6/1 4/2',octave:3,vel:.64},
      {bar:40,notes:'5/2 7/1 9/2 7/1 4/4 2/1',octave:3,vel:.61},
      {bar:48,notes:'0/2 5/4 4/3 2/1 0/2',octave:3,vel:.68},
      {bar:52,notes:'3/3 2/1 0/2 1/3 4/2',octave:3,vel:.63},
      {bar:60,notes:'4/3 0/2 1/1 -1/3 -3/2',octave:3,vel:.59},
    ]}]},
    wind:{instrument:'lead',levels:[0,.83,.83,.83],pan:.27,reverb:.59,parts:[{kind:'line',phrases:[
      {bar:0,beat:2,notes:'2/1 4/2 5/1 7/3 9/2',octave:4,vel:.6},
      {bar:4,beat:2,notes:'7/1 9/2 7/1 8/2 7/1 6/2',octave:4,vel:.55},
      {bar:8,notes:'0/1 5/2 4/1.5 2/.5 0/1 1/3 3/2',octave:4,vel:.61},
      {bar:12,notes:'3/2 5/1 7/2 8/1 6/3 4/2',octave:4,vel:.57},
      {bar:18,notes:'6/3 8/1 7/2 5/3 3/2',octave:4,vel:.57},
      {bar:22,notes:'5/1 9/2 8/2 7/1 4/3 2/2',octave:4,vel:.58},
      {bar:26,motif:'captain',transform:{transpose:2,lastBeats:5},octave:4,vel:.58},
      {bar:32,notes:'7/3 9/2 10/1 12/3 10/2',octave:4,vel:.62},
      {bar:36,notes:'11/2 9/1 8/3 6/1 8/2 11/2',octave:4,vel:.59},
      {bar:42,notes:'9/1 11/2 13/3 12/1 10/2 8/2',octave:4,vel:.61},
      {bar:46,notes:'4/1 8/2 11/3',octave:4,vel:.58},
      {bar:48,beat:2,notes:'2/1 4/2 5/1 7/4 9/1',octave:4,vel:.58},
      {bar:52,beat:1,notes:'7/2 5/2 3/1 4/3 2/2',octave:4,vel:.58},
      {bar:56,notes:'1/1 6/2 5/1.5 3/.5 1/1 0/4',octave:4,vel:.55},
      {bar:60,notes:'4/4 7/2 6/3 4/2',octave:4,vel:.53},
    ]}]},
    wake:{instrument:'harp',levels:[0,.72,.72,.72],pan:-.32,reverb:.49,ring:1.7,parts:[
      ...[[0,30],[32,64]].map(([from,to])=>({kind:'arp',from,to,range:[48,80],step:.5,cycle:1,vel:.5,accent:[0,3],
        patterns:[[0,null,null,2,3,5],[1,null,4,6,null,4],[0,1,3,4,null,null],[null,null,null,3,4,6]]})),
      // The horn's sixth answered on unaccompanied harp. The last three notes lift into the chorale.
      {kind:'line',phrases:[{bar:30,notes:'-1+3/.5 4/1 3/.5 1/1 -1/.5 1/.5 3/.5 6/.5 8/1',octave:4,vel:.76}]},
    ]},
    strings:{instrument:'strings',levels:[0,.66,.66,.66],pan:-.15,reverb:.58,parts:[
      ...[[0,30],[32,64]].map(([from,to])=>({kind:'pad',from,to,range:[50,72],voices:4,vel:.45,legato:1.05,continue:from>0})),
    ]},
    bass:{instrument:'lowStrings',levels:[0,.8,.8,.8],highpass:48,reverb:.32,parts:[
      ...[[0,30],[32,64]].map(([from,to])=>({kind:'bass',from,to,range:[32,45],rhythm:[0,2],len:[1.95,.9],fifths:[1],vel:.48,accents:[1,.73]})),
    ]},
    farShore:{instrument:'bells',levels:[0,.64,.64,.64],pan:.41,reverb:.72,parts:[{kind:'line',phrases:[
      ...[0,8,16,24,32,40,48,56].map(bar=>({bar,notes:'0/1 5/3 4/2',octave:5,vel:.43})),
    ]}]},
  },
};

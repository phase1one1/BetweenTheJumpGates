// Fleet. A slow ascent in F minor against rapid bows. As the distance closes the melody
// breaks into chord strokes. The bass then moves alone under a held high chord. Two bars
// of exposed violins and low beats leave a window for a transmission before the second wave.
export const fleet={
  id:'battle.fleet',tempo:108,meter:4,key:'F',mode:'aeolian',loop:true,loopBars:48,phraseBars:4,arch:.4,gainDb:-2,
  resumeBars:[8,20,24,32,40], // Skip the long suspended chord and rejoin with the second wave.
  harmony:[
    {name:'sight',bars:12,dyn:.96,chords:'0:2 3:2 5:2 2:2 6:1 3:1 5:1 4s4:1'},
    {name:'hold',bars:8,dyn:.93,chords:'2:2 0:2 5:2 4:2'},
    {name:'second wave',bars:12,dyn:.97,chords:'0:2 5:2 3:2 6:2 5:1 3:1 1:1 4:1'},
    {name:'turn',bars:16,dyn:.94,mode:'harmonicMinor',chords:'0:2 3:2 5:2 4:2 3:2 0:2 5:2 4:2'},
  ],
  stems:{
    procession:{instrument:'horn',levels:[0,.9,.96,1],pan:-.15,reverb:.53,parts:[{kind:'line',phrases:[
      {bar:0,notes:'0/3 2/1 4/4 5/5 4/1 3/2',octave:3,vel:.73},
      {bar:4,notes:'-2/2 0/2 2/3 4/1 6/5 4/2',octave:3,vel:.72},
      {bar:8,notes:'6/2 4/2 3/2 0/2 -2/3 -3/1',octave:3,vel:.65},
      {bar:12,notes:'2/7 0/6 -2/6',octave:3,vel:.55},
      {bar:20,notes:'0/3 2/1 4/4 5/3 4/1 2/3',octave:3,vel:.72},
      {bar:24,motif:'captain',transform:{augment:2},octave:3,vel:.68},
      {bar:28,notes:'5/3 4/1 3/3 2/1 1/2 0/2 -3/3',octave:3,vel:.64},
      {bar:32,notes:'0/3 2/1 4/4 5/6 3/2',octave:3,vel:.72},
      {bar:36,notes:'5/4 4/2 2/2 1/4 -1/3',octave:3,vel:.65},
      {bar:40,motif:'captain',transform:{invert:true,transpose:3,augment:2},octave:3,vel:.66},
      {bar:44,notes:'5/5 4/1 2/2 1/3 -1/4',octave:3,vel:.61},
    ]}]},
    crest:{instrument:'strings',levels:[0,.85,.92,.99],pan:.22,reverb:.62,parts:[{kind:'line',phrases:[
      {bar:0,notes:'4/2 7/2 9/4 10/3 9/1 8/2 7/2',octave:4,vel:.66,legato:1.04},
      {bar:4,notes:'5/3 7/1 9/4 11/6 9/2',octave:4,vel:.67,legato:1.04},
      {bar:8,notes:'8/2 6/2 5/2 3/2 2/3 4/1 7/3',octave:4,vel:.56},
      // A-flat, E-flat and F remain still while the bass descends; only E-flat survives.
      {bar:12,notes:'2+6+7/23.75 6/7.5',octave:4,vel:.49},
      // Answer the returning horns a beat late. Carry the rising line over the chord change,
      // then let the high B-flat hang against the low strings before the salvos resume.
      {bar:20,beat:1,notes:'4/3 7/4 9/5 8/1 7/2',octave:4,vel:.66,legato:1.05},
      {bar:24,notes:'10/6 9/1 7/1 8/4 6/3.5',octave:4,vel:.66,legato:1.05},
      {bar:28,notes:'9/3 7/1 5/4 3/1 5/1 8/2 4/3',octave:4,vel:.57},
      {bar:32,notes:'4/2 7/2 9/4 10/5 9/1 7/2',octave:4,vel:.62},
      {bar:36,notes:'12/3 11/1 9/4 8/4 6/3',octave:4,vel:.61},
      {bar:40,notes:'7/3 5/1 3/4 4/3 7/3 9/2',octave:4,vel:.56},
      {bar:44,notes:'7/4 5/4 4/7',octave:4,vel:.59},
    ]}]},
    cellos:{instrument:'lowStrings',levels:[0,.83,.87,.9],pan:-.22,reverb:.32,ring:.46,parts:[
      // Quiet tremolo in pairs, barely accented until the massed chord strokes.
      {kind:'arp',to:8,range:[36,52],step:.25,gate:.91,cycle:1,vel:.49,accent:[0,8],
        patterns:[[0,0,null,null,0,0,1,1,0,0,null,null,0,0,2,2],[0,0,1,1,0,0,null,null,0,0,2,2,1,1,null,null]]},
      ...[[8,12],[20,32],[32,46]].map(([from,to])=>({kind:'arp',from,to,range:[36,52],step:.25,gate:.86,cycle:1,
        vel:.68,accent:[0,4,8,10,14],patterns:[[0,0,0,0,0,0,0,1,0,0,2,0,0,0,1,0],[0,0,0,0,0,0,1,0,0,0,2,1,0,0,0,null]]})),
    ]},
    bass:{instrument:'lowStrings',levels:[0,.88,.86,.83],highpass:44,reverb:.27,parts:[
      {kind:'bass',to:8,range:[28,40],rhythm:[0],len:[3.95],vel:.52},
      {kind:'bass',from:8,to:12,range:[28,40],rhythm:[0,3],len:[2.92,.85],vel:.62},
      {kind:'line',phrases:[{bar:12,notes:'2/7.9 0/7.9 -2/7.8',octave:2,vel:.62}]},
      {kind:'bass',from:20,range:[28,40],rhythm:[0],len:[3.9],vel:.65},
    ]},
    // The block chords arrive more often, stopping short of the high sustained chord.
    salvos:{instrument:'brass',levels:[0,.7,.8,.88],pan:.06,reverb:.32,ring:.6,parts:[
      ...[8,28].map(from=>({kind:'stabs',from,to:from+4,range:[43,64],voices:3,gate:1.9,vel:.74,
        patterns:['X.......','X...X...','X..X..X.','X.X.X...']})),
      {kind:'stabs',from:36,to:44,range:[43,64],voices:3,gate:1.7,vel:.6,patterns:['X.......','....x.X.']},
    ]},
    mass:{instrument:'strings',levels:[0,0,.52,.65],pan:-.24,reverb:.61,parts:[
      {kind:'pad',to:12,range:[49,73],voices:4,vel:.45},
      {kind:'pad',from:20,range:[49,73],voices:4,vel:.46,continue:true},
    ]},
    flares:{instrument:'brass',levels:[0,0,0,.71],pan:.18,reverb:.4,parts:[{kind:'line',phrases:[
      ...[0,20,32].map(bar=>({bar,notes:'0/2 r/1 4/.5 4/.5 2/3 r/1 0/3',octave:3,vel:.61})),
      {bar:4,notes:'-2/2 0/1 2/1 4/2 2/2 -1/5',octave:3,vel:.59},
      {bar:24,notes:'0/1 3/1 5/3 3/1 0/2 -1/6',octave:3,vel:.59},
    ]}]},
    pulse:{instrument:'timpani',levels:[0,.69,.74,.77],ring:1.12,highpass:55,reverb:.36,parts:[
      ...[[0,12],[20,46]].map(([from,to])=>({kind:'drums',from,to,vel:.83,fillEvery:4,patterns:[
        {timpani:'X...........x.x.'},{timpani:'X.......x.......'}],fill:{timpani:'X...x...X.x.o.x.'}})),
      {kind:'line',phrases:[{bar:18,notes:'0/1 r/3 0/1',octave:3,vel:.58}]},
    ]},
    cymbals:{instrument:'cymbal',levels:[0,.68,.8,.86],highpass:1900,reverb:.63,parts:[
      ...[0,8,12,20,28,32,40].map(from=>({kind:'drums',from,to:from+1,vel:.7,patterns:[{cymbal:'X...'}]})),
      ...[7,11,19,27,31,39,47].map(from=>({kind:'drums',from,to:from+1,vel:.57,patterns:[{cymbalSwell:'x'}]})),
    ]},
  },
};

// Attack. A low E pedal, a three-note upstroke in the violins and a curt, displaced brass
// answer. The accents race across the bar in groups of 3, 3 and 2. The horn takes the same
// leap in half time over the central C Lydian chorale before the strings take it back.
export const attack={
  id:'battle.attack',tempo:140,meter:4,key:'E',mode:'harmonicMinor',loop:true,loopBars:48,phraseBars:4,arch:.43,gainDb:-3.5,
  resumeBars:[8,16,24,32,40], // Violin attacks, including the central chorale.
  harmony:[
    {name:'launch',bars:16,dyn:.96,chords:'0:2 4:2 5:1 3:1 4:2 0:2 3:2 5:2 4:2'},
    {name:'clear',bars:16,dyn:.96,key:'C',mode:'lydian',chords:'0:2 1:2 5:2 4:2 2:2 1:2 0:2 4:2'},
    {name:'pursuit',bars:16,dyn:.96,chords:'0:2 5:2 3:1 1:1 4:2 0:2 3:2 5:1 3:1 4s4:1 4:1'},
  ],
  stems:{
    // E, F-sharp, C: the upward tritone is cut off by the brass. The next statement
    // overshoots by a step and spends two full bars falling back.
    signal:{instrument:'strings',levels:[0,.85,.89,.92],pan:.22,reverb:.42,parts:[{kind:'line',phrases:[
      {bar:0,notes:'0/.5 1/.5 5/1.5 4/.5 2/1 r/1 4/.5 5/.5 7/2',octave:4,vel:.72},
      {bar:2,notes:'1/.5 2/.5 6/1.5 4/.5 1/1 r/2 4/.5 5/.5 6/1',octave:4,vel:.69},
      {bar:4,notes:'7/2 5/1 2/1 3/1.5 5/.5 7/2 8/2 6/1 4/1 1/3',octave:4,vel:.68},
      {bar:8,notes:'0/.5 1/.5 5/1.5 4/.5 2/1 4/.5 5/.5 9/3',octave:4,vel:.7},
      {bar:10,notes:'10/2 9/1 7/1 5/3 3/1 2/1 5/1 7/2 9/3',octave:4,vel:.63},
      {bar:14,beat:1,notes:'8/2 6/.5 4/.5 1/2',octave:4,vel:.59},
      {bar:16,notes:'7/3 9/1 11/3 10/1 8/3 10/1 12/3',octave:4,vel:.61},
      {bar:20,notes:'9/2 7/2 5/3 4/1 6/2 8/2 11/3',octave:4,vel:.64},
      // The exchange breaks off mid-phrase. Leave one distant note over the channel,
      // then bring the whole orchestra back on the Alliance entrance.
      {bar:24,motif:'captain',transform:{transpose:2,augment:2,fragment:[0,5]},octave:5,vel:.6},
      {bar:26,notes:'8/7.25',octave:4,vel:.35},
      {bar:28,notes:'7/4 9/2 11/2 13/1 11/2 8/1 6/2 4/1',octave:4,vel:.61},
      {bar:32,notes:'7/.5 8/.5 12/1.5 11/.5 9/1 7/2 4/1 2/1',octave:4,vel:.68},
      {bar:34,notes:'2/.5 3/.5 7/1.5 5/.5 2/1 r/1 4/.5 5/.5 7/2',octave:4,vel:.68},
      {bar:36,notes:'10/1 7/1.5 5/.5 3/1 1/1 3/1 5/1 8/1 6/4 4/3',octave:4,vel:.63},
      {bar:40,motif:'captain',transform:{fragment:[0,4],augment:.5},octave:5,vel:.65},
      {bar:41,motif:'captain',transform:{fragment:[0,4],augment:.5,transpose:2},octave:5,vel:.64},
      {bar:42,notes:'10/1 9/1 7/2 5/1.5 7/.5 10/2 9/3 7/1 5/2 3/2',octave:4,vel:.62},
      {bar:46,notes:'8/1 7/3 6/2 4/1',octave:4,vel:.6},
    ]}]},
    horns:{instrument:'horn',levels:[0,.85,.91,.96],pan:-.15,reverb:.41,parts:[{kind:'line',phrases:[
      {bar:0,beat:2.5,notes:'0/.5 0/1 4/2 2/1.5',octave:3,vel:.74},
      {bar:2,beat:2.5,notes:'-3/.5 -3/1 1/2 -1/1.5',octave:3,vel:.72},
      {bar:4,beat:2,notes:'-2/2 0/1 3/2 5/1 4/3 1/2 -1/2',octave:3,vel:.68},
      {bar:8,notes:'0/2 2/2 4/3 5/1 3/2 0/2 -2/3',octave:3,vel:.68},
      {bar:12,notes:'5/2 2/1 0/1 -2/3 0/1 1/3 -1/3',octave:3,vel:.64},
      {bar:16,notes:'0/2 1/2 5/6 4/2 3/3',octave:3,vel:.72},
      {bar:20,notes:'5/3 4/1 2/4 1/2 4/2 6/3',octave:3,vel:.68},
      {bar:24,notes:'2/2 3/2 7/3.75',octave:3,vel:.7},
      {bar:28,motif:'alliance',octave:3,vel:.65},
      {bar:32,beat:2.5,notes:'0/.5 0/1 4/2 2/1.5',octave:3,vel:.73},
      {bar:34,beat:2.5,notes:'-2/.5 -2/1 2/2 0/1.5',octave:3,vel:.7},
      {bar:36,notes:'3/2 5/1 3/1 1/3 0/1 -1/3 1/1 4/3',octave:3,vel:.71},
      {bar:40,notes:'0/4 4/3 5/1 3/3 0/1 -2/3',octave:3,vel:.69},
      {bar:44,notes:'5/1 2/3 0/1 3/3 4/2 1/2 -1/3',octave:3,vel:.68},
    ]}]},
    drive:{instrument:'lowStrings',levels:[0,1.04,1,1],pan:-.23,reverb:.21,ring:.34,parts:[
      ...[[0,16],[32,48]].map(([from,to])=>({kind:'arp',from,to,range:[36,53],step:.25,cycle:1,gate:.84,accent:[0,3,6,8,11,14],vel:.79,
        patterns:[[0,0,0,2,0,0,1,0,0,0,0,2,0,0,1,0],[0,0,0,2,0,0,2,1,0,0,0,3,2,null,1,null],
          [0,0,null,1,0,0,2,0,0,0,0,2,0,1,2,0],[0,0,0,1,0,0,2,0,null,null,0,1,2,1,0,null]]})),
      ...[[16,26],[28,32]].map(([from,to])=>({kind:'arp',from,to,range:[36,55],step:.5,cycle:1,gate:.75,accent:[0,3,6],vel:.66,
        patterns:[[0,0,null,2,0,0,1,0],[0,1,0,2,0,null,3,null]]})),
    ]},
    roots:{instrument:'lowStrings',levels:[0,.82,.85,.85],highpass:42,reverb:.23,parts:[
      ...[[0,26],[28,48]].map(([from,to])=>({kind:'bass',from,to,range:[28,40],rhythm:[0,1.5,3],len:[1.4,1.4,.85],vel:.59,accents:[1,.7,.92]})),
    ]},
    brass:{instrument:'brass',levels:[0,0,.77,.84],reverb:.32,pan:.08,ring:.4,parts:[
      ...[[0,26],[28,48]].map(([from,to])=>({kind:'stabs',from,to,range:[43,64],voices:3,gate:1.7,vel:.7,
        patterns:['X.........x.X...','......X.....x...','X.....x...X.....','............x.X.']})),
    ]},
    flight:{instrument:'strings',levels:[0,0,.52,.66],pan:-.29,reverb:.5,parts:[
      ...[[8,26],[28,32],[40,48]].map(([from,to])=>({kind:'pad',from,to,range:[52,75],voices:4,vel:.44,continue:from>8})),
    ]},
    ricochet:{instrument:'strings',levels:[0,0,0,.76],pan:.4,reverb:.25,ring:.33,parts:[
      ...[[0,26],[28,48]].map(([from,to])=>({kind:'arp',from,to,range:[57,76],step:.25,cycle:1,gate:.8,vel:.64,accent:[3,6,11,14],
        patterns:[[null,null,null,2,1,0,3,null,null,null,null,2,1,0,4,null],[0,null,null,3,2,1,2,null,1,2,null,3,2,0,4,null]]})),
    ]},
    hits:{instrument:'timpani',levels:[0,.7,.75,.8],ring:.65,highpass:60,reverb:.28,parts:[
      ...[[0,26],[28,48]].map(([from,to])=>({kind:'drums',from,to,vel:.83,fillEvery:4,patterns:[{timpani:'X.....x....x..x.'},{timpani:'X..x..x.X.......'}],fill:{timpani:'X.....x...x.x.xx'}})),
    ]},
    metal:{instrument:'cymbal',levels:[0,.7,.75,.85],highpass:1700,reverb:.58,parts:[
      ...[0,4,8,16,24,28,32,36,40,44].map(from=>({kind:'drums',from,to:from+1,vel:.72,patterns:[{cymbal:'X...'}]})),
      ...[7,15,23,31,39,47].map(from=>({kind:'drums',from,to:from+1,vel:.57,patterns:[{cymbalSwell:'.x'}]})),
    ]},
  },
};

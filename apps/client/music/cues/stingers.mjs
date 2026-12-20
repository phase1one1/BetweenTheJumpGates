// Stingers: one-shots over the bed (loop:false). Victory: the Alliance motif's opening over a Lydian II-I cadence
// (E major to D major) in brass and strings, a timpani roll and a bell. Failed: a falling fourth (the Captain's rise
// turned down) sighing over Bb to G minor in low strings and choir, two soft timpani strokes; it does not resolve home.
export const victory={
  id:'stinger.victory',tempo:84,meter:4,key:'D',mode:'lydian',loop:false,loopBars:2,gainDb:-5.5,
  harmony:[{name:'cadence',bars:2,key:'D',mode:'lydian',chords:'1:1 0:1'}],
  stems:{
    brass:{instrument:'brass',levels:[0,1,1,1],reverb:.4,parts:[{kind:'pad',range:[50,74],voices:4,vel:.7,restrike:1,legato:.98}]},
    strings:{instrument:'strings',levels:[0,.8,.8,.8],reverb:.5,pan:-.2,parts:[{kind:'pad',range:[62,86],voices:3,vel:.5,restrike:1,legato:.98}]},
    melody:{instrument:'horn',levels:[0,1,1,1],reverb:.45,parts:[{kind:'line',phrases:[{bar:0,motif:'alliance',transform:{fragment:[0,3],lastBeats:4.9},octave:4,vel:.75}]}]},
    timpani:{instrument:'timpani',levels:[0,.9,.9,.9],reverb:.3,highpass:0,parts:[{kind:'drums',vel:.8,cycle:1,patterns:[{timpani:'X.......x.x.xxxx'},{timpani:'X...............'}]}]},
    bells:{instrument:'bells',levels:[0,.7,.7,.7],reverb:.7,pan:.35,parts:[{kind:'line',phrases:[{bar:1,notes:'7/3.9',octave:5,vel:.45}]}]},
  },
};
export const failed={
  id:'stinger.failed',tempo:60,meter:4,key:'D',mode:'aeolian',loop:false,loopBars:2,gainDb:-4.5,
  harmony:[{name:'sigh',bars:2,key:'D',mode:'aeolian',chords:'5:1 3:1'}],
  stems:{
    low:{instrument:'lowStrings',levels:[0,1,1,1],reverb:.5,highpass:75,parts:[{kind:'pad',range:[43,58],voices:3,vel:.55,restrike:1,legato:.97}]},
    choir:{instrument:'choir',levels:[0,.7,.7,.7],reverb:.7,parts:[{kind:'pad',range:[50,67],voices:2,vel:.4,restrike:1,legato:.97}]},
    lead:{instrument:'lead',levels:[0,.9,.9,.9],reverb:.55,pan:.15,parts:[{kind:'line',phrases:[{bar:0,notes:'7/1.5 4/.5 5/1 4/1 3/3.9',octave:4,vel:.55}]}]},
    timpani:{instrument:'timpani',levels:[0,.8,.8,.8],reverb:.4,highpass:0,parts:[{kind:'drums',vel:.65,cycle:1,patterns:[{timpani:'X...............'},{timpani:'o...............'}]}]},
  },
};

// Babylon 5. A wide G–D call folds back to A–C. At the berth a solo horn
// settles to G over a cello pedal. On launch the same signal passes up an
// octave to the violins, pushing past C into the open fifth of the flight bed.
const signal='0/.75 4/1.25 1/.5 3/.5';
const voice=(instrument,level,pan,phrases)=>({
  instrument,levels:[0,level,level,level],pan,reverb:.46,
  parts:[{kind:'line',phrases}],
});
// At the year's turn the berth call opens out. The solo horn passes its last
// two notes to the upper strings, which take the long way home to the octave.
export const chapter={
  id:'stinger.chapter',tempo:96,meter:3,key:'G',mode:'ionian',loop:false,loopBars:3,gainDb:-2,
  harmony:[{name:'return',bars:3,chords:'3:1 4:1 0:1'}],
  stems:{
    call:voice('horn',1,-.08,[{bar:0,octave:3,notes:signal+' 2/1 4/2 0/2.8',vel:.74}]),
    answer:voice('strings',.89,.18,[{bar:0,beat:2,octave:4,notes:'1/.5 3/.5 4/.75 5/.75 4/1 6/.5 4+7/2.8',vel:.61}]),
    pedal:voice('lowStrings',.9,-.21,[{bar:0,octave:2,notes:'3/2.95 4/2.9 0+4/2.9',vel:.63}]),
    lift:voice('harp',.91,.27,[{bar:0,octave:3,notes:'3/.25 7/.25 9/1.4 r/1.1 4/.25 8/.25 11/1.45 r/1.05 7/.25 11/.25 16/2.25',vel:.64}]),
    chime:voice('bells',.55,.14,[{bar:2,octave:5,notes:'0/2.65',vel:.49}]),
  },
};
export const berth={
  id:'stinger.berth',stationSignature:true,tempo:88,meter:3,key:'G',mode:'mixolydian',loop:false,loopBars:2,gainDb:-1,
  harmony:[{name:'home',bars:2,chords:'3:1 0:1'}],
  stems:{
    call:voice('horn',1,0,[{bar:0,octave:3,notes:signal+' 2/.75 0/2.1',vel:.71}]),
    foundation:voice('lowStrings',.85,-.16,[{bar:0,octave:2,notes:'0/3 0+4/2.8',vel:.58}]),
    answer:voice('strings',.85,.21,[{bar:0,beat:1,octave:4,notes:'0/2 -3+2/2.65',vel:.52}]),
    ripple:voice('harp',.95,-.29,[{bar:0,octave:3,notes:'3/.25 7/.5 11/1.25 r/1 9/.25 7/.5 4/1.9',vel:.66}]),
    light:voice('bells',.52,.27,[{bar:1,octave:5,notes:'0/2.6',vel:.43}]),
  },
};
export const launch={
  id:'stinger.launch',stationSignature:true,tempo:108,meter:3,key:'G',mode:'mixolydian',loop:false,loopBars:2,gainDb:-1.5,
  harmony:[{name:'outbound',bars:2,chords:'0:1 4s2:1'}],
  stems:{
    call:voice('strings',1,.08,[{bar:0,octave:4,notes:signal+' 5/.75 4/2.15',vel:.72}]),
    echo:voice('horn',.96,-.15,[{bar:0,beat:.75,octave:3,notes:'0/1.25 1/.5 3/.5 4/2.85',vel:.66}]),
    drive:voice('lowStrings',.93,-.24,[{bar:0,octave:2,notes:'0/.4 r/.35 4/.4 r/.1 7/.4 r/.35 5/.5 3/.5 4/2.85',vel:.7}]),
    lift:voice('harp',.97,.32,[{bar:0,octave:3,notes:'0/.25 4/.25 7/.25 9/.25 11/1 8/.5 10/.5 12/.25 15/.25 18/2.25',vel:.68}]),
    glint:voice('bells',.56,.23,[{bar:1,beat:.5,octave:5,notes:'4/2.3',vel:.54}]),
  },
};

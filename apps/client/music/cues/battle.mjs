// Battle: driving and contrapuntal. D minor at 132 BPM, 48 bars (about 87 s) per loop: Aeolian drive, a darker
// Phrygian middle, then harmonic minor climbing to the dominant that pulls back to the top.
// A low alarm under divided violins. Two bars later a suspended cymbal, glockenspiel and trombones
// strike together. The low strings drive the next four bars, then leave a two-bar clearing for comms.
// The horn call opens out into a long violin line, contracts in the Phrygian middle and climbs again.
export default {
  id:'battle',tempo:132,meter:4,key:'D',mode:'aeolian',loop:true,loopBars:48,phraseBars:4,gainDb:-3.5,arch:.42,
  resumeBars:[8,16,24,32,40], // Each opens a new horn call.
  harmony:[
    {name:'drive',bars:16,dyn:.9,key:'D',mode:'aeolian',chords:'0:4 5:2 6:2 0:2 3:2 5:2 6:2'},
    {name:'dark',bars:16,dyn:.97,key:'D',mode:'phrygian',chords:'0:2 1:2 0:2 6:2 5:2 1:2 0:4'},
    {name:'climb',bars:16,dyn:1.08,key:'D',mode:'harmonicMinor',chords:'0:2 5:2 3:2 4:2 5:2 3:2 4s4:2 4:2'},
  ],
  stems:{
    // Two suspended voices close to a semitone, then open abruptly into fifths.
    suspension:{instrument:'strings',levels:[0,.77,.8,.84],pan:.18,reverb:.72,parts:[{kind:'line',phrases:[
      {bar:0,notes:'4/4 5/2 6/1 7/.75',octave:5,vel:.47},
      {bar:0,beat:1,notes:'1/2 2/1 4/2 5/1 6/.75',octave:5,vel:.44},
      {bar:2,notes:'0+4/1.75',octave:5,vel:.59},
      {bar:6,notes:'3/3 4/4',octave:5,vel:.34},
    ]}]},
    metal:{instrument:'bells',levels:[0,.81,.87,.92],pan:-.24,reverb:.68,ring:1.9,parts:[{kind:'line',phrases:[
      {bar:0,notes:'4/1',octave:5,vel:.58},
      {bar:2,notes:'0+4/1',octave:6,vel:.71},
      {bar:5,beat:3,notes:'2/.5 4/.5',octave:5,vel:.55},
      {bar:8,notes:'4/1',octave:6,vel:.72},
    ]}]},
    percLow:{instrument:'timpani',levels:[0,.67,.68,.68],ring:.85,reverb:.26,highpass:58,parts:[
      {kind:'drums',to:4,vel:.9,patterns:[{timpani:'X...............'},{timpani:'............o.x.'},{timpani:'X.....X.........'},{timpani:'........X...x...'}]},
      {kind:'drums',from:8,fillEvery:8,vel:.84,
      patterns:[{timpani:'X..x......X.....'},{timpani:'......x.....x.o.'},{timpani:'X...............'},{timpani:'..............x.'}],
      fill:{timpani:'X.......o.o.x.xx'}}]},
    percMid:{instrument:'tick',levels:[0,0,.7,.8],reverb:.15,pan:.3,parts:[{kind:'drums',from:12,fillEvery:4,vel:.6,
      patterns:[{tick:'..x...x..o..x...'},{tick:'..x..o..x..o..x.'}],fill:{tick:'..x...x.....oxox'}}]},
    percHigh:{instrument:'timpani',levels:[0,0,0,.4],ring:.52,reverb:.3,highpass:100,parts:[{kind:'drums',from:8,vel:.78,
      patterns:[{timpani:'......x.....x...'},{timpani:'X...o...X.......'}]}]},
    // Repeated notes low on the C string. The rests let the brass answer without doubling its rhythm.
    ostinato:{instrument:'lowStrings',levels:[0,1.1,1.08,1],reverb:.2,pan:-.24,ring:.36,parts:[
      {kind:'arp',from:2,to:6,range:[36,50],step:.25,cycle:1,gate:.85,vel:.88,accent:[0,4,7,10,12],
        patterns:[[0,0,0,null,0,0,0,2,0,0,0,null,0,0,1,0],[0,0,0,0,0,null,null,2,0,0,0,0,0,null,null,null]]},
      {kind:'arp',from:8,to:16,range:[36,50],step:.25,cycle:1,gate:.84,vel:.75,accent:[0,4,8,11,14],
        patterns:[[0,0,0,null,0,0,2,0,0,0,0,1,0,null,2,1],[0,0,1,0,0,null,2,1,0,0,0,2,1,0,null,null]]},
      {kind:'arp',from:16,range:[40,60],step:.25,cycle:1,gate:.84,vel:.72,accent:[0,3,6,10,12],
      patterns:[[0,0,null,2,1,0,3,null,0,1,2,null,0,0,1,2],[0,null,0,2,1,null,3,1,2,0,2,null,null,null,1,2],
        [0,0,null,3,2,0,2,null,0,1,3,2,1,null,0,1],[0,null,0,2,null,0,3,1,null,null,0,1,2,3,null,null]]}]},
    ostHigh:{instrument:'strings',levels:[0,0,0,.6],reverb:.3,pan:.25,parts:[{kind:'arp',from:16,to:48,range:[62,79],step:.25,cycle:2,gate:.8,vel:.5,accent:[0,8],
      patterns:[[0,1,2,1],[0,2,1,3]]}]},
    bass:{instrument:'lowStrings',levels:[0,.75,.75,.75],reverb:.15,highpass:50,parts:[
      {kind:'line',phrases:[
        {bar:0,notes:'0+7/2.75 r/1.25 0/2.75',octave:1,vel:.65},
        {bar:2,notes:'0/2.75 0/.75 r/.5 0/3.5 4/.5 5/4 5/2.5',octave:1,vel:.76},
        {bar:6,notes:'6/6',octave:1,vel:.42},
      ]},
      {kind:'bass',from:8,to:16,range:[26,38],rhythm:[0,3],len:[2.7,.8],vel:.65},
      {kind:'bass',from:16,range:[36,50],rhythm:[0,1.5,3],len:[1.3,1.3,.9],fifths:[2],vel:.55}]},
    // Cymbals: a crash on each section downbeat, softer ones at the half, swells into each section and (at 3) rolls.
    cymbals:{instrument:'cymbal',levels:[0,.55,.8,1],reverb:.5,highpass:2000,pan:-.15,parts:[
      {kind:'drums',from:1,to:2,patterns:[{cymbalSwell:'x'}],vel:.78},
      {kind:'drums',from:2,to:3,patterns:[{cymbal:'X...............'}],vel:.91},
      ...[8,16,32].map(bar=>({kind:'drums',from:bar,to:bar+1,patterns:[{cymbal:'X...............'}],vel:.75})),
      ...[24,40].map(bar=>({kind:'drums',from:bar,to:bar+1,patterns:[{cymbal:'x...............'}],vel:.55})),
      ...[15,31,47].map(bar=>({kind:'drums',from:bar,to:bar+1,patterns:[{cymbalSwell:'.x'}],vel:.7})),
    ]},
    roll:{instrument:'cymbal',levels:[0,0,0,.55],reverb:.4,highpass:2000,pan:.2,parts:[
      ...[14,30,46].map(bar=>({kind:'drums',from:bar,to:bar+1,patterns:[{cymbal:'........oooooooo'}],vel:.4})),
    ]},
    pad:{instrument:'pad',levels:[0,.5,.43,.38],reverb:.45,parts:[{kind:'pad',from:6,range:[50,69],voices:3,vel:.42}]},
    brass:{instrument:'brass',levels:[0,0,.76,.88],reverb:.35,pan:.14,ring:.48,parts:[
      {kind:'line',phrases:[
        {bar:2,notes:'0+4+7/1.5 r/2.5 0+4/.75 r/.25 0+4/2',octave:2,vel:.79},
        {bar:4,beat:1,notes:'2+5/1 r/1 2+5/2.5',octave:2,vel:.72},
        {bar:8,notes:'0+4/3 r/1 4+7/2.75',octave:2,vel:.69},
        {bar:10,notes:'3+7/3 3+5/1 3+7/2',octave:2,vel:.66},
      ]},
      {kind:'stabs',from:12,range:[46,65],voices:3,gate:1.8,vel:.67,
      patterns:['X.....x.........','..........X...x.','X...............','......X.....x.x.']}]},
    lead:{instrument:'horn',levels:[0,.9,.99,1.08],reverb:.42,pan:-.13,parts:[{kind:'line',phrases:[
      {bar:2,notes:'4/1.5 r/1.5 0/.75 7/2.25 5/.5 4/.5 2/1',octave:3,vel:.8},
      {bar:4,beat:1,notes:'-2/.75 5/2.25 4/1 2/2',octave:3,vel:.77},
      {bar:8,notes:'0/1.5 7/4.5 5/1 4/1 3/3 5/1 7/3',octave:3,vel:.77},
      {bar:12,notes:'5/1.5 7/3.5 5/1 4/2 3/2 1/1 3/1 6/3',octave:3,vel:.73},
      {bar:16,notes:'0/.75 5/2.25 4/.5 2/.5 1/2 0/2',octave:3,vel:.8},
      {bar:18,notes:'1/2 5/1 4/1 3/2.5 1/.5 0/1',octave:3,vel:.7},
      {bar:20,notes:'4/1.5 5/.5 4/1 3/1 2/3 1/1 2/4',octave:4,vel:.7},
      {bar:24,motif:'captain',transform:{augment:2},octave:4,vel:.75},
      {bar:32,notes:'0/.75 7/2.25 6/.5 4/.5 2/3 4/1',octave:3,vel:.82},
      {bar:34,notes:'5/1 7/1.5 6/.5 5/1 4/1 2/1 0/2',octave:3,vel:.72},
      {bar:36,notes:'0/1 1/1 2/1 3/1 4/2 5/1 6/5',octave:4,vel:.75},
      {bar:40,motif:'captain',transform:{lastBeats:2},octave:4,vel:.75},
      {bar:42,motif:'captain',transform:{transpose:4,fragment:[0,4]},octave:4,vel:.75},
      {bar:44,notes:'7/8 6/4 4/4',octave:4,vel:.75},
    ]}]},
    counter:{instrument:'lead',levels:[0,.67,.78,.85],reverb:.48,pan:.32,parts:[{kind:'line',phrases:[
      {bar:4,beat:2,notes:'2/2 4/1 5/2.5',octave:4,vel:.55},
      {bar:8,notes:'4/1.5 9/4.5 8/1 7/1 5/2 7/1 8/1 10/3.5',octave:4,vel:.66},
      {bar:12,motif:'captain',transform:{invert:true},octave:5,vel:.6},
      {bar:17,beat:2,notes:'7/2 8/1 7/1 5/4 4/4',octave:4,vel:.6},
      {bar:25,notes:'11/4 10/2 9/2 8/4 7/4',octave:4,vel:.62},
      {bar:33,beat:2,notes:'7/2 8/2 9/4 10/2 9/2',octave:4,vel:.62},
      {bar:37,notes:'11/4 10/2 9/2 8/4 7/4',octave:4,vel:.62},
      {bar:41,beat:2,motif:'captain',transform:{invert:true},octave:5,vel:.62},
      {bar:45,notes:'4/4 7/4 6/8',octave:4,vel:.6},
    ]}]},
  },
};

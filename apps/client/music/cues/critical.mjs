// Critical mission (story set pieces the mission tags 'critical': the fleet battle, the grid countdown, the finale).
// Round 2 (owner: "a sense of urgency and importance"): C minor at 128 BPM, 48 bars (1 min 30 s), built to drive
// forward and to carry weight. Round 3 (owner: the synth sounds amateur): every part is written for an instrument the
// VSCO recordings cover, in the notes they cover, so with the kit loaded nothing synthesised is heard; the synth
// voices remain only as the fallback before the kit has loaded. Three sections, each pushing into the next:
//   drive (C Aeolian): a relentless sixteenth-note cello spiccato ostinato with off-beat accents, timpani on the
//     strong beats. The Captain motif's rising fourth is hurled upward in two-bar sequences by the horns, doubled by
//     the violins two octaves up; the harmony moves every two bars, then every bar into the cadence.
//   rise (C harmonic minor): the harmony climbs a step a bar (i, ii dim, III+, iv, V) and tightens onto the dominant;
//     trombone and horn staccato on the off-beats, the Captain diminished and sequenced higher, the Shadow cell low
//     against it; timpani roll and sustained strings swell in for the last four bars.
//   turn (Eb Lydian): the moment that decides everything. The Alliance motif broad in horns, trombones an octave
//     below, violins an octave above, full sustained strings re-voiced bar by bar, the drive still running underneath;
//     sequenced a step up, augmented into the climax, and closed on Bb so the loop drops back into the drive (VII-i).
// Intensity 1: the cello ostinato, cello and bass anchors, timpani, horns with violins above.
// 2 (a threat): violin spiccato sixteenths, brass staccato on the off-beats, trombones double the statement, cello
// and bass off-beats, cymbals. 3: the sustained strings at full weight, the solo-violin counter-line.
// 'critical.countdown' (the node's clock is running) is the same music at 140 BPM with a clock and a heartbeat out in
// front, all recorded: at 1 violin spiccato ticks the tonic high in eighths; at 2 in sixteenths, with the heartbeat
// on low timpani twice a bar; at 3 the heartbeat beats on every beat, a harp ticks the off-beats and the low strings
// drive in eighths. The director moves it to 2 at 90 s left and to 3 for the last 30 s.
// The kit has no taiko, frame drum, woodblock, snare or choir; those roles are played by timpani, low-string
// spiccato, violin spiccato and harp, and sustained strings.
// The brass statement (horns at octave 3; other stems shift it by octaves).
const statementPhrases=[
  {bar:2,motif:'captain',transform:{fragment:[0,4]},vel:.66},
  {bar:4,motif:'captain',transform:{fragment:[0,4],transpose:1},vel:.68},
  {bar:6,motif:'captain',transform:{fragment:[0,4],transpose:2},vel:.7},
  {bar:8,motif:'captain',transform:{fragment:[0,3],transpose:3},vel:.72},
  {bar:9,motif:'captain',transform:{fragment:[0,3],transpose:4},vel:.74},
  {bar:10,notes:'5/1 6/1 7/2 6/1 5/1 4/2',vel:.74},
  {bar:12,notes:'4/1 5/1 6/1 7/1 7/3 6/.5 5/.5 4/8',vel:.76},
  {bar:16,motif:'captain',transform:{augment:.5,lastBeats:1.5},vel:.7},
  {bar:18,motif:'captain',transform:{augment:.5,transpose:1,lastBeats:1.5},vel:.72},
  {bar:20,motif:'captain',transform:{augment:.5,transpose:2,lastBeats:1.5},vel:.74},
  {bar:22,motif:'captain',transform:{augment:.5,transpose:3,lastBeats:1.5},vel:.76},
  {bar:24,notes:'4/2 5/2 6/2 7/2',vel:.76},
  {bar:26,notes:'6/1 7/1 8/2 7/1 6/1 4/2',vel:.78},
  {bar:28,notes:'4/4 5/4 6/4 4/4',vel:.8},
  {bar:32,motif:'alliance',vel:.85},
  {bar:35,notes:'3/2 2/2',vel:.8},
  {bar:36,motif:'alliance',transform:{transpose:1,fragment:[0,6]},vel:.85},
  {bar:38,notes:'5/2 6/2 7/4',vel:.85},
  {bar:40,motif:'alliance',transform:{fragment:[0,4],augment:2},vel:.9},
  {bar:43,notes:'6/2 7/2',vel:.9},
  {bar:44,notes:'7/2 6/1 5/1 4/4 4/8',vel:.88},
];
const statement=(octave,velShift=0)=>statementPhrases.map(p=>({...p,octave,vel:Math.round((p.vel+velShift)*100)/100}));
// A repeated pedal note on the section's tonic, one phrase per bar (the clock figures).
const pedal=(notes,octave,vel)=>Array.from({length:48},(_,bar)=>({bar,notes,octave,vel}));
const stems={
  // The drive: sixteenths, accents off the beat (3+3+2 groupings), climbing patterns in the rise.
  ostinato:{instrument:'lowStrings',ring:0.35,levels:[0,1.3,1.1,1.1],reverb:.18,pan:-.2,highpass:115,parts:[
    {kind:'arp',from:0,to:16,range:[46,62],step:.25,cycle:2,gate:.5,vel:.55,accent:[0,3,6,8,11,14],patterns:[[0,0,1,0,0,2,0,0,1,0,0,2,0,1,2,1],[0,0,1,0,0,2,0,0,3,0,0,2,0,1,2,3]]},
    {kind:'arp',from:16,to:32,range:[46,62],step:.25,cycle:1,gate:.5,vel:.58,accent:[0,3,6,8,11,14],patterns:[[0,1,2,0,1,2,0,1,2,3,2,1,2,3,4,3]]},
    {kind:'arp',from:32,to:48,range:[46,62],step:.25,cycle:2,gate:.5,vel:.55,accent:[0,3,6,8,11,14],patterns:[[0,0,2,0,0,2,0,0,1,0,0,2,0,2,3,2],[0,0,2,0,0,3,0,0,2,0,0,3,1,2,3,4]]},
  ]},
  // Low anchors: contrabass and cello, short and accented, so they push rather than hum.
  anchor:{instrument:'lowStrings',ring:0.5,levels:[0,.45,.42,.42],reverb:.15,highpass:80,parts:[{kind:'bass',range:[36,48],rhythm:[0,1.5,3],len:[.35,.25,.35],accents:[1,.75,.85],vel:.55}]},
  violins:{instrument:'strings',ring:0.3,levels:[0,0,.55,.55],reverb:.25,pan:.25,parts:[{kind:'arp',range:[62,82],step:.25,cycle:2,gate:.5,vel:.45,accent:[0,6,12],
    patterns:[[0,1,2,1,0,1,2,1,0,1,2,1,2,3,2,1],[0,2,1,2,0,2,1,2,1,3,2,3,1,3,2,3]]}]},
  // Brass staccato on the off-beats (short notes play the staccato recordings).
  stabs:{instrument:'brass',ring:0.45,levels:[0,0,.6,.7],reverb:.3,pan:.1,parts:[{kind:'stabs',range:[44,64],voices:4,cycle:2,gate:.45,vel:.6,
    patterns:['..x..x....x..x..','..x..x....x.xx.x']}]},
  // The drive on the strong beats: timpani (the kit has no taiko), kept to the notes its recordings cover.
  drums:{instrument:'timpani',ring:1.4,levels:[0,.6,.65,.7],reverb:.25,highpass:60,parts:[{kind:'drums',cycle:2,fillEvery:4,vel:.75,pitchRange:[43,55],
    patterns:[{timpani:'X.......X.......'},{timpani:'X.......X.....x.'}],fill:{timpani:'X.......X.x.x.xx'}}]},
  // Off-beat drive at 2+: cello and bass spiccato on the chord root (no synth frame drums or ticks).
  offbeats:{instrument:'lowStrings',ring:0.3,levels:[0,0,.45,.5],reverb:.15,highpass:80,parts:[{kind:'bass',range:[40,52],rhythm:[.5,1.5,2.5,3.5],len:[.2,.2,.2,.2],accents:[.8,.7,.8,1],vel:.5}]},
  timpani:{instrument:'timpani',ring:1.6,levels:[0,.45,.5,.55],reverb:.3,highpass:90,parts:[
    {kind:'drums',from:0,to:16,cycle:4,vel:.7,pitchRange:[43,55],patterns:[{timpani:'X...............'},{timpani:'X...............'},{timpani:'X...............'},{timpani:'X.......x.x.x.x.'}]},
    {kind:'drums',from:16,to:32,cycle:1,fillEvery:4,vel:.7,pitchRange:[43,55],patterns:[{timpani:'X.......x.......'}],fill:{timpani:'X...x...xxxxxxxx'}},
    {kind:'drums',from:32,to:48,cycle:4,vel:.75,pitchRange:[43,55],patterns:[{timpani:'X...............'},{timpani:'X.......x.......'},{timpani:'X...............'},{timpani:'X...x...x.x.xxxx'}]},
  ]},
  // The statement: horns high, trombones (brass) an octave below from intensity 2.
  // The statement, all recorded: horns in their strong middle register, trombones an octave below from intensity 2,
  // violins an octave above (the top of the brass sits where the horn recordings stop).
  horns:{instrument:'horn',levels:[0,1.25,1,1.1],reverb:.35,pan:-.1,parts:[{kind:'line',phrases:statement(3)}]},
  violinsTop:{instrument:'strings',levels:[0,.55,.8,.9],reverb:.4,pan:.15,parts:[{kind:'line',phrases:statement(5,-.08)}]},
  trombones:{instrument:'brass',levels:[0,0,.75,.9],reverb:.35,pan:.1,parts:[{kind:'line',phrases:statement(2,-.06).filter(p=>p.bar>=16)}]},
  shadow:{instrument:'lowStrings',levels:[0,.55,.65,.7],reverb:.35,pan:.3,parts:[{kind:'line',phrases:[
    {bar:17,motif:'shadow',octave:3,vel:.5},{bar:21,beat:2,motif:'shadow',transform:{transpose:1},octave:3,vel:.52},
  ]}]},
  // The climaxes: sustained violins and violas re-voiced every bar (the kit has no choir; no synth choir is used).
  climax:{instrument:'strings',levels:[0,.45,.65,.85],reverb:.45,parts:[{kind:'pad',from:28,to:48,range:[55,79],voices:4,vel:.5,restrike:1,legato:.98}]},
  counter:{instrument:'lead',levels:[0,0,0,.75],reverb:.35,pan:.35,parts:[{kind:'line',phrases:[
    {bar:33,notes:'9/1 8/1 7/1 6/1 7/2 8/2',octave:4,vel:.58},
    {bar:37,notes:'10/1 9/1 8/1 7/1 8/4',octave:4,vel:.58},
    {bar:41,notes:'11/2 10/1 9/1 8/2 9/2',octave:4,vel:.6},
    {bar:45,notes:'9/2 10/2 11/4',octave:4,vel:.6},
  ]}]},
  cymbals:{instrument:'cymbal',levels:[0,.35,.45,.42],reverb:.45,highpass:2000,pan:-.15,parts:[
    ...[0,16,32,40].map(bar=>({kind:'drums',from:bar,to:bar+1,patterns:[{cymbal:'X...............'}],vel:.7})),
    ...[8,24,36,44].map(bar=>({kind:'drums',from:bar,to:bar+1,patterns:[{cymbal:'x...............'}],vel:.5})),
    ...[15,31,39,47].map(bar=>({kind:'drums',from:bar,to:bar+1,patterns:[{cymbalSwell:'.x'}],vel:.65})),
  ]},
};
const harmony=[
  {name:'drive',bars:16,dyn:.92,key:'C',mode:'aeolian',chords:'0:2 5:2 6:2 0:2 0:1 5:1 3:1 6:1 5:1 3:1 4s4:1 4:1'},
  {name:'rise',bars:16,dyn:1,key:'C',mode:'harmonicMinor',chords:'0:1 1:1 2:1 3:1 4:2 47:2 5:1 6:1 47:1 4:1 0:1 3:1 47:2'},
  {name:'turn',bars:16,dyn:1.14,key:'Eb',mode:'lydian',chords:'0:2 1:2 4:2 0:2 5:1 1:1 4:1 0:1 5:1 1:1 4s4:1 4:1'},
];
// At a gate opening enter on the horns, high strings and timpani together, past the two-bar pickup.
export default {id:'critical',tempo:128,meter:4,key:'C',mode:'aeolian',loop:true,loopBars:48,phraseBars:4,gainDb:-2.5,arch:.62,harmony,stems,
  arrival:{bar:2,boostDb:3}};

export const countdown={
  id:'critical.countdown',tempo:140,meter:4,key:'C',mode:'aeolian',loop:true,loopBars:48,phraseBars:4,gainDb:-3.5,arch:.62,harmony,
  stems:{
    ...stems,
    // The clock, out in front, all recorded: violin spiccato repeating the tonic high, on the beats at 1 and in
    // eighths at 2; at 3 a harp ticks the sixteenths between them, so the clock seems to double.
    clock:{instrument:'strings',ring:0.3,levels:[0,.9,0,0],reverb:.15,pan:.35,parts:[{kind:'line',phrases:pedal('0/.25 r/.75 0/.25 r/.75 0/.25 r/.75 0/.25 r/.75',6,.65)}]},
    clockFast:{instrument:'strings',ring:0.25,levels:[0,0,.85,.85],reverb:.15,pan:.35,parts:[{kind:'line',phrases:pedal(Array(8).fill('0/.25 r/.25').join(' '),6,.6)}]},
    clockRace:{instrument:'harp',ring:0.35,levels:[0,0,0,.75],reverb:.15,pan:-.35,parts:[{kind:'line',phrases:pedal(Array(8).fill('r/.25 4/.25').join(' '),5,.55)}]},
    // Thinner on top so the recordings stay inside the voice cap: violins in eighths, the off-beats handed to drive8 at 3.
    violins:{...stems.violins,parts:stems.violins.parts.map(p=>({...p,step:.5,patterns:[[0,1,2,1,0,2,1,3]]}))},
    offbeats:{...stems.offbeats,levels:[0,0,.45,0]},
    climax:{...stems.climax,parts:stems.climax.parts.map(p=>({...p,voices:3}))},
    // The heartbeat on low timpani: twice a bar at 2, every beat at 3.
    heart:{instrument:'timpani',ring:1.1,levels:[0,0,.65,0],reverb:.15,highpass:60,parts:[{kind:'drums',cycle:1,vel:.75,pitchRange:[43,54],patterns:[{timpani:'X.o.....X.o.....'}]}]},
    heartFast:{instrument:'timpani',ring:0.6,levels:[0,0,0,.75],reverb:.15,highpass:60,parts:[{kind:'drums',cycle:1,vel:.75,pitchRange:[43,54],patterns:[{timpani:'X.o.X.o.X.o.X.o.'}]}]},
    // At 3 the low strings drive in eighths on the root.
    drive8:{instrument:'lowStrings',ring:0.2,levels:[0,0,0,.45],reverb:.15,highpass:80,parts:[{kind:'bass',range:[36,48],rhythm:[0,.5,1,1.5,2,2.5,3,3.5],len:Array(8).fill(.18),vel:.5}]},
  },
};

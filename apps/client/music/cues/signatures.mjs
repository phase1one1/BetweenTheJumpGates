// Original calls for the existing recorded orchestra. One-shot lines are in scale
// degrees. The opening G–D–A of the berth signal recurs at the year's close.
const line=(instrument,octave,notes,vel,pan=0)=>({
  instrument,levels:[0,1,1,1],pan,reverb:.42,
  parts:[{kind:'line',phrases:[{bar:0,octave,notes,vel}]}],
});
const call=(name,tempo,meter,key,mode,chords,stems,gainDb=-2)=>({
  id:'stinger.'+name,tempo,meter,key,mode,loop:false,loopBars:chords.length,gainDb,
  encounter:['loss','ancient','reveal','rupture'].includes(name),
  harmony:[{name,bars:chords.length,chords:chords.map(n=>n+':1').join(' ')}],
  stems,
});

// Between jumpgates. A cello pulse broadens into a signal in thirds, then
// the upper strings carry it high enough to leave the last D unanswered.
export const title=call('title',104,4,'G','mixolydian',[0,6,3,0],{
  horizon:line('lowStrings',2,'0/.75 4/.25 7/1.5 4/.5 0/.95 -1/1.5 3/.5 6/1.95 3/2 0/1 4/.95 0+4/3.8',.62,-.19),
  call:line('horn',3,'r/.5 0/.75 4/1.25 1/.5 3/.5 2/.5 1/2 0/.5 -1/1.4 3/1.5 4/.5 5/1.5 3/.5 4/3.8',.75),
  arc:line('strings',4,'r/4 3/2 2/1 1/.95 0/.75 4/1.25 1/.5 3/.5 5/1 7+9/1.5 8/.5 7+11/1.8',.6,.18),
  glint:line('harp',3,'0/.25 4/.25 7/.25 11/2.9 r/.35 -1/.25 3/.25 6/.25 10/3 r/.25 3/.25 7/.25 10/2.25 r/1.25 7/.25 11/.25 16/2.95',.62,.32),
});

// Unfamiliar light. The glockenspiel's flattened second hangs over a low D.
export const ancient=call('ancient',72,3,'D','phrygian',[0,1],{
  abyss:line('lowStrings',3,'0/5.8',.61,-.22),
  veil:line('strings',4,'r/.25 4/2.25 5/3.3',.5,.16),
  ripple:line('harp',3,'0/.5 4/.25 8/.25 11/1.8 r/.2 8/.25 11/.25 15/2.3',.66,-.31),
  glint:line('bells',5,'r/1 1/1.5 4/2.9',.56,.32),
});
export const reveal=call('reveal',108,4,'D','lydian',[0,1],{
  floor:line('brass',3,'0/1.95 -1/.5 0/1.45 1+5/3.8',.68,-.14),
  arc:line('strings',4,'0/.5 2/.5 3/1.5 4/.5 6/.95 5+8/3.75',.67,.12),
  mirror:line('harp',4,'r/1 0/.25 2/.25 3/.25 7/2.15 r/.1 5/.25 8/.25 10/2.8',.72,.32),
  bell:line('bells',5,'r/4 3/3.2',.51,-.24),
});
// The open fifth folds inward. Leave the last half beat to the battle.
export const loss=call('loss',72,3,'D','aeolian',[5,3],{
  voice:line('horn',3,'4/1.5 3/.5 2/1 0/2.55',.66),
  answer:line('strings',4,'r/.5 2/1.5 1/.95 -2+0/2.55',.55,.2),
  pedal:line('lowStrings',2,'5/2.95 3/2.6',.62,-.17),
});
export const rupture=call('rupture',112,3,'D','dorian',[0],{
  stroke:line('timpani',3,'0/.5 0/.25 -3/1.95',.8),
  break:line('brass',3,'0+4/.46 r/.29 -3+0/1.85',.74,-.12),
  shards:line('strings',4,'r/.25 7/.25 4/.25 1/.25 0/1.5',.58,.22),
});

// Earth liberated, then the Alliance coda. Endgame holds the returning horn
// over a walking bass. The final year answers the horn in a higher register.
export const homecoming=call('homecoming',96,3,'G','ionian',[3,4,0],{
  call:line('horn',3,'0/.75 4/1.25 1/.5 3/.5 4/1.5 6/.5 5/.95 4/2.8',.72),
  shine:line('strings',4,'0+2/1.95 3/1 1+4/2.9 2+7/2.85',.59,.19),
  ground:line('lowStrings',2,'3/1 2/1 0/1 4/1.5 5/.5 6/.95 0+7/2.8',.64,-.24),
  cast:line('harp',3,'3/.25 7/.25 10/2.45 4/.25 8/.25 11/2.45 7/.25 9/.25 14/2.3',.69,.33),
});
export const coda=call('coda',84,3,'G','ionian',[0,5,3,0],{
  call:line('horn',3,'0/.75 4/1.25 1/.5 3/.5 2/2 0/.95 3/1 2/.5 1/1.45 0/2.8',.68,-.12),
  answer:line('strings',4,'r/3 0/.75 4/1.25 1/.5 3/.5 5/1.5 4/.5 3/1 2+7/2.85',.62,.16),
  ground:line('lowStrings',2,'0+4/2.95 5/2.95 3/2.95 0+4/2.9',.59,-.2),
  halo:line('harp',3,'r/2 0/.25 4/.25 7/.25 9/1.75 12/1.45 10/.5 7/.5 5/1.9 7/.25 11/.25 14/2.25',.68,.3),
  glint:line('bells',5,'r/9 0/2.8',.51,.24),
});

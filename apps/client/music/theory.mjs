// Music theory helpers for the score (pure, runs in Node tests and in the browser).
// Pitches are MIDI numbers (C4 = 60). Scale degrees count from 0 (the tonic) and may run past 6 into the next octave
// or below 0 into the one beneath. A degree may carry an accidental: '3#' raises degree 3 by a semitone, '6b' lowers it.

export const modes=Object.freeze({
  ionian:[0,2,4,5,7,9,11],
  dorian:[0,2,3,5,7,9,10],
  phrygian:[0,1,3,5,7,8,10],
  lydian:[0,2,4,6,7,9,11],
  mixolydian:[0,2,4,5,7,9,10],
  aeolian:[0,2,3,5,7,8,10],
  harmonicMinor:[0,2,3,5,7,8,11],
  // Chromatic "mode": a degree is a semitone. Used by the Shadow motif and the hyperspace clusters (marked chromatic).
  chromatic:[0,1,2,3,4,5,6,7,8,9,10,11],
});
export const modeAliases={major:'ionian',minor:'aeolian'};
export const modeSteps=mode=>modes[modeAliases[mode]??mode];

const letter={C:0,D:2,E:4,F:5,G:7,A:9,B:11};
// 'D', 'F#', 'Bb' -> pitch class.
export function pitchClass(name){
  const m=/^([A-G])(#|b)?$/.exec(String(name));
  if(!m)throw new Error('Bad key '+name);
  return (letter[m[1]]+(m[2]==='#'?1:m[2]==='b'?-1:0)+12)%12;
}
// 'D4', 'F#3' -> MIDI.
export function noteMidi(name){
  const m=/^([A-G](?:#|b)?)(-?\d)$/.exec(String(name));
  if(!m)throw new Error('Bad note '+name);
  return pitchClass(m[1])+12*(Number(m[2])+1);
}
export const midiHz=midi=>440*2**((midi-69)/12);
const names=['C','C#','D','Eb','E','F','F#','G','Ab','A','Bb','B'];
export const midiName=midi=>names[((midi%12)+12)%12]+(Math.floor(midi/12)-1);

// Parse a degree token: 3, '3', '3#', '-2b' -> {degree, accidental}.
export function parseDegree(token){
  if(typeof token==='number')return {degree:token,accidental:0};
  const m=/^(-?\d+)(#|b)?$/.exec(String(token));
  if(!m)throw new Error('Bad degree '+token);
  return {degree:Number(m[1]),accidental:m[2]==='#'?1:m[2]==='b'?-1:0};
}
// Degree in a key and mode to MIDI. `tonic` is the MIDI of degree 0 (for example 62 for D4).
export function degreeMidi(token,{tonic,mode}){
  const {degree,accidental}=parseDegree(token),steps=modeSteps(mode),n=steps.length;
  const octave=Math.floor(degree/n),index=((degree%n)+n)%n;
  return tonic+12*octave+steps[index]+accidental;
}
// Tonic MIDI for a key in an octave (D, 4 -> 62).
export const tonicMidi=(key,octave=4)=>pitchClass(key)+12*(octave+1);
export function inScale(midi,key,mode){
  const pc=((midi-pitchClass(key))%12+12)%12;
  return modeSteps(mode).includes(pc);
}
// Diatonic chord on a root degree, as degrees. Quality suffixes: '' triad, '7' seventh, 's4' sus4, 's2' sus2,
// '5' open fifth, 'add9' triad plus the ninth.
export function chordDegrees(root,quality=''){
  const r=Number(root);
  switch(quality){
    case '7':return [r,r+2,r+4,r+6];
    case 's4':return [r,r+3,r+4];
    case 's2':return [r,r+1,r+4];
    case '5':return [r,r+4];
    case 'add9':return [r,r+2,r+4,r+8];
    default:return [r,r+2,r+4];
  }
}
// Parse a chord token like '0', '3s4', '-2', '47' (degree 4, seventh) -> {root, quality}.
export function parseChord(token){
  const m=/^(-?\d)(7|s4|s2|5|add9)?$/.exec(String(token));
  if(!m)throw new Error('Bad chord '+token);
  return {root:Number(m[1]),quality:m[2]??''};
}

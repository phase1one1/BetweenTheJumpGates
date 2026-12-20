// The four leitmotifs (docs/plans/music-score-plan.md section 1). Original material: none of these quotes the series.
// Each note is [degree, beats] (or [[degrees...], beats] for a dyad or chord) in the motif's own mode; a cue places a
// motif in its section's key and may develop it with transforms (score.mjs applyTransform): transpose, invert,
// retrograde, augment, fragment, mode.

export const motifs=Object.freeze({
  // Captain: the player's theme. A rising fourth, then a stepwise fall that stops on the second: hopeful, unfinished.
  captain:{mode:'dorian',notes:[[0,1],[3,1.5],[2,.5],[1,.5],[0,.5],[1,3]]},
  // Alliance: a broad chorale in Lydian (major with a raised fourth); the melody leans on the #4 and rises to the fifth.
  // `chords` are root degrees with beats, under the melody.
  alliance:{mode:'lydian',notes:[[2,2],[3,1],[4,1],[5,2],[4,1],[3,1],[4,2],[2,2]],chords:[[0,4],[1,2],[4,2],[0,4]]},
  // Shadow: an insect-like chromatic cell circling a tritone (semitones from the root). Never resolves.
  shadow:{mode:'chromatic',notes:[[0,.25],[1,.25],[0,.25],[6,.5],[7,.25],[6,.25],[1,.5],[6,1]]},
  // Vorlon: open fifths in a high register, slow swells, moving by step and fourth (semitones).
  vorlon:{mode:'chromatic',notes:[[[0,7],4],[[5,12],4],[[2,9],4],[[0,7],4]]},
});
export const motifNames=Object.keys(motifs);

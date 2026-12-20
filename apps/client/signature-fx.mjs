// Presentation rules for the weapon Unique signatures (client only; the traits themselves live in packages/sim/unique-weapon-traits.mjs).
// A Unique's weapon profile carries `signatureFx` (content/loot/signature-fx.json): fire colour, core colour, trail, impact and sound twist.

/** The weapon as a shot should look right now: while a trait is in its active state (shot.fx 'hot') the bolt takes the hot colour. */
export function shotLook(weapon,shot){
  const fx=weapon?.signatureFx;
  if(!fx||!shot?.fx)return weapon;
  if(shot.fx==='hot'&&fx.hot)return {...weapon,color:fx.hot};
  return weapon;
}

/** Rate multiplier for a Unique's recorded fire clip (1 for every other weapon). */
export const firePitch=weapon=>weapon?.signatureFx?.sound?.pitch??1;

// World cues of the traits (sim world.traitEvents): {color,end} are '#rrggbb', size is metres, rings and sparks are counts, thread draws a vertical line.
export const cueLooks={
  coldLens:{color:'#4a6cff',end:'#9a58ff',size:3,rings:1},
  secondGrid:{color:'#ffd77a',end:'#ff9a4a',size:3.5,rings:2},
  heatSink:{color:'#ffb13d',end:'#ff6a1a',size:6,rings:1,sparks:12},
  fan:{color:'#ffe9a8',end:'#ffd27a',size:5,rings:0,sparks:10},
  breaker:{color:'#d9733f',end:'#6d3d22',size:6,rings:0,sparks:24},
  surveyMark:{color:'#58e6a0',end:'#c8ffe4',size:10,rings:2},
  stitch:{color:'#4f8dff',end:'#ffffff',size:7,rings:1,thread:true},
  overpenetration:{color:'#ff3b3b',end:'#7a1018',size:16,rings:3},
  quickFollowUp:{color:'#ffffff',end:'#cfd8ff',size:3,rings:1},
  quickFollowUpCharge:{color:'#ffffff',end:'#cfd8ff',size:4,rings:3},
  secondBlastPrime:{color:'#a56cff',end:'#4a2a8a',size:6,rings:1},
  secondBlast:{color:'#c8a0ff',end:'#4a2a8a',size:14,rings:2,sparks:16},
  hardened:{color:'#ff7a3a',end:'#301008',size:7,rings:0,sparks:24},
  chorus:{color:'#ffffff',end:'#bcd0ff',size:5,rings:1,sparks:8},
  umbrella:{color:'#c9b8ff',end:'#9a86ff',size:11,rings:2},
  closeGuard:{color:'#ffcc33',end:'#ff9a20',size:4,rings:0,sparks:18},
};
export const cueLook=type=>cueLooks[type];

// Sound of a cue, from the audio-mix event registry (apps/client/audio-mix.mjs 'unique.cue.*').
const strongCues=new Set(['overpenetration','secondBlast','stitch','umbrella','hardened','breaker']);
const gainCues=new Set(['heatSink','fan','secondGrid','quickFollowUpCharge','chorus']);
export const cueSound=type=>strongCues.has(type)?'unique.cue.strong':gainCues.has(type)?'unique.cue.gain':'unique.cue.tick';

/**
 * The HUD chips of the fitted weapon Uniques (pilot.traitStatus): a name, a pip string and a state. Pips show what the trait is building
 * (cold lens stacks, shots to the second grid) or whether it is ready (a filled pip); an unready trait is dim, an active one lit.
 */
export function traitHudModel(statuses){
  return (statuses??[]).map(entry=>{
    const max=Math.max(0,entry.max??0),filled=Math.min(max,entry.pips??0);
    const pips=max>0?'●'.repeat(filled)+'○'.repeat(max-filled):'';
    const meter=(entry.trait==='heatSink'||entry.trait==='kiln')&&entry.meter>0?Math.round(entry.meter*100):undefined;
    return {trait:entry.trait,name:entry.name,pips,active:!!entry.active,meter,cue:entry.cue,cueTick:entry.cueTick,
      text:entry.name+(pips?' '+pips:'')+(meter!==undefined?' '+meter+' %':'')};
  });
}

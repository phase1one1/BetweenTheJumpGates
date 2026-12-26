// Cue registry. The director (music-director.mjs) asks for cue ids; the engine plays them from here.
import quietEarth from './quiet-earth.mjs';
import {minbari,narn,centauri,drazi} from './quiet-colours.mjs';
import battle from './battle.mjs';
import {veil,horizon} from './quiet-voyages.mjs';
import {fleet,attack} from './battle-variations.mjs';
import hyperspace from './hyperspace.mjs';
import tension from './tension.mjs';
import station from './station.mjs';
import critical,{countdown} from './critical.mjs';
import {victory,failed,berth,launch,chapter} from './stingers.mjs';
import {title,ancient,reveal,loss,rupture,homecoming,coda} from './signatures.mjs';
import {signal,farewell} from './farewell.mjs';
import {recorded} from './orchestrate.mjs';

// Every cue plays on the recorded orchestra (orchestrate.mjs); critical is written for it directly. Hyperspace keeps a
// faint synthesised drone and chitter under its recorded strings, the one eerie texture allowed to stay synthetic.
export const cues=Object.freeze({
  'quiet.earth':recorded(quietEarth,{gainDb:3.5,air:.35}),'quiet.minbari':recorded(minbari,{gainDb:1,air:.8,airEvery:2}),
  'quiet.narn':recorded(narn,{gainDb:5.5,air:.8,airEvery:2}),'quiet.centauri':recorded(centauri,{gainDb:3,air:.9,airEvery:1}),
  'quiet.drazi':recorded(drazi,{gainDb:1,air:.9,airEvery:1}),battle:recorded(battle,{gainDb:1.5,air:.4,airEvery:1}),
  'quiet.veil':recorded(veil,{air:.42,airEvery:2}),'quiet.horizon':recorded(horizon,{air:.51,airEvery:2}),
  'battle.fleet':recorded(fleet),'battle.attack':recorded(attack,{air:.39,airEvery:2}),
  hyperspace:recorded(hyperspace,{keep:['drone'],keepLevel:.3,alsoRecord:['drone'],gainDb:9}),
  tension:recorded(tension,{gainDb:3,air:.6,airEvery:2}),station:recorded(station,{air:1,airEvery:1}),critical,'critical.countdown':countdown,
  'stinger.victory':recorded(victory),'stinger.failed':recorded(failed,{air:1,airEvery:1}),
  'stinger.berth':berth,'stinger.launch':launch,'stinger.chapter':chapter,
  [title.id]:title,[ancient.id]:ancient,[reveal.id]:reveal,[loss.id]:loss,
  [rupture.id]:rupture,[homecoming.id]:homecoming,[coda.id]:coda,
  [signal.id]:signal,[farewell.id]:farewell,
});
export const stingerIds=Object.freeze(Object.fromEntries(Object.keys(cues)
  .filter(id=>id.startsWith('stinger.')).map(id=>[id.slice('stinger.'.length),id])));
// Quiet-space colour per system culture (packages/sim/galaxy-sortie.mjs systemProfiles[].culture). Earth, the
// neutral ports (Babylon 5 among them) and the frontier share the Earth colour; the League shares the Drazi colour.
// Vorlon and Shadow space have no system culture yet; their glints live in the hyperspace cue.
const quietByCulture={earth:'quiet.earth',neutral:'quiet.earth',frontier:'quiet.earth',minbari:'quiet.minbari',narn:'quiet.narn',
  centauri:'quiet.centauri',drazi:'quiet.drazi',league:'quiet.drazi'};
// The director continues to request the culture or battle. Only the live player rotates the
// music behind that decision. A local theme always separates the two shared voyage pieces.
export const rotations=Object.freeze({
  battle:Object.freeze(['battle','battle.fleet','battle.attack']),
  ...Object.fromEntries([...new Set(Object.values(quietByCulture))].map(id=>[id,Object.freeze([id,'quiet.veil',id,'quiet.horizon'])])),
});
// `has` (optional) says which cues are available; a colour that is not falls back to the Earth colour.
export const quietCueFor=(culture,has=()=>true)=>{
  const id=quietByCulture[culture] ?? 'quiet.earth';
  return has(id)?id:'quiet.earth';
};

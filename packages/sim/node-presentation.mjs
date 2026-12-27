// Optional mission fields that only change what the pilot sees and hears. This module stays a leaf: mission-graph.mjs checks content with it.
//
// The quiet view, `quiet:{systemId, position}`, is sent as a held mission beat (mission-beats.mjs).
export function quietProblem(quiet){
  if(!quiet||typeof quiet!=='object'||Object.keys(quiet).some(key=>!['systemId','position'].includes(key))||typeof quiet.systemId!=='string')return 'invalid quiet view';
  return Array.isArray(quiet.position)&&quiet.position.length===3&&quiet.position.every(Number.isFinite)?'':'a quiet view needs a position';
}

// A scored cue for one mission node: `music:{cue:'farewell', peak:<seconds>}` instead of a mood tag. The ordinary score falls silent and the
// cue plays once. `peak` (optional) is when the cue's loudest moment falls, counted from the start of the node; each soundtrack knows where its
// own peak is, so both land on it. Without `peak` the cue starts with the node. Presentation only: nothing here changes the world.
export const scoredCues=Object.freeze(['signal','farewell']);

export function scoredMusicProblem(music){
  if(!music||typeof music!=='object'||Array.isArray(music)||Object.keys(music).some(key=>!['cue','peak'].includes(key)))return 'invalid node music: a mood tag, or {cue, peak}';
  if(!scoredCues.includes(music.cue))return 'unknown node music cue '+String(music.cue).slice(0,24)+' (allowed: '+scoredCues.join(', ')+')';
  return music.peak===undefined||Number.isFinite(music.peak)&&music.peak>=0&&music.peak<=600?'':'invalid node music peak';
}
// What the mission view sends for a node: the mood tag as it is, or the cue with the node's age, so a late joiner enters at the right place.
export function nodeMusicView(run,node){
  if(typeof node.music!=='object')return node.music;
  const age=Number.isFinite(run.elapsed)?Math.round(Math.max(0,run.elapsed)*100)/100:0;
  return {id:run.id+':'+run.node,cue:node.music.cue,age,...(node.music.peak!==undefined&&{peak:node.music.peak})};
}
// The cue one of the next nodes asks for, so the client can load it in time.
export function nextScoredCue(definition,node){
  const next=[node.onSuccess,...(node.choices??[]).map(choice=>choice.next),...(node.branches??[]).map(branch=>branch.next)];
  return next.map(id=>definition.nodes?.[id]?.music?.cue).find(Boolean);
}

// The framed shot of an event, `beat:{camera:'frame', ...}` (mission-beats.mjs; the client places the camera in frame-shot.mjs). It keeps its whole
// subject in the picture: every ship of `focus`, every ship of the groups in `with`, and the place `position` with `radius` metres around it.
// A place needs no `focus`; it then names its `systemId`. `from` is where the camera stands, seen from the ships' heading (or from the pilot's side
// of a place), or a direction [x,y,z]. The pilot's own ship is not drawn unless `withPilot` is true.
export const FRAME_SIDES=Object.freeze(['behind','front','side','above']);
export const FRAME_SECONDS=20;
const FRAME_ONLY=['with','radius','from','withPilot','systemId'];
const isPoint=value=>Array.isArray(value)&&value.length===3&&value.every(Number.isFinite);
export function frameProblem(beat,groups){
  const framed=beat.camera==='frame';
  if(!framed){const field=FRAME_ONLY.find(key=>beat[key]!==undefined);return field?field+" needs the 'frame' camera":'';}
  if(beat.focus===undefined?beat.position===undefined||typeof beat.systemId!=='string':beat.systemId!==undefined)return 'a framed shot needs a focus group, or a position with its systemId';
  if((beat.position===undefined)!==(beat.radius===undefined)||beat.radius!==undefined&&!(Number.isFinite(beat.radius)&&beat.radius>=10&&beat.radius<=5000))return 'a framed place needs a position and a radius of 10 to 5000 m';
  if(beat.with!==undefined&&(!Array.isArray(beat.with)||!beat.with.length||beat.with.length>4||new Set(beat.with).size!==beat.with.length||beat.with.some(group=>group===beat.focus||!groups.has(group))))return 'with needs one to four other groups';
  if(beat.from!==undefined&&!FRAME_SIDES.includes(beat.from)&&!(isPoint(beat.from)&&Math.hypot(...beat.from)>0))return 'from needs '+FRAME_SIDES.join(', ')+' or a direction';
  return beat.withPilot===undefined||beat.withPilot===true?'':'withPilot must be true';
}

// A quake, `shake:{after, seconds, strength, systemId?}`: `after` seconds into the node the picture shakes, with a rumble: the room of a scene at a
// berth, or the view of the pilots in flight in `systemId`, which a step without a scene must name.
export function shakeProblem(shake,scene){
  if(!shake||typeof shake!=='object'||Array.isArray(shake)||Object.keys(shake).some(key=>!['after','seconds','strength','systemId'].includes(key)))return 'invalid shake: {after, seconds, strength, systemId}';
  if(scene?shake.systemId!==undefined:typeof shake.systemId!=='string')return 'a shake names its systemId in a flown step, and only there';
  const within=(value,min,max)=>Number.isFinite(value)&&value>=min&&value<=max;
  return within(shake.after,0,600)&&within(shake.seconds,.5,6)&&within(shake.strength,.1,1)?'':'a shake needs after 0 to 600, seconds 0.5 to 6 and strength 0.1 to 1';
}
// In a scene the client counts from the moment the pilot has it open. In flight the node's own clock counts, and an old shake is no longer sent.
export function nodeShakeView(run,node){
  const {after,seconds,strength,systemId}=node.shake,age=node.objective?.type!=='choice'&&Number.isFinite(run.elapsed)?Math.max(0,run.elapsed):0;
  return age<after+seconds?{id:run.id+':'+run.node+':shake',in:Math.round((after-age)*100)/100,seconds,strength,...(systemId&&{systemId})}:undefined;
}

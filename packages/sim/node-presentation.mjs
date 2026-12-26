// Two optional node fields that only change what the pilot sees and hears.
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

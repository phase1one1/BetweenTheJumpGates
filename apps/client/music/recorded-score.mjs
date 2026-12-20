// The director owns when a state changes. These arrangements select the excerpts
// within that state. Resolve asset URLs once, without fetching audio at import.
import {tracks} from './recorded/manifest.mjs';

const byId=new Map(tracks.map(track=>[track.id,Object.freeze({
  ...track,url:new URL(`./recorded/${track.id}.ogg`,import.meta.url).href
})]));
const list=(...ids)=>Object.freeze(ids.map(id=>byId.get(id)));
const quiet=list('02','01','17','18');
const playlists=new Map([
  ['quiet.earth',quiet],['quiet.minbari',list('18','02','17','01')],
  ['quiet.narn',list('17','01','02','18')],['quiet.centauri',list('01','18','02','17')],
  ['quiet.drazi',list('02','18','17','01')],
  ['station',list('02','01')],['hyperspace',list('01','02','13')],
  ['tension',list('13','06','03','11')],
  ['battle',list('07','09','08','04')],['critical',list('04','09','07','03')],
  ['stinger.victory',list('05')],['stinger.chapter',list('10')],
  ['stinger.reveal',list('12')],['stinger.ancient',list('14')],
  ['stinger.homecoming',list('19')],['stinger.coda',list('19')],
  ['stinger.loss',list('16')],['stinger.failed',list('20')]
]);
const countdown=[list('03','04','09','07'),list('09','07','04'),list('15')];
const none=Object.freeze([]);
// Prefer a single opening passage. Once underway the normal rotation resumes.
export function quietOpening(view,previous,decision){
  if(!decision.cue?.startsWith('quiet.') || view.recovering || view.jumping || view.lossHere ||
    view.beat || decision.stinger && decision.stinger!=='launch')return;
  const launch=previous?.pilotId===view.pilotId && previous?.docked && previous.systemId===view.systemId;
  if(view.escort && (launch || !previous?.escort || previous.runHere!==view.runHere))return '18';
  if(launch && (view.onMission || decision.stinger==='launch'))return '17';
}
export function recordedPlaylist(cue,intensity=1){
  if(cue==='critical.countdown')return countdown[intensity-1]??countdown[0];
  return playlists.get(cue)??none;
}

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
// Scored cues (packages/sim/node-presentation.mjs): recordings laid end to end on one clock. `from`: where in the recording, `at`: when in the
// cue, `gain`: [seconds in the cue, level] points. `peak`: the cue's loudest moment. A cue with no entry plays on the original orchestra.
// farewell: 'After the Fire' (E minor, level throughout) rises from nothing and runs out on its own loop seam, where 'Names Remembered' (G major,
// its relative) enters; the second swell of that piece is the peak. Its written ending is held back here and closes the campaign record instead.
const JOIN=13.8,PEAK=25.6;
export const recordedScores=Object.freeze({
  farewell:{peak:PEAK,parts:[
    {track:byId.get('16'),from:byId.get('16').seconds-JOIN,at:0,gain:[[0,0],[5,.22],[JOIN-1,.5],[JOIN+.35,.5],[JOIN+.9,0]]},
    {track:byId.get('19'),from:0,at:JOIN,gain:[[JOIN,.42],[JOIN+5,.5],[PEAK-2,.74],[PEAK-.3,1],[PEAK+2.5,1],[PEAK+12,0]]}]},
  coda:{parts:[{track:byId.get('19'),from:15.6,at:0,gain:[[0,0],[1.2,1]]}]},
});
export function recordedPlaylist(cue,intensity=1){
  if(cue==='critical.countdown')return countdown[intensity-1]??countdown[0];
  return playlists.get(cue)??none;
}

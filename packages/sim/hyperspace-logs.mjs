import {inYear,laneVoices,pickVoice,sayOnLane} from './hyperspace-talk.mjs';
import {foundPiece} from './venue-word.mjs';

// The last log entry of a wreck in hyperspace. The lane world leaves the boarded wreck on the member (`wreckToRead`), and the news tick
// (venue-word-settle.mjs) reads it here, where the campaign's news is at hand: some logs teach the pilot a piece of it.
const twoParts=text=>{
  const parts=text.match(/[^.!?]+[.!?]+[’”]?\s*/g) ?? [text];
  let first='';
  while(parts.length && (!first || first.length+parts[0].length<=text.length/2+40))first+=parts.shift();
  return [first.trim(),parts.join('').trim()].filter(Boolean);
};
/** True when the pilot learned a piece of news (the caller saves it). */
export function readWreckLog(region,pilot,state) {
  const wreck=pilot.hyper?.wreckToRead;
  if(!wreck || !state)return false;
  delete pilot.hyper.wreckToRead;
  const account=pilot.account,news=log=>!!log.word && !account.word?.held?.[log.word] && foundPiece(region,account,state,log.word,true);
  const rows=laneVoices.logs.filter(log=>log.hulls.includes(wreck.hullId) && inYear(log,state.year)),told=rows.filter(news);
  // A log with news comes first; one whose news does not fit (yet, or any more) stays unread.
  const log=pickVoice(told.length?told:rows.filter(row=>!row.word),'log|'+wreck.key,pilot);
  if(!log)return false;
  twoParts(log.text).forEach((text,index)=>sayOnLane(region,pilot,log.id+':'+index,{speaker:'Ship’s log · '+log.author,text}));
  if(!log.word || !foundPiece(region,account,state,log.word))return false;
  sayOnLane(region,pilot,log.id+':word',{speaker:'Journal',text:'This is news. Your Journal keeps it on the Word tab, and somebody in a port will want to hear it.'});
  return true;
}

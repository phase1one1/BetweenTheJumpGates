// What a flight is worth, and whose fault it was that it failed: {usable, why, fault, reason, step}.
//   usable  false when the flight says nothing about the mission: it broke off, or the pilot's own mistake lost it, ended it or filled a third of it
//   fault   for a flight that did not succeed: 'pilot', 'mission' or 'not known', and `reason` says by which of these rules, in this order:
//     1. It broke off on an error: not known, not usable.
//     2. The pilot was told to do what lost it (hands off, never fire, let it go wrong): his fault, by order. Usable: that is what it was flown for.
//     3. A mistake of his own (mistakes.mjs) ended in the last half minute before the step was lost, or filled a quarter of the step: his, not usable.
//     4. For as long the screen had marked nothing and said nothing: the mission's.
//     5. By the other pilots who came to that step, tried, and made no such mistake in it:
//        two or more, and none got it done: the mission's, or something that none of the test pilots can do. They share their eyes and their habits, so
//        the reason says both, and `shared` is set. Two or more got it done, three times as many as lost it: the pilot's.
//        One who was left hanging in a step that others got done: his, and not usable.
//     6. Otherwise not known. A lost fight without a mistake stays usable: it says that the step can be lost.
// A pilot who was beaten is never thrown out for it, or only the lucky flights would be left.
import {mistakeSeconds,tooLate} from './mistakes.mjs';

const BEFORE=30,SHARE=.25,SPOILT=1/3;
const ends=(run,step)=>run.steps[run.steps.indexOf(step)+1]?.at??run.seconds;
const flown=step=>!!step.node&&step.objective!=='choice';
export const succeeded=run=>['success','scene over','declined'].includes(run.status);
/** The step in which a flight that failed was lost: the last flown one that went wrong, or the one it was left hanging in. */
export function lostStep(run){
  if(succeeded(run)||!run.steps?.length)return null;
  const known=run.steps.filter(step=>step.node),wrong=known.findLast(step=>flown(step)&&step.ended==='failed');
  if(run.status==='unfinished')return known.at(-1)??null;
  return wrong??known.findLast(flown)??known.at(-1)??null;
}
/** The stretch of `rows` that explains the loss of a step between `from` and `to`. */
export function explains(all=[],from,to){
  const rows=all.filter(row=>!tooLate(row)); // what was out of reach already is not lost by a mistake
  const late=rows.findLast(row=>row.at<to&&(row.until??row.at)>=to-BEFORE);if(late)return late;
  const seconds=mistakeSeconds({mistakes:rows},from,to);
  return seconds>=(to-from)*SHARE&&seconds>5?rows.filter(row=>row.at<to&&(row.until??row.at)>=from).sort((a,b)=>(b.until-b.at)-(a.until-a.at))[0]:null;
}
/** What this pilot was told to do that loses a step, in words, or null. */
function toldTo(run,step,to){
  if(run.job?.letFail?.includes(step.node))return 'was told to let this step go wrong';
  if(run.idleFrom&&run.idleFrom<to)return `was told to do nothing, from ${Math.round(run.idleFrom)} s on`;
  const pause=(run.pauses??[]).find(row=>row.at<to&&row.to>step.at);if(pause)return `was told to touch nothing for ${Math.round(pause.to-pause.at)} s here`;
  if(run.player==='follower')return 'was told never to fire';
  return null;
}
const seen=row=>`it ${row.saw} (${row.what}, ${Math.round(row.at)} to ${Math.round(row.until??row.at)} s)`;
/** `others`: the other flights of the same version of the mission. Without them rule 5 has nothing to go by. */
export function verdictOf(run,others=[]){
  if(run.stopped)return {usable:false,why:'it broke off on an error',fault:'not known',reason:'the flight broke off on an error',step:run.steps?.at(-1)?.node??null};
  const good={usable:true,why:null,fault:null,reason:null,step:null};
  if(succeeded(run)){const spoilt=mistakeSeconds(run);return spoilt>run.seconds*SPOILT?{...good,usable:false,why:`${Math.round(spoilt)} of its ${run.seconds} s were the pilot’s own mistakes`}:good;}
  const step=lostStep(run);if(!step)return {usable:false,why:'it never came to a step of the mission',fault:'not known',reason:run.done??'it never came to a step of the mission',step:null};
  const to=ends(run,step),name=`“${step.title??step.node}”`,say=(fault,reason,usable=true)=>({usable,why:usable?null:reason,fault,reason,step:step.node}),hung=run.status==='unfinished';
  const order=toldTo(run,step,to);if(order)return {...say('pilot',`${name}: it ${order}`),ordered:true};
  const own=explains(run.mistakes,step.at,to);if(own)return say('pilot',`${name}: ${seen(own)}`,false);
  const blank=explains(run.untold,step.at,to);if(blank)return say('mission',`${name}: ${blank.saw} (${Math.round(blank.at)} to ${Math.round(blank.until)} s)`);
  // The other pilots who tried this step with nothing of their own in the way. The same seed that came there the same way at the same time is the
  // same flight under another name, not a second pilot.
  const same=(a,b)=>['seed','past','player'].every(key=>a.run[key]===b.run[key])&&a.row.at===b.row.at&&a.to===b.to,mine={run,row:step,to};
  const tried=others.filter(other=>other!==run&&!other.stopped&&other.version===run.version&&['fighter','newcomer'].includes(other.player)).flatMap(other=>other.steps.filter(row=>row.node===step.node).slice(-1).map(row=>({other,row,to:ends(other,row)})))
    .filter(({other,row,to})=>!toldTo(other,row,to)&&!(row.ended!=='done'&&explains(other.mistakes,row.at,to)))
    .map(({other,...rest})=>({run:other,...rest})).filter((one,i,all)=>!same(one,mine)&&!all.slice(0,i).some(earlier=>same(one,earlier)));
  const did=tried.filter(({row})=>row.ended==='done').length,lost=tried.filter(({row})=>['failed','open'].includes(row.ended)).length,count=`${did} of ${did+lost} other pilots got it done`;
  if(lost>=2&&!did)return {...say('mission',`${name}: ${lost} other pilots who tried lost it too, and none got it done: the mission, or something none of the pilots can do`),shared:true};
  if(hung&&did)return say('pilot',`${name}: it was left hanging there (${run.done}), and ${count}`,false);
  if(did>=2&&did>=3*lost)return say('pilot',`${name}: it was beaten there, and ${count}`);
  return say('not known',`${name}: no mistake of the pilot was noticed${did+lost?', and '+count:', and no other pilot tried it'}`);
}

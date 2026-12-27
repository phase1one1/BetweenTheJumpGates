// Is one set of flights better than another? Nothing is flown here, and no mission is known.
// A flight as measure.mjs gives it: {seed, player, usable, why, status, won, seconds, deaths, least, steps:[{step, title, ended, seconds, lost,
// least, deaths, ward, clock, waits, still, travel}], findings:[{key, step, saw, trusted}]}. Unknown is null, and is never compared.
import {median} from '../playtest/shared.mjs';

/** What may get worse without counting: smaller differences are the play of one flight and another. Written down once, for every mission. */
export const TOLERANCE=Object.freeze({seconds:10,waits:5,still:10,travel:20,lost:.1,least:.1,ward:.1,clock:.1,deaths:.5,done:.2,finding:.34});
/** The number behind each target: `up` when more is better; `goal`: when it is good enough; `share`: a yes or no of each flight. */
export const MEASURES={
  waits:{says:'seconds with nothing to do but wait',unit:'s'},still:{says:'longest stretch in which nothing is asked of the pilot',unit:'s'},travel:{says:'longest stretch of travel',unit:'s'},seconds:{says:'length of the step',unit:'s'},
  done:{says:'flights in which the step was done',up:true,share:true},clock:{says:'share of the time limit left',up:true},least:{says:'lowest health in the step',up:true},ward:{says:'lowest health of what had to be kept alive',up:true},lost:{says:'health lost in the step'},
  idle:{says:'flights in which a pilot who does nothing wins the step',share:true},
};
export const MARGIN=.15; // of the time limit or of health: with less left, the next pilot may not get through

export const spread=list=>list.length?Math.max(...list)-Math.min(...list):0;
const share=list=>list.length?list.reduce((sum,value)=>sum+value,0)/list.length:null;
/** How likely as many or more yeses would be by luck alone (Fisher's exact test, one side): `a` of `n` against `b` of `m`. */
export function byLuck(a,n,b,m){
  const choose=(all,k)=>{let value=1;for(let i=0;i<k;i++)value=value*(all-i)/(i+1);return k<0||k>all?0:value;},yes=a+b;
  let sum=0;for(let k=a;k<=Math.min(n,yes);k++)sum+=choose(n,k)*choose(m,yes-k);return sum/choose(n+m,yes);
}
/** The last time a flight was in this step. */
export const stepOf=(flight,step)=>flight.steps.findLast(row=>row.step===step);
/** The value of a target in each flight that says something about it. */
export function valuesOf(flights,{what,step}){
  return flights.filter(flight=>flight.usable&&(flight.player==='idle')===(what==='idle')).map(flight=>{
    const row=stepOf(flight,step);if(!row)return null;
    if(what==='done'||what==='idle')return row.ended==='done'?1:row.ended==='failed'||row.ended==='open'?0:null;
    // How long a step lasts, and what is left at its end, are only known where it was done.
    return row.ended==='done'?row[what]??null:null;
  }).filter(value=>value!==null);
}
const meets=(value,{what,goal})=>value===null||goal===undefined||goal===null?false:MEASURES[what].up?value>=goal-1e-9:value<=goal+1e-9;
/** Good enough: in every flight, not in the middle one, and for a step that can run out of time with some of it left. */
export function isCleared(flights,target){
  const values=valuesOf(flights,target);if(!values.length||!values.every(value=>meets(value,target)))return false;
  return target.what!=='done'||valuesOf(flights,{what:'clock',step:target.step}).every(value=>value>=MARGIN);
}
/** Did the target get better by more than one flight differs from another? {better, before, after, gain, spread}. */
export function gainOf(before,after,target){
  const {up,share:isShare}=MEASURES[target.what],a=valuesOf(before,target),b=valuesOf(after,target);
  if(!a.length||!b.length)return {better:false,before:isShare?share(a):median(a),after:isShare?share(b):median(b),gain:null,spread:null,why:'too few flights say anything about it'};
  if(isShare){
    const good=list=>list.reduce((sum,value)=>sum+(up?value:1-value),0),gain=good(b)/b.length-good(a)/a.length,luck=byLuck(good(b),b.length,good(a),a.length);
    // One flight of a pilot who does nothing settles it: he does the same every time.
    return {better:gain>0&&(target.what==='idle'||luck<=.1),before:share(a),after:share(b),gain,spread:null,luck};
  }
  const gain=(up?1:-1)*(median(b)-median(a)),wide=Math.max(spread(a),spread(b));
  return {better:gain>wide&&gain>0,before:median(a),after:median(b),gain,spread:wide};
}

const MORE_IS_WORSE={seconds:true,waits:true,still:true,travel:true,lost:true,deaths:true,least:false,ward:false,clock:false},NAMES={seconds:'takes longer',waits:'has more waiting',still:'has a longer stretch with nothing to do',travel:'has a longer stretch of travel',lost:'costs more health',deaths:'has more deaths',least:'leaves less health',ward:'leaves less of what must be kept alive',clock:'leaves less of its time limit'};
/** Everything that got worse, in words, the target itself left out. Only what both sides have seen can be compared; `unknown` names the rest, and
 * `compared` is false when one side has no flight that says anything: then nothing is known, which is not the same as nothing worse. */
export function worseThan(before,after,target={},expected=()=>false){
  const worse=[],unknown=[],pick=flights=>flights.filter(flight=>flight.usable&&flight.player!=='idle'),[a,b]=[pick(before),pick(after)],num=value=>Math.round(value*100)/100;
  const crashes=flights=>flights.filter(flight=>flight.crashed).length;if(crashes(after)>crashes(before))worse.push(`more flights crash (${crashes(before)} of ${before.length} before, ${crashes(after)} of ${after.length} now)`);
  if(!a.length||!b.length)return {worse,compared:false,unknown:[`there are no usable flights to compare ${a.length?'after':'before'} the change`]};
  // Worse when the middle flight is worse than any flight before, by more than is allowed.
  const compare=(what,x,y,say)=>{if(!x.length||!y.length)return;const bad=MORE_IS_WORSE[what],now=median(y),was=median(x),by=(now-was)*(bad?1:-1),outside=bad?now>Math.max(...x):now<Math.min(...x);
    if(by>TOLERANCE[what]&&outside)worse.push(`${say} (${num(was)} before, ${num(now)} now)`);};
  const wins=flights=>share(flights.map(flight=>flight.won===undefined||flight.won===null?null:+flight.won).filter(value=>value!==null)),[p,q]=[wins(a),wins(b)];
  if(p!==null&&q!==null&&p-q>TOLERANCE.done)worse.push(`the flight ends well less often (${num(p)} before, ${num(q)} now)`);
  const seen=flights=>new Set(flights.flatMap(flight=>flight.steps.map(row=>row.step))),[first,second]=[seen(a),seen(b)],name=step=>`“${[...a,...b].map(flight=>stepOf(flight,step)?.title).find(Boolean)??step}”`;
  for(const step of first){
    if(!second.has(step)){if(share(b.map(flight=>+(flight.status!=='unfinished')))<1)unknown.push(`${name(step)} was not reached after the change`);continue;}
    const both=[a,b].map(flights=>flights.map(flight=>stepOf(flight,step)).filter(Boolean)),done=both.map(rows=>rows.filter(row=>row.ended==='done')),ended=both.map(rows=>rows.filter(row=>['done','failed','open'].includes(row.ended)));
    const [x,y]=ended.map(rows=>share(rows.map(row=>+(row.ended==='done'))));
    if(target.step===step&&target.what==='done');else if(x!==null&&y!==null&&x-y>TOLERANCE.done)worse.push(`${name(step)} is done less often (${num(x)} before, ${num(y)} now)`);
    if(done[1].length&&!done[0].length){unknown.push(`${name(step)} was never done before the change, so its length and losses can't be compared`);continue;}
    for(const what of Object.keys(MORE_IS_WORSE))if(!(target.step===step&&target.what===what)&&!expected(step,what))
      compare(what,...done.map(rows=>rows.map(row=>row[what]).filter(value=>value!==null&&value!==undefined)),`${name(step)} ${NAMES[what]}`);
  }
  for(const step of second)if(!first.has(step))unknown.push(`${name(step)} was only reached after the change`);
  // Findings of a rule, as the share of flights that show them. Those in a step nobody came to before are not the change's.
  const rows=new Map();for(const [side,flights] of [[0,a],[1,b]])for(const flight of flights)for(const found of new Map(flight.findings.map(row=>[row.key,row])).values()){if(!found.trusted||!first.has(found.step))continue;const row=rows.get(found.key)??rows.set(found.key,{saw:found.saw,n:[0,0]}).get(found.key);row.n[side]++;if(side)row.saw=found.saw;}
  for(const row of rows.values())if(row.n[1]/b.length-row.n[0]/a.length>TOLERANCE.finding)worse.push(`a finding that was not there: ${row.saw}`);
  return {worse,compared:true,unknown:[...new Set(unknown)]};
}

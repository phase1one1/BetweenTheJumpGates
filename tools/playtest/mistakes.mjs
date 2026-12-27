// The test pilot's own mistakes, so that nobody takes them for faults of the mission: the review leaves such a stretch out where it has a better
// flight, and says so where it has none. Each is something a person at the screen would know about himself.
//   jumped    left the system that the mission's marker is in, in the middle of a step
//   strayed   flew away from the marker for a long time with nobody to fight
//   stood     stood still far from the marker with nothing in the way
//   stuck     held the throttle and went nowhere, or lay against a hull
//   hovering  did nothing although the screen offered the very thing the job asks for, close by
//   lost      flew on far from the marker without heading for it
//   circling  turned hard all the time and came no nearer to what he was after, without a shot
//   trailing  flew after an enemy far ahead and came no nearer, and hurt nobody
//   wasting   kept shooting and hit nothing, or something else than the enemy in his sight. Hits that do nothing to that enemy are not his mistake
// A pilot who waits because the mission makes him wait makes no mistake: near his marker, with nothing offered, none of these is noted.
// `untold` is the other side: stretches in which the screen marked nothing and said nothing that a player could do, or offered something and went on
// refusing it to a pilot who asked for it. Those are the mission's.
import {markRange,spentShip} from './hands.mjs';
import {carried,inTransit} from './screen.mjs';

const STRAY_SECONDS=15,STRAY_METRES=1500,STAND_SECONDS=15,STAND_METRES=1000,STUCK_SECONDS=8,HOVER_SECONDS=25,HOVER_METRES=3000,LOST_SECONDS=20,CIRCLE_SECONDS=25,CIRCLE_METRES=300,CIRCLE_LONG=60,TRAIL_SECONDS=30,WASTE_SECONDS=30,TRAIL_METRES=1500,UNTOLD_SECONDS=40,MOST=30;
const SAME=3; // seconds between two stretches of one mistake that still count as one
const round=value=>Math.round(value*10)/10;
const WAITS=/\b(wait|hold|stay|keep|guard|defend|protect|cover|watch|listen|stand by|move away|escort|survive)\b/i;

/** What the screen offers that the job asks for, in words, or null. `holdsFire`: a pilot who never shoots is not blamed for a target. */
export function offered(screen,holdsFire=false){
  const dock=screen.line('dock'),job=screen.line('dispatch'),berth=/^(?:Request docking at|Land at)\s*([^·]*)/.exec(dock)?.[1]?.trim();
  if(berth&&(job.includes(berth)||(screen.marks.mission?.label??'').includes(berth)))return `“${dock.split('·')[0].trim()}”`;
  if(/^Jump to/.test(dock)&&/Next jump:|jump to/i.test(job))return `“${dock.split('·')[0].trim()}”`;
  const target=holdsFire?null:(screen.ships??[]).find(ship=>ship.role==='target'&&/^(Objective: (Destroy|Disable|Board)|Target|Drive off)/.test(ship.label)&&!spentShip(ship)&&markRange(ship)<HOVER_METRES);
  if(target)return `“${target.label.replace(/ · (Behind|[\d.]+ k?m).*$/,'')}”`;
  const observe=(screen.buttons??[]).find(row=>row.node?.closest?.('#flightObserve'));
  return observe?`“${observe.text}”`:null;
}

/** `idle`: the pilot is told to do nothing, or takes a pause, so standing still is his part. `hands`: what he holds ({keys, turn 0..1, fires, asked: when he last pressed X or a button}, seat.mjs);
 * without it nothing is said about the throttle and the stick. `following`: he is heading for the marker. */
export function mistakeLog(){
  const rows=[],untold=[],open=new Map(),since=new Map();let step,system,most=0,ends=Infinity,least=Infinity,nearest=Infinity,turnedAt=null,contactAt=null,touchedAt=-99,ahead=Infinity,wounds='',firedAt=-99;
  const note=(what,at,time,saw,list=rows)=>{const was=open.get(what);if(was&&time-was.until<=SAME){was.until=round(time);return;}const row={what,step,at:round(at),until:round(time),saw,...(Number.isFinite(least)&&{left:Math.round(least)}),...(most&&{speed:most}),...(Number.isFinite(ends)&&{remains:round(ends-at)})};open.set(what,row);if(list.length<MOST)list.push(row);};
  /** Notes `what` once `is` has been true for so many seconds without a break. */
  const lasts=(what,is,time,seconds,saw,list)=>{if(!is){since.delete(what);return;}if(!since.has(what))since.set(what,time);if(time-since.get(what)>=seconds)note(what,since.get(what),time,saw(),list);};
  const clear=(...names)=>{for(const what of names.length?names:[...since.keys()])since.delete(what);if(!names.length||names.includes('circling')){turnedAt=null;nearest=Infinity;}if(!names.length)contactAt=null;};
  return {rows,untold,look({time,screen,here,systemId,goalSystem,speed,fighting,idle,hands=null,following,holdsFire=false}){
    if(here!==step){step=here;least=Infinity;clear();open.clear();system=systemId;}
    if(!step||screen.view!=='flight'||inTransit(screen)){clear();return;}
    if(system!==systemId){if(system===goalSystem&&systemId!==goalSystem)note('jumped',time,time,'jumped out of the system that its marker is in');system=systemId;least=Infinity;clear('strayed');}
    else if(open.has('jumped')&&systemId!==goalSystem)open.get('jumped').until=round(time);
    // When the step is lost, by the clock on the screen.
    const clock=/^Time left (\d+):(\d\d)/.exec(screen.line('missionClock'));ends=clock?time+60*clock[1]+ +clock[2]:Infinity;
    const range=markRange(screen.marks.mission),rides=carried(screen);most=Math.max(most,Math.round(speed),+(/([\d.]+) m\/s/.exec(screen.line('speedLimit'))?.[1]??0));
    if(idle||rides){clear();least=Number.isFinite(range)?range:least;return;}
    const target=screen.marks.target,keys=hands?.keys??[],pushes=keys.includes('KeyW');
    if(hands){
      // Alongside a ship the approach key keeps him there: that is no push.
      const beside=keys.includes('KeyG')&&Math.min(range,markRange(target))<150;
      if(/Hull contact/.test(screen.line('combatNotice'))){contactAt??=time;touchedAt=time;}else if(time-touchedAt>2)contactAt=null;
      const against=contactAt!==null&&time-contactAt>=STUCK_SECONDS;
      if(against&&!beside)note('stuck',contactAt,time,'lay against a hull');
      lasts('stuck',pushes&&speed<5&&!beside,time,STUCK_SECONDS,()=>'held the throttle and went nowhere');
      // Turning and turning: what he is after comes no nearer, and he never gets to shoot.
      const after=fighting?markRange(target):range;
      if(hands.turn>=.5)turnedAt=time;
      if(hands.fires||after<nearest*.9||turnedAt===null||time-turnedAt>SAME){since.delete('circling');nearest=after;}
      // Right beside an enemy everybody turns hard for a while, but not for a minute without a shot.
      const close=after<=CIRCLE_METRES;
      lasts('circling',Number.isFinite(after)&&(!close||fighting)&&turnedAt!==null&&time-turnedAt<=SAME,time,close?CIRCLE_LONG:CIRCLE_SECONDS,()=>close?'turned hard beside what it was after for a minute, without a shot':`turned hard and came no nearer than ${round(nearest/1000)} km to what it was after`);
      const hurt=screen.line('targetDefenses')+(target?.label??'').replace(/ · (Behind|[\d.]+ k?m).*$/,'');
      if(!fighting||hurt!==wounds||after<ahead*.9){since.delete('trailing');ahead=after;wounds=hurt;since.delete('wasting');}
      lasts('trailing',fighting&&after>TRAIL_METRES&&Number.isFinite(after),time,TRAIL_SECONDS,()=>`flew after an enemy ${round(after/1000)} km ahead and came no nearer`);
      const hit=/^(?:Hit|Deflected)[^·]* · ([^·]+)/.exec(screen.line('combatNotice'))?.[1]?.trim();
      if(hands.fires)firedAt=time;if(hit&&(target?.label??'').includes(hit))since.delete('wasting');
      lasts('wasting',fighting&&time-firedAt<=SAME,time,WASTE_SECONDS,()=>'kept shooting and never hit the enemy in its sight'+(hit?`, but ${hit}`:''));
      const still=!hands.fires&&!pushes&&hands.turn<.2&&speed<20&&!(range>STAND_METRES&&Number.isFinite(range)),what=still?offered(screen,holdsFire):null;
      // An enemy in reach is not asked for with a button: that offer nobody can refuse.
      const asked=!!what&&time-hands.asked<=HOVER_SECONDS&&!/^“(Objective|Target|Drive off)/.test(what);
      lasts('hovering',!!what&&!asked,time,HOVER_SECONDS,()=>`did nothing although the screen offered ${what}`);
      lasts('refused',asked,time,HOVER_SECONDS,()=>`the screen offered ${what} and never did it, though the pilot kept asking`,untold);
    }
    const alarm=!!screen.line('combatWarning');
    // Nothing marked, nothing said that he could do or wait for, nobody there: a person would not know either.
    lasts('untold',!fighting&&!alarm&&!screen.marks.mission&&!(screen.ships??[]).length&&!!hands&&!WAITS.test(screen.line('dispatch')+' '+screen.line('missionChecklist')+' '+screen.line('objective')),time,UNTOLD_SECONDS,()=>`the screen marked nothing, and said “${screen.line('dispatch').slice(0,80)}”`,untold);
    if(fighting||!Number.isFinite(range)||alarm){clear('strayed','stood','lost');least=Number.isFinite(range)?range:least;return;}
    least=Math.min(least,range);
    lasts('strayed',range>least+STRAY_METRES,time,STRAY_SECONDS,()=>`flew ${round((range-least)/1000)} km away from its marker`);
    lasts('stood',speed<5&&range>STAND_METRES,time,STAND_SECONDS,()=>`stood still ${round(range/1000)} km from its marker`);
    lasts('lost',following===false&&speed>=5&&range>STAND_METRES,time,LOST_SECONDS,()=>`flew on ${round(range/1000)} km from its marker without heading for it`);
  }};
}
/** Was the step lost already when this mistake began? `remains`: the seconds that the clock on the screen gave him then, `left`: the nearest he had come to his marker, `speed`:
 * the most he can fly or has flown. Such a mistake explains nothing. */
export const tooLate=mistake=>!!mistake?.speed&&Number.isFinite(mistake.left)&&Number.isFinite(mistake.remains)&&mistake.left/mistake.speed>Math.max(0,mistake.remains);
/** The mistake that fell within this stretch of a flight, if one did. */
export const mistakeIn=(run,from,to)=>(run.mistakes??[]).find(row=>row.at<to&&(row.until??row.at)>=from);
/** How many seconds of this stretch were the pilot's own mistakes. Two at once count once. */
export function mistakeSeconds(run,from=0,to=Infinity){
  let sum=0,end=from;
  for(const row of [...run.mistakes??[]].sort((a,b)=>a.at-b.at)){const a=Math.max(end,row.at),b=Math.min(to,row.until??row.at);if(b>a){sum+=b-a;end=b;}}
  return round(sum);
}

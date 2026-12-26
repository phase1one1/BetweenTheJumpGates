// What the pilot does with its hands, second by second, in the words of a person watching: flies to, escorts, fights, chases, scans, holds a
// place, boards, rides (a jump or the autopilot), watches, reads. And what became of the job's ships, to compare with what the result says.
import {markRange} from './hands.mjs';

const nameOf=label=>(label??'').replace(/ · (Behind|[\d.,]+ k?m|\d+%).*$/,'').split(' · ').at(-1).trim();
/** {what,of} for one look. `kind` is the job's objective type; everything else is on the screen or in the player's own hands. */
export function doing(screen,player,kind){
  if(screen.view!=='flight')return {what:screen.view==='port'||screen.view.startsWith('dialog:')?'reads':'waits',of:''};
  if(screen.line('transitNotice')||screen.line('routeStripText')&&!/You have the helm/.test(screen.line('routeStripText')))return {what:'rides',of:''};
  const target=screen.marks.target,mark=screen.marks.mission??screen.ships.find(ship=>/^Protect/.test(ship.label)),near=markRange(mark);
  if(player.engaged)return {what:markRange(target)>1800?'chases':'fights',of:nameOf(target?.label)||screen.line('combatWarning').slice(0,40)};
  if(/Objective: Board/.test(target?.label??'')&&target.disabled)return {what:'boards',of:nameOf(target.label)};
  if(/Observing|recording|\bscanning\b/i.test(screen.line('flightObserve')+screen.line('scanReadout')+screen.line('missionChecklist')))return {what:'scans',of:nameOf(mark?.label)};
  if(!mark)return {what:'watches',of:''};
  // Beside the ship it protects. On the way back to one that is far off, a pilot has flying to do.
  if(/^Protect/.test(mark.label)&&!(near>1000&&player.following))return {what:'escorts',of:nameOf(mark.label)};
  if(near<900&&['defend','wait','scan','all','any'].includes(kind))return {what:'holds a place',of:nameOf(mark.label)};
  if(!player.following)return {what:'watches',of:''};
  return {what:'flies to',of:nameOf(mark.label)};
}
/** Collects segments: [{at,what,of,seconds}]. A flicker of under two seconds belongs to what came before it. */
export function activityLog(){
  const rows=[];
  return {rows,look(time,now){
    const last=rows.at(-1);
    if(last&&last.what===now.what&&last.of===now.of){last.seconds=Math.round((time-last.at)*10)/10;return;}
    const before=rows.at(-2);
    if(last&&last.seconds<2&&before&&before.what===now.what&&before.of===now.of){rows.pop();before.seconds=Math.round((time-before.at)*10)/10;return;}
    if(last&&last.seconds<1&&rows.length>1)rows.pop();
    if(rows.length<800)rows.push({at:Math.round(time*10)/10,...now,seconds:0});
  }};
}
/** Seconds of each activity in a run, longest first. */
export function totals(rows){
  const sums=new Map();for(const row of rows)sums.set(row.what,(sums.get(row.what)??0)+row.seconds);
  return [...sums].map(([what,seconds])=>({what,seconds:Math.round(seconds)})).filter(row=>row.seconds).sort((a,b)=>b.seconds-a.seconds);
}
/** Minute by minute: what filled each minute, the largest first. */
export function minutes(rows,seconds){
  const list=[];
  for(let from=0;from<seconds;from+=60){
    const inside=rows.map(row=>({...row,seconds:Math.min(row.at+row.seconds,from+60)-Math.max(row.at,from)})).filter(row=>row.seconds>1);
    list.push({minute:from/60+1,does:totals(inside).filter(row=>row.seconds>=5).map(row=>row.what+(of=>of?' '+of:'')(inside.filter(one=>one.what===row.what).sort((a,b)=>b.seconds-a.seconds)[0]?.of)+' '+row.seconds+' s')});
  }
  return list;
}
/** The fate of every ship of the job: {name:{side,fate}}, read from the room, for the checks alone. A player never sees this list. */
export function fatesOf(record,state){
  for(const ship of [...(state.traffic??[]),...(state.targets??[])])if(ship.missionRun||ship.missionRole){
    const row=record.get(ship.id)??record.set(ship.id,{name:ship.name??ship.id}).get(ship.id);
    row.side=ship.missionRole==='protect'?'ward':ship.missionHostile?'enemy':'other';
    row.fate=ship.destroyed||ship.hull<=0?'destroyed':ship.disabled?'disabled':ship.missionDeparted?'left':'alive';
  }
}

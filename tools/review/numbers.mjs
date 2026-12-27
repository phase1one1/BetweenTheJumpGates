// The numbers of a flight, in one shape for a test pilot and for a person (docs/plans/harness-loop-20261226.md). Unknown is null, never 0.
//   {mission, version, who, ship, status, seconds, deaths, least, usable, why,
//    steps:[{step, title, kind, seconds, lost, least, deaths, ward, clock, waits, stuck}]}
// Only steps that are flown have a row, one for each time the flight came to it; `kind` is the type of the step's objective. `ward` is what loses
// the step when it dies, where there is such a thing, and otherwise the ships marked “protect”: a wingman may fall without anything being lost.
// `waits` is the longest stretch with nothing to do.
import {measure} from './rules.mjs';

const round=(value,places=3)=>value===null||value===undefined?null:Math.round(value*10**places)/10**places;
const least=values=>{const known=values.filter(value=>value!==null&&value!==undefined);return known.length?Math.min(...known):null;};
/** Health lost over these samples, what was repaired or grew back not taken off. `from`: the health before the first. */
export function lostOver(rows,from){let was=from??rows[0]?.health??null,sum=0;if(was===null)return null;for(const row of rows){sum+=Math.max(0,was-row.health);was=row.health;}return sum;}
/** The samples of vitals.mjs that belong to one row of `measure`. The room is a moment ahead of the screen, so they are told apart by the step they name. */
export const samplesOf=(run,row)=>run.vitals?.filter(one=>one.step===row.node&&one.at>=row.at-2&&one.at<=row.to+2)??[];

/** From a result of tools/playtest/mission-run.mjs. */
export function numbersOf(run,definition){
  const vitals=run.vitals??null,mistakes=run.mistakes??null;
  const steps=measure(run,definition).map(row=>{
    const mine=samplesOf(run,row),first=mine.length?vitals.indexOf(mine[0]):-1,limit=definition.nodes[row.node].timeout,holds=least(mine.map(one=>one.holds));
    const own=mistakes?.filter(one=>one.step===row.node&&one.at<row.to&&(one.until??one.at)>=row.at);
    return {step:row.node,title:row.title,kind:definition.nodes[row.node].objective?.type??null,seconds:row.seconds,
      lost:mine.length?round(lostOver(mine,first>0?vitals[first-1].health:null)):null,least:round(least(mine.map(one=>one.health))),
      deaths:run.diedIn?run.diedIn.filter(one=>one.at>=row.at&&one.at<row.to).length:null,ward:round(holds??least(mine.map(one=>one.ward))),
      // Left when it was done. A step that was lost or never ended left nothing to speak of.
      clock:limit&&row.ended==='done'?round(mine.findLast(one=>one.clock!==undefined)?.clock??Math.max(0,1-row.seconds/limit)):null,
      waits:row.still,stuck:own?round(own.reduce((sum,one)=>sum+Math.max(0,Math.min(one.until??one.at,row.to)-Math.max(one.at,row.at)),0),1):null};
  });
  return {mission:run.mission,version:run.version??null,who:[run.player,run.skill].filter(Boolean).join(' '),ship:run.ship??null,status:run.status,seconds:run.seconds??null,deaths:run.deaths??null,
    least:round(least((vitals??[]).map(one=>one.health))),usable:run.usable??true,why:run.why??null,steps};
}

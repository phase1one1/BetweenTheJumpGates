// The test pilot's own mistakes, so that nobody takes them for faults of the mission: the review leaves such a stretch out where it has a better
// flight, and says so where it has none. Each is something the screen told the pilot not to do.
//   jumped   left the system that the mission's marker is in, in the middle of a step
//   strayed  flew away from the marker for a long time with nobody to fight
//   stood    stood still far from the marker with nothing in the way
import {markRange} from './hands.mjs';

const STRAY_SECONDS=15,STRAY_METRES=1500,STAND_SECONDS=15,STAND_METRES=1000,MOST=30;
const round=value=>Math.round(value*10)/10;
/** `idle`: the pilot is told to do nothing, or takes a pause, so standing still is his part. */
export function mistakeLog(){
  const rows=[];let step,system,least=Infinity,awaySince=null,stoodSince=null,open=null;
  const note=(what,at,time,saw)=>{if(open?.what===what&&open.step===step){open.until=round(time);return;}open={what,step,at:round(at),until:round(time),saw};if(rows.length<MOST)rows.push(open);};
  return {rows,look({time,screen,here,systemId,goalSystem,speed,fighting,idle}){
    if(here!==step){step=here;least=Infinity;awaySince=stoodSince=null;open=null;system=systemId;}
    if(!step||screen.view!=='flight'||screen.line('transitNotice')){awaySince=stoodSince=null;return;}
    if(system!==systemId){if(system===goalSystem&&systemId!==goalSystem)note('jumped',time,time,'jumped out of the system that its marker is in');system=systemId;least=Infinity;awaySince=null;}
    else if(open?.what==='jumped'&&systemId!==goalSystem)open.until=round(time);
    const range=markRange(screen.marks.mission);
    if(idle||fighting||!Number.isFinite(range)||screen.line('combatWarning')){awaySince=stoodSince=null;least=Number.isFinite(range)?range:least;return;}
    least=Math.min(least,range);
    if(range>least+STRAY_METRES){awaySince??=time;if(time-awaySince>=STRAY_SECONDS)note('strayed',awaySince,time,`flew ${round((range-least)/1000)} km away from its marker`);}else awaySince=null;
    if(speed<5&&range>STAND_METRES){stoodSince??=time;if(time-stoodSince>=STAND_SECONDS)note('stood',stoodSince,time,`stood still ${round(range/1000)} km from its marker`);}else stoodSince=null;
  }};
}
/** The mistake that fell within this stretch of a flight, if one did. */
export const mistakeIn=(run,from,to)=>(run.mistakes??[]).find(row=>row.at<to&&(row.until??row.at)>=from);

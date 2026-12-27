// Which flights of the play log are compared, and which of them are held out. Written once into split.json, before any pilot flew them:
//   node tools/calibrate/run.mjs freeze
// The rule: every flight that log.mjs keeps, whose game version is in the history, and in whose game today's harness starts (three seconds
// of flight, of which only the start is looked at), is usable. The missions are put in the order of the SHA-1 of SALT and their name. From the top, whole missions
// are held out until they hold at least a third of the usable flights. So no mission is in both parts.
import {createHash} from 'node:crypto';
import {existsSync,readFileSync} from 'node:fs';

export const SALT='harness-calibration-20261226:',SHARE=1/3,FILE=new URL('split.json',import.meta.url);
export const frozen=()=>existsSync(FILE)?JSON.parse(readFileSync(FILE,'utf8')):null;
const order=mission=>createHash('sha1').update(SALT+mission).digest('hex');
/** The held-out missions among `flights` ([{mission}], usable ones only). */
export function hold(flights){
  const held=[];let count=0;
  for(const mission of [...new Set(flights.map(row=>row.mission))].sort((a,b)=>order(a)<order(b)?-1:1)){if(count>=flights.length*SHARE)break;held.push(mission);count+=flights.filter(row=>row.mission===mission).length;}
  return held;
}

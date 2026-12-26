// Every order spoken in a hail of a mission, and whether orders.mjs reads it: node tools/playtest/audit/hails.mjs
import {pathToFileURL} from 'node:url';
import {missionDefinitions} from '../../../content/missions/index.mjs';
import {ordersIn} from '../orders.mjs';

// A sentence that opens with a verb of command, whoever it is meant for. Wider than the reader on purpose: what it misses must show.
const COMMAND=/^((?:Captain|Civilian|Pilot|All [a-z]+|Escort|Wing|Rescue wing|Alpha(?: Wing)?|Fighters|Centre wing|Helm|Inbound|Please),? )?(please )?(hold|cease|do not|don.t|stay|keep|shoot|destroy|disable|break|get|follow|go|form|cover|take|target|hit|leave|run|turn|jump|clear|come|pull|stand|match|record|mark|wait|slow|cut|scan|burn|guard|protect|stop|let (?:her|him|’em|them))\b/i;
/** [{mission,speaker,said,kind}]; kind is empty when the reader makes nothing of it. */
export function spokenOrders(missions=missionDefinitions){
  const rows=[];
  for(const mission of missions){
    const seen=new Set(),visit=(value,path)=>{
      if(!value||typeof value!=='object')return;
      if(typeof value.text==='string'&&typeof value.speaker==='string'&&/hail/i.test(path)&&!seen.has(value.text)){
        seen.add(value.text);const read=ordersIn(value.text);
        for(const said of value.text.replace(/[“”"]/g,'').split(/(?<=[.!?…:])\s+/).map(text=>text.trim())){
          const kind=read.find(row=>row.said===said)?.kind??'';if(kind||COMMAND.test(said))rows.push({mission:mission.id,speaker:value.speaker,said,kind});
        }
      }
      for(const [key,row] of Object.entries(value))visit(row,path+'/'+key);
    };
    visit(mission.nodes,'');
  }
  return rows;
}
if(import.meta.url===pathToFileURL(process.argv[1]??'').href){
  const rows=spokenOrders(),read=rows.filter(row=>row.kind);
  for(const row of read)console.log(row.kind.padEnd(11),row.mission.padEnd(22),row.said.slice(0,120));
  console.log('\nNot read (some are meant for others, or are only talk):');
  for(const row of rows.filter(row=>!row.kind))console.log(' '.repeat(11),row.mission.padEnd(22),row.speaker.slice(0,24).padEnd(25),row.said.slice(0,120));
  console.log(`\n${read.length} of ${rows.length} sentences that sound like an order are read.`);
}

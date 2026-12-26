// Session lines of the playtest log: what a pilot's time is made of, one line for each ten minutes of play and one when they leave.
// Counts only. No names, no account ids, no host keys: pilots are numbered in the order they are first seen. Nothing here is saved
// with the campaign, and nothing changes the game.
import {battleCueFor} from '../../packages/sim/clash-aid.mjs';
import {distressView} from '../../packages/sim/distress-rescue.mjs';
import {battleIntercept} from '../../packages/sim/route-battle-state.mjs';

export const LINE_SECONDS=600;
export const MOST_LINES=300;  // for one host run: at most about 150 KB
const MOST_IDS=64;            // ids remembered for each pilot, so that a call or a battle counts once
const refusal=/\b(insufficient|refused|declined|unavailable|no longer|changed|cannot|can’t|not enough|no room|requires?)\b/i;
const COUNTS=['jumps','visits','callsShown','callsAnswered','battlesMarked','battlesFollowed','courses','refused','deaths'];

export function createSessionLines(){
  const pilots=new Map();let serial=0,written=0;
  const blank=row=>Object.assign(row,{seconds:0,docked:0,systems:new Set(),...Object.fromEntries(COUNTS.map(name=>[name,0]))});
  const once=(row,key)=>{if(row.ids.has(key))return false;row.ids.add(key);if(row.ids.size>MOST_IDS)row.ids.delete(row.ids.values().next().value);return true;};
  const line=row=>({kind:'session',pilot:row.pilot,seconds:Math.round(row.seconds),docked:Math.round(row.docked),systems:row.systems.size,...Object.fromEntries(COUNTS.map(name=>[name,row[name]]))});
  return {
    /** Looks at every pilot, about once a second. Returns the lines that are due. */
    sample(region,step){
      const due=[],here=new Set();
      for(const [systemId,world] of region)for(const [id,pilot] of world.pilots??[]){
        here.add(id);
        let row=pilots.get(id);if(!row)pilots.set(id,row=blank({pilot:++serial,ids:new Set(),was:{}}));
        const was=row.was,docked=!!pilot.docked,course=JSON.stringify(pilot.course?.path??pilot.course?.destination??null),down=pilot.trainingRecoverySeconds>0,receipt=pilot.account?.receipt??'';
        row.seconds+=step;if(docked)row.docked+=step;row.systems.add(systemId);
        if(was.systemId&&was.systemId!==systemId)row.jumps++;
        if(docked&&was.docked===false)row.visits++;
        if(course!=='null'&&course!==was.course)row.courses++;
        if(down&&!was.down)row.deaths++;
        if(receipt!==was.receipt&&was.systemId&&refusal.test(receipt))row.refused++;
        if(!docked){
          const call=distressView(world,pilot);
          if(call?.id&&once(row,'call:'+call.id))row.callsShown++;
          if(call?.id&&(call.answered||call.joined)&&once(row,'answer:'+call.id))row.callsAnswered++;
          const battle=battleCueFor(world,pilot);
          if(battle?.id&&once(row,'battle:'+battle.id))row.battlesMarked++;
          if(battle?.id&&battleIntercept(pilot)&&once(row,'follow:'+battle.id))row.battlesFollowed++;
        }
        row.was={systemId,docked,course,down,receipt};
        if(row.seconds>=LINE_SECONDS){due.push(line(row));blank(row);}
      }
      for(const [id,row] of pilots)if(!here.has(id)){if(row.seconds>=30)due.push(line(row));pilots.delete(id);}
      const room=Math.max(0,MOST_LINES-written);written+=due.length;
      return due.slice(0,room);
    },
  };
}

// Hail flood (chapter 4.4 `glassed`; engine item 6b). The effect `{type:'hailBurst', systemId, lines:[{speaker,text}], spacing}` queues up to
// MAX_BURST_LINES short hails, `spacing` seconds apart, to the run's pilots flying in that system. It is one effect, not one event per line:
// the queue lives on the run (`run.hailBursts`, additive, at most MAX_BURSTS) and is drained on the sim clock by stepHailBursts, so a saved
// run resumes mid-burst. Each line is a normal engine hail (announceMissionHail), so it reaches the comms log too. The effect's receipt
// makes it fire once; a retry forgets the receipt (retry-reset.mjs) so a second failure floods again. Line ids carry a run-wide serial so
// the comms log, which drops repeated ids, still writes the second flood.
import {announceMissionHail} from './mission-hail-post.mjs';

export const MAX_BURST_LINES=8;
export const MAX_BURSTS=2;
const finite=value=>Number.isFinite(value)?value:0;

export function startHailBurst(run,effect,receipt){
  const list=run.hailBursts??=[];
  if(list.some(burst=>burst.id===receipt))return;
  run.hailBurstSerial=finite(run.hailBurstSerial)+1;
  list.push({id:receipt,serial:run.hailBurstSerial,node:run.node,systemId:effect.systemId,spacing:effect.spacing,wait:0,next:0,
    lines:effect.lines.slice(0,MAX_BURST_LINES).map(line=>({speaker:line.speaker,text:line.text}))});
  while(list.length>MAX_BURSTS)list.shift();
}

// Called once per mission tick. `online` are the run's connected pilots; `systemOf(pilot)` is their system id. One bad burst never stops the others.
export function stepHailBursts(run,dt,online,systemOf,now){
  if(!run.hailBursts?.length)return;
  for(const burst of run.hailBursts){
    try{
      burst.wait=finite(burst.wait)-dt;
      while(burst.wait<=0&&burst.next<burst.lines.length){
        const line=burst.lines[burst.next],audience=online.filter(pilot=>!pilot.docked&&!pilot.jump&&!pilot.disabled&&!pilot.trainingRecoverySeconds&&systemOf(pilot)===burst.systemId);
        announceMissionHail(run,'burst:'+burst.serial+':'+burst.next,line.speaker,line.text,burst.systemId,audience,now);
        burst.next++;burst.wait+=burst.spacing;
      }
    }catch(error){console.error('hail burst failed',error?.message);burst.next=burst.lines.length;}
  }
  run.hailBursts=run.hailBursts.filter(burst=>burst.next<burst.lines.length);
}

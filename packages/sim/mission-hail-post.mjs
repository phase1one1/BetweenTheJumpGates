import {createHash} from 'node:crypto';
import {readSeconds,TURN_SECONDS} from './hail-turns.mjs';
import {heardBy} from './radio-silence.mjs';

// Engine-raised hail delivery, moved out of mission-hails.mjs so mission-scenarios.mjs can post hails without an import cycle (code moved unchanged).
// How long a flight hail stays deliverable and on screen (it can be dismissed sooner). Every hail also goes to the comms log.
export const hailVisibleMs=20000;
export const sessionDigest=id=>createHash('sha256').update(id).digest('hex');

// Engine-raised transmission (not authored in a node): delivered to the given pilots in the same way as a node hail.
// `lifetimeMs` is how long the hail stays deliverable (default hailVisibleMs). `now` is always the real time, so pruning never drops other live hails.
// urgent: the client shows the line ahead of ordinary ones waiting in its queue (mission-hail-queue.mjs).
// automatic: the engine wrote it (a ward's own report, a cutter that turns), so it stands under a story line until that has been read.
// lamp, ships: what still reaches a pilot while the step's radio is dead (radio-silence.mjs). A line nobody can hear then is never sent.
export function announceMissionHail(run,id,speaker,text,systemId,pilots,now=Date.now(),lifetimeMs=hailVisibleMs,{urgent=false,logOnly=false,automatic=false,lamp=false,ships}={}){
  const heard=heardBy(run,systemId,pilots,{lamp,ships});
  if(heard.silent&&!heard.pilots.length)return;
  (run.hailEvents??=[]).push({id:run.id+':'+id,speaker,text,systemId,expiresAt:now+lifetimeMs,audience:heard.pilots.map(p=>sessionDigest(p.id)),...(heard.silent&&{heard:true}),...(lamp===true&&{lamp:true}),...(urgent===true&&{urgent:true}),...(logOnly===true&&{logOnly:true}),...(automatic===true&&{automatic:true})});
  run.hailEvents=run.hailEvents.filter(event=>event.expiresAt>now).slice(-8);
}
/** Seconds until a line sent now is on top of the hail box: the lines before it keep their turn. */
export const radioBusyFor=(run,now)=>Math.max(0,...(run.hailEvents??[]).filter(event=>event.expiresAt>now&&!event.logOnly)
  .map(event=>(Math.min(now,event.expiresAt-hailVisibleMs)-now)/1000+Math.min(TURN_SECONDS,readSeconds(event.text))));

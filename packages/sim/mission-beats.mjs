// Mission beats (cinematic finales, owner 2026-12-05): an encounter event may carry `beat:{focus:'<group>',seconds:3..8,cue,line}`;
// Gate-arrival shots may last up to 30 seconds. Impact shots allow up to 18 seconds for the strike and reactor breakup.
// When the event fires the run records the beat, and every pilot of the run in that system gets it in `snapshot.missionBeats`, so the
// client can frame the showcase (look at the focus group, play a cue, show one line). Presentation only: a beat never changes the sim.
// A node may also ask for a quiet view, `quiet:{systemId, position}`: one held beat for as long as the run stays on quiet nodes. The HUD and
// labels fade, hails stay, the camera looks from behind the pilot's ship to `position`, and the pilot can still fly.
// Wire shape per seat: {id,focus:{entityIds,x,y,z},seconds,cue:'critical'|'triumph'|null,line:{speaker,text}|null,camera?,continues?,hold?,expiresAt}.
import {findMissionEntities,missionPilotKey} from './mission-scenarios.mjs';
import {locate} from './regional.mjs';
import {sessionDigest} from './mission-hail-post.mjs';
import {simNow} from './sim-random.mjs';

export const BEAT_CUES=Object.freeze(['critical','triumph']);
export const BEAT_SECONDS=Object.freeze({min:3,max:8});
const KEEP=4,GRACE_MS=1500;// the beat stays deliverable for its length plus a little slack for a slow packet
const finite=n=>Number.isFinite(n);
const HOLD_SECONDS=5;// a held beat is renewed with every packet, and ends this long after the last one

// The group's centre: mean of its live ships (destroyed ones too when none live, so a death beat still frames the wreck).
function centreOf(ships){
  const pool=ships.filter(s=>finite(s.x)&&finite(s.y)&&finite(s.z));
  if(!pool.length)return null;
  return [pool.reduce((a,s)=>a+s.x,0)/pool.length,pool.reduce((a,s)=>a+s.y,0)/pool.length,pool.reduce((a,s)=>a+s.z,0)/pool.length];
}
const live=ship=>!ship.destroyed&&ship.hull>0&&!ship.missionDeparted;

export function recordMissionBeat(run,eventId,beat,systemId,pilots,region,now=Date.now()){
  const ships=run.groups?.[beat.focus]?findMissionEntities(region,run,beat.focus):[],at=beat.position??centreOf(ships.filter(live))??centreOf(ships)??[0,0,0];
  const record={id:run.id+':'+run.node+':beat:'+eventId,systemId,focus:beat.focus,seconds:beat.seconds,cue:beat.cue??null,line:beat.line?{speaker:beat.line.speaker,text:beat.line.text}:null,at,
    ...(beat.position&&{fixed:true}),...(beat.sequence&&{sequence:run.id+':'+run.node+':sequence:'+beat.sequence}),
    ...(beat.camera&&{camera:beat.camera}),expiresAt:now+beat.seconds*1000+GRACE_MS,audience:pilots.map(p=>sessionDigest(p.id))};
  if(beat.camera==='impact'){
    // A reserve group may contain several ships. Track only the actual
    // interceptor, then keep the camera at the impact point after its loss.
    const prefix=run.id+':'+run.node+':event:'+eventId+':';
    const strike=run.scriptedStrikes?.find(row=>row.id.startsWith(prefix)&&ships.some(ship=>ship.id===row.victim));
    if(strike){record.victim=strike.victim;record.at=strike.target;}
  }
  (run.beatEvents??=[]).push(record);
  run.beatEvents=run.beatEvents.filter(item=>item.expiresAt>now).slice(-KEEP);
  return record;
}

export function missionBeatsFor(region,pilot,now=simNow(region)){
  const world=locate(region,pilot?.id);if(!world||pilot.docked||pilot.jump||pilot.disabled||region.missionOnline&&!region.missionOnline.has(missionPilotKey(pilot)))return [];
  const digest=sessionDigest(pilot.id),out=[];
  for(const run of region.missionGraph?.runs??[]){
    if(!run.members?.some(m=>m.id===missionPilotKey(pilot)))continue;
    const quiet=run.stage==='active'?run.definitionSnapshot?.nodes?.[run.node]?.quiet:undefined;
    if(quiet?.systemId===world.systemId)out.push({id:run.id+':quiet',hold:true,camera:'watch',focus:{entityIds:[],x:quiet.position[0],y:quiet.position[1],z:quiet.position[2]},
      seconds:HOLD_SECONDS,cue:null,line:null,expiresAt:now+HOLD_SECONDS*1000});
    if(!run.beatEvents?.length)continue;
    for(const beat of run.beatEvents){
      if(beat.expiresAt<=now||beat.systemId!==world.systemId||!beat.audience.includes(digest))continue;
      const ships=!beat.fixed&&run.groups?.[beat.focus]?findMissionEntities(region,run,beat.focus).filter(s=>live(s)&&(!beat.victim||s.id===beat.victim)):[];
      const centre=centreOf(ships)??beat.at;
      if(!centre.every(finite))continue;
      // Only an immediate continuation on this same shot can suppress its fade.
      const continues=run.definitionSnapshot?.nodes?.[run.node]?.events?.some(next=>
        next.afterBeat&&next.after===0&&next.trigger.kind==='elapsed'&&!next.stage&&!next.when&&!next.unless&&
        next.beat?.focus===beat.focus&&next.beat.camera===beat.camera&&beat.id===run.id+':'+run.node+':beat:'+next.following);
      out.push({id:beat.id,focus:{entityIds:beat.victim?[String(beat.victim)]:ships.map(s=>String(s.id)).slice(0,12),x:centre[0],y:centre[1],z:centre[2]},seconds:beat.seconds,cue:beat.cue,line:beat.line,
        ...(beat.sequence&&{sequence:beat.sequence}),...(continues&&{continues:true}),...(beat.camera&&{camera:beat.camera}),expiresAt:beat.expiresAt});
    }
  }
  return out.slice(-KEEP);
}

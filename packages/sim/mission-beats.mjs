// Mission beats (cinematic finales, owner 2026-12-05): an encounter event may carry `beat:{focus:'<group>',seconds:3..8,cue,line}`;
// Impact shots allow up to 18 seconds for the strike and reactor breakup.
// When the event fires the run records the beat, and every pilot of the run in that system gets it in `snapshot.missionBeats`, so the
// client can frame the showcase (look at the focus group, play a cue, show one line). Presentation only: a beat never changes the sim.
// A node may also ask for a quiet view, `quiet:{systemId, position}`: one held beat for as long as the run stays on quiet nodes. The HUD and
// labels fade, hails stay, the camera looks from behind the pilot's ship to `position`, and the pilot can still fly.
// A framed shot (`camera:'frame'`, rules in node-presentation.mjs) shows every ship of its groups and, if given, a place. `label:true` writes the
// names of the focus ships beside them while the beat or its line lasts.
// Wire shape per seat: {id,focus:{entityIds,x,y,z},seconds,cue:'critical'|'triumph'|null,line:{speaker,text}|null,camera?,frame?,label?,continues?,arrival?,hold?,expiresAt}.
// `continues`: another shot follows at once, so the view does not go back to the pilot in between. `arrival`: it shows a group coming through the gate (music).
import {findMissionEntities,missionPilotKey} from './mission-scenarios.mjs';
import {locate} from './regional.mjs';
import {sessionDigest} from './mission-hail-post.mjs';
import {simNow} from './sim-random.mjs';
import {wardGateSeconds} from './ward-gate.mjs';
import {testMissionPredicate} from './mission-predicates.mjs';

export const BEAT_CUES=Object.freeze(['critical','triumph']);
export const BEAT_SECONDS=Object.freeze({min:3,max:8});
const FRAME_SHIPS=24,LABELS=4;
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

// What the camera needs of a framed shot besides the ships.
const frameOf=beat=>({...(beat.from!==undefined&&{from:beat.from}),...(beat.position&&{place:beat.position,radius:beat.radius}),...(beat.withPilot&&{withPilot:true})});
const sameView=(a,b)=>a.focus===b.focus&&a.camera===b.camera&&(a.camera!=='frame'||JSON.stringify([a.with,frameOf(a)])===JSON.stringify([b.with,frameOf(b)]));

const JOIN_SECONDS=.3;// shots no further apart than this are one scene
// When an event is due, in seconds from the last moment that nobody can time in advance: the start of the step, a group at the gate, a pilot who has to come near.
function dueOf(event,events,depth=0){
  const before=event.following&&depth<24?events.find(row=>row.id===event.following):null;
  if(event.trigger.kind==='gateArrival')return {from:'gate:'+event.trigger.group,at:(event.trigger.phase==='emerged'?wardGateSeconds:0)+event.after};
  if(event.trigger.kind!=='elapsed'||event.trigger.since||event.stage||event.following&&!before)return {from:event.id,at:0};
  if(!before)return {from:'',at:event.after};
  const due=dueOf(before,events,depth+1);return {from:due.from,at:due.at+(event.afterBeat?before.beat.seconds:0)+event.after};
}
// Does another shot of this step start as this one ends?
function followedAtOnce(region,run,own,events){
  if(!own?.beat)return false;
  const due=dueOf(own,events),end=due.at+own.beat.seconds,fired=id=>run.receipts?.includes(run.id+':'+run.node+':event:'+id);
  return events.some(next=>{
    if(next===own||!next.beat||fired(next.id)||next.unless&&fired(next.unless)||!(own.beat.camera&&next.beat.camera||sameView(next.beat,own.beat)))return false;
    const at=dueOf(next,events);
    return at.from===due.from&&at.at>due.at&&at.at<=end+JOIN_SECONDS&&(!next.when||testMissionPredicate(next.when,region.missionGraph,run));
  });
}

// Runs saved before 2026-12-28 may hold the old gate camera; it is a framed shot now.
const cameraOf=beat=>beat.camera==='gate-arrival'?{...beat,camera:'frame',from:'side'}:beat;

export function recordMissionBeat(run,eventId,authored,systemId,pilots,region,now=Date.now()){
  const beat=cameraOf(authored);
  const ships=run.groups?.[beat.focus]?findMissionEntities(region,run,beat.focus):[];
  // A shot with nothing to say of ships that have all left would frame the empty place where they were.
  if(!beat.line&&!beat.position&&ships.length&&ships.every(ship=>ship.missionDeparted))return;
  const at=beat.position??centreOf(ships.filter(live))??centreOf(ships)??[0,0,0];
  const record={id:run.id+':'+run.node+':beat:'+eventId,systemId,focus:beat.focus,seconds:beat.seconds,cue:beat.cue??null,line:beat.line?{speaker:beat.line.speaker,text:beat.line.text}:null,at,
    ...(beat.position&&beat.camera!=='frame'&&{fixed:true}),...(beat.camera==='frame'&&{frame:frameOf(beat),...(beat.with&&{with:beat.with})}),...(beat.label&&{label:true}),...(beat.sequence&&{sequence:run.id+':'+run.node+':sequence:'+beat.sequence}),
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
      const company=(beat.with??[]).filter(group=>run.groups?.[group]?.systemId===world.systemId).flatMap(group=>findMissionEntities(region,run,group).filter(live));
      const centre=centreOf(ships)??beat.at;
      if(!centre.every(finite))continue;
      const events=run.definitionSnapshot?.nodes?.[run.node]?.events,own=events?.find(event=>beat.id===run.id+':'+run.node+':beat:'+event.id);
      const continues=followedAtOnce(region,run,own,events);
      out.push({id:beat.id,focus:{entityIds:beat.victim?[String(beat.victim)]:ships.map(s=>String(s.id)).slice(0,beat.frame?FRAME_SHIPS:12),x:centre[0],y:centre[1],z:centre[2]},seconds:beat.seconds,cue:beat.cue,line:beat.line,
        ...(beat.sequence&&{sequence:beat.sequence}),...(continues&&{continues:true}),...(own?.trigger.kind==='gateArrival'&&{arrival:true}),...(beat.camera&&{camera:beat.camera}),...(beat.frame&&{frame:{...beat.frame,...(company.length&&{company:company.map(s=>String(s.id)).slice(0,Math.max(0,FRAME_SHIPS-ships.length))})}}),...(beat.label&&{label:ships.map(s=>String(s.id)).slice(0,LABELS)}),expiresAt:beat.expiresAt});
    }
  }
  return out.slice(-KEEP);
}

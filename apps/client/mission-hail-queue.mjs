// Mission radio messages are ephemeral session-scoped events, and the hail box follows the events, not a timer (owner 2026-12-05,
// after 2.3's battle lines played a minute late from a timed queue):
// - a hail is eligible the moment its event arrives; keep up to MAX_LINES live candidates so a repeat snapshot cannot
//   displace a more important flight transmission, and an older one drops off when a newer arrives;
// - each line leaves when its event expires on the server (expiresAt), also when the server ends it early; the pilot can close the box; nothing
//   waits in a queue to play later;
// - a dock, a jump or a lost ship ends what was on the screen: it belonged to the place the pilot has left, and it does not come back. An event
//   that arrives while the box cannot show does so once it can, if it is still live and the server still sends it (the pilot is there to hear it).
// Every hail is also in the comms log. Snapshot repeats never replay a heard event.
import {readSeconds,TURN_SECONDS} from '../../packages/sim/hail-turns.mjs';
export const MAX_LINES=3;
/**
 * Which of the live lines stand under the newest one in the box (owner 2026-12-05: "so none is missed"). A line that another one came over
 * stays, smaller, until there has been time to read it: a word takes 0.4 s, and no line leaves in under 4 s. `now` is in milliseconds.
 *
 * `lead(lines, now)` picks the line on top. Lines take turns in the order they came, so two in the same instant do not bury each other: the one on
 * top keeps its place while it is being read, SHORT_TURN_MS at least and TURN_MS at most, or SHORT_TURN_MS when more than one is waiting. The
 * ones behind it stand under it at once, so nothing is held back unseen, and none waits longer than a few seconds. An urgent line goes over an
 * ordinary one at once. A line the engine wrote by itself (`automatic`) waits until the story line has been read, however long that takes.
 * A line has the top once: after a shot, a scene or a jump took the box away, it comes back only if there has not been time to read it.
 */
export const TURN_MS=TURN_SECONDS*1000,SHORT_TURN_MS=4000;
export function createEarlierLines(){
  const from=new Map(),up=new Map();let top;
  const note=(lines,now)=>{for(const {id} of lines)if(!from.has(id)){from.set(id,now);if(from.size>64)from.delete(from.keys().next().value);}};
  const unread=(line,now)=>now-from.get(line.id)<readSeconds(line.text)*1000;
  const earlier=(lines,current,now)=>{
    note(lines,now);
    return lines.filter(line=>line.id!==current?.id&&!isBattleHail(line)&&unread(line,now));
  };
  earlier.lead=(lines,now)=>{
    note(lines,now);
    const story=lines.filter(line=>!isBattleHail(line)),current=story.find(line=>line.id===top),waiting=story.filter(line=>!up.has(line.id));
    const next=waiting.find(line=>line.urgent)??waiting.find(line=>!line.automatic)??waiting[0];
    if(next&&(!current||mayFollow(current,next,waiting.length,now))){
      up.set(top=next.id,now);if(up.size>64)up.delete(up.keys().next().value);
      return next;
    }
    if(current)return current;
    const back=story.findLast(line=>unread(line,now));top=back?.id;
    return back;
  };
  function mayFollow(current,next,waiting,now){
    if(next.urgent&&!current.urgent||current.automatic&&!next.automatic)return true;
    const shown=now-up.get(current.id);
    if(shown<SHORT_TURN_MS)return false;// however long it stood under another line first: nobody reads one that is on top for a moment
    if(!unread(current,now))return true;
    return !(next.automatic&&!next.urgent)&&shown>=(waiting>1||next.urgent?SHORT_TURN_MS:TURN_MS);
  }
  return earlier;
}
const battlePhase=/^(battle-.+)-(open|chatter-(\d+)|help|ack|thanks|closed)$/;
const chatterLine=line=>isBattleHail(line)&&battlePhase.exec(line.id)?.[3]!==undefined;
const significantBattleEvents=new Set(['open','help','thanks','closed','incoming','reinforce','loss','victory','rescue','retreat','critical']);

export function isBattleHail(line){
  return line.channel?line.channel==='battle':line.id.startsWith('battle-');
}

function permitted(line,preference){
  if(!isBattleHail(line)||preference==='full')return true;
  if(preference==='off')return false;
  const phase=battlePhase.exec(line.id)?.[2];
  return line.urgent||significantBattleEvents.has(phase)||significantBattleEvents.has(line.event);
}

// Only the HUD drops superseded phases. Comms still receives every event.
function currentBattlePhases(lines){
  if(lines.length<2)return lines;
  const ranks={open:0,help:2,ack:3,thanks:4,closed:4},latest=new Map();
  const phases=lines.map(line=>{
    const match=isBattleHail(line)&&battlePhase.exec(line.id);
    if(!match)return null;
    const [,battle,kind,sequence]=match,rank=sequence?1+Number(sequence)/100:ranks[kind];
    latest.set(battle,Math.max(latest.get(battle)??0,rank));
    return {battle,rank};
  });
  return lines.filter((_,i)=>!phases[i]||phases[i].rank===latest.get(phases[i].battle));
}

function limitLines(lines,preferUrgent=false){
  if(lines.length<=MAX_LINES)return lines;
  const ranked=lines.map((line,i)=>({i,chatter:chatterLine(line),urgent:preferUrgent&&line.urgent}));
  const keep=new Set(ranked.sort((a,b)=>(a.chatter-b.chatter)||(b.urgent-a.urgent)||(b.i-a.i))
    .slice(0,MAX_LINES).map(row=>row.i));
  return lines.filter((_,i)=>keep.has(i));
}

export function createMissionHailQueue({wallNow=()=>Date.now(),storage}={}){
  if(storage===undefined)try{storage=globalThis.sessionStorage;}catch{}
  const heard=new Set();let current,pending,deferred,scope,key;
  function remember(id,expiresAt){
    heard.add(id);if(heard.size>256)heard.delete(heard.values().next().value);
    if(!key)return;
    try{const rows=JSON.parse(storage?.getItem(key)??'[]');const valid=Array.isArray(rows)?rows.filter(row=>row && typeof row.id==='string' && row.until>wallNow()):[];valid.push({id,until:expiresAt});storage?.setItem(key,JSON.stringify(valid.slice(-256)));}catch{}
  }
  const live=lines=>lines?.filter(line=>line.expiresAt>wallNow());
  const merge=(lines,arrived,preference)=>limitLines(currentBattlePhases([...(live(lines)??[]).filter(line=>permitted(line,preference)),...arrived]));
  const view=lines=>{
    const last=lines.at(-1);
    return {id:last.id,speaker:last.speaker,text:last.text,lines:lines.map(({id,speaker,text,urgent,faction,event,channel,automatic,lamp})=>({
      id,speaker,text,...(lamp&&{lamp}),...(urgent&&{urgent}),...(automatic&&{automatic}),...(faction&&{faction}),...(event&&{event}),...(channel&&{channel}),
    }))};
  };
  return {
    setIdentity({worldId,pilotId}={}){
      const next=typeof worldId==='string'&&typeof pilotId==='string'&&worldId&&pilotId?JSON.stringify([worldId,pilotId]):null;
      if(next===scope)return;scope=next;key=scope?'epsilon.mission-hails.v1:'+scope:undefined;heard.clear();current=pending=deferred=undefined;
      try{const rows=JSON.parse(storage?.getItem(key)??'[]');if(Array.isArray(rows))for(const row of rows.slice(-256))if(typeof row?.id==='string'&&row.until>wallNow())heard.add(row.id);}catch{}
    },
    update(events,canShow=true,dialogue=false,preference='full'){
      // Subtitle exchanges temporarily own presentation, never the comms
      // log. Don't persist a hidden line as heard across a reconnect.
      if(!canShow)current=undefined;
      let arrived=live(deferred)??[];
      const seen=new Set(arrived.map(line=>line.id));
      const ends=new Map((Array.isArray(events)?events:[]).filter(event=>event&&Number.isFinite(event.expiresAt)).map(event=>[event.id,event.expiresAt]));
      for(const line of [...arrived,...current??[],...pending??[]])if(ends.get(line.id)<line.expiresAt)line.expiresAt=ends.get(line.id);
      arrived=live(arrived);
      for(const event of Array.isArray(events)?events:[]){
        if(!event || typeof event.id!=='string' || !event.id || heard.has(event.id) || seen.has(event.id) || typeof event.speaker!=='string' || typeof event.text!=='string' || !Number.isFinite(event.expiresAt) || event.expiresAt<=wallNow())continue;
        seen.add(event.id);
        arrived.push({id:event.id,speaker:event.speaker,text:event.text,expiresAt:event.expiresAt,urgent:event.urgent===true,
          faction:event.faction,event:event.event,channel:event.channel,automatic:event.automatic===true,...(event.lamp===true&&{lamp:true})});
      }
      if(!dialogue)for(const line of arrived)remember(line.id,line.expiresAt);
      // Keep other transmissions ahead of ambient chatter. Within a
      // snapshot, urgent and then newer arrivals get the remaining space.
      arrived=limitLines(currentBattlePhases(arrived.filter(line=>permitted(line,preference))),true);
      if(dialogue){deferred=arrived;return {message:undefined,started:false};}
      deferred=undefined;
      let started=false;
      if(canShow&&pending){current=merge(pending.filter(line=>ends.has(line.id)),arrived,preference);pending=undefined;started=current.length>0;}
      else if(arrived.length){if(canShow){current=merge(current,arrived,preference);started=current.some(line=>arrived.includes(line));}else pending=merge(pending,arrived,preference);}
      current=live(current)?.filter(line=>permitted(line,preference));if(!current?.length)current=undefined;
      return {message:canShow&&current?view(current):undefined,started};
    },
    // The pilot closed the visible hail: it stays heard (never replayed); the next event shows as it arrives.
    dismiss(){current=undefined;},
    reset(){current=pending=deferred=undefined;},
  };
}

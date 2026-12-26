// Mission radio messages are ephemeral session-scoped events, and the hail box follows the events, not a timer (owner 2026-12-05,
// after 2.3's battle lines played a minute late from a timed queue):
// - a hail is eligible the moment its event arrives; keep up to MAX_LINES live candidates so a repeat snapshot cannot
//   displace a more important flight transmission, and an older one drops off when a newer arrives;
// - each line leaves when its event expires on the server (expiresAt), also when the server ends it early; the pilot can close the box; nothing
//   waits in a queue to play later;
// - events heard while the box cannot show (docked, jumping) show once it can, if they are still live.
// Every hail is also in the comms log. Snapshot repeats never replay a heard event.
export const MAX_LINES=3;
/**
 * Which of the live lines stand under the newest one in the box (owner 2026-12-05: "so none is missed"). A line that another one came over
 * stays, smaller, until there has been time to read it: a word takes 0.4 s, and no line leaves in under 4 s. `now` is in milliseconds.
 */
export function createEarlierLines(){
  const from=new Map();
  return (lines,current,now)=>{
    for(const {id} of lines)if(!from.has(id)){from.set(id,now);if(from.size>64)from.delete(from.keys().next().value);}
    return lines.filter(line=>line.id!==current?.id&&!isBattleHail(line)&&now-from.get(line.id)<Math.max(4,line.text.split(/\s+/).length*.4)*1000);
  };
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
    return {id:last.id,speaker:last.speaker,text:last.text,lines:lines.map(({id,speaker,text,urgent,faction,event,channel})=>({
      id,speaker,text,...(urgent&&{urgent}),...(faction&&{faction}),...(event&&{event}),...(channel&&{channel}),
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
      let arrived=live(deferred)??[];
      const seen=new Set(arrived.map(line=>line.id));
      const ends=new Map((Array.isArray(events)?events:[]).filter(event=>event&&Number.isFinite(event.expiresAt)).map(event=>[event.id,event.expiresAt]));
      for(const line of [...arrived,...current??[],...pending??[]])if(ends.get(line.id)<line.expiresAt)line.expiresAt=ends.get(line.id);
      arrived=live(arrived);
      for(const event of Array.isArray(events)?events:[]){
        if(!event || typeof event.id!=='string' || !event.id || heard.has(event.id) || seen.has(event.id) || typeof event.speaker!=='string' || typeof event.text!=='string' || !Number.isFinite(event.expiresAt) || event.expiresAt<=wallNow())continue;
        seen.add(event.id);
        arrived.push({id:event.id,speaker:event.speaker,text:event.text,expiresAt:event.expiresAt,urgent:event.urgent===true,
          faction:event.faction,event:event.event,channel:event.channel});
      }
      if(!dialogue)for(const line of arrived)remember(line.id,line.expiresAt);
      // Keep other transmissions ahead of ambient chatter. Within a
      // snapshot, urgent and then newer arrivals get the remaining space.
      arrived=limitLines(currentBattlePhases(arrived.filter(line=>permitted(line,preference))),true);
      if(dialogue){deferred=arrived;return {message:undefined,started:false};}
      deferred=undefined;
      let started=false;
      if(canShow&&pending){current=merge(pending,arrived,preference);pending=undefined;started=current.length>0;}
      else if(arrived.length){if(canShow){current=merge(current,arrived,preference);started=current.some(line=>arrived.includes(line));}else pending=merge(pending,arrived,preference);}
      current=live(current)?.filter(line=>permitted(line,preference));if(!current?.length)current=undefined;
      return {message:canShow&&current?view(current):undefined,started};
    },
    // The pilot closed the visible hail: it stays heard (never replayed); the next event shows as it arrives.
    dismiss(){current=undefined;},
    reset(){current=pending=deferred=undefined;},
  };
}

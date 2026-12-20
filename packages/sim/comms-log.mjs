// Per-pilot comms log: the last 40 hails, parley lines and node voices a pilot received, so a transmission that fades after a
// few seconds (or arrives while the pilot is docked or away) can still be read. Personal and in memory only: it is not saved,
// not shared with wingmates and not part of the campaign record, so a host restart starts an empty log.
export const commsLogLimit=40;
const clean=(value,max)=>String(value??'').replace(/\p{Cc}/gu,' ').trim().slice(0,max);

export function createCommsLog({now=()=>Date.now()}={}){
  const logs=new Map();// pilot key -> {seq,entries:[{n,id,t,systemId,speaker,text,kind}]}
  const own=key=>{let log=logs.get(key);if(!log){log={seq:0,entries:[]};logs.set(key,log);}return log;};
  return {
    // Adds one entry unless an entry with the same id is already in the last 40. Returns the entry, or null when ignored.
    record(key,{id,systemId,speaker,text,kind='hail'}){
      const who=clean(speaker,80),line=clean(text,300);
      if(!key||!who||!line)return null;
      const log=own(key);
      if(id!==undefined&&log.entries.some(entry=>entry.id===id))return null;
      const entry={n:++log.seq,id:id??kind+':'+log.seq,t:now(),systemId:clean(systemId,40),speaker:who,text:line,kind};
      log.entries.push(entry);
      if(log.entries.length>commsLogLimit)log.entries.splice(0,log.entries.length-commsLogLimit);
      return entry;
    },
    // Owner-only view: oldest first, with the sequence number the client uses for its unread count.
    view(key){const log=logs.get(key);return {seq:log?.seq??0,entries:(log?.entries??[]).map(entry=>({...entry}))};},
    // Cheap change key: bumps once per recorded entry, so a replicator can skip building the view while it is unchanged.
    seq:key=>logs.get(key)?.seq??0,
    forget(key){logs.delete(key);},
  };
}

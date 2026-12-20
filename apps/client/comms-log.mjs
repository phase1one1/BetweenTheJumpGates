// Pure helpers for the Comms log panel. The server sends {seq,entries:[{n,id,t,systemId,speaker,text,kind}]} to this pilot only,
// and only when it changes; the client keeps the last value it received. `n` rises by one per entry, so the unread count is
// the number of entries newer than the last one the pilot looked at.
import {formatVoice} from '../../packages/sim/node-voices.mjs';

export function acceptCommsLog(previous,incoming){
  if(!incoming||!Array.isArray(incoming.entries)||!Number.isFinite(incoming.seq))return previous??{seq:0,entries:[]};
  return {seq:incoming.seq,entries:incoming.entries.filter(entry=>entry&&Number.isFinite(entry.n)&&typeof entry.speaker==='string'&&typeof entry.text==='string').slice(-40)};
}
export const unreadCount=(log,readThrough=0)=>(log?.entries??[]).filter(entry=>entry.n>readThrough).length;
export const latestEntry=log=>log?.entries?.at(-1)?.n??0;
export const isBattleOpening=(entry,battle)=>!!battle?.id && entry.kind==='hail' && entry.id===`hail:${battle.id}-open`;
const two=value=>String(value).padStart(2,'0');
// One display row: clock time (UTC, stable across machines), the system name, the speaker (with the canon label split out) and the text.
export function formatCommsEntry(entry,systemNames={}){
  const voice=formatVoice({speaker:entry.speaker,text:entry.text}),date=new Date(entry.t);
  return {n:entry.n,id:entry.id,time:Number.isFinite(entry.t)?two(date.getUTCHours())+':'+two(date.getUTCMinutes()):'',
    place:systemNames[entry.systemId]??entry.systemId??'',speaker:voice?.name??entry.speaker,label:voice?.label??null,text:entry.text,kind:entry.kind};
}
// Newest first, which is how the panel lists them.
export const formatCommsLog=(log,systemNames)=>[...(log?.entries??[])].reverse().map(entry=>formatCommsEntry(entry,systemNames));

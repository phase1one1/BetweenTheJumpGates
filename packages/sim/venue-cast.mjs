// Social areas, phase 1 (owner 2026-12-05): the room is atmosphere, the people are purpose. Of a venue's contacts, only these are
// shown (and clickable) to a pilot:
//   the regular   the one contact flagged `regular:true` (counter or bar owner); always here, passes on rumours
//   up to 3 more  each with a reason: an offer they give ("has work", "wants a word"), a canon speaker in town ("in town"),
//                 (the regular's own tag is "rumours")
// People run out: a canon speaker whose topics are all heard, with no offer, is not here next visit. Everyone else in the room is
// painted background, never clickable. Heard topics live on the account as `venueHeard` (additive, capped). Pure functions over the live state; the projection (mission-system.mjs) calls them.
import {venueResidents} from './mission-venue.mjs';
import {storyRowApplies} from './story-conditions.mjs';
import {venueRumours} from '../../content/systems/venue-rumours.mjs';

export const MAX_OTHERS=3;
export const MAX_HEARD=200;
export const MAX_RUMOURS=3;

export const topicKey=(name,index)=>name+'#'+index;
export const rumourKey=id=>'r:'+id;
export const venueRegular=venue=>venue?.contacts.find(contact=>contact.regular);
const heardSet=account=>new Set(Array.isArray(account?.venueHeard)?account.venueHeard.filter(entry=>typeof entry==='string'):[]);

// The regular's rumours for the live state: most specific first (flag, then the year), at most MAX_RUMOURS.
export function rumoursFor({year,flags,heard=new Set()}){
  const weight=rumour=>rumour.flag?2:1;
  const fits=venueRumours.filter(rumour=>
    (!rumour.years||year>=rumour.years[0]&&year<=rumour.years[1])&&(!rumour.flag||flags?.[rumour.flag]===true)&&(!rumour.notFlag||flags?.[rumour.notFlag]!==true));
  // Unheard rumours come before heard ones; within each, the most specific first (stable in authored order).
  const rank=rumour=>(heard.has(rumourKey(rumour.id))?0:10)+weight(rumour);
  return fits.map((rumour,order)=>({rumour,order})).sort((a,b)=>rank(b.rumour)-rank(a.rumour)||a.order-b.order).slice(0,MAX_RUMOURS)
    .map(({rumour})=>({id:rumour.id,ask:rumour.ask,text:rumour.text,heard:heard.has(rumourKey(rumour.id))}));
}

// Who is in the venue for this pilot. `offerRows` are the projection's offer rows (here, eligible, resident, approach,
// conversation, compactRole); `compactBroker` is the name of the pilot's held-compact broker. Returns
// {cast:[{name,reason?,heard:[topic index]}], rumours:[...]}. Offer givers are always shown (every offer stays reachable).
// `wordReasons` ({name: tag}, from venue-word.mjs) adds the people word of mouth makes matter here, after the offer givers and always shown.
export function venueCastFor(venue,{year,flags,account,offerRows=[],compactBroker,wordReasons={}}={}){
  const heard=heardSet(account),residents=venueResidents(venue,{year,flags}),regular=venueRegular(venue);
  const heardTopics=contact=>contact.topics.flatMap((_,index)=>heard.has(topicKey(contact.name,index))?[index]:[]);
  const unheard=contact=>heardTopics(contact).length<contact.topics.length;
  const reasons=new Map();
  for(const row of offerRows){
    if(!row.here||!row.eligible||!row.resident||reasons.get(row.resident))continue;
    // `busy`: the job is under way, or waits for another to end. Its giver is here, with nothing to offer now.
    reasons.set(row.resident,row.busy?undefined:row.approach==='broker'||row.conversation?'wants a word':'has work');
  }
  if(compactBroker&&!reasons.get(compactBroker))reasons.set(compactBroker,'wants a word');
  const rumours=rumoursFor({year,flags,heard});
  const members=[];
  // `as`: which of the contact's `versions` holds now, by number; the client has the texts and picks that one.
  const versionOf=contact=>contact.versions?.findIndex(version=>storyRowApplies(version.when,{year,flags}))??-1;
  const add=(contact,reason)=>{const as=versionOf(contact);members.push({name:contact.name,...(as>=0&&{as}),...(reason&&{reason}),heard:heardTopics(contact)});};
  if(regular)add(regular,reasons.get(regular.name)??wordReasons[regular.name]??(rumours.some(rumour=>!rumour.heard)||unheard(regular)?'rumours':undefined));
  const others=residents.filter(contact=>contact!==regular);
  const givers=others.filter(contact=>reasons.has(contact.name));
  for(const contact of givers)add(contact,reasons.get(contact.name)??wordReasons[contact.name]);
  // Fill the remaining places (never past MAX_OTHERS in all) with canon speakers in town who still have something to say.
  const wanters=others.filter(contact=>!reasons.has(contact.name)&&wordReasons[contact.name]);
  for(const contact of wanters)add(contact,wordReasons[contact.name]);
  const room=Math.max(0,MAX_OTHERS-givers.length-wanters.length);
  for(const contact of others.filter(contact=>!reasons.has(contact.name)&&!wordReasons[contact.name]&&contact.canon&&unheard(contact)).slice(0,room))add(contact,'in town');
  return {cast:members,rumours:regular?rumours:[]};
}

// The pilot heard a topic: {action:'venueTopic', contact:<name>, topic:<index>} or {…, rumour:<id>}. Every id is range-checked.
// Returns true when a topic was marked (or was already marked).
export function hearTopic(account,venue,order,{year,flags}={}){
  if(!account||!venue||typeof order?.contact!=='string')return false;
  const contact=venueResidents(venue,{year,flags}).find(entry=>entry.name===order.contact);
  if(!contact)return false;
  let key;
  if(order.rumour!==undefined){
    if(contact!==venueRegular(venue)||typeof order.rumour!=='string'||!venueRumours.some(rumour=>rumour.id===order.rumour))return false;
    key=rumourKey(order.rumour);
  }else{
    if(!Number.isSafeInteger(order.topic)||order.topic<0||order.topic>=contact.topics.length)return false;
    key=topicKey(contact.name,order.topic);
  }
  const list=Array.isArray(account.venueHeard)?account.venueHeard.filter(entry=>typeof entry==='string'):[];
  if(!list.includes(key))list.push(key);
  account.venueHeard=list.slice(-MAX_HEARD);
  return true;
}


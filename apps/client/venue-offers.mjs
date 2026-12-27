// E4 (mission design plan 3.4): which offers a pilot docked at a venue is approached with, and which residents "want a word".
// The server projection (missionSystemView) says what is here; this picks how it is shown. Pure, so the port sweep can use it.
//   bar / broker  the person walks up when the venue opens: one approach card with Listen / Not now (a broker only once its gate is met)
//   person        the resident is marked "wants a word" and talking to them opens the offer
// A person who walked up (bar, broker) is also marked, so Not now never loses the offer.
// Compact scenes (owner 2026-11-29) are conversations: only a new signing offer makes its broker "want a word". A holder's break scene
// is not an offer: it is the plain "About the compact" topic of the same person (`compactTopics`), never a badge.
export function venueOffers(model,dismissed=new Set()){
  const here=(model?.offers??[]).filter(row=>row.here&&row.eligible&&row.resident);
  const rows=here.filter(row=>!row.conversation||row.compactRole==='sign');
  const wantsWord=new Map(),compactTopics=new Map();
  for(const row of rows){
    if(!wantsWord.has(row.resident))wantsWord.set(row.resident,[]);
    wantsWord.get(row.resident).push(row);
  }
  for(const row of here)if(row.conversation&&row.compactRole==='break')compactTopics.set(row.resident,row);
  // A holder always has the topic with its broker, even once the one break is spent (then there is no break scene to offer).
  const held=model?.compact?.compact;
  if(held?.broker&&!compactTopics.has(held.broker))compactTopics.set(held.broker,{about:true,by:held.broker});
  const approach=rows.find(row=>(row.approach==='bar'||row.approach==='broker')&&!dismissed.has(row.id));
  return {rows,wantsWord,compactTopics,approach};
}
// The people shown for a venue (social areas phase 1): the projection's `venue.cast` names the regular and at most 3 others, each with
// a reason tag ("has work", "wants a word", "rumours", "in town") and the topics already heard. Only these are clickable; the rest
// of the room is background. `seen` (a Set kept for the visit) fixes the room for the visit: nobody leaves or arrives mid-conversation when
// a topic is heard (only a new offer adds someone); the next visit starts fresh. The regular also tells the rumours of the moment, as extra topics.
// Returns contact copies: {...contact, reason, topics:[{question,answer,heard,rumour?}]}.
const OFFER_TAGS=['has work','wants a word'];
export function venueCast(venue,model,seen=new Set()){
  const info=model?.venue?.cast;
  // No projection yet (or an older server): the residents it names, else only the regular, never the whole room.
  if(!info)return model?.residents?venue.contacts.filter(contact=>model.residents.includes(contact.name)):venue.contacts.filter(contact=>contact.regular);
  const byName=new Map(info.map(member=>[member.name,member]));
  // The room is fixed once you walk in: later changes (a topic just heard frees a place) add nobody, except someone who now has an offer.
  for(const member of info)if(!seen.seeded||member.reason==='has work'||member.reason==='wants a word'||member.reason==='wants to hear it')seen.add(member.name);
  seen.seeded=true;
  // A person keeps the tag they walked in with for the whole visit, even once everything they had to say is heard. Work is different: once the job is
  // taken the giver has none to give, so that tag goes with the offer.
  const tags=seen.tags??=new Map();
  for(const member of info)if(member.reason&&!OFFER_TAGS.includes(member.reason)&&!tags.has(member.name))tags.set(member.name,member.reason);
  const names=[...seen];// insertion order: the roster never reorders while you are here
  return names.map(name=>venue.contacts.find(contact=>contact.name===name)).filter(Boolean).map(written=>{
    const member=byName.get(written.name),heard=new Set(member?.heard??[]);
    // The role, greeting and topics this person has at this point of the story (`as`, packages/sim/venue-cast.mjs).
    const {role,greeting,topics:exchanges}=written.versions?.[member?.as]??written,contact={...written,role,greeting,topics:exchanges};
    const topics=contact.topics.map((topic,index)=>({...topic,index,heard:heard.has(index)}));
    if(contact.regular)for(const rumour of model.venue.rumours??[])topics.push({question:rumour.ask,answer:rumour.text,rumour:rumour.id,heard:rumour.heard});
    return {...contact,...((member?.reason??tags.get(contact.name))&&{reason:member?.reason??tags.get(contact.name)}),topics};
  });
}

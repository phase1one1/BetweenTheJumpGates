// E4 (mission design plan 3.4): who is in a venue, and who offers which mission. Uses the venue residents and `assignments` that
// content/systems/social-venues.mjs already defines, plus canon speakers that are resident in the current year.
import {portById} from './port-services.mjs';
import {canonSpeakerById} from './canon-speakers.mjs';
import {assignmentContact} from '../../content/systems/social-venues.mjs';
import {offerOf} from './mission-offers.mjs';
import {accessZoneById} from './consequences.mjs';
import {plainLine} from './plain-line.mjs';
import {storyRowApplies} from './story-conditions.mjs';

// A venue contact with `canon: <speaker id>` is a resident only while that speaker is registered for the year, the speaker's
// `untilFlag` canon milestone has not happened (or his `back` window is open after it), and none of the speaker's `away` rows applies ({requires, unless}: gone from one
// story flag until another). A world that never got the first flag has the speaker in as usual.
function canonPresent(id,year,flags){
  const speaker=canonSpeakerById(id);
  return !!speaker&&year>=speaker.years.from&&year<=speaker.years.to&&(!(speaker.untilFlag&&flags?.[speaker.untilFlag]===true)||!!speaker.back&&storyRowApplies(speaker.back,{year,flags}))&&
    !speaker.away?.some(row=>storyRowApplies(row,{year,flags}));
}
export const venueResidents=(venue,{year,flags}={})=>venue.contacts.filter(contact=>!contact.canon||canonPresent(contact.canon,year,flags));

const category={campaign:'story',arc:'side',contract:'contract',compact:'story'};
// The resident who gives this offer: the person named in `by`, else the one assigned to the mission or its category, else the
// first ordinary resident, so every offer is reachable from its venue.
export function offerResident(venue,definition,context){
  const residents=venueResidents(venue,context),offer=offerOf(definition);
  return residents.find(contact=>contact.name===offer.by)??assignmentContact({contacts:residents},definition.id,category[definition.kind])??residents.find(contact=>!contact.canon);
}

export const venueOf=portId=>portById.get(portId)?.services.bar?.venue;

// "Zack Allan, Blue Sector at Babylon 5": the person the mission names as its contact, and where to find them, never the mission. A broker keeps
// to himself until he speaks, and an offer made by somebody other than the contact stays a stranger: "Someone in the Zócalo at Babylon 5 wants a word."
// So does one whose contact is not in the venue at this moment ({year, flags}): somebody else passes the work on.
function namedContact(definition,moment){
  const offer=offerOf(definition),name=definition.contact?.name;
  if(offer.approach==='broker'||!name||name!==offer.by)return undefined;
  const contact=moment&&venueOf(offer.portId)?.contacts.find(row=>row.name===name);
  return contact?.canon&&!canonPresent(contact.canon,moment.year,moment.flags)?undefined:name;
}
// Why they want to see the pilot: the job as the offer card words it, else the start of its situation. Only for a contact who is named.
export const leadReason=(definition,moment)=>namedContact(definition,moment)&&(definition.brief?.job||plainLine(definition.premise))||undefined;
export function leadText(definition,moment){
  const offer=offerOf(definition),port=portById.get(offer.portId);
  // A zone is named by its access label ("the Blue Sector"); an unregistered zone id is shown as written.
  const zone=offer.zone&&(accessZoneById(offer.systemId,offer.zone)?.label??offer.zone);
  const name=zone??port?.services.bar?.name??'bar',contact=namedContact(definition,moment);
  if(contact)return contact+', '+name+' at '+(port?.name??offer.portId);
  const place=/^(the |Command$)/i.test(name)?name:'the '+name;
  return offer.approach==='broker'?'Someone is asking after you in '+place+' at '+(port?.name??offer.portId)+'.':'Someone in '+place+' at '+(port?.name??offer.portId)+' wants a word.';
}

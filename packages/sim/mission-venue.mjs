// E4 (mission design plan 3.4): who is in a venue, and who offers which mission. Uses the venue residents and `assignments` that
// content/systems/social-venues.mjs already defines, plus canon speakers that are resident in the current year.
import {portById} from './port-services.mjs';
import {canonSpeakerById} from './canon-speakers.mjs';
import {assignmentContact} from '../../content/systems/social-venues.mjs';
import {offerOf} from './mission-offers.mjs';
import {accessZoneById} from './consequences.mjs';

// A venue contact with `canon: <speaker id>` is a resident only while that speaker is registered for the year and the
// speaker's `untilFlag` canon milestone has not happened.
function canonPresent(id,year,flags){
  const speaker=canonSpeakerById(id);
  return !!speaker&&year>=speaker.years.from&&year<=speaker.years.to&&!(speaker.untilFlag&&flags?.[speaker.untilFlag]===true);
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

// "Someone in the Zócalo at Babylon 5 wants a word." Names the place, never the mission.
export function leadText(definition){
  const offer=offerOf(definition),port=portById.get(offer.portId);
  // A zone is named by its access label ("the Blue Sector"); an unregistered zone id is shown as written.
  const zone=offer.zone&&(accessZoneById(offer.systemId,offer.zone)?.label??offer.zone);
  const name=zone??port?.services.bar?.name??'bar',place=/^the /i.test(name)?name:'the '+name;
  return offer.approach==='broker'?'Someone is asking after you in '+place+' at '+(port?.name??offer.portId)+'.':'Someone in '+place+' at '+(port?.name??offer.portId)+' wants a word.';
}

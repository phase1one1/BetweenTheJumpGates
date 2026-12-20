// Word of mouth: the catalogue, where each regular lives, and the predicate context. Shared by venue-word, venue-tips and the settle tick.
import {portById} from './port-services.mjs';
import {whereIs} from './venue-word-where.mjs';
export {whereIs};
import {testMissionPredicate} from './mission-predicates.mjs';
import {personalWithPull} from './pull.mjs';
import {venueResidents} from './mission-venue.mjs';
import {venueWord,wordThreads,primers,reactions,tipLines,leadLines,wordAbout,wordTruth} from '../../content/systems/venue-word.mjs';

export const defaultWordCatalogue=Object.freeze({venueWord,wordThreads,primers,reactions,tipLines,leadLines,wordAbout,wordTruth});
// A test may set `region.wordCatalogue` to a small fixture of the same shape.
export const catalogueOf=region=>region?.wordCatalogue??defaultWordCatalogue;
export const pieceOf=(cat,id)=>cat.venueWord.find(piece=>piece.id===id);

// The pilot is docked at a venue: {portId,systemId,venue,residents:Set of names}.
export function hereOf(pilot,state){
  const port=pilot?.docked&&portById.get(pilot.portId),venue=port?.services?.bar?.venue;
  if(!venue)return undefined;
  return {portId:port.id,systemId:port.systemId,venue,residents:new Set(venueResidents(venue,{year:state.year,flags:state.flags}).map(contact=>contact.name))};
}
// Where a piece can be heard now: its berth, while it is current and the person who has it is in. Undefined otherwise.
export function heardAt(piece,state,account){
  const where=whereIs(piece.from),venue=where&&portById.get(where.portId)?.services?.bar?.venue;
  if(!venue||!fits(piece,state,account)||!venueResidents(venue,{year:state.year,flags:state.flags}).some(contact=>contact.name===piece.from))return undefined;
  return {systemId:where.systemId,portId:where.portId};
}
const ctxOf=account=>({standing:account.missionStanding??{},personal:personalWithPull(account),groups:{},cargo:{}});
export const holds=(test,state,account)=>!test||testMissionPredicate(test,state,ctxOf(account));
export const inYears=(item,year)=>!item.years||year>=item.years[0]&&year<=item.years[1];
// Does this piece, primer or reaction apply right now (years, `when`, not past `until`)?
export const fits=(item,state,account)=>inYears(item,state.year)&&holds(item.when,state,account)&&!(item.until&&holds(item.until,state,account));
// "Centauri man" and "Centauri woman" are one people; a people without its own tip set speaks as the League, then as a human.
export const speciesKey=contact=>{const key=String(contact?.species??'human').toLowerCase();return key.startsWith('centauri')?'centauri':key;};
export const tipSetFor=(cat,contact)=>cat.tipLines?.[speciesKey(contact)]??cat.tipLines?.league??cat.tipLines?.human??{};

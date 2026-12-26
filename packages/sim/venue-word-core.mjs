// Word of mouth: the catalogue, where each regular lives, and the predicate context. Shared by venue-word, venue-tips and the settle tick.
import {portById} from './port-services.mjs';
import {whereIs} from './venue-word-where.mjs';
export {whereIs};
import {testMissionPredicate} from './mission-predicates.mjs';
import {personalWithPull} from './pull.mjs';
import {venueResidents} from './mission-venue.mjs';
import {roadClosed} from './hidden-road.mjs';
import {venueWord,wordThreads,primers,reactions,tipLines,leadLines,wordAbout,wordTruth} from '../../content/systems/venue-word.mjs';

import {cases} from '../../content/systems/word/cases/index.mjs';

export const defaultWordCatalogue=Object.freeze({venueWord,wordThreads,primers,reactions,tipLines,leadLines,wordAbout,wordTruth,cases});
// A test may set `region.wordCatalogue` to a small fixture of the same shape.
export const catalogueOf=region=>region?.wordCatalogue??defaultWordCatalogue;
// The clues of the gossip cases (venue-case.mjs) as pieces of news nobody buys: heard, held and pointed at like the rest, until their case is solved.
const clueLists=new WeakMap();
export function cluesOf(cat){
  if(!cat.cases?.length)return [];
  let list=clueLists.get(cat.cases);
  if(!list)clueLists.set(cat.cases,list=cat.cases.flatMap(entry=>(entry.clues??[]).map(({words,when,rethink:_rethink,...clue})=>{
    const tests=[entry.opens,when].filter(Boolean);
    return {...clue,text:words,case:entry.id,years:entry.years,...(tests.length&&{when:{all:tests}}),until:{case:{id:entry.id,is:'solved'}}};
  })));
  return list;
}
/** Every {case:{id,is,to?}} found anywhere in a value: the inner specs. */
export function caseUses(value,out=[]){
  if(Array.isArray(value)){for(const item of value)caseUses(item,out);return out;}
  if(!value||typeof value!=='object')return out;
  if(value.case&&typeof value.case==='object'&&typeof value.case.id==='string')out.push(value.case);
  for(const child of Object.values(value))caseUses(child,out);
  return out;
}
/** Everything a person can be asked about: the news, then the clues. */
export const piecesOf=cat=>cat.cases?.length?[...cat.venueWord,...cluesOf(cat)]:cat.venueWord;
export const pieceOf=(cat,id)=>cat.venueWord.find(piece=>piece.id===id)??cluesOf(cat).find(clue=>clue.id===id);
/** The few words another person uses to point at it. */
export const aboutOf=(cat,piece)=>piece.about??cat.wordAbout?.[piece.id];

// The pilot is docked at a venue: {portId,systemId,venue,residents:Set of names}.
export function hereOf(pilot,state){
  const port=pilot?.docked&&portById.get(pilot.portId),venue=port?.services?.bar?.venue;
  if(!venue)return undefined;
  // `closed`: those who are in, but no longer talk to this pilot (hidden-road.mjs): name -> what they say. They are not among the `residents` here,
  // so nothing can be heard from them or told to them. Their missions stay on offer.
  const present=venueResidents(venue,{year:state.year,flags:state.flags}).map(contact=>contact.name),shut=roadClosed(pilot.account);
  return {portId:port.id,systemId:port.systemId,venue,residents:new Set(present.filter(name=>!shut.has(name))),closed:new Map([...shut].filter(([name])=>present.includes(name)))};
}
// Where a piece can be heard now: its berth, while it is current and the person who has it is in. Undefined otherwise.
export function heardAt(piece,state,account){
  const where=whereIs(piece.from),venue=where&&portById.get(where.portId)?.services?.bar?.venue;
  if(!venue||roadClosed(account).has(piece.from)||!fits(piece,state,account)||!venueResidents(venue,{year:state.year,flags:state.flags}).some(contact=>contact.name===piece.from))return undefined;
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

// Word of mouth, who to ask next (owner 2026-12-19): a regular with nothing new of their own names the nearest person who has word the pilot
// has not heard, and any regular shows what they are waiting to hear. Worked out from the live state on each view; nothing is saved.
import {portById} from './port-services.mjs';
import {systemNames} from './galaxy-sortie.mjs';
import {distances} from './fleet-transport.mjs';
import {pieceOf,piecesOf,aboutOf,whereIs,heardAt} from './venue-word-core.mjs';

export const LEAD_PLACEHOLDERS=Object.freeze(['person','port','system','about']);
export const MAX_SEEKS=2;
const fill=(line,values)=>line.replace(/\{(\w+)\}/g,(whole,key)=>values[key]??whole);

// `attempt(id,fn)` guards each piece, as everywhere in the word view. `openFor(piece)` lists the takers open for it now.
// Returns {lead?:{from,line,name,place,system,systemId,portId,hops}, seeks?:[{from,about,credits?,settle?,name?,place?,system,systemId,portId?,hops}]}.
export function regularLeads(region,pilot,state,cat,here,word,regular,{quiet,openFor,attempt}){
  const account=pilot.account,routes=distances(region,account,here.systemId),about=cat.wordAbout??{};
  // Where an unheard piece can be heard now, or undefined: the speaker is in, the word is current, the pilot may travel there.
  const source=piece=>{
    const where=whereIs(piece.from),hops=where&&routes.get(where.systemId),port=where&&portById.get(where.portId);
    if(hops===undefined||where.portId===here.portId||word.held[piece.id]||!heardAt(piece,state,account))return undefined;
    return {id:piece.id,name:piece.from,place:port.name,system:systemNames[where.systemId]??where.systemId,systemId:where.systemId,portId:where.portId,hops};
  };
  const nearest=list=>list.filter(Boolean).sort((a,b)=>a.hops-b.hops||a.id.localeCompare(b.id))[0];
  const card=({id:_id,...row})=>row;

  const seeks=[],sought=new Set();
  for(const piece of cat.venueWord)attempt('seek:'+piece.id,()=>{
    const entry=word.held[piece.id];
    if(!piece.tell?.some(taker=>taker.to===regular.name)||!about[piece.id]||entry&&(entry.told!==undefined||entry.settled!==false))return;
    const taker=openFor(piece).find(row=>row.to===regular.name);if(!taker)return;
    const partner=piece.conflict&&pieceOf(cat,piece.conflict),unheard=nearest([source(piece),partner&&source(partner)]);
    const proof=piece.settle?.systemId,both=entry&&(!partner||word.held[partner.id]);
    const at=unheard??(both&&routes.has(proof)?{id:piece.id,settle:true,system:systemNames[proof]??proof,systemId:proof,hops:routes.get(proof)}:undefined);
    if(!at)return;
    sought.add(piece.id);if(partner)sought.add(partner.id);
    seeks.push({from:regular.name,about:partner?cat.wordTruth?.[piece.id]??about[piece.id]:about[piece.id],...(taker.credits&&{credits:taker.credits}),...card(at)});
  });
  seeks.sort((a,b)=>a.hops-b.hops||a.about.localeCompare(b.about));

  const line=cat.leadLines?.[regular.name];let lead;
  if(quiet&&line){
    const to=nearest(piecesOf(cat).map(piece=>aboutOf(cat,piece)&&!sought.has(piece.id)?attempt('lead:'+piece.id,()=>source(piece)):undefined));
    if(to)lead={from:regular.name,line:fill(line,{person:to.name,port:to.place,system:to.system,about:aboutOf(cat,pieceOf(cat,to.id))}),...card(to)};
  }
  return {...(lead&&{lead}),...(seeks.length&&{seeks:seeks.slice(0,MAX_SEEKS)})};
}

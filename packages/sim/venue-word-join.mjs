// Word of mouth: the Journal gets ids and state from the server (venue-word.mjs wordJournal) and joins them here with the authored catalogue,
// so the text never rides in a snapshot. Pure. Ids the catalogue does not know (an older or newer save) are skipped.
import {portById} from './port-services.mjs';
import {systemNames} from './galaxy-sortie.mjs';
import {whereIs} from './venue-word-where.mjs';

/** Where a person sits: {name,systemId,portId,place:"port, system"}, or only {name}. The Journal's cases use it too. */
export const place=name=>{
  const where=whereIs(name),port=where&&portById.get(where.portId);
  return where?{name,systemId:where.systemId,portId:where.portId,place:(port?.name??where.portId)+', '+(systemNames[where.systemId]??where.systemId)}:{name};
};
export function joinWordJournal(slim,cat){
  if(!slim)return undefined;
  const chapterNow=(slim.year??2258)-2257,pieces=new Map(cat.venueWord.map(piece=>[piece.id,piece])),heldIds=slim.held??{};
  const held=[];
  for(const piece of cat.venueWord){
    const entry=heldIds[piece.id];if(!entry)continue;
    const partner=piece.conflict&&pieces.get(piece.conflict),open=entry.o??[];
    held.push({id:piece.id,title:piece.title,note:piece.note,from:place(piece.from),...(piece.careful&&{careful:piece.careful}),
      ...(entry.to!==undefined?{told:place(entry.to)}:{wants:open.map(place),...(open.length>1&&{closes:true}),...(piece.tell?.length&&!open.length&&!entry.u&&{quiet:true})}),
      ...(partner&&{conflict:{id:partner.id,title:partner.title,heard:!!heldIds[partner.id],settled:!entry.u,...(!heldIds[partner.id]&&(entry.g?{lost:true}:{other:place(partner.from)})),
        proof:{systemId:piece.settle?.systemId,system:systemNames[piece.settle?.systemId]??piece.settle?.systemId},...(!entry.u&&{result:piece.settle?.note,truth:entry.t===1})}})});
  }
  const threads=cat.wordThreads.map(thread=>({id:thread.id,title:thread.title,chapters:thread.chapters.map(row=>{
    const mine=cat.venueWord.filter(piece=>piece.thread===thread.id&&piece.chapter===row.chapter),got=mine.filter(piece=>heldIds[piece.id]);
    const state=slim.threads?.[thread.id+':'+row.chapter],open=state?.o??[];
    return {chapter:row.chapter,intro:row.intro,current:row.chapter===chapterNow,found:got.map(piece=>({id:piece.id,title:piece.title,note:piece.note})),left:mine.length-got.length,
      ...(state&&{complete:true,...(state.to?{told:place(state.to),done:row.done}:{wants:open.map(place),...(open.length>1&&{closes:true}),...(!open.length&&{quiet:true})})})};
  }).filter(row=>row.found.length||row.current)})).filter(thread=>thread.chapters.length);
  const whos=cat.primers.filter(primer=>(slim.primers??[]).includes(primer.id)).map(primer=>({id:primer.id,title:primer.title,from:primer.from,text:primer.text}));
  return {held,threads,whos,...(slim.tip&&{tip:slim.tip})};
}

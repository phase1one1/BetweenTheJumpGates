// Pure formatting for the pilot screen Contacts list (faction consequences P2). No DOM.
// Packet shape (state.pilotContacts, this pilot only):
//   {unresolved:n, list:[{id,name,band:'hostile'|'wary'|'neutral'|'friendly'|'trusted',debt:-1|0|1,home:{systemId,portId,label},available,hint?:'warming'|'cooling'|'N to go for their next request'}]}
// Standing is always written as words; nothing here depends on colour.
export const bandLabels=Object.freeze({hostile:'Hostile',wary:'Wary',neutral:'Neutral',friendly:'Friendly',trusted:'Trusted'});
export const relationshipLabels=Object.freeze({wary:'Wary',acquainted:'Acquainted',recommended:'Recommended',trusted:'Trusted'});
const opportunityState={available:'Available',requirements:'Requirements not met',owned:'Already owned',unavailable:'Unavailable'};
export function relationshipOpportunities(relationship){
  if(!Array.isArray(relationship?.opportunities))return [];
  return relationship.opportunities.filter(row=>typeof row?.id==='string' && text(row.label) &&
    ['work','license','outfit'].includes(row.kind) && Object.hasOwn(opportunityState,row.state)).map(row=>({
      id:row.id,kind:row.kind,label:text(row.label),state:row.state,status:opportunityState[row.state],
      reason:typeof row.reason==='string'?row.reason.replace(/\p{Cc}/gu,' ').trim().slice(0,180):'',destination:text(row.destination),systemId:typeof row.systemId==='string'?row.systemId:undefined,
      portId:typeof row.portId==='string'?row.portId:undefined
    }));
}
export function opportunityAction(row,{docked,systemId,portId}={}){
  if(row.state!=='available'||!row.systemId||!row.portId)return;
  if(docked&&systemId===row.systemId&&portId===row.portId){
    if(row.kind==='license')return 'apply';
    if(row.kind==='outfit')return 'outfitter';
    return 'venue';
  }
  return 'plot';
}
export const emptyContactsText='No contacts yet. People you help or cross will remember you.';
const text=value=>typeof value==='string'?value.replace(/\p{Cc}/gu,' ').trim().slice(0,80):'';

// A packet without the field means "unchanged": keep the last good value. A malformed packet is ignored too.
export function mergeContacts(previous,packet,{previousId,nextId}={}){
  if(previousId!==nextId)previous=undefined;
  return packet&&typeof packet==='object'&&Array.isArray(packet.list)?packet:previous;
}
export function debtText(debt){return debt>0?'Owes you':debt<0?'You owe':'';}
export function contactRows(view){
  if(!view||!Array.isArray(view.list))return [];
  return view.list.filter(row=>row&&typeof row.id==='string'&&text(row.name)).map(row=>{
    const band=Object.hasOwn(bandLabels,row.band)?row.band:'neutral',debt=Math.sign(Number(row.debt)||0);
    const zone=row.zone&&typeof row.zone==='object'&&text(row.zone.label)&&row.zone.usable===false?text(row.zone.label):'';
    return {id:row.id,name:text(row.name),home:text(row.home?.label),band,trust:bandLabels[band],debt,debtText:debtText(debt),away:row.available===false,
      relationship:Object.hasOwn(relationshipLabels,row.relationship?.band)?relationshipLabels[row.relationship.band]:'',
      opportunities:relationshipOpportunities(row.relationship),hint:text(row.hint),reachableOnlyFrom:zone,zoneReason:zone?text(row.zone.reason):''};
  });
}
// One line per contact, e.g. "New Harbor Exchange, New Harbor · Trust: Trusted · Owes you".
// P3: a contact who stands in a zone the pilot cannot use adds "Reachable only from <zone>" (and why it is closed, if it is).
export function contactDetail(row){
  return [row.home,row.relationship?'Relationship: '+row.relationship:'Trust: '+row.trust+(row.hint?' · '+row.hint:''),row.debtText,row.away?'Not available in this era':'',
    row.reachableOnlyFrom?'Reachable only from '+row.reachableOnlyFrom+(row.zoneReason?' (closed: '+row.zoneReason+')':''):''].filter(Boolean).join(' · ');
}
export function unresolvedText(view){
  const count=contactRows(view).filter(row=>row.debt!==0).length;
  return count?'Unresolved debts: '+count:'';
}
// [name, detail] pairs for the pilot screen's definition list, plus a summary line and the empty text.
export function contactsSection(view){
  const rows=contactRows(view);
  return {rows:rows.map(row=>[row.name,contactDetail(row)]),summary:unresolvedText(view),empty:rows.length?'':emptyContactsText};
}

import {getFittingOutfit} from '../../packages/sim/flight-content.mjs';
import {standingTitle} from '../../packages/sim/faction-standing.mjs';

const signed=n=>n>0?'+'+n:String(n);

export function dealerStanding({name,standing,chance,slots,requisition},choiceCount=0){
  const odds=Math.round(chance*100)+'%';
  const daily=!slots?'unavailable':slots===1?odds+' chance':odds+' each × '+slots+' slots';
  const choice=!requisition?'':choiceCount?' · Requisition · choose one':' · Requisition unavailable today';
  return name+' '+signed(standing)+' · '+standingTitle(standing)+' · Daily rare stock '+daily+choice;
}

export function honorStanding({name,standing,claimed},available){
  if(claimed)return name+' claimed · '+(getFittingOutfit(claimed)?.name??'Unique equipment');
  if(standing<100)return name+' · Available at +100';
  return name+' · '+(available?'Choose one Unique':'Award temporarily unavailable');
}

// Equipment cards use fitting ids. A purchase must retain its own lot id, price and roll.
export function dealerShelf(stock,consignments,locked,sponsorForId){
  const items=[...stock],offers=new Map();
  for(const item of stock){
    const sponsor=sponsorForId(item.id);
    if(sponsor)offers.set(item.id,{sponsor,ribbon:'Faction stock',detail:sponsor});
  }
  const lots=Array.isArray(consignments)?consignments:consignments?[consignments]:[];
  const ids=new Set(stock.map(item=>item.id));
  function append(row,offer){
    const item=getFittingOutfit(row.outfitId);
    if(!item||ids.has(item.id))return;
    ids.add(item.id);
    items.push({...item,...(row.affixes&&{affixes:row.affixes}),price:row.price??item.price});
    offers.set(item.id,offer);
  }
  for(const lot of lots){
    append(lot,{lot,sponsor:lot.factionName,ribbon:lot.honor?'Standing honor':lot.required===90?'Requisition':lot.factionName?'Faction stock':'Daily rare',
      detail:lot.honor??(lot.factionName?lot.factionName+' · '+signed(lot.required):'1 available')});
  }
  for(const {name,standing,required,...row} of locked){
    const gap=required-standing;
    append(row,{locked:true,sponsor:name,ribbon:'Locked',detail:name+' · Need '+signed(required),
      requirement:{met:false,text:name+' standing '+signed(standing)+' / '+signed(required),
        reason:'Gain '+gap+' more '+(gap===1?'point':'points')+' with '+name+' to unlock this equipment.'}});
  }
  const rows=[...offers.values()];
  const factionCount=rows.filter(row=>row.sponsor&&!row.lot?.honor).length;
  const lotCount=rows.filter(row=>row.lot&&!row.lot.honor).length;
  const lockCount=rows.filter(row=>row.locked).length;
  const choiceCount=rows.filter(row=>row.lot?.required===90).length;
  const honors=rows.flatMap(row=>row.lot?.honor?[row.lot]:[]);
  return {items,offers,factionCount,lotCount,lockCount,choiceCount,honors};
}

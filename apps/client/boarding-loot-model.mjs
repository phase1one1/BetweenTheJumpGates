// What the boarding loot screen says, with no DOM (boarding-loot.js draws it). Tiles, the stats card, the reasons a take
// is refused, the "take all" preview, arrow-key movement and the two-press Jettison.
import {itemMass} from '../../packages/sim/outfit-storage.mjs';
import {describePilotFit} from '../../packages/sim/flight-content.mjs';
import {inventoryDisplayName} from '../../packages/sim/catalog-presentation.mjs';
import {cardModel,tileModel,GRADES} from './outfit-card-model.mjs';
import {ammoReserveLimit} from '../../packages/sim/boarding-ammo.mjs';

const kg=new Intl.NumberFormat('en-US',{maximumFractionDigits:1});
export const fmt=value=>kg.format(value);
const EPS=1e-6;
export const APPROACH_REASON='Approach within 100 m of the hull at 12 m/s or slower to transfer.';

// The tile of one outfit, in the Outfitter's tile shape ({id,name,detail,value,rarity,ribbon}), plus its mass.
// The grade is on the name ("Midnight at Proxima · Unique"); the stat line is the main boost, else the first core stat.
export function lootTile(item,pilot){
  const tile=tileModel(item,{pilot,fit:pilot?.loadoutId?describePilotFit(pilot):undefined}),massKg=itemMass(item);
  const name=inventoryDisplayName(item)??tile.name;
  // A weapon always shows its damage per second, on its own line, so the stat line keeps the boost.
  const stat=tile.roll??(tile.weapon?tile.type:tile.figure&&tile.figure.num+(tile.figure.unit??'')+' '+tile.figure.label.toLowerCase());
  return {id:item.id,plainName:name,name:name+(tile.grade==='regular'?'':' · '+GRADES[tile.grade]),grade:tile.grade,rarity:tile.grade,
    detail:stat??'',figure:tile.weapon?tile.figure:undefined,value:fmt(massKg)+' kg',massKg,ribbon:item.prizeCrew?'Prize crew':undefined};
}

// The stat card of an outfit: the Outfitter's card model with the comparison against the fitted gear. An auxiliary part
// has no slot comparison in the model, so one line says what the interface holds now.
export function lootCardModel(item,pilot){
  const model=cardModel(item,{pilot});
  if(!model)return;
  model.price=undefined;
  const account=pilot?.account,held=account?.items?.find(entry=>entry.id===account.installedItemId);
  if(item.category==='auxiliary'&&held&&held.id!==item.id)model.props=[...model.props,'Your auxiliary interface holds '+(inventoryDisplayName(held)??held.name)];
  else if(item.category==='auxiliary'&&!held)model.props=[...model.props,'Your auxiliary interface is empty'];
  return model;
}

// Can this outfit be taken now? {enabled,reason}. The reason is shown on the card next to the disabled button.
export function takeState(item,{ready,storage}){
  const need=itemMass(item);
  if(!ready)return {enabled:false,reason:APPROACH_REASON};
  if(storage.remainingKg+EPS<need)return {enabled:false,reason:'Needs '+fmt(need)+' kg · '+fmt(Math.max(0,storage.remainingKg))+' kg free'};
  return {enabled:true,reason:''};
}

// The cargo row of the prize hold. max is how many units of this good fit the hold; the hold-full note belongs to this row only.
export function cargoState(entry,good,{ready,holdUsed,capacity,quantity}){
  const unit=good?.hold??1,max=Math.max(0,Math.min(entry.quantity,Math.floor((capacity-holdUsed)/unit)));
  const valid=Number.isSafeInteger(quantity)&&quantity>=1&&quantity<=max;
  let note='';
  if(max<1)note='Cargo hold full — jettison cargo to make room.';
  else if(Number.isSafeInteger(quantity)&&quantity>max)note='Only '+max+' will fit.';
  return {max,enabled:ready&&valid,note,full:max<1};
}

// What "Take all that fits" would do, in the server's order: outfits first (each uses the locker's remaining mass), then cargo.
export function takeAllPreview(items,cargo,{ready,storage,holdUsed,capacity,goods,ammo=[],reserve={}}){
  let remaining=storage.remainingKg,outfits=0,outfitKg=0,free=Math.max(0,capacity-holdUsed),units=0;
  for(const item of items){const mass=itemMass(item);if(remaining+EPS>=mass){remaining-=mass;outfitKg+=mass;outfits++;}}
  for(const entry of cargo){
    const unit=goods[entry.commodityId]?.hold??1,quantity=Math.min(entry.quantity,Math.floor(free/unit));
    if(quantity>=1){free-=quantity*unit;units+=quantity*unit;}
  }
  const parts=[];
  if(outfits)parts.push(outfits+(outfits===1?' outfit':' outfits')+' ('+fmt(outfitKg)+' kg)');
  if(units)parts.push(units+(units===1?' hold unit':' hold units')+' of cargo');
  const rounds=ammo.reduce((sum,entry)=>sum+Math.max(0,Math.min(entry.quantity,ammoReserveLimit(entry.ammoId)-(reserve[entry.ammoId]??0))),0);
  if(rounds)parts.push(rounds+(rounds===1?' round':' rounds')+' to reserve');
  return {enabled:ready&&parts.length>0,outfits,cargoUnits:units,
    text:parts.length?'Takes '+(parts.length>1?parts.slice(0,-1).join(', ')+' and '+parts.at(-1):parts[0])+'.':(items.length||cargo.length||ammo.length?'Nothing fits right now.':'Nothing left to take.')};
}

// Arrow-key movement over the tile grid: ids in display order, current id, columns per row. Returns the id to select.
export function moveSelection(ids,current,key,columns=1){
  if(!ids.length)return undefined;
  const at=ids.indexOf(current);
  if(at<0)return ids[0];
  const step=({ArrowRight:1,ArrowLeft:-1,ArrowDown:Math.max(1,columns),ArrowUp:-Math.max(1,columns)})[key];
  if(key==='Home')return ids[0];
  if(key==='End')return ids.at(-1);
  if(step===undefined)return ids[at];
  const next=at+step;
  // Down from the last row stays put; Right from the last tile stays put.
  return next<0||next>=ids.length?ids[at]:ids[next];
}

// Columns of a laid-out grid, from the top offsets of its tiles.
export function columnsOf(tops){
  if(!tops.length)return 1;
  return Math.max(1,tops.filter(top=>Math.abs(top-tops[0])<2).length);
}

// The card shows the hovered tile as a read-only preview, else the selected one. Keys are 'p:<id>', 'o:<id>', 'c:<id>'.
export function shownEntry(keys,{selected,hovered}){
  if(hovered&&keys.includes(hovered))return {key:hovered,preview:hovered!==selected};
  if(selected&&keys.includes(selected))return {key:selected,preview:false};
  return {key:undefined,preview:false};
}

// A selection that has left the manifest (taken, jettisoned) moves to the neighbour that took its place, else the first tile.
export function settleSelection(keys,selected,previousKeys=[]){
  if(selected&&keys.includes(selected))return selected;
  const was=previousKeys.indexOf(selected);
  if(was>=0&&keys.length)return keys[Math.min(was,keys.length-1)];
  return keys[0];
}

// Two-press confirmation: the first press arms an id, the second press on the same id confirms; anything else disarms.
export function twoPress(){
  let armed;
  return {
    get armed(){return armed;},
    press(id){if(armed===id){armed=undefined;return true;}armed=id;return false;},
    reset(){armed=undefined;},
  };
}

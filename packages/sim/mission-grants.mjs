// Effect `{type:'grant', order:{hulls,maxValueCr,change?}}` or `{type:'grant', outfits:[{outfit, grade}]}`: an answer that gives a thing instead of credits.
// Personal: staged for every enrolled pilot beside the standing rows and handed over once, when the mission succeeds.
//   order    a ship order with a choice of hulls (ship-orders.mjs); `change:true` pays back what the chosen ship leaves of its value
//   outfits  1 to 8 ordinary outfits, graded as on a prize list (reward-pool.mjs): no mission gives an Elite Unique (spec 19.2)
//            A row may add `ifOwned:[outfit, …]`: a pilot who already owns the row's prize gets the first of these they lack, of the same grade,
//            and the usual prize when they own them all. Each pilot's own locker counts.
// An item goes into the ship locker, or waits at Babylon 5 with the other rewards to collect when the locker is full.
import {shipChoiceOrderItem} from './ship-orders.mjs';
import {alreadyHas,ownedEquipment} from './reward-draw.mjs';
import {poolItem,poolName,poolProblem} from './reward-pool.mjs';
import {canStore} from './outfit-storage.mjs';

export const GRANT_PORT='station',MAX_GRANT_OUTFITS=8,MAX_GRANT_ALTERNATIVES=6;
const COLLECTED='granted';// the key of a grant row and of the receipt field that names what was handed over

/** Problem text for a `grant` effect, or null. */
export function grantProblem(effect){
  const {order,outfits}=effect;
  if((order===undefined)===(outfits===undefined))return 'a grant is either an order or a list of outfits';
  if(outfits!==undefined)return Array.isArray(outfits)&&outfits.length>0&&outfits.length<=MAX_GRANT_OUTFITS&&outfits.every(rowFits)?null:'a grant needs 1 to '+MAX_GRANT_OUTFITS+' public outfits, Unique at most';
  if(!order||typeof order!=='object'||Object.keys(order).some(key=>!['hulls','maxValueCr','change'].includes(key))||order.change!==undefined&&order.change!==true)return 'a granted order is {hulls, maxValueCr, change}';
  try{shipChoiceOrderItem(order,'check');return null;}catch(error){return error.message;}
}
function rowFits(row){
  const {ifOwned,...prize}=row??{};
  if(prize.hull||poolProblem([{...prize,odds:100}]))return false;
  return ifOwned===undefined||Array.isArray(ifOwned)&&ifOwned.length>0&&ifOwned.length<=MAX_GRANT_ALTERNATIVES&&
    ifOwned.every(outfit=>!poolProblem([{outfit,grade:prize.grade,odds:100}]));
}
export function stageGrant(members,effect){
  for(const member of members)(member.consequences??=[]).push({kind:'grant',...(effect.order?{order:structuredClone(effect.order)}:{outfits:structuredClone(effect.outfits)})});
}
/** What the answer's card says about it. */
export function grantText({order,outfits}){
  if(order)return 'Order for a ship, up to '+order.maxValueCr.toLocaleString('en-US')+' cr'+(order.change?'. You keep the change':'');
  return outfits.map(row=>poolName(row)+(row.ifOwned?' (or one you lack)':'')).join(', ');
}
// What one row of `outfits` gives this pilot, decided when it is handed over. An alternative never repeats another row's own prize.
function prizeFor(pilot,region,{ifOwned,...usual},rows,id){
  const item=poolItem(usual,{id});
  if(!ifOwned)return item;
  const owned=ownedEquipment(pilot,region),taken=rows.map(row=>row.outfit);
  if(!alreadyHas(owned,item))return item;
  return ifOwned.filter(outfit=>!taken.includes(outfit)).map(outfit=>poolItem({outfit,grade:usual.grade},{id})).find(other=>!alreadyHas(owned,other))??item;
}
/** Puts one item in the pilot's locker, or among the rewards waiting at Babylon 5. Returns 'received' or 'waiting'. */
export function handOver(pilot,item,{title,says}){
  const account=pilot.account;
  if(canStore(pilot,item)){(account.items??=[]).push(item);return 'received';}
  waitAtStation(account,item,{title,says});return 'waiting';
}
export function waitAtStation(account,item,{title,says}){
  const ledger=account.rewardLedger??={sequence:0,issued:{},pending:[]};
  const sequence=++ledger.sequence;
  ledger.issued[item.id]=sequence;
  ledger.pending.push({sequence,key:item.id,destination:GRANT_PORT,title,...(says&&{says}),item});
}
/** Hands over what this run's answers staged. Called once, at a successful settlement. Returns the rows for the result screen. */
export function applyGrants(pilot,changes,{runId,title,region}){
  const rows=[];
  for(const [index,change] of (changes??[]).entries()){
    if(change?.kind!=='grant')continue;
    const id='grant-'+runId+'-'+index;
    for(let at=0;at<(change.order?1:change.outfits.length);at++){
      const item=change.order?shipChoiceOrderItem(change.order,id):prizeFor(pilot,region,change.outfits[at],change.outfits,id+'-'+at);
      item.acquisition='Quest reward · '+title;
      rows.push({id:item.id,name:item.name,rarity:item.rarity,category:item.category,status:handOver(pilot,item,{title}),berth:GRANT_PORT});
    }
  }
  return rows;
}
/** Marks a receipt, so that a later repair can tell an answer that was paid in things from one that was paid in credits. */
export const grantMark=rows=>rows.length?{[COLLECTED]:rows.map(row=>row.id)}:{};
export const wasGranted=receipt=>Array.isArray(receipt?.[COLLECTED])&&receipt[COLLECTED].length>0;

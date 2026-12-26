// The end of a chapter, won or lost, gives a unique: one of the designs listed for it, never one the pilot owns. A chapter with no designs
// listed yet owes its unique; the pilot gets it at the next docking at Babylon 5 once there are some. A chapter on the table's `onRecord` list
// is handed over by the campaign record alone (campaign-record.mjs), and only there may a design be an Elite Unique.
// account.chapterUniques: {owed:[chapters], given:[chapters]}. The server hands them out (reward-ledger.mjs grantChapterUniques).
import table from '../../content/loot/chapter-uniques.json' with {type:'json'};
import {ELITE_RARITY,eliteDesign} from './elite-uniques.mjs';
import {eliteInstanceForBase} from './elite-instances.mjs';
import {resetChapterOf} from './pilot-training-resets.mjs';
import {alreadyHas,gradeValue,ownedEquipment} from './reward-draw.mjs';
import {poolItem,poolProblem} from './reward-pool.mjs';
import {locate} from './regional.mjs';

export const chapterUniqueTable=table;
export const CHAPTER_UNIQUE_PORT='station';
const chapter=value=>Number.isInteger(value)&&value>=1&&value<=5;
const list=value=>Array.isArray(value)?value.filter(chapter):[];

/** The item a row gives: {outfit, grade:'Unique'|'Elite Unique', story}. The story line is where the item says it came from. */
export function chapterUniqueItem(row,id){
  const item=row.grade===ELITE_RARITY?eliteInstanceForBase(row.outfit,id):poolItem(row,{id});
  return item&&{...item,acquisition:row.story};
}
function rowProblem(row,elite){
  if(row?.grade===ELITE_RARITY){
    const item=eliteDesign(row.outfit)&&eliteInstanceForBase(row.outfit,'check');
    return !elite?'only a chapter on the onRecord list gives an Elite Unique':!item||item.permit?'no public Elite Unique '+row.outfit:'';
  }
  return row?.grade==='Unique'?poolProblem([{outfit:row.outfit,grade:row.grade,odds:100}]):'grade must be Unique or '+ELITE_RARITY;
}
/** Every problem in one list of designs, as text. `elite`: an Elite Unique may be on it. */
export function uniqueListProblems(rows,{elite=false,seen=new Set()}={}){
  if(!Array.isArray(rows)||!rows.length||rows.length>6)return ['needs 1 to 6 designs'];
  const problems=[];
  for(const row of rows){
    const wrong=rowProblem(row,elite);
    if(wrong)problems.push(wrong);
    if(seen.has(row?.outfit))problems.push(row.outfit+' is listed twice');
    seen.add(row?.outfit);
    if(typeof row?.story!=='string'||!row.story.trim()||row.story.length>160)problems.push(row?.outfit+' needs a story line of at most 160 characters');
  }
  return problems;
}
/** Every problem in a table, as text. */
export function chapterUniqueProblems(data){
  const problems=[],seen=new Set(),chapters=data?.chapters;
  if(!chapters||typeof chapters!=='object'||Array.isArray(chapters))return ['chapters must be an object'];
  const late=data.onRecord===undefined?[]:data.onRecord;
  if(!Array.isArray(late)||!late.every(chapter))problems.push('onRecord must list chapters');
  for(const [key,rows] of Object.entries(chapters)){
    if(!/^[1-5]$/.test(key))problems.push('unknown chapter '+key);
    if(!Array.isArray(rows)||!rows.length||rows.length>6){problems.push('chapter '+key+' needs 1 to 6 designs, or no entry at all');continue;}
    for(const problem of uniqueListProblems(rows,{elite:Array.isArray(late)&&late.includes(Number(key)),seen}))problems.push('chapter '+key+': '+problem);
  }
  return problems;
}
/** Note that this pilot's chapter ended. False when its unique is already owed or given. */
export function oweChapterUnique(account,number){
  if(!account||!chapter(number))return false;
  const owed=list(account.chapterUniques?.owed),given=list(account.chapterUniques?.given);
  if(owed.includes(number)||given.includes(number))return false;
  account.chapterUniques={owed:[...owed,number].sort(),given};
  return true;
}
/** One of these designs, never one the pilot owns; with every one owned, their average value. A `key` pays once per account. Returns
 *  {item, status:'received'|'waiting'}, {credits} or undefined. A gossip case pays with it too (venue-case.mjs). */
export function giveUnique(region,world,pilot,rows,{key,destination,title,all}){
  const account=pilot.account,owned=ownedEquipment(pilot,region);
  const open=rows.filter(row=>!alreadyHas(owned,chapterUniqueItem(row,'check')));
  if(open.length){
    const item=world.sealLoot(pilot,{key,destination,title,designs:open,immediate:true,defer:true});
    return item&&{item,status:account.items?.some(entry=>entry.id===item.id)?'received':'waiting'};
  }
  const credits=Math.round(rows.reduce((sum,entry)=>sum+gradeValue(entry.outfit,'Unique'),0)/rows.length);
  account.credits+=credits;
  account.lootReceipt=all+' You were paid '+credits+' cr instead.';
  return {credits};
}
/** Hand over every owed unique whose chapter has designs. Returns one row each: {chapter, item, status} or, when the pilot owns them all, {chapter, credits}.
 *  A table's `onRecord` chapters stay owed until the campaign record asks for them (`onRecord`, grantChapterUnique). */
export function payChapterUniques(region,world,pilot,designs=table,{onRecord=false}={}){
  const account=pilot.account,done=[];
  for(const number of list(account.chapterUniques?.owed)){
    const rows=designs?.chapters?.[number];
    if(!rows?.length||!onRecord&&designs.onRecord?.includes(number))continue;
    const given=giveUnique(region,world,pilot,rows,{key:'chapter:'+number,destination:CHAPTER_UNIQUE_PORT,title:'Chapter '+number,all:'You own every unique of chapter '+number+'.'});
    const row=given&&{chapter:number,...given};
    account.chapterUniques={owed:list(account.chapterUniques.owed).filter(entry=>entry!==number),given:[...list(account.chapterUniques.given),number].sort()};
    if(row)done.push(row);
  }
  return done;
}
/** A settled run: if it closed a chapter, owe the pilot its unique and pay it at once when there is one. A chapter that pays on the campaign
 *  record gives {chapter, held:true}, so the result can say where it is. Never throws. */
export function settleChapterUnique(region,run,pilot){
  if(region.trainingReplay)return undefined;
  const number=resetChapterOf(run.definitionSnapshot);
  try{
    if(!oweChapterUnique(pilot.account,number))return undefined;
    return locate(region,pilot.id)?.grantChapterUniques?.(pilot).find(row=>row.chapter===number)??(table.onRecord?.includes(number)?{chapter:number,held:true}:undefined);
  }catch(error){console.error('Chapter unique failed:',error?.message??error);return undefined;}
}
/** Hand over the unique of a chapter this pilot is owed, for the screen that closes the campaign. One already given, or never earned (a pilot
 *  who joined after the end), returns undefined, so it is safe to call again. The caller saves with it. Never throws. */
export function grantChapterUnique(region,pilot,number){
  if(region.trainingReplay||!list(pilot.account.chapterUniques?.owed).includes(number))return undefined;
  try{return locate(region,pilot.id)?.grantChapterUniques?.(pilot,{onRecord:true}).find(row=>row.chapter===number);}
  catch(error){console.error('Chapter unique failed:',error?.message??error);return undefined;}
}
/** The unique this chapter gave, as long as the pilot still has it: {id, name, rarity, category, status, prize, chapter} like a prize on a
 *  mission's result, plus `berth` while it waits for room, or status 'bonded' for one put in Bonded Storage. Its key in the ledger is its own, so a found copy is never taken for it. */
export function chapterUniqueOf(account,number){
  const rows=table.chapters[number]??[],from=item=>item&&rows.some(row=>row.story===item.acquisition&&row.outfit===(item.baseOutfitId??item.template));
  const aboard=(account.items??[]).find(from),held=aboard??(account.bondedStorage?.items??[]).find(from),waiting=!held&&account.rewardLedger?.pending?.find(claim=>claim.key==='chapter:'+number);
  const item=held??(waiting?waiting.item:undefined);
  return item?{id:item.id,name:item.name,rarity:item.rarity,category:item.category,status:aboard?'received':held?'bonded':'waiting',...(waiting&&{berth:waiting.destination}),prize:item,chapter:number}:undefined;
}

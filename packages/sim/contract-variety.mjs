// The words of generated contracts: titles, reasons, gangs, captains and ship names from content/missions/contract-variety.json, drawn by
// seed. A port goes through its rows in a fixed order from one posting to the next, so neighbouring postings rarely repeat. Rows that belong
// to this place or this moment of the story come up more often.
import content from '../../content/missions/contract-variety.json' with {type:'json'};
import {storyRowApplies} from './story-conditions.mjs';
import {seedHash,seedRoll,seedShuffle} from './seed-roll.mjs';

export const varietyContent=content;
export const contractFamilies=['shakedown','lair','bounty','strike','convoy','delivery','observation','supply','favour','operation','defence','rival'];
// Keep a step ahead that shares no factor with the list, so every row comes up before any repeats.
const gcd=(a,b)=>b?gcd(b,a%b):a;
function stride(length){
  for(let step=Math.max(1,Math.round(length*.38));step<length;step++)if(gcd(step,length)===1)return step;
  return 1;
}
// What stays the same at a port from one posting to the next, and what each job brings.
const openAt=(row,{culture,year,here,flags})=>(!row.cultures||row.cultures.includes(culture))&&storyRowApplies(row,{year,systemId:here,flags},row.systems?.here??null);
const suits=(row,{site,goods,work,dest})=>(!row.sites||row.sites.includes(site))&&(!row.goods||row.goods.includes(goods))&&
  (!row.systems?.work||row.systems.work.includes(work))&&(!row.systems?.dest||row.systems.dest.includes(dest));
// A row of this place or story moment is worth three general ones, a row of this year or culture two.
const weightOf=row=>row.systems||row.requires||row.unless||row.unlessAny?3:row.cultures||row.minYear!==undefined||row.maxYear!==undefined?2:1;
/** The row a place (`key`: seed, port, family) uses in this epoch. `open` keeps the rows of this place and time, `now` those that suit the job. */
export function pickRow(rows,key,epoch,{open=()=>true,now=()=>true,weight=()=>1}={}){
  // A row of weight 3 stands in the round three times, evenly spread.
  const round=rows.filter(open).flatMap(row=>{const at=seedRoll(key+':'+row.id),copies=weight(row);return Array.from({length:copies},(_,i)=>({row,at:(at+i)/copies}));}).sort((a,b)=>a.at-b.at);
  const start=(Math.max(0,Math.trunc(epoch)||0)*stride(round.length)+seedHash(key)%Math.max(1,round.length));
  for(let i=0;i<round.length;i++){const {row}=round[(start+i)%round.length];if(now(row))return row;}
  return null;
}
/** Text with its {placeholders} filled. An unknown one is a content fault. */
export function fillText(text,values){
  return text.replace(/\{(\w+)\}/g,(whole,name,at)=>{
    const value=values[name];
    if(typeof value!=='string')throw Error('Contract text has no value for '+whole);
    // "the Latchknife crew" at the start of a sentence.
    return at===0||/[.!?] $/.test(text.slice(0,at))?value[0].toUpperCase()+value.slice(1):value;
  });
}
/** The row of a list for this posting. Facts: culture, year, flags, site, goods and the system ids here, work, dest. */
export const contractRow=(rows,{key,epoch,...facts})=>pickRow(rows,key,epoch,{open:row=>openAt(row,facts),now:row=>suits(row,facts),weight:weightOf});
/** What is going on, for someone who does not know the story: {title, text}. The row's own topic, or the one of the issuer's people and time. */
export function contractTopic(id,{culture,year,flags}){
  const own=id??(content.topicByCulture?.[culture]??[]).find(entry=>storyRowApplies(entry,{year,flags}))?.topic,topic=content.topics?.[own];
  return topic?{title:topic.title,text:topic.text}:null;
}
/** {title, premise, job, topic?, cargo?} of a family for this posting, or null. */
export function contractText(family,{key,epoch,values,...facts}){
  const row=contractRow(content.premises[family]??[],{...facts,key:key+':'+family,epoch});
  return row&&{topic:row.topic,title:fillText(row.title,values),premise:fillText(row.premise,values),job:fillText(row.job,values),...(row.cargo&&{cargo:row.cargo})};
}
const gangsAt=({systemId,culture,year})=>content.gangs.filter(gang=>(!gang.cultures||gang.cultures.includes(culture))&&storyRowApplies(gang,{year,systemId}));
/** The gang behind a contract: {id, name, calls, frigates}. Half of the time it is one at home in the work system, if there is any. */
export function contractGang({key,epoch,systemId,...facts}){
  const open=gangsAt({...facts,systemId});
  const local=open.filter(gang=>gang.systems),pool=local.length&&seedRoll(key+':'+epoch+':local')<.5?local:open;
  const gang=pickRow(pool,key+':gang',epoch);
  return gang&&{id:gang.id,name:gang.name,calls:seedShuffle(gang.calls,key+epoch+':calls'),frigates:seedShuffle(gang.frigates,key+epoch+':frigates')};
}
/** The captain who may lead the pack (combat-rank-scaling.mjs decides at which levels). */
export function contractCaptain({key,epoch}){
  return captainCard(pickRow(content.captains,key+':captain',epoch));
}
const captainCard=({name,ship,hook,taunt})=>({name,ship,hook,taunt});
/** Another captain for this posting, none of `taken` (names), or null. */
export const otherCaptain=(key,taken)=>{const open=content.captains.filter(row=>!taken.includes(row.name));return open.length?captainCard(open[seedHash(key+':other')%open.length]):null;};
/** What a captain says to a pilot met before (`last`: the system). */
export const captainAgain=(name,last)=>{const row=content.captains.find(entry=>entry.name===name);return row?.again&&fillText(row.again,{last});};
// A freighter name may say whose ship it is, a line who may speak it. One without a limit suits everyone.
const nameOf=entry=>typeof entry==='string'?entry:entry.name;
const cultureOfName=new Map(Object.values(content.haulers).flat().filter(entry=>entry.culture).map(entry=>[entry.name,entry.culture]));
/** The same gangs and freighters as met in passing (frontier-encounters.mjs): {freighter, calls}. `sample` is one roll 0-1. */
export function passingNames(sample,place){
  const pick=list=>list[Math.floor(sample*list.length)%list.length],names=content.haulers.cargo.map(nameOf).filter(name=>/^MV /.test(name));
  return {freighter:pick(names),calls:pick(gangsAt(place)).calls};
}
/** `count` freighters with their own names, from the people of the route (`cultures`, the issuer's first). A bulk freighter turns up about one time in three. */
export function contractFreighters(key,count,cultures=[]){
  const roll=seedRoll(key+':people'),home=roll<.5?cultures[0]:cultures[Math.floor((roll-.5)*2*cultures.length)]??cultures[0];
  const pool=hull=>{
    const all=seedShuffle(content.haulers[hull],key+':'+hull),own=all.filter(entry=>entry.culture&&entry.culture===home),open=all.filter(entry=>!entry.culture);
    return [...all.filter(entry=>!own.includes(entry)&&!open.includes(entry)),...open,...own].map(nameOf);// taken from the end
  };
  const names={cargo:pool('cargo'),'bulk-freighter':pool('bulk-freighter')};
  return Array.from({length:count},(_,i)=>{
    const hullId=seedRoll(key+':hull:'+i)<.34?'bulk-freighter':'cargo';
    return {hullId,name:names[hullId].pop(),role:'convoy'};
  });
}
/** One line of a kind. `ships` (names) must all be able to say it, `gang` is the raiders' own; their own lines are twice as likely as open ones. */
export function contractLine(kind,key,values={},{ships=[],gang}={}){
  const own=line=>!!(line.cultures||line.gangs);
  const open=content.lines[kind].filter(line=>(!line.cultures||ships.length&&ships.every(name=>line.cultures.includes(cultureOfName.get(name))))&&(!line.gangs||line.gangs.includes(gang)));
  const said=open.filter(own),pool=said.length&&seedRoll(key+':'+kind+':own')<.67?said:open,line=pool[seedHash(key+':'+kind)%pool.length];
  return fillText(typeof line==='string'?line:line.text,values);
}

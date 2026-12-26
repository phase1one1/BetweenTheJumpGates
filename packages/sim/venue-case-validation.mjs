// Content rules for gossip cases (content/systems/word/cases/): called by checkVenueWord with its own `error`, `contact`, `predicate` and
// `unique` checks, so a clue's speaker and a predicate are judged as they are for news.
import {portById} from './port-services.mjs';
import {systemNames} from './galaxy-sortie.mjs';
import {contactById,accessEffectProblem} from './consequences.mjs';
import {venueResidents} from './mission-venue.mjs';
import {whereIs} from './venue-word-where.mjs';
import {uniqueListProblems} from './chapter-uniques.mjs';
import {caseUses} from './venue-word-core.mjs';
import {wordLimits} from './word-state.mjs';

const text=value=>typeof value==='string'&&value.trim().length>0;
const plain=value=>!!value&&typeof value==='object'&&!Array.isArray(value);
const LISTS=['systems','people','clues'];
const has=(line,label)=>text(line)&&text(label)&&new RegExp('(?<![\\p{L}\\p{N}])'+label.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'(?![\\p{L}\\p{N}])','iu').test(line);

/** Who hears an answer to this case: the right one, then the others. */
export const caseListeners=entry=>entry?.answer?.where==='person'?[entry.answer.to,...Array.isArray(entry.answer.listeners)?entry.answer.listeners:[]]:[];
/** Every {case} predicate in a value that names no case, or nobody who hears its answer, as text. */
export function caseUseProblems(value,cases){
  return caseUses(value).flatMap(use=>{
    const entry=cases.find(row=>row?.id===use.id);
    return !entry?["names case '"+use.id+"', which does not exist"]:use.to!==undefined&&!caseListeners(entry).includes(use.to)?["names '"+use.to+"', who hears no answer to case '"+use.id+"'"]:[];
  });
}

export function checkCases(cat,{error,contact,predicate,unique,factions}){
  const pieces=new Map((cat.venueWord??[]).map(piece=>[piece.id,piece]));
  for(const [at,entry] of (cat.cases??[]).entries()){
    const path='cases['+at+']('+entry?.id+')',clues=Array.isArray(entry?.clues)?entry.clues:[],answer=plain(entry?.answer)?entry.answer:{},outcomes=plain(entry?.outcomes)?entry.outcomes:{};
    unique(entry?.id,path);
    for(const key of ['title','question'])if(!text(entry?.[key]))error(path+'.'+key,'is required');
    if(!Number.isInteger(entry?.chapter)||entry.chapter<1||entry.chapter>5)error(path+'.chapter','must be 1 to 5');
    const years=entry?.years,yearsOk=Array.isArray(years)&&years.length===2&&years.every(Number.isInteger)&&years[0]<=years[1];
    if(!yearsOk)error(path+'.years','must be [from,to]');
    predicate(entry?.opens,path+'.opens');
    // ---- somebody who exists and is there in at least one of the case's years ----
    const stands=(name,where)=>{
      contact(name,where,yearsOk?years:undefined);
      const berth=whereIs(name),venue=berth&&portById.get(berth.portId)?.services?.bar?.venue;
      if(!venue||!yearsOk)return;
      let in_=false;for(let year=years[0];year<=years[1];year++)in_||=venueResidents(venue,{year,flags:{}}).some(row=>row.name===name);
      if(!in_)error(where,"'"+name+"' is at no venue in "+years.join('-'));
    };
    // ---- clues ----
    if(clues.length<2||clues.length>8)error(path+'.clues','lists 2 to 8 clues');
    for(const [index,clue] of clues.entries()){
      const here=path+'.clues['+index+']('+clue?.id+')';
      unique(clue?.id,here);
      for(const key of ['from','title','ask','words','note','about','rethink'])if(!text(clue?.[key]))error(here+'.'+key,'is required');
      if(clue?.tell!==undefined)error(here+'.tell','a clue is not for sale');
      predicate(clue?.when,here+'.when');
      if(text(clue?.from))stands(clue.from,here+'.from');
    }
    // An answer that opens with the last clue would tell the pilot that all were found.
    if(!Number.isInteger(entry?.needs)||entry.needs<1||entry.needs>=clues.length)error(path+'.needs','must be a whole number from 1, and fewer than the clues');
    // ---- the answer ----
    const picks=Array.isArray(answer.picks)?answer.picks:[],right=Array.isArray(answer.right)?answer.right:[];
    if(!text(answer.warning))error(path+'.answer.warning','must say what a wrong answer costs');
    if(picks.length<1||picks.length>4)error(path+'.answer.picks','lists 1 to 4 picks');
    if(right.length!==picks.length)error(path+'.answer.right','needs one id for each pick');
    const known=(pick,id)=>pick.from==='systems'?Object.hasOwn(systemNames,id):pick.from==='people'?clues.some(clue=>clue.from===id):pick.from==='clues'?clues.some(clue=>clue.id===id)||pick.threads===true&&!!pieces.get(id)?.thread:Array.isArray(pick.from)&&pick.from.some(option=>option?.id===id);
    const twice=ids=>{const named=ids.filter((id,index)=>id!==null&&picks[index]?.from==='clues');return new Set(named).size!==named.length;};
    if(twice(right))error(path+'.answer.right','names a clue twice');
    const own=picks.filter(pick=>pick?.from==='clues'&&!pick.threads).length;
    if(own>1&&own>entry?.needs)error(path+'.needs','must be at least '+own+': an answer cannot name a clue twice');
    picks.forEach((pick,index)=>{
      const here=path+'.answer.picks['+index+']';
      if(pick?.threads!==undefined&&(pick.threads!==true||pick.from!=='clues'))error(here+'.threads','is true, on a pick from clues, or left out');
      if(!text(pick?.ask))error(here+'.ask','is required');
      if(Array.isArray(pick?.from)){
        if(pick.from.length<3||pick.from.length>24)error(here+'.from','lists 3 to 24 options');
        if(pick.from.some(option=>!text(option?.id)||!text(option?.label)))error(here+'.from','every option needs an id and a label');
        if(new Set(pick.from.map(option=>option?.id)).size!==pick.from.length)error(here+'.from','names an option twice');
      }else if(!LISTS.includes(pick?.from))error(here+'.from','must be '+LISTS.join(', ')+' or a list of options');
      if(right[index]!==undefined&&!known(pick??{},right[index]))error(path+'.answer.right['+index+']',"'"+right[index]+"' cannot be picked there"+(pick?.from==='people'?': the right person has to be a speaker of one of the clues':''));
      const late=pick?.from==='clues'&&pieces.get(right[index])?.years;
      if(late&&yearsOk&&(late[1]<years[0]||late[0]>years[1]))error(path+'.answer.right['+index+']','can no longer be heard in the years of the case');
    });
    const listeners=[answer.to,...Array.isArray(answer.listeners)?answer.listeners:[]];
    if(answer.greeting!==undefined){
      if(!Array.isArray(answer.greeting)||!answer.greeting.length)error(path+'.answer.greeting','lists the people whose own greeting is a clue');
      else for(const name of answer.greeting)if(text(name))stands(name,path+'.answer.greeting');else error(path+'.answer.greeting','needs names');
    }
    if(listeners.length>wordLimits.listeners)error(path+'.answer.listeners','at most '+wordLimits.listeners+' people hear an answer');
    if(answer.where==='person'){
      for(const name of listeners)if(text(name))stands(name,path+'.answer.to');else error(path+'.answer.to','needs the name of the person to tell');
      if(new Set(listeners).size!==listeners.length)error(path+'.answer.listeners','names a person twice');
    }else if(answer.where!=='journal')error(path+'.answer.where','must be journal or person');
    else if(answer.to!==undefined||answer.listeners!==undefined)error(path+'.answer.to','belongs to an answer given to a person');
    // ---- nobody may say it outright: no text names every right pick and no wrong one ----
    const labelOf=(pick,id)=>pick?.from==='systems'?systemNames[id]:pick?.from==='clues'?clues.find(clue=>clue.id===id)?.title??pieces.get(id)?.title:Array.isArray(pick?.from)?pick.from.find(option=>option?.id===id)?.label:id;
    const others=(pick,id)=>(pick?.from==='systems'?Object.keys(systemNames):pick?.from==='people'?clues.map(clue=>clue.from):pick?.from==='clues'?clues.map(clue=>clue.id):Array.isArray(pick?.from)?pick.from.map(option=>option?.id):[]).filter(other=>other!==id);
    const outright=line=>picks.length>0&&right.length===picks.length&&picks.every((pick,index)=>has(line,labelOf(pick,right[index])))&&!picks.some((pick,index)=>others(pick,right[index]).some(id=>!right.includes(id)&&has(line,labelOf(pick,id))));
    const named=picks.some(pick=>pick?.from==='people'||pick?.from==='clues');// a clue may name a person or carry its own title: that is what the pilot weighs
    const lines=[['question',entry?.question],['title',entry?.title],['answer.warning',answer.warning],...['wrong','near'].flatMap(key=>[outcomes[key]??[]].flat().flatMap(row=>[['outcomes.'+key,row?.text],['outcomes.'+key,row?.note]])),
      ...clues.flatMap(clue=>[['clue '+clue?.id+' rethink',clue?.rethink],...(named?[]:['ask','title','words','note','about'].map(key=>['clue '+clue?.id+' '+key,clue?.[key]]))])];
    for(const [where,line] of lines)if(outright(line))error(path+'.'+where,'gives the answer away: it names every right pick and no wrong one');
    // ---- what comes of it ----
    const outcome=(row,here)=>{
      for(const key of ['text','note'])if(!text(row?.[key]))error(here+'.'+key,'is required');
      if(row?.credits!==undefined&&!(Number.isSafeInteger(row.credits)&&row.credits>0))error(here+'.credits','must be a whole number above 0');
      if(row?.standing&&!(factions.includes(row.standing.faction)&&Number.isInteger(row.standing.amount)))error(here+'.standing','needs a known faction and an integer amount');
      if(row?.remember&&!(contactById(row.remember.contactId)&&['+','-'].includes(row.remember.mark)))error(here+'.remember','needs a registered contactId and a mark of + or -');
      if(row?.leak&&!['psiHeat','customs','standing'].some(key=>row.leak[key]))error(here+'.leak','needs psiHeat, customs or standing');
      if(row?.access){const problem=accessEffectProblem({...row.access,grant:true});if(problem)error(here+'.access',problem);}
      if(row?.prize!==undefined)for(const problem of uniqueListProblems(row.prize))error(here+'.prize',problem);
    };
    for(const key of ['right','late','wrong'])outcome(outcomes[key],path+'.outcomes.'+key);
    const near=outcomes.near===undefined?[]:outcomes.near;
    if(!Array.isArray(near))error(path+'.outcomes.near','must be a list');
    else near.forEach((row,index)=>{
      const here=path+'.outcomes.near['+index+']',said=row?.picks??[];
      outcome(row,here);
      if(row?.picks===undefined&&row?.to===undefined)error(here,'needs picks or to');
      if(!Array.isArray(said)||row?.picks!==undefined&&said.length!==picks.length||Array.isArray(said)&&twice(said)||!said.every?.((id,at_)=>id===null||known(picks[at_]??{},id)||picks[at_]?.from==='people'&&!!whereIs(id)))error(here+'.picks','needs one id that can be picked, or null, for each pick');
      else if(row.to!==undefined&&!listeners.includes(row.to))error(here+'.to','is not a listener');
      else if((row.to===undefined||row.to===answer.to)&&said.length===right.length&&said.every((id,at_)=>id===right[at_]))error(here+'.picks',answer.where==='person'&&listeners.length>1&&row.to===undefined?'is the right answer: name the wrong listener in `to`':'is the right answer');
    });
  }
}

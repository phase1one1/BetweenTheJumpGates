// Word of mouth content rules (docs/plans/word-of-mouth.md, "Rules for all seven"). Returns plain problem rows; content-validation.mjs wraps it.
import {canonSpeakerById} from './canon-speakers.mjs';
import {systemNames} from './galaxy-sortie.mjs';
import {contactById} from './consequences.mjs';
import {whereIs,cluesOf,caseUses} from './venue-word-core.mjs';
import {checkCases,caseUseProblems} from './venue-case-validation.mjs';
import {TIP_PLACEHOLDERS,TIP_KINDS} from './venue-tips.mjs';
import {LEAD_PLACEHOLDERS} from './venue-word-leads.mjs';
import {validateMissionPredicate} from './mission-graph.mjs';

const text=value=>typeof value==='string'&&value.trim().length>0;
const PLACEHOLDER=/\{(\w+)\}/g;
const FACTIONS=['earth','narn','centauri','minbari','civilian','drazi','ranger'];

// Every {word:id} / {wordTold:{id}} found anywhere inside a value.
export function wordUses(value,out=new Set()){
  if(Array.isArray(value)){for(const item of value)wordUses(item,out);return out;}
  if(!value||typeof value!=='object')return out;
  if(typeof value.word==='string')out.add(value.word);
  if(value.wordTold&&typeof value.wordTold.id==='string')out.add(value.wordTold.id);
  for(const child of Object.values(value))wordUses(child,out);
  return out;
}
const mentionsWord=value=>wordUses(value).size>0;
const yearsOk=years=>Array.isArray(years)&&years.length===2&&years.every(Number.isInteger)&&years[0]<=years[1];
const plainTest=value=>!!value&&typeof value==='object'&&!Array.isArray(value);
// Every {word:id} and {wordTold:{id,to}} in a value: [id,to?] pairs.
function wordRefs(value,out=[]){
  if(Array.isArray(value)){for(const item of value)wordRefs(item,out);return out;}
  if(!plainTest(value))return out;
  if(typeof value.word==='string')out.push([value.word]);
  if(plainTest(value.wordTold)&&typeof value.wordTold.id==='string')out.push([value.wordTold.id,value.wordTold.to]);
  for(const child of Object.values(value))wordRefs(child,out);
  return out;
}

export function checkVenueWord(cat,{missions=[]}={}){
  const problems=[],error=(path,message)=>problems.push({file:'venue-word',path,message,severity:'error'});
  const ids=new Set(),pieces=new Map((cat.venueWord??[]).map(piece=>[piece.id,piece]));
  const unique=(id,path)=>{if(!text(id))error(path,'needs an id');else if(ids.has(id))error(path,"id '"+id+"' is used twice");ids.add(id);};
  const contact=(name,path,years)=>{
    const where=whereIs(name);
    if(!where){error(path,"'"+name+"' is not exactly one venue contact");return;}
    const canon=where.contact.canon&&canonSpeakerById(where.contact.canon);
    if(canon){
      const span=years??[canon.years.from,canon.years.to];
      if(!years)error(path,"canon contact '"+name+"' speaks only in "+canon.years.from+'-'+canon.years.to+': give the piece years');
      else if(span[0]<canon.years.from||span[1]>canon.years.to)error(path,"canon contact '"+name+"' speaks only in "+canon.years.from+'-'+canon.years.to);
    }
  };
  const taker=(row,path,years)=>{
    if(row?.years!==undefined&&!yearsOk(row.years))error(path+'.years','must be [from,to]');
    for(const key of ['when','until'])if(row?.[key]!==undefined){if(!plainTest(row[key]))error(path+'.'+key,'must be a predicate');else predicate(row[key],path+'.'+key);}
    contact(row?.to,path+'.to',yearsOk(row?.years)?row.years:years);
    for(const key of ['label','wants','reply'])if(!text(row?.[key]))error(path+'.'+key,'is required');
    const rewards=Boolean(row?.credits>0||row?.standing?.faction||row?.remember?.contactId);
    if(!rewards)error(path,'needs at least one reward (credits, standing or remember)');
    if(row?.standing&&!(FACTIONS.includes(row.standing.faction)&&Number.isInteger(row.standing.amount)))error(path+'.standing','needs a known faction and an integer amount');
    if(row?.remember&&!(contactById(row.remember.contactId)&&['+','-'].includes(row.remember.mark)))error(path+'.remember','needs a registered contactId and a mark of + or -');
    if(row?.leak){
      const kinds=['psiHeat','customs','standing'].filter(key=>row.leak[key]);
      if(!kinds.length||!text(row.leak.text))error(path+'.leak','needs psiHeat, customs or standing, and a text that says the cost');
    }
  };
  const threadKeys=new Set((cat.wordThreads??[]).flatMap(thread=>(thread.chapters??[]).map(row=>thread.id+':'+row.chapter)));
  const chapters=new Map((cat.wordThreads??[]).flatMap(thread=>(thread.chapters??[]).map(row=>[thread.id+':'+row.chapter,row])));
  const clues=new Map(cluesOf(cat).map(clue=>[clue.id,clue]));
  // A `when` or `until` must be a predicate the mission engine accepts, and every word it names must be a real piece or thread chapter with that taker.
  const predicate=(test,path)=>{
    if(test===undefined)return;
    try{validateMissionPredicate(test);}catch(caught){if(!/unknown (word|case) |nobody of that name hears /.test(String(caught?.message)))error(path,'is not a valid predicate: '+String(caught?.message).replace(/^Mission configuration: /,''));}
    for(const problem of caseUseProblems(test,cat.cases??[]))error(path,problem);
    for(const [id,to] of wordRefs(test)){
      const target=pieces.get(id)??chapters.get(id)??clues.get(id);
      if(!target)error(path,"names word '"+id+"', which is not a piece or a thread chapter");
      else if(to!==undefined&&!(target.tell??[]).some(row=>row.to===to))error(path,"asks whether '"+id+"' was told to '"+to+"', who is not one of its takers");
    }
  };
  const uses=wordUses(missions.map(mission=>[mission.requirements,mission.nodes??mission.graph?.nodes]));
  for(const id of uses)if(!pieces.has(id)&&!threadKeys.has(id)&&!clues.has(id))error('missions',"a word predicate names '"+id+"', which is not a piece or a thread chapter");
  for(const problem of new Set(caseUseProblems(missions.map(mission=>[mission.requirements,mission.nodes??mission.graph?.nodes]),cat.cases??[])))error('missions','a case predicate '+problem);
  checkCases(cat,{error,contact,predicate,unique,factions:FACTIONS});
  for(const [at,piece] of (cat.venueWord??[]).entries()){
    const path='venueWord['+at+']('+piece?.id+')';
    unique(piece.id,path);
    for(const key of ['title','from','ask','text','why','note'])if(!text(piece[key]))error(path+'.'+key,'is required');
    if(piece.years&&!yearsOk(piece.years))error(path+'.years','must be [from,to]');
    if(piece.until!==undefined&&!plainTest(piece.until))error(path+'.until','must be a predicate');
    predicate(piece.when,path+'.when');predicate(piece.until,path+'.until');
    contact(piece.from,path+'.from',piece.years);
    if(piece.careful!==undefined&&!text(piece.careful))error(path+'.careful','must say why');
    if(piece.askWhy!==undefined&&!text(piece.askWhy))error(path+'.askWhy','must be the question');
    const takers=piece.tell;
    if(takers!==undefined&&(!Array.isArray(takers)||takers.length<1||takers.length>3))error(path+'.tell','lists 1 to 3 takers');
    (Array.isArray(takers)?takers:[]).forEach((row,index)=>taker(row,path+'.tell['+index+']',piece.years));
    if(new Set((takers??[]).map(row=>row.to)).size!==(takers??[]).length)error(path+'.tell','names a taker twice');
    if(!uses.has(piece.id)&&!takers?.length&&!piece.conflict&&!piece.thread)error(path,'has no use: no mission reads it, nobody wants it, it has no conflict and no thread');
    if(piece.conflict){
      const other=pieces.get(piece.conflict);
      if(!other)error(path+'.conflict',"'"+piece.conflict+"' does not exist");
      else{
        if(other.conflict!==piece.id)error(path+'.conflict','must point at each other');
        if((piece.settle?.truth===true)===(other.settle?.truth===true))error(path+'.settle','exactly one half of a conflict has truth:true');
      }
      if(!piece.settle||!systemNames[piece.settle.systemId])error(path+'.settle','needs a known systemId');
      for(const key of ['hail','note'])if(!text(piece.settle?.[key]))error(path+'.settle.'+key,'is required');
    }
    if(piece.thread&&!(cat.wordThreads??[]).some(thread=>thread.id===piece.thread&&thread.chapters.some(row=>row.chapter===piece.chapter)))error(path+'.thread','names a thread chapter that does not exist');
  }
  for(const [at,thread] of (cat.wordThreads??[]).entries()){
    const path='wordThreads['+at+']('+thread?.id+')';
    unique(thread.id,path);
    if(!text(thread.title))error(path+'.title','is required');
    for(const row of thread.chapters??[]){
      const here=path+'.chapter'+row.chapter;
      if(!(cat.venueWord??[]).some(piece=>piece.thread===thread.id&&piece.chapter===row.chapter))error(here,'has no pieces');
      if(!text(row.intro)||!text(row.done))error(here,'needs intro and done text');
      if(row.years!==undefined&&!yearsOk(row.years))error(here+'.years','must be [from,to]');
      if(row.until!==undefined&&!plainTest(row.until))error(here+'.until','must be a predicate');
      predicate(row.until,here+'.until');
      if(!Array.isArray(row.tell)||!row.tell.length||row.tell.length>3)error(here+'.tell','lists 1 to 3 takers');
      (row.tell??[]).forEach((entry,index)=>taker(entry,here+'.tell['+index+']',[2257+row.chapter,2257+row.chapter]));
    }
  }
  for(const [at,primer] of (cat.primers??[]).entries()){
    const path='primers['+at+']('+primer?.id+')';
    unique(primer.id,path);
    for(const key of ['title','from','ask','text'])if(!text(primer[key]))error(path+'.'+key,'is required');
    predicate(primer.when,path+'.when');predicate(primer.until,path+'.until');
    contact(primer.from,path+'.from',primer.years);
  }
  for(const [at,reaction] of (cat.reactions??[]).entries()){
    const path='reactions['+at+']('+reaction?.id+')';
    unique(reaction.id,path);
    if(!text(reaction.text)||!reaction.when)error(path,'needs text and a when');
    if(reaction.years!==undefined&&!yearsOk(reaction.years))error(path+'.years','must be [from,to]');
    if(reaction.until!==undefined&&!plainTest(reaction.until))error(path+'.until','must be a predicate');
    predicate(reaction.when,path+'.when');predicate(reaction.until,path+'.until');
    contact(reaction.from,path+'.from');
  }
  for(const [people,lines] of Object.entries(cat.tipLines??{}))for(const [kind,list] of Object.entries(lines)){
    if(!TIP_KINDS.includes(kind))error('tipLines.'+people+'.'+kind,'unknown tip kind');
    for(const line of list??[])for(const found of line.matchAll(PLACEHOLDER))if(!TIP_PLACEHOLDERS.includes(found[1]))error('tipLines.'+people+'.'+kind,'unknown placeholder {'+found[1]+'}');
  }
  // Who to ask next: every line names a real contact and both the person and the subject; every piece says what it is about.
  if(cat.leadLines){
    for(const [name,line] of Object.entries(cat.leadLines)){
      const path='leadLines.'+name;contact(name,path);
      if(!text(line)||!line.includes('{person}')||!line.includes('{about}'))error(path,'needs {person} and {about}');
      else for(const found of line.matchAll(PLACEHOLDER))if(!LEAD_PLACEHOLDERS.includes(found[1]))error(path,'unknown placeholder {'+found[1]+'}');
    }
    for(const piece of cat.venueWord??[])if(!text(cat.wordAbout?.[piece.id]))error('wordAbout.'+piece.id,'every piece needs a few words on what it is about');
    for(const id of [...Object.keys(cat.wordAbout??{}),...Object.keys(cat.wordTruth??{})])if(!cat.venueWord?.some(piece=>piece.id===id))error('wordAbout.'+id,'names no piece');
  }
  if(cat.venueWord?.length&&!cat.tipLines?.human?.quiet?.length)error('tipLines.human.quiet','a human quiet line is required as the fallback');
  // An answer that a gossip case opens says what is missing while it is locked, and leaves another answer open.
  for(const mission of missions)for(const [nodeId,node] of Object.entries(mission.nodes??mission.graph?.nodes??{})){
    const locked=(node.choices??[]).filter(choice=>caseUses(choice.when).length);
    if(locked.length&&locked.length===node.choices.length)error(mission.id+'.'+nodeId,'one answer must stay open without a case');
    for(const choice of locked)if(!text(choice.requirement))error(mission.id+'.'+nodeId+'.'+choice.id,'an answer locked by a case needs a requirement text');
  }
  // Third answers: a choice that needs word sits on a docked scene (`at`), has a requirement text, and the fork keeps an always-open answer.
  for(const mission of missions){
    for(const [nodeId,node] of Object.entries(mission.nodes??mission.graph?.nodes??{})){
      const gated=(node.choices??[]).filter(choice=>choice.when&&mentionsWord(choice.when));
      if(!gated.length)continue;
      const path=mission.id+'.'+nodeId;
      if(!node.at)error(path,'a word-locked answer belongs on a docked scene (node.at)');
      if(node.choices.length>3)error(path,'at most three answers');
      if(!node.choices.some(choice=>!choice.when||!mentionsWord(choice.when)))error(path,'one answer must stay open without word');
      for(const choice of gated)if(!text(choice.requirement))error(path+'.'+choice.id,'a word-locked answer needs a requirement text');
    }
  }
  return problems;
}

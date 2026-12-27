// Canon speaker registry and the phrase allowlist: signature phrases and pivot lines (Spec 3.5 and 3.6).
// Both files are validated when this module loads; a malformed entry throws, so no content can be built on a bad registry.
//
// Canon policy (spec 3.1, owner 2026-11-27, plan E12): canon characters may speak to and direct the captain, in person or by hail.
// This module and its content test enforce what can be checked mechanically: a registered canon character must be available for
// every year and place in which they speak (others may name them in any later year); an allowlisted verbatim phrase must belong to its own character, be confirmed (not
// verify:true), be in character for the year and sit inside original dialogue; and the captain never speaks a canon line. The
// message-only hail rule, the per-line label, the quotation rule and the per-mission caps were dropped. It does NOT detect unlisted
// series dialogue in general: there is no script corpus in the repository. The test carries a short denylist of well-known lines
// as a tripwire only. Every canon line still needs human review against the series before acceptance.
import speakersData from '../../content/consequences/canon-speakers.json' with {type:'json'};
import phrasesData from '../../content/consequences/canon-phrases.json' with {type:'json'};
import {originalAdaptationLabel} from './psi-heat.mjs';
import {createRegion} from './regional.mjs';

export const canonLabel=originalAdaptationLabel;
export const canonLabelSuffix=' · '+originalAdaptationLabel;
const systems=new Set(createRegion().keys());
const text=(value,max)=>typeof value==='string'&&value.length>0&&value.length<=max&&value===value.trim()&&!/\p{Cc}/u.test(value);
const year=value=>Number.isInteger(value)&&value>=2258&&value<=2262;
const fail=message=>{throw Error('Canon registry: '+message);};
const laterYear=value=>Number.isInteger(value)&&value>2262&&value<=2300;
function exact(value,allowed,label){
  if(!value||typeof value!=='object'||Array.isArray(value))fail('invalid '+label);
  const extra=Object.keys(value).filter(key=>!allowed.includes(key));if(extra.length)fail('unsupported '+label+' fields '+extra.join(','));
  for(const key of allowed)if(!(key in value))fail(label+' is missing '+key);
}

export function validateCanonSpeakers(data){
  exact(data,['version','note','speakers'],'speaker registry');
  if(data.version!==1||!Array.isArray(data.speakers)||!data.speakers.length)fail('speaker registry needs version 1 and entries');
  const ids=new Set(),aliases=new Map();
  for(const entry of data.speakers){
    exact(entry,['id','name','aliases','role','years','location','untilFlag','status','cite',...('away' in entry?['away']:[]),...('later' in entry?['later']:[]),...('back' in entry?['back']:[])],'speaker');
    // away: times the speaker is elsewhere and comes back: from the canon flag `requires` until the canon flag `unless`. For who is in a venue (mission-venue.mjs).
    if('away' in entry&&(!Array.isArray(entry.away)||!entry.away.length))fail('speaker '+entry.id+' away must list at least one absence');
    for(const row of entry.away??[]){exact(row,['requires','unless'],'absence');if([row.requires,row.unless].some(key=>typeof key!=='string'||!/^canon\.[A-Za-z0-9]+$/.test(key)))fail('speaker '+entry.id+' has an absence without two canon flags');}
    // later: single years after the campaign, for a mission that stands apart from it (apart-flight.mjs), each with its own role and place.
    for(const row of entry.later??[]){exact(row,['year','role','place','cite'],'later year');if(!laterYear(row.year)||!text(row.role,80)||!text(row.place,120)||!text(row.cite,600))fail('speaker '+entry.id+' has an invalid later year');}
    // untilFlag: a canon milestone flag that ends this role early within its last year (G'Kar stops being ambassador at the surrender).
    if(entry.untilFlag!==null&&!(typeof entry.untilFlag==='string'&&/^canon\.[A-Za-z0-9]+$/.test(entry.untilFlag)))fail('speaker '+entry.id+' untilFlag must be null or a canon flag');
    // back: he is there again for a while after `untilFlag`, in another role: once the flag `requires` is set and none of the flags `unlessAny` is. For who is in a venue.
    if('back' in entry){exact(entry.back,['requires','unlessAny'],'return');if(!entry.untilFlag||[entry.back.requires,...(Array.isArray(entry.back.unlessAny)&&entry.back.unlessAny.length?entry.back.unlessAny:[null])].some(key=>typeof key!=='string'||!/^[a-z0-9]+\.[A-Za-z0-9]+$/.test(key)))fail('speaker '+entry.id+' has an invalid return');}
    if(!/^[a-z][a-z_]{1,31}$/.test(entry.id)||ids.has(entry.id))fail('invalid or duplicate speaker id '+entry.id);ids.add(entry.id);
    if(!text(entry.name,64)||!text(entry.role,80)||!text(entry.status,400))fail('speaker '+entry.id+' needs a name, role and status');
    if(!text(entry.cite,600)||entry.cite.length<20)fail('speaker '+entry.id+' needs a research citation');
    if(!Array.isArray(entry.aliases)||!entry.aliases.length||entry.aliases.some(alias=>!text(alias,40)))fail('speaker '+entry.id+' needs aliases');
    for(const alias of [entry.name,...entry.aliases]){if(aliases.has(alias)&&aliases.get(alias)!==entry.id)fail('alias '+alias+' is shared');aliases.set(alias,entry.id);}
    exact(entry.years,['from','to'],'speaker years');if(!year(entry.years.from)||!year(entry.years.to)||entry.years.from>entry.years.to)fail('speaker '+entry.id+' years must be 2258-2262, from <= to');
    exact(entry.location,['systemId','place'],'speaker location');if(!systems.has(entry.location.systemId)||!text(entry.location.place,120))fail('speaker '+entry.id+' needs a known system and place');
  }
  return data.speakers.map(entry=>Object.freeze({...entry,aliases:Object.freeze([...entry.aliases]),years:Object.freeze({...entry.years}),location:Object.freeze({...entry.location})}));
}
// kind "signature" (3.6): a catchphrase of at most eight words, at most three per character. kind "pivot" (spec 3.6): an
// exact line of at most twenty-five words spoken at a canon turning point, with its episode; fromYear is the event's year.
export function validateCanonPhrases(data,speakers){
  exact(data,['version','note','phrases'],'phrase allowlist');
  if(data.version!==1||!Array.isArray(data.phrases))fail('phrase allowlist needs version 1');
  const byId=new Map(speakers.map(entry=>[entry.id,entry])),seen=new Set();
  for(const entry of data.phrases){
    const pivot=entry?.kind==='pivot';
    if(!['signature','pivot'].includes(entry?.kind))fail('phrase kind must be signature or pivot: '+entry?.phrase);
    exact(entry,pivot?['kind','character','phrase','episode','source','fromYear','verify']:['kind','character','phrase','source','fromYear','verify'],'phrase');
    const speaker=byId.get(entry.character);if(!speaker)fail('phrase for unregistered character '+entry.character);
    if(!pivot&&(!text(entry.phrase,64)||entry.phrase.split(/\s+/).length>8))fail('phrase must be at most eight words: '+entry.phrase);
    if(pivot&&(!text(entry.phrase,200)||entry.phrase.split(/\s+/).length>25))fail('pivot line must be at most twenty-five words: '+entry.phrase);
    if(pivot&&!text(entry.episode,80))fail('pivot line needs its episode: '+entry.phrase);
    if(seen.has(entry.phrase))fail('duplicate phrase '+entry.phrase);seen.add(entry.phrase);
    if(!text(entry.source,pivot?400:160))fail('phrase needs a source');
    if(!year(entry.fromYear))fail('phrase fromYear must be 2258-2262');
    if(typeof entry.verify!=='boolean')fail('phrase verify must be a boolean');
  }
  const perCharacter={};for(const entry of data.phrases)if(entry.kind==='signature')perCharacter[entry.character]=(perCharacter[entry.character]??0)+1;
  if(Object.values(perCharacter).some(count=>count>3))fail('at most three phrases per character');
  return data.phrases.map(entry=>Object.freeze({...entry}));
}

export const canonSpeakers=Object.freeze(validateCanonSpeakers(speakersData));
export const canonPhrases=Object.freeze(validateCanonPhrases(phrasesData,canonSpeakers));
export const signaturePhrases=Object.freeze(canonPhrases.filter(entry=>entry.kind==='signature'));
export const pivotLines=Object.freeze(canonPhrases.filter(entry=>entry.kind==='pivot'));
export const canonSpeakerById=id=>canonSpeakers.find(entry=>entry.id===id);
// Every registered name or alias mentioned in a string, as speaker entries (whole-word match).
export function canonSpeakersIn(value){
  const found=new Set();
  for(const entry of canonSpeakers)for(const alias of [entry.name,...entry.aliases]){
    const escaped=alias.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
    if(new RegExp('(^|[^\\p{L}])'+escaped+'($|[^\\p{L}])','u').test(String(value)))found.add(entry);
  }
  return [...found];
}
export const canonSpeakerAvailable=(id,fromYear,toYear)=>{const entry=canonSpeakerById(id);return !!entry&&(fromYear>=entry.years.from&&toYear<=entry.years.to&&fromYear<=toYear||fromYear===toYear&&!!entry.later?.some(row=>row.year===fromYear));};

// ---------- node voices (docked lines) ----------
// Year window a `when` allows, from yearAtLeast and not-yearAtLeast terms (also inside all); any other test narrows nothing.
export function whenYearWindow(test){
  if(!test)return [2258,2262];
  if(Number.isInteger(test.yearAtLeast))return [test.yearAtLeast,2262];
  if(Number.isInteger(test.not?.yearAtLeast))return [2258,test.not.yearAtLeast-1];
  if(test.all)return test.all.map(whenYearWindow).reduce(([a,b],[c,d])=>[Math.max(a,c),Math.min(b,d)],[2258,2262]);
  return [2258,2262];
}
const gatedOnFlag=(test,flag)=>!!test&&(test.not?.flag===flag&&test.not.equals===true||(test.all??[]).some(child=>gatedOnFlag(child,flag)));
// Problems (strings) with the canon rules for every voice of one mission. Empty array when the mission is fine. Voices are
// presentation only, so they carry no trigger or slot.
export function canonVoiceProblems(mission){
  const problems=[],offered=[mission.requirements?.minYear??2258,mission.requirements?.maxYear??2262];
  // An opening scene that turns the year does so when the job is taken: every later step runs in that year or after it.
  const turned=(mission.nodes?.[mission.start]?.enter??[]).find(effect=>effect.type==='year')?.value;
  const eraOf=nodeId=>turned===undefined||nodeId===mission.start?offered:offered.map(year=>Math.max(year,turned));
  const countPhrases=(value,speaker,window,where)=>{
    value=withoutPivotLines(value);
    for(const entry of signaturePhrases){
      if(!value.includes(entry.phrase.replace(/[.!?]+$/,'')))continue;
      if(entry.verify)problems.push(where+': phrase "'+entry.phrase+'" is not confirmed for use');
      if(!canonSpeakersIn(speaker).some(s=>s.id===entry.character))problems.push(where+': phrase "'+entry.phrase+'" belongs to '+entry.character);
      if(window[0]<entry.fromYear)problems.push(where+': phrase "'+entry.phrase+'" is in character from '+entry.fromYear);
      if(value.length<entry.phrase.length*3)problems.push(where+': phrase "'+entry.phrase+'" must sit inside otherwise original dialogue');
    }
  };
  for(const [nodeId,node] of Object.entries(mission.nodes??{})){
    const era=eraOf(nodeId);
    for(const hail of node.hails??[]){
      const span=whenYearWindow(hail.when);countPhrases(hail.text,hail.speaker,[Math.max(era[0],span[0]),Math.min(era[1],span[1])],mission.id+'/'+nodeId+' hail');
    }
    (node.voices??[]).forEach((voice,index)=>{
      const where=mission.id+'/'+nodeId+' voice '+index,span=whenYearWindow(voice.when),window=[Math.max(era[0],span[0]),Math.min(era[1],span[1])];
      if(window[0]>window[1]){problems.push(where+': empty year window');return;}
      const speakers=canonSpeakersIn(voice.speaker);
      if(speakers.length>1)problems.push(where+': one canon speaker per header');
      // Who speaks must be there in that year. Anybody may still name a character who has left or died, once that character is known.
      for(const named of canonSpeakersIn(voice.text))if(!speakers.includes(named)&&window[0]<named.years.from)problems.push(where+': '+named.id+' is registered for '+named.years.from+'-'+named.years.to+' and named in '+window[0]);
      for(const speaker of speakers){
        if(!canonSpeakerAvailable(speaker.id,window[0],window[1]))problems.push(where+': '+speaker.id+' is registered for '+speaker.years.from+'-'+speaker.years.to+' but this voice can show in '+window[0]+'-'+window[1]);
        // A mission whose own offer is gated on that flag cannot start once the role has ended.
        if(speaker.untilFlag&&!gatedOnFlag(voice.when,speaker.untilFlag)&&!gatedOnFlag(mission.requirements?.when,speaker.untilFlag))problems.push(where+': '+speaker.id+' must be gated on '+speaker.untilFlag);
      }
      countPhrases(voice.text,voice.speaker,window,where);
    });
  }
  return [...problems,...pivotLineProblems(mission)];
}

// ---------- pivot lines (spec 3.6) ----------
// A pivot line may stand in any player-facing text (node narration, a hail, a voice). It must be confirmed, exact, heard no earlier
// than its event's year, attributed to its speaker in the same text or header, framed by original text at least twice its length,
// and never in the captain's own choice text. A typographic apostrophe (G’Kar) counts as the registry's plain one when matching the speaker.
const bare=phrase=>phrase.replace(/[.!?]+$/,'');
const pivotPattern=entry=>new RegExp('[“"]?'+bare(entry.phrase).replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'[.!?]*[”"]?','g');
export const withoutPivotLines=value=>pivotLines.reduce((rest,entry)=>rest.replace(pivotPattern(entry),''),String(value));
function missionStrings(mission){
  const era=[mission.requirements?.minYear??2258,mission.requirements?.maxYear??2262],out=[];
  const add=(value,where,when,header='')=>{if(typeof value!=='string')return;const span=whenYearWindow(when);out.push({value,where,header,window:[Math.max(era[0],span[0]),Math.min(era[1],span[1])]});};
  add(mission.title,'title');add(mission.premise,'premise');add(mission.stakes,'stakes');
  for(const [nodeId,node] of Object.entries(mission.nodes??{})){
    add(node.title,nodeId+' title');add(node.text,nodeId+' text',undefined,node.speaker?.name??'');add(node.alert,nodeId+' alert');
    for(const choice of node.choices??[]){add(choice.label,nodeId+' choice');add(choice.consequence,nodeId+' choice');add(choice.requirement,nodeId+' choice');add(choice.epilogue,nodeId+' epilogue');}
    for(const hail of node.hails??[])add(hail.text,nodeId+' hail '+hail.id,hail.when,hail.speaker);
    (node.voices??[]).forEach((voice,index)=>add(voice.text,nodeId+' voice '+index,voice.when,voice.speaker));
  }
  return out;
}
export function pivotLineProblems(mission){
  const problems=[];
  for(const item of missionStrings(mission))for(const entry of pivotLines){
    if(!item.value.includes(bare(entry.phrase)))continue;
    const where=mission.id+'/'+item.where+': pivot line "'+entry.phrase+'"';
    if(entry.verify)problems.push(where+' is not confirmed for use');
    if(!item.value.includes(entry.phrase))problems.push(where+' must be quoted exactly');
    if(item.window[0]<entry.fromYear)problems.push(where+' can be heard only from '+entry.fromYear);
    if(item.where.endsWith(' choice'))problems.push(where+' is never spoken by the captain');
    if(!canonSpeakersIn((item.header+' '+item.value).replace(/’/g,"'")).some(speaker=>speaker.id===entry.character))problems.push(where+' must name its speaker, '+entry.character);
    if(withoutPivotLines(item.value).length<entry.phrase.length*2)problems.push(where+' must be framed by original text at least twice its length');
  }
  return problems;
}
export function validateCanonVoices(missions){
  const problems=missions.flatMap(canonVoiceProblems);
  if(problems.length)fail('node voices break the canon rules: '+problems.join('; '));
  return missions;
}

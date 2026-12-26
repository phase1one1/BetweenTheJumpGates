// The campaign-complete record (spec 11.17): one pilot's own five years, read from their save. Pure: it writes nothing.
// The career counters come from pilot-career.mjs. A save from before they existed has none, so the record leaves those lines out.
import {chapterEndOf,chosenChoices} from './mission-result.mjs';
import {briefArtFile,missionArtOutcome,resultArtFile} from './mission-art.mjs';
import {missionPilotKey} from './mission-entities.mjs';
import {contactById,peekAccountConsequences} from './consequences.mjs';
import {resolvePilotLoadoutSafe} from './flight-content.mjs';
import {chapterUniqueOf,chapterUniqueTable,grantChapterUnique} from './chapter-uniques.mjs';
import {isApart} from './apart-flight.mjs';
import {chooseVoices} from './node-voices.mjs';
import {testMissionPredicate} from './mission-predicates.mjs';
import {personalWithPull} from './pull.mjs';
import missionArt from '../../content/missions/mission-art.json' with {type:'json'};

// The last campaign mission: the live (not retired) one that ends the highest chapter. Optional missions of that chapter never count.
export function finaleOf(definitions){
  return definitions.filter(row=>!row.retired&&chapterEndOf(row)).sort((a,b)=>chapterEndOf(b)-chapterEndOf(a))[0]??null;
}
export function campaignFinished(state,definitions){
  const finale=finaleOf(definitions);
  return !!finale&&!!(state?.resolved?.includes(finale.id)||state?.completed?.includes(finale.id));
}

// Every fork this pilot's runs answered, in order: {year, missionId, title, label, consequence, pull, art}.
function answers(state,key,definitions){
  const rows=[];
  for(const run of state.runs??[]){
    if(!['success','failure'].includes(run.stage)||!run.members?.some(member=>member.id===key))continue;
    const definition=run.definitionSnapshot??definitions.find(row=>row.id===run.definitionId);
    if(definition?.kind!=='campaign'||!Number.isInteger(definition.chapter))continue;
    const file=resultArtFile(missionArt,run.definitionId,missionArtOutcome(missionArt,run.definitionId,run))||briefArtFile(missionArt,run.definitionId)||'';
    let node;
    for(const event of run.history??[]){
      if(event.node)node=definition.nodes?.[event.node];
      if(!event.choice||(node?.choices?.length??0)<2)continue;
      const choice=node.choices.find(row=>row.id===event.choice);
      if(choice?.pull)rows.push({chapter:definition.chapter,missionId:run.definitionId,title:definition.title,label:choice.label,consequence:choice.consequence??'',pull:choice.pull,file});
    }
  }
  return rows;
}

const TITLES={order:'Keeper of the Lamp',ambition:'Captain of the Long Road',even:'Captain of Both Roads'};

export function buildCampaignRecord({state,pilot,definitions,shipName}){
  if(!state||!pilot?.account||!campaignFinished(state,definitions))return null;
  const key=missionPilotKey(pilot),account=pilot.account,all=answers(state,key,definitions);
  const years=[1,2,3,4,5].map(chapter=>{
    const row=all.filter(entry=>entry.chapter===chapter).at(-1);// the year's last fork: the one the rest of the year led to
    return {year:2257+chapter,...(row?{title:row.title,choice:row.label,after:row.consequence,pull:row.pull,...(row.file&&{file:row.file})}:{choice:null})};
  });
  const contacts=Object.entries(peekAccountConsequences(account)?.contacts??{}).flatMap(([id,record])=>{
    const name=contactById(id)?.name;return name&&['+','-'].includes(record?.remembers)?[{id,name,mark:record.remembers}]:[];
  }).sort((a,b)=>a.name.localeCompare(b.name));
  const missing=missingRows.filter(row=>row.when.some(([flag,value])=>state.flags?.[flag]===value)).map(row=>row.name);
  const order=all.filter(row=>row.pull==='order').length,ambition=all.filter(row=>row.pull==='ambition').length;
  const side=order===ambition?'even':order>ambition?'order':'ambition',career=account.career??{};
  const numbers={...(shipName&&{ship:shipName}),...(career.seconds>0&&{hours:Math.round(career.seconds/360)/10}),
    ...(career.carried>0&&{carried:Math.floor(career.carried)}),...(career.escorted>0&&{escorted:Math.floor(career.escorted)}),...(career.lost>0&&{lost:Math.floor(career.lost)})};
  // Counting may have begun after the campaign did (a save from before the counters).
  if(Number.isInteger(career.since)&&career.since>2258)numbers.since=career.since;
  const later=laterYears(state,pilot,definitions);
  return {...(later&&{later}),pilot:pilot.name,years,well:contacts.filter(row=>row.mark==='+').map(row=>row.name),badly:contacts.filter(row=>row.mark==='-').map(row=>row.name),missing,
    numbers,answer:{side,order,ambition},title:TITLES[side]};
}
// Who is gone because of how this campaign went: story flags the missions already set.
const missingRows=[
  {name:'Everyone aboard the ferry Last Light',when:[['ch3.lastLightLost',true]]},
  {name:'Iona Vale, last seen aboard Quiet Ash',when:[['ch1.ionaFate','ferry-failed']]},
  {name:'The crew of Green Ninth',when:[['ch5.convoy','lost']]},
  {name:'Kel’Rosh’s people at the mine',when:[['ch4.coopSurvivors','none']]},
];

// What became of everyone, told by a flight that stands apart and follows the finale (`apart.pages`). `flown`: this pilot has seen it for themself.
function laterYears(state,pilot,definitions){
  const flight=definitions.find(row=>isApart(row)&&!row.retired&&row.apart.pages&&row.apart.after===finaleOf(definitions)?.id);if(!flight)return null;
  const viewer={standing:pilot.account.missionStanding??{},personal:personalWithPull(pilot.account),groups:{},cargo:{}};
  return {title:flight.title,year:flight.apart.year,flown:pilot.account.apartFlights?.[flight.id]>0,
    pages:flight.apart.pages.map(({title,text,voices})=>({title,text,voices:chooseVoices(voices,when=>testMissionPredicate(when,state,viewer))}))};
}

// Keep the title. Idempotent; the record can be opened again and never takes anything back.
export function awardCampaignHonours(account,record){
  if(!account||!record)return false;
  if(account.honours?.title===record.title)return false;
  account.honours={...account.honours,title:record.title};
  return true;
}

// The chapter whose unique this screen hands over (chapter-uniques.json `onRecord`), and what it gave, for as long as the pilot has it.
function keepsake(region,pilot){
  const chapter=chapterUniqueTable.onRecord?.at(-1);if(!chapter)return {};
  const granted=grantChapterUnique(region,pilot,chapter);
  return {changed:!!granted,item:chapterUniqueOf(pilot.account,chapter),credits:granted?.credits};
}
// The server's one call: build this pilot's record, keep the title and hand over the campaign's unique. `commit` saves; a refused save keeps nothing.
export function campaignRecordFor(region,pilot,definitions,commit){
  const record=buildCampaignRecord({state:region?.missionGraph,pilot,definitions,shipName:pilot?.account?.shipName||resolvePilotLoadoutSafe(pilot)?.hull?.name});
  if(!record)return null;
  const before=structuredClone(pilot.account),prize=keepsake(region,pilot);
  if(awardCampaignHonours(pilot.account,record)||prize.changed)try{commit?.();}catch(error){pilot.account=before;throw error;}
  return {...record,...(prize.item&&{prize:prize.item}),...(prize.credits>0&&{prizeCredits:prize.credits})};
}

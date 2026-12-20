import {rememberRows,rememberOf,contactById} from './consequences.mjs';
import {pullIsEmpty} from './pull.mjs';
import {standingNotices} from './faction-benefits.mjs';
import {compactOutcome,compactCard} from './compact-summary.mjs';
import {missionArtOutcome} from './mission-art.mjs';
import {previousFailure,previousFailureImpact} from './mission-objective-failure.mjs';
import {resetChapterOf} from './pilot-training-resets.mjs';
import {survivorLine} from './survivor-bonus.mjs';
import missionArt from '../../content/missions/mission-art.json' with {type:'json'};

// Mission design plan 3.3 and 3.6 (E7, E8). Two pure builders.
//  - choiceCardFacts: the only facts a choice card shows besides its label: credits, the pull marker and one remembered person.
//  - buildMissionResult: the structured record behind the full-screen reward summary and the Journal history entry. It replaces
//    the one-sentence account.receipt for missions. Every field is data; the client decides the order and emphasis.
export const RESULT_HISTORY_LIMIT=20;

// A fork option's card facts. credits: the net of its credit effects (undefined when it has none). remembers: the first contact effect
// that carries a mark (or an old numeric trust, mapped by sign), else the optional `remembers` contact id.
export function choiceCardFacts(choice){
  const facts={};
  const credits=(choice.effects??[]).filter(effect=>effect.type==='credits').reduce((sum,effect)=>sum+effect.amount,0);
  if(credits)facts.credits=credits;
  if(choice.pull)facts.pull=choice.pull;
  const effect=(choice.effects??[]).find(row=>row.type==='contact'&&rememberOf(row)&&contactById(row.contactId));
  if(effect)facts.remembers={contactId:effect.contactId,name:contactById(effect.contactId).name,remember:rememberOf(effect)};
  else if(contactById(choice.remembers))facts.remembers={contactId:choice.remembers,name:contactById(choice.remembers).name,remember:'+'};
  return facts;
}

const aggregate=rows=>{
  const totals=new Map();
  for(const row of rows??[])totals.set(row.faction,(totals.get(row.faction)??0)+row.amount);
  return [...totals].filter(([,amount])=>amount!==0).map(([faction,amount])=>({faction,amount}));
};
// The choices a run took, as {label,consequence}, in order (the consequence text is shown after the action, never on the card).
export function chosenChoices(definition,history){
  const rows=[],nodes=definition?.nodes??{};
  let current;
  for(const event of history??[]){
    if(event.node)current=nodes[event.node];
    if(!event.choice)continue;
    let found=current?.choices?.find(choice=>choice.id===event.choice);
    // Choice IDs are local to a node. Only legacy histories without a usable
    // node need a wider search, with the recorded consequence breaking ties.
    if(!current){
      for(const node of Object.values(nodes)){
        const candidate=node.choices?.find(choice=>choice.id===event.choice);
        if(!candidate)continue;
        found??=candidate;
        if(candidate.consequence===event.consequence){found=candidate;break;}
      }
    }
    rows.push({label:found?.label??event.choice,consequence:found?.consequence??event.consequence??''});
  }
  return rows;
}
// The two late finales do not advance the calendar.
export const chapterEndOf=resetChapterOf;
// items: [{id,name,rarity,status:'received'|'waiting'|'pending',outfitId?,category?}]. reputation: the staged rows (summed per faction).
export function buildMissionResult({run,definition,credits,items=[],licenses=[],permits=[],permitWarning='',reputation=[],pull,consequences=[],effects=[],contractLevel=null,coop,absent,xp,skillResetChapter}){
  const result={runId:run.id,missionId:run.definitionId,title:run.title,outcome:run.stage,credits:Number.isSafeInteger(credits)?credits:0,
    items:items.map(item=>({name:item.name,rarity:item.rarity,status:item.status,...(item.id&&{id:item.id}),...(item.category&&{category:item.category})})),
    licenses:licenses.map(license=>({vendor:license.vendor,level:license.level})),permits:[...permits],reputation:aggregate(reputation),
    remembers:rememberRows(consequences),choices:chosenChoices(definition,run.history)};
  if(run.epilogue)result.epilogue=run.epilogue;
  // Plate code from this run's own recorded choices (also a replay's), see mission-art.mjs. Absent when the mission has no art.
  const art=missionArtOutcome(missionArt,run.definitionId,run);
  if(art)result.art=art;
  if(run.dispatches?.length)result.dispatches=run.dispatches.map(row=>({...row}));
  const chapter=chapterEndOf(definition);
  if(chapter&&run.stage==='success'&&!absent){
    result.chapterEnd=chapter;
    if(skillResetChapter===chapter)result.skillResetChapter=chapter;
  }
  // Co-op contract scores (contract-score.mjs): the top score, the pilot's own, who rolled the gear; or why this pilot earned nothing.
  if(coop)result.coop={top:coop.top?{...coop.top}:null,you:coop.you,scores:(coop.scores??[]).map(row=>({...row})),itemTo:coop.itemTo??null,youGetItem:!!coop.youGetItem};
  if(absent)result.absent=absent;
  if(Number.isSafeInteger(xp)&&xp>0)result.xp=xp;
  if(contractLevel&&contractLevel.from!==contractLevel.to)result.contractLevel={from:contractLevel.from,to:contractLevel.to};
  // Contract ships that broke off and reached the jumpgate (npc-engagement.mjs): shown on the result screen like any other effect line.
  const escapedLine=run.escaped?(run.escapedLeader?'The marked leader escaped. ':'')+run.escaped+(run.escaped===1?' marked ship escaped.':' marked ships escaped.'):'';
  const optional=(run.history??[]).filter(row=>row.optional).map(row=>'Optional: '+row.optional.label+' — '+(row.optional.status==='complete'?'completed':'not completed')+'.');
  const reason=run.stage==='failure'&&(previousFailureImpact(run,definition)??previousFailure(run));
  effects=[...new Set([...effects,...standingNotices(reputation)])];
  const saved=run.stage==='success'?survivorLine(run):'';
  if(reason||effects.length||escapedLine||saved||optional.length)result.effects=[...(reason?[reason]:[]),...(saved?[saved]:[]),...effects,...(escapedLine?[escapedLine]:[]),...optional];
  if(permitWarning)result.permitWarning=permitWarning.trim();
  if(!pullIsEmpty(pull))result.pull={order:pull.order||0,ambition:pull.ambition||0};
  // A compact scene is a conversation (owner 2026-11-29): only signing or breaking leaves a card, listing what was gained or lost; every
  // other ending ("Not yet", "Keep the compact") is stored nowhere and shown nowhere. Never credits, never "Mission complete".
  if(definition?.kind==='compact'){
    const outcome=run.stage==='success'?compactOutcome(definition,run.history):null;
    const card=outcome&&(outcome.action==='broken'||permits.includes(outcome.permit))?compactCard(outcome.permit,outcome.action):null;
    // The card is all a compact result shows: a note settled with the signing (a Ranger's withdrawn commission) goes on it as a row.
    if(card){result.compact=permitWarning.trim()?{...card,rows:[...card.rows,{id:'note',label:'Also',text:permitWarning.trim()}]}:card;result.choices=[];}
    else if(!permitWarning)result.quiet=true;
  }
  return result;
}
// Store the record: account.missionResult is the latest one, account.missionResults the last RESULT_HISTORY_LIMIT (Journal history).
// A record for a run already stored replaces it (a shared claim fills in as its parts settle).
export function storeMissionResult(account,result){
  if(result.quiet)return null;
  const log=account.missionResults??=[];
  const index=log.findIndex(entry=>entry.runId===result.runId);
  if(index>=0)log[index]=result;else log.push(result);
  while(log.length>RESULT_HISTORY_LIMIT)log.shift();
  if(index<0||account.missionResult?.runId===result.runId)account.missionResult=result;
  return result;
}

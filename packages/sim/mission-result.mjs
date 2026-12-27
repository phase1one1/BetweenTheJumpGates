import {rememberRows,rememberOf,contactById} from './consequences.mjs';
import {grantText} from './mission-grants.mjs';
import {roadText} from './mission-lanes.mjs';
import {pullIsEmpty} from './pull.mjs';
import {standingLines} from './standing-lines.mjs';
import {roadSide} from './hidden-road.mjs';
import {psiHeatOf} from './psi-heat.mjs';
import {authorizedLocation} from './location-access.mjs';
import {contactPrograms} from './contact-confidence.mjs';
import {compactOutcome,compactCard} from './compact-summary.mjs';
import {missionArtOutcome} from './mission-art.mjs';
import {previousFailure,previousFailureImpact} from './mission-objective-failure.mjs';
import {resetBalance,resetChapterOf} from './pilot-training-resets.mjs';
import {survivorLine} from './survivor-bonus.mjs';
import {runBonusLines} from './run-bonuses.mjs';
import {rivalLine} from './rivals.mjs';
import missionArt from '../../content/missions/mission-art.json' with {type:'json'};

// Mission design plan 3.3 and 3.6 (E7, E8). Two pure builders.
//  - choiceCardFacts: the only facts a choice card shows besides its label: credits, the pull marker, the standing it moves and one remembered person.
//  - buildMissionResult: the structured record behind the full-screen reward summary and the Journal history entry. It replaces
//    the one-sentence account.receipt for missions. Every field is data; the client decides the order and emphasis.
export const RESULT_HISTORY_LIMIT=20;

// A fork option's card facts. credits: the net of its credit effects (undefined when it has none). remembers: the first contact effect
// that carries a mark (or an old numeric trust, mapped by sign), else the optional `remembers` contact id.
// standing: what the answer moves for this pilot (standingPreview). It takes the remembered person's place, except for someone whose
// private track really reads the mark (contactPrograms): then both show.
// attention: 'up' or 'down', which way the answer moves the pilot's Psi Corps attention. road: +1 or -1, what the hidden road will think of it
// (hidden-road.mjs; needs the mission's id).
// account: the viewer. With it the card also says that attention cannot fall below zero (attentionIdle), and what a permit is worth to them:
// `permit` for one they do not hold, or the credits paid instead (effect `permit` with orCredits) and permitHeld.
export function choiceCardFacts(choice,standing=[],missionId,account){
  const facts={};
  const attention=(choice.effects??[]).filter(effect=>effect.type==='psiHeat').reduce((sum,effect)=>sum+effect.amount,0);
  if(attention)facts.attention=attention>0?'up':'down';
  if(attention<0&&account&&!(psiHeatOf(account)>0))facts.attentionIdle=true;
  const road=roadSide(missionId,choice.id);
  if(road)facts.road=road;
  const permit=account&&(choice.effects??[]).find(effect=>effect.type==='permit'&&effect.orCredits),held=!!permit&&authorizedLocation(account,permit.permit);
  if(permit)facts[held?'permitHeld':'permit']=permit.permit;
  const credits=(choice.effects??[]).filter(effect=>effect.type==='credits').reduce((sum,effect)=>sum+effect.amount,held?permit.orCredits:0);
  if(credits)facts.credits=credits;
  const grant=(choice.effects??[]).find(effect=>effect.type==='grant');
  const shown=(choice.effects??[]).find(effect=>effect.type==='road');
  if(grant||shown)facts.grant=[grant&&grantText(grant),shown&&roadText(shown)].filter(Boolean).join('. ');
  if(choice.pull)facts.pull=choice.pull;
  if(standing.length)facts.standing=standing;
  const effect=(choice.effects??[]).find(row=>row.type==='contact'&&rememberOf(row)&&contactById(row.contactId)&&(!standing.length||Object.hasOwn(contactPrograms,row.contactId)));
  if(effect)facts.remembers={contactId:effect.contactId,name:contactById(effect.contactId).name,remember:rememberOf(effect)};
  else if(!standing.length&&contactById(choice.remembers))facts.remembers={contactId:choice.remembers,name:contactById(choice.remembers).name,remember:'+'};
  return facts;
}
// Who remembers is said evenly within one scene: a person named on one answer is named on every other answer that marks them, also beside a
// standing change. Otherwise it reads as if only the one answer were remembered.
export function shareRemembered(actions,choices){
  const named=new Set(actions.map(action=>action.remembers?.contactId).filter(Boolean));
  for(const action of actions){
    if(action.action!=='choose'||action.remembers)continue;
    const effect=choices.find(choice=>choice.id===action.choiceId)?.effects?.find(row=>row.type==='contact'&&named.has(row.contactId)&&rememberOf(row));
    if(effect)action.remembers={contactId:effect.contactId,name:contactById(effect.contactId).name,remember:rememberOf(effect)};
  }
}

const aggregate=rows=>{
  const totals=new Map();
  for(const row of rows??[])totals.set(row.faction,(totals.get(row.faction)??0)+row.amount);
  return [...totals].filter(([,amount])=>amount!==0).map(([faction,amount])=>({faction,amount}));
};
// The choices a run took, in order, as {event,choice} (choice is missing when its definition no longer has it).
function takenChoices(definition,history){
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
    // A run stored before `offered` was recorded: count the stored definition's answers.
    rows.push({event,choice:found,offered:event.offered??current?.choices?.length});
  }
  return rows;
}
// One answer on a result record. `only`: the scene had no other, so it is not listed under "What you did".
const resultChoices=(definition,history)=>takenChoices(definition,history).filter(({choice})=>choice?.record!==false)
  .map(({event,choice,offered})=>({label:choice?.label??event.choice,consequence:choice?.consequence??event.consequence??'',...(offered<2&&{only:true})}));
// The same choices as {label,consequence}. A choice marked `record:false` only turns a page: it is not an answer, so it is left out.
export const chosenChoices=(definition,history)=>takenChoices(definition,history).filter(({choice})=>choice?.record!==false)
  .map(({event,choice})=>({label:choice?.label??event.choice,consequence:choice?.consequence??event.consequence??''}));
// Why each faction thinks less of the pilot: the authored `why` of the losses among the answers given.
function lossReasons(definition,history){
  const why={};
  for(const {choice} of takenChoices(definition,history))for(const effect of choice?.effects??[])
    if(effect.type==='reputation'&&effect.why)why[effect.faction]=[why[effect.faction],effect.why].filter(Boolean).join(' ');
  return why;
}
// On a lost mission, mark the standing that an answer along the way moved, so it does not read as pay for the loss.
function answerStanding(rows,definition,history){
  const given={};
  for(const {choice} of takenChoices(definition,history))for(const effect of choice?.effects??[])
    if(effect.type==='reputation')given[effect.faction]=(given[effect.faction]??0)+effect.amount;
  return rows.map(row=>given[row.faction]===row.amount?{...row,answer:true}:row);
}
// The two late finales do not advance the calendar.
export const chapterEndOf=resetChapterOf;
// A drawn prize (rewards.pool) or a chapter's unique is opened on the result screen: it carries its story line and what the card needs to draw it.
// The story line: a chapter unique's own, or who gave a drawn prize (the item's acquisition text also names the mission, which this screen already does).
const prizeFacts=({prize,chapter},from)=>prize?{prize:{template:prize.template,outfitId:prize.outfitId,baseOutfitId:prize.baseOutfitId,eliteId:prize.eliteId,story:chapter||!from?prize.acquisition:'From '+from+'.'},...(chapter&&{chapter})}:{};
// items: [{id,name,rarity,status:'received'|'waiting'|'pending',berth?,outfitId?,category?}]; berth is where one that found no room is collected. reputation: the staged rows (summed per faction).
export function buildMissionResult({run,definition,credits,items=[],licenses=[],permits=[],permitWarning='',reputation=[],pull,consequences=[],effects=[],contractLevel=null,coop,absent,xp,skillResetChapter,poolCredits,chapterCredits,recordPrize,account,graph}){
  const result={runId:run.id,missionId:run.definitionId,title:run.title,outcome:run.stage,credits:Number.isSafeInteger(credits)?credits:0,
    items:items.map(item=>({name:item.name,rarity:item.rarity,status:item.status,...(item.id&&{id:item.id}),...(item.category&&{category:item.category}),...(item.berth&&item.status!=='received'&&{berth:item.berth}),...prizeFacts(item,definition?.rewards?.poolFrom)})),
    licenses:licenses.map(license=>({vendor:license.vendor,level:license.level})),permits:[...permits],reputation:aggregate(reputation),
    remembers:rememberRows(consequences),choices:resultChoices(definition,run.history)};
  if(run.stage==='failure')result.reputation=answerStanding(result.reputation,definition,run.history);
  if(run.epilogue)result.epilogue=run.epilogue;
  // Plate code from this run's own recorded choices (also a replay's), see mission-art.mjs. Absent when the mission has no art.
  const art=missionArtOutcome(missionArt,run.definitionId,run);
  if(art)result.art=art;
  if(run.dispatches?.length)result.dispatches=run.dispatches.map(row=>({...row}));
  const chapter=chapterEndOf(definition);
  if(chapter&&run.stage==='success'&&!absent){
    result.chapterEnd=chapter;
    if(skillResetChapter===chapter){result.skillResetChapter=chapter;result.skillResets=resetBalance(account?.training);}
  }
  // Co-op contract scores (contract-score.mjs): the top score, the pilot's own, who rolled the gear; or why this pilot earned nothing.
  if(coop)result.coop={top:coop.top?{...coop.top}:null,you:coop.you,scores:(coop.scores??[]).map(row=>({...row})),itemTo:coop.itemTo??null,youGetItem:!!coop.youGetItem};
  if(absent)result.absent=absent;
  if(Number.isSafeInteger(xp)&&xp>0)result.xp=xp;
  // Paid instead of a prize, because the pilot already had everything: from the mission's list (part of `credits`) or for the chapter (on top).
  if(poolCredits>0)result.poolCredits=poolCredits;
  if(chapterCredits>0)result.chapterCredits=chapterCredits;
  if(recordPrize)result.recordPrize=true;// the chapter's unique is handed over on the campaign record
  if(contractLevel&&contractLevel.from!==contractLevel.to)result.contractLevel={from:contractLevel.from,to:contractLevel.to};
  // Contract ships that broke off and reached the jumpgate (npc-engagement.mjs): shown on the result screen like any other effect line.
  const escapedLine=run.escaped===1?(run.escapedLeader?'Their leader escaped.':'1 marked ship escaped.'):run.escaped?run.escaped+' marked ships escaped'+(run.escapedLeader?', their leader among them.':'.'):'';
  // Side goals have their own block. A result stored before kept them as effect lines, which the result screen still reads.
  const optional=(run.history??[]).filter(row=>row.optional).map(row=>({label:row.optional.label,done:row.optional.status==='complete'}));
  if(optional.length)result.optional=optional;
  const reason=run.stage==='failure'&&(previousFailureImpact(run,definition)??previousFailure(run));
  effects=[...new Set([...effects,...(run.stage==='success'?consequences.filter(row=>row?.kind==='road').map(row=>roadText(row)+'.'):[]),...standingLines(reputation,{account,graph,why:lossReasons(definition,run.history)})])];
  const saved=run.stage==='success'?survivorLine(run):'',earned=[rivalLine(run),...runBonusLines(run),saved].filter(Boolean);
  if(reason||effects.length||escapedLine||earned.length)result.effects=[...(reason?[reason]:[]),...earned,...effects,...(escapedLine?[escapedLine]:[])];
  if(permitWarning)result.permitWarning=permitWarning.trim();
  if(!pullIsEmpty(pull))result.pull={order:pull.order||0,ambition:pull.ambition||0};
  // A compact scene is a conversation (owner 2026-11-29): only signing or breaking leaves a card, listing what was gained or lost; every
  // other ending ("Not yet", "Keep the compact") is stored nowhere and shown nowhere. Never credits, never "Mission complete".
  if(definition?.kind==='compact'){
    const outcome=run.stage==='success'?compactOutcome(definition,run.history):null;
    const card=outcome&&(outcome.action==='broken'||permits.includes(outcome.permit))?compactCard(outcome.permit,outcome.action,{broker:definition.contact?.name}):null;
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

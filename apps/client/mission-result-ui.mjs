import {rarityLabel} from './rarity-label.mjs';
import {resultArtFile} from '../../packages/sim/mission-art.mjs';
import {navalLicenceLabel} from '../../packages/sim/naval-commissions.mjs';
import missionArt from '../../content/missions/mission-art.json' with {type:'json'};
// Mission design plan 3.6 (E7): the reward summary. One structured record (account.missionResult, from packages/sim/mission-result.mjs)
// becomes a full-screen result when a mission completes, and a compact entry in the Journal history. Largest first:
// outcome and epilogue, credits, equipment, licences, permits, faction reputation, pull earned, who will remember you.
const factionNames={earth:'Earth Alliance',narn:'Narn Regime',centauri:'Centauri Republic',minbari:'Minbari Federation',civilian:'Civilian traders',drazi:'Drazi Freehold',ranger:'Rangers'};
const vendorNames={centauri_prime:'Centauri',narn:'Narn',minbar:'Minbari',zhabar:'Drazi'};
const permitNames={haven:'Technomage haven authorization',vorlon:'Vorlon compact',shadow:'Shadow compact'};
const pullGlyph={order:'◇',ambition:'◆'};
const pullName={order:'Order',ambition:'Ambition'};
const itemStatus={received:'Added to your equipment storage',waiting:'Secured for collection at the issuer’s berth',pending:'Awaiting delivery: collect it at the collection berth'};
const sign=amount=>(amount>0?'+':amount<0?'−':'')+Math.abs(amount).toLocaleString('en-US');

// Pure: the rows the screen shows, in order, so the same data feeds the full screen, the history entry and the tests.
export function resultSections(result,{pullHints={}}={}){
  const sections=[];
  const win=result.outcome==='success';
  // A compact signing or breaking (owner 2026-11-29): one card of what was gained or lost, never credits, "Mission complete" or the pull block.
  if(result.compact)return {win,sections:[{id:'compact',title:result.compact.lead,rows:result.compact.rows.map(row=>({text:row.label,note:row.text}))}]};
  if(result.dispatches?.length)sections.push({id:'dispatches',title:'Campaign dispatch',rows:result.dispatches.map(({speaker,headline,text})=>({text:headline,note:speaker+' · '+text}))});
  sections.push({id:'credits',title:'Credits',tone:result.credits>0?'gain':'plain',big:(result.credits>0?'+':'')+result.credits.toLocaleString('en-US')+' cr'});
  if(result.xp>0)sections.push({id:'training-xp',title:'Pilot experience',tone:'gain',big:'+'+result.xp.toLocaleString('en-US')+' XP'});
  if(win&&result.skillResetChapter>0)sections.push({id:'skill-reset',title:'Pilot training',rows:[{text:'+1 skill reset',tone:'gain',note:`Chapter ${result.skillResetChapter} complete. Reassign points in Pilot → Skills.`}]});
  if(result.absent)sections.push({id:'absent',title:'Not paid',rows:[{text:result.absent,note:'Credits, gear, reputation and pull go to the pilots who were in the system.',warn:true}]});
  // Scores only mean something with company: a solo run (one pilot in the table) shows none.
  if(result.coop&&!result.absent&&(result.coop.scores?.length??2)>1){
    const {top,you,itemTo,youGetItem}=result.coop,fmt=n=>Math.round(n).toLocaleString('en-US');
    const line=top&&top.score>you?'Top score: '+top.name+' '+fmt(top.score)+' · you '+fmt(you):'Top score: you '+fmt(you);
    sections.push({id:'score',title:'Contract score',rows:[{text:line,note:youGetItem?'You rolled the gear reward as top scorer.':itemTo?itemTo+' took the gear reward as top scorer.':undefined}]});
  }
  if(result.items?.length)sections.push({id:'gear',title:'Equipment',rows:result.items.map(item=>({text:item.name,rarity:String(item.rarity||'Regular').toLowerCase(),label:rarityLabel(item.rarity||'Regular'),note:itemStatus[item.status]||itemStatus.pending}))});
  if(result.licenses?.length)sections.push({id:'licenses',title:'Licences',rows:result.licenses.map(license=>({text:navalLicenceLabel(license)||((vendorNames[license.vendor]||license.vendor)+' '+(license.level>=4?'advanced':'basic')+' hull licence')}))});
  if(result.permits?.length||result.permitWarning)sections.push({id:'permits',title:'Permits',rows:[...(result.permits||[]).map(permit=>({text:permitNames[permit]||permit,note:'Personal route authorization confirmed'})),...(result.permitWarning?[{text:result.permitWarning,warn:true}]:[])]});
  if(result.reputation?.length)sections.push({id:'reputation',title:'Reputation',rows:result.reputation.map(row=>({text:factionNames[row.faction]||row.faction,delta:sign(row.amount),tone:row.amount>0?'gain':'loss'}))});
  if(result.contractLevel)sections.push({id:'level',title:'Contract level',rows:[{text:'Contract level '+result.contractLevel.from+' → '+result.contractLevel.to,note:result.contractLevel.to>result.contractLevel.from?'Generated contracts now bring tougher opposition and better pay.':'Generated contracts ease off a step.',tone:result.contractLevel.to>result.contractLevel.from?'gain':'loss'}]});
  const notices=result.effects?.filter(text=>text.startsWith('Standing · '))??[];
  if(notices.length)sections.push({id:'standing',title:'Standing changed',rows:notices.map(text=>({text:text.slice('Standing · '.length)}))});
  const local=result.effects?.filter(text=>!text.startsWith('Standing · '));
  if(local?.length)sections.push({id:'effects',title:'Local effect',rows:local.map(text=>({text,tone:win?'gain':'loss'}))});
  if(result.pull)sections.push({id:'pull',title:'Pull',rows:['order','ambition'].filter(side=>result.pull[side]>0).map(side=>({glyph:pullGlyph[side],text:pullName[side],delta:'+'+result.pull[side],hint:pullHints[side]||(side==='order'?'Who are you?':'What do you want?'),tone:'pull-'+side}))});
  const relationships=Array.isArray(result.relationships)?result.relationships.filter(row=>row?.name&&row.text):[];
  if(relationships.length)sections.push({id:'relationships',title:'Contact relationships',rows:relationships.map(row=>({text:row.name,note:row.text}))});
  const memories=result.remembers?.filter(row=>!relationships.some(change=>change.contactId===row.contactId||change.name===row.name));
  if(memories?.length)sections.push({id:'remembers',title:'Who will remember you',rows:memories.map(row=>({text:row.name+' will remember you',mark:row.remember==='-'?'−':'+',tone:row.remember==='-'?'loss':'gain'}))});
  if(result.choices?.length)sections.push({id:'choices',title:'What you chose',rows:result.choices.map(choice=>({text:choice.label,note:choice.consequence}))});
  return {win,sections};
}

// Owner 2026-11-28: a result with 0 credits and nothing else (no gear, level, reputation, effects...) is spam, so the full-screen card is skipped.
// It still goes to the Journal history.
export function resultWorthShowing(result,options){
  // Owner 2026-11-28: a pilot who was elsewhere is not interrupted by another pilot's mission; the result goes to the Journal only.
  if(result.absent)return false;
  const {sections}=resultSections(result,options);
  return result.credits!==0 || sections.some(section=>section.id!=='credits') || !!result.epilogue;
}

// Owner 2026-12-03: a result never opens while the pilot is airborne (it would pause the flight controls). It waits for the dock.
export const resultPopDue=(result,{docked})=>Boolean(docked)&&Boolean(result);

// The kicker over the result: a chapter's final mission closes the chapter (owner 2026-11-29); the same card carries the rewards.
export const resultKicker=result=>result.compact?result.compact.title:result.chapterEnd?'Chapter '+result.chapterEnd+' complete':result.outcome==='success'?'Mission complete':'Mission failed';
// The quiet line in flight, until the result opens at the dock (owner 2026-12-19: say how it went).
export const resultNotice=result=>result.outcome==='success'?'Mission Complete':'Mission Failed';

function add(root,tag,text,className){const node=document.createElement(tag);if(text!==undefined)node.textContent=text;if(className)node.className=className;root.append(node);return node;}
const icons={'skill-reset':'↺',compact:'❖',dispatches:'◎',absent:'⚠',score:'★',credits:'₵',gear:'⚙',licenses:'✦',permits:'❖',reputation:'▲',level:'▲',effects:'◎',pull:'◇',relationships:'☺',remembers:'☺',choices:'↳'};

// Builds the summary into `root`. compact: the Journal history entry (no icons-first layout, choices folded away).
// banner(host,file,{wide}): draws the outcome plate (mission-art-banner.js); results without art, and the compact history entry, get none.
export function renderMissionResult(root,result,{compact=false,pullHints={},onContinue,banner}={}){
  const {win,sections}=resultSections(result,{pullHints});
  const card=add(root,'article',undefined,'mission-result-card'+(compact?' compact':''));
  card.dataset.outcome=result.outcome;card.dataset.runId=result.runId;
  const plate=!compact&&!result.compact&&banner?resultArtFile(missionArt,result.missionId,result.art):'';
  // With a plate the card is two columns: the whole plate over the kicker, title and epilogue on the left; every section and Continue
  // on the right (only that column scrolls). Without one the head and sections are as they always were.
  const aside=plate?add(card,'div',undefined,'mission-result-aside'):null;
  const frame=aside?banner(aside,plate,{wide:true}):null;
  if(aside&&!frame)aside.remove();
  const head=add(frame?aside:card,'div',undefined,'mission-result-head');
  add(head,compact?'strong':'p',resultKicker(result),compact?'mission-result-outcome':'mission-result-kicker');
  add(head,compact?'span':'h2',(compact?' · ':'')+result.title,compact?'mission-result-title':'mission-result-name');
  if(result.epilogue)add(head,'p',result.epilogue,'mission-epilogue mission-result-epilogue');
  if(frame)card.classList.add('wide');
  const body=frame?add(card,'div',undefined,'mission-result-main'):card;
  // Wide: the sections scroll in their own list and Continue sits in a footer under it, so it is always visible.
  const list=frame?add(body,'div',undefined,'mission-result-scroll'):body;
  for(const section of sections){
    if(compact&&section.id==='choices')continue;
    const box=add(list,'section',undefined,'mission-result-section');box.dataset.section=section.id;
    const title=add(box,'h3',undefined,'mission-result-heading');
    add(title,'span',icons[section.id]||'','mission-result-icon').setAttribute('aria-hidden','true');
    title.append(document.createTextNode(section.title));
    if(section.big){add(box,'p',section.big,'mission-result-credits'+(section.tone==='gain'?' gain':''));continue;}
    for(const row of section.rows){
      const line=add(box,'div',undefined,'mission-result-row'+(row.tone?' '+row.tone:'')+(row.rarity?' gear':'')+(row.warn?' warn':''));
      if(row.rarity)line.dataset.rarity=row.rarity;
      if(row.glyph){const marker=add(line,'span',row.glyph,'mission-result-marker '+row.tone);marker.title=row.hint||'';marker.setAttribute('role','img');marker.setAttribute('aria-label',row.hint||row.text);}
      if(row.mark)add(line,'span',row.mark,'mission-result-mark');
      const body=add(line,'span',undefined,'mission-result-body');
      add(body,'span',row.text,'mission-result-text');
      if(row.label)add(body,'small',row.label,'mission-result-rarity');
      if(row.note)add(body,'small',row.note,'mission-result-note');
      if(row.delta)add(line,'span',row.delta,'mission-result-delta');
    }
  }
  if(onContinue){
    const footer=frame?add(body,'div',undefined,'mission-result-footer'):body;
    const done=add(footer,'button','Continue','mission-result-continue');done.type='button';done.onclick=onContinue;
  }
  return card;
}

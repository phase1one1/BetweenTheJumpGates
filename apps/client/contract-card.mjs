// The Contracts terminal's detail panel (owner 2026-12-19: list and detail): art banner, title, the job, then a short facts row, one disclosure
// for everything else and an action bar that is always visible. No CSS or offer-card.js import here, so Node tests can load it.
import {riskTexts} from '../../packages/sim/mission-brief.mjs';
import {contractArtFile,contractTemplateOf} from '../../packages/sim/mission-art.mjs';
import missionArt from '../../content/missions/mission-art.json' with {type:'json'};

export function el(parent,tag,text,className){
  const node=document.createElement(tag);
  if(text!==undefined)node.textContent=text;
  if(className)node.className=className;
  parent.append(node);
  return node;
}

const ESCORT=/^Keep (.+) safe until it reaches (.+)$/;
const MARKED='the marked point in ';
// Consecutive "Keep X safe until it reaches Y" steps for one ship fold into "Escort X: A → B → C"; other steps stay as written.
export function routeLine(steps=[]){
  const parts=[];
  for(let i=0;i<steps.length;i++){
    const match=ESCORT.exec(steps[i]);
    if(!match){parts.push(steps[i]);continue;}
    const ship=match[1],places=[match[2]];
    while(i+1<steps.length){
      const next=ESCORT.exec(steps[i+1]);
      if(!next||next[1]!==ship)break;
      if(next[2]!==places[places.length-1])places.push(next[2]);
      i++;
    }
    const plain=place=>place.startsWith(MARKED)?place.slice(MARKED.length):place;
    parts.push(places.length>1?'Escort '+ship+': '+places.map(plain).join(' → '):'Escort '+ship+' to '+places[0]);
  }
  return parts.join(' · ');
}

const KIND={convoy:'Escort',intercept:'Intercept',delivery:'Delivery',supply:'Supply',observation:'Survey',strike:'Strike',favour:'Favour',recovery:'Recovery',operation:'Operation'};
// "Escort · 1 jump · Level 14": the kind of work, the distance and the level; "No combat" only when nothing will shoot at you.
export function contractMeta(contract,template=''){
  const jumps=contract.jumps?contract.jumps+(contract.jumps===1?' jump':' jumps'):template==='supply'?'':'No jump';// a supply order's goods are somewhere else: "No jump" would mislead
  return [KIND[template]||'Contract',jumps,contract.threat?'Level '+contract.level:quietTag(contract)].filter(Boolean).join(' · ');
}
// The generated default ("Light opposition") says nothing, so only a real route risk is shown.
export const routeRisk=contract=>contract?.risk&&contract.risk!=='Light opposition'?contract.risk:'';

// [label, text] pairs for the terms list; an empty one is left out.
export function contractTerms(row){
  const brief=row.brief;
  const terms=[['Route',routeLine(row.steps||[])]];
  if(row.contract?.bounty)terms.push(['Wanted',row.contract.bounty.captain+'. '+row.contract.bounty.hook]);
  if(brief?.success)terms.push(['Success',brief.success]);
  if(brief?.failure)terms.push(['Failure',brief.failure]);
  return terms.filter(([,text])=>text);
}

export function boardHead(info){
  return 'Posted by '+info.issuer+' · Standing '+info.standingNow+' · Active contracts '+info.active+' of '+info.cap
    +(info.done?' · '+info.done+' contract'+(info.done===1?'':'s')+' finished for this issuer':'');
}

// A job without a fight of its own. In a war zone the way there is not peaceful, so the tag doesn't promise that.
export const quietTag=contract=>contract.war>0?'No fight in the job':'No combat';
export const warLine=contract=>'War level '+contract.war+' in the area: '+(contract.threat?'the level, pay and opposition are raised.':
  'the pay is raised. The job itself has no fight in it, but warships hunt on the way and may attack you.');
export const payOf=row=>Number.isFinite(row.rewards?.credits)?row.rewards.credits.toLocaleString('en-US')+' cr':'';
// The plate for a row's template ('' for none: the list shows a plain tile and the detail no banner).
export const plateOf=row=>contractArtFile(missionArt,contractTemplateOf(row.id));

// `actionButton(root,action,row)`, `disclosure(root,id,label)`, `reward` (the full reward text) and `collection(details)` come from mission-system-ui.js.
// banner(box,file,{plate}) draws the template's plate (mission-art-banner.js) first in `box`.
export function renderContractDetail(root,row,{actionButton,disclosure,reward,collection,pickLevel,banner}){
  const card=el(root,'article',undefined,'contract-detail');
  const brief=row.brief,contract=row.contract,template=contractTemplateOf(row.id);
  const plate=banner?plateOf(row):'';
  if(plate)banner(el(card,'div',undefined,'contract-detail-art'),plate,{plate:true});
  const body=el(card,'div',undefined,'contract-detail-body');
  el(body,'h3',row.title);
  // Someone who has never heard of these people reads from the top: what to do, why, then what it asks of them.
  const job=brief?.job||row.premise;
  if(job)el(body,'p',job,'contract-card-job');
  if(row.premise&&row.premise!==job)el(body,'p',row.premise,'contract-card-premise');
  if(contract.bounty){const wanted=el(body,'p',undefined,'contract-card-wanted');el(wanted,'span','Wanted','contract-card-label');wanted.append(document.createTextNode(contract.bounty.captain+'. '+contract.bounty.hook));}
  const needs=row.needs||[],risk=routeRisk(contract);
  const facts=el(body,'div',undefined,'contract-card-facts');
  const fact=(heading,lines,className)=>{const texts=lines.filter(Boolean);if(!texts.length)return;const box=el(facts,'section',undefined,className);el(box,'h4',heading,'contract-card-label');for(const text of texts)el(box,'p',text);};
  // Without a fight or a hold requirement, the first fact is what to bring or do: a supply order's goods and amount are only in its steps.
  if(contract.threat)fact('Threat',[contract.threat,...needs],'contract-card-threat');
  else if(needs.length)fact('You need',needs,'contract-card-needs');
  else fact('What to do',[routeLine(row.steps||[])],'contract-card-todo');
  fact('You fail if',[brief?.failure],'contract-card-failure');
  fact('What it changes',contract.changes||[],'contract-card-changes');
  // Everything else, in one place.
  const details=disclosure(body,String(row.id)+':collection','More detail · background, route, payment and collection');
  const note=(label,text,className)=>{if(!text)return;const p=el(details,'p',undefined,className);el(p,'span',label,'contract-card-label');p.append(document.createTextNode(text));};
  if(contract.topic){const p=el(details,'p',undefined,'contract-card-topic');el(p,'span','What’s going on','contract-card-label');el(p,'b',contract.topic.title+'. ');p.append(document.createTextNode(contract.topic.text));}
  for(const [label,text] of contractTerms(row))if(label!=='Wanted'&&label!=='Failure')note(label,text);
  note('Reward',reward,'mission-reward');
  const risks=riskTexts(brief);
  note('Route risk',risk);
  if(risks.length)note('Risks',risks.join(' · '),'mission-risk');
  if(contract.effect)el(details,'p',contract.effect);
  if(contract.war>0)el(details,'p',warLine(contract));
  if(!brief&&row.stakes)el(details,'p',row.stakes,'mission-risk');
  collection(details);
  // The action bar never scrolls away.
  const bar=el(card,'div',undefined,'contract-detail-bar');
  const pay=el(bar,'p',undefined,'contract-card-reward');
  el(pay,'strong',payOf(row)||'Paid on completion','contract-card-pay');
  const gear=row.rewards?.possibleGear??contract.possibleGear;
  // The first tier only: every chance is in the reward line under More detail.
  if(gear){const [first,...better]=String(gear).split(', ');const label=contract.gearCertain?'Certain gear: ':'Possible gear: ',g=el(pay,'span',label+first+(better.length?' or better':''),'contract-card-gear');g.title=label+gear;}
  const controls=el(bar,'div',undefined,'contract-card-deal');
  // The level picker (owner 2026-12-05): any level from 1 to the pilot's own; only a contract flown at the current level moves the ladder.
  if(pickLevel&&contract.threat&&contract.max>contract.min){
    const picker=el(controls,'label',undefined,'contract-level-picker');
    picker.append(document.createTextNode('Fly at '));
    const select=el(picker,'select');select.dataset.missionLevelPicker=row.id;select.title='A lower level pays less and never changes your level, win or lose.';
    for(let value=contract.max;value>=contract.min;value--){const option=el(select,'option',value===contract.max?'Level '+value+' (current)':'Level '+value);option.value=String(value);option.selected=value===contract.level;}
    select.onchange=()=>pickLevel(Number(select.value));
    el(picker,'span',contract.level<contract.current?' pays less, level unchanged':' win +1, loss -1','contract-level-note');
  }
  const actions=row.actions||[{id:'accept',action:'accept',label:'Accept and track',enabled:!row.blockedReason,reason:row.blockedReason}];
  const buttons=el(controls,'div',undefined,'mission-actions');
  for(const action of actions)actionButton(buttons,action,row);
  if(row.blockedReason&&!actions.some(action=>action.reason===row.blockedReason))el(body,'p',row.blockedReason,'mission-block');
  return card;
}

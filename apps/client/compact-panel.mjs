import {factRows,permitNames} from '../../packages/sim/compact-summary.mjs';
// "Your compact" (owner 2026-11-29): the Pilot screen section that says what a held compact (and the technomage haven authorization)
// gives and where to go. Everything shown comes from `state.missionSystem.compact`, the server's view-model (packages/sim/compact-summary.mjs)
// built from the real route, catalogue, fit and mission data. `plot({systemId,siteId})` plots a course with the existing route planner.
const add=(parent,tag,text,className)=>{const node=document.createElement(tag);if(text!==undefined)node.textContent=text;if(className)node.className=className;parent.append(node);return node;};

function permitCard(root,facts,{plot,breakSpent=false}){
  const card=add(root,'article',undefined,'pilot-compact-card');card.dataset.permit=facts.permit;
  add(card,'h4',facts.name+' · '+facts.patron);
  const list=add(card,'dl');list.setAttribute('aria-label',facts.name);
  for(const row of factRows(facts)){add(list,'dt',row.label);add(list,'dd',row.text);}
  if(facts.missions?.length){
    add(list,'dt','Your patron expects');
    add(list,'dd',facts.missions.map(mission=>'Chapter '+mission.chapter+' · '+mission.title+(mission.done?' (done)':'')).join('; ')+'. It calls on you there.');
  }
  add(list,'dt','Breaking it');
  const breakText=facts.canBreak
    ? breakSpent?'You already broke a compact. This compact stands.':facts.breakCost.join(' ')+' Speak to '+facts.broker+'.'
    : 'This authorization cannot be broken. It is independent of compacts.';
  add(list,'dd',breakText);
  const go=add(card,'button','Plot course to '+facts.road.destination.name);go.type='button';go.className='pilot-compact-plot';
  go.onclick=()=>plot?.({systemId:facts.road.destination.systemId,siteId:facts.road.destination.portId});
  return card;
}

export function compactPanel(parent,summary,options={}){
  const ended=(summary?.withdrawn??[]).filter(patron=>patron!==summary.compact?.permit);
  if(!summary||(!summary.compact&&!summary.haven&&!summary.broken&&!ended.length))return null;
  const section=add(parent,'section',undefined,'pilot-compact');section.dataset.compactPanel='true';
  add(section,'h3','Your compact');
  if(summary.compact)permitCard(section,summary.compact,{...options,breakSpent:summary.broken});
  else if(summary.broken&&summary.brokenFrom)add(section,'p','You broke the '+(permitNames[summary.brokenFrom]??'compact')+'. A compact can be broken only once, and it is not offered again.');
  for(const patron of ended)add(section,'p',(patron==='vorlon'?'The Vorlons':'Mr Morden’s associates')+' ended your compact for what you did. It is not offered again.');
  if(summary.haven)permitCard(section,summary.haven,options);
  return section;
}

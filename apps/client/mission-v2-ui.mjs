import {systemNames} from '../../packages/sim/galaxy-sortie.mjs';
import {portById} from '../../packages/sim/port-services.mjs';
import {itemMass,storageStatus} from '../../packages/sim/outfit-storage.mjs';
import {inventoryDisplayName} from '../../packages/sim/catalog-presentation.mjs';
import {rarityLabel} from './rarity-label.mjs';
import {inventoryArtwork} from './loot-desk.js';
import {missionGuidance} from './mission-guidance.mjs';
import {passiveWait} from './mission-navigation.mjs';
import {navigateLabel,stepHeading,stepText} from './mission-step-text.mjs';
import {renderNodeVoices} from './node-voices-ui.mjs';
const add=(root,tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;root.append(e);return e;};
const location=(systemId,portId)=>{const port=portById.get(portId);return [systemNames[systemId]||systemId,port?.name||portId,port?.berth].filter(Boolean).join(' · ');};
const paid=claim=>claim.credits?.paid?`${claim.credits.amount} cr ${claim.credits.amount===0?'settled':'received'}`:`${claim.credits?.amount??0} cr awaiting settlement`;
function finishText(finish){if(finish?.kind==='atCompletion')return 'Automatic at completion; no berth trip required.';if(finish?.kind==='dock')return 'Automatic at '+location(finish.systemId,finish.portId)+'.';return '';}
function finishOptions(terms){const results=[];function visit(f){if(!f)return;if(f.kind==='byPreviousNode'){Object.values(f.options||{}).forEach(visit);return;}const label=finishText(f);if(label&&!results.includes(label))results.push(label);}Object.values(terms?.success||{}).forEach(visit);return results;}
function addClaim(root,claim,pilot,state,navigate,actionButton,selectedRunId,manageEquipment){
 const card=add(root,'article',undefined,'mission-v2-claim');add(card,'h4',claim.title);add(card,'p',paid(claim),'mission-reward');
 const item=claim.item||{status:'none'};if(item.status==='pending'||item.status==='delivered'){
  const row=add(card,'div',undefined,'mission-v2-item');const art=inventoryArtwork({...item,baseOutfitId:item.baseOutfitId||item.outfitId||item.template||item.id||'unknown'});if(art)row.append(art);
  const content=add(row,'div');add(content,'strong',inventoryDisplayName(item));const weight=itemMass(item);add(content,'p',`${rarityLabel(item.rarity)||'Equipment'} · ${weight.toLocaleString('en-US')} kg · ${item.status==='delivered'?'delivered':'waiting for delivery'}`);
  if(item.status==='pending'){const mass=storageStatus(pilot),needed=Math.max(0,weight-mass.remainingKg);if(!claim.requirement)add(content,'p',`Outfit space: ${mass.remainingKg.toLocaleString('en-US',{maximumFractionDigits:1})} kg available; ${needed.toLocaleString('en-US',{maximumFractionDigits:1})} kg more needed.`);if(needed>0&&manageEquipment){if(!pilot.docked)add(content,'p','Dock at a valid berth to jettison an eligible stored outfit.');const manage=add(content,'button','Manage equipment');manage.type='button';manage.dataset.missionControl=claim.runId+':manage';manage.onclick=manageEquipment;}}
 }
 if(claim.personal?.warning)add(card,'p',claim.personal.warning,'mission-block');
 if(claim.personal?.status==='pending'){const permits=claim.personal.pendingPermits||[],missing=permits.filter(p=>!(claim.personal.consents||[]).includes(p));add(card,'p',missing.length?'Personal authorization requires your own consent and eligibility: '+missing.join(', ')+'.':permits.length?'Personal authorization is awaiting settlement or eligibility review.':'Your personal mission outcome is awaiting settlement.','mission-role');}
 if(claim.requirement)add(card,'p',claim.requirement,'mission-block');
 const terms=claim.collectionBlocked&&claim.finish?.kind==='dock'?'Collection blocked. Intended berth: '+location(claim.finish.systemId,claim.finish.portId)+'.':finishText(claim.finish);if(terms)add(card,'p',terms,'mission-role');
 if(claim.finish?.kind==='dock'&&(claim.finish.fallback||claim.finish.fallbackReason)){const details=add(card,'details');add(details,'summary','Collection terms');if(claim.finish.fallback&&!claim.finish.fallbackReason)add(details,'p','If the primary berth becomes unusable or inaccessible, the declared fallback is '+location(claim.finish.fallback.systemId,claim.finish.fallback.portId)+'.');if(claim.finish.fallbackReason)add(details,'p','Fallback recorded: '+claim.finish.fallbackReason);}
 if(!claim.collectionBlocked&&claim.finish?.kind==='dock'&&!(pilot.docked&&state.systemId===claim.finish.systemId&&pilot.portId===claim.finish.portId))navigate(card,{id:claim.runId+':reward',systemId:claim.finish.systemId,siteId:claim.finish.portId},'Navigate to collection berth');
 for(const action of claim.actions||[])if(['track','consent'].includes(action.action)&&claim.runId!==selectedRunId)actionButton(card,action,claim);
 return card;
}
function cardStatus(claim){if(!claim)return '';const parts=[paid(claim)];if(claim.item?.status==='pending')parts.push('equipment waiting');else if(claim.item?.status==='delivered')parts.push('equipment delivered');if(claim.personal?.status==='pending')parts.push('personal authorization pending');return parts.join(' · ');}
// The Journal lists active work, tracking, rewards and history. Offers are given by people in venues (E4), so unaccepted work shows
// only as leads (renderLeads); choices are answered in their scenes (landing screen or flight hail), never here.
export function renderSharedMission(root,{model,pilot,state,actionButton,renderResult,navigateButton,renderLeads,renderPrizes,legacyRewards,manageEquipment,replay=false}){
 if(!replay){add(root,'p','Shared rewards are automatic for eligible pilots.','mission-role');const help=add(root,'details',undefined,'mission-v2-help');add(help,'summary','How missions are shared');add(help,'p','Selected pilots connected in this world when an operation is accepted or while it is active enter its reward audience. Their eligibility remains if they disconnect; first arrivals after resolution do not qualify. Connected pilots join story missions automatically; use Leave mission to step out, and Join mission to come back. Tracking another operation does not end your existing help.');}
 const selected=model.active,claims=replay?[]:model.claims||[],active=model.activeRuns||[];
 const doing=add(root,'section',undefined,'mission-current');if(selected?.status==='active')add(doing,'h3','Active');
 if(!selected){add(doing,'p','Choose an operation to track.');}
 else{
  add(doing,'strong',selected.title);const terminal=selected.status==='success'||selected.status==='failure';
  if(terminal){add(doing,'p',selected.status==='success'?'Completed':'Resolved');const claim=claims.find(c=>c.runId===selected.runId);const summary=cardStatus(claim);if(summary)add(doing,'p',summary,'mission-reward');if(claim){let next;if(claim.personal?.warning)next=claim.personal.warning;else if(claim.collectionBlocked)next=claim.requirement||'Collection is blocked; see the intended berth below.';else if(!claim.credits?.paid&&claim.finish?.kind==='dock')next=claim.requirement?claim.requirement+' Collection: '+location(claim.finish.systemId,claim.finish.portId)+'.':'Dock at '+location(claim.finish.systemId,claim.finish.portId)+' for automatic settlement.';else if(claim.item?.status==='pending'&&claim.finish?.kind==='dock'&&!(pilot.docked&&state.systemId===claim.finish.systemId&&pilot.portId===claim.finish.portId))next=claim.requirement?claim.requirement+' Collection: '+location(claim.finish.systemId,claim.finish.portId)+'.':'Dock at '+location(claim.finish.systemId,claim.finish.portId)+' for automatic delivery.';else if(claim.item?.status==='pending'&&itemMass(claim.item)>storageStatus(pilot).remainingKg)next='Free outfit mass to receive your equipment.';else if(claim.item?.status==='pending')next='Waiting for automatic equipment delivery.';else if(claim.personal?.status==='pending')next='Review your pending personal outcome.';if(next)add(doing,'p',next,'mission-next');}else if(typeof selected.next==='string'&&selected.next)add(doing,'p',selected.next,'mission-next');for(const action of selected.actions||[])if(action.action==='consent')actionButton(doing,action,selected);}
  else{
   if(selected.status==='paused')add(doing,'p','Paused · no helping pilot is currently online.','mission-block');
   if(selected.brief?.job&&!selected.pastFirstStep)add(doing,'p','Your job: '+selected.brief.job,'mission-role');const step=stepText(selected),next=step.line,heading=stepHeading(step);if(heading)add(doing,'small',heading,'mission-step');if(next)add(doing,'p',next,'mission-next');
   if(selected.speaker){const {name,role,channel}=selected.speaker;add(doing,'p',name+' · '+role+' · '+(channel==='message'?'Message':'Conversation transcript'),'mission-speaker');}
   if(selected.text&&selected.text!==next)add(doing,'p',selected.text,'mission-scene');
   renderNodeVoices(doing,selected.voices);
   if(selected.objectives?.length&&selected.objectiveType!=='choice'&&!passiveWait(selected)){const list=add(doing,'ul',undefined,'mission-objectives');for(const o of selected.objectives)if(!o.unlisted)add(list,'li',[o.status==='complete'?'Done':null,o.text||o.title,o.progress].filter(Boolean).join(' · '));}
   const guidance=missionGuidance(selected,pilot);if(guidance&&!next.includes(guidance))add(doing,'p',guidance,'mission-role');
   if(selected.blockedReason)add(doing,'p',selected.blockedReason,'mission-block');
   renderPrizes?.(doing,selected);
   const courses=['all','any'].includes(selected.objectiveType)?(selected.objectives||[]).filter(o=>o.status==='active'&&o.systemId&&(o.siteId||o.targetId||o.position)):[];
   const controls=add(doing,'div',undefined,'mission-actions');if(courses.length){for(const o of courses)navigateButton(controls,{...o,runId:selected.runId,controlId:o.id},o.siteId?navigateLabel(o):'Navigate · '+(o.line||o.text||o.title||'objective'));}else if(!['choice','all','any'].includes(selected.objectiveType)&&!passiveWait(selected)||selected.objectiveType==='choice'&&selected.scene?.kind==='landing'&&!selected.scene.here)navigateButton(controls,selected,navigateLabel(selected));
   const answerHere=selected.objectiveType==='choice'&&selected.scene?.kind==='landing'&&selected.scene.here&&!selected.departureChoice;for(const action of selected.actions||[])if(action.action!=='choose'||answerHere)actionButton(controls,action,selected);
  }
 }
 const pending=claims.filter(c=>!c.credits?.paid||c.item?.status==='pending'||c.personal?.status==='pending');
 if(pending.length){const section=add(root,'section',undefined,'mission-v2-rewards');add(section,'h3','Rewards waiting');for(const claim of pending)addClaim(section,claim,pilot,state,navigateButton,actionButton,selected?.runId,manageEquipment);}
 if(!replay)legacyRewards?.(root);
 const others=replay?[]:active.filter(row=>row.runId!==selected?.runId);if(others.length){const section=add(root,'section',undefined,'mission-v2-others');add(section,'h3','Other operations');add(section,'p','Changing what you track does not end your existing help.','mission-role');for(const row of others){const card=add(section,'article',undefined,'mission-offer');add(card,'h4',row.title);add(card,'p',(row.joined?'Joined':'You left this mission')+(row.status==='paused'?' · paused':''),'mission-role');const task=stepText(row).line;if(task)add(card,'p',task);if(row.joined&&row.alert)add(card,'p',row.alert);const place=location(row.systemId,row.siteId);if(place)add(card,'small',place);if(row.blockedReason)add(card,'p',row.blockedReason,'mission-block');for(const action of row.actions||[])if(['track','helpAndTrack'].includes(action.action))actionButton(card,action,row);}}
 if(!replay)renderLeads?.(root);
 if(!replay){const history=add(root,'details',undefined,'mission-history');add(history,'summary','Recent mission results');for(const row of model.history||[]){if(typeof row!=='string'&&renderResult?.(history,row))continue;add(history,'p',typeof row==='string'?row:[row.title,row.outcome||row.status].filter(Boolean).join(' · '));if(row&&typeof row.epilogue==='string'&&row.epilogue)add(history,'p',row.epilogue,'mission-epilogue');}}
}
export function finishFallbacks(terms){const result=[];function visit(f){if(!f)return;if(f.kind==='byPreviousNode'){Object.values(f.options||{}).forEach(visit);return;}if(f.kind==='dock'&&f.fallback){const label='If '+location(f.systemId,f.portId)+' becomes unusable or inaccessible, the declared fallback is '+location(f.fallback.systemId,f.fallback.portId)+'.';if(!result.includes(label))result.push(label);}}Object.values(terms?.success||{}).forEach(visit);return result;}
// Where a success pays, when that is one berth whatever the outcome: "Mokafa Station (Mokafa)". Empty when it pays at once or depends.
export function payPlace(terms){
  const places=new Set();let elsewhere=false;
  function visit(finish){if(finish?.kind==='byPreviousNode')Object.values(finish.options||{}).forEach(visit);else if(finish?.kind==='dock')places.add(finish.systemId+'/'+finish.portId);else elsewhere=true;}
  Object.values(terms?.success||{}).forEach(visit);
  if(elsewhere||places.size!==1)return '';
  const [systemId,portId]=[...places][0].split('/'),port=portById.get(portId)?.name,system=systemNames[systemId];
  return port?port+(system&&!port.includes(system)?' ('+system+')':''):'';
}
export {finishText,finishOptions};

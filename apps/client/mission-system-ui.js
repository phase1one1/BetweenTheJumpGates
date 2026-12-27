import {noticeOver,runStage} from './mission-notice-lifetime.mjs';
import {stateKey} from './state-key.js';import {missionUiParts} from './port-key.mjs';import {noteRedraw} from './redraw-watch.js';import {renderKeptPages} from './kept-page-ui.js';import {renderWordJournal} from './word-journal-ui.js';import {createCasebook} from './casebook-ui.js';import {systemNames} from '../../packages/sim/galaxy-sortie.mjs';
import {pressHeld} from './press-hold.mjs';
import {privateFlightWords} from './private-flight-words.mjs';
import {rewardFamilies,missionRewardOdds} from '../../packages/sim/loot-sources.mjs';
import {rangerQualified,rangerCommissionPort} from '../../packages/sim/white-star.mjs';
import {choiceFlightHandoff} from './mission-choice-handoff.mjs';
import {rarityLabel} from './rarity-label.mjs';
import {setText} from './dom-text.mjs';
import {missionGuidance} from './mission-guidance.mjs';
import {waitingSceneAt,departureGuard,sceneHeading,choiceButtonText,sceneSpeaker} from '../../packages/sim/departure-catch.mjs';
import {hailedRows,flightPanelActions,sceneCardAnswers,debriefRetryHint} from './mission-flight-scenes.mjs';
import {portById} from '../../packages/sim/port-services.mjs';
import {rewardLine,riskTexts} from '../../packages/sim/mission-brief.mjs';
import {navalLicenceLabel} from '../../packages/sim/naval-commissions.mjs';
import './mission-system.css';
import {bindTabs,markTabs} from './tab-list.mjs';
import {attachQuestGuide} from './quest-guide-dialog.mjs';
import {renderNodeVoices} from './node-voices-ui.mjs';
import {offerSections,offerReward} from './offer-card.js';
import {boardHead,quietTag,warLine} from './contract-card.mjs';
import {createContractBoard} from './contract-board.mjs';
import {renderSharedMission,finishOptions,finishFallbacks,payPlace} from './mission-v2-ui.mjs';
import {createPrizeReveals} from './mission-prize-reveal.js';
import {poolName} from '../../packages/sim/reward-pool.mjs';
import {prizeNotice} from './prize-place.mjs';
import {renderMissionResult,setResultNext,resultNotice,resultWorthShowing,resultPopDue} from './mission-result-ui.mjs';
import {addArtBanner} from './mission-art-banner.js';
import {addDockedSceneArt,portraitIds} from './mission-scene-art.js';
import {catchSpeaker} from './dock-scene-view.mjs';
import {choiceFactParts,listedFacts} from './choice-facts.js';
import {createDockScene} from './dock-scene.js';
import {flightObservation} from './mission-observe.mjs';
import {hasTerminalCampaignReplay} from './campaign-replay-ui.mjs';
import {alertView,areaView,clockView,checklistView,drawDefenseGrid,defenseGridView} from './mission-objective-view.mjs';
import {navigateLabel,responseStage,stepHeading,stepReason,stepText} from './mission-step-text.mjs';
import {drawBattleBar,drawWardBar,orderMeters} from './battle-view.mjs';

const byId=id=>document.getElementById(id);
function line(root,tag,value,className){
  const node=document.createElement(tag);
  if(value!==undefined)node.textContent=value;
  if(className)node.className=className;
  root.append(node);return node;
}
function sceneText(root,row){
  if(!row.italicParagraphs?.length){line(root,'p',row.text,'mission-scene');return;}
  const scene=line(root,'p',undefined,'mission-scene');
  for(const [index,paragraph] of row.text.split('\n\n').entries()){
    if(index>0)scene.append('\n\n');
    if(row.italicParagraphs.includes(index))line(scene,'em',paragraph);
    else scene.append(paragraph);
  }
}
// The flight panel's objective checklist (rebuilt only when its lines change) and time-limit countdown (its text rewritten each second).
let checklistKey='';
function drawObjectives(row,state){
  const {battle,ward}=state??{};
  const active=row&&!['success','failure'].includes(row.status),list=active?checklistView(row):[],clock=active?clockView(row,state?.chargeBeams,state?.traffic):null;
  drawDefenseGrid(byId('defenseGrid'),active?row:null);
  drawBattleBar(byId('battleBar'),active?battle:null);
  const protectedShip=row?.wardHull??ward;
  drawWardBar(byId('wardBar'),active?protectedShip:null);
  if(active&&(battle||protectedShip))orderMeters(byId,defenseGridView(row),battle,protectedShip);
  const listEl=byId('missionChecklist'),clockEl=byId('missionClock');
  if(!listEl||!clockEl)return;
  const key=JSON.stringify(list);
  if(key!==checklistKey){
    checklistKey=key;noteRedraw('mission-checklist');
    listEl.replaceChildren(...list.map(item=>{
      const li=document.createElement('li');
      li.dataset.done=String(item.done);
      if(item.failed)li.dataset.failed='true';
      if(item.lost)li.dataset.lost='true';
      if(item.note)li.dataset.note='true';
      li.textContent=item.text;
      li.setAttribute('aria-label',(item.note?'':item.failed?'Failed: ':item.lost?'Lost: ':item.done?'Done: ':'To do: ')+item.text);
      return li;
    }));
  }
  listEl.hidden=!list.length;
  clockEl.hidden=!clock;
  const areaEl=byId('missionArea'),area=active?areaView(row):null;
  if(areaEl){areaEl.hidden=!area;if(area){setText(areaEl,area.text);areaEl.dataset.warning=String(area.warning);}}
  if(clock){setText(clockEl,clock.text);clockEl.dataset.warning=String(clock.warning);}
  const grid=byId('chargingPlatforms');
  if(grid){
    grid.hidden=!clock?.platforms;
    if(clock?.platforms)setText(grid,clock.platforms.map(name=>name.replaceAll(' ','\u00a0')).join(', '));
  }
}
const words=value=>typeof value==='string'?value:Array.isArray(value)?value.map(words).filter(Boolean).join(' · '):'';
const locationName=row=>[systemNames[row.systemId || row.contact?.systemId] || row.systemId || row.contact?.systemId,row.location?.name || row.location?.portName].filter(Boolean).join(' · ');
// A compact scene is a conversation, not work (owner 2026-11-29): the Journal, the operations line and the scene cards never list it.
const isConversation=row=>row?.kind==='compact';
function withoutConversations(model){
  if(!model||!(isConversation(model.active)||(model.activeRuns||[]).some(isConversation)))return model;
  return {...model,active:isConversation(model.active)?null:model.active,...(model.activeRuns&&{activeRuns:model.activeRuns.filter(row=>!isConversation(row))})};
}
const licensedFactions={centauri_prime:'Centauri',narn:'Narn',minbar:'Minbari',zhabar:'Drazi'};
function rewardText(reward,detailed=false,shared=false){
  if(typeof reward==='string')return reward;
  const parts=[(!shared&&reward?.summary) || (Number.isFinite(reward?.credits)?reward.credits+' cr for each '+(shared?'eligible pilot':'pilot on this mission'):null),
    words(reward?.standing),words(reward?.outfits)];
  if(reward?.gear==='never')parts.push('This mission’s equipment goes only to a pilot with a patron’s compact, and you have none');
  else if(reward?.gear==='depends'&&reward.rewardFamily)parts.push('Perhaps a piece of equipment ('+(rewardFamilies[reward.rewardFamily]||reward.rewardFamily)+'): what you do on the mission decides whether there is one');
  else if(reward?.rewardFamily)parts.push('One equipment item per '+(shared?'eligible pilot':'pilot on this mission')+' on success ('+(rewardFamilies[reward.rewardFamily] || reward.rewardFamily)+')');
  if(reward?.rewardFamily&&detailed){
      const odds=reward.odds || missionRewardOdds;
      parts.push('Independent roll for each pilot: '+['Regular','Rare','Unique'].map(rarity=>rarityLabel(rarity)+' '+odds[rarity]+'%').join(' · '));
      parts.push('Added to your equipment storage when mass allows; otherwise collect it at the issuer’s berth');
  }
  for(const permit of reward?.permits || [])parts.push(shared?(permit==='haven'?'Haven authorization is personal and independent of compacts.':'The '+permit+' compact is personal and exclusive with the opposing compact; an existing opposing compact is never replaced.')+' Accepting consents; other helpers must explicitly consent.':permit==='haven'?'Technomage haven personal route authorization on success; accepting or joining consents. Independent of compacts.':(permit==='vorlon'?'Vorlon':'Shadow')+' compact personal route authorization on success; accepting or joining consents. This compact is exclusive and prevents signing the opposing '+(permit==='vorlon'?'Shadow':'Vorlon')+' compact; an existing opposite compact is never replaced.');
  for(const license of reward?.licenses || []){
    const naval=navalLicenceLabel(license);
    parts.push(naval?naval+' on success for the pilot accepting this assignment':
      (licensedFactions[license.vendor] || license.vendor)+' '+(license.level>=4?'advanced':'basic')+' hull licence on success'+(shared?' for qualifying helpers':''));
  }
  return parts.filter(Boolean).join(' · ') || 'Rewards shown by the issuer.';
}

// A mission's own prize list (rewards.pool), with its odds: in the offer's details and on the Journal page.
function prizeList(root,reward){
  if(!reward?.pool)return;
  line(root,'p',(reward.gear==='depends'?'Depending on what you do on the mission, one':'One')+' of these'+(reward.poolFrom?' from '+reward.poolFrom:'')+' for each pilot, drawn by chance when the mission ends:','mission-reward');
  const list=line(root,'ul',undefined,'mission-prize-odds');
  for(const row of reward.pool)line(list,'li',row.odds+'% · '+poolName(row)+' ('+(row.hull?'a ship':rarityLabel(row.grade))+')');
  line(root,'p','You never get something you already have, or a part no better than the one you are flying: the other odds go up instead. If nothing is left, you are paid the list’s value.');
}

export function createMissionSystemUi({send,pause,resume,plot,accepted,replay,stationAlert,sceneTabs,portOrder,prizeCue,felt}){
  const dialog=byId('campaignJournal'),page=byId('journalPage'),openButton=byId('openStory');
  const tabButtons=[...dialog.querySelectorAll('[data-journal-tab]')];
  let journalTab='operations';
  const tabMemory={operations:{scroll:0},campaign:{scroll:0},word:{scroll:0}};
  function rememberJournalTab(){
    const memory=tabMemory[journalTab];if(!memory)return;
    memory.scroll=page.scrollTop;
  }
  function selectJournalTab(name,focus=true){
    if(!tabMemory[name]||name===journalTab)return;
    rememberJournalTab();journalTab=name;
    if(journalTab==='campaign')replay?.openJournal();
    const current=tabButtons.find(button=>button.dataset.journalTab===journalTab);
    markTabs(tabButtons,current);
    page.setAttribute('aria-labelledby',current?.id||'journalTabOperations');
    if(dialog.open)renderJournal(true);
    if(focus)current?.focus({preventScroll:true});
  }
  bindTabs(tabButtons,button=>selectJournalTab(button.dataset.journalTab));
  const previousOpen=openButton.onclick;
  attachQuestGuide(dialog);
  const flight=byId('missionFlight'),dock=byId('missionDock');
  const flightObserve=document.createElement('div');flightObserve.id='flightObserve';flightObserve.hidden=true;byId('trackedActions').before(flightObserve);
  // Every pilot in a replay, the starter or a follower, can leave it from the operations card (co-op replay, owner 2026-12-05).
  const leaveReplay=document.createElement('button');leaveReplay.type='button';leaveReplay.id='leaveReplay';leaveReplay.textContent='Leave replay';leaveReplay.hidden=true;
  leaveReplay.dataset.missionControl='replay:leave';leaveReplay.onclick=()=>replay?.cancel?.();byId('trackedActions').after(leaveReplay);
  const followNotice=document.createElement('p');followNotice.id='replayFollowNotice';followNotice.hidden=true;followNotice.setAttribute('role','status');leaveReplay.before(followNotice);
  const findWork=document.createElement('button');findWork.type='button';findWork.id='findMission';
  findWork.textContent='Find work · Journal';
  findWork.hidden=true;byId('dispatch').after(findWork);findWork.onclick=()=>openButton.click();
  let state,pilot,model,signature,openedBy,pendingChoice,resumeOnClose=false,pendingAfter,seenResults,rawModel,compactBaseline,lastConverseAt=0;
  // E7: the full-screen reward summary, and E8: the after-action consequence notice.
  const resultDialog=document.createElement('dialog');resultDialog.id='missionResult';resultDialog.className='mission-result';resultDialog.setAttribute('aria-label','Mission result');
  const aftermath=document.createElement('aside');aftermath.className='mission-aftermath';aftermath.hidden=true;aftermath.setAttribute('role','status');
  document.body.append(resultDialog,aftermath);
  const prizes=createPrizeReveals({getPilot:()=>pilot,getState:()=>state,portOrder:fields=>portOrder?.(fields),playCue:grade=>prizeCue?.(grade)});
  let resumeAfterResult=false,aftermathTimer,heldResultId,noticeAbout;
  const resultFor=runId=>(pilot?.account?.missionResults||[]).find(entry=>entry.runId===runId);
  function showResult(result){
    // Render once per result: rebuilding the card on every snapshot made the Continue button flash and swallow clicks.
    if(resultDialog.open&&resultDialog.dataset.runId===result.runId)return;
    if(!resultWorthShowing(result))return;
    prizes.clear();resultDialog.replaceChildren();resultDialog.dataset.runId=result.runId;
    renderMissionResult(resultDialog,result,{pullHints:model?.pullHints,items:pilot?.account?.items,pendingLoot:pilot?.account?.pendingLoot,onContinue:()=>resultDialog.close(),banner:addArtBanner,prize:prizes.mount,training:pilot?.training,leads:model?.leads,felt:state?.playLog?felt:undefined});
    if(resultDialog.open){return;}
    resumeAfterResult=!pilot?.docked&&document.body.classList.contains('flying-pointer');
    pause();resultDialog.showModal();resultDialog.scrollTop=0;resultDialog.querySelector('.mission-result-continue')?.focus({preventScroll:true});
  }
  // Enter closes the result from anywhere on it that has no Enter of its own; O opens the next sealed case. One listener for the
  // dialog's life: the card inside is what is rebuilt.
  resultDialog.addEventListener('keydown',event=>{
    if(event.repeat||event.altKey||event.ctrlKey||event.metaKey||event.shiftKey)return;
    if(event.code==='KeyO')resultDialog.querySelector('.mission-prize[data-phase="sealed"] .shipping-container-trigger')?.click();
    else if(event.key==='Enter'&&!event.target.closest?.('button,summary,a,input,select'))resultDialog.close();
    else return;
    event.preventDefault();
  });
  resultDialog.addEventListener('close',()=>{
    showPrizeNotice(resultFor(resultDialog.dataset.runId));prizes.clear();
    if(resumeAfterResult)requestAnimationFrame(()=>{if(model&&!pilot?.docked&&!document.querySelector('dialog:modal'))resume?.();});
    resumeAfterResult=false;
  });
  // CSS anchors it below the radio card and the law banner (mission-system.css). An anchor must come earlier in the document than what hangs
  // from it, and the banner is added after this file runs, so the notice moves to the end before it shows.
  function placeAftermath(){aftermath.dataset.kind=noticeAbout?.kind??'';if(document.body.lastElementChild!==aftermath)document.body.append(aftermath);}
  function showAftermath(choice){
    clearTimeout(aftermathTimer);aftermath.replaceChildren();
    line(aftermath,'strong',choice.label);line(aftermath,'p',choice.consequence);
    noticeAbout={kind:'choice',runId:choice.runId,docked:!!pilot?.docked,stage:runStage(model,choice.runId)};
    placeAftermath();aftermath.hidden=false;aftermath.onclick=()=>{aftermath.hidden=true;};
    aftermathTimer=setTimeout(()=>{aftermath.hidden=true;},pilot?.docked?14000:6000);// in flight it can lie over the crosshair
  }
  // The result just closed: what is still loose, and where. Opened or not, nothing was lost.
  function showPrizeNotice(result){
    const rows=prizeNotice(result,pilot?.account,prizes.opened);if(!rows.length)return;
    clearTimeout(aftermathTimer);aftermath.replaceChildren();
    for(const row of rows){line(aftermath,'strong',row.name);line(aftermath,'p',row.text);}
    noticeAbout={kind:'prize'};
    placeAftermath();aftermath.hidden=false;aftermath.onclick=()=>{aftermath.hidden=true;};aftermathTimer=setTimeout(()=>{aftermath.hidden=true;},9000);
  }
  // Once per update: pop the result of a mission that settled during this session; show the consequence of the answer just given.
  function settleNotices(){
    if(resultDialog.open){prizes.update();setResultNext(resultDialog,model?.leads);}
    const result=pilot?.account?.missionResult;
    if(seenResults===undefined){seenResults=new Set(result?[result.runId]:[]);}
    let popped=false;
    if(result&&!seenResults.has(result.runId)){
      // Owner 2026-12-03: never open the result over a flying pilot. It waits unseen for the dock; meanwhile a quiet line says so.
      if(resultPopDue(result,{docked:pilot?.docked})||!resultWorthShowing(result)){seenResults.add(result.runId);showResult(result);popped=true;heldResultId=undefined;aftermath.hidden=true;}
      else if(heldResultId!==result.runId){
        heldResultId=result.runId;clearTimeout(aftermathTimer);aftermath.replaceChildren();
        line(aftermath,'strong',resultNotice(result));line(aftermath,'p','Debrief when you dock.');
        noticeAbout={kind:'held'};
        placeAftermath();aftermath.hidden=false;aftermath.onclick=()=>{aftermath.hidden=true;};aftermathTimer=setTimeout(()=>{aftermath.hidden=true;},9000);
      }
    }
    return popped&&resultDialog.open;
  }
  // The answer just given took effect. Docked with no other scene waiting, the scene's own tab says what it did; otherwise the notice does.
  function settleAnswer(quiet){
    if(!pendingAfter)return;
    const {row:asked,action,from}=pendingAfter,row=waitingRows().find(entry=>entry.runId===asked.runId);
    if(row&&sceneKey(row)===from)return;
    pendingAfter=undefined;
    if(quiet)return;
    if(pilot?.docked&&!sceneRows().length)dockScene.answered(asked,action);
    else if(!state.campaignReplay?.active&&!row?.departureChoice&&action.consequence)showAftermath({...action,runId:asked.runId});
  }
  const alert=document.createElement('aside');alert.className='mission-phase-alert';alert.hidden=true;
  // Only the message is announced. The clocks are rewritten each second, so they stay outside the live region.
  const alertText=line(alert,'p'),alertClock=line(alert,'p',undefined,'mission-alert-clock'),alertAlso=line(alert,'p',undefined,'mission-alert-also');
  alertText.setAttribute('role','status');alertClock.setAttribute('role','timer');
  function placeAlert(){
    const modal=[...document.querySelectorAll('dialog:modal')].at(-1);
    const view=alertView(model,{panelHidden:!!pilot?.docked||!!modal}),message=view.text||view.also;
    for(const [node,text,warning] of [[alertText,view.text],[alertClock,view.clock?.text??'',view.clock?.warning],[alertAlso,view.also,view.alsoWarning]]){
      setText(node,text);node.hidden=!text;node.dataset.warning=String(!!warning);
    }
    alert.hidden=!message;
    if(message && modal){
      const tradeHeader=modal.id==='playerTrade'?modal.querySelector('.trade-header'):null;
      if(tradeHeader){if(alert.parentElement!==tradeHeader)tradeHeader.append(alert);}
      else if(alert.parentElement!==modal){
        if(modal===dialog)modal.querySelector('.journal-header').after(alert);else modal.prepend(alert);
      }
    }else{
      const dockAnchor=byId('missionDock');
      const target=pilot?.docked ? dockAnchor.parentElement : byId('dispatch').closest('#assignment');
      if(target && alert.parentElement!==target){
        if(pilot?.docked)target.insertBefore(alert,dockAnchor);else target.prepend(alert);
      }
    }
  }
  const rangerReady=()=>rangerQualified(pilot?.account ?? {})&&!pilot?.account?.rangerCommissionClaimed;
  const expanded=new Map();
  function disclosure(root,id,label){
    const element=line(root,'details');element.open=expanded.get(id)===true;
    line(element,'summary',label);element.ontoggle=()=>expanded.set(id,element.open);return element;
  }
  openButton.onclick=()=>{
    if(!model){previousOpen?.();return;}
    if(journalTab==='campaign')replay?.openJournal();
    resumeOnClose=!pilot?.docked && document.body.classList.contains('flying-pointer');
    pause();openedBy=openButton;const changed=renderJournal();dialog.showModal();if(changed)page.scrollTop=0;placeAlert();
  };
  dialog.addEventListener('close',()=>{
    pendingChoice=undefined;
    if(!model)return;
    (pilot?.docked?openedBy:byId('space'))?.focus({preventScroll:true});
    if(resumeOnClose)requestAnimationFrame(()=>{if(model && !pilot?.docked && !document.querySelector('dialog:modal'))resume?.();});
    resumeOnClose=false;
    placeAlert();
  });
  // The facts under a choice button. The button keeps the label as its name; the facts are its description.
  function choiceFacts(root,action){
    // Three fixed columns (credits, pull marker, standing over the remembered name) so the options of one fork line up; an absent fact leaves its column empty.
    const parts=choiceFactParts(action),{credits,pull}=parts,listed=listedFacts(parts);
    if(!credits&&!pull&&!listed.length)return;
    const row=line(root,'p',undefined,'mission-choice-facts');
    let last=listed[0];
    if(listed.length>1){last=document.createElement('span');last.className='mission-choice-both';last.append(...listed);}
    for(const part of [credits,pull,last])if(part)row.append(part);else line(row,'span','','mission-choice-fact empty');
  }
  const sceneKey=row=>JSON.stringify([row?.nodeTitle,row?.text,row?.status]);
  function actionButton(root,action,row){
    if(action.action==='consent'){const permit=action.permit;const text=permit==='haven'?'Your consent grants your personal technomage haven authorization; it is independent of compacts.':`Your consent grants your personal ${permit} compact if eligible. Vorlon and Shadow compacts are exclusive; an existing opposing compact is never replaced.`;line(root,'p',text,'mission-consent');}
    // An offer that carries its opening scene (openingOf): Accept is that scene's one answer, so there is no second prompt after it.
    const opening=action.action==='accept'?row.opening?.choice:undefined;
    const button=line(root,'button',action.action==='accept'&&!opening?'Accept and track':action.action==='choose'||opening?undefined:action.label || action.action);
    if(action.action==='choose'||opening){
      // Owner 2026-11-29: a choice button says what it does, the label with its consequence underneath.
      const text=choiceButtonText(opening||action);
      line(button,'span',text.label,'mission-choice-label');
      if(text.consequence){line(button,'span',text.consequence,'mission-choice-consequence');button.classList.add('has-consequence');}
    }
    bindAction(button,action,row,opening);
    if(action.reason && action.enabled===false)line(root,'p',action.reason,'mission-block');
    // E8: a choice card is the label plus its facts: credits, the pull marker, one remembered name. The consequence text waits for the action.
    if(action.action==='choose')choiceFacts(root,action);
    else if(opening)choiceFacts(root,opening);
    return button;
  }
  // What pressing an action does, for any button that stands for it (the docked scene draws its own).
  function bindAction(button,action,row,opening){
    button.type='button';
    button.dataset.missionControl=String(row.runId || row.id)+':'+action.id;
    button.disabled=action.enabled===false;
    button.onclick=()=>{
      if(action.action==='abandon'){
        if(!window.confirm('End this shared operation? Current participants will see the outcome and any mission cargo will be released according to the mission terms.'))return;
      }
      const shared=row.policyVersion===2||row.offerRevision!==undefined;
      const order=shared?(action.action==='accept'?{action:'accept',missionId:row.missionId||row.id,offerRevision:row.offerRevision,...(row.contract?.threat&&row.contract.max!==undefined?{level:row.contract.level}:{})}:{action:action.action,runId:row.runId,runRevision:row.revision,...(action.choiceId!==undefined?{choiceId:action.choiceId}:{}),...(action.objectiveId!==undefined?{objectiveId:action.objectiveId}:{}),...(action.permit!==undefined?{permit:action.permit}:{})}):{action:action.action,missionId:row.missionId||row.id,runId:row.runId,choiceId:action.choiceId,objectiveId:action.objectiveId,revision:model.revision};
      if(opening)order.opening=opening.id;
      send(order);
      if(action.action==='choose'&&row.kind!=='compact'&&!row.departureChoice)pendingAfter={row,action,from:sceneKey(row)};
      if(action.action==='choose'&&dialog.open)pendingChoice=shared?{runId:row.runId,runRevision:row.revision}:{runId:row.runId,revision:model.revision};
      if(action.action==='accept')accepted?.();
    };
  }
  function navigateButton(root,row,label='Navigate to objective'){
    if(row.runId && responseStage(row))return;
    const systemId=row.systemId || row.contact?.systemId;
    if(!systemId)return;
    const button=line(root,'button',label);button.type='button';
    button.dataset.missionControl=String(row.controlId || row.runId || row.id)+':navigate';
    button.onclick=()=>{if(dialog.open)dialog.close();plot({...row,systemId,siteId:row.siteId || row.contact?.portId});};
  }
  function details(root,row,showPremise=true,showStakes=true){
    const detail=disclosure(root,String(row.runId || row.id)+':terms','Risks, rewards and crew roles');
    if(row.premise && showPremise)line(detail,'p',row.premise);
    if(row.topic)line(detail,'p','What’s going on: '+row.topic.title+'. '+row.topic.text);
    if(row.stakes && showStakes)line(detail,'p',row.stakes);
    line(detail,'p',rewardText(row.rewards,true,row.policyVersion===2||row.offerRevision!==undefined),'mission-reward');prizeList(detail,row.rewards);
    if(row.requirements?.length)for(const requirement of row.requirements)line(detail,'p',words(requirement));
    if(row.roles?.length)for(const role of row.roles)line(detail,'p',typeof role==='string'?role:role.label+' · '+role.text);
    else line(detail,'p',row.policyVersion===2||row.offerRevision!==undefined?'Connected eligible pilots share the declared credits and items; only helpers earn qualifying personal outcomes.':'Wingmates can join this operation from the Journal. The pilots on it share its outcome and declared rewards.');
    return detail;
  }
  function activeCard(root,compact=false,rowOverride){
    const row=rowOverride||model.active;
    const card=line(root,'section',undefined,'mission-current');
    if(!row){
      line(card,'h3','No active mission');
      line(card,'p','Work is offered by people in bars and venues. Follow a lead below, or talk to the people where you dock.');
      return card;
    }
    line(card,compact?'strong':'h3',row.title);
    const replayFlight=compact&&state?.campaignReplay?.active&&Number.isInteger(row.chapter);
    if(replayFlight)line(card,'p',privateFlightWords(state).now,'campaign-replay-active').setAttribute('role','status');
    const contact=typeof row.contact==='string'?row.contact:row.contact?.name;
    if(contact&&!compact)line(card,'small',contact+(row.contact?.role?' · '+row.contact.role:''));

    const step=stepText(row),heading=stepHeading(step);
    if(heading)line(card,'small',heading,'mission-step');
    if(step.line)line(card,'p',step.line,'mission-next');
    const reason=compact?stepReason(row):'';if(reason)line(card,'p',reason,'mission-reason');
    if(row.text&&!compact&&row.text!==step.line)sceneText(card,row);
    if(!compact)renderNodeVoices(card,row.voices);
    if(compact&&row.recent?.length){
      line(card,'small','What just happened','mission-recent-title');
      const recent=line(card,'ul',undefined,'mission-recent');for(const text of row.recent)line(recent,'li',text);
    }
    if(row.members?.length && (!compact || row.objectiveType==='choice')){
      const names=row.members.map(member=>{
        if(typeof member==='string')return member;
        const where=member.online===false?'offline':member.systemId?(member.inTransit?'in transit from ':'')+(systemNames[member.systemId] || member.systemId):'';
        return [member.name,where].filter(Boolean).join(' — ');
      });
      line(card,'p','On this mission · '+names.join(' · '),'mission-members');
    }
    let controls;
    const blocker=row.blockedReason || row.next?.blockedReason;
    if(blocker)line(card,'p',blocker,'mission-block');
    if(row.actorLabel || row.next?.actorLabel)line(card,'p',row.actorLabel || row.next.actorLabel,'mission-role');
    if(!compact){
      if(row.objectives?.length && row.objectiveType!=='choice'){
        const objectives=line(card,'ul',undefined,'mission-objectives');
        for(const objective of row.objectives){
          if(objective.unlisted)continue;
          const label=objective.text || objective.title;
          line(objectives,'li',[objective.status==='complete'?'Done':objective.status==='failed'?'Not completed':null,label,
            typeof objective.progress==='string'?objective.progress:null].filter(Boolean).join(' · '));
        }
      }
      const guidance=row.joined!==undefined&&missionGuidance(row,pilot);if(guidance&&!step.line.includes(guidance))line(card,'p',guidance,'mission-role');
      const preparation=disclosure(card,String(row.runId)+':preparation','Combat and wing travel preparation');
      line(preparation,'p','At an Outfitter, repair damage, buy matching ammunition and fit useful stored equipment when the service is available.');
      line(preparation,'p','At a gate, wingmates who jump on the same route within a few seconds of each other share one beam lane.');
      details(card,row);
    }
    if(!row.joined && row.rewards?.permits?.length)line(card,'p',rewardText({permits:row.rewards.permits}),'mission-reward');
    controls=line(card,'div',undefined,'mission-actions');
    const composite=['all','any'].includes(row.objectiveType);
    const courses=composite?(row.objectives || []).filter(objective=>objective.status==='active' && objective.systemId && (objective.siteId || objective.targetId)):[];
    if(courses.length){
      for(const objective of courses)navigateButton(controls,{...objective,runId:row.runId,controlId:objective.id},objective.siteId?navigateLabel(objective):'Navigate · '+(objective.line || objective.text || objective.title || 'objective'));
    }else if(!composite)navigateButton(controls,row,navigateLabel(row));
    if(replayFlight){const cancel=line(controls,'button',privateFlightWords(state).leave);cancel.type='button';cancel.dataset.missionControl='replay:cancel';cancel.onclick=()=>replay?.cancel?.();}
    for(const action of row.actions || []){
      if(row.departureChoice&&action.action==='choose')continue;
      if(row.objectiveType==='choice' && action.action==='choose' && !(row.scene?.kind==='landing'&&row.scene.here))continue;
      if(compact && ['abandon','leave'].includes(action.action))continue;
      actionButton(controls,action,row);
    }
    return card;
  }
  // Offer card order: who, situation, your job, steps, success and failure, requirements, risks, one reward line, then
  // payment details folded away. Steps stop at the first choice; later orders are never shown before acceptance.
  // In a venue (E4) the person offering is the one speaking, so the card drops the issuer line and the course to the issuer.
  const offerRewardText=(row,shared)=>row.rewards&&typeof row.rewards==='object'&&Number.isFinite(row.rewards.credits)?rewardLine(row.rewards):rewardText(row.rewards,false,shared);
  // The payment and collection lines of an offer, shared by the offer card and the Contracts terminal's Details.
  function collectionTerms(terms,row,shared){
    line(terms,'p',rewardText(row.rewards,true,shared),'mission-reward');prizeList(terms,row.rewards);
    if(row.completionTerms){
      const finishes=finishOptions(row.completionTerms);
      if(finishes.length>1)line(terms,'p','On success, collection depends on the outcome:','mission-role');
      for(const text of finishes)line(terms,'p',(finishes.length>1?'':'On success: ')+text,'mission-role');
      line(terms,'p','Failure or abandonment settles at completion; no collection trip.','mission-role');
      for(const text of finishFallbacks(row.completionTerms))line(terms,'p',text);
    }
    if(row.roles?.length)for(const role of row.roles)line(terms,'p',typeof role==='string'?role:role.label+' · '+role.text);
    else line(terms,'p',shared?'Connected eligible pilots share the declared credits and items; only helpers earn qualifying personal outcomes.':'Wingmates can join this operation from the Journal. The pilots on it share its outcome and declared rewards.');
  }
  function offerCard(root,row,{inVenue=false}={}){
    const card=line(root,'article',undefined,'mission-offer');
    const brief=row.brief,shared=row.offerRevision!==undefined;
    line(card,'small',row.kind==='campaign'?'Story episode':row.kind==='arc'?'Story arc':row.kind==='compact'?'A patron’s offer':'Contract');
    line(card,'h3',row.title);
    if(row.contract){
      // Every contract row carries a level tag; rank-scaled combat jobs also name what must be beaten, visible without expanding.
      const tag=line(card,'p',undefined,'mission-contract-threat');
      if(row.contract.threat){
        line(tag,'strong','Level '+row.contract.level);tag.append(document.createTextNode(' · Threat: '+row.contract.threat));
        // The level picker (owner 2026-12-05): any level from 1 to the pilot's own; only the current level moves the ladder.
        if(row.contract.max>row.contract.min){
          const picker=line(card,'label',undefined,'mission-level-picker');picker.append(document.createTextNode('Contract level '));
          const select=line(picker,'select');select.dataset.missionLevelPicker=row.id;
          for(let value=row.contract.max;value>=row.contract.min;value--){const option=line(select,'option',value===row.contract.max?'Level '+value+' (current)':'Level '+value);option.value=String(value);option.selected=value===row.contract.level;}
          select.onchange=()=>send({action:'contractLevel',level:Number(select.value)});
          line(card,'small',row.contract.level<row.contract.current?'A lower level pays less and does not change your level, win or lose.':'Winning raises your level by one; losing lowers it by one.','mission-level-note');
        }
      }
      else line(tag,'strong',quietTag(row.contract));
    }
    const contact=typeof row.contact==='string'?row.contact:[row.contact?.name,row.contact?.role].filter(Boolean).join(' · ');
    if(contact&&!inVenue)line(card,'p',contact,'mission-contact');
    if(locationName(row)&&!inVenue)line(card,'small',locationName(row));
    // The person speaks first (openingOf): their scene stands in for the Situation summary, and Accept below answers it.
    if(row.opening){
      const scene=line(card,'div',undefined,'mission-opening');
      if(row.opening.title)line(scene,'h4',row.opening.title,'mission-opening-title');
      if(row.opening.speaker)line(scene,'strong',[row.opening.speaker.name,row.opening.speaker.role].filter(Boolean).join(' · '));
      for(const paragraph of String(row.opening.text||'').split('\n\n'))if(paragraph)line(scene,'p',paragraph,'mission-scene');
      renderNodeVoices(scene,row.opening.voices);
    }
    offerSections(card,{premise:row.opening?undefined:row.premise,brief,steps:row.steps,needs:row.needs});
    if(!riskTexts(brief).length&&!brief&&row.stakes){
      // Fallback for a mission that has no authored brief yet: keep the old prose so the player is never left without terms.
      const risk=line(card,'p',undefined,'mission-risk');line(risk,'strong','Risk and requirements');
      risk.append(document.createTextNode(' · '+(shared?row.stakes.replace(/per (?:enrolled|participating) pilot/gi,'per eligible pilot').replace(/each (?:enrolled|participating) pilot/gi,'each eligible pilot'):row.stakes)));
    }
    const payAt=payPlace(row.completionTerms);
    offerReward(card,offerRewardText(row,shared)+(payAt?' · paid at '+payAt:''));
    if(row.contract){
      // Plan 4b: the issuer, the standing at stake and the local effect the job leaves behind.
      const facts=line(card,'p',undefined,'mission-contract-facts');
      line(facts,'span',(row.contract.jumps?row.contract.jumps+(row.contract.jumps===1?' gate jump':' gate jumps'):'No gate jump')+' · Main risk: '+(row.contract.risk||'light opposition')+'. ','mission-contract-route');
      line(facts,'span','Standing with '+row.contract.issuer+': +1 on success, −1 on failure (now '+row.contract.standingNow+'). ');
      if(row.contract.standingNote)line(facts,'span',row.contract.standingNote+' ');
      if(row.contract.effect)line(facts,'span',row.contract.effect);
      if(row.contract.war>0)line(facts,'span',' '+warLine(row.contract));
    }
    collectionTerms(disclosure(card,String(row.id)+':collection','Payment and collection'),row,shared);
    const controls=line(card,'div',undefined,'mission-actions');
    const actions=row.actions || [{id:'accept',action:'accept',label:'Accept and track',enabled:!row.blockedReason,reason:row.blockedReason}];
    const atIssuer=pilot?.docked&&pilot.portId===(row.siteId || row.contact?.portId)&&state?.systemId===(row.systemId || row.contact?.systemId);
    if(!inVenue){
      if(atIssuer)line(controls,'p','You’re at the issuer.','mission-role');
      else navigateButton(controls,row,'Navigate to issuer');
    }
    for(const action of actions)actionButton(controls,action,row);
    if(row.blockedReason&&!actions.some(action=>action.reason===row.blockedReason))line(card,'p',row.blockedReason,'mission-block');
  }
  // E5: one lead for each person and place of the next story mission: who, where and why (a broker stays a stranger), never the mission.
  function renderLeads(root,leadRows=model.leads||[],heading='Leads'){
    const leads=leadRows;
    if(!leads.length)return;
    const section=line(root,'section',undefined,'mission-leads');
    line(section,'h3',heading);
    for(const lead of leads){
      const row=line(section,'div',undefined,'mission-lead');
      line(row,'p',lead.text);if(lead.reason)line(row,'p',lead.reason,'mission-lead-reason');
      navigateButton(row,{id:'lead:'+lead.id,controlId:'lead:'+lead.id,systemId:lead.systemId,siteId:lead.siteId},'Navigate to '+(portById.get(lead.siteId)?.name||'the place'));
    }
  }
  function renderOperationsContent(root){
    root.replaceChildren();
    root.classList.remove('campaign-journal-content');
    root.classList.add('mission-system-content');
    if(model.notice && ![model.active?.text,model.active?.next,model.active?.premise].includes(model.notice))line(root,'p',model.notice,'mission-notice').setAttribute('role','status');
    if(!state.campaignReplay?.active&&rangerReady()){
      const commission=line(root,'section',undefined,'mission-commission');
      line(commission,'h3','Your White Star is ready at Minbar’s Shipyard');
      line(commission,'p','The Rangers have awarded your command commission. Visit the Shipyard to claim your ship.');
      navigateButton(commission,{id:'ranger-commission',systemId:'minbar',siteId:rangerCommissionPort},'Plot course to Minbar');
    }
    if(!state.campaignReplay?.active&&!model.active){
      const receipt=(pilot.account?.missionReceipts || []).findLast(entry=>entry.outcome==='success'&&Array.isArray(entry.permitsGranted)&&entry.permitsGranted.length);
      if(receipt){const names=receipt.permitsGranted.filter(permit=>permit==='haven'?pilot.account?.patrons?.haven===true:pilot.account?.patrons?.compact===permit).map(permit=>permit==='haven'?'technomage haven authorization':permit==='vorlon'?'Vorlon compact':permit==='shadow'?'Shadow compact':null).filter(Boolean);if(names.length)line(root,'p','Personal '+names.join(' and ')+' confirmed. Open Star chart (M) to see your authorized route.','mission-reward').setAttribute('role','status');}
    }
    if(model.policyVersion===2){
      renderSharedMission(root,{model,pilot,state,actionButton,renderPrizes:(target,row)=>{if(row.rewards?.pool)prizeList(disclosure(target,row.runId+':prizes','What you can win'),row.rewards);},replay:!!state.campaignReplay?.active,renderResult:(target,row)=>{const settled=resultFor(row.id);if(settled)renderMissionResult(target,settled,{compact:true,pullHints:model.pullHints,items:pilot?.account?.items,pendingLoot:pilot?.account?.pendingLoot});return !!settled;},navigateButton,renderLeads,manageEquipment:()=>{
        const open=()=>{const trigger=byId('openPilotInfo');if(!trigger||trigger.hidden)return;trigger.click();byId('pilotInformation')?.querySelector('[data-pilot-page="inventory"]')?.click();};
        if(dialog.open){dialog.addEventListener('close',open,{once:true});dialog.close();}else open();
      },
        legacyRewards:target=>{const pending=pilot.account?.pendingLoot||[];if(!pending.length)return;const section=line(target,'section',undefined,'mission-v2-rewards');line(section,'h3','Earlier equipment awaiting collection');for(const delivery of pending){const row=line(section,'div');line(row,'p',delivery.title+' · Collect at '+(delivery.portName||delivery.destination));navigateButton(row,{id:delivery.destination,systemId:delivery.systemId,siteId:delivery.destination},'Navigate to collection berth');}}});
      return;
    }
    activeCard(root);
    renderLeads(root);
    {
      const pending=pilot.account?.pendingLoot || [];
      if(pending.length){
        const recovery=disclosure(root,'earlier-rewards','Equipment awaiting collection');recovery.className='mission-history';
        for(const delivery of pending){
          const row=line(recovery,'div');
          line(row,'p',delivery.title+' · Collect at '+(delivery.portName || delivery.destination));
          navigateButton(row,{id:delivery.destination,systemId:delivery.systemId,siteId:delivery.destination},'Navigate to collection berth');
        }
      }
      const history=disclosure(root,'completed-history','Recent mission results');history.className='mission-history';
      for(const row of model.history || []){
        // E7: a settled mission shows its reward summary here; an older entry (or a run settled elsewhere) keeps the plain lines.
        const settled=typeof row==='string'?null:resultFor(row.id);
        if(settled){renderMissionResult(history,settled,{compact:true,pullHints:model.pullHints,items:pilot?.account?.items,pendingLoot:pilot?.account?.pendingLoot});continue;}
        line(history,'p',typeof row==='string'?row:[row.title,row.outcome || row.result || row.status].filter(Boolean).join(' · '));
        for(const choice of row.choices || [])if(choice.consequence)line(history,'p',choice.consequence);
        if(typeof row.epilogue==='string'&&row.epilogue)line(history,'p',row.epilogue,'mission-epilogue');
      }
      if(!model.history?.length)line(history,'p','Your completed missions will appear here.');
    }
  }
  const numberedChapter=row=>Number.isInteger(row?.chapter)&&row.chapter>0;
  function campaignRunRows(){
    const rows=model.policyVersion===2?model.activeRuns||[]:model.active?[model.active]:[];
    const seen=new Set();return rows.filter(row=>{const id=row.runId||row.id;if(seen.has(id))return false;seen.add(id);return true;});
  }
  // "The story so far": the chapter's finished missions, the last few in sight and the earlier ones folded away.
  function renderStory(root,story){
    const section=line(root,'section',undefined,'mission-story'),shown=3;
    line(section,'h3','The story so far');
    const tell=(target,rows)=>{const list=line(target,'ul');for(const row of rows){const item=line(list,'li');line(item,'strong',row.title);if(row.status==='failure')line(item,'em',' (failed)');item.append(document.createTextNode(row.text?' · '+row.text:row.status==='failure'?'':' · Finished.'));}};
    const early=story.rows.slice(0,-shown);
    if(early.length)tell(disclosure(section,'story:'+story.chapter,'Earlier in this chapter ('+early.length+')'),early);
    tell(section,story.rows.slice(-shown));
  }
  function renderCampaignContent(root){
    root.replaceChildren();root.classList.add('mission-system-content','campaign-journal-content');
    const active=campaignRunRows().filter(row=>numberedChapter(row)&&!['success','failure'].includes(row.status));
    const selected=active.find(row=>row.runId===model.active?.runId)||active[0];
    const terminalReplay=hasTerminalCampaignReplay(state);
    if(terminalReplay)replay?.renderTerminal(root);
    const story=!state.campaignReplay?.active&&model.story,storyHere=story&&(!selected||story.chapter===selected.chapter);
    if(selected||storyHere)line(root,'h3','Current chapter · '+(selected??story).chapter,'campaign-section-title');
    if(storyHere)renderStory(root,story);
    if(selected){
      activeCard(root,true,selected);
    }else if(!terminalReplay){
      const empty=line(root,'section',undefined,'mission-current campaign-empty');
      line(empty,'h3',storyHere?'What comes next':'Current chapter');
      const leads=(model.leads||[]).filter(numberedChapter);
      line(empty,'p',leads.length?'No chapter operation is active. A story contact is waiting below.':'No chapter mission is active or discovered.');
      renderLeads(root,leads,'Story contacts');
    }
    const chapterLeads=(model.leads||[]).filter(numberedChapter);
    if(selected&&chapterLeads.length)renderLeads(root,chapterLeads,'Story contacts');
    renderKeptPages(root,keptPages,{line,disclosure});
    const activeMission=campaignRunRows().some(row=>row?.joined&&['active','paused'].includes(row.status));
    const carryingMissionCargo=Boolean(pilot?.account?.missionCargo);
    const blocked=[];
    if(activeMission)blocked.push('finish your active operation');
    if(carryingMissionCargo)blocked.push('deliver your mission cargo');
    replay?.renderLibrary(root,pilot,{startBlockedReason:blocked.length?'Before starting a replay, '+blocked.join(' and ')+'.':''});
  }
  const casebook=createCasebook({send,line,navigateButton,disclosure});
  function renderContent(root){
    if(journalTab==='campaign')return renderCampaignContent(root);
    if(journalTab==='word'){root.classList.remove('campaign-journal-content');root.classList.add('mission-system-content');return renderWordJournal(root,model.word,{line,navigateButton,disclosure,casebook});}
    return renderOperationsContent(root);
  }
  // E6 scene cards. A single-option node is one Continue button; the consequence text of a lone option is not a decision.
  let keptPages=[],pagesOf;// the pages missions left with this pilot; sent only when they change
  let flightHail,flightHailKey='';
  const sceneRows=()=>(model.policyVersion===2?model.activeRuns||[]:model.active?[model.active]:[]).filter(row=>!row.departureChoice&&row.joined&&row.status==='active'&&row.objectiveType==='choice'&&row.scene&&(row.scene.kind==='comms'||row.scene.here));
  function dockedSceneCopy(root,row,art){
    const body=line(root,'div',undefined,'mission-docked-scene');
    addDockedSceneArt(body,row,{year:model.year,...art});
    return line(body,'div',undefined,'mission-docked-copy');
  }
  // The scenes that wait at this berth have their own tabs on the port screen. A debrief's "Try again" stays in the Journal only (owner 2026-12-03).
  const dockScene=createDockScene({dock,portScreen:byId('port'),bind:bindAction,plot,onTabs:tabs=>sceneTabs?.(tabs)});
  const drawDock=()=>dockScene.update({rows:pilot?.docked?sceneRows().map(row=>row.page?{...row,keptPage:keptPages.find(page=>page.id===row.page)}:row):[],live:id=>waitingRows().find(row=>row.runId===id),docked:!!pilot?.docked,year:model.year,systemId:state.systemId,portId:pilot?.portId});
  function prepareFlightHail(row){
    const key=row?JSON.stringify([row.runId,row.nodeTitle,row.text,row.speaker,row.revision,row.voices,row.italicParagraphs,row.actions]):'';
    if(key===flightHailKey)return;
    flightHailKey=key;flightHail=undefined;
    if(!row)return;
    const content=document.createElement('div'),controls=document.createElement('div');
    content.className='mission-hail-copy';controls.className='mission-actions';
    const speaker=row.scene.debrief?sceneSpeaker(row):row.speaker;
    const heading=sceneHeading(row);
    if(row.italicParagraphs?.length)sceneText(content,row);
    const voices=renderNodeVoices(content,row.voices);
    const hint=debriefRetryHint(row);if(hint)line(content,'p',hint,'mission-scene-hint');
    for(const action of sceneCardAnswers(row)){
      const button=actionButton(line(controls,'div',undefined,'mission-hail-answer'),action,row);
      // Mouse replies keep flight focus. The keyboard still uses the flight shortcuts.
      button.addEventListener('mousedown',event=>event.preventDefault());
    }
    flightHail={id:'choice:'+row.runId+':'+(row.nodeTitle??heading.heading),source:'choice',speaker:speaker?.name??row.title,title:heading.heading,
      text:row.text,faction:speaker?.faction,role:speaker?.role,channel:'mission',richText:!!row.italicParagraphs?.length,
      content:row.italicParagraphs?.length||voices||hint?content:undefined,controls};
  }
  // Departure catch (plan 3.5): Request departure with a scene still waiting here pauses on a small modal. The scene's own answers
  // resolve it as usual; "Not now" leaves anyway and the catch stays quiet until the pilot docks again.
  const catchDialog=document.createElement('dialog');catchDialog.id='departureCatch';catchDialog.className='departure-catch';
  catchDialog.setAttribute('aria-label','A scene is waiting before you leave');
  document.body.append(catchDialog);
  let declinedVisit=false,leaveAfterClose,pendingDepartureRequest,pendingDepartureLaunch;
  const waitingRows=()=>model?(model.policyVersion===2?model.activeRuns||[]:model.active?[model.active]:[]):[];
  const waitingHere=()=>pilot?.docked?waitingSceneAt(waitingRows(),{docked:true,systemId:state?.systemId,portId:pilot.portId}):null;
  function notNow(){if(pendingDepartureRequest)return;const departureChoice=!!waitingHere()?.departureChoice;declinedVisit=!departureChoice;const depart=leaveAfterClose;leaveAfterClose=undefined;catchDialog.close();if(!departureChoice)depart?.();}
  catchDialog.addEventListener('cancel',event=>{event.preventDefault();notNow();});
  catchDialog.addEventListener('keydown',event=>{
    if(event.key==='Enter'&&!(event.target instanceof HTMLButtonElement)){event.preventDefault();catchDialog.querySelector('.mission-actions button:not([disabled])')?.click();}
  });
  function showCatch(row,depart){
    catchDialog.replaceChildren();leaveAfterClose=depart;
    catchDialog.classList.toggle('departure-station-alert',!!row.departureChoice);
    if(row.departureChoice){
      aftermath.hidden=true;
      line(catchDialog,'small','Station alert · '+row.title);
      line(catchDialog,'h3',row.nodeTitle,'departure-catch-scene');
      line(dockedSceneCopy(catchDialog,row,{voices:[]}),'p',row.text,'departure-catch-line');
      const controls=line(catchDialog,'div',undefined,'mission-actions');
      for(const action of row.actions.filter(action=>action.action==='choose')){
        const button=actionButton(controls,action,row);
        button.addEventListener('click',()=>{pendingDepartureLaunch={runId:row.runId,depart};leaveAfterClose=undefined;catchDialog.close();});
      }
      const stay=line(controls,'button','Stay docked','departure-catch-later');stay.type='button';stay.onclick=()=>{leaveAfterClose=undefined;catchDialog.close();};
      catchDialog.showModal();controls.querySelector('button:not([disabled])')?.focus({preventScroll:true});return;
    }
    // Owner 2026-11-29: name the open scene; each button says what it does.
    const guard=departureGuard(row),speaker=catchSpeaker(row,guard,{year:model.year,portraits:portraitIds});
    line(catchDialog,'small',guard.kicker);
    line(catchDialog,'h3',guard.openScene,'departure-catch-scene');
    const copy=dockedSceneCopy(catchDialog,row,{speaker,text:guard.line,voices:[]});
    if(speaker)line(copy,'strong',[speaker.name,speaker.role].filter(Boolean).join(' · '));
    if(guard.line)line(copy,'p',guard.line,'departure-catch-line');
    const controls=line(catchDialog,'div',undefined,'mission-actions');
    for(const answer of guard.answers){
      const button=actionButton(controls,answer.action,row);
      button.addEventListener('click',()=>{leaveAfterClose=undefined;catchDialog.close();});
    }
    if(guard.openLabel){
      const open=line(controls,'button',guard.openLabel);open.type='button';open.className='departure-catch-open';
      open.onclick=()=>{leaveAfterClose=undefined;catchDialog.close();};
    }
    const later=line(controls,'button',undefined,'departure-catch-later');later.type='button';
    line(later,'span',guard.leave.label,'mission-choice-label');line(later,'span',guard.leave.note,'mission-choice-consequence');later.classList.add('has-consequence');
    later.onclick=notNow;
    catchDialog.showModal();
    (catchDialog.querySelector('.mission-actions button:not([disabled])')||later).focus({preventScroll:true});
  }
  let shownScene;
  function sceneIdentity(){const row=model?.active;return row?JSON.stringify([row.runId,row.nodeTitle,row.text,['success','failure'].includes(row.status)?row.status:'active']):null;}
  function renderJournal(switchedTab=false){
    if(!model)return;
    const scene=sceneIdentity(),changed=shownScene!==undefined&&scene!==shownScene;
    const memory=tabMemory[journalTab];
    const scroll=page.scrollTop,focusWasInside=page.contains(document.activeElement),focused=focusWasInside&&document.activeElement.dataset.missionControl;
    const details=switchedTab?[]:[...page.querySelectorAll('details')].map(d=>({label:d.querySelector('summary')?.textContent,open:d.open}));
    const focusedSummary=!switchedTab&&focusWasInside&&document.activeElement.tagName==='SUMMARY'?[...page.querySelectorAll('details > summary')].indexOf(document.activeElement):-1;
    if(!switchedTab&&(focusWasInside||scroll))rememberJournalTab();
    renderContent(page);
    const newDetails=[...page.querySelectorAll('details')];for(const [index,entry] of details.entries())if(newDetails[index]?.querySelector('summary')?.textContent===entry.label)newDetails[index].open=entry.open;
    shownScene=scene;
    if(!pilot?.docked){
      const coasting=state.fullMomentum || pilot?.flightAssist===false;
      const notice=document.createElement('p');notice.className='mission-flight-mode';notice.setAttribute('role','status');
      notice.textContent=coasting?'The world continues. Your ship keeps coasting; close the Journal to maneuver.':'The world continues. Assisted flight is braking while the Journal is open.';
      page.prepend(notice);
    }
    page.scrollTop=changed&&!switchedTab?0:memory.scroll;
    const restored=focused&&page.querySelector('[data-mission-control="'+CSS.escape(focused)+'"]');
    if(restored)restored.focus({preventScroll:true});
    else if(focusedSummary>=0&&newDetails[focusedSummary]?.querySelector('summary')?.textContent===details[focusedSummary]?.label)newDetails[focusedSummary].querySelector('summary').focus({preventScroll:true});
    else if(changed&&focusWasInside){const heading=page.querySelector('.mission-current h3, .mission-current strong');if(heading){heading.tabIndex=-1;heading.focus({preventScroll:true});}}
    return changed;
  }
  const consumedLines=new Set();
  const conversationRun=name=>(rawModel?(rawModel.policyVersion===2?rawModel.activeRuns||[]:rawModel.active?[rawModel.active]:[]):[]).find(row=>isConversation(row)&&row.status==='active'&&row.joined&&row.contact?.name===name);
  function converse(row){
    const now=performance.now();
    if(!rawModel||conversationRun(row.by||row.resident)||now-lastConverseAt<1500)return;
    lastConverseAt=now;
    send(row.offerRevision!==undefined?{action:'accept',missionId:row.id,offerRevision:row.offerRevision}:{action:'accept',missionId:row.id,revision:rawModel.revision});
  }
  function closeConversation(name){
    const run=conversationRun(name);
    if(run)send(run.policyVersion===2?{action:'abandon',runId:run.runId,runRevision:run.revision}:{action:'abandon',runId:run.runId,revision:rawModel.revision});
    const last=rawModel?.compactLast;if(last&&last.by===name)consumedLines.add(last.runId);
  }
  function renderConversation(root,name){
    const run=conversationRun(name),box=line(root,'div',undefined,'social-conversation');
    if(run){
      for(const paragraph of String(run.text||'').split('\n\n'))if(paragraph)line(box,'p',paragraph,'mission-scene');
      renderNodeVoices(box,run.voices);
      const controls=line(box,'div',undefined,'mission-actions');
      for(const action of (run.actions||[]).filter(entry=>entry.action==='choose'))actionButton(controls,action,run);
    }else{
      const last=rawModel?.compactLast;
      if(last&&last.by===name&&last.epilogue&&last.runId!==compactBaseline&&!consumedLines.has(last.runId))line(box,'p',last.epilogue,'social-compact-line mission-epilogue');
    }
    if(!box.children.length)box.remove();
  }
  // The pilot screen's "Your compact" section, opened from the broker.
  function openCompactPanel(){
    const trigger=byId('openPilotInfo');if(!trigger||trigger.hidden)return;
    trigger.click();setTimeout(()=>document.querySelector('[data-compact-panel]')?.scrollIntoView({block:'start'}),60);
  }
  function aboutCompact(row){
    const mine=rawModel?.compact?.compact;if(!mine)return null;
    return {text:'You hold the '+mine.name+' with '+mine.patron+'. It opens the road to '+mine.road.destination.name+', permit equipment and a service fit, and its Uniques can drop. Your compact lists each place.',
      buttons:[{label:'Your compact',run:openCompactPanel},...(row.about?[]:[{label:'Break the compact…',run:()=>converse(row)}])]};
  }
  // The Contracts terminal's list and detail (contract-board.mjs); it keeps the chosen contract across the desk's redraws.
  const contractBoard=createContractBoard({banner:addArtBanner,actionButton,disclosure,reward:row=>offerRewardText(row,row.offerRevision!==undefined),collection:(target,row)=>collectionTerms(target,row,row.offerRevision!==undefined),
    pickLevel:level=>send({action:'contractLevel',level}),offerCard:(root,row)=>offerCard(root,row,{inVenue:true})});
  return {
    // What the port desk's venue needs: the live projection, the offers the pilot waved off this visit, and the offer card.
    venue:{model:()=>rawModel,selectScene:id=>dockScene.select(id),dismissed:new Set(),renderOffer:(root,row)=>{if(!row.conversation)offerCard(root,row,{inVenue:true});},
      // Compact scenes are conversations (owner 2026-11-29): talking to the broker opens the scene (the order is the implicit accept),
      // the scene and its closing line are drawn inline under the person, and closing the conversation closes the scene without a trace.
      // A heard venue topic is kept on the account, so the person is gone once everything they had to say has been heard.
      wordOrder:order=>send(order),employs:name=>(model?.policyVersion===2?model.activeRuns??[]:[model?.active]).some(row=>row?.joined&&row.employer===name),plot:row=>plot(row),
      hearTopic:(contact,topic)=>send(topic.rumour?{action:'venueTopic',contact:contact.name,rumour:topic.rumour}:{action:'venueTopic',contact:contact.name,topic:topic.index}),
      converse,closeConversation,renderConversation,aboutCompact,openConversation:()=>{compactBaseline=rawModel?.compactLast?.runId??null;},
      // The port's Contracts terminal: generated contracts posted by the faction or authority that owns the berth (plan 4b).
      renderDesk(root){
        if(!model)return false;
        root.replaceChildren();root.classList.add('mission-system-content');
        const rows=model.contracts||[],info=rows[0]?.contract;
        if(info){
          line(root,'p',boardHead(info),'contract-board-head');
        }
        contractBoard.render(root,rows);
        if(!rows.length)line(root,'p','No contracts are posted at this berth this cycle. The board refreshes after a contract is finished or the year turns.');
        // The port moves these nodes into its panel right after this returns, which drops focus again: restore once that is done.
        queueMicrotask(()=>contractBoard.restoreFocus(root));
        return true;
      }},
    // True when a waiting scene took the press; `depart` runs only if the pilot answers "Not now".
    catchDeparture(depart){
      if(catchDialog.open)return true;
      if(declinedVisit)return false;
      const row=waitingHere();
      if(!row)return false;
      if(row.departureChoice){
        if(row.departureRequested){showCatch(row,depart);}
        else{pendingDepartureRequest={runId:row.runId,depart};send({action:'requestDeparture',runId:row.runId,runRevision:row.revision});}
        return true;
      }
      showCatch(row,depart);return true;
    },
    update(next,p){
      state=next;pilot=p;
      if(p?.id!==pagesOf){pagesOf=p?.id;keptPages=[];}
      if(next?.keptPages)keptPages=next.keptPages;
      rawModel=state?.missionSystem;model=withoutConversations(rawModel);
      const departureRows=model?(model.policyVersion===2?model.activeRuns||[]:model.active?[model.active]:[]):[];
      if(pendingDepartureRequest){const row=departureRows.find(entry=>entry.runId===pendingDepartureRequest.runId);
        if(row?.departureChoice&&row.departureRequested){const depart=pendingDepartureRequest.depart;pendingDepartureRequest=undefined;stationAlert?.();showCatch(row,depart);}
        else if(!row?.departureChoice)pendingDepartureRequest=undefined;
      }
      if(pendingDepartureLaunch){const row=departureRows.find(entry=>entry.runId===pendingDepartureLaunch.runId);
        if(!row||!pilot?.docked)pendingDepartureLaunch=undefined;
        else if(!row.departureChoice){const depart=pendingDepartureLaunch.depart;pendingDepartureLaunch=undefined;if(row.departureCleared)depart();}
      }
      if(rawModel&&compactBaseline===undefined)compactBaseline=rawModel.compactLast?.runId??null;
      if(!pilot?.docked)declinedVisit=false;
      if(catchDialog.open&&!waitingHere()){leaveAfterClose=undefined;catchDialog.close();}
      if(!model){rawModel=undefined;setText(byId('dispatchStep'),'');drawObjectives(null);placeAlert();prepareFlightHail();dockScene.clear();pendingChoice=pendingAfter=undefined;signature=undefined;findWork.hidden=true;flightObserve.hidden=true;flightObserve.replaceChildren();delete byId('dispatch').closest('#assignment')?.dataset.missionSystem;return;}
      settleAnswer(!state.campaignReplay?.active&&settleNotices());
      if(!aftermath.hidden&&noticeOver(noticeAbout,{model,docked:pilot?.docked}))aftermath.hidden=true;
      leaveReplay.hidden=!state.campaignReplay?.active;setText(leaveReplay,privateFlightWords(state).leave);
      followNotice.hidden=!state.campaignReplay?.following;
      if(state.campaignReplay?.following)setText(followNotice,privateFlightWords(state).following(state.campaignReplay.following,model.active?.title||'this mission'));
      const handoff=choiceFlightHandoff(pendingChoice,model,{open:dialog.open,docked:pilot?.docked});
      if(handoff==='flight'||handoff==='port'){
        resumeOnClose=handoff==='flight';
        pendingChoice=undefined;dialog.close();
      }else if(handoff==='clear')pendingChoice=undefined;
      const assignment=byId('dispatch').closest('#assignment');
      if(assignment)assignment.dataset.missionSystem='true';
      findWork.hidden=model.policyVersion===2?!!model.active&&!['success','failure'].includes(model.active.status):!!model.active;
      setText(byId('journalTitle'),'Journal');setText(byId('storyLabel'),'Journal');
      const close=dialog.querySelector('form[method=dialog] .close');
      setText(close,'Close');close.setAttribute('aria-label','Close journal');close.setAttribute('aria-keyshortcuts','Escape');
      openButton.setAttribute('aria-label','Journal');openButton.hidden=false;
      byId('missionAcceptance').hidden=true;
      const key=stateKey(missionUiParts({model,state,pilot,rangerReady:rangerReady(),pages:keptPages}));
      // Not between press and release, or the click on an answer is lost: the next state message draws it.
      if(signature!==key&&!pressHeld()){
        signature=key;noteRedraw('mission-ui');
        if(dialog.open)renderJournal();
        flight.replaceChildren();
        // E6: a scene opens by itself where it belongs. A landing scene shows on the landing screen of its berth; a comms scene
        // shows there too, or as a non-modal hail panel in flight. Neither needs the Journal.
        drawDock();
        prepareFlightHail(pilot?.docked?undefined:hailedRows(sceneRows())[0]);
        if(model.active && (model.policyVersion!==2||!['success','failure'].includes(model.active.status))){
          const row=model.active;
          flight.dataset.quest=row.runId;
          for(const action of flightPanelActions(row))actionButton(flight,action,row);// no "Try again" in flight: it is in the Journal

        }
        flightObserve.replaceChildren();
        const observation=flightObservation(model.active,pilot);
        flightObserve.hidden=!observation;
        if(observation)actionButton(flightObserve,observation,model.active);
      }
      if(model.active){
        const row=model.active;
        setText(byId('opsLabel'),!['success','failure'].includes(row.status)?'OPERATIONS · ACTIVE MISSION':'OPERATIONS · SELECTED OUTCOME');
        setText(byId('objective'),row.title);
        const step=stepText(row);
        setText(byId('dispatchStep'),stepHeading(step));
        setText(byId('dispatch'),[step.line,row.blockedReason || row.next?.blockedReason].filter(Boolean).join(' · '));
        drawObjectives(row,state);
      }else{
        drawObjectives(null);
        setText(byId('opsLabel'),'OPERATIONS');
        setText(byId('objective'),'Find work');setText(byId('dispatchStep'),'');
        setText(byId('dispatch'),'Talk to the people in bars and venues. The Journal lists your leads.');
      }
      placeAlert();
    },
    flightHail:()=>flightHail,
    refreshReplay(){if(dialog.open&&model&&journalTab==='campaign')renderJournal();},
    reset(){casebook.reset();drawObjectives(null);heldResultId=undefined;declinedVisit=false;leaveAfterClose=pendingDepartureRequest=pendingDepartureLaunch=undefined;if(catchDialog.open)catchDialog.close();shownScene=undefined;seenResults=undefined;pendingAfter=undefined;aftermath.hidden=true;if(resultDialog.open)resultDialog.close();state=pilot=model=signature=pendingChoice=rawModel=compactBaseline=undefined;consumedLines.clear();placeAlert();alert.remove();findWork.hidden=true;flightObserve.hidden=true;flightObserve.replaceChildren();delete byId('dispatch').closest('#assignment')?.dataset.missionSystem;if(dialog.open)dialog.close();flight.replaceChildren();dockScene.clear();prepareFlightHail();}
  };
}

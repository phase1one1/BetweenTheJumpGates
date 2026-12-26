import {noteRedraw} from './redraw-watch.js';
import {stateKey} from './state-key.js';
import {resultArtFile} from '../../packages/sim/mission-art.mjs';
import missionArt from '../../content/missions/mission-art.json' with {type:'json'};
const add=(root,tag,text,className)=>{const node=document.createElement(tag);if(text!==undefined)node.textContent=text;if(className)node.className=className;root.append(node);return node;};
const button=(root,label,id,click)=>{const node=add(root,'button',label);node.type='button';node.id=id;node.onclick=click;return node;};
const outcomeStatus=data=>data?.status==='failure'?'failure':data?.status==='success'?'success':data?.status==='abandoned'?'abandoned':'unknown';
const outcomeLabel=data=>({failure:'Failure',success:'Success',abandoned:'Abandoned',unknown:'Outcome unavailable'})[outcomeStatus(data)];
// The screen is rebuilt only on Journal redraws or replay messages, never on flight ticks.
export const replayUiKey=({active,requested,library,reason,preview,docked})=>stateKey([active,requested,library,reason,preview,docked]);
export const hasTerminalCampaignReplay=state=>state?.campaignReplay?.active===true&&Number.isInteger(state.missionSystem?.active?.chapter)&&['success','failure'].includes(state.missionSystem.active.status);

export function createCampaignReplayUi({send,refresh,pause,banner,complete}){
  let apart=[],finished=false,closing='',
    library,reason='',active=false,requested=false,previewRequested=false,preview,requestedRevision;
  const dialog=add(document.body,'dialog');dialog.id='campaignReplayDebrief';dialog.className='mission-result';dialog.setAttribute('aria-label','Replay debrief');
  const interruption=add(document.body,'dialog');interruption.id='campaignReplayInterrupted';interruption.className='mission-result';interruption.setAttribute('aria-label','Replay interrupted');
  const interruptionCard=add(interruption,'article');interruptionCard.className='mission-result-card';
  add(interruptionCard,'h2','Replay interrupted');
  add(interruptionCard,'p','The replay connection ended. You have returned to your campaign berth. Check the Campaign tab for the official outcome.');
  button(interruptionCard,'Close','campaignReplayInterruptedClose',()=>interruption.close());
  function describe(root,title,data){
    const section=add(root,'section');add(section,'h3',title);
    const choices=data?.choices||[],optional=data?.optional||[];
    if(!choices.length&&!optional.length&&!data?.epilogue)add(section,'p','No recorded choices or optional objectives.');
    for(const choice of choices){add(section,'p',choice.label||choice.text||'Choice recorded');if(choice.consequence)add(section,'small',choice.consequence);}
    for(const item of optional)add(section,'p',[item.text||item.title||item.label||'Optional objective',item.status||item.outcome].filter(Boolean).join(' · '));
    if(data?.epilogue)add(section,'p',data.epilogue);
    return section;
  }
  function illustrate(section,missionId,data){
    const file=resultArtFile(missionArt,missionId,data?.art);
    if(!file||!banner)return;
    const heading=section.firstElementChild;
    const plate=banner(section,file,{wide:true});
    if(plate)heading.after(plate);
  }
  function showPreview(){
    noteRedraw('campaign-replay');
    dialog.replaceChildren();const card=add(dialog,'article');card.className='mission-result-card campaign-replay-debrief-card';
    add(card,'h2','Replay debrief');add(card,'p','Replay rewards stay with this flight.');
    if(!preview?.ok){add(card,'p',preview?.reason||'The debrief is unavailable.');}
    else{
      const comparison=add(card,'div');comparison.className='campaign-replay-comparison';
      const applied=preview.applied===true;
      const terminal=preview.status==='success'||preview.status==='failure';
      const prior=describe(comparison,(applied?'Previous outcome · ':'Official outcome · ')+outcomeLabel(preview.prior),preview.prior);
      const outcome=describe(comparison,(applied?'Official outcome · ':'Replay outcome · ')+outcomeLabel(preview),preview);
      illustrate(prior,preview.missionId,preview.prior);
      illustrate(outcome,preview.missionId,preview);
      if(preview.applied)add(card,'p','This replay is now the official outcome.','campaign-replay-applied');
      else if(preview.canApply===false&&terminal)add(card,'p','Outcome locked'+(preview.reason?' · '+preview.reason:''),'campaign-replay-locked');
      else add(card,'p','Official outcome unchanged'+(preview.reason?' · '+preview.reason:''),'campaign-replay-practice');
    }
    const actions=add(card,'div');actions.className='campaign-replay-actions';
    button(actions,'Return to campaign','campaignReplayDebriefReturn',()=>send('return'));
    if(!dialog.open){pause();dialog.showModal();dialog.scrollTop=0;}
  }
  return {
    openJournal(){if(!active&&!requested){requested=true;send('library');}},
    renderLibrary(root,pilot,options={}){
      if(active)return;noteRedraw('campaign-replay');
      const details=add(root,'section');details.id='campaignCompleted';add(details,'h3','Completed');
      if(!requested){add(details,'p','Open the Journal to load completed missions.');return;}
      if(reason)add(details,'p',reason).setAttribute('role','status');
      if(!library){if(!reason)add(details,'p','Loading completed missions…');return;}
      // The campaign is over: its record, and any flight that stands apart from it (apart-flight.mjs).
      if(finished||apart.length){
        const after=add(details,'section');after.id='campaignAfter';add(after,'h3','After the campaign');
        if(finished)button(after,'Your campaign record','campaignRecordOpen',()=>{closing='';send('record');});
        for(const row of apart){
          const item=add(after,'article');add(item,'strong',row.title);add(item,'p',row.premise);
          const start=button(item,row.flown?'Fly it again':'Fly it','',()=>{start.disabled=true;send('start',{missionId:row.missionId});});start.dataset.missionControl='apart:'+row.missionId;
          if(!pilot?.docked){start.disabled=true;add(item,'p','Dock at an open port to start.');}
          else if(options.startBlockedReason){start.disabled=true;add(item,'p',options.startBlockedReason);}
        }
      }
      const rows=library.filter(row=>Number.isInteger(row.chapter));
      if(!rows.length){add(details,'p','No completed campaign missions are available to replay.');return;}
      for(const chapter of [...new Set(rows.map(row=>row.chapter))].sort((a,b)=>a-b)){
        const group=add(details,'section');add(group,'h3','Chapter '+chapter);
        for(const row of rows.filter(entry=>entry.chapter===chapter)){
          const item=add(group,'article');if(row.runId)item.dataset.replayRun=row.runId;add(item,'strong',row.title);
          const eligible=row.canApply===true,replayable=row.replayable??!!row.runId;
          if(row.canApply===false&&row.replayable!==false)add(item,'p','Outcome locked'+(row.reason?' · '+row.reason:''),'campaign-replay-locked');
          else if(row.reason&&row.replayable!==false)add(item,'p',row.reason);
          else if(eligible)add(item,'p','This replay becomes the official outcome, even if you fail.','campaign-replay-eligibility');
          if(row.official){
            const official=add(item,'details');add(official,'summary',(row.revised?'Official revised outcome':'Official outcome')+' · '+outcomeLabel(row.official));
            const record=describe(official,'Recorded outcome · '+outcomeLabel(row.official),row.official);
            if(row.official.art)official.ontoggle=()=>{
              if(!official.open||!official.isConnected)return;
              official.ontoggle=null;
              illustrate(record,row.missionId,row.official);
            };
          }
          if(replayable&&pilot?.docked&&options.startBlockedReason)add(item,'p',options.startBlockedReason);
          if(replayable){
            const start=button(item,'Replay Mission','',()=>{start.disabled=true;send('start',{runId:row.runId});});start.dataset.missionControl='replay:'+row.runId;
            if(!pilot?.docked){start.disabled=true;add(item,'p','Dock at an open port to start.');}
            else if(options.startBlockedReason)start.disabled=true;
          }else add(item,'p',row.reason||'Replay unavailable.');
        }
      }
    },
    renderTerminal(root){
      if(!active)return;
      noteRedraw('campaign-replay');
      const card=add(root,'section',undefined,'campaign-replay-terminal');card.id='campaignReplayCompleted';
      add(card,'h3','Completed replay');
      if(preview)button(card,'Review debrief','campaignReplayReview',()=>showPreview());
      else add(card,'p','Preparing your replay debrief…');
    },
    receive(message){
      if(message.action==='library'){library=message.ok?message.library:null;apart=message.ok&&message.apart||[];finished=message.ok&&message.finished===true;reason=message.reason||'';refresh();}
      else if(message.action==='start'&&!message.ok){reason=message.reason||'The replay could not be started.';refresh();}
      else if(message.action==='record'){if(message.ok)complete?.show(message.record,closing);closing='';}
      // A flight that stands apart has nothing to compare: it goes straight home, and the campaign record opens there.
      else if(message.action==='preview'&&message.apart){preview=message;closing=message.epilogue||'';send('return');}
      else if(message.action==='preview'){preview=message;refresh();showPreview();}
    },
    enter(){active=true;previewRequested=false;preview=undefined;},
    cancel(){send('return');},
    // Back at the berth after an apart flight: ask for the record.
    returned(){const flown=preview?.apart&&preview.status==='success';if(flown)send('record');return !!flown;},
    connectionLost(){pause();if(!interruption.open)interruption.showModal();},
    update(state){
      if(active&&!previewRequested&&['success','failure'].includes(state.missionSystem?.active?.status)){previewRequested=true;send('preview');}
      const mission=state.missionSystem;
      const revision=mission?.worldRevision!==undefined?'world:'+mission.worldRevision:mission?.revision!==undefined?'legacy:'+mission.revision:undefined;
      if(!active&&requested&&library!==undefined&&revision!==undefined){
        if(requestedRevision===undefined){requestedRevision=revision;}
        else if(revision!==requestedRevision){requestedRevision=revision;send('library');}
      }
    },
    reset(){active=false;requested=false;library=undefined;apart=[];finished=false;reason='';previewRequested=false;preview=undefined;requestedRevision=undefined;if(dialog.open)dialog.close();if(interruption.open)interruption.close();},
  };
}

// The docked story scene (owner 2026-12-19): one template for every scene that waits at a berth. The port art fills the screen, the left side
// shows who or what the scene is about, and the panel on the right holds the text and the answers. After the answer the same stage says what
// it did and what comes next. The rules are in dock-scene-view.mjs; the tabs belong to the port desk (port-desk.js), which gets them through
// `onTabs` and reports the chosen one with select().
import './dock-scene.css';
import {stateKey} from './state-key.js';
import {noteRedraw} from './redraw-watch.js';
import {addArtBanner,briefPlateFile,scenePictureFile} from './mission-art-banner.js';
import {portraitIds,portraitUrls} from './mission-scene-art.js';
import {choiceFactParts,listedFacts} from './choice-facts.js';
import {digitQuestion} from './venue-word-ui.js';
import {drawKeptPage} from './kept-page-ui.js';
import {formatVoices} from '../../packages/sim/node-voices.mjs';
import {sceneHeading} from '../../packages/sim/departure-catch.mjs';
import {debriefRetryHint} from './mission-flight-scenes.mjs';
import {nextStep,sceneAnswers,sceneArt,sceneName,sceneParts,sceneTabLabel,speakerOf,textSegments} from './dock-scene-view.mjs';

const SVG='http://www.w3.org/2000/svg';
function add(root,tag,className,text){
  const node=document.createElement(tag);
  if(className)node.className=className;
  if(text!==undefined)node.textContent=text;
  root.append(node);return node;
}
const key=(root,text)=>{const badge=add(root,'kbd','',text);badge.setAttribute('aria-hidden','true');return badge;};
function lockIcon(root){
  const icon=document.createElementNS(SVG,'svg'),path=document.createElementNS(SVG,'path');
  icon.setAttribute('viewBox','0 0 16 18');icon.setAttribute('class','dock-lock');icon.setAttribute('aria-hidden','true');
  path.setAttribute('d','M2 8h12v9H2zM4.5 8V5a3.5 3.5 0 0 1 7 0v3');icon.append(path);root.append(icon);
}

// `bind(button,action,row)` gives a button the answer's order (mission-system-ui.js); `plot(row)` is the course path every navigate button uses.
export function createDockScene({dock,portScreen,bind,plot,onTabs}){
  const stages=new Map(),plotted=new Set(),failed=new Set();
  let view={rows:[]},answer,selected,tabsKey='[]';

  function speech(root,text){
    for(const piece of textSegments(text)){
      if(piece.kind==='plain')root.append(piece.text);
      else add(root,piece.kind==='label'?'strong':'q','',piece.text);
    }
  }
  function drawText(root,row){
    for(const [index,paragraph] of String(row.text??'').split('\n\n').entries()){
      if(!paragraph)continue;
      const line=add(root,'p','mission-scene');
      speech(row.italicParagraphs?.includes(index)?add(line,'em'):line,paragraph);
    }
    for(const voice of formatVoices(row.voices)){
      const line=add(root,'p','mission-voice-line');
      add(line,'strong','',voice.name+':');line.append(' ');
      if(voice.text.includes('“'))speech(line,voice.text);else add(line,'q','','“'+voice.text+'”');
    }
    // The page comes last: it can be long, and what is said about it must not end up below the edge of the box.
    if(row.keptPage)drawKeptPage(root,row.keptPage);
  }
  // The facts column of an answer: credits over the standing it moves and the person who will remember it.
  const hasFacts=parts=>Boolean(parts.credits||listedFacts(parts).length);
  function drawFacts(root,parts){
    const facts=add(root,'span','dock-facts');
    for(const part of [parts.credits,...listedFacts(parts)])if(part)facts.append(part);
    return facts;
  }
  function drawLabel(root,answer,parts){
    const label=add(root,'span','mission-choice-label');
    if(parts.pull)label.append(parts.pull);
    label.append(answer.label);return label;
  }
  function answerButton(root,className,answer,row){
    const button=add(root,'button',className);button.type='button';
    bind(button,answer.action,row);
    if(answer.key)button.setAttribute('aria-keyshortcuts',String(answer.key));
    return button;
  }
  function drawPlot(root,answer,row){
    const id=row.runId+':'+answer.action.id+':plot',button=add(root,'button','dock-plot');
    button.type='button';button.dataset.missionControl=id;button.setAttribute('aria-live','polite');
    const say=()=>{button.textContent=plotted.has(id)?'Course plotted':'Plot course';};
    say();
    button.onclick=()=>{plot({id,systemId:answer.course.systemId,siteId:answer.course.portId});plotted.add(id);say();};
  }
  function drawAnswers(panel,row){
    const answers=sceneAnswers(row),root=add(panel,'div','dock-answers');
    if(answers.length===1&&!answers[0].locked){
      const [only]=answers,parts=choiceFactParts(only.action),button=answerButton(root,'dock-continue',only,row);
      drawLabel(button,only,parts);key(button,'1');
      if(only.consequence){button.setAttribute('aria-description',only.consequence);add(root,'p','mission-choice-consequence',only.consequence);}
      if(hasFacts(parts))drawFacts(root,parts).classList.add('inline');
      return;
    }
    for(const entry of answers){
      const parts=choiceFactParts(entry.action);
      if(entry.locked){
        const box=add(root,'div','dock-answer locked');lockIcon(box);
        const body=add(box,'div','dock-answer-body'),button=answerButton(body,'dock-locked-label',entry,row);
        drawLabel(button,entry,parts);
        if(entry.consequence)button.title=entry.consequence;
        const ask=add(body,'div','dock-ask');
        if(entry.reason)add(ask,'p','mission-block',entry.reason);
        if(entry.course)drawPlot(ask,entry,row);
        drawFacts(box,parts);continue;
      }
      const button=answerButton(root,'dock-answer',entry,row);
      key(button,entry.key??'');
      const body=add(button,'span','dock-answer-body');
      drawLabel(body,entry,parts);
      if(entry.consequence)add(body,'span','mission-choice-consequence',entry.consequence);
      drawFacts(button,parts);
    }
  }
  function drawArt(stage,art){
    const root=add(stage,'div','dock-art');
    const name=sceneName(art,view),lost=id=>()=>{failed.add(id);draw();};
    if(art.kind==='illustration'){
      const frame=addArtBanner(root,art.file,{wide:true,onFail:lost(art.file)});
      if(frame)frame.classList.add('mission-scene-plate');else queueMicrotask(lost(art.file));
    }else if(art.person){
      const image=add(art.kind==='message'?add(root,'div','dock-comms'):root,'img',art.kind==='message'?'':'dock-cutout');
      image.alt='';image.decoding='async';image.dataset.portrait=art.person.id;
      image.onerror=lost(art.person.id);image.src=portraitUrls.get(art.person.id);
    }
    const plate=add(root,'p','dock-name');
    add(plate,'strong','',name.name);add(plate,'small','',name.note);
  }
  function drawStage(entry){
    const stage=document.createElement('section'),{row,art}=entry;
    stage.className=(entry.done?'dock-done':'mission-scene-card')+' dock-stage';
    stage.dataset.scene=row.scene.kind;stage.dataset.runId=row.runId;stage.dataset.art=art.kind;
    if(art.own)stage.dataset.own='';
    drawArt(stage,art);
    const panel=add(stage,'div','mission-scene-panel'),heading=sceneHeading(row);
    if(heading.kicker)add(panel,'small','mission-scene-kicker',heading.kicker);
    add(panel,'h3','mission-scene-title',heading.title);
    if(entry.done){
      const given=add(panel,'div','dock-given'),facts=choiceFactParts(answer.action);
      given.setAttribute('role','status');
      add(given,'small','','Your answer');add(given,'strong','',answer.action.label);
      if(answer.action.consequence)add(given,'p','',answer.action.consequence);
      if(hasFacts(facts))drawFacts(given,facts).classList.add('inline');
      if(entry.next){const next=add(panel,'div','dock-next');add(next,'small','','Next');add(next,'strong','',entry.next.title);add(next,'p','',entry.next.text);}
      const leave=add(panel,'button','primary port-depart','Request departure ');leave.type='button';leave.dataset.depart='';key(leave,'X');
      return stage;
    }
    const speaker=speakerOf(row);
    if(speaker)add(panel,'p','mission-speaker',speaker.name+(speaker.role?' · '+speaker.role:''));
    const text=add(panel,'div','dock-text');
    drawText(text,row);text.onscroll=()=>markCut(text);
    drawAnswers(panel,row);
    const hint=debriefRetryHint(row);if(hint)add(panel,'p','mission-scene-hint',hint);
    return stage;
  }

  // Fit by measuring: normal, then wider and tighter, then widest. Only then does the text scroll; the answers keep their full height.
  const over=text=>text.scrollHeight>text.clientHeight+2;
  function markCut(text){
    const cut=over(text);
    text.classList.toggle('cut',cut&&text.scrollTop+text.clientHeight<text.scrollHeight-3);
    if(cut)text.tabIndex=0;else text.removeAttribute('tabindex');
  }
  function fit(){
    const stage=stages.get(selected)?.element,text=stage?.querySelector('.dock-text');
    if(!text||!text.clientWidth)return;
    const top=text.scrollTop;
    for(const density of ['normal','dense','widest']){stage.dataset.density=density;if(!over(text))break;}
    text.scrollTop=top;markCut(text);
  }
  // The dock keeps its size whatever the panel does, so this fires for the window, a notice above the scene, and the tab being shown.
  const resize=new ResizeObserver(fit);

  function onKey(event){
    const stage=stages.get(selected)?.element;
    if(!stage?.matches('.mission-scene-card')||!stage.checkVisibility())return;
    const index=digitQuestion(event,{dialog:Boolean(document.querySelector('dialog[open], [aria-modal="true"]'))});
    if(index<0)return;
    // Stopped before the flight keys on window: docked, 1 to 3 would also move ship power.
    event.preventDefault();event.stopPropagation();
    stage.querySelector('button[aria-keyshortcuts="'+(index+1)+'"]:not(:disabled)')?.click();
  }
  let live=false;
  function listen(on){
    if(on===live)return;
    live=on;
    if(on)resize.observe(dock);else resize.disconnect();
    document[on?'addEventListener':'removeEventListener']('keydown',onKey);
  }

  function show(){
    for(const [id,{element}] of stages)element.hidden=id!==selected;
    const entry=stages.get(selected);
    if(entry)portScreen.dataset.sceneArt=entry.art.kind;else delete portScreen.dataset.sceneArt;
    fit();
  }
  function entries(){
    const of=(row,extra)=>({id:'scene:'+row.runId,row,art:sceneArt(row,{year:view.year,portraits:portraitIds,plate:briefPlateFile(row.missionId),picture:scenePictureFile(row.missionId,row.scene.node),failed}),...extra});
    if(view.rows.length)return view.rows.map(row=>of(row));
    return answer?[of(answer.row,{done:true,next:nextStep(view.live?.(answer.row.runId))})]:[];
  }
  function draw(){
    const next=entries(),ids=new Set(next.map(entry=>entry.id));
    for(const [id,{element}] of stages)if(!ids.has(id)){element.remove();stages.delete(id);}
    for(const entry of next){
      const {row}=entry,old=stages.get(entry.id);
      const changed=stateKey(sceneParts(entry,view.portId));
      if(old?.key===changed)continue;
      noteRedraw('dock-scene');
      const focused=old?.element.contains(document.activeElement)?document.activeElement.dataset.missionControl:undefined;
      const top=old?.element.querySelector('.dock-text')?.scrollTop??0,same=old?.scene===row.text;
      const element=drawStage(entry);element.hidden=entry.id!==selected;
      if(old)old.element.replaceWith(element);else dock.append(element);
      stages.set(entry.id,{key:changed,scene:row.text,art:entry.art,element});
      if(same){
        const text=element.querySelector('.dock-text');if(text)text.scrollTop=top;
        if(focused)element.querySelector('[data-mission-control="'+CSS.escape(focused)+'"]')?.focus({preventScroll:true});
      }
    }
    listen(stages.size>0);
    const waiting=view.rows.length>0;
    if(stages.size)portScreen.dataset.scene=waiting?'waiting':'answered';else delete portScreen.dataset.scene;
    // `scene` changes with each new scene, so the desk opens its tab; a redraw of the same scene leaves the pilot where they are.
    const tabs=next.map(entry=>({id:entry.id,label:sceneTabLabel(entry.row,entry.art),waiting,scene:stateKey([!!entry.done,entry.row.nodeTitle,entry.row.text])}));
    const list=JSON.stringify(tabs);
    if(list!==tabsKey){tabsKey=list;onTabs(tabs);}
    show();
  }
  return {
    // The scenes that wait at this berth. `live(runId)` is the current row of a mission, for the step after an answer.
    update(next){
      view=next;
      if(!next.docked){plotted.clear();failed.clear();}
      if(!next.docked||next.rows.length)answer=undefined;
      draw();
    },
    // The pilot's answer took effect and nothing else waits here: the stage stays and says what it did.
    answered(row,action){answer={row,action};},
    select(id){selected=id;show();},
    clear(){answer=undefined;plotted.clear();failed.clear();view={rows:[]};draw();},
  };
}

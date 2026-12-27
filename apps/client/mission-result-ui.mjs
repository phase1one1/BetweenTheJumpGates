import {rarityLabel} from './rarity-label.mjs';
import {FREE_RESET_LEVEL} from '../../packages/sim/pilot-training-resets.mjs';
import {PILOT_TRAINING_MAX_LEVEL,pilotTrainingLevel,pilotTrainingXpForLevel} from '../../packages/sim/pilot-training.mjs';
import {factionNames} from '../../packages/sim/faction-standing.mjs';
import {resultArtFile} from '../../packages/sim/mission-art.mjs';
import {navalLicenceLabel} from '../../packages/sim/naval-commissions.mjs';
import {tileModel} from './outfit-card-model.mjs';
import {prizePlace} from './prize-place.mjs';
import missionArt from '../../content/missions/mission-art.json' with {type:'json'};
// Mission design plan 3.6 (E7): the reward summary. One structured record (account.missionResult, from packages/sim/mission-result.mjs)
// becomes a full-screen result when a mission completes, and a compact entry in the Journal history. The full screen is two
// columns: the story of the run on the left, what it paid on the right, and Continue with the next story step under both.
const vendorNames={centauri_prime:'Centauri',narn:'Narn',minbar:'Minbari',zhabar:'Drazi'};
const permitNames={haven:'Technomage haven authorization',vorlon:'Vorlon compact',shadow:'Shadow compact'};
const pullGlyph={order:'◇',ambition:'◆'};
const pullName={order:'Order',ambition:'Ambition'};
const sign=amount=>(amount>0?'+':amount<0?'−':'')+Math.abs(amount).toLocaleString('en-US');

// A faction's line from the simulation (standing-lines.mjs): "Standing · Narn Regime −3 (now −3). G’Kar heard who sold it."
// Its reputation row shows the change, so the note keeps where that leaves the pilot and what it means.
const standingLine=/^Standing · (.+) [+−]\d+ \(now (−?\d+)\)\.(?: (.+))?$/;

// The record names the item; the pilot's own copy (`items`) tells what it does. Gone from the locker: only the name is left.
function weaponNote(entry,items){
  const item=entry.id&&items?.find(row=>row.id===entry.id),tile=item&&tileModel(item);
  return tile?.weapon&&tile.figure?tile.figure.num+' damage per second · ':'';
}
// Pure: the rows the screen shows, in order, so the same data feeds the full screen, the history entry and the tests.
export function resultSections(result,{pullHints={},items,pendingLoot}={}){
  const sections=[];
  const win=result.outcome==='success';
  // A compact signing or breaking (owner 2026-11-29): one card of what was gained or lost, never credits, "Mission complete" or the pull block.
  if(result.compact)return {win,sections:[{id:'compact',title:result.compact.lead,rows:result.compact.rows.map(row=>({text:row.label,note:row.text}))}]};
  if(result.dispatches?.length)sections.push({id:'dispatches',title:'Campaign dispatch',rows:result.dispatches.map(({speaker,headline,text})=>({text:headline,note:speaker+' · '+text}))});
  sections.push({id:'credits',title:'Credits',tone:result.credits>0?'gain':'plain',big:(result.credits>0?'+':'')+result.credits.toLocaleString('en-US')+' cr'});
  if(result.xp>0)sections.push({id:'training-xp',title:'Pilot experience',tone:'gain',big:'+'+result.xp.toLocaleString('en-US')+' XP'});
  if(win&&result.skillResetChapter>0)sections.push({id:'skill-reset',title:'Pilot training',rows:[{text:'+1 skill reset',tone:'gain',note:`Chapter ${result.skillResetChapter} complete.${result.skillResets>0?` ${result.skillResets} reset${result.skillResets===1?'':'s'} banked.`:''} Use it anywhere, in Pilot → Skills. Free port resets end at level ${FREE_RESET_LEVEL}. Resets come after chapter 3 and after the campaign.`}]});
  if(result.absent)sections.push({id:'absent',title:'Not paid',rows:[{text:result.absent,note:'Credits, gear, reputation and pull go to the pilots who were in the system.',warn:true}]});
  // Scores only mean something with company: a solo run (one pilot in the table) shows none.
  if(result.coop&&!result.absent&&(result.coop.scores?.length??2)>1){
    const {top,you,itemTo,youGetItem}=result.coop,fmt=n=>Math.round(n).toLocaleString('en-US');
    const line=top&&top.score>you?'Top score: '+top.name+' '+fmt(top.score)+' · you '+fmt(you):'Top score: you '+fmt(you);
    sections.push({id:'score',title:'Contract score',rows:[{text:line,note:youGetItem?'You rolled the gear reward as top scorer.':itemTo?itemTo+' took the gear reward as top scorer.':undefined}]});
  }
  if(result.items?.length)sections.push({id:'gear',title:'Equipment',rows:result.items.map(item=>({...(item.prize&&{prize:item}),text:item.name,rarity:String(item.rarity||'Regular').toLowerCase(),label:rarityLabel(item.rarity||'Regular'),note:weaponNote(item,items)+(item.id&&(items||item.status!=='received')?prizePlace(item,{items,pendingLoot}).text:'Added to your ship locker.')}))});
  if(result.recordPrize)sections.push({id:'record-prize',title:'The campaign’s prize',rows:[{text:'An Elite Unique is yours',note:'It is handed over on your campaign record. Open it in the Journal, under After the campaign.'}]});
  // Paid instead of a prize: from the mission's list (already in the credits above) or for the chapter (on top of them).
  const instead=[result.poolCredits>0&&{text:'+'+result.poolCredits.toLocaleString('en-US')+' cr, included above',note:'You already have everything on this mission’s list, or better. You were paid its value instead.'},
    result.chapterCredits>0&&{text:'+'+result.chapterCredits.toLocaleString('en-US')+' cr',note:'You already own every unique of this chapter. You were paid instead.'}].filter(Boolean);
  if(instead.length)sections.push({id:'prize-value',title:'Paid instead',rows:instead});
  if(result.licenses?.length)sections.push({id:'licenses',title:'Licences',rows:result.licenses.map(license=>({text:navalLicenceLabel(license)||((vendorNames[license.vendor]||license.vendor)+' '+(license.level>=4?'advanced':'basic')+' hull licence')}))});
  if(result.permits?.length||result.permitWarning)sections.push({id:'permits',title:'Permits',rows:[...(result.permits||[]).map(permit=>({text:permitNames[permit]||permit,note:'Personal route authorization confirmed'})),...(result.permitWarning?[{text:result.permitWarning,warn:true}]:[])]});
  const standing=new Map((result.effects??[]).map(text=>text.match(standingLine)).filter(Boolean).map(([line,name,now,rest])=>[name,{line,note:['Now '+now+'.',rest].filter(Boolean).join(' ')}])),told=new Set();
  if(result.reputation?.length)sections.push({id:'reputation',title:'Reputation',rows:result.reputation.map(row=>{
    const name=factionNames[row.faction]||row.faction,found=standing.get(name);
    if(found)told.add(found.line);
    const note=[row.answer&&'For the answer you gave, not for the mission.',found?.note].filter(Boolean).join(' ');
    return {text:name,delta:sign(row.amount),tone:row.amount>0?'gain':'loss',...(note&&{note})};
  })});
  if(result.contractLevel)sections.push({id:'level',title:'Contract level',rows:[{text:'Contract level '+result.contractLevel.from+' → '+result.contractLevel.to,note:result.contractLevel.to>result.contractLevel.from?'Generated contracts now bring tougher opposition and better pay.':'Generated contracts ease off a step.',tone:result.contractLevel.to>result.contractLevel.from?'gain':'loss'}]});
  // Results stored before these lines carry one longer notice for each band crossed.
  const notices=result.effects?.filter(text=>text.startsWith('Standing · ')&&!told.has(text))??[];
  if(notices.length)sections.push({id:'standing',title:'Standing changed',rows:notices.map(text=>({text:text.slice('Standing · '.length)}))});
  // Side goals. An older stored result has them among its effect lines.
  const storedGoal=/^Optional: (.+) — (completed|not completed)\.$/;
  const goals=[...(result.optional??[]),...(result.effects??[]).map(text=>text.match(storedGoal)).filter(Boolean).map(([,label,state])=>({label,done:state==='completed'}))];
  if(goals.length)sections.push({id:'optional',title:'Side goals',rows:goals.map(({label,done})=>({text:label,mark:done?'✓':'–',note:done?'Done':'Not done',tone:done?'gain':'plain'}))});
  const local=result.effects?.filter(text=>!text.startsWith('Standing · ')&&!storedGoal.test(text));
  if(local?.length)sections.push({id:'effects',title:'Local effect',rows:local.map(text=>({text,tone:win?'gain':'loss'}))});
  if(result.pull)sections.push({id:'pull',title:!win&&result.pull.order>0&&result.pull.ambition>0?'Pull · after a failure, one for each side':'Pull',rows:['order','ambition'].filter(side=>result.pull[side]>0).map(side=>({glyph:pullGlyph[side],text:pullName[side],delta:'+'+result.pull[side],hint:pullHints[side]||(side==='order'?'Who are you?':'What do you want?'),tone:'pull-'+side}))});
  const relationships=Array.isArray(result.relationships)?result.relationships.filter(row=>row?.name&&row.text):[];
  if(relationships.length)sections.push({id:'relationships',title:'Contact relationships',rows:relationships.map(row=>({text:row.name,note:row.text}))});
  const memories=result.remembers?.filter(row=>!relationships.some(change=>change.contactId===row.contactId||change.name===row.name));
  if(memories?.length)sections.push({id:'remembers',title:'Who will remember you',rows:memories.map(row=>({text:row.name+' will remember you',mark:row.remember==='-'?'−':'+',tone:row.remember==='-'?'loss':'gain'}))});
  if(result.choices?.length)sections.push({id:'choices',title:'What you chose',rows:result.choices.map(choice=>({text:choice.label,note:choice.consequence,...(choice.only&&{only:true})}))});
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

// "What you did": at most DEED_LIMIT lines from the run's own record. Side goals first, then the latest answers. A side goal that
// does not fit stays with the details.
export const DEED_LIMIT=3;
export function resultDeeds(sections){
  const rows=id=>sections.find(section=>section.id===id)?.rows??[];
  const goals=rows('optional'),shown=goals.slice(0,DEED_LIMIT),room=DEED_LIMIT-shown.length;
  const answers=room?rows('choices').filter(row=>!row.only).slice(-room):[];
  return {lines:[...answers.map(row=>({text:row.text,note:row.note})),...shown.map(row=>({text:row.text,note:row.tone==='gain'?'Side goal done':'Side goal missed',mark:row.mark,tone:row.tone}))],
    rest:goals.slice(DEED_LIMIT)};
}

// The pilot's level after this result (training: the client's own training record). level and share only when the pay raised it.
export function levelProgress(training,xp){
  if(!training||!(xp>0)||!Number.isFinite(training.xp))return null;
  const level=pilotTrainingLevel(training.xp),max=level>=PILOT_TRAINING_MAX_LEVEL;
  const floor=pilotTrainingXpForLevel(level),next=max?floor:pilotTrainingXpForLevel(level+1);
  const spent=Object.values(training.ranks??{}).reduce((sum,rank)=>sum+rank,0);
  return {level,gained:level>pilotTrainingLevel(Math.max(0,training.xp-xp)),share:max?1:(training.xp-floor)/(next-floor),points:Math.max(0,level-1-spent)};
}

// The one line about where to go: the first open story lead (the Journal's own rows), or nothing.
export function resultNextStep(leads){
  const lead=leads?.find(row=>Number.isInteger(row.chapter)&&row.chapter>0);
  return lead?'Next: '+lead.text:'';
}
export function setResultNext(card,leads){
  const line=card?.querySelector?.('.mission-result-next'),text=resultNextStep(leads);
  if(line&&line.textContent!==text)line.textContent=text;
}

function add(root,tag,text,className){const node=document.createElement(tag);if(text!==undefined)node.textContent=text;if(className)node.className=className;root.append(node);return node;}
const icons={'record-prize':'⚙','prize-value':'₵','skill-reset':'↺',compact:'❖','training-xp':'✧',dispatches:'◎',absent:'⚠',score:'★',credits:'₵',gear:'⚙',licenses:'✦',permits:'❖',reputation:'▲',level:'▲',effects:'◎',optional:'☑',pull:'◇',relationships:'☺',remembers:'☺',choices:'↳'};
// The right column: what the result paid, in this order, never pushed out of sight by the rest, which scrolls under it.
const rewardOrder=['compact','absent','credits','training-xp','skill-reset','gear','record-prize','prize-value','reputation','licenses','permits','pull'];
const detailOrder=['score','level','standing','effects','relationships','remembers','optional','dispatches'];

// A reputation row's note, apart: where the change leaves the pilot, and the rest (the answer it was for, what it opened).
function standingParts(note=''){
  const found=note.match(/Now (−?\d+)\.\s*/);
  return found?{now:'now '+found[1],rest:note.replace(found[0],'').trim()}:{now:'',rest:note};
}

function drawSection(host,section,{compact,prize}){
  const box=add(host,'section',undefined,'mission-result-section');box.dataset.section=section.id;
  const title=add(box,'h3',undefined,'mission-result-heading');
  if(icons[section.id])add(title,'span',icons[section.id],'mission-result-icon').setAttribute('aria-hidden','true');
  title.append(document.createTextNode(section.title));
  if(section.big){add(box,'p',section.big,'mission-result-credits'+(section.tone==='gain'?' gain':''));return box;}
  const single=!compact&&section.id==='reputation';
  for(const row of section.rows){
    if(row.prize&&prize&&!compact){prize(box,row.prize);continue;}
    const line=add(box,'div',undefined,'mission-result-row'+(row.tone?' '+row.tone:'')+(row.rarity?' gear':'')+(row.warn?' warn':''));
    if(row.rarity)line.dataset.rarity=row.rarity;
    if(row.glyph){const marker=add(line,'span',row.glyph,'mission-result-marker '+row.tone);marker.title=row.hint||'';marker.setAttribute('role','img');marker.setAttribute('aria-label',row.hint||row.text);}
    if(row.mark)add(line,'span',row.mark,'mission-result-mark');
    const body=add(line,'span',undefined,'mission-result-body');
    add(body,'span',row.text,'mission-result-text');
    if(row.label)add(body,'small',row.label,'mission-result-rarity');
    // A reputation row is one line: name, change, new value; what it unlocks sits under them.
    const parts=single?standingParts(row.note):undefined;
    if(row.note&&!single)add(body,'small',row.note,'mission-result-note');
    if(row.delta)add(line,'span',row.delta,'mission-result-delta');
    if(parts?.now)add(line,'span',parts.now,'mission-result-now');
    if(parts?.rest)add(line,'small',parts.rest,'mission-result-note');
  }
  return box;
}

function drawLevel(box,progress){
  if(!progress)return;
  if(progress.gained){
    add(box,'p','Level '+progress.level,'mission-result-level');
    const bar=add(box,'progress',undefined,'mission-result-bar');bar.max=1;bar.value=progress.share;bar.setAttribute('aria-label','Progress to the next level');
  }
  if(progress.points)add(box,'small',progress.points+' skill point'+(progress.points===1?'':'s')+' waiting · Pilot → Skills','mission-result-note');
}

// "How was it?": optional, one row above Continue. A press sends the whole answer again, so the last one sent is what counts.
// Pressing the chosen difficulty again takes it back. A click never takes the focus from Continue.
export const FELT_DIFFICULTY=[['easy','Too easy'],['right','About right'],['hard','Too hard']];
export const FELT_FLAGS=[['dull','Dull'],['confusing','Confusing']];
function drawFelt(host,runId,send){
  const row=add(host,'div',undefined,'mission-result-felt');row.setAttribute('role','group');row.setAttribute('aria-label','How was it? Optional');
  add(row,'span','How was it?');
  const answer={difficulty:null,dull:false,confusing:false},buttons=[];
  const press=change=>{
    Object.assign(answer,change);
    for(const [node,on] of buttons)node.setAttribute('aria-pressed',String(on()));
    send({runId,...answer});
  };
  const button=(text,on,change,className)=>{
    const node=add(row,'button',text,className);node.type='button';node.setAttribute('aria-pressed','false');
    node.onmousedown=event=>event.preventDefault();node.onclick=()=>press(change());
    buttons.push([node,on]);
  };
  for(const [id,text] of FELT_DIFFICULTY)button(text,()=>answer.difficulty===id,()=>({difficulty:answer.difficulty===id?null:id}));
  FELT_FLAGS.forEach(([id,text],index)=>button(text,()=>answer[id],()=>({[id]:!answer[id]}),index?undefined:'mission-result-felt-apart'));
}

// Builds the summary into `root`. compact: the Journal history entry (every section in one list, choices folded away).
// banner(host,file,{wide}): draws the outcome plate (mission-art-banner.js); results without art, and the compact history entry, get none.
// prize(host,item): opens a drawn prize or a chapter's unique in place of its row (mission-prize-reveal.js). Without it the row names the item.
// felt(answer): sends the "How was it?" answer; without it (the host keeps no play log) there is no row.
// training: the pilot's training record, for the level line. leads: the Journal's leads, for the next step (setResultNext keeps it current).
export function renderMissionResult(root,result,{compact=false,pullHints={},items,pendingLoot,onContinue,banner,prize,training,leads,felt}={}){
  const {sections}=resultSections(result,{pullHints,items,pendingLoot});
  const card=add(root,'article',undefined,'mission-result-card'+(compact?' compact':' full'));
  card.dataset.outcome=result.outcome;card.dataset.runId=result.runId;
  const heading=host=>{
    const head=add(host,'div',undefined,'mission-result-head');
    add(head,compact?'strong':'p',resultKicker(result),compact?'mission-result-outcome':'mission-result-kicker');
    add(head,compact?'span':'h2',(compact?' · ':'')+result.title,compact?'mission-result-title':'mission-result-name');
    return head;
  };
  const epilogue=host=>{if(result.epilogue)add(host,'p',result.epilogue,'mission-epilogue mission-result-epilogue');};
  if(compact){
    epilogue(heading(card));
    for(const section of sections)if(section.id!=='choices')drawSection(card,section,{compact,prize});
    return card;
  }
  const deeds=result.compact?{lines:[],rest:[]}:resultDeeds(sections);
  const aside=add(card,'div',undefined,'mission-result-aside');
  const plate=!result.compact&&banner?resultArtFile(missionArt,result.missionId,result.art):'';
  const frame=plate?banner(aside,plate,{wide:true}):null;
  heading(aside);
  // With nothing to put beside the rewards the card is one narrow column.
  if(!frame&&!result.epilogue&&!deeds.lines.length)card.classList.add('solo');
  const story=add(aside,'div',undefined,'mission-result-story');
  epilogue(story);
  if(deeds.lines.length){
    const box=add(story,'section',undefined,'mission-result-deeds');
    add(box,'h3','What you did','mission-result-heading');
    for(const deed of deeds.lines){
      const line=add(box,'div',undefined,'mission-result-deed'+(deed.tone?' '+deed.tone:''));
      add(line,'span',deed.mark==='–'?'✗':deed.mark||'↳','mission-result-mark').setAttribute('aria-hidden','true');
      const body=add(line,'span',undefined,'mission-result-body');
      add(body,'span',deed.text,'mission-result-deed-text');
      if(deed.note)add(body,'small',deed.note,'mission-result-note');
    }
  }
  const main=add(card,'div',undefined,'mission-result-main');
  const rewards=add(main,'div',undefined,'mission-result-rewards');
  const details=add(main,'div',undefined,'mission-result-scroll');
  const byId=new Map(sections.map(section=>[section.id,section]));
  if(deeds.rest.length)byId.set('optional',{...byId.get('optional'),rows:deeds.rest});else byId.delete('optional');
  // Short sections share a row: the two numbers on top, then licences, permits and pull.
  let score,extras;
  for(const id of rewardOrder){
    const section=byId.get(id);if(!section)continue;
    const host=id==='credits'||id==='training-xp'?(score??=add(rewards,'div',undefined,'mission-result-score'))
      :['licenses','permits','pull'].includes(id)?(extras??=add(rewards,'div',undefined,'mission-result-extras')):rewards;
    const box=drawSection(host,section,{compact,prize});
    if(id==='training-xp')drawLevel(box,levelProgress(training,result.xp));
  }
  for(const id of detailOrder){const section=byId.get(id);if(section)drawSection(details,section,{compact,prize});}
  if(onContinue){
    const footer=add(card,'div',undefined,'mission-result-footer');
    if(felt&&!result.compact)drawFelt(footer,result.runId,felt);
    add(footer,'p',resultNextStep(leads),'mission-result-next');
    const done=add(footer,'button',undefined,'mission-result-continue');done.type='button';done.onclick=onContinue;
    add(done,'span','Continue');add(done,'kbd','Enter').setAttribute('aria-hidden','true');
  }
  return card;
}

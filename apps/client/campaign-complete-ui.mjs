// The campaign-complete screen (spec 11.17). One pilot's record, built by the server from their own save (packages/sim/campaign-record.mjs).
// It opens after the last flight and from the Journal. `completeSections` is pure, so the words are tested without a page.
import {noteRedraw} from './redraw-watch.js';
import {prizePlace} from './prize-place.mjs';
import {rarityLabel} from './rarity-label.mjs';
import {formatVoices} from '../../packages/sim/node-voices.mjs';
const add=(root,tag,text,className)=>{const node=document.createElement(tag);if(text!==undefined)node.textContent=text;if(className)node.className=className;root.append(node);return node;};
const glyph={order:'◇',ambition:'◆',even:'◇◆'};
const plural=(n,one,many)=>n.toLocaleString('en-US')+' '+(n===1?one:many);

export function answerText({side,order,ambition}){
  const count='◇ '+order+'   ◆ '+ambition;
  if(!order&&!ambition)return {heading:'Your log holds no answers',text:'The choices of this campaign were made before the log kept them.',count:''};
  if(side==='even')return {heading:'You never settled on one answer',text:'You chose order ◇ and your own ambition ◆ equally often.',count};
  return side==='order'?{heading:'Who are you?',text:'More often than not you chose order ◇ over your own ambition ◆.',count}:{heading:'What do you want?',text:'More often than not you chose your own ambition ◆ over order ◇.',count};
}
export function numberRows(numbers={}){
  return [
    numbers.ship&&['Ship you finished in',numbers.ship],
    numbers.hours&&['In flight',plural(numbers.hours,'hour','hours')],
    numbers.escorted&&['Brought safely through',plural(numbers.escorted,'ship','ships')],
    numbers.carried&&['Carried to a berth',plural(numbers.carried,'party of passengers','parties of passengers')],
    numbers.lost&&['Lost in your care',plural(numbers.lost,'ship','ships')],
  ].filter(Boolean);
}
export function completeSections(record,account){
  // The record can open before the snapshot that carries its prize, and the server has just looked: a prize it found aboard is aboard.
  const now=record.prize?.status==='received'?{...account,items:[...(account?.items??[]),{id:record.prize.id}]}:account;
  const people=[['Remember you well',record.well],['Remember you badly',record.badly],['Missing',record.missing]].filter(([,names])=>names?.length);
  return {years:record.years.map(row=>({...row,line:row.choice??'Not in your log.',glyph:row.pull?glyph[row.pull]:''})),people,numbers:numberRows(record.numbers),answer:answerText(record.answer),
    numbersHeading:record.numbers?.since?'Since '+record.numbers.since:'Your five years',
    prize:record.prize?{name:record.prize.name,label:rarityLabel(record.prize.rarity),story:record.prize.prize.acquisition,where:prizePlace(record.prize,now).text,item:record.prize.prize}
      :record.prizeCredits>0?{label:'Paid instead',name:'+'+record.prizeCredits.toLocaleString('en-US')+' cr',where:'You already own every unique the campaign can give.'}:null,
    keep:[['Title',record.title]]};
}
/** The pages of the flight after the campaign: open for a pilot who has flown it, else behind a button, because they tell how it ends. */
export function laterSection(later){
  if(!later?.pages?.length)return null;
  return {heading:String(later.year),pages:later.pages,open:later.flown===true,
    offer:later.title+' is in your Journal, under After the campaign. You fly it yourself, in '+later.year+'. These pages tell how it ends.'};
}

export function createCampaignCompleteUi({pause,banner,onClose,getAccount,artwork}){
  const dialog=add(document.body,'dialog');dialog.id='campaignComplete';dialog.className='mission-result campaign-complete';dialog.setAttribute('aria-label','Campaign complete');
  dialog.addEventListener('close',()=>onClose?.());
  function show(record,closing){
    noteRedraw('campaign-complete');
    const view=completeSections(record,getAccount?.());dialog.replaceChildren();
    const card=add(dialog,'article',undefined,'campaign-complete-card');
    const head=add(card,'div',undefined,'campaign-complete-head');// not a <header>: the page pins those to the top
    add(head,'p','Campaign complete','mission-result-kicker');add(head,'h2',record.pilot);add(head,'p',record.title,'campaign-complete-title');
    if(closing)add(head,'p',closing,'campaign-complete-closing');
    const later=laterSection(record.later);
    if(later){
      const box=add(card,'section',undefined,'campaign-complete-later');box.id='campaignCompleteLater';add(box,'h3',later.heading);
      const read=()=>{
        const row=add(box,'div',undefined,'campaign-complete-pages');
        for(const page of later.pages){
          const item=add(row,'article');add(item,'h4',page.title);
          for(const part of page.text.split('\n\n'))add(item,'p',part);
          for(const voice of formatVoices(page.voices)){const line=add(item,'p',undefined,'campaign-complete-voice');if(voice.name!==page.title)add(line,'strong',voice.name+' ');line.append(voice.text);}
        }
      };
      if(later.open)read();
      else{
        const offer=add(box,'p',later.offer),button=add(box,'button','Read the pages instead');button.type='button';button.id='campaignCompleteRead';
        button.onclick=()=>{offer.remove();button.remove();read();};
      }
    }
    const years=add(card,'ol',undefined,'campaign-complete-years');
    for(const row of view.years){
      const item=add(years,'li');item.dataset.year=row.year;if(!row.choice)item.className='empty';
      // A year without an answer has no picture, and no empty frame either.
      if(row.file)banner?.(add(item,'div',undefined,'campaign-complete-picture'),row.file,{wide:true});
      add(item,'strong',String(row.year));
      if(row.title)add(item,'span',row.title,'campaign-complete-mission');
      add(item,'p',(row.glyph?row.glyph+' ':'')+row.line);
    }
    if(view.prize){
      const box=add(card,'section',undefined,'campaign-complete-prize'),art=view.prize.item&&artwork?.(view.prize.item);if(art)box.append(art);
      const says=add(box,'div');add(says,'p',view.prize.label,'campaign-complete-prize-grade');add(says,'h3',view.prize.name);
      if(view.prize.story)add(says,'p',view.prize.story,'campaign-complete-prize-story');add(says,'p',view.prize.where,'mission-prize-where');
    }
    const columns=add(card,'div',undefined,'campaign-complete-columns');
    const answer=add(columns,'section');add(answer,'h3',view.answer.heading);add(answer,'p',view.answer.text);if(view.answer.count)add(answer,'p',view.answer.count,'campaign-complete-count');
    const people=add(columns,'section');add(people,'h3','Who remembers you');
    if(!view.people.length)add(people,'p','Nobody in your log yet.');
    for(const [label,names] of view.people){add(people,'h4',label);add(people,'p',names.join(' · '));}
    const list=(title,rows)=>{if(!rows.length)return;const box=add(columns,'section');add(box,'h3',title);const dl=add(box,'dl');for(const [label,value] of rows){add(dl,'dt',label);add(dl,'dd',String(value));}};
    list(view.numbersHeading,view.numbers);list('Yours to keep',view.keep);
    const footer=add(card,'footer',undefined,'mission-result-footer'),close=add(footer,'button','Back to 2262');
    close.type='button';close.id='campaignCompleteClose';close.onclick=()=>dialog.close();
    if(!dialog.open){pause?.();dialog.showModal();}
    dialog.scrollTop=0;close.focus({preventScroll:true});
  }
  return {show,close:()=>{if(dialog.open)dialog.close();},isOpen:()=>dialog.open};
}

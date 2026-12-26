// The questions in the Journal's Word tab (spec 11.8), above the rest of the news (word-journal-ui.js): one section per question people have told the pilot something about. What was said and by whom, what a
// wrong answer costs, the picks and the button that commits. It never says how much there is to hear, or that all of it was heard.
// The rows come with their text from the server (caseJournal in venue-case.mjs): the case files hold the answers and are not in the client.
// `line`, `navigateButton` and `disclosure` are the Journal's own helpers.
import {place} from '../../packages/sim/venue-word-join.mjs';
import {createAnswerForm} from './case-answer-ui.js';
import {rewardLine,speech} from './venue-word-ui.js';

export const HOLD={
  more:'You haven’t heard enough to give an answer yet. Ask around.',
  again:'You have given an answer during this visit. Leave the dock before you try another.',
  dock:'You can give an answer once you are docked.',
};

export function createCasebook({send,line,navigateButton,disclosure}){
  const forms=new Map();// case id -> its form, kept across redraws
  let justAnswered;
  function formFor(row){
    if(!forms.has(row.id))forms.set(row.id,createAnswerForm(row.id,{label:'Commit to this answer',commit:picks=>{justAnswered=row.id;send({action:'wordAnswer',case:row.id,picks});}}));
    const form=forms.get(row.id);form.update(row);return form.node;
  }
  const who=person=>person.name+(person.place?' · '+person.place:'');
  const visit=(parent,person)=>{if(person.systemId)navigateButton(parent,{id:'case:'+person.name,controlId:'case:'+person.name,systemId:person.systemId,siteId:person.portId},'Navigate to '+person.name);};
  function clue(parent,row){
    const card=line(parent,'div',undefined,'word-found case-clue');
    line(card,'strong',row.title);
    if(row.words)line(card,'p',speech(row.words),'case-words');
    line(card,'p',row.note);
    if(row.hint){const again=line(card,'p',undefined,'case-hint');line(again,'strong','Asked again: ');again.append(speech(row.hint));}
    line(card,'small','Told to you by '+who(place(row.from)));
  }
  function result(parent,row){
    const {said,to,text,note,kind}=row.result,box=line(parent,'div',undefined,'case-result '+kind);
    line(box,'strong',(kind==='solved'?'You were right: ':'You were wrong: ')+said.join(' … ')+(to?' (said to '+to+')':''));
    if(row.id===justAnswered)line(box,'p',text);
    line(box,'p',note);
    const pay=rewardLine(row.result);if(pay)line(box,'p',pay,'case-pay');
  }
  function section(root,row){
    const box=line(root,'section',undefined,'word-thread case');
    line(box,'h3',row.title);
    line(box,'p',row.question,'case-question');
    if(row.state==='solved'&&row.result)result(box,row);
    const said=row.state==='open'?box:disclosure(box,'case:said:'+row.id,'What was said');
    for(const entry of row.clues)clue(said,entry);
    if(row.state==='closed')line(box,'p','The year is over, and nobody ever found out.','case-hold');
    if(row.state!=='open')return;
    if(row.result)result(box,row);
    if(row.hold)line(box,'p',HOLD[row.hold],'case-hold');
    else if(row.listeners){
      line(box,'p','This is something to say to a person’s face. These people would hear you out:');
      for(const name of row.listeners){const person=place(name),taker=line(box,'div',undefined,'word-taker');line(taker,'span',who(person));visit(taker,person);}
    }else box.append(formFor(row));
  }
  const isFresh=row=>row.state==='open'||row.id===justAnswered;
  return {
    // What the pilot can still work out, and the one just answered.
    open(root,rows){
      for(const [id,form] of forms)if(!rows.some(row=>row.id===id&&row.picks)){form.destroy();forms.delete(id);}
      for(const row of rows)if(isFresh(row))section(root,row);
    },
    past(root,rows){
      const past=rows.filter(row=>!isFresh(row));
      if(past.length){const folder=disclosure(root,'case:past','Questions solved or over ('+past.length+')');for(const row of past)section(folder,row);}
    },
    reset(){for(const form of forms.values())form.destroy();forms.clear();justAnswered=undefined;},
  };
}

// The Journal's "Word" tab (docs/plans/word-of-mouth.md). The server sends ids and state; they are joined here with the authored catalogue
// (venue-word-join.mjs). Order: the questions to work out (casebook-ui.js), the tip, the missing ships, two stories, open word someone still wants, then questions that
// are over, told or finished word and Who's who, all collapsed. `line`, `navigateButton` and `disclosure` are the Journal's own helpers (open state and focus survive redraws).
import {noteRedraw} from './redraw-watch.js';
import {venueWord,wordThreads,primers} from '../../content/systems/venue-word.mjs';
import {joinWordJournal} from '../../packages/sim/venue-word-join.mjs';
import {CLOSES} from './venue-word-ui.js';

const catalogue={venueWord,wordThreads,primers};

export function renderWordJournal(root,slim,{line,navigateButton,disclosure,casebook}){
  noteRedraw('word-journal');
  root.replaceChildren();
  const word=joinWordJournal(slim,catalogue);
  if(!word){line(root,'p','Nobody has told you anything worth keeping yet. People at the bars know more than they say at first: ask.','mission-empty');return;}
  const where=(parent,row,label)=>{if(row.systemId)navigateButton(parent,{id:'word:'+row.name,controlId:'word:'+row.name+':'+(row.portId??''),systemId:row.systemId,siteId:row.portId},label);};
  const takers=(parent,list,closes,quiet)=>{
    if(!list.length){if(quiet)line(parent,'p','Nobody is asking about this any more.','word-quiet');return;}
    line(parent,'p','Who wants to hear it:');
    if(closes)line(parent,'small',CLOSES,'word-closes');
    for(const taker of list){const row=line(parent,'div',undefined,'word-taker');line(row,'span',taker.name+(taker.place?' · '+taker.place:''));where(row,taker,'Navigate to '+taker.name);}
  };
  const pieceCard=(parent,piece)=>{
    const card=line(parent,'div',undefined,'word-piece');
    line(card,'h4',piece.title);
    line(card,'p',piece.note);
    line(card,'small','Told to you by '+piece.from.name+(piece.from.place?' · '+piece.from.place:''));
    if(piece.careful)line(card,'p','Careful who hears this: '+piece.careful,'word-careful');
    if(piece.told)line(card,'p','You told '+piece.told.name+'.','word-told');
    else if(piece.wants)takers(card,piece.wants,piece.closes,piece.quiet);
    return card;
  };
  const cases=slim.cases??[];
  casebook?.open(root,cases);
  if(word.tip){
    const tip=line(root,'section',undefined,'word-tip');
    line(tip,'h3','Worth a look');
    line(tip,'p',word.tip.line);
    navigateButton(tip,{id:'word:tip',controlId:'word:tip',systemId:word.tip.systemId,siteId:word.tip.portId},'Navigate to the tip');
  }
  for(const thread of word.threads){
    const section=line(root,'section',undefined,'word-thread');
    line(section,'h3',thread.title);
    const show=(parent,chapter)=>{
      line(parent,'p',chapter.intro);
      for(const found of chapter.found){const row=line(parent,'div',undefined,'word-found');line(row,'strong',found.title);line(row,'p',found.note);}
      if(chapter.left>0&&chapter.current)line(parent,'small',chapter.left+(chapter.left===1?' piece':' pieces')+' still out there this chapter.');
      if(chapter.told)line(parent,'p',chapter.done+' You took it to '+chapter.told.name+'.','word-told');
      else if(chapter.complete){line(parent,'p','You have the whole of it.');takers(parent,chapter.wants??[],chapter.closes,chapter.quiet);}
    };
    // Earlier years that nobody is waiting on fold away, so five chapters of one mystery stay readable.
    const past=thread.chapters.filter(chapter=>!chapter.current&&!chapter.wants?.length);
    for(const chapter of thread.chapters)if(!past.includes(chapter))show(section,chapter);
    if(past.length){const folder=disclosure(section,'word:thread:'+thread.id,'What you learned before ('+past.length+')');for(const chapter of past)show(folder,chapter);}
  }
  const pairs=new Map();
  for(const piece of word.held)if(piece.conflict){const key=[piece.id,piece.conflict.id].sort().join('|');pairs.set(key,[...(pairs.get(key)??[]),piece]);}
  for(const group of pairs.values()){
    const section=line(root,'section',undefined,'word-conflict'),first=group[0];
    line(section,'h3','Two stories');
    // The recorder reads only when both halves are held; with one, say who has the other side (or that nobody was ever heard).
    const both=group.length>1;
    line(section,'p',first.conflict.settled?'You have read the recorder.':both?'Both cannot be true. The proof is in the gate recorder at '+first.conflict.proof.system+'. Hold near the gate there for a few seconds to read it.':'Both cannot be true, and you have heard one side.');
    const sides=line(section,'div',undefined,'word-sides');
    for(const piece of group){
      const side=line(sides,'div',undefined,'word-side'+(piece.conflict.settled?(piece.conflict.truth?' true':' false'):''));
      pieceCard(side,piece);
      if(piece.conflict.settled)line(side,'strong',piece.conflict.truth?'This is what happened.':'This was not what happened.');
    }
    if(!both){
      if(first.conflict.lost)line(section,'p','The other side was never heard.','word-lost');
      else if(first.conflict.other){
        const other=first.conflict.other,row=line(section,'div',undefined,'word-taker');
        line(row,'span',other.name+' has the other side'+(other.place?' · '+other.place:'')+'.');where(row,other,'Navigate to '+other.name);
      }
    }else if(first.conflict.settled&&first.conflict.result)line(section,'p',first.conflict.result,'word-result');
    else navigateButton(section,{id:'word:proof',controlId:'word:proof:'+first.id,systemId:first.conflict.proof.systemId},'Navigate to '+first.conflict.proof.system);
  }
  const singles=word.held.filter(piece=>!piece.conflict);
  const open=singles.filter(piece=>piece.wants?.length),past=singles.filter(piece=>!piece.wants?.length);
  if(open.length){const section=line(root,'section',undefined,'word-held');line(section,'h3','Word someone still wants');for(const piece of open)pieceCard(section,piece);}
  casebook?.past(root,cases);
  if(past.length){
    const folder=disclosure(root,'word:past','Told or finished ('+past.length+')');
    for(const piece of past){
      const row=line(folder,'p',undefined,'word-past');line(row,'strong',piece.title+' · ');
      row.append(piece.told?'told to '+piece.told.name:piece.quiet?'nobody is asking about it any more':piece.note);
    }
  }
  if(word.whos.length){
    const folder=disclosure(root,'word:whos','Who’s who ('+word.whos.length+')');
    for(const primer of word.whos){const card=line(folder,'div',undefined,'word-who');line(card,'h4',primer.title);line(card,'p',primer.text);line(card,'small','Explained by '+primer.from);}
  }
}

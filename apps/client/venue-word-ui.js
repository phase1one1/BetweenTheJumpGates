// A venue conversation (docs/plans/word-of-mouth.md, owner 2026-12-19): ONE speech area for everything a person says, then what you could
// tell them (with its price), then ONE list of questions: word pieces, the tip, the person's own small talk and rumours; below it somewhere
// to go (a lead, what they want to hear), and under "Who's who" the primers. Each new answer replaces the last.
// The projection's `venue.word` says what this pilot can use here (wordFor); `topics` are the person's authored small talk and rumours;
// `compact` is the held compact's plain topic. Pure helpers first (tested in venue-word-ui.test.mjs); `createWordBox` is the DOM.
import {createAnswerForm,answerText} from './case-answer-ui.js';

const FACTIONS={earth:'Earth Alliance',narn:'Narn',centauri:'Centauri',minbari:'Minbari',civilian:'civilian',drazi:'Drazi',ranger:'Ranger'};

export const CLOSES='Telling one person closes the others.';
const PENDING_MS=2500;
const GROUPS=['ask','who'];

export function rewardLine(row){
  const parts=[];
  if(row.credits)parts.push(row.credits+' credits');
  if(row.xp)parts.push(row.xp+' XP');
  const people=faction=>FACTIONS[faction]??faction;
  // The server sends what the pilot will really get; `capped` names the faction when this year's limit cut it.
  if(row.standing?.faction)parts.push((row.standing.amount>0?'+':'')+row.standing.amount+' standing with '+people(row.standing.faction)+(row.capped?' (this year\u2019s limit)':''));
  else if(row.capped)parts.push('No more standing with '+people(row.capped)+' this year');
  if(row.remember)parts.push(row.remember==='-'?'they will remember this against you':'they will remember you kindly');
  // Only an answer to a case brings these two (venue-case.mjs).
  if(row.prize)parts.push('something for your ship: look in the ship locker');
  if(row.access)parts.push(row.access+' is open to you');
  return parts.join(' · ');
}
// What one person offers: their pieces, primers, what can be told to them, what they already answered, the tip (the regular), a new greeting.
export function wordFor(word,name){
  const mine=list=>(list??[]).filter(row=>row.from===name);
  return {pieces:mine(word?.pieces),primers:mine(word?.primers),tells:(word?.tells??[]).filter(row=>row.to===name),told:(word?.told??[]).filter(row=>row.to===name),
    tip:word?.tip?.from===name?word.tip:undefined,greet:word?.greet?.[name],lead:word?.lead?.from===name?word.lead:undefined,seeks:mine(word?.seeks),
    rethinks:mine(word?.rethinks),answers:(word?.answers??[]).filter(row=>row.to===name)};
}
// One reply is shown: the one to what was just told. Older replies are in the Journal as "You told …".
export const tellKey=row=>row.thread?row.thread+':'+row.chapter:row.piece;
export const hasWord=mine=>!!(mine.pieces.length||mine.primers.length||mine.tells.length||mine.told.length||mine.tip||mine.lead||mine.seeks?.length||mine.rethinks?.length||mine.answers?.length);
// “Vesari Customs House, Beta Hydri · 2 jumps”
export const placeLine=row=>(row.place?row.place+', ':'')+row.system+(row.hops?' · '+row.hops+(row.hops===1?' jump':' jumps'):' · this system');
export const seekLine=row=>(row.credits?'Will pay '+row.credits+' credits for '+(/^the truth /.test(row.about)?'':'word about '):'Would like to hear ')+(row.credits||/^the truth /.test(row.about)?'':'about ')+row.about+'.';

// Everything a person says is shown in “ ”. Word of mouth and lead lines already carry them; greetings, small talk, rumours and tips are
// bare. A line inside speech that quotes someone (a word like “mostly”) takes single quotes, so the outer pair stays clear.
export function speech(text){
  const line=String(text??'').trim();
  if(!line)return '';
  if(line.startsWith('\u201c')&&line.endsWith('\u201d'))return line;
  const inner=line.replace(/\u201c([^\u201d]*)\u201d/g,'\u2018$1\u2019').replace(/"([^"]*)"/g,'\u2018$1\u2019');
  return '\u201c'+inner+'\u201d';
}

// ---------- the question list ----------
export const topicKeyOf=topic=>'topic:'+(topic.rumour?'r:'+topic.rumour:topic.index);
// One list from every source, in the order a pilot reads it: pieces, the tip, the compact, small talk and rumours; primers are "who's who".
// `heard` is what the pilot already asked (the server's word, plus topics heard in this conversation).
export function buildQuestions(mine,{topics=[],compact,heard=new Set()}={}){
  const list=[];
  for(const piece of mine?.pieces??[])list.push({key:'piece:'+piece.id,kind:'piece',group:'ask',ask:piece.ask,heard:!!piece.heard,fresh:!piece.heard});
  // A person who gave a clue to a case says which part of it they would look at again. The price of a second hint is on the question.
  for(const row of mine?.rethinks??[])list.push({key:'rethink:'+row.clue,kind:'rethink',group:'ask',ask:'Is there anything about “'+row.title+'” you’d look at again?',heard:!!row.heard,fresh:false,...(row.costs&&{cost:'A second hint: a right answer will pay less.'})});
  if(mine?.tip)list.push({key:'tip',kind:'tip',group:'ask',ask:mine.tip.ask,heard:!!mine.tip.line,fresh:!mine.tip.line});
  if(compact)list.push({key:'compact',kind:'compact',group:'ask',ask:'About the compact',heard:false,fresh:false});
  for(const topic of topics){const key=topicKeyOf(topic);list.push({key,kind:'topic',group:'ask',ask:topic.question,heard:topic.heard===true||heard.has(key),fresh:false});}
  for(const primer of mine?.primers??[])list.push({key:'primer:'+primer.id,kind:'primer',group:'who',ask:primer.ask,heard:!!primer.heard,fresh:false});
  return list;
}
// Heard questions sink to the bottom of their group only when the conversation is opened (`prior` is empty); after that the order is
// fixed: `prior` is the list of keys as first shown, and a question that arrives later is appended to its group.
export function orderQuestions(list,prior){
  const out=[];
  for(const group of GROUPS){
    const items=list.filter(item=>item.group===group);
    if(!prior?.length){out.push(...items.filter(item=>!item.heard),...items.filter(item=>item.heard));continue;}
    const at=new Map(prior.map((key,index)=>[key,index]));
    out.push(...items.filter(item=>at.has(item.key)).sort((a,b)=>at.get(a.key)-at.get(b.key)),...items.filter(item=>!at.has(item.key)));
  }
  return out;
}
// Which question a key press asks (0 to 8), or -1. Only for plain digits, never while a dialog is open or a text field has focus.
export function digitQuestion(event,{open=true,dialog=false}={}){
  if(!open||dialog)return -1;
  if(event.ctrlKey||event.altKey||event.metaKey||event.shiftKey||event.isComposing||event.repeat)return -1;
  const target=event.target;
  if(target&&(/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)||target.isContentEditable))return -1;
  const match=/^Digit([1-9])$/.exec(event.code??'');
  return match?Number(match[1])-1:-1;
}

// `memory` {open:question key, why:Set<id>, told:key of what was told last, toldLabel, order:[keys as first shown], heard:Set<topic keys>} survives
// the redraws a refreshed projection causes, and a rebuilt room (the box that continues the conversation is given the old memory).
// `send` posts a mission order; `hear(topic)` tells the server a topic was heard; `between` is a node kept between the speech and the cards.
export function createWordBox(parent,{send=()=>{},plot,hear,between,memory}={}){
  memory??={};
  memory.why??=new Set();memory.heard??=new Set();memory.sentAt??=0;memory.open??=null;memory.told??=null;memory.order??=null;
  const box=document.createElement('div');box.className='social-word';parent.append(box);
  const speechNode=document.createElement('section');speechNode.className='social-speech social-word-answer';speechNode.setAttribute('aria-live','polite');box.append(speechNode);
  if(between)box.append(between);
  const rest=document.createElement('div');rest.className='social-word-rest';box.append(rest);
  let mine,ctx={},signature='',timer,questions=[];
  const add=(root,tag,text,cls)=>{const node=document.createElement(tag);if(text)node.textContent=text;if(cls)node.className=cls;root.append(node);return node;};
  // Every button has a stable key, so a redraw can give focus back to the same control.
  const press=(root,label,cls,onClick,key)=>{const node=add(root,'button',label,cls);node.type='button';node.onclick=onClick;if(key)node.dataset.key=key;return node;};
  function draw(){
    const active=document.activeElement,focusKey=active&&box.contains(active)?active.dataset?.key:undefined;
    let pending=false;
    speechNode.replaceChildren();rest.replaceChildren();
    if(mine)build(()=>{pending=true;});
    if(!pending)clearTimeout(timer);// the answer came (or nothing waits for one): no redraw is due
    if(focusKey&&box.contains(active)){if(document.activeElement!==active)active.focus({preventScroll:true});}// a case's form keeps its nodes
    else if(focusKey)for(const node of box.querySelectorAll('button'))if(node.dataset.key===focusKey){node.focus({preventScroll:true});break;}
  }
  // The answer to a case, said to this person: one form per case, kept across redraws; the picks also survive a rebuilt room (memory.cases).
  const forms=new Map();
  function answerForm(row){
    if(!forms.has(row.case))forms.set(row.case,createAnswerForm(row.case,{memory:(memory.cases??={})[row.case]??={},label:'Say it to '+row.to,commit:picks=>{
      memory.told='case:'+row.case;memory.toldLabel=answerText(row.picks,picks);memory.open=null;memory.sentAt=Date.now();send({action:'wordAnswer',case:row.case,picks,to:row.to});}}));
    const form=forms.get(row.case);form.update(row);return form.node;
  }
  // The order may be refused: a pending answer gives up after a moment instead of sticking.
  const open=(key,fn)=>()=>{memory.open=key;memory.told=null;memory.sentAt=Date.now();fn?.();clearTimeout(timer);timer=setTimeout(()=>{signature='';draw();},PENDING_MS+50);draw();};
  // Somewhere to go: the server names the person and the place, and the button plots the course.
  const go=(card,row,id,{place=true,label}={})=>{
    if(place)add(card,'p',(row.settle?'You’ve heard both sides. The gate recorder settles it: ':'Ask '+row.name+' · ')+placeLine(row),'social-word-place');
    if(plot)press(card,label??'Navigate to '+(row.name&&!row.settle?row.name:row.system),'social-word-go',()=>{memory.going=id;plot({id:'word:'+id,systemId:row.systemId,...(row.portId&&{siteId:row.portId})});draw();},'go:'+id);
    if(memory.going===id)add(card,'small','Course plotted. It’s waiting when you undock.','social-word-going');
  };
  function build(onPending){
    const {topics=[],compact,greeting,name}=ctx,tip=mine.tip;
    const list=buildQuestions(mine,{topics,compact,heard:memory.heard});
    questions=orderQuestions(list,memory.order);
    memory.order=questions.map(item=>item.key);
    const by=key=>questions.find(item=>item.key===key);
    // ---- the speech area: one reply at a time ----
    const you=text=>add(speechNode,'div','You: '+text,'social-speech-you');
    const say=(text,cls)=>add(speechNode,'p',speech(text),cls);
    const [kind,id]=(memory.open??'').split(':');
    const piece=kind==='piece'&&mine.pieces.find(row=>row.id===id),primer=kind==='primer'&&mine.primers.find(row=>row.id===id),rethink=kind==='rethink'&&mine.rethinks?.find(row=>row.clue===id);
    const topic=kind==='topic'&&topics.find(row=>topicKeyOf(row)===memory.open);
    if(piece?.heard){
      you(piece.ask);say(piece.text);
      if(piece.careful){const care=add(speechNode,'p',undefined,'social-word-careful');add(care,'strong','Careful who hears this. ');care.append(piece.careful);}
      if(piece.why){// a clue to a case has none: what it means is for the pilot to work out
        const why=press(speechNode,piece.askWhy??'Why does that matter?','social-word-why',()=>{memory.why.has(id)?memory.why.delete(id):memory.why.add(id);draw();},'why:'+id);
        why.setAttribute('aria-expanded',String(memory.why.has(id)));
        if(memory.why.has(id))add(speechNode,'p',piece.why,'social-word-explain');
      }
    }else if(rethink?.heard){you(by(memory.open)?.ask??'');say(rethink.text);}
    else if(primer?.heard){you(primer.ask);say(primer.text);}
    else if(memory.open==='tip'&&tip?.line){
      you(tip.ask);say(tip.line);
      if(tip.systemId)go(speechNode,tip,'tip',{place:false,label:'Navigate to '+(tip.system??'the place')});
    }else if(topic){you(topic.question);say(topic.answer);}
    else if(memory.open==='compact'&&compact){
      you('About the compact');add(speechNode,'p',compact.text);
      const actions=add(speechNode,'div',undefined,'social-topic-actions');
      compact.buttons.forEach((entry,index)=>press(actions,entry.label,'social-topic-action',()=>ctx.compact?.buttons?.[index]?.run?.(),'compact:'+index));
    }else if(piece||primer||rethink||memory.open==='tip'){
      you(by(memory.open)?.ask??'');
      const waiting=Date.now()-memory.sentAt<PENDING_MS;
      if(waiting)onPending();
      add(speechNode,'p',waiting?'…':'Nothing came of that. Ask again.','social-word-pending');
    }else{
      const reply=mine.told.find(row=>tellKey(row)===memory.told),answered=mine.answers?.find(row=>row.result&&'case:'+row.case===memory.told);
      if(answered){you(memory.toldLabel??answered.result.said.join(' … '));say(answered.result.text,'social-word-reply');}
      else if(reply){if(memory.toldLabel)you(memory.toldLabel);say(reply.reply,'social-word-reply');}
      else if(greeting)say(greeting);
    }
    // ---- cards that carry a consequence ----
    if(mine.tells.length){
      const group=add(rest,'section',undefined,'social-word-tells');
      for(const tell of mine.tells){
        const card=add(group,'div',undefined,'social-word-tell');
        add(card,'p',tell.wants,'social-word-wants');
        const reward=rewardLine(tell),rows=add(card,'dl',undefined,'social-word-terms');
        if(reward){add(rows,'dt','You get');add(rows,'dd',reward,'social-word-reward');}
        if(tell.leak){add(rows,'dt','Cost');add(rows,'dd',tell.leak,'social-word-cost');}
        const actions=add(card,'div',undefined,'social-word-tell-actions');
        press(actions,tell.label,'social-word-tell-button',()=>{memory.told=tellKey(tell);memory.toldLabel=tell.label;memory.open=null;memory.sentAt=Date.now();send(tell.thread?{action:'wordTell',thread:tell.thread,chapter:tell.chapter,to:tell.to}:{action:'wordTell',piece:tell.piece,to:tell.to});},'tell:'+tellKey(tell)+':'+tell.to);
        if(tell.closes)add(actions,'small',CLOSES,'social-word-closes');
      }
    }
    // ---- a case this person will hear the pilot's answer to (venue-case.mjs) ----
    for(const row of mine.answers??[]){
      const card=add(rest,'section',undefined,'social-word-tell social-case');
      add(card,'strong',row.title);
      if(row.result){
        add(card,'p',row.result.note);
        const pay=rewardLine(row.result);if(pay)add(card,'p',pay,row.result.kind==='solved'?'social-word-reward':'social-word-cost');
      }else{
        add(card,'p',row.question);
        if(row.wait)add(card,'p','You have given an answer during this visit. Leave the dock before you try another.','social-word-closes');
        else card.append(answerForm(row));
      }
    }
    // ---- the questions ----
    const first=String(name??'').split(' ')[0];
    const section=(group,title,cls)=>{
      const items=questions.filter(item=>item.group===group);
      if(!items.length)return;
      add(rest,'small',title,'social-word-group');
      const holder=add(rest,'div',undefined,'social-word-questions'+(cls?' '+cls:''));
      for(const item of items){
        const index=questions.indexOf(item);
        const node=press(holder,undefined,'social-word-ask'+(item.group==='who'?' social-word-primer':'')+(item.heard?' heard':item.fresh?' fresh':''),()=>askItem(item),item.key);
        if(index<9)add(node,'kbd',String(index+1),'social-word-hint');
        add(node,'span',item.ask,'social-word-q');
        if(item.cost)add(node,'small',item.cost,'social-word-cost');
        node.setAttribute('aria-pressed',String(memory.open===item.key));
        if(item.kind==='compact')node.dataset.venueControl='about-compact';
      }
    };
    section('ask','Ask '+(first||'them'));
    // ---- somewhere to go: below what you can ask, so a long pointer never pushes the questions off a small screen ----
    if(mine.lead){
      const card=add(rest,'section',undefined,'social-word-lead');
      add(card,'small','Someone worth asking','social-word-group');
      add(card,'p',speech(mine.lead.line));
      go(card,mine.lead,'lead');
    }
    if(mine.seeks?.length){
      const group=add(rest,'section',undefined,'social-word-lead');
      add(group,'small','What '+mine.seeks[0].from+' wants to hear','social-word-group');
      mine.seeks.forEach((row,index)=>{add(group,'p',seekLine(row),'social-word-seek');go(group,row,'seek'+index);});
    }
    section('who','Who’s who','social-word-who');
  }
  function askItem(item){
    const piece=mine.pieces.find(row=>'piece:'+row.id===item.key),primer=mine.primers.find(row=>'primer:'+row.id===item.key);
    if(item.kind==='piece')return open(item.key,()=>{if(!piece.heard)send({action:'wordHear',piece:piece.id});})();
    if(item.kind==='primer')return open(item.key,()=>{if(!primer.heard)send({action:'wordPrimer',primer:primer.id});})();
    if(item.kind==='rethink'){const row=mine.rethinks.find(entry=>'rethink:'+entry.clue===item.key);return open(item.key,()=>{if(!row.heard)send({action:'wordRethink',case:row.case,clue:row.clue});})();}
    if(item.kind==='tip')return open('tip',()=>{if(!mine.tip.line)send({action:'wordTip'});})();
    if(item.kind==='topic'){const topic=ctx.topics.find(row=>topicKeyOf(row)===item.key);return open(item.key,()=>{memory.heard.add(item.key);hear?.(topic);})();}
    return open(item.key)();
  }
  return {
    memory,
    // They have just been asked something: what they say now is the answer to it.
    answering:()=>Date.now()-memory.sentAt<PENDING_MS,
    // They have something new to say: the last answer makes room for the greeting.
    speakUp(){memory.open=null;memory.told=null;},
    // Redraws only when what is shown changed (the refresh runs on every projection change).
    update(next,extras={}){
      ctx={topics:extras.topics??[],compact:extras.compact,greeting:extras.greeting,name:extras.name};
      const key=JSON.stringify([next,ctx.topics.map(topicKeyOf),ctx.compact&&{text:ctx.compact.text,buttons:ctx.compact.buttons.map(entry=>entry.label)},ctx.greeting,ctx.name]);
      mine=next;
      if(key===signature)return;
      signature=key;draw();
    },
    // The Nth question (0-based) in the order shown, as a number key asks it. False when there is none.
    ask(index){const item=questions[index];if(!item||!mine)return false;askItem(item);return true;},
    destroy(){clearTimeout(timer);for(const form of forms.values())form.destroy();box.remove();},
  };
}

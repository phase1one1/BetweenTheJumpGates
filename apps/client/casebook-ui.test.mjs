// The questions in the Journal's Word tab and the shared answer form: what is drawn from the server's rows, the picks, the search, the commit and redraws.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createCasebook,HOLD} from './casebook-ui.js';
import {renderWordJournal} from './word-journal-ui.js';
import {venueWord} from '../../content/systems/venue-word.mjs';
import {answerText,chartSystems,createAnswerForm,matching} from './case-answer-ui.js';
import {buildQuestions,createWordBox,hasWord,rewardLine,wordFor} from './venue-word-ui.js';

class Node{
  constructor(tag){this.tag=tag;this.children=[];this.dataset={};this.attributes={};this.parent=null;this.own='';this.className='';}
  append(...items){for(const item of items){const node=typeof item==='string'?Object.assign(new Node('#text'),{own:item}):item;node.remove();node.parent=this;this.children.push(node);}}
  replaceChildren(...items){for(const child of this.children)child.parent=null;this.children=[];this.append(...items);}
  remove(){if(this.parent)this.parent.children=this.parent.children.filter(child=>child!==this);this.parent=null;}
  setAttribute(name,value){this.attributes[name]=value;}
  contains(node){for(let at=node;at;at=at.parent)if(at===this)return true;return false;}
  all(){return this.children.flatMap(child=>[child,...child.all()]);}
  querySelectorAll(tag){return this.all().filter(node=>node.tag===tag);}
  focus(){globalThis.document.activeElement=this;}
  set textContent(value){this.children=[];this.own=String(value??'');}
  get textContent(){return this.own+this.children.map(child=>child.textContent).join(' ');}
}
globalThis.document={activeElement:null,createElement:tag=>new Node(tag)};
const line=(root,tag,text,cls)=>{const node=new Node(tag);if(text)node.textContent=text;if(cls)node.className=cls;root.append(node);return node;};
const helpers=sent=>({send:order=>sent.push(order),line,navigateButton:(root,row,label)=>line(root,'button',label),disclosure:(root,id,label)=>{const node=line(root,'details');line(node,'summary',label);return node;}});
const button=(root,label)=>root.querySelectorAll('button').find(node=>node.textContent===label);
const draw=(book,root,rows)=>{root.replaceChildren();book.open(root,rows);book.past(root,rows);};
const row=extra=>({id:'yard',title:'The yard',question:'Where is it?',state:'open',where:'journal',clues:[{id:'a',title:'The fuel',from:'Kessa Dorn',words:'“Small tanks.”',note:'They buy little.'}],
  warning:'They will hear of it.',picks:[{ask:'Where?',from:'systems'}],...extra});

test('the systems are the whole chart, and the search finds one by any part of its name',()=>{
  assert.ok(chartSystems.length>30);
  assert.deepEqual(matching(chartSystems,'ZAG').map(option=>option.label),['Zagros']);
  assert.deepEqual(matching(chartSystems,'valens').map(option=>option.label),['Valen\'s Passage'],'without its apostrophe');
  assert.equal(matching(chartSystems,'').length,chartSystems.length);
  assert.equal(answerText([{from:'systems'},{options:[{id:'x',label:'X'}]}],['zagros']),'');
  assert.equal(answerText([{from:'systems'},{options:[{id:'x',label:'X'}]}],['zagros','x']),'Zagros … X');
});

test('an open case shows the question, who said what, the price of being wrong, and commits once a place is picked',()=>{
  const sent=[],root=new Node('div'),book=createCasebook(helpers(sent));
  draw(book,root,[row()]);
  for(const text of ['The yard','Where is it?','“Small tanks.”','They buy little.','Told to you by Kessa Dorn','If you are wrong: ','They will hear of it.'])assert.ok(root.textContent.includes(text),text);
  const commit=button(root,'Commit to this answer');
  assert.equal(commit.disabled,true);commit.onclick();assert.deepEqual(sent,[],'nothing is picked yet');
  const search=root.querySelectorAll('input')[0];search.value='zagr';search.oninput();
  assert.deepEqual(root.querySelectorAll('button').filter(node=>node.attributes['aria-pressed']&&!node.hidden).map(node=>node.textContent),['Zagros']);
  search.onkeydown({key:'Enter',preventDefault(){}});
  assert.equal(commit.disabled,false);assert.ok(root.textContent.includes('Your answer: Zagros'));
  // A redraw keeps the same nodes, so what was typed and picked is still there.
  search.focus();draw(book,root,[row({clues:[...row().clues,{id:'b',title:'The way',from:'Sera Imani',words:'“Out.”',note:'Out.'}]})]);
  assert.ok(root.contains(search));assert.equal(button(root,'Commit to this answer').disabled,false);
  button(root,'Commit to this answer').onclick();
  assert.deepEqual(sent,[{action:'wordAnswer',case:'yard',picks:['zagros']}]);
  commit.onclick();assert.equal(sent.length,1,'one press, one answer');
  draw(book,root,[row({picks:undefined,warning:undefined,hold:'again',result:{kind:'wrong',said:['Zagros'],text:'You wait.',note:'Nobody came.',standing:{faction:'civilian',amount:-1}}})]);
  for(const text of ['You were wrong: Zagros','You wait.','Nobody came.','-1 standing with civilian',HOLD.again])assert.ok(root.textContent.includes(text),text);
  assert.equal(button(root,'Commit to this answer'),undefined);
  book.reset();
});

test('cases that cannot be answered now say why, and those that are over fold away',()=>{
  const root=new Node('div'),book=createCasebook(helpers([])),bare={picks:undefined,warning:undefined};
  draw(book,root,[]);assert.equal(root.children.length,0,'no question, nothing drawn');
  draw(book,root,[row({...bare,hold:'more'})]);assert.ok(root.textContent.includes(HOLD.more));
  draw(book,root,[row({...bare,where:'person',listeners:['Daro Sek','Sera Imani']})]);
  assert.ok(button(root,'Navigate to Daro Sek')&&button(root,'Navigate to Sera Imani'));
  draw(book,root,[row({...bare,state:'solved',result:{kind:'solved',said:['Zagros'],text:'There.',note:'Found.',credits:400,prize:true}}),row({...bare,id:'other',state:'closed'})]);
  assert.ok(root.textContent.includes('Questions solved or over (2)'));assert.ok(root.textContent.includes('400 credits · something for your ship'));
  assert.ok(root.textContent.includes('nobody ever found out'));
});

test('in a conversation: the answer card, the reply, and a second hint with its price on the question',()=>{
  const word={rethinks:[{case:'w',clue:'c',from:'Sera Imani',title:'The way',heard:false,costs:true}],answers:[{case:'w',to:'Sera Imani',title:'The word',question:'What do they say?',warning:'They laugh.',picks:[{ask:'You say:',options:[{id:'r',label:'Rain.'},{id:'b',label:'Bread.'},{id:'s',label:'Boots.'}]}]}]};
  const mine=wordFor(word,'Sera Imani');assert.ok(hasWord(mine));assert.equal(hasWord(wordFor(word,'Daro Sek')),false);
  assert.match(buildQuestions(mine)[0].cost,/pay less/);
  const root=new Node('div'),sent=[],box=createWordBox(root,{send:order=>sent.push(order)});
  box.update(mine,{name:'Sera Imani'});
  assert.ok(root.textContent.includes('If you are wrong: ')&&root.textContent.includes('They laugh.'));
  button(root,'Rain.').onclick();button(root,'Say it to Sera Imani').onclick();
  assert.deepEqual(sent.pop(),{action:'wordAnswer',case:'w',picks:['r'],to:'Sera Imani'});
  box.update(wordFor({answers:[{case:'w',to:'Sera Imani',title:'The word',question:'q',result:{kind:'wrong',said:['Rain.'],text:'“Is that a riddle?”',note:'Not the words.'}}]},'Sera Imani'),{name:'Sera Imani'});
  for(const text of ['You: Rain.','“Is that a riddle?”','Not the words.'])assert.ok(root.textContent.includes(text),text);
  box.update(mine,{name:'Sera Imani'});box.ask(0);
  assert.deepEqual(sent.pop(),{action:'wordRethink',case:'w',clue:'c'});
  box.destroy();
});

test('a clue chosen in one list leaves the others, and a second press puts it back',()=>{
  const options=[{id:'a',label:'A crate'},{id:'b',label:'A lamp'}],sent=[],form=createAnswerForm('k',{label:'Commit',commit:picks=>sent.push(picks)});
  form.update({picks:[{ask:'First:',options,once:true},{ask:'Then:',options,once:true}],warning:'x'});
  const [a1,b1,a2,b2,commit]=form.node.querySelectorAll('button');
  a1.onclick();assert.deepEqual([a1,b1,a2,b2].map(node=>node.hidden),[false,false,true,false]);
  a1.onclick();assert.equal(a2.hidden,false);
  b1.onclick();a2.onclick();assert.equal(commit.disabled,false);commit.onclick();assert.deepEqual(sent,[['b','a']]);
  form.destroy();
});

test('a form drops a pick that is no longer on offer, and an answer brings plain words for a prize and a door',()=>{
  const memory={chosen:['gone']},form=createAnswerForm('k',{memory,label:'Commit',commit(){}});
  form.update({picks:[{ask:'Who?',options:[{id:'a',label:'A'}]}],warning:'x'});
  assert.deepEqual(memory.chosen,[undefined]);
  form.update({picks:[{ask:'Who?',options:[]}],warning:'x'});assert.ok(form.node.textContent.includes('Nobody has told you anything'));
  form.destroy();
  assert.equal(rewardLine({prize:true,access:'Down Below'}),'something for your ship: look in the ship locker · Down Below is open to you');
});

test('the Word tab shows open questions first, the news after them, and what is over folded away at the end',()=>{
  const root=new Node('div'),book=createCasebook(helpers([])),piece=venueWord.find(entry=>!entry.conflict&&entry.tell?.length);
  const slim={year:2258,held:{[piece.id]:{o:[piece.tell[0].to]}},threads:{},primers:[],cases:[row({id:'done',title:'An old one',state:'closed',picks:undefined}),row()]};
  renderWordJournal(root,slim,{...helpers([]),casebook:book});
  const at=text=>{const index=root.textContent.indexOf(text);assert.ok(index>=0,text);return index;};
  assert.ok(at('Where is it?')<at('Word someone still wants')&&at('Word someone still wants')<at('Questions solved or over (1)'));
  renderWordJournal(root,{...slim,held:{}},{...helpers([]),casebook:book});assert.ok(at('Where is it?')>=0,'a pilot with only a question still sees it');
  book.reset();
});

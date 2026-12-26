import test from 'node:test';
import assert from 'node:assert/strict';
import {rewardLine,wordFor,hasWord,tellKey,createWordBox,placeLine,seekLine,speech,orderQuestions,digitQuestion} from './venue-word-ui.js';
import {socialVenues} from '../../content/systems/social-venues.mjs';
import {venueRumours} from '../../content/systems/venue-rumours.mjs';
import {tipLines,leadLines,reactions,primers,venueWord} from '../../content/systems/venue-word.mjs';

test('reward lines state credits, standing and the remembered mark plainly', () => {
  assert.equal(rewardLine({credits:60,xp:16,standing:{faction:'narn',amount:2},remember:'+'}),'60 credits · 16 XP · +2 standing with Narn · they will remember you kindly');
  assert.equal(rewardLine({standing:{faction:'centauri',amount:-1}}),'-1 standing with Centauri');
  assert.equal(rewardLine({}),'');
});

test('word is split by person: pieces and primers by speaker, tells by taker, the tip for the regular only', () => {
  const word={pieces:[{id:'a',from:'Sera Imani'},{id:'b',from:'Nessa Boyd'}],primers:[{id:'p',from:'Sera Imani'}],tells:[{piece:'a',to:'Daro Sek'}],told:[{piece:'x',to:'Daro Sek',reply:'ok'}],tip:{from:'Sera Imani',ask:'?'},greet:{'Daro Sek':{id:'g',text:'hi'}}};
  const sera=wordFor(word,'Sera Imani'),daro=wordFor(word,'Daro Sek');
  assert.deepEqual([sera.pieces.length,sera.primers.length,sera.tells.length,!!sera.tip],[1,1,0,true]);
  assert.deepEqual([daro.pieces.length,daro.tells.length,daro.told.length,!!daro.tip,daro.greet.id],[0,1,1,false,'g']);
  assert.equal(hasWord(wordFor(word,'Nobody')),false);
  assert.equal(hasWord(wordFor(undefined,'Sera Imani')),false);
});

test('a reply is keyed to what was told, so an older one is not repeated',()=>{
  assert.equal(tellKey({thread:'missing-ships',chapter:1,to:'Morden'}),'missing-ships:1');
  assert.notEqual(tellKey({piece:'ragesh-seized'}),tellKey({thread:'missing-ships',chapter:1}));
});

test('a spent yearly cap is said in plain words, and a partial one says it is the limit',()=>{
  assert.equal(rewardLine({credits:5,capped:'narn'}),'5 credits · No more standing with Narn this year');
  assert.equal(rewardLine({standing:{faction:'narn',amount:2},capped:'narn'}),'+2 standing with Narn (this year’s limit)');
});

// A small DOM: enough for the word box to draw, hold focus and be clicked.
class Node{
  constructor(tag){this.tag=tag;this.children=[];this.dataset={};this.parent=null;}
  append(...items){for(const item of items){const node=typeof item==='string'?Object.assign(new Node('#text'),{textContent:item}):item;node.parent=this;this.children.push(node);}}
  replaceChildren(...items){for(const child of this.children)child.parent=null;this.children=[];this.append(...items);}
  remove(){if(this.parent)this.parent.children=this.parent.children.filter(child=>child!==this);this.parent=null;}
  setAttribute(){}
  contains(node){for(let at=node;at;at=at.parent)if(at===this)return true;return false;}
  all(){return this.children.flatMap(child=>[child,...child.all()]);}
  querySelectorAll(){return this.all().filter(node=>node.tag==='button');}
  focus(){globalThis.document.activeElement=this;}
}
function fakeDom(){
  const timers=new Map();let next=1;
  globalThis.document={activeElement:null,createElement:tag=>new Node(tag)};
  globalThis.setTimeout=fn=>{timers.set(next,fn);return next++;};
  globalThis.clearTimeout=id=>{timers.delete(id);};
  return timers;
}
test('a redraw gives focus back to the same button, and the pending timer goes when the answer arrives or the box closes',()=>{
  const timers=fakeDom(),root=new Node('div'),sent=[];
  const box=createWordBox(root,{send:order=>sent.push(order)});
  const piece=extra=>({id:'a',from:'Sera',ask:'Heard?',heard:false,...extra});
  const state=pieces=>({pieces,primers:[],tells:[],told:[],tip:undefined,greet:undefined});
  box.update(state([piece()]));
  const buttons=()=>root.all().filter(node=>node.tag==='button'),byKey=key=>buttons().find(node=>node.dataset.key===key);
  assert.ok(byKey('piece:a'),'every button has a key');
  byKey('piece:a').focus();byKey('piece:a').onclick();
  assert.deepEqual(sent,[{action:'wordHear',piece:'a'}]);
  assert.equal(timers.size,1,'waiting for the answer');
  assert.equal(globalThis.document.activeElement.dataset.key,'piece:a','focus survived the redraw');
  box.update(state([piece({heard:true,text:'Sealed.',why:'Because.',title:'T'})]));
  assert.equal(timers.size,0,'the answer arrived: no redraw is due');
  assert.equal(globalThis.document.activeElement.dataset.key,'piece:a');
  byKey('why:a').focus();byKey('why:a').onclick();
  assert.equal(globalThis.document.activeElement.dataset.key,'why:a','focus stays on the button just pressed');
  assert.ok(root.contains(globalThis.document.activeElement),'and it is a live node');
  // a focus outside the box is left alone
  const outside=new Node('button');outside.focus();box.update(state([piece({heard:true,text:'Sealed.',why:'Because.',title:'T',careful:'x'})]));
  assert.equal(globalThis.document.activeElement,outside);
  // closing clears a pending timer
  box.update(state([piece({id:'b',ask:'More?'})]));byKey('piece:b').onclick();assert.equal(timers.size,1);
  box.destroy();assert.equal(timers.size,0);
});

test('somewhere to go: the card names the person, the place and the distance, and its button plots the course',()=>{
  assert.equal(placeLine({place:'Vesari Customs House',system:'Beta Hydri',hops:1}),'Vesari Customs House, Beta Hydri · 1 jump');
  assert.equal(placeLine({place:'Epsilon III',system:'Epsilon',hops:0}),'Epsilon III, Epsilon · this system');
  assert.equal(seekLine({about:'the truth about Ragesh III',credits:60}),'Will pay 60 credits for the truth about Ragesh III.');
  assert.equal(seekLine({about:'six crates'}),'Would like to hear about six crates.');
  fakeDom();
  const root=new Node('div'),plotted=[],box=createWordBox(root,{send(){},plot:row=>plotted.push(row)});
  const at={name:'Pava Astini',place:'Vesari Customs House',system:'Beta Hydri',systemId:'vesari_gate',portId:'vesari_gate-port',hops:1};
  box.update(wordFor({lead:{from:'Colm Ridley',line:'Go and ask.',...at},seeks:[{from:'Colm Ridley',about:'x',settle:true,system:'Beta Hydri',systemId:'vesari_gate',hops:1}]},'Colm Ridley'));
  const key=name=>root.all().find(node=>node.dataset?.key===name);
  key('go:lead').onclick();key('go:seek0').onclick();
  assert.deepEqual(plotted.map(row=>[row.systemId,row.siteId]),[['vesari_gate','vesari_gate-port'],['vesari_gate',undefined]]);
  box.destroy();
});

// ---------- the one conversation (owner 2026-12-19) ----------
const state=(extra={})=>({pieces:[],primers:[],tells:[],told:[],tip:undefined,greet:undefined,lead:undefined,seeks:[],...extra});
const textOf=node=>(node.textContent??'')+node.children.map(textOf).join('');
const byClass=(root,name)=>root.all().filter(node=>String(node.className??'').split(' ').includes(name));
const speechOf=root=>byClass(root,'social-speech')[0];
const asks=root=>byClass(root,'social-word-ask');
const labelOf=button=>textOf(byClass(button,'social-word-q')[0]);

test('speech is shown in curly quotes: bare lines are wrapped, quoted ones left, inner quotes go single',()=>{
  assert.equal(speech('Busy today.'),'“Busy today.”');
  assert.equal(speech('“Already quoted.”'),'“Already quoted.”');
  assert.equal(speech('Honest, mostly. That “mostly” is why.'),'“Honest, mostly. That ‘mostly’ is why.”');
  assert.equal(speech('They said "lots" and left.'),'“They said ‘lots’ and left.”');
  assert.equal(speech(''),'');
});

test('every real line a person says ends up as one clean quoted speech',()=>{
  const lines=[];
  for(const venue of Object.values(socialVenues))for(const contact of venue.contacts){lines.push(contact.greeting);for(const topic of contact.topics)lines.push(topic.answer);}
  for(const rumour of venueRumours)lines.push(rumour.text);
  const flat=value=>typeof value==='string'?[value]:value&&typeof value==='object'?Object.values(value).flatMap(flat):[];
  lines.push(...flat(tipLines),...flat(leadLines),...flat(reactions).filter(line=>line.length>25),...primers.map(row=>row.text),...venueWord.map(row=>row.text));
  assert.ok(lines.length>300,'enough real lines: '+lines.length);
  for(const line of lines){
    const shown=speech(line);
    assert.ok(shown.startsWith('“')&&shown.endsWith('”'),shown.slice(0,60));
    // A bare line is one piece of speech. A line the author already quoted (word of mouth mixes speech with narration) is left alone.
    if(line.startsWith('“'))assert.equal(shown,line.trim());
    else assert.ok(!/[“”]/.test(shown.slice(1,-1)),'no quote inside the quotes: '+shown.slice(0,80));
    assert.ok(!/^[“"]?[\[(*_]/.test(line),'no narration marker: '+line.slice(0,60));
    assert.equal(speech(shown),shown,'idempotent');
  }
});

test('only one thing is said at a time: small talk after the tip leaves only the small talk, and the reverse',()=>{
  fakeDom();
  const root=new Node('div'),sent=[],heard=[],box=createWordBox(root,{send:order=>sent.push(order),plot(){},hear:topic=>heard.push(topic.index)});
  const topics=[{question:'Busy today?',answer:'Always.',index:0},{question:'Any news?',answer:'Some.',index:1,rumour:'y2259-lights'}];
  box.update(state({tip:{from:'Sera',ask:'Worth my time?',line:'Go to Vega, they need seals.',systemId:'vega',system:'Vega'}}),{topics,greeting:'Welcome in.',name:'Sera Imani'});
  assert.ok(textOf(speechOf(root)).includes('“Welcome in.”'),'the greeting first');
  const press=label=>asks(root).find(button=>labelOf(button)===label).onclick();
  press('Worth my time?');
  let said=textOf(speechOf(root));
  assert.ok(said.includes('Go to Vega')&&!said.includes('Welcome in'));
  assert.equal(byClass(root,'social-word-go').length,1,'the tip names a place, so it can be navigated to');
  press('Busy today?');
  said=textOf(speechOf(root));
  assert.ok(said.includes('“Always.”')&&said.includes('You: Busy today?')&&!said.includes('Go to Vega'),said);
  assert.equal(byClass(root,'social-word-go').length,0);
  press('Worth my time?');
  said=textOf(speechOf(root));
  assert.ok(said.includes('Go to Vega')&&!said.includes('Always.'),'and the reverse');
  press('Any news?');
  assert.deepEqual(heard,[0,1],'the server is told about each topic once asked');
  assert.equal(byClass(speechOf(root),'social-word-answer').length,0);
  box.destroy();
});

test('the order of the questions is fixed while the conversation is open and heard ones sink only on reopening',()=>{
  const q=(key,group,heard=false)=>({key,group,heard});
  const list=[q('a','ask',true),q('b','ask'),q('c','ask',true),q('d','ask'),q('p','who',true),q('o','who')];
  assert.deepEqual(orderQuestions(list).map(item=>item.key),['b','d','a','c','o','p'],'heard last within each group');
  const first=orderQuestions(list).map(item=>item.key);
  const later=list.map(item=>({...item,heard:!item.heard})).concat(q('new','who'),q('newer','ask'));
  assert.deepEqual(orderQuestions(later,first).map(item=>item.key),['b','d','a','c','newer','o','p','new'],'the same order, new ones at the end of their group');
  fakeDom();
  const root=new Node('div'),topics=['One','Two','Three'].map((question,index)=>({question,answer:question+'.',index,heard:index===0}));
  const box=createWordBox(root,{});
  box.update(state(),{topics,name:'Sera Imani'});
  const shown=()=>asks(root).map(labelOf);
  assert.deepEqual(shown(),['Two','Three','One'],'opened: the heard one is last');
  asks(root)[0].onclick();
  assert.deepEqual(shown(),['Two','Three','One'],'asking does not reorder');
  box.update(state(),{topics:topics.map(topic=>({...topic,heard:true})),name:'Sera Imani'});
  assert.deepEqual(shown(),['Two','Three','One'],'a projection refresh does not reorder');
  const rebuilt=createWordBox(root,{memory:box.memory});box.destroy();
  rebuilt.update(state(),{topics:[...topics,{question:'Four',answer:'4.',index:3}].map(topic=>({...topic,heard:topic.index!==3})),name:'Sera Imani'});
  assert.deepEqual(asks(root).map(labelOf),['Two','Three','One','Four'],'a rebuilt room keeps the order and appends what arrived');
  rebuilt.destroy();
  const again=createWordBox(root,{});
  again.update(state(),{topics:topics.map(topic=>({...topic,heard:topic.index!==1})),name:'Sera Imani'});
  assert.deepEqual(asks(root).map(labelOf),['Two','One','Three'],'reopened: what is heard now sinks');
  again.destroy();
});

test('a tip only offers to navigate when it names a place; a quiet tip has no button',()=>{
  fakeDom();
  const root=new Node('div'),plotted=[],box=createWordBox(root,{plot:row=>plotted.push(row)});
  const tip=extra=>state({tip:{from:'Sera',ask:'Worth my time?',...extra}});
  box.update(tip({line:'Nothing I would cross a gate for.'}),{name:'Sera Imani'});
  asks(root)[0].onclick();
  assert.equal(byClass(root,'social-word-go').length,0);
  box.update(tip({line:'Take seals to Vega.',systemId:'vega',portId:'vega-port',system:'Vega'}),{name:'Sera Imani'});
  const go=byClass(root,'social-word-go')[0];
  assert.equal(textOf(go),'Navigate to Vega');
  go.onclick();
  assert.deepEqual(plotted.map(row=>[row.systemId,row.siteId]),[['vega','vega-port']]);
  assert.ok(textOf(speechOf(root)).includes('Course plotted. It’s waiting when you undock.'));
  box.destroy();
});

test('number keys ask the first nine questions, but not with a modifier, a dialog or a text field',()=>{
  const key=(code,extra={})=>({code,target:{tagName:'BUTTON'},...extra});
  assert.equal(digitQuestion(key('Digit1')),0);
  assert.equal(digitQuestion(key('Digit9')),8);
  assert.equal(digitQuestion(key('Digit0')),-1);
  assert.equal(digitQuestion(key('KeyA')),-1);
  for(const extra of [{shiftKey:true},{ctrlKey:true},{altKey:true},{metaKey:true},{repeat:true},{isComposing:true}])assert.equal(digitQuestion(key('Digit2',extra)),-1,JSON.stringify(extra));
  assert.equal(digitQuestion(key('Digit2'),{dialog:true}),-1);
  assert.equal(digitQuestion(key('Digit2'),{open:false}),-1);
  for(const tagName of ['INPUT','TEXTAREA','SELECT'])assert.equal(digitQuestion(key('Digit2',{target:{tagName}})),-1,tagName);
  assert.equal(digitQuestion(key('Digit2',{target:{tagName:'DIV',isContentEditable:true}})),-1);
  fakeDom();
  const root=new Node('div'),sent=[],box=createWordBox(root,{send:order=>sent.push(order)});
  box.update(state({pieces:[{id:'a',from:'Sera',ask:'Heard?',heard:false}],primers:[{id:'p',from:'Sera',ask:'Who?',heard:false}]}),{name:'Sera Imani'});
  assert.deepEqual(byClass(root,'social-word-hint').map(textOf),['1','2'],'hints on the questions');
  assert.equal(box.ask(1),true);assert.equal(box.ask(2),false);
  assert.deepEqual(sent,[{action:'wordPrimer',primer:'p'}]);
  box.destroy();
});

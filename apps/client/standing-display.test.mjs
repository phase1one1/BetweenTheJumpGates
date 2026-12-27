// How standing reads on an answer and on the result screen (spec 10.3).
import test from 'node:test';
import assert from 'node:assert/strict';
import {choiceFactParts,listedFacts} from './choice-facts.js';
import {resultSections} from './mission-result-ui.mjs';
import {standingLines} from '../../packages/sim/standing-lines.mjs';

class Node{
  constructor(){this.children=[];this.dataset={};this.attributes={};this.className='';}
  set textContent(text){this.children=text?[text]:[];}
  get textContent(){return this.children.map(child=>typeof child==='string'?child:child.textContent).join('');}
  append(...nodes){this.children.push(...nodes);}
  setAttribute(name,value){this.attributes[name]=value;}
}
test('an answer shows its gains, then its loss, each in its own colour',t=>{
  const before=globalThis.document;globalThis.document={createElement:()=>new Node()};t.after(()=>{globalThis.document=before;});
  const {standing,remembers,credits}=choiceFactParts({credits:120,standing:[{faction:'centauri',amount:8},{faction:'narn',amount:-3}]});
  assert.equal(standing.textContent,'+8 Centauri · −3 Narn');
  assert.deepEqual(standing.children.filter(child=>child instanceof Node).map(child=>child.className.split(' ').at(-1)),['gain','loss']);
  assert.equal(credits.textContent,'+120 cr');assert.equal(remembers,null);
  assert.equal(choiceFactParts({standing:[{faction:'earth',amount:8}]}).standing.textContent,'+8 Earth');
  assert.equal(choiceFactParts({standing:[]}).standing,null);
  // An answer about a telepath shows both sides (spec 17.19).
  const help=choiceFactParts({attention:'up',road:1}),report=choiceFactParts({attention:'down',road:-1});
  assert.deepEqual(listedFacts(help).map(part=>part.textContent),['Psi Corps attention up','People who hide telepaths: trust +1']);
  assert.deepEqual(listedFacts(report).map(part=>part.textContent),['Psi Corps attention down','People who hide telepaths: trust −1']);
  assert.deepEqual(listedFacts(help).map(part=>part.className.split(' ').at(-1)),['loss','gain']);
  assert.deepEqual(listedFacts(choiceFactParts({credits:40})),[]);
});
test('the result shows one line for each faction that moved, and older results keep their notices',()=>{
  const base={outcome:'success',credits:0,choices:[]},reputation=[{faction:'centauri',amount:8},{faction:'narn',amount:-3}];
  const effects=standingLines([{faction:'centauri',before:0,after:8},{faction:'narn',before:0,after:-3}],{why:{narn:'G’Kar heard who sold it.'}});
  const {sections}=resultSections({...base,reputation,effects});
  assert.deepEqual(sections.find(section=>section.id==='reputation').rows,[
    {text:'Centauri Republic',delta:'+8',tone:'gain',note:'Now 8. One more favour opens the House transit drive at Babylon 5.'},
    {text:'Narn Regime',delta:'−3',tone:'loss',note:'Now −3. G’Kar heard who sold it.'}]);
  assert.ok(!sections.some(section=>['standing','effects'].includes(section.id)),'nothing is said twice');
  const old=resultSections({...base,reputation:[{faction:'narn',amount:2}],effects:['Standing · Narn +14 → +16 · Friendly · At +40 · Regime laminated armor at Babylon 5']}).sections;
  assert.deepEqual(old.find(section=>section.id==='reputation').rows,[{text:'Narn Regime',delta:'+2',tone:'gain'}]);
  assert.match(old.find(section=>section.id==='standing').rows[0].text,/^Narn \+14/);
});

test('standing from an answer on a lost mission says so',()=>{
  const note=answer=>resultSections({outcome:'failure',credits:0,items:[],licenses:[],permits:[],choices:[],reputation:[{faction:'minbari',amount:2,...(answer&&{answer:true})}]}).sections.find(s=>s.id==='reputation').rows[0].note??'';
  assert.match(note(true),/For the answer you gave, not for the mission\./);assert.doesNotMatch(note(false),/answer you gave/);
});

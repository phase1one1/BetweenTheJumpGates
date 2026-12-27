import assert from 'node:assert/strict';
import {test} from 'node:test';
import {renderMissionResult} from './mission-result-ui.mjs';

// A minimal element stand-in, enough for renderMissionResult to build its card and for a press.
function fakeDocument(){
  const make=tag=>({tag,children:[],dataset:{},attributes:{},className:'',textContent:'',append(...nodes){this.children.push(...nodes);},prepend(...nodes){this.children.unshift(...nodes);},
    setAttribute(name,value){this.attributes[name]=value;},remove(){},classList:{add(){}}});
  return {createElement:make,createTextNode:text=>({textContent:text,children:[]})};
}
const result={runId:'r1',missionId:'ch1-chrysalis',title:'1.3 Chrysalis',outcome:'success',credits:260,items:[],licenses:[],permits:[],reputation:[],remembers:[],choices:[]};
const all=node=>[node,...(node.children??[]).flatMap(all)];
const draw=(row,options)=>{
  globalThis.document=fakeDocument();
  const card=renderMissionResult(document.createElement('div'),row,options);
  delete globalThis.document;
  return all(card);
};
const rowOf=nodes=>nodes.find(node=>node.className==='mission-result-felt');

test('the result screen asks how it was, sends the whole answer on each press, and leaves Continue alone',()=>{
  const sent=[];let closed=0;
  const nodes=draw(result,{onContinue:()=>closed++,felt:answer=>sent.push(answer)});
  const buttons=all(rowOf(nodes)).filter(node=>node.tag==='button'),named=text=>buttons.find(node=>node.textContent===text);
  assert.deepEqual(buttons.map(node=>node.textContent),['Too easy','About right','Too hard','Dull','Confusing']);
  assert.ok(buttons.every(node=>node.type==='button'&&node.attributes['aria-pressed']==='false'));
  let prevented=0;named('Dull').onmousedown({preventDefault:()=>prevented++});assert.equal(prevented,1,'a click does not take the focus');
  assert.deepEqual(sent,[],'nothing is sent until a press');
  named('Too hard').onclick();named('Dull').onclick();named('Too easy').onclick();
  assert.equal(named('Too hard').attributes['aria-pressed'],'false');assert.equal(named('Too easy').attributes['aria-pressed'],'true');
  named('Too easy').onclick();named('Confusing').onclick();
  assert.deepEqual(sent,[
    {runId:'r1',difficulty:'hard',dull:false,confusing:false},{runId:'r1',difficulty:'hard',dull:true,confusing:false},
    {runId:'r1',difficulty:'easy',dull:true,confusing:false},{runId:'r1',difficulty:null,dull:true,confusing:false},
    {runId:'r1',difficulty:null,dull:true,confusing:true}]);
  assert.equal(closed,0);
  assert.equal(nodes.find(node=>node.className==='mission-result-continue').tag,'button');
});

test('no row without a play log, in the Journal history, or on a compact card',()=>{
  const felt=()=>{},onContinue=()=>{};
  assert.equal(rowOf(draw(result,{onContinue})),undefined);
  assert.equal(rowOf(draw(result,{compact:true,felt})),undefined);
  assert.equal(rowOf(draw({...result,compact:{permit:'x',action:'signed',title:'t',rows:[]}},{onContinue,felt})),undefined);
});

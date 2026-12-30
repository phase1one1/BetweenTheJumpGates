// The Pilot screen's compact section: what a pilot reads after a compact has ended.
import test from 'node:test';
import assert from 'node:assert/strict';
import {compactPanel} from './compact-panel.mjs';

function words(summary,t){
  const prior=globalThis.document,make=tag=>({tag,dataset:{},children:[],append(...rows){this.children.push(...rows);},setAttribute(){}}),text=node=>[node.textContent,...node.children.map(text)].filter(Boolean).join(' | ');
  globalThis.document={createElement:make};t.after(()=>{globalThis.document=prior;});
  const root=make('div');return compactPanel(root,summary)?text(root):null;
}
test('a compact the patron ended is told apart from one the pilot broke',t=>{
  assert.equal(words({compact:null,haven:null,broken:false},t),null);
  const ended=words({compact:null,haven:null,broken:false,withdrawn:['vorlon']},t);
  assert.match(ended,/The Vorlons ended your compact/);assert.match(ended,/not offered again/);assert.doesNotMatch(ended,/You broke/);
  const both=words({compact:null,haven:null,broken:true,brokenFrom:'shadow',withdrawn:['vorlon']},t);
  assert.match(both,/You broke the/);assert.match(both,/The Vorlons ended/);
});

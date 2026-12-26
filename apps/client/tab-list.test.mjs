import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {bindTabs,markTabs,tabFromKey} from './tab-list.mjs';

test('arrow keys walk a strip of tabs and wrap, along its own direction only',()=>{
  assert.equal(tabFromKey('ArrowRight',2,3),0);assert.equal(tabFromKey('ArrowLeft',0,3),2);
  assert.equal(tabFromKey('ArrowDown',2,3,true),0);assert.equal(tabFromKey('ArrowUp',0,3,true),2);
  assert.equal(tabFromKey('ArrowDown',0,3),undefined);assert.equal(tabFromKey('ArrowRight',0,3,true),undefined);
  assert.equal(tabFromKey('Home',2,3),0);assert.equal(tabFromKey('End',0,3),2);assert.equal(tabFromKey('Enter',0,3),undefined);
});

test('a strip has one Tab stop, and keys skip hidden tabs',()=>{
  const tabs=['a','b','c'].map(id=>({id,hidden:id==='b',attributes:{},setAttribute(name,value){this.attributes[name]=value;}}));
  let shown;const select=tab=>{shown=tab.id;markTabs(tabs,tab);};
  bindTabs(tabs,select);tabs[0].onclick();
  let prevented=0;tabs[0].onkeydown({key:'ArrowRight',preventDefault(){prevented++;}});
  assert.equal(shown,'c');assert.equal(prevented,1);
  assert.deepEqual(tabs.map(tab=>tab.tabIndex),[-1,-1,0]);
  assert.deepEqual(tabs.map(tab=>tab.attributes['aria-selected']),['false','false','true']);
});

test('every Settings category has its page, and every control on a page has a name',()=>{
  const html=readFileSync(new URL('./index.html',import.meta.url),'utf8'),dialog=html.slice(html.indexOf('<dialog id="settings"'),html.indexOf('</dialog>',html.indexOf('<dialog id="settings"')));
  const all=pattern=>[...dialog.matchAll(pattern)].map(match=>match[1]);
  const pages=all(/role="tab"[^>]*aria-controls="(\w+)"/g);
  assert.ok(pages.length>1);
  assert.deepEqual(all(/<section id="(\w+)"[^>]*role="tabpanel"/g),pages);
  const controls=all(/<(?:input|select)[^>]*\bid="(\w+)"/g);
  assert.deepEqual(all(/<label for="(\w+)"/g),controls);
});
